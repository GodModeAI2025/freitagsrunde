// Prüft die fertige index.html per Doppelklick, so wie sie jemand benutzt. Die Browser laufen nacheinander.
// Aufruf: node tests/ui.mjs [chromium|firefox|webkit] [Teil eines Fallnamens]
import assert from 'node:assert/strict'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { alsCode } from '../src/kern/karte.js'
import { aendereInhalt, bearbeite, briefing, entscheide, zuVergleichen } from '../src/kern/runde.js'
import { packe } from '../src/kern/sicherung.js'
import { bestaetige, gibFrei, klaere, legeAb } from '../src/kern/stand.js'
import { kennung } from '../src/kern/typen.js'
import { JA, JETZT, VOLL, fertig, sagtGleich, welt } from './kern/hilfe.mjs'
import { ablage, arten, barrieren, fall, gewaehlt, masse, profil, protokolliere, schluss } from './treiber.mjs'

const APP = new URL('../index.html', import.meta.url).href

async function mitProfil(name, tue, { erlaubt = [], ...optionen } = {}) {
  const f = await profil(name, optionen)
  try {
    const notiz = await tue(f)
    assert.deepEqual(f.fehler.filter((t) => !erlaubt.some((e) => t.includes(e))), [])
    return notiz
  } finally {
    await f.ctx.close()
    rmSync(f.ort, { recursive: true, force: true })
  }
}
async function auf(ctx, weg = '') {
  const p = await ctx.newPage()
  await p.goto(APP + weg)
  await p.locator('#inhalt h1').waitFor({ state: 'attached' })
  return p
}
async function insBeispiel(ctx) {
  const p = await auf(ctx)
  await p.getByRole('button', { name: 'Beispielwoche ausprobieren' }).click()
  await p.locator('.beispiel').waitFor()
  return p
}
// Ein Bestand aus den Kerntests, eingelesen wie jede Sicherung.
async function liesBestand(p, w) {
  await nach(p, '#/einstellungen')
  await p.setInputFiles('#datei', { name: 'bestand.json', mimeType: 'application/json', buffer: Buffer.from(await packe(w.daten)) })
  await p.locator('dialog[open]').getByRole('button', { name: 'Ersetzen' }).click()
  await p.waitForFunction(() => location.hash === '#/wissen' && !document.querySelector('dialog[open]'))
}
async function mitBestand(ctx, w) {
  const p = await auf(ctx, '#/einstellungen')
  await liesBestand(p, w)
  return p
}
// Ein vollständiger Baustein, an dem keine Rückfrage mehr offen ist. Jeder entsteht nach dem vorigen, denn verglichen wird beim neueren.
function legeAn(w, person, text, { wert = 'Fräskopf 12', art = 'handgriff', tag = 14, wann = new Date(2026, 11, 18, 9, w.daten.baustein.size), ...mehr } = {}) {
  w.notiz(person, text, { wert, art, tag })
  const [b] = w.runde(person, wann)
  return w.aendere('baustein', b.id, (x) => ({ ...bearbeite(x, { ...VOLL, ausloeser: 'Beim Werkzeugwechsel', ...mehr }, person, JETZT), gespraech: [] }))
}
// Im zweiten Fenster q den ersten Schritt von b ändern, während in p die Frage offen ist.
async function schreibDahinter(p, q, b, text) {
  await q.bringToFront()
  await nach(q, `#/wissen/${b.id}/bearbeiten`)
  const feld = q.locator('.schrittliste textarea[id^=s]').first()
  await feld.focus() // Sonst verschluckt Playwright in Firefox das erste fill, sobald in p eines lief. Auf zwei leeren Seiten auch.
  await feld.fill(text)
  await q.waitForFunction((t) => document.querySelector('.schrittliste textarea').value === t, text)
  await q.getByRole('button', { name: 'Speichern' }).click()
  await q.waitForFunction((h) => location.hash === h, '#/wissen/' + b.id)
  await p.bringToFront()
}
// Eine Frage nimmt erst nach 0,6 Sekunden eine Antwort an. Playwrights Klick wartet das ab, die Eingabetaste nicht.
const ausgeruht = (p) => p.locator('html:not(.ruhe)').waitFor({ state: 'attached' })
// Zwei Klicks auf dieselbe Stelle, wie sie ein nervöser Finger macht. Playwrights eigener Klick wartete dazwischen.
async function zweimal(p, taste, pause) {
  await ausgeruht(p)
  await taste.scrollIntoViewIfNeeded()
  const r = await taste.boundingBox()
  for (const warte of [pause, 0]) { await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2); await p.waitForTimeout(warte) }
}
// In „Baustein ändern“ einen Anker gegen einen anderen tauschen.
async function ankerAuf(p, alt, neu) {
  await p.getByRole('button', { name: 'Anker ändern' }).click()
  await p.getByRole('button', { name: alt + ' entfernen' }).click()
  await p.fill('#ankerwert', neu)
  await p.getByRole('button', { name: 'Fertig' }).click()
  await p.locator('dialog[open]').waitFor({ state: 'detached' })
}
const nach = async (p, weg) => {
  await p.evaluate((w) => (location.hash = w), weg)
  await p.waitForFunction((w) => location.hash === w, weg)
  await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))))
}
const werde = (p, wer) => p.selectOption('#wer', { label: wer })
const knopf = (p, name) => p.getByRole('button', { name }).first()
const meldung = (p, text) => p.locator('#meldung', { hasText: text }).waitFor()
const status = (p) => p.locator('.statuswort').textContent()

// Was der Azubi gerade will, steht am Schlüssel des letzten Beitrags. Der Wortlaut hängt vom Wochentag ab.
const dran = (p) => p.locator('.reden > li').last().getAttribute('data-k')
const SAETZE = ['Wenn das Manometer langsam pendelt, ist es der Bypass. Springt es, liegt es an der Steuerung.', 'Beide Absperrhähne schließen und am Entlüfter ablassen, bis das Manometer auf null steht.', 'Das Rohr hinter dem Bypass ist handwarm.']
async function sprich(p, bis) {
  const gang = []
  for (let i = 0; i < 20; i++) {
    const k = await dran(p)
    if (['versand', 'ende', bis].includes(k)) return gang
    if (k.startsWith('pl')) {
      gang.push(k.slice(2))
      await p.fill('#antwort', 'Zuerst den Deckel öffnen und hineinsehen.')
      await p.keyboard.press('Enter')
    } else if (k.startsWith('p')) {
      gang.push('frage')
      await p.fill('#antwort', SAETZE[gang.length - 1] ?? 'Man übersieht leicht den zweiten Hahn.')
      await p.keyboard.press('Enter')
    } else if (k === 'vergleich') {
      gang.push('vergleich')
      await p.locator(`.antworten [data-k=${(await p.locator('.verdacht').count()) ? 'widerspricht' : 'verwandt'}]`).click()
    } else if (k === 'station') {
      gang.push('station')
      const punkt = (feld) => p.locator(`.station [data-k=${feld}]`)
      if (await punkt('hilfsmittel').count()) await punkt('hilfsmittel').getByLabel('Keine nötig').check()
      if (await punkt('sicherheit').count()) await punkt('sicherheit').locator('textarea').fill('Vorher abschalten und gegen Einschalten sichern.')
      if (await punkt('kritisch').count()) await punkt('kritisch').getByLabel('Ja, sicherheitskritisch').check()
      await p.getByRole('button', { name: 'Festhalten' }).click()
    } else if (k.startsWith('k')) {
      gang.push('klaeren')
      if (!(await p.locator('.klaeren textarea').inputValue())) await p.fill('.klaeren textarea', 'Der eine Weg gilt im Sommer, der andere im Winter.')
      await p.getByRole('button', { name: 'Klärung festhalten' }).click()
    } else throw Error('unbekannter Schritt ' + k)
    await p.waitForFunction((alt) => document.querySelector('.reden > li:last-child')?.dataset.k !== alt, k)
  }
  throw Error('Das Gespräch endet nicht: ' + gang)
}

// Die Zwischenablage des Rechners bleibt unberührt.
const ABLAGE = () => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => void (window.abgelegt = t) } })
const NIMMT_AUF = {
  chromium: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  firefox: { prefs: { 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true } },
}

for (const name of gewaehlt) {
  await fall(`${name}: der ganze Kreislauf, mit echter Kartendatei und Antwortcode`, async () => {
    let f = await profil(name)
    const fehler = []
    const zu = async () => {
      await f.ctx.close()
      fehler.push(...f.fehler)
    }
    try {
      let p = await insBeispiel(f.ctx)
      // Erfassen: ein Tipp genügt, ein Prellen zählt nicht doppelt, Rückgängig steht daneben.
      assert.match(await p.locator('.naechstes').textContent(), /Starte die Freitagsrunde/)
      await nach(p, '#/erfassen')
      const taste = p.locator('.taste').first()
      assert.ok((await taste.boundingBox()).height >= 88)
      await taste.dblclick()
      await p.locator('.gemerkt').waitFor()
      assert.equal(await p.locator('.ausgabe .zeile').count(), 0)
      await p.getByRole('button', { name: 'Rückgängig' }).click()
      await p.locator('.gemerkt').waitFor({ state: 'detached' })
      await p.waitForTimeout(500)
      await taste.click()
      await p.locator('.gemerkt').waitFor()
      await p.getByRole('button', { name: 'Nur für mich' }).click()
      await p.getByRole('button', { name: 'Fertig' }).click()
      assert.match(await p.locator('.ausgabe .zeile').textContent(), /Nur für mich/)

      // Die Runde, an welchem Wochentag auch immer.
      await p.getByRole('button', { name: 'Dorthin' }).click()
      await p.getByRole('button', { name: 'Runde starten' }).click()
      await p.locator('.reden').waitFor()
      const titel = await p.locator('#inhalt h1').textContent()
      assert.match(titel, /^Pumpe B3/)
      assert.ok(await p.locator('.quelle mark').count(), 'die Quelle zeigt den Satz, um den es geht')
      const gang = await sprich(p)
      assert.deepEqual(gang.slice(-3), ['station', 'vergleich', 'klaeren'])

      // Karte als Datei an die Person ohne Rekorder.
      await p.locator('.person', { hasText: 'Beispiel ohne Rekorder' }).click()
      await p.locator('dialog[open] .vorschau').waitFor()
      assert.equal(await p.locator('input[name=weg]:checked').inputValue(), 'datei')
      assert.doesNotMatch(await p.locator('.vorschau').textContent(), /Beispiel Montage/)
      const [datei] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Datei speichern' }).click()])
      assert.match(datei.suggestedFilename(), /^Beispiel-karte-pumpe-b3.*\.html$/)
      const pfad = `${ablage}${name}-${datei.suggestedFilename()}`
      await datei.saveAs(pfad)
      await p.waitForFunction(() => document.querySelector('.reden > li:last-child')?.dataset.k === 'ende')
      await zu()

      // Ein anderer Mensch an einem anderen Rechner: eigener Browser, nur diese eine Datei.
      const fremd = await arten[name].launch()
      const ctx = await fremd.newContext({ locale: 'de-DE' })
      ctx.setDefaultTimeout(60000)
      const fremdeFehler = protokolliere(ctx)
      const q = await ctx.newPage()
      await q.goto(pathToFileURL(pfad).href)
      assert.equal(await q.locator('h2').first().textContent(), titel)
      const roh = readFileSync(pfad, 'utf8')
      for (const w of ['Beispiel Montage', 'Beispiel Mechatronik', 'Freitagsrunde-Beispiel']) assert.ok(!roh.includes(w), w)
      for (const [n, w] of [['nachvollziehbar', 'ja'], ['passt', 'ja'], ['richtig', 'ja'], ['erfahrung', 'selbst']]) await q.locator(`input[name=${n}][value=${w}]`).check()
      await q.fill('#kommentar', 'Genau so machen wir es auch.')
      await q.locator('#los').click()
      const code = await q.inputValue('#code')
      await fremd.close()
      fehler.push(...fremdeFehler)

      // Zurück am ersten Rechner, nach einem Neustart des Browsers.
      f = await profil(name, { ort: f.ort })
      p = await auf(f.ctx, '#/pruefen')
      await p.locator('.beispiel').waitFor()
      await p.fill('#code', `Hallo,\n\nhier meine Antwort:\n${code.replace(/(.{70})/g, '$1\n> ')}\n\nViele Grüße`)
      assert.match(await p.locator('.fund').textContent(), /Beispiel ohne Rekorder.*Genau so machen wir es auch/s)
      await p.getByRole('button', { name: 'Antwort übernehmen' }).click()
      await meldung(p, 'die Antwort ist eingetragen')
      await p.fill('#code', code)
      assert.match(await p.locator('.einfuegen .hinweis').textContent(), /schon/)

      // Wer es festgehalten hat, darf nicht freigeben. Die Fachverantwortung darf.
      await nach(p, '#/wissen')
      const verweis = p.locator('.register a', { hasText: 'Heute' }).or(p.locator('.register a', { hasText: titel })).first()
      await verweis.click()
      await p.locator('.stand .hinweis').waitFor()
      assert.match(await p.locator('.stand .hinweis').textContent(), /Es fehlt nur noch die Freigabe/)
      assert.equal(await p.getByRole('button', { name: 'Freigeben' }).count(), 0)
      await werde(p, 'Beispiel Fachverantwortung')
      await nach(p, '#/pruefen')
      const bereit = p.locator('section', { has: p.getByRole('heading', { name: 'Bereit zur Freigabe' }) })
      await bereit.locator('a').first().click()
      await p.getByRole('button', { name: 'Freigeben' }).click()
      await meldung(p, 'kuratiertes Erfahrungswissen')
      assert.equal(await status(p), 'Kuratiertes Erfahrungswissen')
      assert.equal(await p.locator('.kriterien > .ok').count(), 3)
      assert.match(await p.locator('.weiche').first().textContent(), /Wann welcher Weg gilt/)
      assert.match(await p.locator('.naechstes').textContent(), /Geschafft/)
      const verlauf = await p.locator('.verlaufsliste').textContent()
      for (const t of ['Freigegeben von Beispiel Fachverantwortung', 'Genau so machen wir es auch', 'klärt, wann welcher Weg gilt', 'Karte an Beispiel ohne Rekorder']) assert.ok(verlauf.includes(t), t)
      await p.getByLabel('Bei jedem Satz zeigen').check()
      assert.ok((await p.locator('.herkunft').count()) >= 5)

      // Eine Änderung am Inhalt nimmt die Freigabe wieder weg.
      await p.getByRole('link', { name: 'Bearbeiten' }).click()
      assert.match(await p.locator('.hinweis.gross').first().textContent(), /fällt die Freigabe weg/)
      await p.fill('#bbedingungen', 'Nur bei Pumpen mit Bypass')
      await p.getByRole('button', { name: 'Speichern' }).click()
      await p.locator('.statuswort').waitFor()
      assert.equal(await status(p), 'In Klärung')
      return gang.join(', ')
    } finally {
      await zu().catch(() => {})
      rmSync(f.ort, { recursive: true, force: true })
      assert.deepEqual(fehler, [])
    }
  })

  await fall(`${name}: eigener leerer Bereich, Nachricht, von Hand eingetragen`, () =>
    mitProfil(name, async (f) => {
      await f.ctx.addInitScript(ABLAGE)
      const p = await auf(f.ctx)
      await p.getByRole('link', { name: 'Selbst anfangen' }).click()
      await p.getByRole('button', { name: 'Los geht es' }).click()
      await meldung(p, 'Wähle noch, was du machst')
      await p.fill('#name', 'MT 1')
      await p.getByLabel('Montage').check()
      await p.getByRole('button', { name: 'Los geht es' }).click()
      await p.locator('.taste').first().waitFor()
      assert.equal(await p.locator('.taste').count(), 5)
      assert.equal(await p.locator('.beispiel').count(), 0)
      for (const [weg, text] of [['#/woche', /nichts aufgenommen/], ['#/freitag', /sobald etwas für Freitag bereitliegt/], ['#/wissen', /Hier sammelt sich/], ['#/pruefen', /keine Karte/]]) {
        await nach(p, weg)
        assert.match(await p.locator('#inhalt').textContent(), text)
      }
      // Ein Tipp ohne Notiz, der Anker kommt danach.
      await nach(p, '#/erfassen')
      await p.locator('.taste', { hasText: 'Störung' }).click()
      await p.getByRole('button', { name: 'Anker setzen' }).click()
      await p.fill('#ankerwert', 'Presse 7')
      await p.keyboard.press('Enter')
      await p.locator('.gesetzt li', { hasText: 'Presse 7' }).waitFor()
      await p.locator('dialog').getByRole('button', { name: 'Fertig' }).click()
      await p.getByRole('button', { name: 'Für Freitag' }).click()
      // Der Anker gilt für die nächste Aufnahme weiter.
      await p.getByRole('button', { name: 'Fertig' }).click()
      assert.match(await p.locator('.ort').textContent(), /Presse 7/)

      await nach(p, '#/freitag')
      await p.getByRole('button', { name: 'Runde starten' }).click()
      await p.locator('.reden').waitFor()
      assert.match(await p.locator('.frage').last().textContent(), /Was war da/)
      await p.fill('#antwort', 'Presse bleibt oben stehen. Zuerst die Lichtschranke gewischt.')
      await p.getByRole('button', { name: 'Antworten' }).click()
      await p.waitForFunction(() => document.querySelectorAll('.selbst').length > 0)
      await sprich(p)
      assert.equal(await p.locator('.person').count(), 1, 'niemand prüft sich selbst')
      await p.locator('.person.neu').click()
      await p.fill('#pname', 'ME 2')
      await p.fill('#pgebiete', 'Presse 7')
      await p.locator('dialog').getByRole('button', { name: 'Speichern' }).click()
      await p.locator('.versand').waitFor()
      await p.locator('input[value=nachricht]').check()
      const text = await p.locator('.nachricht').textContent()
      assert.ok(text.includes('Lichtschranke gewischt') && !text.includes('MT 1'))
      await p.getByLabel('Dazuschreiben, wer').check()
      assert.match(await p.locator('.nachricht').textContent(), /MT 1/)
      await p.getByRole('button', { name: 'Text kopieren' }).click()
      await meldung(p, 'Kopiert')
      assert.match(await p.evaluate(() => window.abgelegt), /Lichtschranke gewischt/)

      await nach(p, '#/pruefen')
      await p.getByRole('button', { name: 'Antwort von Hand eintragen' }).click()
      await p.getByRole('button', { name: 'Eintragen', exact: true }).click()
      await meldung(p, 'Hier fehlt noch etwas')
      for (const n of ['nachvollziehbar', 'passt', 'erfahrung']) await p.locator(`.eintragen input[name$="-${n}"]`).first().check()
      await p.locator('.eintragen input[name$="-richtig"][value=nein]').check()
      await p.locator('.eintragen textarea').fill('Erst den Hauptschalter aus.')
      await p.getByRole('button', { name: 'Eintragen', exact: true }).click()
      await meldung(p, 'eingetragen')
      assert.match(await p.locator('.einwand').textContent(), /Erst den Hauptschalter aus/)
      await p.locator('.einwand a').first().click()
      assert.equal(await status(p), 'In Klärung')
      assert.match(await p.locator('.verlaufsliste').textContent(), /von Hand übertragen/)
    }))

  await fall(`${name}: zwei Fenster ändern gleichzeitig`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      const wer = await p.locator('#wer option:checked').textContent()
      const q = await auf(f.ctx, '#/woche')
      assert.equal(await q.locator('#wer option:checked').textContent(), wer, 'ein neues Fenster zeigt dieselbe Person')
      await nach(p, '#/woche')
      const zeile = (x) => x.locator('.zeile', { hasText: 'Getriebe 2' }).first()
      const feld = (x) => x.locator('.ergaenzen textarea')
      await zeile(p).getByRole('button', { name: /Ergänzen/ }).click()
      const alt = await feld(p).inputValue()
      // Während hier getippt wird, ändert das andere Fenster dieselbe Aufnahme an anderer Stelle.
      await feld(p).pressSequentially(' Mit Spiegel.')
      await zeile(q).getByRole('button', { name: /Ergänzen/ }).click()
      await q.locator('.ergaenzen').getByRole('button', { name: 'Nur für mich' }).click()
      await p.locator('.ergaenzen button[aria-pressed=true]', { hasText: 'Nur für mich' }).waitFor()
      await q.waitForFunction((t) => document.querySelector('.ergaenzen textarea').value === t, alt + ' Mit Spiegel.')
      assert.equal(await feld(p).inputValue(), alt + ' Mit Spiegel.')

      // Beide ändern im selben Moment denselben Text: Nichts verschwindet, wer zuletzt speichert, wird gefragt.
      const schreibe = (x, mehr) => feld(x).evaluate((e, mehr) => { e.value += mehr; e.dispatchEvent(new Event('input', { bubbles: true })) }, mehr)
      await p.waitForTimeout(900)
      await Promise.all([schreibe(p, ' Hier A.'), schreibe(q, ' Hier B.')])
      const nehmen = (x) => x.getByRole('button', { name: 'Meinen Text nehmen' })
      const gefragt = await Promise.any([p, q].map((x) => nehmen(x).waitFor().then(() => x)))
      const anderer = gefragt === p ? q : p
      const [meiner, seiner] = [await feld(gefragt).inputValue(), await feld(anderer).inputValue()]
      assert.notEqual(meiner, seiner)
      assert.equal(await gefragt.locator('.ergaenzen .hinweis q').textContent(), seiner)
      assert.equal(await nehmen(anderer).count(), 0)
      await nehmen(gefragt).click()
      await anderer.waitForFunction((t) => document.querySelector('.ergaenzen textarea').value === t, meiner)

      // Verschiedene Felder desselben Bausteins.
      for (const x of [p, q]) {
        await nach(x, '#/wissen')
        await x.locator('.register a', { hasText: 'Getriebe 2' }).first().click()
        await x.getByRole('link', { name: 'Bearbeiten' }).click()
        await x.locator('#btitel').waitFor()
      }
      await p.fill('#btitel', 'Getriebe 2: Öl wechseln')
      await q.locator('#bbedingungen').pressSequentially('Nur bei kaltem Getriebe') // fill bleibt in Firefox im zweiten Fenster wirkungslos
      await p.getByRole('button', { name: 'Speichern' }).click()
      await p.locator('.statuswort').waitFor()
      assert.equal(await q.inputValue('#bbedingungen'), 'Nur bei kaltem Getriebe')
      await q.getByRole('button', { name: 'Speichern' }).click()
      await q.locator('.statuswort').waitFor()
      for (const x of [p, q]) {
        await x.locator('.blatt', { hasText: 'Nur bei kaltem Getriebe' }).waitFor()
        assert.equal(await x.locator('#inhalt h1').textContent(), 'Getriebe 2: Öl wechseln')
      }
    }))

  await fall(`${name}: Neuladen mitten in der Antwort`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await p.getByRole('button', { name: 'Runde starten' }).click()
      await p.locator('#antwort').waitFor()
      const adresse = p.url()
      await p.locator('#antwort').pressSequentially('Das Rohr dahinter')
      await p.waitForTimeout(200)
      await p.reload()
      await p.locator('#antwort').waitFor()
      assert.equal(p.url(), adresse)
      assert.equal(await p.inputValue('#antwort'), 'Das Rohr dahinter')
      await p.locator('#antwort').press('End')
      await p.locator('#antwort').pressSequentially(' ist warm.')
      await p.keyboard.press('Shift+Enter')
      await p.keyboard.type('Man hört es auch.')
      await p.keyboard.press('Enter')
      await p.locator('.selbst').waitFor()
      assert.equal(await p.locator('.selbst .vorzeilen').first().textContent(), 'Das Rohr dahinter ist warm.\nMan hört es auch.')
      await p.waitForFunction(() => document.querySelector('#antwort')?.value === '')
      // Ein halb ausgefüllter Bogen übersteht es genauso.
      await werde(p, 'Beispiel ohne Rekorder')
      await nach(p, '#/pruefen')
      await p.locator('.bogen input[name$="-passt"][value=nein]').check()
      await p.locator('.bogen textarea').fill('Bei uns anders')
      await p.waitForTimeout(200)
      await p.reload()
      await p.locator('.bogen').waitFor()
      assert.ok(await p.locator('.bogen input[name$="-passt"][value=nein]').isChecked())
      assert.equal(await p.locator('.bogen textarea').inputValue(), 'Bei uns anders')
    }))

  await fall(`${name}: nach dem Abschluss weiterreden, Abgelegtes gilt nicht als geschafft`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await p.getByRole('button', { name: 'Runde starten' }).click()
      await p.locator('#antwort').waitFor()
      await nach(p, '#/freitag/schluss')
      await p.getByRole('button', { name: 'Runde abschließen' }).click()
      await meldung(p, 'Runde abgeschlossen')
      await p.locator('.register a').filter({ hasText: 'Getriebe 2: Die Ablassschraube' }).click()
      await p.getByRole('link', { name: 'Im Gespräch weitermachen' }).click()
      await p.locator('#antwort').fill('Weil sie sonst niemand findet')
      await p.locator('#antwort').press('Enter')
      await p.locator('.selbst').waitFor()
      await p.getByRole('link', { name: 'Zum Baustein', exact: true }).first().click()
      await p.getByRole('button', { name: 'Ablegen' }).click()
      await p.locator('#grund').fill('Probe')
      await p.locator('dialog').getByRole('button', { name: 'Ablegen' }).click()
      await p.getByText('Abgelegt: Probe').first().waitFor()
      assert.doesNotMatch(await p.locator('.naechstes').textContent(), /Geschafft|Getriebe/)
    }))

  await fall(`${name}: Sicherung hin und zurück, kaputte Datei`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      const liste = async () => { await nach(p, '#/wissen'); return p.locator('.register li').allTextContents() }
      const vorher = await liste()
      await werde(p, 'Beispiel Fachverantwortung') // Fremde Bausteine legt nur sie ab.
      await nach(p, '#/einstellungen')
      const [datei] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /Sicherung speichern/ }).click()])
      assert.match(datei.suggestedFilename(), /^Beispiel-freitagsrunde-\d{4}-\d\d-\d\d\.json$/)
      const pfad = `${ablage}${name}-sicherung.json`
      await datei.saveAs(pfad)

      await nach(p, '#/wissen')
      await p.locator('.register a').first().click()
      await p.getByRole('button', { name: 'Ablegen' }).click()
      await p.fill('#grund', 'Anlage ist abgebaut')
      await p.locator('dialog').getByRole('button', { name: 'Ablegen' }).click()
      await p.locator('.statuswort', { hasText: 'Abgelegt' }).waitFor()
      assert.equal((await liste()).length, vorher.length - 1)

      // Erst ansehen, dann zustimmen. Abbrechen lässt alles, wie es ist.
      await nach(p, '#/einstellungen')
      await p.setInputFiles('#datei', pfad)
      const dialog = p.locator('dialog[open]')
      await dialog.waitFor()
      assert.match(await dialog.textContent(), /6 Personen.*Bausteine/s)
      await dialog.getByRole('button', { name: 'Abbrechen' }).click()
      assert.equal((await liste()).length, vorher.length - 1)
      await nach(p, '#/einstellungen')
      await p.setInputFiles('#datei', pfad)
      await dialog.getByRole('button', { name: 'Ersetzen' }).click()
      await meldung(p, 'Eingelesen')
      assert.deepEqual(await liste(), vorher)

      const kaputt = JSON.parse(readFileSync(pfad, 'utf8'))
      const d = kaputt.daten ?? kaputt
      d.karte[0].person = 'gibtesnicht'
      writeFileSync(`${ablage}${name}-kaputt.json`, JSON.stringify(kaputt))
      for (const schlecht of [`${ablage}${name}-kaputt.json`, fileURLToPath(new URL('../package.json', import.meta.url))]) {
        await nach(p, '#/einstellungen')
        await p.setInputFiles('#datei', schlecht)
        assert.match(await dialog.textContent(), /Dein Bestand ist unverändert/)
        await dialog.getByRole('button', { name: 'Schließen', exact: true }).click()
      }
      assert.deepEqual(await liste(), vorher)
      return `${vorher.length} Bausteine`
    }))

  await fall(`${name}: nur mit der Tastatur`, () =>
    mitProfil(name, async (f) => {
      const p = await auf(f.ctx)
      // Safari erreicht Verweise und Knöpfe ab Werk nur mit der Wahltaste.
      const tab = name === 'webkit' ? 'Alt+Tab' : 'Tab'
      const fokus = () => p.evaluate(() => { const e = document.activeElement; return (e.getAttribute('aria-label') ?? e.textContent).trim() })
      const bis = async (wort) => { for (let i = 0; i < 60; i++) { await p.keyboard.press(tab); if ((await fokus()).startsWith(wort)) return } throw Error(`${wort} ist mit Tab nicht zu erreichen, zuletzt „${await fokus()}“`) }
      await bis('Beispielwoche ausprobieren')
      await p.keyboard.press('Enter')
      await p.locator('.beispiel').waitFor()
      assert.equal(await p.evaluate(() => document.activeElement.localName), 'h1', 'nach dem Wechsel steht der Fokus auf der Überschrift')
      await bis('Runde starten')
      await p.keyboard.press('Enter')
      await p.locator('#antwort').waitFor()
      for (let i = 0; i < 60 && (await p.evaluate(() => document.activeElement.id)) !== 'antwort'; i++) await p.keyboard.press(tab)
      await p.keyboard.type('Wenn es pendelt.')
      await p.keyboard.press('Enter')
      await p.locator('.selbst').first().waitFor()
      await p.waitForFunction(() => document.activeElement.id === 'antwort') // gleich weiter schreiben
      await p.keyboard.press('ControlOrMeta+k')
      await p.waitForFunction(() => document.activeElement.id === 'suche')
      await p.keyboard.type('Ölwanne')
      await p.waitForFunction(() => document.querySelectorAll('.register li').length === 1)
      await bis('1 von 3').catch(() => {})
      await p.locator('.register a').focus()
      await p.keyboard.press('Enter')
      await p.locator('.baustein').waitFor()
      // Der Dialog fängt den Fokus, Escape schließt ihn und führt zurück.
      await bis('Ablegen')
      await p.keyboard.press('Enter')
      await p.locator('dialog[open]').waitFor()
      assert.ok(await p.evaluate(() => document.querySelector('dialog').contains(document.activeElement)))
      await p.keyboard.press('Escape')
      await p.locator('dialog[open]').waitFor({ state: 'detached' })
      await p.waitForFunction(() => document.activeElement.textContent.trim() === 'Ablegen')
      // Sprungmarke
      await nach(p, '#/woche')
      await p.locator('.sprung').focus()
      await p.keyboard.press('Enter')
      assert.equal(await p.evaluate(() => document.activeElement.localName), 'h1')
    }))

  await fall(`${name}: Barrieren und Maße, alle Ansichten, hell und dunkel`, () =>
    mitProfil(name, async (f) => {
      const p = await auf(f.ctx)
      let zahl = 0
      const funde = []
      const merke = (wo) => (e) => funde.push(...(e.actual ?? [e.message]).map((t) => `${wo}: ${t}`))
      async function sieh(was) {
        for (const width of [320, 390, 768, 1440]) {
          await p.setViewportSize({ width, height: width < 700 ? 780 : 900 })
          await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))))
          await masse(p).catch(merke(`${was} bei ${width}`))
          if (width !== 390 && width !== 1440) continue
          for (const colorScheme of ['light', 'dark']) {
            await p.emulateMedia({ colorScheme })
            await barrieren(p).catch(merke(`${was} bei ${width} ${colorScheme}`))
            zahl++
          }
        }
      }
      const zu = async () => { await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('dialog[open]')) }
      await sieh('Start')
      await nach(p, '#/anfangen')
      await sieh('Anfangen')
      await nach(p, '#/')
      await p.getByRole('button', { name: 'Beispielwoche ausprobieren' }).click()
      await p.locator('.beispiel').waitFor()
      await sieh('Briefing')
      await nach(p, '#/erfassen')
      await sieh('Erfassen')
      await p.locator('.taste').nth(1).click()
      await p.locator('.gemerkt').waitFor()
      await sieh('Ergänzen')
      await p.locator('.ankerzeile button').click()
      await p.locator('dialog[open]').waitFor()
      await sieh('Anker')
      await zu()
      await nach(p, '#/woche')
      await p.locator('.zeile button[aria-expanded]').first().click()
      await sieh('Woche')
      // Eine unentschiedene Aufnahme bringt zwei Tasten nebeneinander mit.
      await werde(p, 'Beispiel Innendienst')
      await sieh('Woche mit offener Aufnahme')
      await nach(p, '#/freitag')
      await p.locator('.unentschieden').waitFor()
      await sieh('Vorschau mit offener Aufnahme')
      await werde(p, 'Beispiel Montage')
      await nach(p, '#/freitag')
      await p.getByRole('button', { name: 'Runde starten' }).click()
      await p.locator('.reden').waitFor()
      await sieh('Gespräch')
      while ((await dran(p)) !== 'station') { const k = await dran(p); await p.getByRole('button', { name: 'Überspringen' }).click(); await p.waitForFunction((alt) => document.querySelector('.reden > li:last-child').dataset.k !== alt, k) }
      await sieh('Station')
      await sprich(p, 'vergleich')
      await sieh('Vergleich')
      await sprich(p)
      await sieh('Entwurf')
      await p.getByRole('button', { name: 'Antwort ändern' }).or(p.getByRole('button', { name: /^Doch beantworten/ })).first().click()
      await sieh('Ändern')
      await p.getByRole('button', { name: 'Abbrechen' }).click()
      await p.locator('.person').first().click()
      await p.locator('dialog[open]').waitFor()
      await sieh('Versand')
      await zu()
      await nach(p, '#/freitag/schluss')
      await sieh('Abschluss')
      await werde(p, 'Beispiel ohne Rekorder')
      await nach(p, '#/pruefen')
      await p.locator('.bogen input').first().check()
      await sieh('Prüfen')
      await werde(p, 'Beispiel Fachverantwortung')
      await p.locator('.einwand form').waitFor()
      await sieh('Einwand klären')
      await nach(p, '#/wissen')
      await sieh('Wissen')
      await p.locator('.register a', { hasText: 'Pumpe B3' }).last().click()
      await p.getByLabel('Bei jedem Satz zeigen').check()
      for (const s of await p.locator('summary').all()) await s.click()
      await sieh('Baustein')
      await p.getByRole('link', { name: 'Bearbeiten' }).click()
      await p.locator('#btitel').waitFor()
      await sieh('Bearbeiten')
      await nach(p, '#/kollegium')
      await sieh('Kollegium')
      await p.getByRole('button', { name: 'Beispiel Montage ändern' }).click()
      await p.locator('dialog[open]').waitFor()
      await sieh('Person')
      await zu()
      await nach(p, '#/einstellungen')
      await sieh('Einstellungen')
      await nach(p, '#/hilfe')
      for (const s of await p.locator('summary').all()) await s.click()
      await p.getByRole('button', { name: 'Browser prüfen' }).click()
      await p.locator('.probe').waitFor()
      await sieh('Hilfe')
      if (funde.length) throw Error(funde.join('\n'))
      return `${zahl} Läufe von axe`
    }))

  await fall(`${name}: unerwarteter Fehler, gesperrter Speicher`, async () => {
    const f = await profil(name)
    try {
      const p = await insBeispiel(f.ctx)
      await nach(p, '#/woche')
      await p.evaluate(() => void setTimeout(() => { throw Error('Probe Ausnahme') }))
      await meldung(p, 'Was du eingegeben hast, ist gesichert')
      await p.getByRole('button', { name: 'Meldung schließen' }).click()
      await p.evaluate(() => void Promise.reject(Error('Probe Versprechen')))
      await meldung(p, 'Da ist etwas schiefgegangen')
      // Weiterarbeiten geht.
      await nach(p, '#/erfassen')
      await p.locator('.taste').first().click()
      await p.locator('.gemerkt').waitFor()
      // Bricht das Zeichnen jedes Mal ab, bleibt weder eine leere noch eine hängende Seite.
      await p.evaluate(() => {
        const echt = Object.getOwnPropertyDescriptor(Intl.DateTimeFormat.prototype, 'format')
        Object.defineProperty(Intl.DateTimeFormat.prototype, 'format', { configurable: true, get() { throw Error('Probe Zeichnen') } })
        window.heile = () => Object.defineProperty(Intl.DateTimeFormat.prototype, 'format', echt)
        location.hash = '#/wissen'
      })
      await p.getByRole('heading', { name: 'Diese Ansicht klemmt' }).waitFor()
      await meldung(p, 'Da ist etwas schiefgegangen')
      await p.evaluate(() => heile())
      await p.getByRole('link', { name: 'Zur Woche' }).click()
      await p.locator('.bandbild').waitFor()
      // Firefox nennt bei console.error(fehler) nur „Error“.
      assert.deepEqual(f.fehler.filter((t) => !t.includes('Probe') && t !== 'Konsole Error'), [])
      assert.ok(f.fehler.some((t) => t.includes('Probe')), 'der Test hat wirklich Fehler ausgelöst')

      // Ohne IndexedDB läuft alles weiter und sagt es auf jeder Seite.
      const q = await f.ctx.newPage()
      await q.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }))
      await q.goto(APP + '#/woche')
      await q.locator('.dauerhinweis').waitFor()
      assert.match(await q.locator('.dauerhinweis').textContent(), /keinen Speicher frei/)
      await q.evaluate(() => void setTimeout(() => { throw Error('Probe Ausnahme') }))
      await meldung(q, 'nicht gesichert')
    } finally {
      await f.ctx.close()
      rmSync(f.ort, { recursive: true, force: true })
    }
  })

  await fall(`${name}: Tonnotiz in der Oberfläche`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await nach(p, '#/erfassen')
      await p.locator('.taste').first().click()
      if (!NIMMT_AUF[name]) {
        // WebKit hat kein falsches Mikrofon. Geprüft wird, dass ohne Recht der Textweg offen bleibt.
        await p.evaluate(() => (navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('x', 'NotAllowedError') }))
        await p.getByRole('button', { name: 'Aufsprechen' }).click()
        await meldung(p, 'tippen')
        await p.locator('.ergaenzen textarea').fill('Dann eben so')
        return 'nur der Weg ohne Mikrofon'
      }
      await p.getByRole('button', { name: 'Aufsprechen' }).click()
      await p.locator('.ton.an .ziffern', { hasText: /^[2-9] von 60 s/ }).waitFor()
      await p.locator('.ton.an button').click()
      await p.getByRole('button', { name: 'Anhören' }).click()
      await p.getByRole('button', { name: 'Anhalten' }).click()
      await nach(p, '#/einstellungen')
      await p.getByRole('button', { name: /mit 1 Tonnotiz/ }).waitFor()
      await nach(p, '#/woche')
      await p.locator('.zeile', { hasText: 'Aufgesprochen' }).getByRole('button', { name: /Ergänzen/ }).click()
      await p.getByRole('button', { name: 'Ton löschen' }).click()
      await p.getByRole('button', { name: 'Aufsprechen' }).waitFor()
    }, NIMMT_AUF[name]))

  await fall(`${name}: Druck zeigt den Baustein und sonst nichts`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await nach(p, '#/wissen')
      await p.locator('.register a').first().click()
      await p.locator('.baustein').waitFor()
      await p.emulateMedia({ media: 'print', colorScheme: 'dark' })
      for (const s of ['.leiste', '.beispiel', '.stand', '.verlaufsliste', 'a.zurueck']) assert.equal(await p.locator(s).first().isVisible(), false, s)
      for (const s of ['.streifen.druck h1', '.schritte', '.nurdruck']) assert.ok(await p.locator(s).first().isVisible(), s)
      assert.match(await p.locator('.nurdruck').textContent(), /Noch nicht freigegeben/)
      assert.equal(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(255, 255, 255)')
    }))

  // Ab hier Fälle aus der Nachprüfung. Jeder scheiterte an der Fassung davor.

  await fall(`${name}: Widerspruch fällt auch beim Bearbeiten auf, ein Einwand übersteht die Klärung`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const alt = fertig(w, 'Druck schwankt am Manometer. Zuerst die Steuerung neu gestartet.', {}, w.b)
      w.karte(alt, w.c, JA)
      w.aendere('baustein', alt.id, (x) => gibFrei(x, w.fach, w.daten))
      const neu = fertig(w, 'Zuerst den Bypass geprüft.')
      assert.ok(!w.verbindungen(neu).some((v) => v.vorschlag.art === 'widerspricht'))
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Montage')
      await nach(p, `#/wissen/${neu.id}/bearbeiten`)
      await p.fill('#bausloeser', 'Druck schwankt am Manometer.')
      await p.getByRole('button', { name: 'Speichern' }).click()
      await p.locator('[data-k=vergleich] .verdacht', { hasText: 'Hier stimmt vielleicht etwas nicht überein' }).waitFor()
      await p.locator('.antworten [data-k=widerspricht]').click()
      const streit = p.locator('.verbindung[data-art=widerspricht]')
      await p.getByRole('button', { name: 'Klärung festhalten' }).waitFor()
      // Ablegen räumt den Widerspruch mit weg. Das steht vorher da.
      await p.getByRole('button', { name: 'Ablegen' }).click()
      await p.locator('dialog .hinweis', { hasText: 'Mit dem Ablegen fällt er weg' }).waitFor()
      await p.keyboard.press('Escape')
      // Einordnen kann auch die Fachverantwortung, falls niemand mehr da ist, der es festgehalten hat.
      await werde(p, 'Fachverantwortung')
      await streit.getByText('Einordnung ändern').waitFor()
      await werde(p, 'Montage')

      // Jemand sagt Nein. Der Satz, wann welcher Weg gilt, räumt das nicht weg.
      await p.getByText('Karte verschicken').click()
      await p.locator('.person', { hasText: 'Montage zwei' }).click()
      await p.locator('input[value=app]').check()
      await p.locator('dialog').getByRole('button', { name: 'Karte hinlegen' }).click()
      await p.locator('dialog[open]').waitFor({ state: 'detached' })
      await werde(p, 'Montage zwei')
      await nach(p, '#/pruefen')
      for (const [n, wert] of [['nachvollziehbar', 'ja'], ['passt', 'ja'], ['richtig', 'nein'], ['erfahrung', 'selbst']]) await p.locator(`.bogen input[name$="-${n}"][value=${wert}]`).check()
      await p.locator('.bogen textarea').fill('Neustart ist gefährlich')
      await p.getByRole('button', { name: 'Antwort abgeben' }).click()
      await meldung(p, 'die Antwort ist eingetragen')
      await werde(p, 'Montage')
      await p.fill('.klaeren textarea', 'Neustart nur im Sommer.')
      await p.getByRole('button', { name: 'Klärung festhalten' }).click()
      await p.locator('.klaeren').waitFor({ state: 'detached' })
      await p.locator('.einwand', { hasText: 'Neustart ist gefährlich' }).waitFor()
      await nach(p, '#/wissen/' + neu.id)
      const zeile = p.locator('.verlaufsliste li', { hasText: 'Montage zwei antwortet' })
      assert.doesNotMatch(await zeile.textContent(), /zählt nicht mehr/)
    }))

  await fall(`${name}: Zusammenführen sagt, was dagegen spricht und was verloren geht`, () =>
    mitProfil(name, async (f) => {
      const text = 'Tor bleibt auf halber Höhe stehen. Die Lichtschranke gereinigt.'
      const w = welt()
      const alt = fertig(w, text, {}, w.a)
      w.karte(alt, w.b, JA)
      w.aendere('baustein', alt.id, (x) => gibFrei(x, w.fach, w.daten))
      w.notiz(w.b, text)
      const [neu] = w.runde(w.b)
      w.anwenden(aendereInhalt(w.daten, neu.id, VOLL, w.b))
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Mechatronik')
      await nach(p, '#/wissen/' + neu.id)
      // Wer den alten bestätigt hat, hat ihn danach miterfasst. Das Urteil fällt weg, auch ohne neuen Text.
      const block = p.locator('.verbindung')
      await block.getByText('Wort für Wort gleich').waitFor()
      assert.deepEqual(await block.locator('.antworten button.haupt').allTextContents(), ['DasselbeNur noch einmal aufgenommen'])
      assert.equal(await block.getByRole('button', { name: 'Zusammenführen' }).count(), 0, 'erst sagt ein Mensch, dass es dasselbe ist')
      await block.locator('.antworten [data-k=gleich]').click()
      await block.locator('.hinweis', { hasText: 'ist freigegeben. Danach muss es noch einmal jemand ansehen' }).waitFor()
      assert.match(await block.locator('.zusammen').textContent(), /Inhaltlich kommt nichts dazu/)

      // Mit einem offenen Nein geht es nicht.
      w.karte(neu, w.c, { ...JA, richtig: 'nein', kommentar: 'Das ist gefährlich falsch' })
      await liesBestand(p, w)
      await werde(p, 'Mechatronik')
      await nach(p, '#/wissen/' + neu.id)
      await block.locator('.antworten [data-k=gleich]').click()
      await block.locator('.hinweis', { hasText: /^Zusammenführen geht gerade nicht\. Gegen „.+“ ist noch ein Einwand offen/ }).waitFor()
      assert.equal(await block.getByRole('button', { name: 'Zusammenführen' }).count(), 0)
    }))

  await fall(`${name}: Abgelegtes nimmt nichts mehr an und sagt es`, () =>
    mitProfil(name, async (f) => {
      const text = 'Tor bleibt auf halber Höhe stehen. Die Lichtschranke gereinigt.'
      const w = welt()
      const alt = fertig(w, text)
      const karte = w.karte(alt, w.c)
      w.aendere('baustein', alt.id, (x) => legeAb(x, 'Anlage abgebaut', w.a, w.daten))
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Mechatronik')
      await nach(p, '#/pruefen')
      await p.fill('#code', alsCode({ karte: karte.id, stand: karte.stand, ...JA, richtig: 'nein', kommentar: 'Achtung', zeit: JETZT.toISOString() }))
      assert.match(await p.locator('.fund').textContent(), /inzwischen abgelegt: Anlage abgebaut/)
      await p.getByRole('button', { name: 'Antwort übernehmen' }).click()
      await meldung(p, 'erreicht hier niemanden mehr')
    }))

  await fall(`${name}: Einordnung ändern, Abgewiesenes bleibt zu sehen`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await p.getByRole('button', { name: 'Runde starten' }).click()
      await p.locator('.reden').waitFor()
      const id = p.url().split('/').at(-1)
      // Ist die erfassende Person nicht da, kommt auch die Fachverantwortung weiter.
      await werde(p, 'Beispiel Fachverantwortung')
      await nach(p, '#/wissen/' + id)
      const block = p.locator('.verbindung')
      await block.getByRole('button', { name: 'Passt zusammen' }).click()
      await block.getByText('Ansehen oder ändern').click()
      await block.getByRole('button', { name: 'Kein Zusammenhang' }).click()
      await p.getByText('1 Vermutung abgewiesen').click()
      await block.getByText('Ansehen oder ändern').click()
      await block.getByRole('button', { name: 'Widerspricht sich' }).click()
      await p.locator('dialog[open]').getByRole('button', { name: 'Ändern' }).click()
      await p.locator('section > .verbindung[data-art=widerspricht]').waitFor()
      await p.getByRole('button', { name: 'Klärung festhalten' }).waitFor()

      // Den Gegenspieler ablegen darf nicht, wer nur den eigenen Baustein durchbringen will.
      const gegen = await p.locator('.verbindung .wegseite').last().locator('a').getAttribute('href')
      await nach(p, gegen)
      await p.getByRole('button', { name: 'Ablegen' }).click()
      assert.match(await p.locator('dialog[open] .hinweis').textContent(), /Offen ist noch ein Widerspruch/)
      await p.fill('#grund', 'Probe')
      await p.locator('dialog').getByRole('button', { name: 'Ablegen' }).click()
      await p.locator('.statuswort', { hasText: 'Abgelegt' }).waitFor()
      await nach(p, '#/wissen/' + id)
      await block.waitFor()
      assert.equal(await block.locator('.antworten').count(), 0, 'an Abgelegtem gibt es nichts einzuordnen')
      await werde(p, 'Beispiel Montage')
      await nach(p, gegen)
      assert.equal(await p.getByRole('button', { name: /Ablegen|hervorholen/ }).count(), 0)
    }))

  await fall(`${name}: Angefangenes gehört der Person, die es angefangen hat`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await werde(p, 'Beispiel Mechatronik')
      await nach(p, '#/pruefen')
      await p.getByRole('button', { name: 'Antwort von Hand eintragen' }).click()
      for (const n of ['nachvollziehbar', 'passt', 'richtig', 'erfahrung']) await p.locator(`.eintragen input[name$="-${n}"]`).first().check()
      await werde(p, 'Beispiel ohne Rekorder')
      await p.locator('.pruefkarte .bogen').waitFor()
      assert.equal(await p.locator('.pruefkarte input:checked').count(), 0)

      await werde(p, 'Beispiel Fachverantwortung')
      await nach(p, '#/wissen')
      await p.locator('.register a', { hasText: 'Getriebe 2' }).click()
      await p.getByRole('link', { name: 'Bearbeiten' }).click()
      await p.fill('#bbedingungen', 'Nur bei kaltem Getriebe')
      await werde(p, 'Beispiel Montage')
      await p.waitForFunction(() => document.querySelector('#bbedingungen').value === '')
      await werde(p, 'Beispiel Fachverantwortung')
      await p.waitForFunction(() => document.querySelector('#bbedingungen').value === 'Nur bei kaltem Getriebe')
    }))

  await fall(`${name}: Fällt die gewählte Person weg, handelt niemand für sie`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await werde(p, 'Beispiel Fachverantwortung')
      await nach(p, '#/wissen')
      await p.locator('.register a').first().click()
      await p.locator('.baustein').waitFor()
      const kuratiert = async (x) => { await nach(x, '#/wissen'); return x.locator('.register li', { hasText: 'Kuratiertes Erfahrungswissen' }).count() }
      const q = await auf(f.ctx, '#/kollegium')
      const aendere = async (haken) => {
        await nach(q, '#/kollegium')
        await q.getByRole('button', { name: 'Beispiel Fachverantwortung ändern' }).click()
        await q.locator('dialog').getByLabel(haken).uncheck()
        await q.locator('dialog').getByRole('button', { name: 'Speichern' }).click()
        await q.locator('dialog[open]').waitFor({ state: 'detached' })
      }
      // Wer die Verantwortung abgibt, nimmt frühere Freigaben nicht mit.
      const vorher = await kuratiert(q)
      await aendere('Trägt Fachverantwortung')
      assert.equal(await kuratiert(q), vorher)
      await aendere('Gehört noch dazu')
      await p.getByRole('heading', { name: 'Wer arbeitet jetzt?' }).waitFor()
      assert.match(await p.locator('#inhalt').textContent(), /„Beispiel Fachverantwortung“ ist nicht mehr dabei/)
      assert.equal(await p.locator('#wer option:checked').textContent(), 'Bitte wählen')
      await p.locator('.person', { hasText: 'Beispiel Montage' }).click()
      await p.locator('.baustein').waitFor()
      assert.equal(await p.locator('#wer option:checked').textContent(), 'Beispiel Montage')
    }))

  await fall(`${name}: Die letzte Person bleibt`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      for (const x of [w.b, w.c, w.fach, w.buero]) w.aendere('person', x.id, (s) => ({ ...s, aktiv: false }))
      const p = await mitBestand(f.ctx, w)
      await nach(p, '#/kollegium')
      await p.getByRole('button', { name: 'Montage ändern' }).click()
      await p.locator('dialog').getByLabel('Gehört noch dazu').uncheck()
      await p.locator('dialog').getByRole('button', { name: 'Speichern' }).click()
      await meldung(p, 'Das ist die letzte Person')
      // Ein liegen gelassener Dialog sagt beim nächsten Öffnen, dass nichts davon gespeichert ist.
      await p.keyboard.press('Escape')
      await p.getByRole('button', { name: 'Montage ändern' }).click()
      await p.locator('dialog .hinweis', { hasText: 'nicht gespeichert' }).waitFor()
      await p.getByRole('button', { name: 'Verwerfen' }).click()
      assert.ok(await p.locator('dialog').getByLabel('Gehört noch dazu').isChecked())
    }))

  await fall(`${name}: Zurückholen bringt den eben getippten Text mit`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await nach(p, '#/erfassen')
      await p.locator('.taste').first().click()
      // Ein schneller Tipp: Das Feld wird verlassen und speichert noch, da ist die Taste schon gedrückt.
      await p.locator('.ergaenzen textarea').evaluate((e) => {
        e.value = 'Riemen quietscht'
        for (const art of ['input', 'change']) e.dispatchEvent(new Event(art, { bubbles: true }))
        ;[...document.querySelectorAll('button')].find((b) => b.textContent.includes('Rückgängig')).click()
      })
      await meldung(p, 'Aufnahme gelöscht')
      await p.getByRole('button', { name: 'Zurückholen' }).click()
      await p.waitForFunction(() => document.querySelector('.ergaenzen textarea')?.value === 'Riemen quietscht')
    }))

  await fall(`${name}: Ein getippter Ort geht mit „Fertig“ nicht verloren, die Meldung verdeckt keine Taste`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await p.setViewportSize({ width: 390, height: 844 })
      await nach(p, '#/erfassen')
      await p.locator('.taste').first().click()
      await p.locator('.ankerzeile button').click()
      await p.waitForFunction(() => document.activeElement.id === 'ankerwert')
      assert.ok((await p.locator('#ankerwert').boundingBox()).width > 250)
      await p.keyboard.type('Flansch DN80 Bühne Süd')
      await p.locator('dialog').getByRole('button', { name: 'Fertig' }).click()
      await p.locator('.ankerzeile', { hasText: 'Flansch DN80 Bühne Süd' }).waitFor()
      await p.getByRole('button', { name: 'Rückgängig' }).click()
      await meldung(p, 'Aufnahme gelöscht')
      const [m, t] = [await p.locator('.meldung').boundingBox(), await p.locator('.tastatur').boundingBox()]
      assert.ok(m.y + m.height <= t.y, `die Meldung endet bei ${m.y + m.height}, die Tasten beginnen bei ${t.y}`)
    }))

  await fall(`${name}: zwei Fenster an derselben Frage, an denselben Ankern, an derselben Person`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await p.getByRole('button', { name: 'Runde starten' }).click()
      await p.locator('#antwort').waitFor()
      const q = await auf(f.ctx, p.url().slice(APP.length))
      await q.locator('#antwort').waitFor()
      const tippe = (x, text) => x.locator('#antwort').evaluate((e, text) => { e.value = text; e.dispatchEvent(new Event('input', { bubbles: true })) }, text)
      const fremd = (x) => x.locator('.hinweis', { hasText: 'Dazu steht schon eine andere Antwort da' })
      // Im selben Moment: Eine Antwort steht, die andere wird gefragt.
      await Promise.all([tippe(p, 'EINS auf Frage eins.'), tippe(q, 'ZWEI auf Frage eins.')])
      await Promise.all([p, q].map((x) => x.locator('.pult form').evaluate((e) => e.requestSubmit())))
      const zweiter = await Promise.any([p, q].map((x) => fremd(x).waitFor().then(() => x)))
      const erster = zweiter === p ? q : p
      const [steht, mein] = [await zweiter.locator('.hinweis q').textContent(), await zweiter.inputValue('#antwort')]
      assert.deepEqual([steht, mein].sort(), ['EINS auf Frage eins.', 'ZWEI auf Frage eins.'])
      await zweiter.waitForTimeout(700) // So lange braucht jeder, um beide Antworten zu lesen.
      await zweiter.getByRole('button', { name: 'Meine nehmen' }).click()
      await erster.locator('.selbst', { hasText: mein }).waitFor()
      // Wer noch tippt, während das andere Fenster antwortet, behält den Text und kann verzichten.
      await fremd(zweiter).waitFor({ state: 'detached' })
      await tippe(zweiter, 'Halb fertiger Gedanke')
      await tippe(erster, 'Antwort auf Frage zwei.')
      await erster.locator('.pult form').evaluate((e) => e.requestSubmit())
      await fremd(zweiter).waitFor()
      assert.equal(await zweiter.inputValue('#antwort'), 'Halb fertiger Gedanke')
      await zweiter.getByRole('button', { name: 'Die andere lassen' }).click()
      await zweiter.locator('.selbst', { hasText: 'Antwort auf Frage zwei.' }).waitFor()

      // Zwei Anker zur selben Zeit: Beide bleiben.
      for (const x of [p, q]) {
        await werde(x, 'Beispiel Mechatronik')
        await nach(x, '#/woche')
        await x.locator('.zeile', { hasText: 'Öltemperatur' }).getByRole('button', { name: /Ergänzen/ }).click()
        await x.locator('.ankerzeile button').click()
        await x.locator('#ankerwert').waitFor()
      }
      const setze = (x, text) => x.locator('#ankerwert').evaluate((e, text) => { e.value = text; e.dispatchEvent(new Event('input', { bubbles: true })); e.form.requestSubmit() }, text)
      await Promise.all([setze(p, 'Halle A'), setze(q, 'Halle B')])
      for (const x of [p, q]) for (const t of ['Halle A', 'Halle B']) await x.locator('.gesetzt li', { hasText: t }).waitFor()

      // Personenangaben: Wer später speichert, sieht zuerst, was inzwischen dasteht.
      for (const x of [p, q]) {
        await x.keyboard.press('Escape')
        await nach(x, '#/kollegium')
        await x.getByRole('button', { name: 'Beispiel Innendienst ändern' }).click()
        await x.locator('#pgebiete').waitFor()
      }
      const gebiete = (x, text) => x.locator('#pgebiete').evaluate((e, text) => { e.value = text; e.dispatchEvent(new Event('input', { bubbles: true })) }, text)
      await gebiete(q, 'Aus Fenster B')
      await gebiete(p, 'Aus Fenster A')
      await p.locator('dialog').getByRole('button', { name: 'Speichern' }).click()
      await p.locator('dialog[open]').waitFor({ state: 'detached' })
      await q.locator('dialog .hinweis q', { hasText: 'Aus Fenster A' }).waitFor()
      assert.equal(await q.inputValue('#pgebiete'), 'Aus Fenster B')
      await q.getByRole('button', { name: 'Meine Angaben nehmen' }).click()
      await q.locator('dialog').getByRole('button', { name: 'Speichern' }).click()
      await p.locator('.leute li', { hasText: 'Aus Fenster B' }).waitFor()
    }))

  await fall(`${name}: Antwort ändern, abbrechen, entfernen, zurückholen`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await p.getByRole('button', { name: 'Runde starten' }).click()
      await p.locator('#antwort').waitFor()
      await p.fill('#antwort', SAETZE[0])
      await p.keyboard.press('Enter')
      const satz = p.locator('.selbst .vorzeilen', { hasText: SAETZE[0] })
      await satz.waitFor()
      const aendern = () => p.getByRole('button', { name: /^Antwort ändern/ }).click()
      await aendern()
      assert.equal(await p.inputValue('#antwort'), SAETZE[0])
      assert.equal(await p.getByRole('button', { name: 'Überspringen' }).count(), 0)
      await p.getByRole('button', { name: 'Abbrechen' }).click()
      await satz.waitFor()
      await aendern()
      await p.getByRole('button', { name: 'Antwort entfernen' }).click()
      await meldung(p, 'Antwort entfernt')
      assert.equal(await satz.count(), 0)
      await p.getByRole('button', { name: 'Zurückholen' }).click()
      await satz.waitFor()
    }))

  await fall(`${name}: Ein zweites Enter stimmt nichts zu, der Fokus bleibt im Gespräch`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await p.getByRole('button', { name: 'Runde starten' }).click()
      await p.locator('#antwort').waitFor()
      for (let k; (k = await dran(p)) !== 'station'; ) {
        await p.fill('#antwort', 'Den zweiten Hahn übersieht man leicht.')
        await p.keyboard.press('Enter')
        await p.waitForFunction((alt) => document.querySelector('.reden > li:last-child').dataset.k !== alt, k)
      }
      assert.ok(await p.evaluate(() => document.activeElement.matches('.reden .frage')), 'der Fokus steht auf der Frage')
      await sprich(p, 'vergleich')
      await p.keyboard.press('Enter')
      await p.waitForTimeout(200)
      assert.equal(await dran(p), 'vergleich', 'verglichen wird nur mit Absicht')
      const wo = () => p.evaluate(() => document.activeElement === document.body ? 'nirgends' : document.activeElement.className || document.activeElement.localName)
      assert.equal(await wo(), 'frage')
      await ausgeruht(p)
      await p.locator('.antworten [data-k=widerspricht]').press('Enter')
      await p.locator('.klaeren').waitFor()
      assert.equal(await wo(), 'frage')
      // Dasselbe gilt überall, wo der Knopf mit der Handlung verschwindet.
      await nach(p, '#/woche')
      const zeilen = p.locator('.tag li.zeile')
      await zeilen.first().waitFor()
      await nach(p, '#/erfassen')
      await p.locator('.taste').first().press('Enter')
      await p.getByRole('button', { name: 'Rückgängig' }).press('Enter')
      await meldung(p, 'Aufnahme gelöscht')
      assert.notEqual(await wo(), 'nirgends')
      await werde(p, 'Beispiel ohne Rekorder')
      await nach(p, '#/pruefen')
      for (const n of ['nachvollziehbar', 'passt', 'richtig', 'erfahrung']) await p.locator(`.bogen input[name$="-${n}"]`).first().check()
      await p.getByRole('button', { name: 'Antwort abgeben' }).press('Enter')
      await meldung(p, 'die Antwort ist eingetragen')
      assert.notEqual(await wo(), 'nirgends')
    }))

  await fall(`${name}: Offenes steht am Freitag oben, Wiederkommen führt zum offenen Schritt`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      w.aendere('person', w.a.id, (x) => ({ ...x, rekorder: true }))
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Montage')
      await p.setViewportSize({ width: 390, height: 844 })
      const tippe = async (n) => { await nach(p, '#/erfassen'); await p.locator('.taste').nth(n).click(); await p.locator('.gemerkt').waitFor(); await p.getByRole('button', { name: 'Fertig' }).click() }
      await tippe(0)
      await tippe(1)
      await nach(p, '#/freitag')
      assert.match(await p.locator('.vorspann').textContent(), /2 Aufnahmen warten auf deine Entscheidung/)
      await p.getByRole('button', { name: 'Alle für Freitag' }).click()
      await p.getByRole('button', { name: 'Runde starten' }).click()
      await p.locator('#antwort').waitFor()
      const hier = p.url()
      // Was während der Runde dazukommt und offen ist, wird genannt, nur nicht mit einer falschen Zahl.
      assert.equal(await p.locator('[data-k=neu]').count(), 0)
      await tippe(2)
      await nach(p, new URL(hier).hash)
      await p.locator('[data-k=offen]', { hasText: '1 neue Aufnahme wartet' }).waitFor()
      const gang = await sprich(p)
      assert.ok(gang.length > 3)

      await p.getByRole('button', { name: 'Später entscheiden' }).click()
      await p.waitForFunction(() => document.querySelector('.reden > li:last-child').dataset.k === 'ende')
      await nach(p, '#/freitag/schluss')
      // „Später“ schickt keine Karte.
      const kopf = await p.locator('.kopfseite').textContent()
      assert.match(kopf, /1 Karte ist noch nicht verschickt/)
      assert.doesNotMatch(kopf, /anderen dran/)
      await p.locator('.register a', { hasText: 'Karte verschicken' }).click()
      await p.locator('.bisher').waitFor()
      assert.equal(await p.locator('.bisher').evaluate((e) => e.open), false)
      await p.waitForFunction(() => { const r = document.querySelector('.personen, .personenwahl, .person').getBoundingClientRect(); return r.top < innerHeight })
      return `${gang.length} Schritte im ersten Gespräch`
    }))

  await fall(`${name}: Drei Punkte auf einer Seite, „weiß nicht“ zählt nicht, im Büro ein Tipp`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      const zurStation = async (wer) => {
        await werde(p, wer)
        await nach(p, '#/freitag')
        await p.getByRole('button', { name: 'Runde starten' }).click()
        await p.locator('.reden').waitFor()
        while ((await dran(p)) !== 'station') {
          const k = await dran(p)
          await p.getByRole('button', { name: 'Überspringen' }).click()
          await p.waitForFunction((alt) => document.querySelector('.reden > li:last-child').dataset.k !== alt, k)
        }
      }
      await zurStation('Beispiel Montage')
      const feld = (k) => p.locator(`.station [data-k=${k}]`)
      await feld('hilfsmittel').locator('textarea').fill('weiß nicht')
      await feld('sicherheit').locator('textarea').fill('weiß nicht')
      await p.getByRole('button', { name: 'Festhalten' }).click()
      await meldung(p, 'Das lässt einen Punkt offen')
      assert.equal(await dran(p), 'station')
      assert.equal(await p.getByRole('button', { name: 'Trifft hier nicht zu' }).count(), 0, 'in der Werkstatt gibt es die Abkürzung nicht')
      await zurStation('Beispiel Innendienst')
      await p.getByRole('button', { name: 'Trifft hier nicht zu' }).click()
      await p.waitForFunction(() => document.querySelector('.reden > li:last-child').dataset.k !== 'station')
      await nach(p, p.url().split('/').slice(-2).join('/').replace(/^#?\/?freitag/, '#/wissen'))
      const blatt = await p.locator('.blatt').textContent()
      assert.match(blatt, /Als nicht sicherheitskritisch eingestuft/)
      assert.equal(blatt.match(/Keine nötig/g).length, 2)
    }))

  await fall(`${name}: Die Einstufung steht am Baustein, samt dem, was dagegen spricht`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const b = fertig(w, 'Im Schaltschrank bei 400 V die Klemme nachgezogen.')
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Fachverantwortung')
      await nach(p, '#/wissen/' + b.id)
      const sicher = await p.locator('.blatt .sicher').textContent()
      assert.match(sicher, /Als nicht sicherheitskritisch eingestuft/)
      assert.match(sicher, /Im Text steht aber „/)
    }))

  await fall(`${name}: Der angekündigte Rest gilt nicht als neu`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      w.aendere('person', w.a.id, (x) => ({ ...x, rekorder: true }))
      const lagen = ['Lager pfeift beim Anlauf', 'Riemen quietscht nach dem Start', 'Anzeige bleibt dunkel', 'Ventil klemmt halb offen', 'Dichtung tropft am Flansch', 'Sensor meldet falschen Wert', 'Motor brummt im Stand', 'Schütz klappert', 'Kette springt über', 'Deckel schließt schief', 'Bremse greift spät', 'Lüfter bleibt stehen']
      lagen.forEach((t, i) => w.notiz(w.a, `${t}. Zuerst das Teil ${i} getauscht.`, { wert: `Anlage ${i}`, tag: 14 + (i % 4) }))
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Montage')
      await nach(p, '#/freitag')
      const rest = await p.locator('section', { hasText: 'Bleibt für das nächste Mal' }).locator('ul li').count()
      assert.ok(rest > 1)
      await p.getByRole('button', { name: 'Runde starten' }).click()
      await p.locator('#antwort').waitFor()
      assert.equal(await p.locator('#inhalt', { hasText: 'Seit dem Start' }).count(), 0)
      await nach(p, '#/freitag/schluss')
      await p.locator('.hinweis', { hasText: `${rest} Aufnahmen passten nicht mehr in die zehn Minuten` }).waitFor()
      const themen = await p.locator('.register li').count()
      await nach(p, '#/erfassen')
      await p.locator('.taste').first().click()
      await p.locator('.ergaenzen textarea').fill('Tor klemmt. Zuerst die Schiene gereinigt.')
      await p.getByRole('button', { name: 'Für Freitag' }).click()
      await p.getByRole('button', { name: 'Fertig' }).click()
      await nach(p, '#/freitag/schluss')
      await p.locator('[data-k=neu]', { hasText: '1 Aufnahme' }).waitFor()
      await p.getByRole('button', { name: 'Mit aufnehmen' }).click()
      await p.locator('.reden').waitFor()
      await nach(p, '#/freitag/schluss')
      assert.equal(await p.locator('.register li').count(), themen + 1, 'der Rest kommt nicht mit')
      return `${themen} Themen, ${rest} für das nächste Mal`
    }))

  await fall(`${name}: Ein Einwand kommt bei der Person an, die es festgehalten hat`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await werde(p, 'Beispiel Außendienst')
      await nach(p, '#/pruefen')
      assert.equal(await p.locator('.bereiche [data-k=pruefen] .zahl').textContent(), '1')
      await p.locator('.einwand').getByRole('link', { name: 'Baustein ändern' }).click()
      await p.locator('#btitel').waitFor()
    }))

  await fall(`${name}: Ein beschädigter Eintrag, trotzdem eine brauchbare Sicherung`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await p.getByRole('button', { name: 'Runde starten' }).click()
      await p.locator('.reden').waitFor()
      const id = (await p.evaluate(() => location.hash)).split('/')[2]
      // An diesem Baustein hängen Runde, Aufnahme und Verbindung. Sie zeigen danach ins Leere.
      await p.evaluate((id) => new Promise((ok, nein) => {
        const r = indexedDB.open('freitagsrunde-beispiel')
        r.onsuccess = () => {
          const t = r.result.transaction('baustein', 'readwrite')
          const lager = t.objectStore('baustein')
          lager.get(id).onsuccess = (e) => lager.put({ ...e.target.result, fremdesFeld: 1 })
          t.oncomplete = () => (r.result.close(), ok())
          t.onabort = nein
        }
      }), id)
      await p.reload()
      await p.locator('.dauerhinweis', { hasText: 'nicht lesen' }).waitFor()
      for (const wo of ['erfassen', 'woche', 'freitag', 'freitag/schluss', 'pruefen', 'wissen', 'wissen/' + id, 'kollegium', 'einstellungen']) {
        await nach(p, '#/' + wo)
        assert.equal(await p.getByRole('heading', { name: 'Diese Ansicht klemmt' }).count(), 0, wo)
      }
      const [datei] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /Sicherung speichern/ }).click()])
      const pfad = `${ablage}${name}-beschaedigt.json`
      await datei.saveAs(pfad)
      await p.setInputFiles('#datei', pfad)
      await p.locator('dialog[open]').getByRole('button', { name: 'Ersetzen' }).click()
      await meldung(p, 'Eingelesen')
      const inhalt = JSON.parse(readFileSync(pfad, 'utf8'))
      assert.equal(await p.locator('.register li').count(), inhalt.daten.baustein.length)
      assert.match(inhalt.unlesbar.map((u) => `${u.sammlung} ${u.text}`).join(), /baustein .*fremdesFeld.*verbindung /)
    }))

  await fall(`${name}: Voller Speicher: noch ein Versuch, Nachfrage vor dem Verlassen`, () =>
    mitProfil(name, async (f) => {
      await f.ctx.addInitScript(() => {
        const echt = IDBObjectStore.prototype.put
        IDBObjectStore.prototype.put = function (...werte) {
          if (window.voll) throw new DOMException('kein Platz', 'QuotaExceededError')
          return echt.apply(this, werte)
        }
      })
      const p = await insBeispiel(f.ctx)
      await nach(p, '#/erfassen')
      await p.locator('.taste').first().click()
      await p.locator('.gemerkt').waitFor()
      const fragt = () => p.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); dispatchEvent(e); return e.defaultPrevented })
      assert.equal(await fragt(), false)
      await p.evaluate(() => (window.voll = true))
      await p.fill('.ergaenzen textarea', 'Riemen quietscht')
      await p.locator('.dauerhinweis').waitFor()
      assert.equal(await fragt(), true)
      await p.locator('.taste').nth(1).click()
      await meldung(p, 'Dieser Moment ist nicht festgehalten')
      // Ist wieder Platz, speichert die App von selbst nach.
      await p.evaluate(() => (window.voll = false))
      await p.locator('.dauerhinweis').waitFor({ state: 'detached' })
      await p.waitForFunction(() => { const e = new Event('beforeunload', { cancelable: true }); dispatchEvent(e); return !e.defaultPrevented })
      await p.reload()
      await p.locator('.ausgabe .wortlaut', { hasText: 'Riemen quietscht' }).waitFor()
    }))

  await fall(`${name}: Tippen plant keine Runde neu`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const [lagen, taten] = [['Druck schwankt am Manometer', 'Lager pfeift beim Anlauf', 'Motor wird zu heiß', 'Riemen quietscht nach dem Start', 'Anzeige bleibt dunkel', 'Ventil klemmt halb offen'], ['Zuerst den Bypass geprüft', 'Den Regler getauscht', 'Die Klemmen nachgezogen', 'Den Riemen gespannt', 'Die Steuerung neu gestartet']]
      const notiere = (i, tag) => w.notiz(w.a, `${lagen[i % 6]}. ${taten[i % 5]}.`, { wert: `Anlage ${i % 80}`, tag, stunde: 6 + (i % 12) })
      for (let i = 0; i < 90; i++) notiere(i, 1 + (i % 15))
      for (let i = 0; i < 40 && w.runde(w.a, new Date(2026, 11, 18, 9)).length; i++) for (const r of w.daten.runde.values()) w.aendere('runde', r.id, (x) => ({ ...x, beendet: JETZT.toISOString() }))
      for (let i = 0; i < 60; i++) notiere(i * 7, 19 + (i % 4))
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Montage')
      await nach(p, '#/freitag')
      await p.locator('#antwort, button.gross').first().waitFor()
      if (await p.locator('button.gross').count()) await p.locator('button.gross').click()
      await p.locator('#antwort').waitFor()
      // Gemessen am selben Rechner im selben Moment: Eine Taste kostet einen Bruchteil davon, eine Runde zu planen.
      const mitte = (l) => l.sort((a, b) => a - b)[l.length >> 1]
      const planung = mitte([1, 2, 3].map(() => { const t = performance.now(); briefing(w.a, w.daten, new Date()); return performance.now() - t }))
      const taste = await p.evaluate(async () => {
        const zeiten = []
        const e = document.getElementById('antwort')
        for (let i = 0; i < 9; i++) {
          const t = performance.now()
          e.value += 'x'
          e.dispatchEvent(new Event('input', { bubbles: true }))
          await new Promise((ok) => setTimeout(ok)) // Gezeichnet wird gleich danach.
          zeiten.push(performance.now() - t)
        }
        return zeiten.sort((a, b) => a - b)[4]
      })
      assert.ok(taste < planung / 3, `eine Taste ${taste.toFixed(0)} ms, eine Planung ${planung.toFixed(0)} ms`)
      return `${w.daten.aufnahme.size} Aufnahmen, ${w.daten.baustein.size} Bausteine, eine Taste ${taste.toFixed(0)} ms, eine Planung ${planung.toFixed(0)} ms`
    }))

  // Ab hier Fälle aus der zweiten Nachprüfung. Auch sie scheiterten an der Fassung davor.

  await fall(`${name}: Erst der eigene Schritt, dann das Vergleichen`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      fertig(w, 'Druck schwankt am Manometer. Zuerst die Steuerung neu gestartet.', {}, w.b)
      w.notiz(w.a, '')
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Montage')
      await nach(p, '#/freitag')
      await p.getByRole('button', { name: 'Runde starten' }).click()
      await p.getByRole('button', { name: 'Überspringen' }).click()
      const gang = []
      for (const [k, text] of [['plausloeser', 'Druck schwankt am Manometer.'], ['plschritte', 'Zuerst den Bypass geprüft.']]) {
        await p.locator(`.reden [data-k=${k}]`).waitFor()
        gang.push(k)
        assert.equal(await p.getByRole('button', { name: 'Zusammenführen' }).count(), 0)
        await p.fill('#antwort', text)
        await p.keyboard.press('Enter')
      }
      await p.locator('.reden [data-k=station]').waitFor()
      await sprich(p, 'vergleich')
      await p.locator('.azubi[data-k=vergleich]', { hasText: 'Zuerst den Bypass geprüft' }).waitFor()
      assert.equal(await p.getByRole('button', { name: 'Zusammenführen' }).count(), 0)
      return gang.join(', ')
    }))

  await fall(`${name}: Nach jedem Dialog und jedem Zurückholen steht der Fokus an der richtigen Stelle`, () =>
    mitProfil(name, async (f) => {
      // Ohne Zwischenablage geht das Kopieren über ein Hilfsfeld, das den Fokus kurz an sich zieht.
      await f.ctx.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }))
      const p = await insBeispiel(f.ctx)
      const druecke = async (l) => { await l.focus(); await p.keyboard.press('Enter') }
      const steht = (wo, text = '') => p.waitForFunction(([wo, text]) => document.activeElement.matches(wo) && document.activeElement.textContent.includes(text), [wo, text]).catch(async () => { throw Error(`erwartet ${wo} ${text}, steht auf ${await p.evaluate(() => document.activeElement.outerHTML.slice(0, 120))}`) })
      const imDialog = (was) => p.locator('dialog[open]').getByRole('button', { name: was })
      await nach(p, '#/erfassen')
      await p.locator('.taste').first().click()
      await druecke(p.locator('.ankerzeile button'))
      await imDialog(/entfernen$/).first().press('Enter')
      await p.locator('.gesetzt').waitFor({ state: 'detached' })
      await p.keyboard.press('Escape')
      await steht('.ankerzeile button', 'Anker setzen')
      await druecke(knopf(p, 'Rückgängig'))
      await druecke(knopf(p, 'Zurückholen'))
      await steht('.gemerkt')
      await druecke(knopf(p, 'Rückgängig'))
      await druecke(knopf(p, 'Meldung schließen'))
      await steht('h1')
      await nach(p, '#/woche')
      const zeile = p.locator('.zeile', { hasText: 'Getriebe 2' }).first()
      await zeile.getByRole('button', { name: /Ergänzen/ }).click()
      await druecke(zeile.getByRole('button', { name: 'Löschen' }))
      await druecke(knopf(p, 'Zurückholen'))
      await steht('li.zeile', 'Getriebe 2')

      await nach(p, '#/freitag')
      await knopf(p, 'Runde starten').click()
      await p.fill('#antwort', SAETZE[0])
      await p.keyboard.press('Enter')
      await druecke(knopf(p, /^Antwort ändern/))
      await druecke(knopf(p, 'Antwort entfernen'))
      await druecke(knopf(p, 'Zurückholen'))
      await steht('.selbst', SAETZE[0])
      await sprich(p)
      await druecke(p.locator('.person', { hasText: 'Beispiel ohne Rekorder' }))
      await p.locator('input[value=app]').check()
      await druecke(knopf(p, 'Karte hinlegen'))
      await steht('.reden .frage', 'Die Karte ist unterwegs')

      await p.locator('.reden a', { hasText: 'Baustein ansehen' }).click()
      await p.getByText('Karte verschicken').click()
      await druecke(p.locator('.stand .person').first())
      await p.locator('input[value=nachricht]').check()
      await druecke(knopf(p, 'Text kopieren'))
      await p.locator('.meldung').waitFor()
      await steht('.statuswort')
      await druecke(knopf(p, 'Ablegen'))
      await p.fill('#grund', 'Probe')
      await druecke(imDialog('Ablegen'))
      await steht('.statuswort', 'Abgelegt')
    }))

  await fall(`${name}: Doppeltes Enter nimmt niemandem die Wahl zwischen zwei Antworten`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await p.getByRole('button', { name: 'Runde starten' }).click()
      await p.locator('#antwort').waitFor()
      // Das zweite Fenster erfährt erst beim Speichern, dass die Antwort schon da ist.
      await f.ctx.addInitScript(() => { window.BroadcastChannel = undefined; Object.defineProperty(document, 'hidden', { value: true }) })
      const q = await auf(f.ctx, p.url().slice(APP.length))
      await q.locator('#antwort').waitFor()
      await q.locator('#antwort').evaluate((e) => { e.value = 'Zwei aus Fenster B.'; e.dispatchEvent(new Event('input', { bubbles: true })) })
      await p.fill('#antwort', 'Eins aus Fenster A.')
      await p.keyboard.press('Enter')
      await p.locator('.selbst', { hasText: 'Eins aus Fenster A.' }).waitFor()
      // Das zweite Enter kommt, sobald die andere Antwort zu sehen ist, das dritte lange danach.
      const enter = () => q.locator('#antwort').evaluate((e) => e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })))
      const wahl = q.locator('.hinweis', { hasText: 'Dazu steht schon eine andere Antwort da' })
      await q.evaluate(() => new Promise((ok) => {
        const feld = document.querySelector('#antwort')
        const druecke = () => feld.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
        new MutationObserver((_, o) => { if (document.querySelector('.reden .hinweis q')) { o.disconnect(); druecke(); document.querySelector('.pult .haupt').click(); ok() } }).observe(document.body, { childList: true, subtree: true })
        druecke()
      }))
      await q.waitForTimeout(800)
      assert.equal(await wahl.count(), 1, 'die Wahl steht noch da')
      await enter()
      await meldung(q, 'Wähl mit einer Taste')
      assert.equal(await wahl.locator('q').textContent(), 'Eins aus Fenster A.')
      assert.equal(await q.inputValue('#antwort'), 'Zwei aus Fenster B.')
      assert.equal(await p.locator('.selbst .vorzeilen').first().textContent(), 'Eins aus Fenster A.')
      await q.getByRole('button', { name: 'Meine nehmen' }).click()
      await p.locator('.selbst', { hasText: 'Zwei aus Fenster B.' }).waitFor()
      assert.equal(await q.locator('.meldung.ernst').count(), 0)
    }))

  await fall(`${name}: Was zu lang ist, verspricht auch der Abschluss nicht fürs nächste Mal`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      w.notiz(w.a, Array.from({ length: 260 }, (_, i) => `K${i} geprüft.`).join(' '), { wert: 'Schrank 1' })
      w.notiz(w.a, 'Riemen quietscht. Zuerst die Spannung geprüft.', { wert: 'Presse 7', tag: 23 })
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Montage')
      await nach(p, '#/freitag')
      const draussen = p.locator('.hinweis', { hasText: 'Kürze die Notiz in der Woche' })
      await draussen.waitFor()
      await p.getByRole('button', { name: 'Runde starten' }).click()
      await p.locator('.reden').waitFor()
      await nach(p, '#/freitag/schluss')
      await draussen.waitFor()
      assert.equal(await p.getByText('beim nächsten Mal dran').count(), 0)
      // Auch wer sie noch einmal anfasst, bekommt nicht „Mit aufnehmen“ angeboten.
      await nach(p, '#/woche/2026-W52')
      const zeile = p.locator('.zeile', { hasText: 'Schrank 1' })
      for (const wahl of ['Nur für mich', 'Für Freitag']) { if (!(await zeile.locator('.entscheidung').count())) await zeile.getByRole('button', { name: /Ergänzen/ }).click(); await zeile.getByRole('button', { name: wahl }).click() }
      await zeile.locator('[aria-pressed=true]', { hasText: 'Für Freitag' }).waitFor()
      await nach(p, '#/freitag/schluss')
      await draussen.waitFor()
      assert.equal(await p.getByRole('button', { name: 'Mit aufnehmen' }).count(), 0)
    }))

  await fall(`${name}: Umordnen fragt, was dabei wegfällt, und lässt sich zurückholen`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const alt = fertig(w, 'Druck schwankt am Manometer. Zuerst den Bypass geprüft.')
      const neu = fertig(w, 'Druck schwankt am Manometer. Zuerst die Steuerung neu gestartet.', {}, w.b)
      const [v] = w.verbindungen(neu)
      const satz = 'Bei warmem Rohr der Bypass, sonst die Steuerung.'
      w.aendere('verbindung', v.id, (x) => klaere(bestaetige(x, 'widerspricht', w.a, JETZT), satz, w.a, w.daten, JETZT))
      for (const b of [alt, neu]) {
        w.karte(b, w.c, JA)
        w.aendere('baustein', b.id, (x) => gibFrei(x, w.fach, w.daten, JETZT))
      }
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Montage')
      const steht = (id, wort) => nach(p, '#/wissen/' + id).then(() => p.locator('.statuswort', { hasText: wort }).waitFor())
      const block = p.locator('.verbindung')
      const ordne = async (art) => {
        if (!(await block.locator('.antworten').isVisible())) await block.getByText(/^(Einordnung|Ansehen oder) ändern$/).click()
        await ausgeruht(p)
        await block.getByRole('button', { name: art }).press('Enter')
      }
      await steht(neu.id, 'Kuratiertes')
      await steht(alt.id, 'Kuratiertes')
      await ordne('Passt zusammen')
      const frage = p.locator('dialog[open]')
      for (const t of [satz, 'Die Freigabe fällt weg bei beiden Bausteinen']) await frage.getByText(t).waitFor()
      await frage.getByRole('button', { name: 'Abbrechen' }).press('Enter')
      await frage.waitFor({ state: 'detached' })
      const fokus = (wo) => p.waitForFunction((wo) => document.activeElement.matches(wo), wo)
      await fokus('.antworten [data-k=verwandt]')
      await steht(alt.id, 'Kuratiertes')

      await ordne('Passt zusammen')
      await ausgeruht(p)
      await frage.getByRole('button', { name: 'Ändern' }).press('Enter')
      await p.locator('.verbindung[data-art=verwandt]').waitFor()
      await fokus('.verbindung *')
      assert.doesNotMatch(await status(p), /Kuratiertes/)
      assert.equal(await block.getByText(satz).count(), 0, 'eine Klärung ohne Widerspruch führt in die Irre')
      await p.locator('.verlaufsliste blockquote', { hasText: satz }).waitFor()
      await knopf(p, 'Zurückholen').press('Enter')
      await p.locator('.weiche', { hasText: satz }).waitFor()
      await fokus('.verbindung')
      await steht(neu.id, 'Kuratiertes')
      await steht(alt.id, 'Kuratiertes')

      // Auch ohne die Meldung ist der Satz noch da, sobald jemand den Widerspruch wieder einträgt.
      await ordne('Passt zusammen')
      await ausgeruht(p)
      await frage.getByRole('button', { name: 'Ändern' }).press('Enter')
      await p.locator('.verbindung[data-art=verwandt]').waitFor()
      await ordne('Widerspricht sich')
      await p.locator('.weiche', { hasText: satz }).waitFor()
    }))

  await fall(`${name}: Zwei verschiedene Angaben: beide Wege liegen gleich nah, der Unterschied fällt auf`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      fertig(w, 'Nach dem Wechsel Deckelschrauben mit 80 Nm angezogen.')
      w.notiz(w.b, 'Bei der Wartung Deckelschrauben mit 60 Nm angezogen.')
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag')
      await p.getByText('1 Eintrag zum Vergleichen · klingt anders als „').waitFor()
      const [neu] = w.runde(w.b)
      w.aendere('baustein', neu.id, (x) => ({ ...bearbeite(x, { ...VOLL, ausloeser: 'Deckel ist undicht' }, w.b, JETZT), gespraech: [] }))
      await p.setViewportSize({ width: 320, height: 800 })
      const block = p.locator('.verbindung, .reden')
      const tasten = block.locator('.antworten button')
      const frisch = async (weg) => {
        await liesBestand(p, w)
        await nach(p, weg + neu.id)
        await block.getByText('Hier stimmt vielleicht etwas nicht überein').waitFor()
      }
      // Am Baustein und im Gespräch steht dieselbe Frage mit denselben Tasten.
      for (const weg of ['#/wissen/', '#/freitag/']) {
        await frisch(weg)
        assert.match(await block.locator('.frage').last().textContent(), /^Das steht schon an Ventil|^Das steht schon an Pumpe/)
        assert.deepEqual(await tasten.locator('b').allTextContents(), ['Dasselbe', 'Passt zusammen', 'Widerspricht sich'])
        assert.equal(new Set(await tasten.evaluateAll((l) => l.map((e) => e.className))).size, 1, 'keine Taste tritt hervor')
        const seiten = block.locator('.wegseite')
        assert.equal(await seiten.count(), 2)
        const stellen = (i) => seiten.nth(i).locator('mark').allTextContents().then((l) => l.join(' '))
        assert.match(await stellen(0), /60/)
        assert.match(await stellen(1), /80/)
        assert.doesNotMatch(await stellen(0) + await stellen(1), /Deckelschrauben|angezogen/)
        // Der ganze Text, nicht nur der Satz, an dem sich die Regeln stoßen.
        for (const t of ['Deckel ist undicht', 'Deckelschrauben mit 60 Nm', 'Pumpe abschalten']) assert.ok((await seiten.nth(0).textContent()).includes(t), t)
        await masse(p)
        await barrieren(p)
      }
      await tasten.nth(1).click()
      await p.locator('.selbst', { hasText: 'Passt zusammen: „' }).waitFor()
      // Vertippt: Ein Tipp holt die Frage zurück.
      await knopf(p, /^Antwort ändern: Passt das/).click()
      await tasten.first().waitFor()

      await frisch('#/wissen/')
      await tasten.nth(1).click()
      await p.locator('.verbindung[data-art=verwandt]').waitFor()
      assert.equal(await p.getByRole('button', { name: 'Klärung festhalten' }).count(), 0)

      // Sagt jemand „Dasselbe“, obwohl zwei Werte dastehen, bleibt beides erhalten, und es steht da, warum.
      await frisch('#/wissen/')
      await tasten.first().click()
      await p.locator('.zusammen .hinweis', { hasText: 'Dafür müssten beide Sätze gleich lauten' }).waitFor()
      assert.equal(await p.getByRole('button', { name: 'Zusammenführen' }).count(), 0)

      await frisch('#/wissen/')
      await tasten.last().click()
      await p.locator('.verbindung[data-art=widerspricht]').waitFor()
      await p.getByRole('button', { name: 'Klärung festhalten' }).waitFor()
    }))

  await fall(`${name}: Mehrere Einträge am selben Anker: eine Liste, ein Tipp für den Rest, beim Verdacht eine eigene Antwort`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const presse = { wert: 'Presse 9' }
      const schreibe = (person, text) => { w.notiz(person, text, presse); const [b] = w.runde(person); return w.aendere('baustein', b.id, (x) => ({ ...bearbeite(x, VOLL, person, JETZT), gespraech: [] })) }
      schreibe(w.c, 'Presse stottert beim Anlauf. Zuerst das Öl geprüft.')
      schreibe(w.b, 'Presse bleibt stehen. Die Deckelschrauben mit 60 Nm angezogen.')
      schreibe(w.fach, 'Gabel beim Fahren unten.')
      const neu = schreibe(w.a, 'Presse bleibt stehen. Die Deckelschrauben mit 80 Nm angezogen. Gabel beim Fahren hoch, sieht man besser.')
      const p = await mitBestand(f.ctx, w)
      await p.setViewportSize({ width: 390, height: 844 })
      await werde(p, 'Montage')
      await nach(p, '#/freitag')
      assert.equal(await dran(p), 'vergleich')
      const station = p.locator('.reden [data-k=vergleich]')
      assert.match(await station.locator('.frage').textContent(), /^Das steht schon an Presse\s9\. Widerspricht etwas davon deiner Notiz\?$/)
      const eintraege = station.locator('.eintraege > li')
      assert.equal(await eintraege.count(), 3)
      assert.equal(await station.locator('input:checked').count(), 0, 'nichts ist vorausgewählt')
      assert.match(await eintraege.first().textContent(), /Hier stimmt vielleicht etwas nicht überein.*Anderer Wert: 80 Nm statt 60 Nm/)
      assert.equal(await station.locator('.verdacht').count(), 1)
      // Die Regeln sagen zur Gabel nichts. Markiert ist der Unterschied trotzdem.
      const gabel = eintraege.filter({ hasText: 'Gabel' })
      assert.deepEqual(await gabel.locator('mark').allTextContents(), ['unten'])
      for (const width of [320, 390, 1440]) { await p.setViewportSize({ width, height: 844 }); await masse(p) }
      await p.setViewportSize({ width: 390, height: 844 })
      await barrieren(p)

      // Der Sammeltipp gilt nicht für den Verdacht. Er führt hin, und die Meldung verdeckt die Tasten nicht.
      const sammel = station.locator(':scope > .rede > .wege button').first()
      assert.equal(await sammel.textContent(), 'Der Rest passt zusammen')
      assert.equal(await sammel.getAttribute('class'), 'neben')
      await sammel.click()
      await meldung(p, 'Dazu braucht es eine eigene Antwort')
      assert.equal(await p.evaluate(() => document.activeElement.closest('li')?.className), 'verdaechtig')
      await eintraege.first().getByLabel('Widerspricht sich').check()
      await p.locator('.meldung').waitFor({ state: 'detached' })
      await gabel.getByLabel('Widerspricht sich').check()
      // Die Wahl übersteht das Neuladen.
      await p.waitForTimeout(200)
      await p.reload()
      await sammel.waitFor()
      assert.equal(await station.locator('input:checked').count(), 2)
      await sammel.click()
      await p.locator('.klaeren').waitFor()
      const antwort = await p.locator('.selbst', { hasText: 'Widerspricht sich' }).locator('.vorzeilen').textContent()
      assert.match(antwort, /Widerspricht sich: „.+“, „.+“\nPasst zusammen: „.*stottert.*“/)

      // Am Baustein steht, wer womit verglichen hat.
      await nach(p, '#/wissen/' + neu.id)
      const punkt = p.locator('.kriterien [data-k=widerspruchsfrei]')
      assert.equal(await punkt.getByText('noch nicht verglichen').count(), 0)
      assert.deepEqual((await punkt.locator('li small').allTextContents()).filter((t) => /^Passt|^Widerspricht/.test(t)).map((t) => t.split(',')[0]).sort(), ['Passt zusammen. Montage', 'Widerspricht sich. Montage', 'Widerspricht sich. Montage'])
      await masse(p)
    }))

  await fall(`${name}: „Widerspruchsfrei“ sagt, was fehlt und wer es kann, die Fachverantwortung vergleicht vor der Freigabe`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const alt = fertig(w, 'Druck schwankt am Manometer. Zuerst den Bypass geprüft.')
      w.aendere('baustein', alt.id, (x) => ({ ...x, gespraech: [] }))
      w.karte(alt, w.c, JA)
      const p = await mitBestand(f.ctx, w)
      const punkt = p.locator('.kriterien [data-k=widerspruchsfrei]')
      await werde(p, 'Fachverantwortung')
      await nach(p, '#/wissen/' + alt.id)
      await punkt.getByText('Nichts zu vergleichen: an Pumpe B3 steht sonst kein Eintrag').waitFor()
      await punkt.getByText('Wer denselben Kessel anders benennt, bekommt keinen Vergleich').waitFor()
      await p.getByRole('button', { name: 'Freigeben' }).waitFor()

      // Ein zweiter Eintrag kommt dazu, den die Regeln für unverdächtig halten.
      w.notiz(w.b, 'Sieb am Zulauf reinigen, wenn die Pumpe pfeift.')
      w.runde(w.b)
      await liesBestand(p, w)
      await werde(p, 'Innendienst')
      await nach(p, '#/wissen/' + alt.id)
      await punkt.getByText('Mit 1 Eintrag an Pumpe B3 noch nicht verglichen').waitFor()
      await punkt.getByText('Vergleichen kann, wer einen davon festgehalten hat, oder die Fachverantwortung').waitFor()
      assert.equal(await p.locator('#vergleich').count(), 0)
      // Die Frage gehört zum neuen Eintrag. Fehlt am alten sonst nichts, kommt sie auch dort, und „Später“ hört auf.
      await werde(p, 'Montage')
      await nach(p, '#/freitag/' + alt.id)
      assert.equal(await dran(p), 'vergleich')
      await p.getByRole('button', { name: 'Später' }).click()
      await p.waitForFunction(() => document.querySelector('.reden > li:last-child').dataset.k === 'ende')
      await nach(p, '#/wissen/' + alt.id)
      await werde(p, 'Fachverantwortung')
      assert.equal(await p.getByRole('button', { name: 'Freigeben' }).count(), 0)
      await nach(p, '#/pruefen')
      const teil = p.locator('section', { has: p.getByRole('heading', { name: 'Vor der Freigabe vergleichen' }) })
      assert.equal(await p.locator('nav.bereiche .zahl').textContent(), '1')
      await barrieren(p)
      await teil.locator('a').click()
      await punkt.getByRole('button', { name: 'Jetzt vergleichen' }).click()
      assert.equal(await p.evaluate(() => document.activeElement.id), 'vergleich')
      await p.locator('.antworten [data-k=verwandt]').click()
      await punkt.getByText('Passt zusammen. Fachverantwortung').waitFor()
      await p.getByRole('button', { name: 'Freigeben' }).click()
      await p.locator('.statuswort', { hasText: 'Kuratiertes' }).waitFor()
    }))

  await fall(`${name}: „Dasselbe“ selbst gewählt, danach zusammenführen oder getrennt lassen`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const alt = fertig(w, 'Druck schwankt am Manometer. Den Filter gereinigt.')
      w.notiz(w.b, 'Druck schwankt am Manometr. Den Filter gereinigt.')
      const [neu] = w.runde(w.b)
      w.aendere('baustein', neu.id, (x) => ({ ...bearbeite(x, VOLL, w.b, JETZT), gespraech: [] }))
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag/' + neu.id)
      await p.locator('.antworten [data-k=gleich]').click()
      await p.locator('.reden .frage', { hasText: 'Soll ein Baustein daraus werden?' }).waitFor()
      await barrieren(p)
      await p.getByRole('button', { name: 'Getrennt lassen' }).click()
      await p.locator('.reden > [data-k=versand]').waitFor()
      // Die Entscheidung bleibt offen, am Baustein geht es immer noch.
      await nach(p, '#/wissen/' + neu.id)
      await p.getByRole('button', { name: 'Zusammenführen' }).click()
      await meldung(p, 'Zusammengeführt')
      await p.locator('.statuswort', { hasText: 'Abgelegt' }).waitFor()
      await p.getByRole('link', { name: 'Weiter geht es dort' }).click()
      await p.locator('.abrisse .abriss').nth(1).waitFor()
      assert.ok(p.url().endsWith(alt.id))
    }))

  await fall(`${name}: Nach einer Klärung genügt eine neue Karte, und die App sagt es`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const alt = fertig(w, 'Nach dem Wechsel Deckelschrauben mit 80 Nm angezogen.', { ausloeser: 'Deckel ist undicht' })
      const neu = fertig(w, 'Bei der Wartung Deckelschrauben mit 60 Nm angezogen.', { ausloeser: 'Deckel ist undicht' }, w.b)
      const v = [...w.daten.verbindung.values()].find((x) => [x.neu, x.alt].includes(alt.id) && [x.neu, x.alt].includes(neu.id))
      w.aendere('verbindung', v.id, (x) => bestaetige(x, 'widerspricht', w.b, JETZT))
      const nein = w.karte(neu, w.c, { ...JA, richtig: 'nein', kommentar: 'Es fehlt, wann welcher Wert gilt' })
      // Der Kerntag liegt fest. Hier antwortet dieselbe Person später noch einmal, also liegt das Nein in der Vergangenheit.
      const frueher = '2025-01-10T09:00:00.000Z'
      w.aendere('karte', nein.id, (x) => ({ ...x, verschickt: frueher, antwort: { ...x.antwort, zeit: frueher } }))
      w.aendere('baustein', neu.id, (x) => ({ ...x, gespraech: [] }))
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Mechatronik')
      await nach(p, '#/pruefen')
      const einwand = p.locator('.einwand')
      await einwand.waitFor()
      assert.equal(await einwand.getByText('mit einer neuen Karte').count(), 0, 'vor der Klärung hilft eine neue Karte nicht')
      await p.fill('.klaeren textarea', '80 Nm nur mit neuer Dichtung, sonst 60 Nm.')
      await p.getByRole('button', { name: 'Klärung festhalten' }).click()
      await einwand.getByText('Frag Montage zwei mit einer neuen Karte, ob es so stimmt.').waitFor()
      await barrieren(p)
      await nach(p, '#/freitag/' + neu.id)
      await p.locator('.reden .nachfrage', { hasText: 'Frag Montage zwei' }).getByRole('button', { name: 'Neue Karte an Montage zwei' }).click()
      await p.locator('dialog[open] .vorschau', { hasText: '80 Nm nur mit neuer Dichtung' }).waitFor()
      await p.locator('input[value=app]').check()
      await p.locator('dialog').getByRole('button', { name: 'Karte hinlegen' }).click()
      await p.locator('.reden .nachfrage', { hasText: 'liegt schon bei Montage zwei' }).waitFor()
      await werde(p, 'Montage zwei')
      await nach(p, '#/pruefen')
      for (const [n, wert] of [['nachvollziehbar', 'ja'], ['passt', 'ja'], ['richtig', 'ja'], ['erfahrung', 'selbst']]) await p.locator(`.bogen input[name$="-${n}"][value=${wert}]`).check()
      await p.getByRole('button', { name: 'Antwort abgeben' }).click()
      await meldung(p, 'die Antwort ist eingetragen')
      assert.equal(await einwand.count(), 0)
    }))

  await fall(`${name}: Was eine ältere Fassung durchließ, steht zum Nachsehen da`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const alt = fertig(w, 'Nach dem Wechsel Deckelschrauben mit 80 Nm angezogen.', { ausloeser: 'Deckel ist undicht' })
      const neu = fertig(w, 'Bei der Wartung Deckelschrauben mit 60 Nm angezogen.', { ausloeser: 'Deckel ist undicht' }, w.b)
      const da = [...w.daten.verbindung.values()].find((x) => [x.neu, x.alt].includes(alt.id) && [x.neu, x.alt].includes(neu.id))
      // So hätte es die alte Fassung gespeichert: als verwandt vorgeschlagen und bestätigt.
      w.aendere('verbindung', da.id, (x) => bestaetige({ ...x, vorschlag: { art: 'verwandt', belege: [] } }, 'verwandt', w.b, JETZT))
      w.karte(neu, w.c, JA)
      w.aendere('baustein', neu.id, (x) => gibFrei(x, w.fach, w.daten, JETZT))
      // Oder still zusammengelegt: zwei Leute, zwei Richtungen, ein Baustein.
      w.notiz(w.a, 'Schieber vor dem Start schließen.', { wert: 'Ventil V4', art: 'handgriff' })
      const [still] = w.runde(w.a)
      const zweite = w.notiz(w.b, 'Schieber vor dem Start öffnen.', { wert: 'Ventil V4', art: 'handgriff', baustein: still.id })
      w.aendere('baustein', still.id, (x) => ({ ...x, erfasser: [w.a.id, w.b.id], aufnahmen: [...x.aufnahmen, zweite.id], schritte: [...x.schritte, { ...x.schritte[0], id: kennung(), text: 'Schieber vor dem Start öffnen' }] }))
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Innendienst')
      await nach(p, '#/pruefen')
      const teil = p.locator('section', { has: p.getByRole('heading', { name: 'Noch einmal ansehen' }) })
      assert.equal(await teil.count(), 0, 'nur wer es ändern darf, sieht es')
      await werde(p, 'Fachverantwortung')
      await teil.locator('li', { hasText: 'zwei Angaben von verschiedenen Leuten' }).waitFor()
      assert.equal(await teil.locator('li', { hasText: 'Nm' }).count(), 1, 'je Paar nur einmal')
      await barrieren(p)
      await teil.locator('a', { hasText: 'Nm' }).click()
      await p.locator('.statuswort', { hasText: 'Kuratiertes' }).waitFor()
      const block = p.locator('.verbindung[data-art=verwandt]')
      await block.locator('.hinweis', { hasText: 'Sieh noch einmal nach' }).waitFor()
      // Wer nachgesehen hat, darf dabei bleiben. Die Freigabe fällt nicht, und der Hinweis ist erledigt.
      await block.getByRole('button', { name: 'Passt zusammen' }).click()
      await block.locator('.hinweis').waitFor({ state: 'detached' })
      await p.locator('.statuswort', { hasText: 'Kuratiertes' }).waitFor()
      await nach(p, '#/pruefen')
      assert.equal(await teil.locator('li').count(), 1)
    }))

  await fall(`${name}: Wer zuerst startet, erfährt von der anderen Notiz`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const ventil = { art: 'handgriff', wert: 'Ventil V4' }
      w.notiz(w.a, 'deckelschrauben 80 Nm angezogen', { ...ventil, tag: 21 })
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Montage')
      await nach(p, '#/freitag')
      const vorsicht = p.locator('.hinweis', { hasText: '60 Nm' })
      await p.getByRole('button', { name: 'Runde starten' }).waitFor()
      assert.equal(await vorsicht.count(), 0)
      w.notiz(w.b, 'deckelschrauben 60 Nm angezogen, mehr reisst das gewinde aus', { ...ventil, tag: 22 })
      await liesBestand(p, w)
      await werde(p, 'Montage')
      await nach(p, '#/freitag')
      await vorsicht.waitFor()
      await masse(p)
      await p.getByRole('button', { name: 'Runde starten' }).click()
      await p.locator('.reden').waitFor()
      await vorsicht.first().waitFor()

      // Bis zur Freigabe steht es da, wo die Fachverantwortung entscheidet.
      const [b] = w.runde(w.a)
      w.aendere('baustein', b.id, (x) => bearbeite(x, { ...VOLL, ausloeser: 'Deckel ist undicht' }, w.a, JETZT))
      w.karte(b, w.c, JA)
      await liesBestand(p, w)
      await werde(p, 'Fachverantwortung')
      await nach(p, '#/wissen/' + b.id)
      await p.locator('.kriterien [data-k=widerspruchsfrei] .hinweis', { hasText: '60 Nm' }).waitFor()
      await p.getByRole('button', { name: 'Freigeben' }).waitFor()
      await p.locator('.stand > .hinweis', { hasText: 'Lies vor der Freigabe' }).waitFor()
    }))

  await fall(`${name}: Eine Programmmeldung steht nie auf der Seite`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const text = 'Druck schwankt am Manometer. Zuerst den Bypass geprüft.'
      const alt = fertig(w, text, {}, w.b)
      w.aendere('baustein', alt.id, (x) => bearbeite(x, { schritte: x.schritte.map((s) => ({ ...s, woran: 'Anzeige zurückgesetzt' })) }, w.b, JETZT))
      w.notiz(w.a, `${text} Anzeige zurückgesetzt.`)
      const [neu] = w.runde(w.a)
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Montage')
      await nach(p, '#/wissen/' + neu.id)
      await p.locator('.antworten [data-k=gleich]').click()
      assert.doesNotMatch(await p.locator('.zusammen').textContent(), /Cannot read|undefined/)

      // Was auch immer im Kern bricht: Hier steht ein deutscher Satz, und im Bestand ändert sich nichts.
      sagtGleich(w, alt, neu, w.a)
      await liesBestand(p, w)
      await p.evaluate(() => { window.structuredClone = () => { throw new TypeError('Cannot read properties of undefined') } })
      await nach(p, '#/wissen/' + neu.id)
      await p.locator('.zusammen .hinweis', { hasText: 'Lass die beiden so lange getrennt' }).waitFor()
      assert.doesNotMatch(await p.locator('#inhalt').textContent(), /Cannot read/)
      await nach(p, `#/wissen/${neu.id}/bearbeiten`)
      await p.locator('form').first().waitFor()
      await p.getByRole('button', { name: 'Speichern' }).click()
      await p.locator('.meldung').waitFor()
      assert.doesNotMatch(await p.locator('.meldung').textContent(), /Cannot read/)
    }, { erlaubt: ['Cannot read properties of undefined'] }))

  // Ab hier Fälle aus der fünften Prüfung, jeder so, wie er dort gefunden wurde. Sie scheiterten an der Fassung davor.

  await fall(`${name}: Eine Antwort gilt nur den Texten, die dabei zu sehen waren`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const x = legeAn(w, w.a, 'Kegel abwischen')
      const y = legeAn(w, w.b, 'Gleichlauf fahren')
      const p = await mitBestand(f.ctx, w)
      const offen = p.locator('.kriterien [data-k=widerspruchsfrei]', { hasText: 'noch nicht verglichen' })
      const steht = async (b, soll) => { await nach(p, '#/wissen/' + b.id); await p.locator('.kriterien').waitFor(); assert.equal(await offen.count(), soll ? 0 : 1, `${b.titel} ${soll ? 'verglichen' : 'offen'}`) }
      const von = async (art) => {
        await liesBestand(p, w)
        await werde(p, 'Fachverantwortung')
        await nach(p, '#/wissen/' + y.id)
        await p.locator(`.antworten [data-k=${art}]`).click()
        await p.locator(`.verbindung[data-art=${art}]`).waitFor()
        for (const b of [x, y]) await steht(b, true)
      }
      const legeWeg = async (b) => { await nach(p, '#/wissen/' + b.id); await knopf(p, 'Ablegen').click(); await p.fill('#grund', 'Probe'); await p.locator('dialog[open]').getByRole('button', { name: 'Ablegen' }).click(); await p.locator('.statuswort', { hasText: 'Abgelegt' }).waitFor() }
      const hole = async (b) => { await nach(p, '#/wissen/' + b.id); await knopf(p, 'Wieder hervorholen').click(); await p.locator('.statuswort', { hasText: 'Abgelegt' }).waitFor({ state: 'detached' }) }
      const aendere = async (b, tue, q = p) => { await q.bringToFront(); await nach(q, `#/wissen/${b.id}/bearbeiten`); await tue(q); await q.getByRole('button', { name: 'Speichern' }).click(); await q.waitForFunction((w) => location.hash === w, '#/wissen/' + b.id) }
      const schritt = (text) => async (q) => { const feld = q.locator('.schrittliste textarea[id^=s]').first(); await feld.focus(); await feld.fill(text); // Fokus wie in schreibDahinter.
        await q.waitForFunction((t) => document.querySelector('.schrittliste textarea').value === t, text) }
      const ortsteil = (q) => ankerAuf(q, 'Fräskopf 12', 'Fräskopf 13')

      await von('verwandt')
      await legeWeg(y)
      await aendere(x, async (q) => { await q.getByRole('button', { name: 'Schritt dazu' }).click(); await q.locator('.schrittliste textarea[id^=s]').nth(1).fill('Gegenlauf fahren') })
      await hole(y)
      for (const b of [x, y]) await steht(b, false)

      await von('verwandt')
      await legeWeg(x)
      await aendere(x, schritt('Gegenlauf fahren'))
      await hole(x)
      for (const b of [x, y]) await steht(b, false)

      await von('verwandt')
      await aendere(x, ortsteil)
      await aendere(x, schritt('Gegenlauf fahren'))
      await aendere(x, (q) => ankerAuf(q, 'Fräskopf 13', 'Fräskopf 12'))
      for (const b of [x, y]) await steht(b, false)

      // Umgeordnet, im zweiten Fenster den Text geändert, dann zurückgeholt.
      await von('verwandt')
      const q = await auf(f.ctx, `#/wissen/${x.id}/bearbeiten`)
      await werde(q, 'Fachverantwortung')
      await nach(p, '#/wissen/' + y.id)
      await p.getByText('Ansehen oder ändern').click()
      await p.locator('.verbindung [data-k=widerspricht]').click()
      await p.locator('.verbindung[data-art=widerspricht]').waitFor()
      await aendere(x, schritt('Gegenlauf fahren'), q)
      await knopf(p, 'Zurückholen').click()
      await p.locator('.verbindung[data-art=widerspricht]').waitFor({ state: 'detached' })
      for (const b of [x, y]) await steht(b, false)
      await q.close()

      await von('gleich')
      await legeWeg(x)
      await aendere(y, schritt('Kühlschmierstoff voll aufdrehen'))
      await aendere(x, schritt('Trocken fräsen'))
      await hole(x)
      assert.equal(await p.getByRole('button', { name: /ammenführen/ }).count(), 0)
      for (const b of [x, y]) await steht(b, false)

      // Ein Satz wandert aus den Stolperstellen in die Schritte. Wort für Wort steht noch dasselbe da, es rät jetzt nur dazu.
      w.aendere('baustein', x.id, (b) => ({ ...b, sicherheit: { keine: true, liste: [] }, stolperstellen: 'Bei laufender Spindel hingreifen' }))
      w.aendere('baustein', y.id, (b) => ({ ...b, schritte: b.schritte.map((s) => ({ ...s, text: 'Spindel nur im Stillstand berühren' })) }))
      await von('verwandt')
      await aendere(x, async (q) => { await q.fill('#bstolperstellen', ''); await q.getByRole('button', { name: 'Schritt dazu' }).click(); await q.locator('.schrittliste textarea[id^=s]').nth(1).fill('Bei laufender Spindel hingreifen') })
      for (const b of [x, y]) await steht(b, false)
    }))

  await fall(`${name}: „Passt zusammen“ an zwei Ankern zählt am gemeinsamen Anker nicht mehr`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const text = (nm) => `Deckel abnehmen, Dichtung einlegen und Deckelschrauben mit ${nm} Nm über Kreuz anziehen`
      const x = legeAn(w, w.a, text(80), { wert: 'Ventil V4' })
      const y = legeAn(w, w.b, text(60), { wert: 'Ventil V5' })
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Mechatronik')
      await nach(p, '#/wissen/' + y.id)
      await p.locator('.antworten [data-k=verwandt]').click()
      await p.locator('.verbindung[data-art=verwandt]').waitFor()
      await nach(p, `#/wissen/${y.id}/bearbeiten`)
      await ankerAuf(p, 'Ventil V5', 'Ventil V4')
      await p.getByRole('button', { name: 'Speichern' }).click()
      await p.locator('#vergleich').waitFor()
      for (const b of [x, y]) { await nach(p, '#/wissen/' + b.id); await p.locator('.kriterien', { hasText: 'Mit 1 Eintrag an Ventil V4 noch nicht verglichen' }).waitFor() }
    }))

  await fall(`${name}: Eine Antwort ändern löscht die alte nicht`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const alt = legeAn(w, w.a, 'Matrize mit 60 Nm anziehen', { wert: 'Presse 9' })
      const neu = legeAn(w, w.b, 'Matrize mit 80 Nm anziehen', { wert: 'Presse 9' })
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag/' + neu.id)
      await p.locator('.antworten [data-k=widerspricht]').click()
      await p.locator('.klaeren').waitFor()
      const alterStand = async (soll) => { await nach(p, '#/wissen/' + alt.id); await p.locator('.verbindung[data-art=widerspricht]').waitFor({ state: soll ? 'attached' : 'detached' }) }
      const oeffne = async () => { await nach(p, '#/freitag/' + neu.id); await p.locator('.bisher summary').click(); await knopf(p, /^Antwort ändern: Passt das/).click(); await p.locator('.reden .frage', { hasText: 'Das steht schon' }).waitFor() }
      await oeffne()
      await p.getByText('Bisher: „Widerspricht sich“').waitFor()
      await alterStand(true)
      await oeffne()
      await barrieren(p)
      await knopf(p, 'So lassen').click()
      await p.locator('.klaeren').waitFor()
      await alterStand(true)
      await oeffne()
      await p.locator('.antworten [data-k=verwandt]').click()
      await p.locator('.selbst', { hasText: 'Passt zusammen: „' }).waitFor()
      await alterStand(false)
    }))

  await fall(`${name}: Der Sammeltipp bestätigt nichts, was sich hinter der Liste geändert hat`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const presse = { wert: 'Presse 9' }
      const [eins, zwei] = ['Filter gereinigt', 'Riemen gespannt'].map((t) => legeAn(w, w.a, t, presse))
      const neu = legeAn(w, w.b, 'Haube geputzt', presse)
      w.notiz(w.c, 'Lampe getauscht', { ...presse, art: 'handgriff', tag: 22 })
      const p = await mitBestand(f.ctx, w)
      await p.setViewportSize({ width: 390, height: 700 })
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag/' + neu.id)
      const eintrag = (b) => p.locator(`.eintraege > li[data-k="${b.id}"]`)
      await eintrag(eins).waitFor()
      assert.equal(await p.getByText('Gerade geändert').count(), 0)
      const q = await auf(f.ctx, `#/wissen/${eins.id}/bearbeiten`)
      await werde(q, 'Montage')
      await q.fill('#bbedingungen', 'Nur bei stehender Presse')
      await q.getByRole('button', { name: 'Speichern' }).click()
      await eintrag(eins).getByText('Gerade geändert').waitFor()
      await werde(q, 'Montage zwei')
      await nach(q, '#/freitag')
      await q.getByRole('button', { name: 'Runde starten' }).click()
      await p.locator('.eintraege > li', { hasText: 'Lampe getauscht' }).getByText('Gerade geändert').waitFor()
      assert.equal(await eintrag(zwei).getByText('Gerade geändert').count(), 0)
      await barrieren(p)
      const sammel = p.getByRole('button', { name: 'Der Rest passt zusammen' })
      await sammel.click()
      await meldung(p, 'Dazu braucht es eine eigene Antwort')
      for (const text of ['Filter gereinigt', 'Lampe getauscht']) await p.locator('.eintraege > li', { hasText: text }).getByLabel('Passt zusammen').check()
      await sammel.click()
      await p.locator('.eintraege').waitFor({ state: 'detached' })
      await q.close()

      // Ändert sich die eigene Notiz dahinter, führt der erste Tipp nur dorthin.
      await liesBestand(p, w)
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag/' + neu.id)
      await eintrag(eins).waitFor()
      const r = await auf(f.ctx, `#/wissen/${neu.id}/bearbeiten`)
      await werde(r, 'Mechatronik')
      await r.fill('#bbedingungen', 'Nur im Winter')
      await r.getByRole('button', { name: 'Speichern' }).click()
      await p.locator('.eigenes').getByText('Gerade geändert').waitFor()
      await p.getByRole('button', { name: 'Alles passt zusammen' }).click()
      await meldung(p, 'Deine Notiz hat sich gerade geändert')
      await p.getByRole('button', { name: 'Alles passt zusammen' }).click()
      await p.locator('.eintraege').waitFor({ state: 'detached' })
    }))

  await fall(`${name}: Beim Vergleichen steht alles da, was verglichen wird, auch eine wartende Notiz`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const keine = { keine: true, liste: [] }
      const alt = legeAn(w, w.a, 'Matrize wechseln', { wert: 'Presse 9', titel: 'Niemals bei offenem Gitter', sicherheit: keine, kritisch: false })
      const neu = legeAn(w, w.b, 'Matrize einsetzen', { wert: 'Presse 9', kritisch: true })
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Mechatronik')
      await nach(p, '#/wissen/' + neu.id)
      const seiten = p.locator('.gegenueber .wegseite')
      for (const t of ['Titel: Niemals bei offenem Gitter', 'Hilfsmittel: keine nötig', 'Sicherheit: keine nötig', 'Nicht sicherheitskritisch']) await seiten.nth(1).getByText(t).waitFor()
      assert.match(await seiten.nth(0).textContent(), /Hilfsmittel: keine nötig · Sicherheitskritisch/)
      assert.doesNotMatch(await seiten.nth(0).textContent(), /Titel:/)
      await p.locator('.antworten [data-k=verwandt]').click()
      await p.locator('.verbindung[data-art=verwandt]').waitFor()
      await nach(p, `#/wissen/${neu.id}/bearbeiten`)
      await p.fill('#btitel', 'Nur bei offenem Gitter')
      await p.getByRole('button', { name: 'Speichern' }).click()
      await seiten.nth(0).getByText('Titel: Nur bei offenem Gitter').waitFor()

      // Die Regeln finden an „Trocken fräsen“ und „Kühlschmierstoff voll aufdrehen“ nichts. Genannt wird die Notiz trotzdem.
      const v = welt()
      const b = legeAn(v, v.a, 'Trocken fräsen')
      v.notiz(v.b, 'Kühlschmierstoff voll aufdrehen', { wert: 'Fräskopf 12', art: 'handgriff', tag: 22 })
      await liesBestand(p, v)
      await werde(p, 'Fachverantwortung')
      await nach(p, '#/wissen/' + b.id)
      const punkt = p.locator('.kriterien [data-k=widerspruchsfrei]')
      await punkt.getByText('An Fräskopf 12 steht noch kein anderer Eintrag.').waitFor()
      await punkt.getByText('Eine Notiz von jemand anderem wartet noch auf ihre Runde.').waitFor()
      assert.doesNotMatch(await p.locator('#inhalt').textContent(), /sonst kein Eintrag|Kühlschmierstoff/)
    }))

  await fall(`${name}: Ein offener Dialog ordnet keinen Text ein, der sich dahinter geändert hat`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const alt = fertig(w, 'Druck schwankt am Manometer. Zuerst den Bypass geprüft.')
      const neu = fertig(w, 'Druck schwankt am Manometer. Den Filter gereinigt.', {}, w.b)
      w.karte(neu, w.c, JA)
      w.aendere('baustein', neu.id, (x) => gibFrei(x, w.fach, w.daten, JETZT))
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Mechatronik')
      await nach(p, '#/wissen/' + neu.id)
      await p.locator('.statuswort', { hasText: 'Kuratiertes' }).waitFor()
      await p.getByText('Ansehen oder ändern').click()
      await p.locator('.verbindung [data-k=widerspricht]').click()
      await p.locator('dialog[open]', { hasText: 'Die Freigabe fällt weg' }).waitFor()
      const q = await auf(f.ctx, `#/wissen/${alt.id}/bearbeiten`)
      await werde(q, 'Montage')
      await q.fill('#bbedingungen', 'Nur im Winter')
      await q.getByRole('button', { name: 'Speichern' }).click()
      await meldung(q, 'Gespeichert')
      await p.locator('dialog[open]').getByRole('button', { name: 'Ändern' }).click()
      await meldung(p, 'Einer der beiden Texte hat sich gerade geändert')
      await p.locator('dialog[open]').waitFor({ state: 'detached' })
      assert.equal(await p.locator('.verbindung[data-art=widerspricht]').count(), 0)
      await p.locator('.statuswort', { hasText: 'Kuratiertes' }).waitFor()
    }))

  await fall(`${name}: Nach einer Klärung steht unter Prüfen, was eine neue Karte braucht`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const alt = legeAn(w, w.a, 'Matrize mit 60 Nm anziehen', { wert: 'Presse 9' })
      w.karte(alt, w.c, JA)
      w.aendere('baustein', alt.id, (x) => gibFrei(x, w.fach, w.daten, JETZT))
      const neu = legeAn(w, w.b, 'Matrize mit 80 Nm anziehen', { wert: 'Presse 9' })
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag/' + neu.id)
      await p.locator('.antworten [data-k=widerspricht]').click()
      await p.locator('.klaeren .hinweis', { hasText: 'Mit diesem Satz fällt die Freigabe weg' }).waitFor()
      await p.fill('.klaeren textarea', '80 Nm nur mit der neuen Matrize, sonst 60 Nm.')
      await p.getByRole('button', { name: 'Klärung festhalten' }).click()
      await p.locator('.klaeren').waitFor({ state: 'detached' })
      const teil = p.locator('section', { has: p.getByRole('heading', { name: 'Braucht eine neue Karte' }) })
      await werde(p, 'Innendienst')
      await nach(p, '#/pruefen')
      assert.equal(await teil.count(), 0)
      for (const wer of ['Fachverantwortung', 'Montage']) {
        await werde(p, wer)
        await teil.locator('.titel', { hasText: '60 Nm' }).waitFor()
        assert.equal(await p.locator('nav.bereiche .zahl').textContent(), '1', wer)
      }
      await teil.getByText('Karte verschicken').click()
      for (const width of [320, 1280]) { await p.setViewportSize({ width, height: 800 }); await masse(p) }
      await barrieren(p)
      await teil.locator('.person', { hasText: 'Montage zwei' }).click()
      await p.locator('dialog[open] .vorschau', { hasText: '80 Nm nur mit der neuen Matrize' }).waitFor()
      await p.locator('input[value=app]').check()
      await p.locator('dialog').getByRole('button', { name: 'Karte hinlegen' }).click()
      await teil.waitFor({ state: 'detached' })
    }))

  await fall(`${name}: „Dasselbe“ in anderer Wortstellung lässt sich zusammenführen, auch der zweite Doppelgänger kommt dran`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const presse = { wert: 'Presse 9' }
      const eins = legeAn(w, w.a, 'Matrize mit 60 Nm anziehen, über Kreuz', presse)
      const zwei = legeAn(w, w.c, 'Matrize über Kreuz anziehen, 60 Nm', presse)
      const neu = legeAn(w, w.b, 'Matrize über Kreuz mit 60 Nm anziehen', presse)
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag/' + neu.id)
      for (const b of [eins, zwei]) await p.locator(`.eintraege > li[data-k="${b.id}"]`).getByLabel('Dasselbe').check()
      await p.getByRole('button', { name: 'Festhalten' }).click()
      const frage = p.locator('.reden .zusammen')
      const zu = (b) => frage.getByText(`Das käme zu „${b.titel}“ dazu:`)
      await zu(eins).or(zu(zwei)).waitFor()
      const [erst, dann] = (await zu(eins).count()) ? [eins, zwei] : [zwei, eins]
      const siehNach = async (b) => {
        await zu(b).waitFor()
        await barrieren(p)
        await masse(p)
        // Nur beim ersten stutzen die Regeln. Dort stehen beide Sätze da, gesperrt ist nichts.
        assert.equal(await frage.getByText('Steht wirklich beide Male dasselbe da?').count(), b === eins ? 1 : 0)
        if (b === eins) assert.deepEqual(await frage.locator('blockquote').allTextContents(), ['Matrize über Kreuz mit 60 Nm anziehen', 'Matrize mit 60 Nm anziehen, über Kreuz'])
      }
      await siehNach(erst)
      await knopf(p, 'Getrennt lassen').click()
      await siehNach(dann)
      await p.getByRole('button', { name: /usammenführen$/ }).click()
      await meldung(p, 'Zusammengeführt')
      // Was ein Mensch zusammengeführt hat, steht nicht gleich wieder zum Nachsehen da.
      await nach(p, '#/pruefen')
      assert.equal(await p.getByRole('heading', { name: 'Noch einmal ansehen' }).count(), 0)
    }))

  await fall(`${name}: Eine lange Liste ist nach Ähnlichkeit sortiert, die eigene Notiz bleibt oben stehen, heute Gelesenes steht noch einmal ganz da`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const presse = { wert: 'Presse 9', art: 'handgriff' }
      const dinge = ['Kette', 'Lager', 'Haube', 'Stempel', 'Filter', 'Schlauch', 'Bolzen', 'Lampe', 'Anschlag', 'Greifer', 'Messer', 'Düse', 'Sieb', 'Rahmen', 'Magnet']
      for (const [i, t] of ['Schutzgitter ausgehängt und Matrize gewogen', ...dinge.map((d) => `${d} gereinigt`)].entries()) legeAn(w, w.a, t, { ...presse, tag: 1, wann: new Date(2026, 11, 2 + i, 9) })
      // Die Runde läuft jetzt. Als gelesen zählt, was seit ihrem Beginn verglichen wurde.
      const vor = (min) => ({ ...presse, zeitpunkt: new Date(Date.now() - min * 6e4).toISOString() })
      w.notiz(w.b, 'Matrize gewogen und eingesetzt', vor(9))
      w.notiz(w.b, 'Zahnriemen nachgespannt', vor(5))
      w.runde(w.b, new Date())
      const themen = [...w.daten.baustein.values()].slice(-2)
      for (const b of themen) w.aendere('baustein', b.id, (x) => ({ ...bearbeite(x, { ...VOLL, ausloeser: 'Beim Werkzeugwechsel' }, w.b, JETZT), gespraech: [] }))
      const p = await mitBestand(f.ctx, w)
      await p.setViewportSize({ width: 390, height: 700 })
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag/' + themen[0].id)
      const eintraege = p.locator('.reden .eintraege > li')
      assert.equal(await eintraege.count(), 17)
      assert.match(await eintraege.first().textContent(), /Schutzgitter ausgehängt und Matrize gewogen/)
      const lauf = p.locator('.mitlaufend')
      assert.equal(await lauf.textContent(), 'Presse 9: Matrize gewogen und eingesetzt')
      await eintraege.nth(12).scrollIntoViewIfNeeded()
      assert.ok(await lauf.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom < 120 }), 'die eigene Notiz ist im Bild')
      await masse(p)
      await barrieren(p)
      await p.getByRole('button', { name: 'Alles passt zusammen' }).click()
      await p.locator('.reden > [data-k=versand]').waitFor()
      await nach(p, '#/freitag/' + themen[1].id)
      await p.getByText('16 Einträge hast du heute schon gelesen').waitFor()
      // Der Sammeltipp gilt für jeden Satz, also steht auch jeder da.
      for (const satz of ['Schutzgitter ausgehängt und Matrize gewogen', ...dinge.map((d) => `${d} gereinigt`)]) await eintraege.locator('dd', { hasText: satz }).waitFor()
      assert.equal(await p.locator('.reden .eintraege > li:visible', { hasText: 'Pumpe abschalten und gegen Einschalten sichern' }).count(), 16)
      await masse(p)
      await barrieren(p)
      await p.getByRole('button', { name: 'Alles passt zusammen' }).click()
      await p.locator('.reden > [data-k=versand]').waitFor()
    }))

  await fall(`${name}: Schon Gelesenes gilt nur am selben Tag und bleibt lesbar, auch in einer Runde, die seit Wochen offen ist`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const vor = (tage) => new Date(Date.now() - tage * 864e5)
      legeAn(w, w.a, 'Kühlschmierstoff voll aufdrehen')
      legeAn(w, w.a, 'Spannzange gewechselt')
      const nimm = (text, tage) => {
        w.notiz(w.b, text, { wert: 'Fräskopf 12', art: 'handgriff', zeitpunkt: vor(tage + 1).toISOString() })
        const [b] = w.runde(w.b, vor(tage))
        return w.aendere('baustein', b.id, (x) => ({ ...bearbeite(x, { ...VOLL, ausloeser: 'Beim Werkzeugwechsel' }, w.b, JETZT), gespraech: [] }))
      }
      const eins = nimm('Kegel abwischen', 21)
      w.anwenden(entscheide(w.daten, w.b, eins, zuVergleichen(eins, w.daten), {}, vor(21)))
      const zwei = nimm('Trocken fräsen', 0)
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag/' + zwei.id)
      await p.locator('.eintraege').first().waitFor()
      assert.equal(await p.locator('.eintraege dd:visible', { hasText: 'Kühlschmierstoff voll aufdrehen' }).count(), 1)
      assert.equal(await p.getByText('schon gelesen').count(), 0)
    }))

  await fall(`${name}: Eine Klärung gilt nur den Texten, die dabei dastanden`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const x = legeAn(w, w.a, 'Matrize mit 60 Nm anziehen', { wert: 'Presse 9' })
      const y = legeAn(w, w.b, 'Matrize mit 80 Nm anziehen', { wert: 'Presse 9' })
      const p = await mitBestand(f.ctx, w)
      const q = await auf(f.ctx, `#/wissen/${x.id}/bearbeiten`)
      await werde(q, 'Montage')
      const schreib = (text) => schreibDahinter(p, q, x, text)
      const steht = (text) => p.locator('.gegenueber dd:visible', { hasText: text })
      const offen = async (soll) => { await nach(p, '#/wissen/' + x.id); await p.locator('.kriterien').waitFor(); assert.equal(await p.locator('.kriterien [data-k=widerspruchsfrei].ok').count(), soll ? 0 : 1) }
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag/' + y.id)
      await p.locator('.antworten [data-k=widerspricht]').click()
      await p.locator('.klaeren').waitFor()
      for (const t of ['60 Nm', '80 Nm']) await steht(t).waitFor()

      // Während jemand tippt, ändert ein zweites Fenster den Text. Der erste Tipp führt nur hin, der Satz bleibt stehen.
      const satz = '80 Nm nur mit der neuen Matrize.'
      const geaendert = async (taste) => {
        await p.locator('.wegseite', { hasText: 'Gerade geändert' }).waitFor()
        await p.getByRole('button', { name: taste }).click()
        await meldung(p, 'Einer der beiden Texte hat sich gerade geändert')
        assert.equal(await p.locator('.klaeren textarea').inputValue(), satz)
        await p.getByRole('button', { name: taste }).click()
        await p.locator('.klaeren').waitFor({ state: 'detached' })
      }
      await p.fill('.klaeren textarea', satz)
      await schreib('Matrize nie mit dem Schlüssel anziehen')
      await steht('nie mit dem Schlüssel').waitFor()
      await barrieren(p)
      await geaendert('Klärung festhalten')
      await offen(false)

      // Nach der Klärung geändert: Gefragt wird mit dem, was heute dasteht.
      await schreib('Matrize nur von Hand anlegen')
      await nach(p, '#/freitag/' + y.id)
      await p.getByText('Seit der Klärung hat sich etwas geändert').waitFor()
      await steht('nur von Hand anlegen').waitFor()
      assert.equal(await p.locator('.reden > li').last().getByText('nie mit dem Schlüssel').count(), 0)

      // Unter „Prüfen“ gilt dasselbe.
      await werde(p, 'Fachverantwortung')
      await nach(p, '#/pruefen')
      await steht('nur von Hand anlegen').waitFor()
      await schreib('Matrize mit 90 Nm anziehen')
      await steht('90 Nm').waitFor()
      await geaendert('Stimmt so')
      await offen(false)
      await q.close()
    }))

  await fall(`${name}: Hat sich ein Text hinter der Frage geändert, führt der erste Tipp nur dorthin`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const schritte = ['Nut im Gleichlauf fertigen', 'Fräser vorher mit der Lupe auf Ausbrüche ansehen und die Schneiden säubern', 'Werkstück mit Alkohol abwischen und die Anlagekante prüfen', 'Nach der ersten Nut messen und die Tiefe nachstellen'].map((text) => ({ id: kennung(), text, woran: '' }))
      const x = legeAn(w, w.a, 'Nut im Gleichlauf fertigen', { schritte, stolperstellen: 'Späne bleiben gern im Konus liegen und keiner merkt es' })
      const y = legeAn(w, w.b, 'Nut im Gleichlauf fertigen, Vorschub klein')
      const p = await mitBestand(f.ctx, w)
      await p.setViewportSize({ width: 390, height: 700 })
      const q = await auf(f.ctx, `#/wissen/${x.id}/bearbeiten`)
      await werde(q, 'Montage')
      const schreib = (text) => schreibDahinter(p, q, x, text)
      const marke = p.locator('.verdacht', { hasText: 'Gerade geändert' })
      const imBild = (l) => l.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight })

      // Die Tasten sind im Bild, der geänderte Satz steht weit darüber.
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag/' + y.id)
      await p.locator('.antworten [data-k=widerspricht]').evaluate((e) => e.scrollIntoView({ block: 'end' }))
      await schreib('Nut im Gegenlauf fertigen')
      await marke.waitFor({ state: 'attached' })
      const passt = p.locator('.antworten [data-k=verwandt]')
      await passt.click()
      await meldung(p, 'hat sich gerade geändert')
      assert.ok(await imBild(marke), 'die Marke ist im Bild')
      assert.ok(await imBild(p.locator('.gegenueber dd', { hasText: 'im Gegenlauf fertigen' })), 'der neue Satz ist im Bild')
      assert.equal(await p.locator('.selbst', { hasText: 'Passt zusammen' }).count(), 0)
      await barrieren(p)
      await passt.click()
      await p.locator('.selbst', { hasText: 'Passt zusammen' }).waitFor()

      // Beim Umordnen am Baustein genauso. Ein Widerspruch steht mit beiden Texten offen da, auch wenn sich einer ändert.
      await nach(p, '#/wissen/' + y.id)
      const block = p.locator('.verbindung')
      const auf2 = async (text) => { if (!(await block.locator('.antworten').isVisible())) await block.getByText(text).click() }
      await auf2('Ansehen oder ändern')
      await block.locator('[data-k=widerspricht]').click()
      await p.locator('.verbindung[data-art=widerspricht]').waitFor()
      await auf2('Einordnung ändern')
      await schreib('Nut in zwei Schnitten fertigen')
      await marke.waitFor({ state: 'attached' })
      await block.locator('.antworten [data-k=verwandt]').click()
      await meldung(p, 'Einer der beiden Texte hat sich gerade geändert')
      assert.equal(await p.locator('.verbindung[data-art=verwandt]').count(), 0)
      assert.ok(await imBild(marke), 'die Marke ist im Bild')
      await auf2('Einordnung ändern')
      await block.locator('.antworten [data-k=verwandt]').click()
      await p.locator('.verbindung[data-art=verwandt]').waitFor()
      await q.close()
    }))

  await fall(`${name}: „Ändern“ überschreibt keine Antwort, die inzwischen jemand anderes gegeben hat`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const presse = { wert: 'Presse 9' }
      const [kuehlung, zange] = ['Kühlschmierstoff voll aufdrehen', 'Spannzange gewechselt'].map((t) => legeAn(w, w.a, t, presse))
      const trocken = legeAn(w, w.b, 'Trocken fräsen', presse)
      w.anwenden(entscheide(w.daten, w.b, trocken, zuVergleichen(trocken, w.daten), {}, JETZT))
      const p = await mitBestand(f.ctx, w)
      const q = await auf(f.ctx)
      const satz = 'Trocken nur bei Guss, sonst nie.'
      const eintrag = (b) => p.locator(`.eintraege > li[data-k="${b.id}"]`)
      await p.bringToFront()
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag/' + trocken.id)
      await p.locator('.bisher summary').click()
      await knopf(p, /^Antwort ändern: Passt das/).click()
      for (const b of [kuehlung, zange]) assert.ok(await eintrag(b).getByLabel('Passt zusammen').isChecked())

      await q.bringToFront()
      await werde(q, 'Montage')
      await nach(q, '#/wissen/' + kuehlung.id)
      const block = q.locator('.verbindung', { has: q.locator(`a[href="#/wissen/${trocken.id}"]`) })
      await block.getByText('Ansehen oder ändern').click()
      await block.locator('.antworten [data-k=widerspricht]').click()
      await q.fill('.klaeren textarea', satz)
      await knopf(q, 'Klärung festhalten').click()
      await q.locator('.klaeren').waitFor({ state: 'detached' })
      const steht = async () => { await q.bringToFront(); assert.equal(await block.getAttribute('data-art'), 'widerspricht'); await block.locator('.weiche', { hasText: satz }).waitFor(); await p.bringToFront() }

      await p.bringToFront()
      await eintrag(kuehlung).getByText('Gerade geändert').waitFor()
      await eintrag(kuehlung).getByText(`Bisher: „Widerspricht sich“ ${satz}`).waitFor()
      assert.equal(await eintrag(kuehlung).locator('input:checked').count(), 0)
      await barrieren(p)
      await masse(p)
      // Auch wer nur zum anderen Eintrag etwas ändert, stößt die fremde Antwort nicht um.
      await eintrag(zange).getByLabel('Widerspricht sich').check()
      const rest = p.getByRole('button', { name: 'Der Rest passt zusammen' })
      await rest.click()
      await meldung(p, 'steht inzwischen eine andere Antwort da')
      await rest.click()
      await meldung(p, 'Dazu braucht es eine eigene Antwort')
      await steht()
      await eintrag(kuehlung).getByLabel('Widerspricht sich').check()
      await p.getByRole('button', { name: 'Festhalten' }).click()
      await p.locator('.eintraege').waitFor({ state: 'detached' })
      await steht()

      // Bei einem einzelnen Eintrag genauso: Die Marke steht an der Antwort, nicht am Text, und erst der zweite Tipp gilt.
      const v = welt()
      const [eins, zwei] = [legeAn(v, v.a, 'Kühlschmierstoff voll aufdrehen', presse), legeAn(v, v.b, 'Trocken fräsen', presse)]
      v.anwenden(entscheide(v.daten, v.b, zwei, zuVergleichen(zwei, v.daten), {}, JETZT))
      await liesBestand(p, v)
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag/' + zwei.id)
      await p.locator('.bisher summary').click()
      await knopf(p, /^Antwort ändern: Passt das/).click()
      await q.bringToFront()
      await nach(q, '#/wissen/' + eins.id)
      // In WebKit kommt der neue Bestand erst nach gut einer Sekunde hier an.
      await q.getByText('Die bisher gewählte Person gibt es hier nicht mehr').waitFor()
      await werde(q, 'Montage')
      await q.getByText('Ansehen oder ändern').click()
      await q.locator('.verbindung .antworten [data-k=widerspricht]').click()
      await q.locator('.klaeren').waitFor()
      await p.bringToFront()
      await p.getByText('Bisher: „Widerspricht sich“').waitFor()
      assert.equal(await p.locator('.gegenueber', { hasText: 'Gerade geändert' }).count(), 0)
      await p.locator('.antworten [data-k=verwandt]').click()
      await meldung(p, 'steht inzwischen eine andere Antwort da')
      await p.getByText('Gerade geändert').waitFor()
      await p.locator('.antworten [data-k=verwandt]').click()
      await p.locator('.selbst', { hasText: 'Passt zusammen' }).waitFor()
      await q.close()
    }))

  await fall(`${name}: „Ändern“ übernimmt keine alten Antworten, wenn sich dahinter die eigene Notiz ändert`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const presse = { wert: 'Presse 9' }
      const andere = ['Kühlschmierstoff voll aufdrehen', 'Spannzange gewechselt'].map((t) => legeAn(w, w.a, t, presse))
      const deckel = legeAn(w, w.b, 'Deckel mit 60 Nm anziehen', presse)
      w.anwenden(entscheide(w.daten, w.b, deckel, zuVergleichen(deckel, w.daten), {}, JETZT))
      const p = await mitBestand(f.ctx, w)
      const q = await auf(f.ctx)
      await p.bringToFront()
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag/' + deckel.id)
      await p.locator('.bisher summary').click()
      await knopf(p, /^Antwort ändern: Passt das/).click()
      await p.locator('.eintraege').waitFor()
      const gewaehlte = p.locator('.eintraege input:checked')
      assert.equal(await gewaehlte.count(), 2)

      await werde(q, 'Mechatronik')
      await schreibDahinter(p, q, deckel, 'Deckel mit 80 Nm anziehen')
      await p.locator('.eigenes', { hasText: '80 Nm' }).getByText('Gerade geändert').waitFor()
      assert.equal(await gewaehlte.count(), 0)
      const rest = p.getByRole('button', { name: /passt zusammen$/ })
      await rest.click()
      await meldung(p, 'Deine Notiz hat sich gerade geändert')
      await ausgeruht(p)
      await rest.click()
      await meldung(p, 'Dazu braucht es eine eigene Antwort')
      // Geschrieben ist nichts. Am Baustein steht noch, dass beide neu zu vergleichen sind.
      await nach(q, '#/wissen/' + deckel.id)
      await q.bringToFront()
      assert.equal(await q.locator('.eintraege > li').count(), 2)
      await p.bringToFront()
      for (const b of andere) await p.locator(`.eintraege > li[data-k="${b.id}"]`).getByLabel('Passt zusammen').check()
      await p.getByRole('button', { name: 'Festhalten' }).click()
      await p.locator('.eintraege').waitFor({ state: 'detached' })
      await q.close()
    }))

  await fall(`${name}: „Zurückholen“ nimmt keine Klärung mit, die inzwischen jemand anderes geschrieben hat`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const [x, y] = [legeAn(w, w.a, 'Kühlschmierstoff voll aufdrehen', { wert: 'Presse 9' }), legeAn(w, w.b, 'Trocken fräsen', { wert: 'Presse 9' })]
      w.anwenden(entscheide(w.daten, w.b, y, zuVergleichen(y, w.daten), {}, JETZT))
      const p = await mitBestand(f.ctx, w)
      const q = await auf(f.ctx)
      const satz = 'Trocken nur bei Guss, sonst nie.'
      await werde(q, 'Montage')
      await nach(q, '#/wissen/' + x.id)
      await p.bringToFront()
      await werde(p, 'Mechatronik')
      await nach(p, '#/wissen/' + y.id)
      await p.getByText('Ansehen oder ändern').click()
      await p.locator('.verbindung .antworten [data-k=widerspricht]').click()
      await knopf(p, 'Zurückholen').waitFor()
      // Die Meldung steht neun Sekunden, so lange hat das andere Fenster Zeit. Dort führt der erste Tipp nur hin.
      await q.bringToFront()
      await q.fill('.klaeren textarea', satz)
      await knopf(q, 'Klärung festhalten').click()
      await meldung(q, 'Diese Einordnung hat sich gerade geändert')
      await knopf(q, 'Klärung festhalten').click()
      await q.locator('.klaeren').waitFor({ state: 'detached' })
      await p.bringToFront()
      await knopf(p, 'Zurückholen').click()
      await p.waitForTimeout(700)
      assert.equal(await p.locator('.verbindung').getAttribute('data-art'), 'widerspricht')
      await meldung(p, 'Dazu hat inzwischen jemand geantwortet oder etwas geklärt')
      await p.locator('.weiche', { hasText: satz }).waitFor()
      await q.close()
    }))

  await fall(`${name}: Ein Doppelklick und zweimal Enter zählen als ein Tipp`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const x = legeAn(w, w.a, 'Matrize mit 60 Nm anziehen', { wert: 'Presse 9' })
      const y = legeAn(w, w.b, 'Matrize mit 80 Nm anziehen', { wert: 'Presse 9' })
      const p = await mitBestand(f.ctx, w)
      const q = await auf(f.ctx)
      await werde(q, 'Montage')
      await p.bringToFront()
      await p.setViewportSize({ width: 1200, height: 800 })
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag/' + y.id)
      await p.locator('.antworten [data-k=widerspricht]').click()
      await p.fill('.klaeren textarea', 'Je nach Matrize.')
      const taste = knopf(p, 'Klärung festhalten')
      const nochOffen = async () => {
        await meldung(p, 'Einer der beiden Texte hat sich gerade geändert')
        await p.waitForTimeout(700)
        assert.equal(await taste.count(), 1)
      }
      for (const pause of [100, 350]) {
        await schreibDahinter(p, q, x, `Matrize nie anziehen, Fassung ${pause}`)
        await p.locator('.gegenueber dd', { hasText: `Fassung ${pause}` }).waitFor()
        await zweimal(p, taste, pause)
        await nochOffen()
      }
      await schreibDahinter(p, q, x, 'Matrize nur von Hand anlegen')
      await p.locator('.gegenueber dd', { hasText: 'nur von Hand' }).waitFor()
      await ausgeruht(p)
      await taste.focus()
      for (const warte of [250, 0]) { await p.keyboard.press('Enter'); await p.waitForTimeout(warte) }
      await nochOffen()
      await taste.focus()
      await p.keyboard.press('Enter')
      await p.locator('.klaeren').waitFor({ state: 'detached' })

      // Ohne jede Änderung: Der zweite Klick träfe, was gerade erst aufgetaucht ist.
      const v = welt()
      const [, b] = ['Leitung vorher spülen', 'Leitung vorher spülen'].map((t, i) => legeAn(v, [v.a, v.b][i], t, { wert: 'Presse 9' }))
      await liesBestand(p, v)
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag/' + b.id)
      await p.locator('.antworten [data-k=gleich]').click()
      const zusammen = p.getByRole('button', { name: 'Zusammenführen' })
      await zusammen.waitFor()
      const { x: links, y: oben, width, height } = await zusammen.boundingBox()
      await p.mouse.click(links + width / 2, oben + height / 2)
      await p.waitForTimeout(700)
      assert.equal(await zusammen.count(), 1)
      await zusammen.click()
      await meldung(p, 'Zusammengeführt')

      // Auch der Dialog vor dem Umordnen will gelesen sein. Er bleibt offen.
      const u = welt()
      fertig(u, 'Druck schwankt am Manometer. Zuerst den Bypass geprüft.')
      const neu = fertig(u, 'Druck schwankt am Manometer. Den Filter gereinigt.', {}, u.b)
      u.karte(neu, u.c, JA)
      u.aendere('baustein', neu.id, (z) => gibFrei(z, u.fach, u.daten, JETZT))
      await liesBestand(p, u)
      await werde(p, 'Mechatronik')
      await nach(p, '#/wissen/' + neu.id)
      await p.getByText('Ansehen oder ändern').click()
      await ausgeruht(p)
      await p.locator('.verbindung [data-k=widerspricht]').focus()
      await p.keyboard.press('Enter')
      const aendern = p.locator('dialog[open]').getByRole('button', { name: 'Ändern' })
      await aendern.focus()
      await p.keyboard.press('Enter')
      await p.waitForTimeout(700)
      assert.equal(await aendern.count(), 1)
      assert.equal(await p.locator('.statuswort').textContent(), 'Kuratiertes Erfahrungswissen')
      await aendern.click()
      await p.locator('.verbindung[data-art=widerspricht]').waitFor()
      await q.close()
    }))

  await fall(`${name}: „Gehört zusammen“ gilt nur den Aufnahmen, die dabei dastanden`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      // So lagen Aufnahmen verschiedener Leute früher still in einem Baustein.
      const gemischt = (eins, zwei, text, tag) => {
        const b = legeAn(w, eins, 'Matrize anziehen', { wert: 'Presse 9', tag })
        const { id } = w.notiz(zwei, text, { wert: 'Presse 9', art: 'handgriff', tag })
        w.aendere('aufnahme', id, (a) => ({ ...a, baustein: b.id }))
        return w.aendere('baustein', b.id, (x) => ({ ...x, aufnahmen: [...x.aufnahmen, id], erfasser: [...x.erfasser, zwei.id] }))
      }
      const alt = gemischt(w.a, w.c, 'Matrize anziehen, sagt der Kollege', 14)
      sagtGleich(w, alt, gemischt(w.b, w.buero, 'Matrize anziehen lassen', 15), w.b)
      const p = await mitBestand(f.ctx, w)
      const q = await auf(f.ctx)
      await p.bringToFront()
      await werde(p, 'Montage')
      await nach(p, '#/wissen/' + alt.id)
      const taste = p.getByRole('button', { name: 'Gehört zusammen' })
      await taste.waitFor()
      // Im zweiten Fenster kommt ein weiterer dazu. Am Text ändert das nichts, wohl aber daran, was zu bestätigen ist.
      await q.bringToFront()
      await werde(q, 'Mechatronik')
      await nach(q, '#/wissen/' + alt.id)
      await q.getByRole('button', { name: 'Zusammenführen' }).click()
      await meldung(q, 'Zusammengeführt')
      await p.bringToFront()
      await p.waitForFunction(() => document.querySelectorAll('.abrisse > div').length === 4)
      await taste.click()
      await meldung(p, 'Dieser Baustein hat sich gerade geändert')
      assert.equal(await taste.count(), 1)
      await taste.click()
      await taste.waitFor({ state: 'detached' })
      await q.close()
    }))

  await fall(`${name}: „Dasselbe“ endet nicht in der Sackgasse, und nach dem Zusammenführen stimmt der Titel`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const eins = legeAn(w, w.a, 'Lager warm aufziehen', { wert: 'Presse 9' })
      const zwei = legeAn(w, w.b, 'Lager im Ofen anwärmen und aufziehen', { wert: 'Presse 9' })
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag/' + zwei.id)
      await p.locator('.antworten [data-k=gleich]').click()
      const frage = p.locator('.reden .zusammen')
      await frage.getByText('Dafür müssten beide Sätze gleich lauten').waitFor()
      assert.doesNotMatch(await frage.textContent(), /verschiedene Angaben|nicht zusammenführen/)
      await frage.getByRole('button', { name: 'Getrennt lassen' }).waitFor()
      await barrieren(p)
      for (const width of [320, 1280]) { await p.setViewportSize({ width, height: 800 }); await masse(p) }
      await frage.getByRole('link', { name: 'Bearbeiten' }).click()
      assert.equal(await p.evaluate(() => location.hash), `#/wissen/${zwei.id}/bearbeiten`)
      // Wer hier etwas angleichen soll, muss beide Sätze vor sich haben.
      await p.locator('form.bearbeiten').waitFor()
      const beide = p.locator('main .hinweis', { hasText: 'Dafür müssten beide Sätze gleich lauten: „Lager im Ofen anwärmen und aufziehen“ und „Lager warm aufziehen“.' })
      await beide.waitFor()
      await barrieren(p)
      await masse(p)
      await p.locator('.schrittliste textarea[id^=s]').first().fill('Lager warm aufziehen')
      await p.getByRole('button', { name: 'Speichern' }).click()
      await p.waitForFunction((h) => location.hash === h, '#/wissen/' + zwei.id)
      await nach(p, `#/wissen/${zwei.id}/bearbeiten`)
      assert.equal(await beide.count(), 0)
      await nach(p, '#/freitag/' + zwei.id)
      await p.getByText('Wort für Wort gleich').waitFor()
      await p.locator('.antworten [data-k=gleich]').click()
      await p.getByRole('button', { name: 'Zusammenführen' }).click()
      await meldung(p, 'Zusammengeführt')
      await nach(p, '#/wissen/' + eins.id)
      await p.locator('h1', { hasText: 'Lager warm aufziehen' }).waitFor()

      // Handgriff und Störung mit demselben Schritt. Ändert sich die Zahl, darf oben nicht die alte stehen bleiben.
      const v = welt()
      const macht = (person, text, art, tag, wann) => { v.notiz(person, text, { wert: 'Presse 9', art, tag }); const [b] = v.runde(person, wann); return v.aendere('baustein', b.id, (x) => ({ ...x, gespraech: [] })) }
      const alt = macht(v.a, 'Matrize mit 60 Nm anziehen', 'handgriff', 14, new Date(2026, 11, 18, 9))
      const neu = macht(v.b, 'Presse klemmt. Matrize mit 60 Nm anziehen', 'stoerung', 22, JETZT)
      await liesBestand(p, v)
      await werde(p, 'Mechatronik')
      await nach(p, '#/wissen/' + neu.id)
      await p.locator('.antworten [data-k=gleich]').click()
      await p.locator('.zusammen', { hasText: 'heißt danach „Presse 9: Presse klemmt“' }).getByRole('button', { name: 'Zusammenführen' }).click()
      await meldung(p, 'Zusammengeführt')
      await schreibDahinter(p, p, alt, 'Matrize mit 80 Nm anziehen')
      assert.equal(await p.locator('h1').textContent(), 'Presse 9: Presse klemmt')
      // Der abgelegte fragt nichts mehr.
      const rest = p.locator('.verbindung')
      assert.equal(await rest.locator('h3').textContent(), 'Dasselbe')
      await rest.getByText('Beide Texte ansehen').click()
      assert.match(await rest.locator('.wegseite', { hasText: '60 Nm' }).textContent(), /Abgelegt/)
      await masse(p)
    }))

  await fall(`${name}: Nach dem Zusammenführen steht jeder andere Eintrag nur einmal da`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const presse = { wert: 'Presse 9' }
      const [eins, zwei, zange] = [[w.a, 'Filter gereinigt'], [w.b, 'Filter gereinigt und wieder eingesetzt'], [w.c, 'Spannzange gewechselt']].map(([wer, text]) => {
        const b = legeAn(w, wer, text, presse)
        w.anwenden(entscheide(w.daten, wer, b, zuVergleichen(b, w.daten), {}, JETZT))
        return b
      })
      sagtGleich(w, eins, zwei)
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Fachverantwortung')
      await nach(p, '#/wissen/' + eins.id)
      await p.getByRole('button', { name: 'Zusammenführen' }).click()
      await meldung(p, 'Zusammengeführt')
      const bei = (b) => p.locator('.verbindung', { has: p.locator(`a[href="#/wissen/${b.id}"]`) })
      assert.equal(await bei(zange).count(), 1)
      await nach(p, '#/wissen/' + zange.id)
      assert.equal(await p.locator('.verbindung').count(), 1)
      assert.equal(await bei(eins).count(), 1)
      await bei(eins).getByText('Ansehen oder ändern').click()
      await bei(eins).locator('.antworten [data-k=widerspricht]').click()
      await p.locator('.klaeren').waitFor()
      assert.deepEqual(await p.locator('.verbindung').evaluateAll((l) => l.map((e) => e.dataset.art)), ['widerspricht'])
      // Am abgelegten gibt es dazu nichts mehr zu klären.
      await nach(p, '#/wissen/' + zwei.id)
      await p.getByText('Weiter geht es dort').waitFor()
      assert.equal(await p.locator('.klaeren, .antworten').count(), 0)
      await barrieren(p)
      await masse(p)
      // Die Pause vor einer neuen Frage ist eine Klasse am Wurzelelement. Sie darf keine Zeichnung einfärben.
      assert.equal(await p.evaluate(() => { const w = document.documentElement; w.classList.add('ruhe'); const farbe = getComputedStyle(document.body).stroke; w.classList.remove('ruhe'); return farbe }), 'none')

      // Standen beide im Widerspruch zum selben Dritten, wird das einmal geklärt und nicht noch einmal am abgelegten.
      const v = welt()
      const [warm, kalt, hammer] = [[v.a, 'Lager warm aufziehen'], [v.b, 'Lager warm aufziehen und nachmessen'], [v.c, 'Mit dem Hammer aufschlagen']].map(([wer, text]) => {
        const b = legeAn(v, wer, text, presse)
        const l = zuVergleichen(b, v.daten)
        v.anwenden(entscheide(v.daten, wer, b, l, Object.fromEntries(l.map((e) => [e.id, 'widerspricht'])), JETZT))
        return b
      })
      sagtGleich(v, warm, kalt)
      await liesBestand(p, v)
      await werde(p, 'Fachverantwortung')
      await nach(p, '#/wissen/' + warm.id)
      await p.getByRole('button', { name: 'Zusammenführen' }).click()
      await meldung(p, 'Zusammengeführt')
      assert.equal(await p.locator('.klaeren').count(), 1)
      assert.equal(await bei(hammer).count(), 1)
      await nach(p, '#/wissen/' + kalt.id)
      await p.getByText('Weiter geht es dort').waitFor()
      assert.equal(await p.locator('.klaeren, .antworten').count(), 0)

      // Verliert ein Dritter dabei seine Freigabe, steht er vorher mit Namen da. Danach sieht jemand den Satz noch einmal an.
      const u = welt()
      const [ofen, schlag, ofenlang] = [[u.a, 'Lager warm aufziehen und nachmessen'], [u.b, 'Mit dem Hammer aufschlagen', 'verwandt'], [u.b, 'Lager warm aufziehen', 'widerspricht']].map(([wer, text, art]) => {
        const b = legeAn(u, wer, text, presse)
        const l = zuVergleichen(b, u.daten)
        u.anwenden(entscheide(u.daten, wer, b, l, Object.fromEntries(l.map((e) => [e.id, art])), JETZT))
        return b
      })
      const streit = [...u.daten.verbindung.values()].find((x) => x.neu === ofenlang.id && x.alt === schlag.id)
      u.aendere('verbindung', streit.id, (x) => klaere(x, 'Der Hammer nur bei Stahlnaben.', u.fach, u.daten, JETZT))
      sagtGleich(u, ofen, ofenlang)
      u.karte(schlag, u.c, JA)
      u.aendere('baustein', schlag.id, (x) => gibFrei(x, u.fach, u.daten, JETZT))
      await liesBestand(p, u)
      await werde(p, 'Fachverantwortung')
      await nach(p, '#/wissen/' + ofen.id)
      await p.locator('.zusammen .hinweis', { hasText: `„${schlag.titel}“ ist freigegeben. Danach muss es noch einmal jemand ansehen.` }).waitFor()
      await barrieren(p)
      for (const width of [390, 1280]) { await p.setViewportSize({ width, height: 800 }); await masse(p) }
      await p.getByRole('button', { name: 'Zusammenführen' }).click()
      await meldung(p, 'Zusammengeführt')
      await nach(p, '#/wissen/' + schlag.id)
      assert.equal(await p.locator('.verbindung').count(), 1)
      assert.equal(await p.locator('.klaeren textarea').inputValue(), 'Der Hammer nur bei Stahlnaben.')
      await p.getByRole('button', { name: 'Stimmt so' }).click()
      await p.locator('.klaeren').waitFor({ state: 'detached' })
      // Der abgelegte behält, was zu ihm gesagt wurde. Zu tun ist dort nichts.
      await nach(p, '#/wissen/' + ofenlang.id)
      await bei(schlag).getByText('Der Hammer nur bei Stahlnaben.').waitFor()
      assert.equal(await p.locator('.klaeren, .antworten').count(), 0)
    }))

  await fall(`${name}: Führt ein Fenster zusammen, schreibt das andere nichts mehr an den abgelegten Baustein`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const presse = { wert: 'Presse 9' }
      const [eins, zwei, zange] = [[w.a, 'Filter gereinigt'], [w.b, 'Filter gereinigt und wieder eingesetzt'], [w.c, 'Spannzange gewechselt']].map(([wer, text]) => {
        const b = legeAn(w, wer, text, presse)
        w.anwenden(entscheide(w.daten, wer, b, zuVergleichen(b, w.daten), {}, JETZT))
        return b
      })
      sagtGleich(w, eins, zwei)
      w.karte(zange, w.a, JA)
      w.aendere('baustein', zange.id, (x) => gibFrei(x, w.fach, w.daten, JETZT))
      const bei = (p, b) => p.locator('.verbindung', { has: p.locator(`a[href="#/wissen/${b.id}"]`) })
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Fachverantwortung')
      const [q, r] = [await auf(f.ctx, '#/wissen/' + zange.id), await auf(f.ctx, '#/wissen/' + zwei.id)]
      for (const x of [q, r]) await werde(x, 'Fachverantwortung')
      await q.bringToFront()
      await bei(q, zwei).getByText('Ansehen oder ändern').click()
      await bei(q, zwei).locator('.antworten [data-k=widerspricht]').click()
      await q.locator('dialog[open]', { hasText: 'Die Freigabe fällt weg bei „Presse 9: Spannzange gewechselt“.' }).waitFor()
      await r.bringToFront()
      await knopf(r, 'Ablegen').click()
      await r.locator('dialog[open] textarea').fill('Steht schon woanders')
      await p.bringToFront()
      await nach(p, '#/wissen/' + eins.id)
      await p.getByRole('button', { name: 'Zusammenführen' }).click()
      await meldung(p, 'Zusammengeführt')

      await q.bringToFront()
      await q.locator('dialog[open]').getByRole('button', { name: 'Ändern' }).click()
      await meldung(q, 'ist inzwischen mit einem anderen Baustein zusammengeführt. Weiter geht es dort.')
      assert.equal(await status(q), 'Kuratiertes Erfahrungswissen')
      await q.getByRole('button', { name: 'Dorthin' }).click()
      await q.waitForFunction((h) => location.hash === h, '#/wissen/' + eins.id)
      // Dort gilt die Antwort dann für beide.
      await bei(q, zange).getByText('Ansehen oder ändern').click()
      await bei(q, zange).locator('.antworten [data-k=widerspricht]').click()
      await q.locator('dialog[open]').getByRole('button', { name: 'Ändern' }).click()
      await meldung(q, 'Eingeordnet: Widerspricht sich.')
      await nach(q, '#/wissen/' + zange.id)
      assert.equal(await status(q), 'In Klärung')

      await r.bringToFront()
      await r.locator('dialog[open]').getByRole('button', { name: 'Ablegen' }).click()
      await meldung(r, 'ist inzwischen mit einem anderen Baustein zusammengeführt. Weiter geht es dort.')
      await r.reload()
      await r.getByText('Weiter geht es dort').waitFor()
      assert.equal(await r.getByText('Steht schon woanders').count(), 0)
    }))

  await fall(`${name}: Was zu einem Widerspruch geschrieben oder angefangen ist, übersteht das Zusammenführen`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const presse = { wert: 'Presse 9' }
      const [eins, zange, hammer, zwei] = [[w.a, 'Filter gereinigt'], [w.c, 'Spannzange gewechselt'], [w.c, 'Mit dem Hammer aufschlagen'], [w.b, 'Filter gereinigt und wieder eingesetzt']].map(([wer, text]) => {
        const b = legeAn(w, wer, text, presse)
        const l = zuVergleichen(b, w.daten)
        w.anwenden(entscheide(w.daten, wer, b, l, Object.fromEntries(l.map((e) => [e.id, w.daten.baustein.get(e.id).erfasser[0] === wer.id ? 'verwandt' : 'widerspricht'])), JETZT))
        return b
      })
      const zwischen = (x, y) => [...w.daten.verbindung.values()].find((v) => [v.neu, v.alt].includes(x.id) && [v.neu, v.alt].includes(y.id))
      w.aendere('verbindung', zwischen(zwei, zange).id, (v) => klaere(v, 'Nur bei Guss.', w.b, w.daten, JETZT))
      sagtGleich(w, eins, zwei)
      const p = await mitBestand(f.ctx, w)
      const feld = (b) => p.locator('.verbindung', { has: p.locator(`a[href="#/wissen/${b.id}"]`) }).locator('.klaeren')
      await werde(p, 'Fachverantwortung')
      await nach(p, '#/wissen/' + eins.id)
      await feld(zange).locator('textarea').fill('Nur kalt.')
      await nach(p, '#/wissen/' + hammer.id)
      await feld(zwei).locator('textarea').fill('Den Hammer nur nehmen, wenn')
      await nach(p, '#/wissen/' + eins.id)
      await p.getByRole('button', { name: 'Zusammenführen' }).click()
      await meldung(p, 'Zusammengeführt')
      // Den Satz der anderen Person hat hier noch niemand gelesen. Er steht über dem Feld und bleibt.
      await nach(p, '#/pruefen')
      const streit = p.locator('.verbindung', { hasText: 'Spannzange' })
      assert.equal(await streit.locator('textarea').inputValue(), 'Nur kalt.')
      await streit.getByText('Hier steht inzwischen auch: Nur bei Guss.').waitFor()
      await barrieren(p)
      await masse(p)
      await ausgeruht(p)
      await streit.getByRole('button', { name: 'Stimmt so' }).click()
      await streit.waitFor({ state: 'detached' })
      // Der zum Hammer ist noch offen. Das sagt der Versand, die Karte selbst nicht.
      await nach(p, '#/wissen/' + eins.id)
      await p.getByText('Karte verschicken').click()
      await p.locator('.person', { hasText: 'Montage zwei' }).click()
      await p.locator('dialog[open] .hinweis', { hasText: 'Offen ist noch ein Widerspruch zu „Presse 9: Mit dem Hammer aufschlagen“.' }).waitFor()
      await masse(p)
      await p.locator('dialog[open]').getByRole('button', { name: 'Abbrechen' }).click()
      await nach(p, '#/wissen/' + zange.id)
      assert.equal(await p.locator('.weiche .vorzeilen').textContent(), 'Nur bei Guss.\nNur kalt.')
      // Angefangen war es beim abgelegten. Weitergeschrieben wird am gemeinsamen.
      await p.reload()
      await nach(p, '#/wissen/' + hammer.id)
      assert.equal(await feld(eins).locator('textarea').inputValue(), 'Den Hammer nur nehmen, wenn')
      await feld(eins).locator('textarea').fill('Den Hammer nur nehmen, wenn die Presse steht.')
      await ausgeruht(p)
      await feld(eins).getByRole('button', { name: 'Klärung festhalten' }).click()
      await p.locator('.weiche', { hasText: 'Den Hammer nur nehmen, wenn die Presse steht.' }).waitFor()
    }))

  await fall(`${name}: Zwei angefangene Klärungen werden eine, und gespeichert wird, was im Feld steht`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const [eins, zange, zwei] = [[w.a, 'Filter gereinigt'], [w.c, 'Spannzange gewechselt'], [w.b, 'Filter gereinigt']].map(([wer, text]) => {
        const b = legeAn(w, wer, text, { wert: 'Presse 9' })
        const l = zuVergleichen(b, w.daten)
        w.anwenden(entscheide(w.daten, wer, b, l, Object.fromEntries(l.map((e) => [e.id, 'widerspricht'])), JETZT))
        return b
      })
      sagtGleich(w, eins, zwei)
      const p = await mitBestand(f.ctx, w)
      const feld = (b) => p.locator('.verbindung', { has: p.locator(`a[href="#/wissen/${b.id}"]`) }).locator('.klaeren')
      await werde(p, 'Fachverantwortung')
      await nach(p, '#/wissen/' + zange.id)
      await feld(eins).locator('textarea').fill('Nur kalt.')
      await feld(zwei).locator('textarea').fill('Nur bei Guss.')
      await nach(p, '#/wissen/' + eins.id)
      await p.getByRole('button', { name: 'Zusammenführen' }).click()
      await meldung(p, 'Zusammengeführt')
      await p.reload()
      await nach(p, '#/wissen/' + zange.id)
      assert.equal(await feld(eins).locator('textarea').inputValue(), 'Nur kalt.\nNur bei Guss.')
      await ausgeruht(p)
      await feld(eins).getByRole('button', { name: 'Klärung festhalten' }).click()
      await p.locator('.weiche .vorzeilen').waitFor()
      assert.equal(await p.locator('.weiche .vorzeilen').textContent(), 'Nur kalt.\nNur bei Guss.')
    }))

  await fall(`${name}: Eine angefangene Änderung am Aufgegangenen bleibt vom gemeinsamen aus erreichbar`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const [eins, zwei] = [w.a, w.b].map((wer) => legeAn(w, wer, 'Filter gereinigt', { wert: 'Presse 9' }))
      sagtGleich(w, eins, zwei)
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Fachverantwortung')
      await nach(p, `#/wissen/${zwei.id}/bearbeiten`)
      await p.fill('#bbedingungen', 'Nur bei stehender Presse')
      const q = await auf(f.ctx, '#/wissen/' + eins.id)
      await werde(q, 'Fachverantwortung')
      await q.getByRole('button', { name: 'Zusammenführen' }).click()
      await meldung(q, 'Zusammengeführt')
      await p.bringToFront()
      await p.getByRole('button', { name: 'Speichern' }).click()
      await meldung(p, 'ist inzwischen mit einem anderen Baustein zusammengeführt. Weiter geht es dort.')
      await p.getByRole('button', { name: 'Dorthin' }).click()
      await p.waitForFunction((h) => location.hash === h, '#/wissen/' + eins.id)
      const hinweis = p.locator('.hinweis', { hasText: 'nicht gespeichert' })
      await hinweis.waitFor()
      await p.emulateMedia({ media: 'print' })
      assert.equal(await hinweis.isVisible(), false)
      await p.emulateMedia({ media: null })
      await barrieren(p)
      await masse(p)
      await p.getByRole('link', { name: 'Deinen Text ansehen' }).click()
      await p.waitForFunction((h) => location.hash === h, `#/wissen/${zwei.id}/bearbeiten`)
      assert.equal(await p.inputValue('#bbedingungen'), 'Nur bei stehender Presse')
      await p.getByRole('button', { name: 'Verwerfen' }).click()
      await nach(p, '#/wissen/' + eins.id)
      assert.equal(await p.getByText('nicht gespeichert').count(), 0)
    }))

  await fall(`${name}: Fällt beim Zusammenführen inzwischen mehr weg, führt der erste Tipp nur hin`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const presse = { wert: 'Presse 9' }
      const [ofen, schlag, ofenlang] = [[w.a, 'Lager warm aufziehen und nachmessen'], [w.b, 'Mit dem Hammer aufschlagen', 'verwandt'], [w.b, 'Lager warm aufziehen', 'widerspricht']].map(([wer, text, art]) => {
        const b = legeAn(w, wer, text, presse)
        const l = zuVergleichen(b, w.daten)
        w.anwenden(entscheide(w.daten, wer, b, l, Object.fromEntries(l.map((e) => [e.id, art])), JETZT))
        return b
      })
      const streit = [...w.daten.verbindung.values()].find((x) => x.neu === ofenlang.id && x.alt === schlag.id)
      w.aendere('verbindung', streit.id, (x) => klaere(x, 'Der Hammer nur bei Stahlnaben.', w.fach, w.daten, JETZT))
      sagtGleich(w, ofen, ofenlang)
      w.karte(schlag, w.c, JA)
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Fachverantwortung')
      await nach(p, '#/wissen/' + ofen.id)
      const satz = p.locator('.zusammen .hinweis', { hasText: `„${schlag.titel}“ ist freigegeben.` })
      const taste = p.getByRole('button', { name: 'Zusammenführen' })
      await taste.waitFor()
      assert.equal(await satz.count(), 0)
      const q = await auf(f.ctx, '#/wissen/' + schlag.id)
      await werde(q, 'Fachverantwortung')
      await q.getByRole('button', { name: 'Freigeben' }).click()
      await q.locator('.statuswort', { hasText: 'Kuratiertes Erfahrungswissen' }).waitFor()
      await p.bringToFront()
      await satz.waitFor()
      await p.locator('.zusammen').getByText('Gerade geändert').waitFor()
      await ausgeruht(p)
      await taste.click()
      await meldung(p, 'Es fällt jetzt mehr weg als eben noch. Sieh bitte noch einmal hin.')
      assert.equal(await taste.count(), 1)
      await barrieren(p)
      await taste.click()
      await meldung(p, 'Zusammengeführt')
    }))

  await fall(`${name}: Bleibt nach dem Zusammenführen eine Frage offen, sagt es die Meldung, und Prüfen nennt sie auch an einem anderen Anker`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const [eins, luft, zwei] = [[w.a, 'Filter gereinigt', 'Presse 9'], [w.c, 'Filter gereinigt mit Druckluft', 'Pumpe B3'], [w.b, 'Filter gereinigt', 'Presse 9']].map(([wer, text, wert]) => legeAn(w, wer, text, { wert }))
      w.lege('verbindung', { neu: luft.id, alt: zwei.id, vorschlag: { art: 'verwandt', belege: [] } })
      sagtGleich(w, eins, zwei)
      for (const b of [eins, luft]) w.karte(b, w.buero, JA)
      w.karte(eins, w.c, JA)
      w.karte(luft, w.a, JA)
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Fachverantwortung')
      await nach(p, '#/wissen/' + eins.id)
      await p.getByRole('button', { name: 'Zusammenführen' }).click()
      await meldung(p, `Zusammengeführt. Offen ist noch, wie „${luft.titel}“ dazu passt.`)
      await p.getByRole('button', { name: 'Dorthin' }).click()
      await p.waitForFunction((h) => location.hash === h, '#/wissen/' + luft.id)
      assert.equal(await p.getByText('Nichts zu vergleichen').count(), 0)
      await nach(p, '#/pruefen')
      const teil = p.locator('section', { has: p.getByRole('heading', { name: 'Vor der Freigabe vergleichen' }) })
      await teil.locator('li', { hasText: luft.titel }).waitFor()
      await barrieren(p)
      await masse(p)
      await teil.getByRole('link', { name: luft.titel }).click()
      await ausgeruht(p)
      await p.locator('.verbindung .antworten [data-k=verwandt]').click()
      await p.getByRole('button', { name: 'Freigeben' }).waitFor()
    }))

  await fall(`${name}: Eine Karte unterwegs und eine angefangene Antwort gehen beim Zusammenführen nicht verloren`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const eins = legeAn(w, w.a, 'Filter gereinigt', { wert: 'Presse 9' })
      w.notiz(w.b, 'Filter gereinigt', { wert: 'Presse 9', art: 'handgriff', tag: 14 })
      const [zwei] = w.runde(w.b)
      sagtGleich(w, eins, zwei)
      const k = w.karte(zwei, w.c)
      w.aendere('karte', k.id, (x) => ({ ...x, weg: 'nachricht' }))
      // Eine in der App kann danach niemand mehr beantworten, eine Datei lässt sich nicht noch einmal ausgeben.
      w.karte(zwei, w.buero)
      w.aendere('karte', w.karte(zwei, w.a).id, (x) => ({ ...x, weg: 'datei' }))
      const p = await mitBestand(f.ctx, w)
      await werde(p, 'Mechatronik')
      await nach(p, '#/freitag/' + zwei.id)
      await p.fill('#antwort', 'Der Deckel klemmt am Anfang')
      await nach(p, '#/wissen/' + eins.id)
      await p.getByRole('button', { name: 'Zusammenführen' }).click()
      await meldung(p, 'Zusammengeführt')
      await nach(p, '#/freitag/' + eins.id)
      assert.equal(await p.locator('#antwort').inputValue(), 'Der Deckel klemmt am Anfang')
      await nach(p, '#/pruefen')
      const unterwegs = p.locator('section', { has: p.getByRole('heading', { name: 'Noch unterwegs' }) })
      await unterwegs.waitFor()
      assert.equal(await unterwegs.locator('li', { hasText: 'Innendienst' }).count(), 0)
      assert.equal(await unterwegs.locator('li', { hasText: 'als Datei' }).count(), 1)
      assert.equal(await p.getByRole('button', { name: 'Datei noch einmal' }).count(), 0)
      const zeile = unterwegs.locator('li', { hasText: 'Montage zwei' })
      await zeile.getByText('Zusammengeführt mit „Presse 9: Filter gereinigt“. Dort zählt die Antwort nicht.').waitFor()
      await barrieren(p)
      await masse(p)
      await zeile.getByRole('button', { name: 'Antwort von Hand eintragen' }).click()
      for (const frage of ['nachvollziehbar', 'passt', 'richtig']) await zeile.locator(`input[name$="-${frage}"][value=ja]`).check()
      await zeile.locator('input[name$="-erfahrung"][value=selbst]').check()
      await zeile.getByRole('button', { name: 'Eintragen', exact: true }).click()
      await meldung(p, 'Eingetragen, aber sie erreicht hier niemanden mehr.')
      await zeile.waitFor({ state: 'detached' })
    }))

  await fall(`${name}: „Braucht eine neue Karte“ steht da, wenn sich seit der letzten Antwort etwas geändert hat, und sonst nicht`, () =>
    mitProfil(name, async (f) => {
      const presse = { wert: 'Presse 9' }
      const teil = (p) => p.locator('section', { has: p.getByRole('heading', { name: 'Braucht eine neue Karte' }) })
      const frei = (w, b) => { w.karte(b, w.c, JA); w.aendere('baustein', b.id, (x) => gibFrei(x, w.fach, w.daten, JETZT)) }
      const steht = async (p, was) => {
        for (const wer of ['Montage', 'Fachverantwortung']) {
          await werde(p, wer)
          await nach(p, '#/pruefen')
          if (!was) { assert.equal(await teil(p).count(), 0, wer); assert.equal(await p.locator('nav.bereiche .zahl').count(), 0, wer); continue }
          await teil(p).locator('li', { hasText: was }).waitFor()
          assert.equal(await p.locator('nav.bereiche .zahl').textContent(), '1', wer)
          // Welcher Text hinausgeht, steht erst danach fest.
          assert.equal(await teil(p).getByText('Karte verschicken').count(), 0)
        }
      }
      // Verglichen und freigegeben, dann ergänzt jemand einen Satz.
      const w = welt()
      legeAn(w, w.b, 'Filter gereinigt', presse)
      const x = legeAn(w, w.a, 'Matrize mit 60 Nm anziehen', presse)
      w.anwenden(entscheide(w.daten, w.a, x, zuVergleichen(x, w.daten), {}, JETZT))
      frei(w, x)
      const p = await mitBestand(f.ctx, w)
      await steht(p, null)
      w.anwenden(aendereInhalt(w.daten, x.id, { bedingungen: 'Nur bei kalter Matrize' }, w.buero, JETZT))
      await liesBestand(p, w)
      await steht(p, 'Vorher noch vergleichen')
      await barrieren(p)
      await masse(p)

      // Im Gespräch ist noch eine Rückfrage offen, und eine Klärung kommt dazu.
      const v = welt()
      v.notiz(v.a, 'Matrize mit 60 Nm anziehen', { ...presse, art: 'handgriff', tag: 14 })
      const [z] = v.runde(v.a, new Date(2026, 11, 18, 9))
      v.aendere('baustein', z.id, (b) => bearbeite(b, { ...VOLL, ausloeser: 'Beim Werkzeugwechsel' }, v.a, JETZT))
      frei(v, z)
      const y = legeAn(v, v.b, 'Matrize mit 80 Nm anziehen', presse)
      v.anwenden(entscheide(v.daten, v.b, y, zuVergleichen(y, v.daten), { [z.id]: 'widerspricht' }, JETZT))
      const [s] = v.verbindungen(y)
      v.aendere('verbindung', s.id, (b) => klaere(b, '80 Nm nur mit der neuen Matrize.', v.b, v.daten, JETZT))
      await liesBestand(p, v)
      await steht(p, 'Vorher ist im Gespräch noch etwas offen')

      // Eine Karte kam zurück, am Text ist nichts passiert.
      const u = welt()
      u.karte(legeAn(u, u.a, 'Filter gereinigt', presse), u.c, { ...JA, erfahrung: 'kenne' })
      u.karte(legeAn(u, u.a, 'Haube geputzt', { wert: 'Ofen 3' }), u.c, { ...JA, richtig: 'unsicher' })
      await liesBestand(p, u)
      await steht(p, null)
    }))

  await fall(`${name}: Was früher still zusammenkam, steht zum Nachsehen da, bis es jemand bestätigt oder trennt`, () =>
    mitProfil(name, async (f) => {
      const w = welt()
      const welle = { wert: 'Welle 3', art: 'handgriff' }
      const b = legeAn(w, w.a, 'Lager vorne mit Abzieher gezogen', welle)
      const a = w.notiz(w.b, 'Lager vorne mit Hammer ausgetrieben', { ...welle, baustein: b.id })
      w.aendere('baustein', b.id, (x) => ({ ...x, erfasser: [w.a.id, w.b.id], aufnahmen: [...x.aufnahmen, a.id], schritte: [...x.schritte, { ...x.schritte[0], id: kennung(), text: a.text }], herkunft: { ...x.herkunft, schritte: [...x.herkunft.schritte, { art: 'aufnahme', id: a.id, text: a.text }] } }))
      w.karte(b, w.c, JA)
      w.aendere('baustein', b.id, (x) => gibFrei(x, w.fach, w.daten, JETZT))
      const p = await mitBestand(f.ctx, w)
      const teil = p.locator('section', { has: p.getByRole('heading', { name: 'Noch einmal ansehen' }) })
      const zur = async () => { await werde(p, 'Montage'); await nach(p, '#/pruefen'); await teil.locator('a', { hasText: 'zwei Angaben von verschiedenen Leuten' }).click(); await p.locator('.statuswort', { hasText: 'Kuratiertes' }).waitFor() }
      await zur()
      await barrieren(p)
      await masse(p)
      await p.getByRole('button', { name: 'Gehört zusammen' }).click()
      await p.getByRole('button', { name: 'Gehört zusammen' }).waitFor({ state: 'detached' })
      await p.locator('.statuswort', { hasText: 'Kuratiertes' }).waitFor()
      await nach(p, '#/pruefen')
      assert.equal(await teil.count(), 0)

      await liesBestand(p, w)
      await zur()
      await p.locator('.abrisse > div', { hasText: 'Hammer' }).getByRole('button', { name: 'Gehört nicht dazu' }).click()
      await meldung(p, 'Herausgelöst')
      assert.doesNotMatch(await p.locator('.blatt').textContent(), /Hammer/)
      await nach(p, '#/pruefen')
      assert.equal(await teil.count(), 0)
    }))

  // Nur Chromium stellt hier ein Telefon mit Finger statt Maus nach.
  if (name === 'chromium') await fall(`${name}: Am Telefon steht das Diktat dort, wo man schreibt`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await nach(p, '#/erfassen')
      await p.locator('.taste').first().click()
      const satz = p.getByText('Diktieren geht mit dem Mikrofon der Tastatur')
      await satz.waitFor()
      await nach(p, '#/freitag')
      await p.getByRole('button', { name: 'Runde starten' }).click()
      await satz.waitFor()
    }, { isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } }))

  // WebKit lässt sich keine andere Grundschrift vorgeben.
  if (name !== 'webkit') await fall(`${name}: Schrift auf 200 Prozent am Telefon`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      if (name === 'chromium') await (await f.ctx.newCDPSession(p)).send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } })
      await p.waitForFunction(() => parseFloat(getComputedStyle(document.documentElement).fontSize) >= 32)
      const ansichten = [...['freitag', 'woche', 'pruefen', 'wissen', 'kollegium', 'hilfe'].map((w) => () => nach(p, '#/' + w)),
        // Ein Baustein mit Freigabe und eine Karte, die auf Antwort wartet.
        async () => { await nach(p, '#/wissen'); await p.locator('.register a', { hasText: 'Kuratiertes Erfahrungswissen' }).first().click(); await p.locator('.stand').waitFor(); for (const s of await p.locator('summary').all()) await s.click() },
        async () => { await werde(p, 'Beispiel ohne Rekorder'); await nach(p, '#/pruefen'); await p.locator('.bogen').waitFor(); await masse(p); await werde(p, 'Beispiel Montage') },
        async () => { await nach(p, '#/erfassen'); await p.waitForTimeout(500); await p.locator('.taste').first().click(); await p.locator('.gemerkt').waitFor() },
        async () => { await nach(p, '#/freitag'); if (await p.locator('button.gross').count()) await p.locator('button.gross').click(); await p.locator('#antwort').waitFor() }]
      for (const width of [320, 390]) {
        await p.setViewportSize({ width, height: 844 })
        for (const zeige of ansichten) {
          await zeige()
          await masse(p)
        }
      }
      // Weder die Personenauswahl noch der nächste Schritt schrumpft auf einzelne Buchstaben, und fest steht nichts mehr.
      for (const s of ['#wer', '.naechstes p']) assert.ok((await p.locator(s).boundingBox()).width > 250, s)
      const fest = await p.evaluate(() => [...document.querySelectorAll('#app *')].filter((e) => ['fixed', 'sticky'].includes(getComputedStyle(e).position) && e.checkVisibility()).map((e) => e.className || e.localName))
      assert.deepEqual(fest, [])
      // Eine lange Meldung lässt die halbe Seite frei, und schließen lässt sie sich, ohne zu rollen.
      await werde(p, 'Beispiel ohne Rekorder')
      await nach(p, '#/pruefen')
      await p.locator('.bogen button.haupt').click()
      await meldung(p, 'Hier fehlt noch etwas')
      for (const width of [320, 390]) {
        await p.setViewportSize({ width, height: 844 })
        const [r, zu] = [await p.locator('.meldung').boundingBox(), await p.getByRole('button', { name: 'Meldung schließen' }).boundingBox()]
        assert.ok(r.height <= 423 && r.y + r.height <= 844 && zu.y >= r.y && zu.y + zu.height <= r.y + r.height, JSON.stringify([width, r, zu]))
      }
    }, name === 'firefox' ? { prefs: { 'font.size.variable.x-western': 32 } } : {}))

  // Erzwungene Farben stellt Playwright nur in Chromium zuverlässig nach.
  if (name === 'chromium') await fall(`${name}: erzwungene Farben zeigen Zustände auch ohne Farbe`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await nach(p, '#/woche')
      await p.emulateMedia({ forcedColors: 'active' })
      const stil = (s, was, vor) => p.locator(s).first().evaluate((e, [was, vor]) => getComputedStyle(e, vor)[was], [was, vor])
      assert.notEqual(await stil('.bereiche [aria-current]', 'outlineStyle'), 'none')
      assert.equal(await stil('.bereiche a:not([aria-current])', 'outlineStyle'), 'none')
      assert.notEqual(await stil('.mz.freitag', 'borderTopWidth', '::before'), await stil('.mz.offen', 'borderTopWidth', '::before'))
      assert.notEqual(await stil('#wer', 'appearance'), 'none')
    }))

  await fall(`${name}: Druck anderer Ansichten sagt, was sich drucken lässt`, () =>
    mitProfil(name, async (f) => {
      const p = await insBeispiel(f.ctx)
      await p.emulateMedia({ media: 'print' })
      for (const weg of ['#/woche', '#/freitag', '#/pruefen', '#/wissen']) {
        await nach(p, weg)
        assert.match(await p.locator('main').evaluate((e) => getComputedStyle(e, '::before').content), /ein einzelner Baustein/, weg)
      }
    }))

  if (NIMMT_AUF[name]) await fall(`${name}: Das Mikrofon läuft nie unbemerkt weiter`, () =>
    mitProfil(name, async (f) => {
      await f.ctx.addInitScript(() => {
        const m = navigator.mediaDevices
        const echt = m?.getUserMedia.bind(m)
        if (echt) m.getUserMedia = async (...a) => (window.spur = await echt(...a))
      })
      const p = await insBeispiel(f.ctx)
      const still = () => p.waitForFunction(() => window.spur.getTracks().every((t) => t.readyState === 'ended'))
      const sprich = async () => {
        await nach(p, '#/erfassen')
        await p.waitForTimeout(500)
        await p.locator('.taste').first().click()
        await p.getByRole('button', { name: 'Aufsprechen' }).click()
        await p.locator('.ton.an .ziffern', { hasText: /^[1-9] von 60 s/ }).waitFor()
      }
      // „Fertig“ oben beendet auch die Aufnahme und behält sie.
      await sprich()
      await p.locator('.zurueck').getByRole('button', { name: 'Fertig' }).click()
      await still()
      await p.locator('.ausgabe .zeile').getByRole('button', { name: 'Anhören' }).waitFor()
      // Gelöschter Ton lässt sich zurückholen.
      await p.locator('.ausgabe .zeile').getByRole('button', { name: /Ergänzen/ }).click()
      await p.getByRole('button', { name: 'Ton löschen' }).click()
      await meldung(p, 'Tonnotiz gelöscht')
      await p.getByRole('button', { name: 'Zurückholen' }).click()
      await p.getByRole('button', { name: 'Ton löschen' }).waitFor()
      await p.waitForFunction(() => document.activeElement.matches('.gemerkt'))
      await p.locator('.zurueck').getByRole('button', { name: 'Fertig' }).click()
      // „Rückgängig“ stellt das Mikrofon ab, ohne Fehlermeldung.
      await sprich()
      await p.getByRole('button', { name: 'Rückgängig' }).click()
      await still()
      await meldung(p, 'Aufnahme gelöscht')
      await p.waitForTimeout(300)
      assert.equal(await p.locator('.meldung.ernst').count(), 0)
    }, NIMMT_AUF[name]))
}
schluss()
