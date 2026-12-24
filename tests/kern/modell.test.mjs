// Zufällige Abläufe gegen das Modell. Der Startwert steht fest, jeder Lauf ist derselbe. Zum Suchen länger laufen lassen:
//   MODELL_ABLAEUFE=20000 MODELL_START=1 node --test tests/kern/modell.test.mjs
// Einen gemeldeten Ablauf allein: MODELL_ABLAEUFE=1 MODELL_START=<der genannte Startwert>
import test from 'node:test'
import assert from 'node:assert/strict'
import * as stand from '../../src/kern/stand.js'
import { DAZU, EIGENSCHAFTEN, laufe, spiel } from './modell.mjs'

const lauf = laufe({ start: Number(process.env.MODELL_START ?? 1), anzahl: Number(process.env.MODELL_ABLAEUFE ?? 400), laenge: 25 })
const { ablaeufe, versuche, gelungen, gemessen, freigegeben, funde } = lauf

test('Der Zufallslauf tut wirklich, was er prüfen soll', (t) => {
  const nenne = (zahlen) => Object.entries(zahlen).map(([was, n]) => `${was} ${n}`).join(', ')
  t.diagnostic(`${ablaeufe} Abläufe, ${versuche} Schritte. Gelungen: ${nenne(gelungen)}`)
  t.diagnostic(`Freigegebene Bausteine in den Startbeständen: ${freigegeben}. Gemessen je Eigenschaft: ${nenne(gemessen)}`)
  for (const [tat, n] of Object.entries(gelungen)) assert.ok(n >= Math.floor(versuche / 100), `${tat} gelang nur ${n}-mal in ${versuche} Schritten`)
  for (const nr of [...Object.keys(EIGENSCHAFTEN), 'Blatt', 'Liste', 'Datei']) assert.ok((gemessen[nr] ?? 0) >= Math.floor(ablaeufe / 4), `Eigenschaft ${nr} kam nur ${gemessen[nr] ?? 0}-mal vor`)
  assert.ok(freigegeben >= Math.floor(ablaeufe / 2), `nur ${freigegeben} freigegebene Bausteine zu Beginn`)
})

for (const [nr, satz] of Object.entries({ ...EIGENSCHAFTEN, ...DAZU })) test(`Eigenschaft ${nr}: ${satz}`, () => assert.ok(!funde.has(nr), funde.get(nr)?.text))

// Der Dialog soll seine Aufzählung aus dem Kern nehmen: stand.faellt(vorher, danach) nennt aus zwei Beständen jeden
// Baustein, der dazwischen seine Freigabe oder zählende Antworten verliert. Wer dazwischen aufgeht, wird mit dem gemeinsamen
// verglichen, von Hand Abgelegte zählen nicht.
// Dass der Dialog sie dann zeigt, misst Eigenschaft 8.
test('Eigenschaft 8 im Kern: faellt nennt genau die Bausteine, die Freigabe oder zählende Antworten verlieren', () => {
  const s = spiel(1)
  const [alt, neu, dritter] = [0, 1, 2]
  for (const op of [
    { tat: 'neu', text: 'Filter gereinigt. Dichtung geprüft', ort: 0, wer: 'a' }, { tat: 'neu', text: 'Filter gereinigt', ort: 0, wer: 'b' }, { tat: 'neu', text: 'Spannzange gewechselt', ort: 0, wer: 'c' },
    { tat: 'sagt', x: dritter, y: alt, art: 'verwandt', einzeln: true }, { tat: 'sagt', x: dritter, y: neu, art: 'widerspricht', einzeln: true }, { tat: 'klaert', x: dritter, y: neu, satz: 'Nur bei Guss.' },
    { tat: 'sagt', x: neu, y: alt, art: 'gleich', einzeln: true }, { tat: 'karte', x: dritter, wer: 'buero' }, { tat: 'gibtFrei', x: dritter }, { tat: 'fuehrt', x: neu, y: alt },
  ]) assert.ok(s.tue(op), `${op.tat}: ${s.abgelehnt}`)
  const { vor, nach } = s.gemerkt
  assert.equal(typeof stand.faellt, 'function', 'src/kern/stand.js hat noch kein faellt(vorher, danach)')
  assert.deepEqual(stand.faellt(vor, nach).map((b) => b.id), [s.bausteine[dritter]])
  assert.deepEqual(stand.faellt(vor, vor), [])
})
