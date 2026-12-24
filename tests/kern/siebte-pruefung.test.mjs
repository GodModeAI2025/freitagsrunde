// Fälle aus der siebten Prüfung. Zu jedem Fund scheiterte ein Test an der Fassung davor. Was nur die Ansicht betrifft, steht in ui.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as runde from '../../src/kern/runde.js'
import * as stand from '../../src/kern/stand.js'
import { JA, JETZT, VOLL, sagtGleich, welt } from './hilfe.mjs'

const jetzt = (w, b) => w.daten.baustein.get(b.id)
const presse = { wert: 'Presse 9', art: 'handgriff' }
const FRUEHER = new Date(2026, 11, 18, 9)
const schreibe = (w, person, text, mehr = presse, wann = JETZT) => { w.notiz(person, text, mehr); return w.runde(person, wann)[0] }
const zwischen = (w, x, y) => [...w.daten.verbindung.values()].filter((v) => [v.neu, v.alt].includes(x.id) && [v.neu, v.alt].includes(y.id))
const aendere = (w, b, werte, person = w.a) => w.anwenden(runde.aendereInhalt(w.daten, b.id, werte, person, JETZT))
const fuehre = (w, alt, neu) => w.anwenden(runde.fuehreZusammen(jetzt(w, alt), jetzt(w, neu), w.daten, JETZT).aenderungen)
const auf80 = (b) => ({ schritte: b.schritte.map((s) => ({ ...s, text: s.text.replace('60', '80') })) })
const schritt = (text) => ({ schritte: [{ id: 'a'.repeat(32), text, woran: '' }] })

// Eine Antwort ändern, während jemand anderes auch antwortet

test('Was zwischen zwei Bausteinen schon geantwortet ist, hat eine Fassung, ein bloßer Vorschlag nicht', () => {
  const w = welt()
  const a = schreibe(w, w.a, 'Deckel mit 60 Nm anziehen', { ...presse, tag: 14 }, FRUEHER)
  const b = schreibe(w, w.b, 'Deckel mit 80 Nm anziehen')
  const [v] = zwischen(w, a, b)
  const paar = () => stand.fassung(`${b.id} ${a.id}`, w.daten)
  assert.equal(paar(), '')
  let vorher = ''
  for (const wie of [
    (x) => runde.ordneEin(x, 'verwandt', w.b, w.daten, JETZT),
    (x) => runde.ordneEin(x, 'widerspricht', w.a, w.daten, new Date(JETZT.getTime() + 1000)),
    (x) => stand.klaere(x, '80 Nm nur mit der neuen Dichtung.', w.a, w.daten, new Date(JETZT.getTime() + 2000)),
  ]) {
    w.aendere('verbindung', v.id, wie)
    assert.notEqual(paar(), vorher)
    assert.equal(paar(), stand.fassung(`${a.id} ${b.id}`, w.daten))
    vorher = paar()
  }
  // Eine zweite Verbindung zwischen denselben beiden zählt erst, wenn dort eine Antwort steht.
  const zweite = w.lege('verbindung', { neu: a.id, alt: b.id, vorschlag: { art: 'verwandt', belege: [] } })
  assert.equal(paar(), vorher)
  w.aendere('verbindung', zweite.id, (x) => runde.ordneEin(x, 'verwandt', w.b, w.daten, JETZT))
  assert.notEqual(paar(), vorher)
})

test('Beim Ändern gilt ohne eigene Antwort die alte weiter, außer der Eintrag hat sich dahinter geändert', () => {
  const w = welt()
  const a = schreibe(w, w.a, 'Kühlschmierstoff voll aufdrehen', { ...presse, tag: 14 }, FRUEHER)
  const b = schreibe(w, w.b, 'Trocken fräsen')
  w.anwenden(runde.entscheide(w.daten, w.b, jetzt(w, b), runde.zuVergleichen(jetzt(w, b), w.daten), {}, JETZT))
  const [v] = zwischen(w, a, b)
  w.aendere('verbindung', v.id, (x) => stand.klaere(runde.ordneEin(x, 'widerspricht', w.a, w.daten, JETZT), 'Trocken nur bei Guss, sonst nie.', w.a, w.daten, JETZT))
  const liste = runde.zuVergleichen(jetzt(w, b), w.daten, JETZT, [a.id])
  // Wer die Antwort umstößt, soll den Satz dazu gelesen haben.
  assert.deepEqual(liste.map((e) => [e.bisher.art, e.klaerung]), [['widerspricht', 'Trocken nur bei Guss, sonst nie.']])
  const los = (geaendert, antworten = {}) => runde.entscheide(w.daten, w.b, jetzt(w, b), liste.map((e) => ({ ...e, geaendert })), antworten, JETZT)
  assert.deepEqual(los(false), [])
  assert.throws(() => los(true), /Dazu braucht es eine eigene Antwort/)
  assert.equal(los(true, { [a.id]: 'verwandt' }).length, 1)
})

// Titel

test('Nach dem Zusammenführen folgt der Titel den Sätzen weiter', () => {
  for (const [text, art, soll, danach] of [
    ['Matrize mit 60 Nm anziehen', 'handgriff', 'Presse 9: Matrize mit 60 Nm anziehen', 'Presse 9: Matrize mit 80 Nm anziehen'],
    ['Presse klemmt. Matrize mit 60 Nm anziehen', 'stoerung', 'Presse 9: Presse klemmt', 'Presse 9: Presse klemmt'],
    ['Presse meldet Überlast', 'stoerung', 'Presse 9: Presse meldet Überlast', 'Presse 9: Presse meldet Überlast'],
  ]) {
    const w = welt()
    const a = schreibe(w, w.a, 'Matrize mit 60 Nm anziehen', { ...presse, tag: 14 }, FRUEHER)
    const b = schreibe(w, w.b, text, { ...presse, art })
    sagtGleich(w, a, b)
    fuehre(w, a, b)
    assert.equal(jetzt(w, a).titel, soll)
    assert.equal(runde.vonHand(jetzt(w, a)), false, soll)
    aendere(w, a, auf80(jetzt(w, a)))
    assert.equal(jetzt(w, a).titel, danach)
  }
})

test('Der ältere ohne Ort bekommt ihn beim Zusammenführen auch im Titel, ein selbst geschriebener Titel bleibt', () => {
  for (const titel of [null, 'Mein Titel']) {
    const w = welt()
    const a = schreibe(w, w.a, 'Matrize mit 60 Nm anziehen', { wert: '', art: 'handgriff', tag: 14 }, FRUEHER)
    if (titel) aendere(w, a, { titel })
    const b = schreibe(w, w.b, 'Matrize mit 60 Nm anziehen')
    sagtGleich(w, a, b)
    fuehre(w, a, b)
    assert.equal(jetzt(w, a).titel, titel ?? 'Presse 9: Matrize mit 60 Nm anziehen')
    aendere(w, a, auf80(jetzt(w, a)))
    assert.equal(jetzt(w, a).titel, titel ?? 'Presse 9: Matrize mit 80 Nm anziehen')
  }
})

test('Ein Tipp ohne Notiz heißt nach seiner Art, bis der erste Satz dasteht', () => {
  const w = welt()
  const b = schreibe(w, w.a, '', { ...presse, art: 'stoerung' })
  assert.equal(jetzt(w, b).titel, 'Presse 9: Störung')
  // „Keine nötig“ ist noch kein Satz, aus dem ein Titel würde.
  aendere(w, b, { hilfsmittel: { keine: true, liste: [] } })
  assert.equal(jetzt(w, b).titel, 'Presse 9: Störung')
  aendere(w, b, schritt('Matrize mit 60 Nm anziehen'))
  assert.equal(jetzt(w, b).titel, 'Presse 9: Matrize mit 60 Nm anziehen')
  aendere(w, b, auf80(jetzt(w, b)))
  assert.equal(jetzt(w, b).titel, 'Presse 9: Matrize mit 80 Nm anziehen')
})

test('Auch die Antwort auf die erste Frage überschreibt keinen selbst geschriebenen Titel', () => {
  const w = welt()
  const b = schreibe(w, w.a, '', { ...presse, art: 'stoerung' })
  aendere(w, b, { titel: 'Mein Titel' })
  const frage = jetzt(w, b).gespraech.find((g) => g.feld === 'notiz')
  w.anwenden(runde.antworte(w.daten, w.a, b.id, frage.id, 'Matrize mit 60 Nm anziehen', JETZT))
  assert.equal(jetzt(w, b).titel, 'Mein Titel')
})

test('Kommt beim Zusammenführen kein Text dazu, bleiben Titel und Freigabe, und der Titel folgt trotzdem weiter', () => {
  const w = welt()
  // Den Schritt hat die Person notiert, das Merkmal erst auf Nachfrage genannt. Beim anderen steht beides in der Notiz.
  const a = schreibe(w, w.a, 'Matrize mit 60 Nm anziehen', { ...presse, tag: 14 }, FRUEHER)
  aendere(w, a, { ...VOLL, ausloeser: 'Presse klemmt' })
  w.karte(a, w.c, JA)
  w.aendere('baustein', a.id, (x) => stand.gibFrei(x, w.fach, w.daten, JETZT))
  const b = schreibe(w, w.b, 'Presse klemmt. Matrize mit 60 Nm anziehen', { ...presse, art: 'stoerung' })
  sagtGleich(w, a, b)
  fuehre(w, a, b)
  assert.equal(jetzt(w, a).titel, 'Presse 9: Matrize mit 60 Nm anziehen')
  assert.equal(stand.bewerte(jetzt(w, a), w.daten).status, 'kuratiert')
  aendere(w, a, auf80(jetzt(w, a)))
  assert.equal(jetzt(w, a).titel, 'Presse 9: Presse klemmt')
})

// Zusammenführen

test('Geht „Dasselbe“ nicht zusammen, steht der Weg dabei, und er führt ans Ziel', () => {
  const w = welt()
  const a = schreibe(w, w.a, 'Lager warm aufziehen', { ...presse, tag: 14 }, FRUEHER)
  const b = schreibe(w, w.b, 'Lager im Ofen anwärmen und aufziehen')
  sagtGleich(w, a, b)
  const los = () => runde.fuehreZusammen(jetzt(w, a), jetzt(w, b), w.daten, JETZT)
  assert.throws(los, (e) => {
    assert.match(e.message, /^Dafür müssten beide Sätze gleich lauten: „Lager im Ofen anwärmen und aufziehen“ und „Lager warm aufziehen“\. Gleiche einen an oder lass beide stehen\.$/)
    assert.doesNotMatch(e.message, /verschieden|nicht zusammenführen/)
    return e.eigen && e.angleichen
  })
  aendere(w, b, { schritte: jetzt(w, b).schritte.map((s) => ({ ...s, text: 'Lager warm aufziehen' })) }, w.b)
  const [e] = runde.zuVergleichen(jetzt(w, b), w.daten)
  assert.equal(e.vorschlag.art, 'gleich')
  w.anwenden(runde.entscheide(w.daten, w.b, jetzt(w, b), [e], { [a.id]: 'gleich' }, JETZT))
  assert.equal(los().zugaben.length, 0)
})

// Zeit

test('Die Runde rechnet auch beim zweiten Mal Zeit zum Lesen ein, denn der Eintrag steht wieder ganz da', () => {
  const dinge = ['Gehäuse', 'Kabel', 'Leiter', 'Spannfutter', 'Schmiernippel', 'Bremsbelag', 'Anzeige', 'Trittblech', 'Ölstand', 'Türschalter', 'Lüfter', 'Keilriemen', 'Druckschalter', 'Handrad', 'Sockel', 'Klemmkasten']
  const themen = (n) => {
    const w = welt()
    for (const [i, ding] of dinge.slice(0, n).entries()) {
      const b = schreibe(w, w.a, `${ding} gereinigt`, { ...presse, tag: 14 }, new Date(2026, 11, 18, 9, i))
      w.aendere('baustein', b.id, (x) => ({ ...runde.bearbeite(x, { ...VOLL, ausloeser: 'Beim Werkzeugwechsel' }, w.a, JETZT), gespraech: [] }))
    }
    for (const [i, text] of ['Trocken fräsen', 'Kegel abwischen', 'Zange nachziehen', 'Späne absaugen', 'Vorschub drosseln'].entries()) w.notiz(w.b, text, { ...presse, tag: 21 + (i % 4), stunde: 6 + i * 3 })
    const { themen, rest, minuten } = runde.briefing(w.b, w.daten, JETZT)
    assert.ok(minuten <= 10 && themen.length + rest.length === 5)
    return themen.length
  }
  assert.deepEqual([4, 8, 16].map(themen), [4, 3, 2])
})
