// Hülle: Weg, Navigation, gewählte Person, Dialog, Meldungen und unerwartete Fehler.
import { gleicheAn, h, zeichen } from './ansicht/bau.js'
import { messe } from './ansicht/band.js'
import { anfangen, start } from './ansicht/start.js'
import { erfassen } from './ansicht/erfassen.js'
import { beendeAufnahme, klappe, mikrofonleiste, nimmtAuf, sichere, sichereReste } from './ansicht/aufnahme.js'
import { wochenansicht } from './ansicht/woche.js'
import { freitag, zeigeOffenes } from './ansicht/freitag.js'
import { pruefen, wartend } from './ansicht/pruefen.js'
import { wissen } from './ansicht/wissen.js'
import { kollegium } from './ansicht/kollegium.js'
import { einstellungen, hilfe } from './ansicht/mehr.js'
import { faden } from './ansicht/gang.js'
import { rolleTitel, stille } from './ansicht/teile.js'
import { aenderePerson } from './kern/stand.js'
import { daten, geh, hole, ich, imBeispiel, lage, leute, maleMit, melde, merkeWahl, panne, schliesseDialog, schweig, setzeBeispielZurueck, tue, wahl, wechsle, weg, werde, zeichne } from './lage.js'

const HAUPT = [['erfassen', 'Erfassen', 'mic', erfassen], ['woche', 'Woche', 'calendar-days', wochenansicht], ['freitag', 'Freitag', 'messages-square', freitag], ['pruefen', 'Prüfen', 'clipboard-check', pruefen], ['wissen', 'Wissen', 'library-big', wissen]]
const NEBEN = [['kollegium', 'Kollegium', 'users', kollegium], ['einstellungen', 'Einstellungen', 'settings', einstellungen], ['hilfe', 'Hilfe', 'circle-question-mark', hilfe]]

function punkt([ziel, titel, bild], zahl = 0) {
  return h('a', { href: '#/' + ziel, 'aria-current': weg()[0] === ziel ? 'page' : null, 'data-k': ziel }, zeichen(bild), h('span', titel), zahl > 0 && h('b.zahl', { 'aria-label': `${zahl} wartet auf dich` }, zahl))
}

function personenschalter() {
  return h('label.wer', { for: 'wer' }, h('span', 'Es arbeitet'), h('select#wer', { value: ich()?.id ?? '', onchange: (e) => {
    klappe('')
    werde(e.target.value)
    lage.nochmal = ''
    // Ein angefangenes Gespräch gehört der Person, die es führt.
    if (weg()[0] === 'freitag') geh('#/freitag')
    if (weg()[0] === 'erfassen' && !ich().rekorder) geh('#/pruefen')
  } }, !ich() && h('option', { value: '' }, 'Bitte wählen'), leute().map((p) => h('option', { value: p.id }, `${p.name}${p.name.includes(rolleTitel(p.rolle)) || p.fachverantwortung || !p.rekorder ? '' : `, ${rolleTitel(p.rolle)}`}`))))
}

function leiste() {
  return h('header.leiste',
    h('a.typenschild', { href: '#/' + (leute().length ? 'erfassen' : '') }, h('b', 'Freitagsrunde'), ' ', h('span', 'Human Flight Recorder')),
    h('nav.bereiche', { 'aria-label': 'Bereiche' }, HAUPT.map((p) => punkt(p, p[0] === 'pruefen' ? wartend() : 0))),
    leute().length > 0 && personenschalter(),
    h('nav.nebenweg', { 'aria-label': 'Weiteres' }, NEBEN.map((p) => punkt(p))),
  )
}

function beispielstreifen() {
  const s = wahl.faden && faden(daten())
  const da = s && weg()[0] === s.weg.split('/')[1] && (!s.wer || s.wer.id === ich()?.id) && (!s.weg.split('/')[2] || weg()[1] === s.weg.split('/')[2])
  const hin = ({ wer, weg }) => { klappe(''); if (wer) werde(wer.id); geh(weg) }
  return h('aside.beispiel', { 'aria-label': 'Beispielbereich' },
    h('div.kennzeichen', h('b', 'Beispiel'), h('span', 'Alles hier ist erfunden'), h('button', { type: 'button', onclick: setzeBeispielZurueck }, 'Auf Anfang'), h('button', { type: 'button', onclick: () => wechsle('eigen').then(() => geh('#/')) }, 'Verlassen')),
    s && h('div.naechstes', h('p', { role: 'status' }, !s.fertig && h('span', da ? 'Jetzt: ' : 'Als Nächstes: '), h('b', s.text)),
      !da && h('button.klein', { type: 'button', onclick: () => hin(s) }, 'Dorthin', zeichen('arrow-right')),
      da && s.dann && h('button.klein', { type: 'button', onclick: () => hin(s.dann) }, s.dann.text, zeichen('arrow-right')),
      h('button.nurzeichen', { type: 'button', 'aria-label': 'Faden ausblenden', onclick: () => merkeWahl({ faden: false }) }, zeichen('x'))),
  )
}

// Die gewählte Person ist weg, etwa in einem anderen Fenster abgemeldet. Bis zur neuen Wahl handelt hier niemand.
function werJetzt() {
  const vorher = wahl.person[wahl.bereich]
  const war = hole('person', vorher)?.name
  const alle = leute().length ? leute() : [...daten().person.values()]
  return h('main#inhalt.ruhig', { 'data-k': 'werjetzt' }, h('h1', { tabindex: -1 }, 'Wer arbeitet jetzt?'),
    h('p', war ? `„${war}“ ist nicht mehr dabei. ` : vorher && 'Die bisher gewählte Person gibt es hier nicht mehr. ', leute().length ? 'Wähl aus, wer weitermacht.' : 'Es ist gerade niemand angemeldet. Wähl aus, wer wieder mitmacht.'),
    h('div.personen', alle.map((p) => h('button.person', { type: 'button', 'data-k': p.id, onclick: () => tue(async () => {
      if (!p.aktiv) await lage.s.aendere('person', p.id, (x) => aenderePerson(x, { aktiv: true }))
      werde(p.id)
    }) }, h('b', p.name), h('span', rolleTitel(p.rolle))))))
}

const dauerhinweise = () => [lage.s?.ersatz, lage.dauerhaft, lage.s?.unlesbar.length > 0 && (lage.s.unlesbar.length === 1 ? 'Ein gespeicherter Eintrag lässt sich nicht lesen und fehlt in der Ansicht. Er ist nicht gelöscht.' : `${lage.s.unlesbar.length} gespeicherte Einträge lassen sich nicht lesen und fehlen in der Ansicht. Sie sind nicht gelöscht.`)].filter(Boolean)
  .map((t) => h('p.dauerhinweis', { role: 'alert', 'data-k': t }, zeichen('triangle-alert'), t))
  .concat(mikrofonleiste())

function seite() {
  if (lage.fehler) return h('div', h('main#inhalt.ruhig', h('h1', { tabindex: -1 }, 'Der Bestand lässt sich nicht öffnen'), h('p', lage.fehler), h('p', 'Es wurde nichts gelöscht. Lade die Seite neu oder öffne sie in dem Browser, in dem du sie zuletzt benutzt hast.'), h('div.wege', h('button.haupt', { type: 'button', onclick: () => location.reload() }, 'Neu laden'))))
  if (!lage.s) return h('div', h('main#inhalt.ruhig', { 'aria-busy': 'true' }))
  const [ziel] = weg()
  const treffer = [...HAUPT, ...NEBEN].find((p) => p[0] === ziel)
  if (!daten().person.size && !['einstellungen', 'hilfe'].includes(ziel)) return h('div', dauerhinweise(), ziel === 'anfangen' ? anfangen() : start())
  const ansicht = ich() || NEBEN.includes(treffer) ? (treffer ?? HAUPT[0])[3]() : werJetzt()
  if (!ansicht.dataset.k) ansicht.dataset.k = (treffer ?? HAUPT[0])[0]
  return h('div', { class: 'huelle' + (imBeispiel() ? ' im-beispiel' : '') },
    h('a.sprung', { href: '#inhalt', onclick: (e) => { e.preventDefault(); document.querySelector('#inhalt h1')?.focus() } }, 'Zum Inhalt'),
    leiste(),
    h('div.spalte', imBeispiel() && beispielstreifen(), dauerhinweise(), ansicht),
  )
}

const app = document.getElementById('app')
const dialog = document.body.appendChild(h('dialog#dialog', h('div')))
const imDialog = dialog.firstChild
dialog.addEventListener('close', () => { if (lage.dialog) schliesseDialog() })
// Nur ein Klick, der auch daneben begonnen hat, schließt. Wer Text markiert und dabei hinausrutscht, behält den Dialog.
let daneben = false
dialog.addEventListener('pointerdown', (e) => (daneben = e.target === dialog))
dialog.addEventListener('click', (e) => { if (daneben && e.target === dialog) dialog.close() })

// Verschwindet beim Zeichnen das Element mit dem Fokus, bekommt ihn der Nachbareintrag, im Gespräch der neue Schritt und
// sonst die nächste Überschrift. Ein Vorleseprogramm fände seinen Platz sonst nicht wieder.
function umfeld(e) {
  const nahe = []
  for (; e && e !== document.body; e = e.parentElement) nahe.push(e, ...(e.localName === 'li' ? [e.nextElementSibling, e.previousElementSibling] : []))
  return nahe
}
function halteFokus(nahe) {
  const jetzt = document.activeElement
  // Gleich nach dem Schließen gilt noch die Taste im Dialog als aktiv, obwohl sie niemand mehr sieht.
  if (!nahe.length || (jetzt && jetzt !== document.body && jetzt !== dialog && (dialog.open || !dialog.contains(jetzt)))) return
  const da = nahe.find((e) => e?.isConnected)
  if (da === nahe[0]) return da.focus({ preventScroll: true })
  if (da?.closest('.reden')) return zeigeOffenes()
  const teil = da?.localName === 'li' ? da : da?.closest('section, article, aside')
  const ziel = (da?.localName === 'li' ? da : teil?.querySelector('h1, h2, h3, .statuswort')) ?? (dialog.open ? dialog : document).querySelector('#inhalt h1, h2')
  if (ziel) lenke(ziel)
}
function lenke(ziel) {
  if (!ziel.hasAttribute('tabindex')) ziel.tabIndex = -1
  ziel.focus({ preventScroll: true })
}
// Holt zurück, was in der Meldung steht, und führt zu dem Eintrag, der dann wieder da ist.
async function folge({ tue, zu }) {
  schweig()
  await tue()
  queueMicrotask(() => {
    const e = zu && app.querySelector(`[data-k="${zu}"]`)
    if (!e) return
    e.scrollIntoView({ block: 'nearest' })
    lenke(e)
  })
}

let vorDialog = null // Wo der Fokus stand, solange ein Dialog offen ist.
let warDa = false
maleMit(() => {
  document.documentElement.style.colorScheme = wahl.darstellung === 'system' ? 'light dark' : wahl.darstellung
  let fokus = umfeld(document.activeElement)
  // Der offene Dialog gehörte der Person, die gerade weggefallen ist.
  if (warDa && !ich()) lage.dialog = null
  warDa = !!ich()
  try {
    const neu = seite()
    neu.id = 'app'
    gleicheAn(app, neu)
    if (lage.dialog) gleicheAn(imDialog, h('div', lage.dialog()))
  } catch (fehler) {
    console.error(fehler)
    lage.meldung = { ernst: true, text: panne() } // Ohne neuen Auftrag zum Zeichnen, sonst liefe ein bleibender Fehler im Kreis.
    gleicheAn(app, h('div#app', h('main#inhalt.ruhig', h('h1', { tabindex: -1 }, 'Diese Ansicht klemmt'), h('p', 'Dein Bestand ist davon nicht betroffen.'), h('div.wege', h('a.haupt', { href: '#/woche' }, 'Zur Woche'), h('button.neben', { type: 'button', onclick: () => location.reload() }, 'Neu laden')))))
  }
  dialog.classList.toggle('breit', !!lage.breit)
  if (lage.dialog && !dialog.open) {
    vorDialog = fokus
    dialog.showModal()
  } else if (!lage.dialog && vorDialog) {
    dialog.close() // Nach Escape ist er schon zu.
    fokus = vorDialog.length ? vorDialog : [null]
    vorDialog = null
  }
  const m = lage.meldung
  gleicheAn(document.getElementById('meldung'), h('div#meldung', { role: 'status' }, m && h('div', { class: m.ernst ? 'meldung ernst' : 'meldung', 'data-k': m.text }, h('p', m.text), m.knopf && h('button', { type: 'button', onclick: () => folge(m) }, m.knopf), h('button.nurzeichen', { type: 'button', 'aria-label': 'Meldung schließen', onclick: schweig }, zeichen('x')))))
  // Ein offener Dialog liegt über allem, die Meldung muss mit hinein.
  const platz = dialog.open ? dialog : document.body
  const meldung = document.getElementById('meldung')
  if (meldung.parentNode !== platz) platz.prepend(meldung)
  halteFokus(fokus) // Erst jetzt, auch die Meldung kann den Fokus gehabt haben.
  document.documentElement.style.setProperty('--tastatur', `${document.querySelector('.tastatur')?.offsetHeight ?? 0}px`)
  messe()
})

// Zurück führt an die alte Stelle, ein neuer Weg beginnt oben.
history.scrollRestoration = 'manual'
const stellen = new Map()
let hier = location.hash
addEventListener('scroll', () => stellen.set(hier, scrollY), { passive: true })
addEventListener('click', (e) => { if (e.target.closest?.('a[href^="#/"]')) lage.vorwaerts = true }, true)
addEventListener('hashchange', () => {
  const zurueck = !lage.vorwaerts && stellen.has(location.hash)
  hier = location.hash
  lage.vorwaerts = false
  beendeAufnahme()
  stille()
  if (lage.auf) sichere(lage.auf)
  lage.dialog = null
  lage.auf = ''
  lage.nochmal = ''
  lage.besprochen = null
  lage.wieder = null
  lage.gesehen.clear()
  if (lage.meldung?.ernst) schweig()
  zeichne()
  queueMicrotask(() => {
    scrollTo(0, zurueck ? stellen.get(hier) : 0)
    if (lage.dialog) return
    document.querySelector('#inhalt h1')?.focus({ preventScroll: true })
    if (!zurueck && document.querySelector('.bisher')) zeigeOffenes(false)
  })
})
addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey) || !leute().length) return
  e.preventDefault()
  geh('#/wissen')
  setTimeout(() => document.getElementById('suche')?.focus())
})

addEventListener('beforeunload', (e) => { if (lage.s?.ungesichert || nimmtAuf()) e.preventDefault() })
for (const art of ['error', 'unhandledrejection']) addEventListener(art, () => melde(panne(), { ernst: true }))

zeichne()
wechsle(wahl.bereich).then(() => lage.s && sichereReste())
