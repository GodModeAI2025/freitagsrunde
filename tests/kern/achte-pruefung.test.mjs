// Fälle aus der achten Prüfung. Zu jedem Fund scheiterte ein Test an der Fassung davor. Was nur die Ansicht betrifft, steht in ui.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as runde from '../../src/kern/runde.js'
import * as stand from '../../src/kern/stand.js'
import { JETZT, welt } from './hilfe.mjs'

const jetzt = (w, b) => w.daten.baustein.get(b.id)
const presse = { wert: 'Presse 9', art: 'handgriff' }
const schreibe = (w, person, text, tag) => { w.notiz(person, text, { ...presse, tag }); return w.runde(person, new Date(2026, 11, tag + 1, 9))[0] }
const zwischen = (w, x, y) => [...w.daten.verbindung.values()].filter((v) => [v.neu, v.alt].includes(x.id) && [v.neu, v.alt].includes(y.id))
const sagt = (w, x, y, art, person = w.fach) => w.anwenden(runde.entscheide(w.daten, person, jetzt(w, x), runde.zuVergleichen(jetzt(w, x), w.daten).filter((e) => e.id === y.id), { [y.id]: art }, JETZT))
const klaert = (w, x, y, text) => w.aendere('verbindung', zwischen(w, x, y)[0].id, (v) => stand.klaere(v, text, w.fach, w.daten, JETZT))
const fuehre = (w, alt, neu) => { sagt(w, neu, alt, 'gleich'); w.anwenden(runde.fuehreZusammen(jetzt(w, alt), jetzt(w, neu), w.daten, JETZT).aenderungen) }
const offen = (w, b) => stand.bewerte(jetzt(w, b), w.daten).kriterien.widerspruchsfrei
const gilt = (w, x, y) => zwischen(w, x, y).map((v) => stand.einordnung(v, w.daten))

// Der Dritte ist einmal der älteste und einmal der neueste. Davon hängt ab, auf welcher Seite der Verbindung er steht.
function drei(dritterTag) {
  const w = welt()
  const saetze = [[7, (t) => schreibe(w, w.a, 'Filter gereinigt', t)], [9, (t) => schreibe(w, w.b, 'Filter gereinigt und wieder eingesetzt', t)], [dritterTag, (t) => schreibe(w, w.c, 'Spannzange gewechselt', t)]]
  const da = new Map(saetze.map((s, i) => [i, s]).sort((x, y) => x[1][0] - y[1][0]).map(([i, [t, lege]]) => [i, lege(t)]))
  return { w, alt: da.get(0), neu: da.get(1), dritter: da.get(2) }
}
const beide = (pruefe) => { for (const tag of [2, 14]) pruefe(drei(tag), `Dritter vom ${tag + 1}.`) }

test('Nach dem Zusammenführen gibt es zu einem Dritten nur eine Einordnung, und Umordnen gilt dann ganz', () => {
  beide(({ w, alt, neu, dritter }, wann) => {
    sagt(w, alt, dritter, 'verwandt')
    sagt(w, neu, dritter, 'verwandt')
    fuehre(w, alt, neu)
    assert.deepEqual(gilt(w, alt, dritter), ['verwandt'], wann)
    assert.deepEqual([offen(w, alt).ok, offen(w, dritter).ok], [true, true], wann)
    w.aendere('verbindung', zwischen(w, alt, dritter)[0].id, (v) => runde.ordneEin(v, 'widerspricht', w.fach, w.daten, JETZT))
    assert.deepEqual([offen(w, alt), offen(w, dritter)].map((k) => k.verglichen.map((x) => x.art)), [['widerspricht'], ['widerspricht']], wann)
    // Was damals zu dem abgelegten Eintrag gesagt wurde, bleibt dort stehen.
    assert.deepEqual(gilt(w, neu, dritter), ['verwandt'], wann)
  })
})

test('Steht zum Dritten schon ein Widerspruch, wird nach dem Zusammenführen nicht daneben noch einmal gefragt', () => {
  for (const [vorher, satz] of [['verwandt', 'Die Zange nur bei kaltem Motor.'], ['verwandt', ''], [null, 'Die Zange nur bei kaltem Motor.'], ['keine', '']]) beide(({ w, alt, neu, dritter }, wann) => {
    if (vorher) sagt(w, alt, dritter, vorher)
    else w.lege('verbindung', { neu: alt.id, alt: dritter.id, vorschlag: { art: 'verwandt', belege: [] } })
    sagt(w, neu, dritter, 'widerspricht')
    if (satz) klaert(w, neu, dritter, satz)
    const vor = stand.stand(jetzt(w, dritter), w.daten)
    const damals = zwischen(w, neu, dritter)
    fuehre(w, alt, neu)
    assert.deepEqual(gilt(w, alt, dritter), ['widerspricht'], wann)
    assert.equal(zwischen(w, alt, dritter)[0].klaerung?.text ?? '', satz, wann)
    assert.deepEqual(runde.zuVergleichen(jetzt(w, alt), w.daten), [], wann)
    assert.deepEqual([offen(w, alt).ok, offen(w, dritter).ok], [false, false], wann)
    // Am Dritten hat sich nichts geändert, seine Karten und seine Freigabe zählen weiter.
    assert.equal(stand.stand(jetzt(w, dritter), w.daten), vor, wann)
    // Kommt der abgelegte zurück, steht sein eigener Widerspruch noch bei ihm.
    w.aendere('baustein', neu.id, (b) => stand.holeHervor(b, w.fach, w.daten))
    assert.deepEqual(gilt(w, neu, dritter), ['widerspricht'], wann)
    assert.deepEqual(zwischen(w, neu, dritter), damals, wann)
  })
})

test('Zwei Widersprüche zum selben Dritten: Es bleibt einer, und er trägt jeden Satz', () => {
  for (const [einer, anderer, soll] of [['', '', ['']], ['Nur kalt.', '', ['Nur kalt.']], ['', 'Nur bei Guss.', ['Nur bei Guss.']], ['Nur kalt.', 'Nur bei Guss.', ['Nur kalt.\nNur bei Guss.']]]) beide(({ w, alt, neu, dritter }, wann) => {
    sagt(w, alt, dritter, 'widerspricht')
    sagt(w, neu, dritter, 'widerspricht')
    if (einer) klaert(w, alt, dritter, einer)
    if (anderer) klaert(w, neu, dritter, anderer)
    fuehre(w, alt, neu)
    assert.deepEqual(zwischen(w, alt, dritter).map((v) => v.klaerung?.text ?? ''), soll, wann)
    // Geklärt ist es danach nur, wenn es beide waren.
    const ok = Boolean(einer && anderer)
    assert.deepEqual([offen(w, alt).ok, offen(w, dritter).ok], [ok, ok], wann)
  })
})

test('Kommt beim Zusammenführen kein Text dazu, verdeckt eine Klärung keinen offenen Widerspruch', () => {
  const { w, alt, neu, dritter } = drei(2)
  w.anwenden(runde.aendereInhalt(w.daten, alt.id, { schritte: jetzt(w, neu).schritte.map((s) => ({ ...s })) }, w.a, JETZT))
  sagt(w, alt, dritter, 'widerspricht')
  klaert(w, alt, dritter, 'Nur kalt.')
  sagt(w, neu, dritter, 'widerspricht')
  assert.equal(offen(w, alt).offen.filter((o) => !o.vergleich).length, 0)
  fuehre(w, alt, neu)
  assert.deepEqual([offen(w, alt).ok, offen(w, dritter).ok], [false, false])
})

test('Wohin ein Eintrag zusammengeführt wurde, bleibt auch nach weiteren Schritten eindeutig', () => {
  const { w, alt, neu, dritter } = drei(2)
  sagt(w, alt, dritter, 'gleich')
  sagt(w, neu, dritter, 'gleich')
  fuehre(w, alt, neu)
  // Auch mit dem Dritten war er „Dasselbe“, zusammengeführt wurde er aber mit dem anderen.
  assert.equal(stand.ziel(jetzt(w, neu), w.daten).id, alt.id)

  const kette = drei(14)
  const [m, n, a] = [kette.dritter, kette.neu, kette.alt]
  sagt(kette.w, n, a, 'verwandt')
  sagt(kette.w, m, a, 'verwandt')
  fuehre(kette.w, n, m)
  assert.equal(stand.ziel(jetzt(kette.w, m), kette.w.daten).id, n.id)
  kette.w.aendere('verbindung', zwischen(kette.w, n, a)[0].id, (v) => runde.ordneEin(v, 'gleich', kette.w.fach, kette.w.daten, JETZT))
  kette.w.anwenden(runde.fuehreZusammen(jetzt(kette.w, a), jetzt(kette.w, n), kette.w.daten, JETZT).aenderungen)
  assert.deepEqual([m, n].map((b) => stand.ziel(jetzt(kette.w, b), kette.w.daten).id), [a.id, a.id])
})

test('Ist der Dritte beim Zusammenführen abgelegt, kommt er mit einer Einordnung zurück und nicht mit zweien', () => {
  for (const [einer, anderer, soll] of [['verwandt', 'widerspricht', 'widerspricht'], ['widerspricht', 'verwandt', 'widerspricht'], ['verwandt', 'verwandt', 'verwandt'], ['gleich', 'verwandt', null]]) beide(({ w, alt, neu, dritter }, wann) => {
    sagt(w, alt, dritter, einer)
    sagt(w, neu, dritter, anderer)
    w.aendere('baustein', dritter.id, (b) => stand.legeAb(b, 'Umgebaut', w.fach, w.daten, JETZT))
    fuehre(w, alt, neu)
    w.aendere('baustein', dritter.id, (b) => stand.holeHervor(b, w.fach, w.daten))
    assert.deepEqual(gilt(w, alt, dritter), [soll], `${einer}, ${anderer}, ${wann}`)
    const ok = soll === 'verwandt'
    assert.deepEqual([offen(w, alt).ok, offen(w, dritter).ok], [ok, ok], wann)
  })
})

test('Kommt ein früher Zusammengeführter zurück, steht er zum gemeinsamen auch nur einmal', () => {
  for (const art of ['verwandt', 'widerspricht']) {
    const { w, alt: a, neu: n, dritter: m } = drei(14)
    sagt(w, n, a, 'verwandt')
    sagt(w, m, a, art)
    fuehre(w, n, m)
    for (const v of zwischen(w, n, a)) w.aendere('verbindung', v.id, (x) => runde.ordneEin(x, 'gleich', w.fach, w.daten, JETZT))
    w.anwenden(runde.fuehreZusammen(jetzt(w, a), jetzt(w, n), w.daten, JETZT).aenderungen)
    assert.equal(stand.ziel(jetzt(w, m), w.daten).id, a.id, art)
    w.aendere('baustein', m.id, (b) => stand.holeHervor(b, w.fach, w.daten))
    assert.equal(zwischen(w, a, m).length, 1, art)
    assert.deepEqual([offen(w, a).ok, offen(w, m).ok], [false, false], art)
  }
})
