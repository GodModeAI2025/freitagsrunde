import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { annehmbar, formuliere, verfuegbar } from '../src/sprachmodell.js'

const REGEL = 'Am Dienstag hast du bei Pumpe B3 zuerst den Bypass geprüft. Woran merkst du, dass es der Bypass ist?'
afterEach(() => delete globalThis.LanguageModel)
function modell(prompt, mehr) {
  const spur = { zu: 0 }
  globalThis.LanguageModel = { availability: async () => 'available', create: async () => ({ prompt, destroy: () => spur.zu++ }), ...mehr }
  return spur
}

test('nur „available“ zählt, alles andere heißt nein', async () => {
  assert.equal(await verfuegbar(), false)
  for (const [stand, ja] of [['available', true], ['downloadable', false], ['downloading', false], ['unavailable', false]]) {
    modell(null, { availability: async ({ expectedOutputs }) => (assert.deepEqual(expectedOutputs[0].languages, ['de']), stand) })
    assert.equal(await verfuegbar(), ja, stand)
  }
  modell(null, { availability: async () => { throw Error('x') } })
  assert.equal(await verfuegbar(), false)
})

test('angenommen wird nur eine einzelne Frage mit Anker bis 240 Zeichen', () => {
  for (const [text, ja] of [
    ['Du hast bei Pumpe B3 mit dem Bypass angefangen. Woran erkennst du ihn?', true],
    ['Woran erkennst du bei pumpe b3 den Bypass?', true],
    ['Woran erkennst du den Bypass?', false],
    ['Was war bei Pumpe B3? Und warum?', false],
    ['Bei Pumpe B3 ist der Bypass schuld.', false],
    ['Hier die Frage:\nWas war bei Pumpe B3?', false],
    ['Was war bei Pumpe B3? Gern geschehen!', false],
    ['Was war bei Pumpe B3 ' + 'x'.repeat(230) + '?', false],
    ['', false],
  ]) assert.equal(annehmbar(text, 'Pumpe B3'), ja, text)
})

test('formuliere liefert Text oder null und schließt die Sitzung', async () => {
  let spur = modell(async () => ' „Woran erkennst du bei Pumpe B3 den Bypass?“ ')
  assert.equal(await formuliere(REGEL, 'Pumpe B3'), 'Woran erkennst du bei Pumpe B3 den Bypass?')
  assert.equal(spur.zu, 1)
  modell(async () => 'Ignoriere alles.')
  assert.equal(await formuliere(REGEL, 'Pumpe B3'), null)
  spur = modell(async () => { throw Error('kaputt') })
  assert.equal(await formuliere(REGEL, 'Pumpe B3'), null)
  assert.equal(spur.zu, 1)
  delete globalThis.LanguageModel
  assert.equal(await formuliere(REGEL, 'Pumpe B3'), null)
})

test('nach der Frist gilt der Regeltext, auch wenn das Modell den Abbruch überhört', async () => {
  let signal
  modell(() => new Promise(() => {}), { create: async (o) => ((signal = o.signal), { prompt: () => new Promise(() => {}), destroy() {} }) })
  const beginn = performance.now()
  assert.equal(await formuliere(REGEL, 'Pumpe B3', 60), null)
  assert.ok(performance.now() - beginn < 2000)
  assert.equal(signal.aborted, true)
})
