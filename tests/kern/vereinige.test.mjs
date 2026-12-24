// Was das Gitter nicht erreicht: Verbindungen, die schon beide fragen, lange Klärungen, der Wortlaut im Dialog und das Einlesen
// alter Sicherungen.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as runde from '../../src/kern/runde.js'
import * as stand from '../../src/kern/stand.js'
import { heile, lies, packe } from '../../src/kern/sicherung.js'
import { pruefe } from '../../src/kern/typen.js'
import { JA, JETZT, VOLL, fertig, sagtGleich, welt } from './hilfe.mjs'
import { dialogZu } from './seite.mjs'

const TEXT = 'Hydraulikfilter gereinigt, Dichtung geprüft und Ventil eingesetzt.'
const jetzt = (w, b) => w.daten.baustein.get(b.id)
const zwischen = (w, x, y) => [...w.daten.verbindung.values()].filter((v) => [v.neu, v.alt].includes(x.id) && [v.neu, v.alt].includes(y.id))
const gefragt = (w, x, y) => stand.bewerte(jetzt(w, x), w.daten).kriterien.widerspruchsfrei.offen.some((o) => o.text.includes(`„${jetzt(w, y).titel}“ ist noch nicht eingeordnet`))

// Zwei an derselben Pumpe, ein Dritter an einer anderen. verbinde sagt, wer dem Dritten gegenüber gefragt ist oder was gilt.
function drei(neuerText) {
  const w = welt()
  const an = (wert, person, text) => { w.notiz(person, text, { wert }); const [b] = w.runde(person); return b }
  const dritter = an('Pumpe B4', w.c, 'Späne abgesaugt.')
  const alt = an('Pumpe B3', w.a, TEXT)
  const neu = an('Pumpe B3', w.b, neuerText ? TEXT + ' Manometer beobachtet.' : TEXT)
  w.daten = heile({ ...w.daten, verbindung: new Map() }).daten
  sagtGleich(w, alt, neu)
  const verbinde = (b, was) => {
    if (!was) return
    const [v, a] = was === 'Dritter' ? [dritter, b] : [b, dritter]
    const satz = w.lege('verbindung', { neu: v.id, alt: a.id, vorschlag: { art: 'verwandt', belege: [] }, ...(was === 'beide' && { beide: true }) })
    if (['verwandt', 'widerspricht'].includes(was)) w.aendere('verbindung', satz.id, (x) => stand.bestaetige(x, was, w.fach, JETZT, w.daten))
  }
  const fuehre = () => w.anwenden(runde.fuehreZusammen(jetzt(w, alt), jetzt(w, neu), w.daten, JETZT).aenderungen)
  return { w, alt, neu, dritter, verbinde, fuehre }
}

test('Sind schon beide gefragt, bleibt nach dem Zusammenführen gefragt, wen es angeht', () => {
  for (const [a, n, neuerText, soll] of [
    ['beide', null, false, [true, true]], ['beide', 'verwandt', true, [true, true]],
    [null, 'beide', false, [false, true]], [null, 'beide', true, [true, true]],
    ['Dritter', 'beide', false, [false, true]], ['Dritter', 'beide', true, [true, true]],
    ['selbst', 'beide', false, [true, true]],
    ['verwandt', 'beide', false, [false, false]], ['verwandt', 'beide', true, [true, true]],
  ]) {
    const { w, alt, dritter, neu, verbinde, fuehre } = drei(neuerText)
    verbinde(alt, a)
    verbinde(neu, n)
    fuehre()
    const wann = `${a} | ${n} | ${neuerText ? 'neuer' : 'kein neuer'} Text`
    assert.deepEqual([gefragt(w, alt, dritter), gefragt(w, dritter, alt)], soll, wann)
    // Wer gefragt ist, findet die Frage in seiner Liste, und sie gehört ihm.
    assert.deepEqual([[alt, dritter], [dritter, alt]].map(([b, x]) => runde.zuVergleichen(jetzt(w, b), w.daten).some((e) => e.id === x.id && e.dran)), soll, wann)
    assert.equal(zwischen(w, neu, dritter).length, n ? 1 : 0, wann)
  }
})

test('Eine Antwort gilt für beide, die gefragt sind', () => {
  const { w, alt, neu, dritter, verbinde, fuehre } = drei(true)
  verbinde(alt, 'Dritter')
  verbinde(neu, 'selbst')
  fuehre()
  assert.equal(zwischen(w, alt, dritter)[0].beide, true)
  w.anwenden(runde.entscheide(w.daten, w.fach, jetzt(w, dritter), runde.zuVergleichen(jetzt(w, dritter), w.daten), {}, JETZT))
  assert.deepEqual([gefragt(w, alt, dritter), gefragt(w, dritter, alt)], [false, false])
  assert.equal('beide' in zwischen(w, alt, dritter)[0], false)
})

test('Der Dialog kündigt eine neue Prüfung nur an, wenn die Freigabe wirklich fällt', () => {
  const text = 'Tor bleibt auf halber Höhe stehen. Die Lichtschranke gereinigt.'
  for (const [pruefer, danach, satz] of [
    [['b'], 'klaerung', 'ist freigegeben. Danach muss es noch einmal jemand ansehen.'],
    [['b', 'c'], 'kuratiert', 'zählen danach weniger Antworten als bisher.'],
  ]) {
    const w = welt()
    const alt = fertig(w, text, {}, w.a)
    for (const wer of pruefer) w.karte(alt, w[wer], JA)
    w.aendere('baustein', alt.id, (x) => stand.gibFrei(x, w.fach, w.daten))
    w.notiz(w.b, text)
    const [neu] = w.runde(w.b)
    w.anwenden(runde.aendereInhalt(w.daten, neu.id, VOLL, w.b))
    sagtGleich(w, alt, neu)
    const dialog = dialogZu(w, zwischen(w, alt, neu)[0], w.a)
    assert.deepEqual(['noch einmal jemand ansehen', 'weniger Antworten'].filter((s) => dialog.includes(s)).length, 1, dialog)
    assert.ok(dialog.includes(`„${alt.titel}“ ${satz}`), dialog)
    w.anwenden(runde.fuehreZusammen(jetzt(w, alt), jetzt(w, neu), w.daten, JETZT).aenderungen)
    assert.equal(stand.bewerte(jetzt(w, alt), w.daten).status, danach)
  }
})

test('Zurückgeholt, geändert und wieder zusammengeführt: Jeder Schritt hat seine eigene id', () => {
  const { w, alt, neu, dritter, fuehre } = drei(true)
  const text = (b, t) => w.aendere('baustein', b.id, (x) => ({ ...x, schritte: [{ ...x.schritte[0], text: t }] }))
  text(neu, 'Lager gefettet')
  sagtGleich(w, alt, neu)
  fuehre()
  w.aendere('baustein', neu.id, (x) => stand.holeHervor(x, w.fach, w.daten))
  text(neu, 'Spannzange gewechselt')
  sagtGleich(w, alt, neu)
  fuehre()
  const schritte = jetzt(w, alt).schritte
  assert.deepEqual(schritte.map((s) => s.text).slice(-2), ['Lager gefettet', 'Spannzange gewechselt'])
  assert.equal(new Set(schritte.map((s) => s.id)).size, schritte.length)
  // In älteren Beständen teilen sich zwei Schritte manchmal eine id. Beide kommen an, wenn der Baustein weiter aufgeht.
  w.aendere('baustein', alt.id, (x) => ({ ...x, schritte: x.schritte.map((s) => ({ ...s, id: x.schritte[0].id })) }))
  sagtGleich(w, dritter, alt)
  w.anwenden(runde.fuehreZusammen(jetzt(w, dritter), jetzt(w, alt), w.daten, JETZT).aenderungen)
  assert.deepEqual(jetzt(w, dritter).schritte.map((s) => s.text).slice(-2), ['Lager gefettet', 'Spannzange gewechselt'])
})

test('Mehrere volle Klärungen passen zusammen in eine', () => {
  const { w, alt, neu, dritter, verbinde, fuehre } = drei(true)
  const satz = (wort) => `${wort} `.repeat(400).trim().slice(0, 2000)
  for (const [b, wort] of [[alt, 'kalt'], [neu, 'warm']]) {
    verbinde(b, 'widerspricht')
    w.aendere('verbindung', zwischen(w, b, dritter)[0].id, (v) => stand.klaere(v, satz(wort), w.fach, w.daten, JETZT))
  }
  fuehre()
  const [v] = zwischen(w, alt, dritter)
  assert.equal(v.klaerung.text, `${satz('kalt')}\n${satz('warm')}`)
  assert.deepEqual(pruefe('verbindung', v), [])
})

test('Ein Weg im Kreis führt nicht ins Endlose', () => {
  const { w, alt, neu } = drei(false)
  for (const [b, x] of [[alt, neu], [neu, alt]]) w.aendere('baustein', b.id, (y) => ({ ...y, ruht: { grund: 'Kreis', zeit: JETZT.toISOString(), in: x.id } }))
  assert.ok([alt, neu].some((b) => b.id === stand.ziel(jetzt(w, alt), w.daten).id))
  const verwaist = { ...jetzt(w, alt), ruht: { grund: 'Weg', zeit: JETZT.toISOString(), in: 'fehlt' } }
  assert.equal(stand.ziel(verwaist, w.daten), verwaist)
})

// Alte Sicherungen

async function alsDatei(w, wie = () => {}) {
  const o = JSON.parse(await packe(w.daten, JETZT))
  wie(o.daten)
  return lies(JSON.stringify(o))
}

test('Aufgegangen ist einer nur in einem anderen, der da ist', async () => {
  const { w, alt, neu, fuehre } = drei(false)
  fuehre()
  const gut = await alsDatei(w)
  assert.deepEqual([gut.ok, stand.ziel(gut.daten.baustein.get(neu.id), gut.daten).id], [true, alt.id])
  const satz = (d, b) => d.baustein.find((x) => x.id === b.id)
  for (const [name, wie] of Object.entries({
    'in sich selbst': (d) => { satz(d, neu).ruht.in = neu.id },
    'im Kreis': (d) => { satz(d, alt).ruht = { ...satz(d, neu).ruht, in: neu.id } },
    'in etwas, das fehlt': (d) => { satz(d, neu).ruht.in = 'f'.repeat(32) },
  })) {
    const e = await alsDatei(w, wie)
    assert.deepEqual([e.ok, e.daten, e.fehler.length], [false, null, 1], name)
  }
})

test('Eine Sicherung von früher lässt sich einlesen: ohne „in“, mit zwei Verbindungen zu einem Paar', async () => {
  for (const [einer, anderer, soll] of [['verwandt', 'verwandt', 'verwandt'], ['verwandt', 'widerspricht', 'widerspricht'], ['selbst', 'widerspricht', 'widerspricht'], ['selbst', 'Dritter', null], ['verwandt', 'selbst', null]]) {
    const { w, alt, neu, dritter, verbinde, fuehre } = drei(false)
    fuehre()
    verbinde(alt, einer)
    verbinde(alt, anderer)
    // Im Gespräch zeigt eine Frage auf die zweite.
    w.aendere('baustein', alt.id, (b) => ({ ...b, gespraech: b.gespraech.map((g) => ({ ...g, bezug: { ...g.bezug, verbindung: zwischen(w, alt, dritter)[1].id } })) }))
    for (const dreh of [false, true]) {
      const e = await alsDatei(w, (d) => { delete d.baustein.find((b) => b.id === neu.id).ruht.in; if (dreh) d.verbindung.reverse() })
      const wann = `${einer}, ${anderer}, ${dreh}`
      assert.deepEqual([e.ok, e.fehler], [true, []], wann)
      const da = { daten: e.daten }
      assert.deepEqual(zwischen(da, alt, dritter).map((v) => stand.einordnung(v, e.daten)), [soll], wann)
      assert.deepEqual([alt, dritter].map((b) => stand.bewerte(e.daten.baustein.get(b.id), e.daten).kriterien.widerspruchsfrei.offen.length > 0), soll === 'verwandt' ? [false, false] : soll ? [true, true] : [true, anderer === 'Dritter'], wann)
      // Er gilt als von Hand abgelegt und lässt sich hervorholen.
      assert.equal(stand.ziel(e.daten.baustein.get(neu.id), e.daten).id, neu.id, wann)
      assert.equal(stand.holeHervor(e.daten.baustein.get(neu.id), w.fach, e.daten).ruht, null)
      assert.equal(lies(await packe(e.daten, JETZT)).ok, true, wann)
    }
  }
})
