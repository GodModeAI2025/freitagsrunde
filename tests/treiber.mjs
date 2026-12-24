// Gemeinsames für die Browsertests: Browser über file://, Fehlerprotokoll, Ausgabe der Fälle, axe.
import { chromium, firefox, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const ablage = '/tmp/freitagsrunde/'
mkdirSync(ablage, { recursive: true })
export const arten = { chromium, firefox, webkit }
// Playwright lockert in Firefox die Trennung zwischen Dateien. Hier gilt wieder, was Nutzer haben.
const eigenes = { firefox: { 'security.fileuri.strict_origin_policy': true } }

// Aufruf: node tests/<datei>.mjs [chromium|firefox|webkit] [Teil eines Fallnamens]
export const gewaehlt = Object.keys(arten).filter((n) => !process.argv.slice(2).some((w) => w in arten) || process.argv.includes(n))
const teil = process.argv.slice(2).find((w) => !(w in arten)) ?? ''

export function lege(name, text) {
  writeFileSync(ablage + name, text)
  return pathToFileURL(ablage + name).href
}

// Ein Profil auf der Platte: Zwei Fenster und Neustarts teilen sich einen Bestand, WebKit speichert nur so wie beim Nutzer.
export async function profil(name, { ort = mkdtempSync(ablage + 'profil-'), prefs, ...mehr } = {}) {
  const ctx = await arten[name].launchPersistentContext(ort, {
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    reducedMotion: 'reduce',
    ...(name === 'firefox' && { firefoxUserPrefs: { ...eigenes.firefox, ...prefs } }),
    ...mehr,
  })
  ctx.setDefaultTimeout(60000) // Der Rechner ist oft stark belegt.
  return { ctx, ort, fehler: protokolliere(ctx) }
}

// Sammelt Ausnahmen, Konsolenfehler und jeden Abruf, der nicht die geöffnete Datei selbst ist.
export function protokolliere(ctx) {
  const fehler = []
  ctx.on('weberror', (e) => fehler.push('Ausnahme ' + e.error().message))
  ctx.on('console', (m) => m.type() === 'error' && fehler.push('Konsole ' + m.text()))
  ctx.on('request', (r) => /^(data|blob):/.test(r.url()) || r.isNavigationRequest() || fehler.push('Abruf ' + r.url()))
  return fehler
}

let gescheitert = 0
export async function fall(name, tue) {
  if (!name.includes(teil)) return
  const beginn = performance.now()
  let uhr
  const frist = new Promise((_, nein) => (uhr = setTimeout(() => nein(Error('nach 240 s nicht fertig')), 240000)))
  try {
    const notiz = await Promise.race([tue(), frist])
    console.log(`gut  ${name}, ${((performance.now() - beginn) / 1000).toFixed(1)} s${notiz ? `: ${notiz}` : ''}`)
  } catch (fehler) {
    gescheitert++
    console.log(`GESCHEITERT ${name}\n  ${(fehler.stack ?? String(fehler)).split('\n').slice(0, 40).join('\n  ')}`)
  } finally {
    clearTimeout(uhr)
  }
}
export function schluss() {
  console.log(gescheitert ? `${gescheitert} gescheitert` : 'alles gut')
  process.exit(gescheitert ? 1 : 0)
}

const axe = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8')
export async function barrieren(seite) {
  if (!(await seite.evaluate(() => 'axe' in window))) await seite.evaluate(axe)
  const funde = await seite.evaluate(async () => (await axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target + ' ' + n.any.map((a) => a.message)).join(' | ')}`))
  assert.deepEqual(funde, [])
}

// Kein Querscrollen, nichts Bedienbares unter 44 px, nichts ragt hinaus.
export async function masse(seite) {
  const funde = await seite.evaluate(() => {
    const breite = document.documentElement.clientWidth
    const raus = document.documentElement.scrollWidth > breite ? [`Seite ${document.documentElement.scrollWidth} statt ${breite} breit`] : []
    for (const e of document.querySelectorAll('a, button, select, textarea, summary, input')) {
      const r = (e.closest('label') ?? e).getBoundingClientRect()
      if (r.width < 2 || !e.checkVisibility({ visibilityProperty: true })) continue // 1 px breit ist nur für Vorleseprogramme.
      const name = `${e.tagName} „${(e.getAttribute('aria-label') ?? (e.closest('label') ?? e).textContent).trim().slice(0, 30)}“`
      if (r.width < 43.5 || r.height < 43.5) raus.push(`${name} nur ${Math.round(r.width)} x ${Math.round(r.height)}`)
      if (r.left < -0.5 || r.right > breite + 0.5) raus.push(`${name} ragt hinaus`)
    }
    return raus
  })
  assert.deepEqual(funde, [])
}
