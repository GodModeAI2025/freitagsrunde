import test from 'node:test'
import assert from 'node:assert/strict'
import { abweichung } from '../../src/kern/aussage.js'
import { fuehreZusammen } from '../../src/kern/runde.js'
import { welt } from './hilfe.mjs'
import { FRAGT, GLEICH, NICHT } from './paare.mjs'

test('Die Tabelle ist groß genug', () => assert.ok(FRAGT.length + NICHT.length + GLEICH.length >= 80))

// Der eine steht schon im Bestand, der andere kommt neu dazu.
function vorschlag(wert, alt, neu, art, artAlt = art) {
  const w = welt()
  w.notiz(w.a, alt, { wert, art: artAlt, tag: 14 })
  const [a] = w.runde(w.a, new Date(2026, 11, 18, 9))
  w.notiz(w.b, neu, { wert, art })
  const [n] = w.runde(w.b)
  return { w, a, n, v: w.verbindungen(n)[0]?.vorschlag }
}
const beide = (eins, zwei) => [[eins, zwei], [zwei, eins]]

for (const [wert, eins, zwei, nurArt] of FRAGT) test(`Muss fragen: „${eins}“ und „${zwei}“`, () => {
  for (const art of nurArt ? [nurArt] : ['handgriff', 'stoerung']) for (const [alt, neu] of beide(eins, zwei)) {
    const { w, a, n, v } = vorschlag(wert, alt, neu, art)
    assert.equal(v?.art, 'widerspricht', `${art}: ${neu}`)
    assert.throws(() => fuehreZusammen(a, n, w.daten), (e) => e.eigen === true && /beide Sätze gleich lauten/.test(e.message))
    // In derselben Woche werden es zwei Bausteine, und die Verbindung steht schon.
    const s = welt()
    s.notiz(s.a, alt, { wert, art, tag: 21 })
    s.notiz(s.a, neu, { wert, art, tag: 22 })
    assert.equal(s.runde(s.a).length, 2, `${art}: gebündelt`)
    assert.deepEqual([...s.daten.verbindung.values()].map((x) => x.vorschlag.art), ['widerspricht'])
  }
})

for (const [wert, eins, zwei, nurArt = 'handgriff'] of NICHT) test(`Kein Widerspruch und nicht gleich: „${eins}“ und „${zwei}“`, () => {
  for (const [alt, neu] of beide(eins, zwei)) {
    const { v } = vorschlag(wert, alt, neu, nurArt)
    assert.ok(!['widerspricht', 'gleich'].includes(v?.art), `${v?.art}: ${neu} ${JSON.stringify(v?.belege[0])}`)
  }
})

// Dass beides dasselbe sagt, entscheidet ein Mensch. Die Regeln dürfen nur nicht stutzen.
for (const [wert, eins, zwei, nurArt = 'handgriff'] of GLEICH) test(`Dasselbe in anderen Worten, kein Verdacht: „${eins}“ und „${zwei}“`, () => {
  for (const [alt, neu] of beide(eins, zwei)) assert.ok(!['widerspricht', 'gleich'].includes(vorschlag(wert, alt, neu, nurArt).v?.art), neu)
  assert.equal(vorschlag(wert, eins, `${eins} . `, nurArt).v.art, 'gleich')
})

test('Sicher ist ein Widerspruch nur, wenn sonst alles übereinstimmt', () => {
  const unsicher = (wert, alt, neu) => vorschlag(wert, alt, neu, 'handgriff').v.unsicher
  assert.equal(unsicher('Ventil V4', 'deckelschrauben 80 Nm angezogen', 'deckelschrauben 60 Nm angezogen, mehr reisst das gewinde aus'), undefined)
  assert.equal(unsicher('Ventil V4', 'Nach dem Wechsel Deckelschrauben mit 80 Nm angezogen', 'Bei der Wartung Deckelschrauben mit 60 Nm angezogen'), true)
  assert.equal(unsicher('Presse 2', 'Filter links gereinigt', 'Filter rechts gereinigt'), true)
})

test('Gemeinsame Wörter stehen da, wie sie jemand geschrieben hat', () => {
  const { v } = vorschlag('Ventil V4', 'Nach dem Wechsel Deckelschrauben mit 80 Nm angezogen', 'Bei der Wartung Deckelschrauben mit 60 Nm angezogen', 'handgriff')
  assert.deepEqual(v.belege[0].woerter, ['Deckelschrauben'])
})

test('Die abweichenden Stellen stehen für die Anzeige bereit', () => {
  const [neu, alt] = ['Schieber vor dem Start öffnen', 'schieber vor dem start schließen']
  const nur = (text, stellen) => stellen.map(([von, bis]) => text.slice(von, bis))
  const e = abweichung(neu, alt)
  assert.deepEqual([nur(neu, e.neu), nur(alt, e.alt)], [['öffnen'], ['schließen']])
  assert.deepEqual(abweichung('Den Filter gereinigt', 'filter reinigen'), { neu: [], alt: [] })
})
