// Fälle aus der neunten Prüfung. Zu jedem Fund scheiterte ein Test an der Fassung davor. Gemessen wird, was jemand merkt: Status,
// Freigabe, Listen, die Sätze auf Seite und Karte, der Verweis, der Dialog.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as runde from '../../src/kern/runde.js'
import * as stand from '../../src/kern/stand.js'
import { lies, packe } from '../../src/kern/sicherung.js'
import { JA, JETZT, VOLL, welt } from './hilfe.mjs'
import { klaerungenVon } from './modell.mjs'
import { dialogZu, seiteVon } from './seite.mjs'

const FILTER = 'Filter gereinigt'
const MEHR = 'Filter gereinigt und wieder eingesetzt'
const ZANGE = 'Spannzange gewechselt'
const HYDRAULIK = 'Hydraulikfilter gereinigt, Dichtung geprüft und Ventil eingesetzt'

const jetzt = (w, b) => w.daten.baustein.get(b.id)
const zwischen = (w, x, y) => [...w.daten.verbindung.values()].filter((v) => [v.neu, v.alt].includes(x.id) && [v.neu, v.alt].includes(y.id))
// Vollständig bis auf die Karte. Die Reihenfolge der Tage entscheidet, wer der ältere ist.
function schreibe(w, person, text, tag, wert = 'Presse 9') {
  w.notiz(person, text, { wert, art: 'handgriff', tag })
  const [b] = w.runde(person, new Date(2026, 11, tag + 1, 9))
  w.anwenden(runde.aendereInhalt(w.daten, b.id, { ...VOLL, ausloeser: 'Beim Werkzeugwechsel' }, person, JETZT))
  return jetzt(w, b)
}
// Über die Liste am Baustein x. Wer schon geantwortet hat, ändert seine Antwort.
const sagt = (w, x, y, art) => w.anwenden(runde.entscheide(w.daten, w.fach, jetzt(w, x), runde.zuVergleichen(jetzt(w, x), w.daten, JETZT, [y.id]).filter((e) => e.id === y.id), { [y.id]: art }, JETZT))
const ordne = (w, x, y, art) => w.aendere('verbindung', zwischen(w, x, y)[0].id, (v) => runde.ordneEin(v, art, w.fach, w.daten, JETZT))
const klaert = (w, x, y, text) => w.aendere('verbindung', zwischen(w, x, y)[0].id, (v) => stand.klaere(v, text, w.fach, w.daten, JETZT))
const fuehre = (w, alt, neu) => { if (!zwischen(w, neu, alt).some((v) => stand.einordnung(v, w.daten) === 'gleich')) sagt(w, neu, alt, 'gleich'); w.anwenden(runde.fuehreZusammen(jetzt(w, alt), jetzt(w, neu), w.daten, JETZT).aenderungen) }
const lege = (w, b) => w.aendere('baustein', b.id, (x) => stand.legeAb(x, 'Umgebaut', w.fach, w.daten, JETZT))
const hole = (w, b) => w.aendere('baustein', b.id, (x) => stand.holeHervor(x, w.fach, w.daten))
const status = (w, b) => stand.bewerte(jetzt(w, b), w.daten).status
const darf = (w, b) => stand.darfFreigeben(w.fach2, jetzt(w, b), w.daten)
const offen = (w, b) => stand.bewerte(jetzt(w, b), w.daten).kriterien.widerspruchsfrei
const seite = (w, b) => seiteVon(w, b, w.fach)
const karte = (w, b) => klaerungenVon(jetzt(w, b), w.daten).join('\n').split('\n')
const blatt = (w, b) => seite(w, b).saetze.join('\n').split('\n')
const dialog = (w, alt, neu) => dialogZu(w, zwischen(w, alt, neu)[0], w.fach)

function gibFrei(w, b) {
  w.karte(b, w.buero, JA)
  w.aendere('baustein', b.id, (x) => stand.gibFrei(x, w.fach2, w.daten, JETZT))
}
const betrieb = () => { const w = welt(); w.fach2 = w.lege('person', { name: 'Fachverantwortung zwei', rolle: 'mechatroniker', fachverantwortung: true }); return w }

// Der Widerspruch zwischen den beiden steht an jedem von ihnen, und keiner geht ohne Klärung durch.
function streitet(w, x, y, wann = '') {
  for (const [b, anderer] of [[x, y], [y, x]]) {
    const satz = `„${jetzt(w, anderer).titel}“`
    assert.notEqual(status(w, b), 'kuratiert', `„${jetzt(w, b).titel}“ ist trotz Widerspruch freigegeben. ${wann}`)
    const { ok, gruende } = darf(w, b)
    assert.equal(ok, false, wann)
    assert.ok(gruende.some((g) => g.includes(satz) && /Widerspruch|Klärung/.test(g)), `${jetzt(w, b).titel} ${wann}: ${gruende.join(' ')}`)
    assert.ok(seite(w, b).zu(anderer).includes('Widerspricht sich'), `Seite von ${jetzt(w, b).titel} ${wann}`)
  }
}

// alt und D sind „Dasselbe“ und freigegeben, neu widerspricht D. Während neu in alt aufgeht, ist D abgelegt.
function verlorenerWiderspruch(textNeu, satz) {
  const w = betrieb()
  const alt = schreibe(w, w.a, FILTER, 5)
  const dritter = schreibe(w, w.c, ZANGE, 7)
  sagt(w, dritter, alt, 'gleich')
  for (const b of [alt, dritter]) gibFrei(w, b)
  const neu = schreibe(w, w.b, textNeu, 9)
  sagt(w, neu, dritter, 'widerspricht')
  if (satz) klaert(w, neu, dritter, satz)
  else assert.deepEqual([status(w, alt), status(w, dritter), seite(w, dritter).status], ['kuratiert', 'klaerung', 'In Klärung'])
  sagt(w, neu, alt, 'gleich')
  lege(w, dritter)
  fuehre(w, alt, neu)
  hole(w, dritter)
  return { w, alt, neu, dritter }
}

test('Fund 1: Ein offener Widerspruch zu jemandem, der gerade abgelegt ist, überlebt das Zusammenführen', () => {
  const { w, alt, dritter } = verlorenerWiderspruch(FILTER)
  streitet(w, alt, dritter)
  for (const b of [alt, dritter]) assert.equal(seite(w, b).status, 'In Klärung')
})

test('Fund 1: Auch mit neuem Text wird aus dem Widerspruch kein bloßes „noch nicht verglichen“', () => {
  const { w, alt, dritter } = verlorenerWiderspruch(MEHR)
  streitet(w, alt, dritter)
})

test('Fund 1: Der Klärungssatz kommt beim gemeinsamen Baustein an', () => {
  for (const text of [FILTER, MEHR]) {
    const { w, alt, dritter } = verlorenerWiderspruch(text, 'Nur bei kaltem Motor.')
    for (const b of [alt, dritter]) assert.deepEqual([karte(w, b), blatt(w, b)], [['Nur bei kaltem Motor.'], ['Nur bei kaltem Motor.']], `${jetzt(w, b).titel}, ${text}`)
    streitet(w, alt, dritter, text)
  }
})

test('Fund 1: „Dasselbe“ gegen „Passt zusammen“ wird auch ohne neuen Text neu gefragt', () => {
  const w = betrieb()
  const alt = schreibe(w, w.a, FILTER, 5)
  const dritter = schreibe(w, w.c, ZANGE, 7)
  sagt(w, dritter, alt, 'gleich')
  const neu = schreibe(w, w.b, FILTER, 9)
  sagt(w, neu, dritter, 'verwandt')
  lege(w, dritter)
  fuehre(w, alt, neu)
  hole(w, dritter)
  assert.deepEqual(offen(w, alt).verglichen.map((x) => x.art), [])
  assert.deepEqual(runde.zuVergleichen(jetzt(w, alt), w.daten).map((e) => e.id), [dritter.id])
  assert.match(seite(w, alt).kriterien, /noch nicht verglichen/)
})

test('Fund 2: Die Seite zeigt den Widerspruch zu einem von Hand Abgelegten samt Satz, genau wie die Karte', () => {
  const w = betrieb()
  const aelterer = schreibe(w, w.a, FILTER, 3)
  const dritter = schreibe(w, w.c, ZANGE, 5)
  const x = schreibe(w, w.b, MEHR, 7)
  sagt(w, x, aelterer, 'gleich')
  sagt(w, x, dritter, 'widerspricht')
  klaert(w, x, dritter, 'Nur bei kaltem Motor.')
  lege(w, x)
  assert.deepEqual(karte(w, dritter), ['Nur bei kaltem Motor.'])
  assert.deepEqual(blatt(w, dritter), ['Nur bei kaltem Motor.'])
  assert.deepEqual(seite(w, dritter).zu(x), ['Widerspricht sich'])
})

test('Fund 3: Der Verweis führt zu dem, in den zusammengeführt wurde, auch wenn der später von Hand abgelegt ist', () => {
  const w = betrieb()
  const a = schreibe(w, w.a, FILTER, 3)
  const b = schreibe(w, w.b, MEHR, 5)
  const c = schreibe(w, w.c, ZANGE, 7)
  sagt(w, b, a, 'gleich')
  fuehre(w, b, c)
  lege(w, b)
  assert.equal(seite(w, c).weiter, b.id)
  assert.equal(stand.ziel(jetzt(w, c), w.daten).id, b.id)
  // B selbst ist nirgends aufgegangen.
  assert.equal(seite(w, b).weiter, null)
})

test('Fund 3: Der Verweis hängt nicht daran, wo die Aufnahme heute liegt', () => {
  for (const wie of ['herausgelöst', 'fehlt']) {
    const w = betrieb()
    const dritter = schreibe(w, w.c, FILTER, 3)
    const alt = schreibe(w, w.a, ZANGE, 5)
    sagt(w, alt, dritter, 'verwandt')
    // Dem Dritten sieht neu ähnlich. Diese Verbindung steht deshalb zuerst im Bestand.
    const neu = schreibe(w, w.b, MEHR, 7)
    sagt(w, neu, dritter, 'gleich')
    fuehre(w, alt, neu)
    const aufnahme = w.daten.aufnahme.get(neu.aufnahmen[0])
    if (wie === 'herausgelöst') w.anwenden(runde.loese(w.daten, jetzt(w, alt), aufnahme, JETZT))
    else w.daten = { ...w.daten, aufnahme: new Map([...w.daten.aufnahme].filter(([id]) => id !== aufnahme.id)) }
    assert.equal(seite(w, neu).weiter, alt.id, wie)
  }
})

test('Fund 4: Eine offene Frage an einem anderen Anker sperrt danach auch den gemeinsamen Baustein', () => {
  const w = betrieb()
  const dritter = schreibe(w, w.c, HYDRAULIK, 3, 'Presse 4')
  const alt = schreibe(w, w.a, HYDRAULIK, 5)
  ordne(w, alt, dritter, 'verwandt')
  const neu = schreibe(w, w.b, `${HYDRAULIK}. Manometer beobachtet`, 7)
  sagt(w, neu, alt, 'gleich')
  assert.deepEqual(darf(w, neu).gruende.filter((g) => g.includes('noch nicht eingeordnet')).length, 1)
  fuehre(w, alt, neu)
  w.karte(alt, w.buero, JA)
  const { ok, gruende } = darf(w, alt)
  assert.deepEqual([ok, gruende], [false, [`Die Verbindung zu „${dritter.titel}“ ist noch nicht eingeordnet.`]])
  assert.match(seite(w, alt).kriterien, /noch nicht eingeordnet/)
  assert.deepEqual(runde.zuVergleichen(jetzt(w, alt), w.daten).map((e) => e.id), [dritter.id])
})

test('Fund 5: Am Zurückgeholten steht kein Satz, den jemand zu einem anderen Paar geschrieben hat', () => {
  const w = betrieb()
  const dritter = schreibe(w, w.c, ZANGE, 3)
  const alt = schreibe(w, w.a, FILTER, 5)
  const neu = schreibe(w, w.b, MEHR, 7)
  sagt(w, alt, dritter, 'widerspricht')
  klaert(w, alt, dritter, 'Filter nur kalt anfassen.')
  ordne(w, alt, dritter, 'verwandt')
  sagt(w, neu, dritter, 'widerspricht')
  fuehre(w, alt, neu)
  hole(w, neu)
  assert.doesNotMatch(seite(w, neu).verlauf, /Filter nur kalt anfassen/)
  sagt(w, neu, dritter, 'widerspricht')
  assert.deepEqual([klaerungenVon(jetzt(w, neu), w.daten), seite(w, neu).saetze], [[], []])
  assert.doesNotMatch(seite(w, neu).text, /Filter nur kalt anfassen/)
})

// Beide widersprechen dem Dritten, jeder mit eigenem Satz. Nach dem Zusammenführen sieht jemand noch einmal hin.
function zweiSaetze() {
  const w = betrieb()
  const dritter = schreibe(w, w.c, ZANGE, 3)
  const alt = schreibe(w, w.a, FILTER, 5)
  const neu = schreibe(w, w.b, MEHR, 7)
  sagt(w, alt, dritter, 'widerspricht')
  klaert(w, alt, dritter, 'Nur kalt.')
  sagt(w, neu, dritter, 'widerspricht')
  klaert(w, neu, dritter, 'Nur bei Guss.')
  fuehre(w, alt, neu)
  for (const v of zwischen(w, alt, dritter)) w.aendere('verbindung', v.id, (x) => stand.klaere(x, x.klaerung.text, w.fach, w.daten, JETZT))
  return { w, alt, dritter }
}

test('Fund 6: Zwei Widersprüche zum selben Dritten sind danach ein Eintrag mit beiden Sätzen', () => {
  const { w, alt, dritter } = zweiSaetze()
  for (const [b, anderer] of [[alt, dritter], [dritter, alt]]) {
    assert.deepEqual(seite(w, b).zu(anderer), ['Widerspricht sich'])
    assert.deepEqual([karte(w, b), blatt(w, b)].map((l) => l.sort()), [['Nur bei Guss.', 'Nur kalt.'], ['Nur bei Guss.', 'Nur kalt.']])
  }
})

test('Fund 6: Wer umordnet, ordnet das ganze Paar um, am Eintrag und über die Liste', () => {
  for (const wie of [ordne, sagt]) {
    const { w, alt, dritter } = zweiSaetze()
    wie(w, alt, dritter, 'verwandt')
    for (const [b, anderer] of [[alt, dritter], [dritter, alt]]) {
      assert.deepEqual(offen(w, b).verglichen.map((x) => x.art), ['verwandt'], wie.name)
      assert.deepEqual([seite(w, b).zu(anderer), karte(w, b), blatt(w, b)], [['Passt zusammen'], [''], ['']], wie.name)
    }
  }
})

// So stand es in älteren Beständen: zu einem Paar zwei Verbindungen, hier eine davon andersherum.
async function eingelesen(einer, anderer, saetze = []) {
  const w = betrieb()
  const dritter = schreibe(w, w.c, ZANGE, 3)
  const alt = schreibe(w, w.a, FILTER, 5)
  sagt(w, alt, dritter, einer)
  if (saetze[0]) klaert(w, alt, dritter, saetze[0])
  const zweite = w.lege('verbindung', { neu: dritter.id, alt: alt.id, vorschlag: { art: 'verwandt', belege: [] } })
  w.aendere('verbindung', zweite.id, (v) => stand.bestaetige(v, anderer, w.fach, JETZT, w.daten))
  if (saetze[1]) w.aendere('verbindung', zweite.id, (v) => stand.klaere(v, saetze[1], w.fach, w.daten, JETZT))
  const e = lies(await packe(w.daten, JETZT))
  assert.deepEqual([e.ok, e.fehler], [true, []])
  w.daten = e.daten
  return { w, alt, dritter }
}

test('Fund 7: Aus doppelten Verbindungen in einer alten Sicherung wird beim Einlesen eine', async () => {
  for (const [einer, anderer, bleibt] of [['verwandt', 'verwandt', 'verwandt'], ['verwandt', 'gleich', null], ['verwandt', 'widerspricht', 'widerspricht'], ['widerspricht', 'verwandt', 'widerspricht']]) {
    const { w, alt, dritter } = await eingelesen(einer, anderer)
    for (const [b, x] of [[alt, dritter], [dritter, alt]]) {
      // Was noch zu vergleichen ist, steht oben auf der Seite und nicht noch einmal unter den Zusammenhängen.
      assert.deepEqual([seite(w, b).zu(x).length, runde.zuVergleichen(b, w.daten).filter((e) => e.id === x.id).length], bleibt === null ? [0, 1] : [1, 0], `${einer}, ${anderer}`)
      assert.deepEqual(offen(w, b).verglichen.map((y) => y.art), bleibt ? [bleibt] : [], `${einer}, ${anderer}`)
      assert.equal(offen(w, b).ok, bleibt === 'verwandt', `${einer}, ${anderer}`)
    }
    if (bleibt === 'widerspricht') streitet(w, alt, dritter, `${einer}, ${anderer}`)
    // Eine neue Antwort gilt danach für das ganze Paar.
    sagt(w, alt, dritter, 'keine')
    assert.deepEqual(offen(w, alt).verglichen.map((y) => y.art), ['keine'], `${einer}, ${anderer}`)
  }
})

test('Fund 7: Beim Einlesen geht kein Klärungssatz verloren, und ein offener Widerspruch bleibt offen', async () => {
  const beide = await eingelesen('widerspricht', 'widerspricht', ['Nur kalt.', 'Nur bei Guss.'])
  const einer = await eingelesen('widerspricht', 'widerspricht', ['', 'Nur bei Guss.'])
  for (const [{ w, alt, dritter }, soll] of [[beide, ['Nur bei Guss.', 'Nur kalt.']], [einer, ['Nur bei Guss.']]]) for (const [b, x] of [[alt, dritter], [dritter, alt]]) {
    assert.deepEqual([karte(w, b), blatt(w, b)].map((l) => l.sort()), [soll, soll])
    assert.deepEqual(seite(w, b).zu(x), ['Widerspricht sich'])
  }
  streitet(einer.w, einer.alt, einer.dritter)
})

test('Fund 8: Verliert ein Dritter durch das Zusammenführen seine Freigabe, nennt ihn der Dialog vorher', () => {
  const w = betrieb()
  const dritter = schreibe(w, w.c, ZANGE, 3)
  const alt = schreibe(w, w.a, `${FILTER}. Dichtung geprüft`, 5)
  const neu = schreibe(w, w.b, FILTER, 9)
  sagt(w, alt, dritter, 'verwandt')
  sagt(w, neu, dritter, 'widerspricht')
  klaert(w, neu, dritter, 'Nur bei Guss.')
  sagt(w, neu, alt, 'gleich')
  gibFrei(w, dritter)
  const vorher = dialog(w, alt, neu)
  assert.match(vorher, /Inhaltlich kommt nichts dazu/)
  fuehre(w, alt, neu)
  assert.equal(status(w, dritter), 'klaerung')
  assert.ok(vorher.includes(`„${dritter.titel}“`), vorher)
})

test('Fund 8: Kommt eine Frage neu, gehört sie dem gemeinsamen Baustein, und der Dritte behält seine Freigabe', () => {
  for (const [einer, anderer] of [['verwandt', 'gleich'], ['gleich', 'verwandt'], ['verwandt', 'keine'], ['keine', 'verwandt']]) {
    const w = betrieb()
    const alt = schreibe(w, w.a, HYDRAULIK, 3)
    const dritter = schreibe(w, w.c, HYDRAULIK, 5, 'Presse 4')
    const neu = schreibe(w, w.b, `${HYDRAULIK}. Manometer beobachtet`, 7)
    ordne(w, dritter, alt, einer)
    ordne(w, neu, dritter, anderer)
    sagt(w, neu, alt, 'gleich')
    gibFrei(w, dritter)
    fuehre(w, alt, neu)
    const wann = `${einer}, ${anderer}`
    assert.deepEqual([status(w, dritter), seite(w, dritter).status], ['kuratiert', 'Kuratiertes Erfahrungswissen'], wann)
    assert.deepEqual(darf(w, alt).gruende.filter((g) => g.includes(`„${dritter.titel}“`)), [`Die Verbindung zu „${dritter.titel}“ ist noch nicht eingeordnet.`], wann)
  }
})

test('Fund 9: Zurückgeholt ist ein Baustein mit offenem Widerspruch nicht wieder freigegeben', () => {
  for (const vorherZuAlt of [null, 'verwandt', 'gleich']) {
    const w = betrieb()
    const dritter = schreibe(w, w.c, ZANGE, 3)
    const alt = schreibe(w, w.a, FILTER, 5)
    const neu = schreibe(w, w.b, MEHR, 9)
    if (vorherZuAlt) sagt(w, alt, dritter, vorherZuAlt)
    sagt(w, neu, alt, 'gleich')
    sagt(w, neu, dritter, 'verwandt')
    gibFrei(w, neu)
    assert.equal(status(w, neu), 'kuratiert')
    ordne(w, neu, dritter, 'widerspricht')
    assert.equal(status(w, neu), 'klaerung')
    fuehre(w, alt, neu)
    hole(w, neu)
    assert.equal(seite(w, neu).status, 'In Klärung', String(vorherZuAlt))
    streitet(w, neu, dritter, String(vorherZuAlt))
  }
})
