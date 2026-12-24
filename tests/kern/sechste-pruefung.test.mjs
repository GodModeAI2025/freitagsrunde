// Fälle aus der sechsten Prüfung. Zu jedem Fund scheiterte ein Test an der Fassung davor. Was nur die Ansicht betrifft, steht in ui.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as runde from '../../src/kern/runde.js'
import * as stand from '../../src/kern/stand.js'
import { streit } from '../../src/kern/vergleich.js'
import { JA, JETZT, VOLL, sagtGleich, welt } from './hilfe.mjs'
import { FRAGT } from './paare.mjs'

const jetzt = (w, b) => w.daten.baustein.get(b.id)
const presse = { wert: 'Presse 9', art: 'handgriff' }
const schreibe = (w, person, text, mehr = presse, wann = JETZT) => { w.notiz(person, text, mehr); return w.runde(person, wann)[0] }
const zwischen = (w, x, y) => [...w.daten.verbindung.values()].filter((v) => [v.neu, v.alt].includes(x.id) && [v.neu, v.alt].includes(y.id))
const arten = (w, x, y) => zwischen(w, x, y).map((v) => stand.einordnung(v, w.daten))
const fuehre = (w, alt, neu) => w.anwenden(runde.fuehreZusammen(jetzt(w, alt), jetzt(w, neu), w.daten, JETZT).aenderungen)
function sagt(w, neu, alt, art, person) {
  const v = zwischen(w, neu, alt)[0] ?? w.lege('verbindung', { neu: neu.id, alt: alt.id, vorschlag: { art: 'verwandt', belege: [] } })
  return w.aendere('verbindung', v.id, (x) => runde.ordneEin(x, art, person, w.daten, JETZT))
}

// Woran die Ansicht merkt, dass jemand nicht mehr dasselbe vor sich hat

test('Text, Antwort und Klärung haben je eine Fassung, und nur ihre Änderung ändert sie', () => {
  const w = welt()
  const a = schreibe(w, w.a, 'Deckel mit 60 Nm anziehen', { ...presse, tag: 14 }, new Date(2026, 11, 18, 9))
  const b = schreibe(w, w.b, 'Deckel mit 80 Nm anziehen')
  const v = zwischen(w, a, b)[0]
  const gesehen = () => [a, b, v].map((x) => stand.fassung(x.id, w.daten))
  let vorher = gesehen()
  const anders = () => { const jetzt = gesehen(); const l = jetzt.map((x, i) => x !== vorher[i]); vorher = jetzt; return l }
  w.aendere('verbindung', v.id, (x) => ({ ...x, rev: x.rev + 1 }))
  assert.deepEqual(anders(), [false, false, false])
  w.aendere('verbindung', v.id, (x) => runde.ordneEin(x, 'widerspricht', w.b, w.daten, JETZT))
  assert.deepEqual(anders(), [false, false, true])
  w.aendere('verbindung', v.id, (x) => stand.klaere(x, '80 Nm nur mit der neuen Dichtung.', w.b, w.daten, JETZT))
  assert.deepEqual(anders(), [false, false, true])
  w.anwenden(runde.aendereInhalt(w.daten, a.id, { bedingungen: 'Nur im Winter' }, w.a, JETZT))
  assert.deepEqual(anders(), [true, false, false])
})

// Zusammenführen

test('Kein bekannter Gegensatz kommt nach „Dasselbe“ in einen Baustein, frei ist nur andere Wortstellung', () => {
  const frei = []
  for (const [wert, eins, zwei, art = 'handgriff'] of FRAGT) for (const [x, y] of [[eins, zwei], [zwei, eins]]) {
    const w = welt()
    const a = schreibe(w, w.a, x, { wert, art, tag: 14 }, new Date(2026, 11, 18, 9))
    const b = schreibe(w, w.b, y, { wert, art })
    sagtGleich(w, a, b)
    try { runde.fuehreZusammen(jetzt(w, a), jetzt(w, b), w.daten, JETZT) } catch (e) { assert.match(e.message, /beide Sätze gleich lauten/); continue }
    frei.push([`${x} / ${y}`, streit(jetzt(w, b), jetzt(w, a)).map((s) => s.zeichen)])
  }
  for (const [paar, zeichen] of frei) for (const z of zeichen) assert.match(z, /^(?:Dieselben Wörter, anders verteilt|Andere Reihenfolge)$/, paar)
  assert.equal(frei.length, 20, `von ${FRAGT.length * 2} Richtungen`)
})

test('Ein offenes „Widerspricht sich“ verschwindet nicht, wenn zwei Bausteine nacheinander in denselben kommen', () => {
  // Mit neuem Text im ersten Schritt und ohne: Ohne ihn blieb das alte „Dasselbe“ gültig.
  for (const zweiter of ['Lager warm aufziehen. Den Sitz gereinigt.', 'Lager warm aufziehen']) {
    const w = welt()
    const a = schreibe(w, w.a, 'Lager warm aufziehen', { ...presse, tag: 14 }, new Date(2026, 11, 18, 9))
    const b = schreibe(w, w.b, zweiter)
    const c = schreibe(w, w.c, 'Mit dem Hammer aufschlagen')
    sagt(w, c, a, 'gleich', w.a)
    sagt(w, c, b, 'widerspricht', w.b)
    sagt(w, b, a, 'gleich', w.a)
    fuehre(w, a, b)
    assert.deepEqual(arten(w, a, c), ['widerspricht'], `${zweiter}: Der Widerspruch gilt, das alte „Dasselbe“ nicht mehr`)
    assert.equal(stand.bewerte(jetzt(w, a), w.daten).kriterien.widerspruchsfrei.offen.length, 1)
    // Daneben wird nicht noch einmal gefragt, ein zweites „Dasselbe“ stünde sonst neben dem Widerspruch.
    assert.deepEqual(runde.zuVergleichen(jetzt(w, a), w.daten, JETZT), [])
    for (const [x, y] of [[a, c], [c, a]]) assert.throws(() => fuehre(w, x, y), /Widerspruch offen/)
    // Umgeordnet geht es.
    const [v] = zwischen(w, a, c)
    w.aendere('verbindung', v.id, (x) => runde.ordneEin(x, 'gleich', w.b, w.daten, JETZT))
    fuehre(w, a, c)
  }
})

test('Zwei verschiedene Antworten zu einem Dritten: Nach dem Zusammenführen fragt die App noch einmal', () => {
  const nach = (eine, andere) => {
    const w = welt()
    const a = schreibe(w, w.a, 'Filter gereinigt', { ...presse, tag: 14 }, new Date(2026, 11, 18, 9))
    const c = schreibe(w, w.c, 'Haube geputzt')
    const b = schreibe(w, w.b, 'Filter gereinigt')
    sagt(w, c, a, eine, w.a)
    sagt(w, b, c, andere, w.b)
    sagt(w, b, a, 'gleich', w.b)
    fuehre(w, a, b)
    return arten(w, a, c)
  }
  assert.deepEqual(nach('gleich', 'verwandt'), [null])
  assert.deepEqual(nach('verwandt', 'verwandt'), ['verwandt'])
  assert.deepEqual(nach('widerspricht', 'widerspricht'), ['widerspricht'])
})

// Titel

test('Ein Titel, den niemand geschrieben hat, geht mit dem Satz mit', () => {
  const w = welt()
  const b = schreibe(w, w.a, 'Matrize mit 60 Nm anziehen')
  const g = b.gespraech.find((x) => x.feld === 'ausloeser')
  w.anwenden(runde.antworte(w.daten, w.a, b.id, g.id, 'Beim Werkzeugwechsel.', JETZT))
  const aendere = (werte) => { w.anwenden(runde.aendereInhalt(w.daten, b.id, werte, w.a, JETZT)); return jetzt(w, b).titel }
  const schritt = (text) => ({ schritte: jetzt(w, b).schritte.map((s, i) => (i ? s : { ...s, text })) })
  assert.equal(aendere(schritt('Matrize mit 80 Nm anziehen')), 'Presse 9: Matrize mit 80 Nm anziehen')
  assert.equal(aendere({ ...VOLL, ausloeser: 'Beim Rüsten' }), 'Presse 9: Matrize mit 80 Nm anziehen')
  assert.equal(aendere({ anker: [{ typ: 'anlage', wert: 'Presse 8' }] }), 'Presse 8: Matrize mit 80 Nm anziehen')
  // Im selben Schritt von Hand geändert oder schon früher selbst geschrieben: Er bleibt stehen.
  assert.equal(aendere({ ...schritt('Matrize mit 90 Nm anziehen'), titel: 'Matrize fest' }), 'Matrize fest')
  assert.equal(aendere(schritt('Matrize mit 70 Nm anziehen')), 'Matrize fest')
})

test('Der Titel nimmt auch nach dem Ändern keinen, den es am selben Anker schon gibt', () => {
  const w = welt()
  schreibe(w, w.a, 'Presse bleibt stehen. Den Endschalter gereinigt.', { wert: 'Presse 9' })
  const b = schreibe(w, w.b, 'Presse bleibt stehen. Die Sicherung getauscht.', { wert: 'Presse 9' })
  w.anwenden(runde.aendereInhalt(w.daten, b.id, VOLL, w.b, JETZT))
  assert.equal(jetzt(w, b).titel, 'Presse 9: Presse bleibt stehen. Die Sicherung getauscht')
})

test('Fällt eine Aufnahme heraus, geht ihr Satz auch aus dem Titel', () => {
  const w = welt()
  const b = schreibe(w, w.a, 'Lager vorne mit Abzieher gezogen', { wert: 'Welle 3', art: 'handgriff' })
  const text = 'Lager vorne mit Hammer ausgetrieben'
  const a = w.notiz(w.b, text, { wert: 'Welle 3', art: 'handgriff', baustein: b.id })
  const beide = (x) => ({ ...x, erfasser: [w.a.id, w.b.id], aufnahmen: [...x.aufnahmen, a.id], schritte: [...x.schritte, { ...x.schritte[0], id: 'd'.repeat(32), text }], herkunft: { ...x.herkunft, schritte: [...x.herkunft.schritte, { art: 'aufnahme', id: a.id, text }] } })
  w.aendere('baustein', b.id, beide)
  const danach = (titel) => runde.loese(w.daten, { ...jetzt(w, b), titel }, w.daten.aufnahme.get(b.aufnahmen[0]), JETZT)[0].wie().titel
  assert.equal(danach(b.titel), 'Welle 3: Lager vorne mit Hammer ausgetrieben')
  assert.equal(danach('Lager vorne'), 'Lager vorne')
})
