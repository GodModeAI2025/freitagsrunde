// Was die Oberfläche gerade weiß: Bereich, gewählte Person, Weg, offener Dialog. Der Bestand selbst liegt im Speicher.
import { oeffne } from './speicher.js'
import { beispiel } from './kern/beispiel.js'
import { ROLLEN, leer } from './kern/typen.js'

export const lage = {
  s: null,
  fehler: '', // Der Bestand ließ sich nicht öffnen.
  dauerhaft: '', // Dieses Fenster kann nichts mehr speichern, oder eine Eingabe ist ungesichert.
  dialog: null, // Funktion, die den Inhalt des Dialogs baut.
  meldung: null, // { text, knopf, tue, zu, ernst }, zu ist der Schlüssel des Eintrags, den tue wiederbringt.
  auf: '', // Aufgeklappte Aufnahme.
  vorwaerts: false, // Der nächste Wechsel kommt von einem Verweis, nicht von der Zurück-Taste.
  spaeter: new Set(), // In dieser Sitzung zurückgestellte Schritte.
  besprochen: null, // { id, alt }: was in einem Gespräch schon stand, als es geöffnet wurde.
  wieder: null, // { id, mit }: Bausteine, zu denen jemand seine Antwort gerade ändert.
  gesehen: new Map(), // Je Frage die Fassungen, die beim ersten Blick dastanden, siehe blick().
  umbau: false, // Gezeichnet wird erst wieder, wenn alles zusammenpasst.
}

// Diese Wahlen gehören zum Fenster und nicht zum Bestand. Zwei Fenster dürfen zwei Personen zeigen, deshalb zuerst
// der Speicher des Tabs. Ist beides gesperrt, gilt die Wahl bis zum Neuladen.
const NAME = 'freitagsrunde-wahl'
const vorgabe = { bereich: 'eigen', person: {}, darstellung: 'system', modell: false, faden: true, ort: {} }
export const wahl = { ...vorgabe, ...(lies('sessionStorage') ?? lies('localStorage')) }
function lies(wo) {
  try {
    return JSON.parse(window[wo].getItem(NAME))
  } catch {
    return null
  }
}
export function merkeWahl(werte) {
  Object.assign(wahl, werte)
  for (const wo of ['sessionStorage', 'localStorage'])
    try {
      window[wo].setItem(NAME, JSON.stringify(wahl))
    } catch {
      // Gesperrter Speicher: Die Wahl gilt dann nur in diesem Fenster.
    }
  zeichne()
}

let male = () => {}
let bestellt = false
export const maleMit = (fn) => (male = fn)
export function zeichne() {
  if (bestellt || lage.umbau) return
  bestellt = true
  queueMicrotask(() => {
    bestellt = false
    male()
  })
}

export const daten = () => lage.s?.daten ?? leer()
export const hole = (sammlung, id) => daten()[sammlung].get(id)
export const imBeispiel = () => wahl.bereich === 'beispiel'
// Gleichzeitig Angelegte brauchen eine zweite Ordnung. Sonst käme die Reihenfolge aus den zufälligen Kennungen, und nach
// dem Neuladen arbeitete plötzlich jemand anderes.
const rang = (p) => (p.rekorder ? 0 : 10) + (p.fachverantwortung ? 10 : 0) + ROLLEN.findIndex((r) => r.id === p.rolle)
export const leute = () => [...daten().person.values()].filter((p) => p.aktiv).sort((a, b) => a.erstellt.localeCompare(b.erstellt) || rang(a) - rang(b) || a.name.localeCompare(b.name, 'de'))
// Fällt die gewählte Person weg, rückt niemand still nach. Sonst trüge die nächste Freigabe einen fremden Namen.
export const ich = () => {
  const p = hole('person', wahl.person[wahl.bereich])
  return p?.aktiv ? p : null
}
export const istIch = (id) => ich()?.id === id
export function werde(id) {
  lage.wieder = null
  lage.gesehen.clear()
  merkeWahl({ person: { ...wahl.person, [wahl.bereich]: id } })
}

export const weg = () => location.hash.replace(/^#\//, '').split('/').map((t) => { try { return decodeURIComponent(t) } catch { return t } })
export function geh(ziel) {
  if (location.hash === ziel) return zeichne()
  lage.vorwaerts = true
  location.hash = ziel
}

let uhr
export function melde(text, mehr = {}) {
  clearTimeout(uhr)
  lage.meldung = { text, ...mehr }
  if (!mehr.ernst) uhr = setTimeout(schweig, 9000)
  zeichne()
}
export function schweig() {
  clearTimeout(uhr)
  lage.meldung = null
  zeichne()
}

export function zeigeDialog(bau, breit = false) {
  lage.dialog = bau
  lage.breit = breit
  zeichne()
}
export const schliesseDialog = () => zeigeDialog(null)

// Sätze, die für Menschen geschrieben sind. Was der Browser selbst wirft, ist englisch und hilft hier niemandem.
export { meldung as eigen } from './kern/typen.js'
export const satzZu = (fehler, sonst = panne()) => (fehler.eigen || fehler.art ? fehler.message : sonst)
export function panne() {
  const sicher = lage.s && !lage.s.ersatz && !lage.dauerhaft
  return `Da ist etwas schiefgegangen. ${sicher ? 'Was du eingegeben hast, ist gesichert. Du kannst weitermachen oder die Seite neu laden.' : 'Deine letzte Eingabe ist nicht gesichert, kopiere sie, bevor du neu lädst.'}`
}

// Jede Handlung läuft hier durch: Fehler stehen als Satz da, Erfolg meldet nur, wer wirklich gespeichert hat.
export async function tue(handlung, abbruch) {
  try {
    await handlung()
    return true
  } catch (fehler) {
    if (abbruch?.aborted) return false // Selbst abgebrochen, das muss niemand gemeldet bekommen.
    const niemand = !ich() && fehler instanceof TypeError
    if (!niemand && !fehler.eigen && !fehler.art) console.error(fehler)
    // hin nennt den Baustein, an dem es weitergeht, siehe verlangeDa.
    melde(niemand ? 'Wähl zuerst, wer jetzt arbeitet.' : satzZu(fehler), { ernst: true, ...(fehler.hin && { knopf: 'Dorthin', tue: () => geh('#/wissen/' + fehler.hin) }) })
    return false
  }
}
export const aendere = (sammlung, id, wie, mehr) => tue(() => lage.s.aendere(sammlung, id, wie, mehr))
export const zusammen = (aenderungen, mehr) => tue(() => lage.s.zusammen(aenderungen, mehr))
export const lege = (sammlung, satz) => ({ sammlung, id: satz.id, wie: () => satz })

export async function wechsle(bereich) {
  const alt = lage.s
  lage.s = null
  lage.fehler = ''
  lage.dauerhaft = ''
  lage.dialog = null
  await alt?.schliesse()
  merkeWahl({ bereich })
  try {
    const s = await oeffne(bereich)
    if (bereich === 'beispiel' && !s.daten.person.size) {
      await s.ersetze(beispiel(new Date()))
      merkeWahl({ person: { ...wahl.person, beispiel: undefined } })
    }
    s.beobachte((e) => {
      if (e.was === 'eingabe' || e.was === 'veraltet' || e.was === 'verloren') lage.dauerhaft = e.text
      else if (!s.ungesichert && lage.dauerhaft.startsWith('Deine Eingabe')) lage.dauerhaft = '' // Es wurde wieder gespeichert.
      zeichne()
    })
    lage.s = s
    if (!wahl.person[bereich] && leute().length) werde(leute()[0].id)
  } catch (fehler) {
    lage.fehler = satzZu(fehler, 'Beim Lesen ist etwas schiefgegangen.')
  }
  zeichne()
}

export async function setzeBeispielZurueck() {
  const name = ich()?.name
  lage.umbau = true
  const gut = await tue(() => lage.s.ersetze(beispiel(new Date())))
  lage.umbau = false
  if (!gut) return zeichne()
  lage.spaeter.clear()
  lage.besprochen = null
  lage.wieder = null
  lage.gesehen.clear()
  lage.auf = ''
  merkeWahl({ ort: {}, faden: true })
  werde((leute().find((p) => p.name === name) ?? leute()[0]).id)
  melde('Die Beispielwoche steht wieder am Anfang.')
}
