// Das volle Gitter zum Zusammenführen: was zwischen dem älteren und einem Dritten steht, mal was zwischen dem neueren und dem
// Dritten steht, mal neuer Text, mal Anker, mal Zustand des Dritten. Aufgebaut wird jede Zelle mit den Handlungen, die es in der
// Oberfläche gibt. Gemessen wird mit den Eigenschaften aus dem Modell.
import test from 'node:test'
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import * as runde from '../../src/kern/runde.js'
import * as stand from '../../src/kern/stand.js'
import { DAZU, EIGENSCHAFTEN, klaerungenVon, sperren, spiel } from './modell.mjs'

const ANTWORTEN = ['gleich', 'verwandt', 'keine']
const [OFFEN, GEKLAERT, UEBERHOLT_GEKLAERT] = ['widerspricht, offen', 'widerspricht, geklärt', 'widerspricht, überholt geklärt']
// Aus der Sicht dessen, um dessen Verbindung zum Dritten es geht.
const ZUSTAENDE = ['fehlt', 'fragt ihn', 'fragt den Dritten', ...ANTWORTEN, ...ANTWORTEN.map((a) => a + ', überholt'), OFFEN, GEKLAERT, UEBERHOLT_GEKLAERT]
const TEXT = 'Hydraulikfilter gereinigt, Dichtung geprüft und Ventil eingesetzt'
const MEHR = `${TEXT}. Manometer beobachtet`

function zustand(s, x, y) {
  const { daten } = s.w
  const l = [...daten.verbindung.values()].filter((v) => [v.neu, v.alt].includes(x) && [v.neu, v.alt].includes(y))
  if (l.length !== 1) return l.length ? 'mehrere' : 'fehlt'
  const [v] = l
  if (!v.bestaetigt) return v.neu === x ? 'fragt ihn' : 'fragt den Dritten'
  if (v.bestaetigt.art === 'widerspricht') return stand.geklaert(v, daten) ? GEKLAERT : v.klaerung ? UEBERHOLT_GEKLAERT : OFFEN
  return v.bestaetigt.art + (stand.einordnung(v, daten) ? '' : ', überholt')
}

function zelle({ a, n, neuerText, ort, dritter, wie }) {
  const s = spiel(1, { prueft: false })
  const tue = (tat, op) => s.tue({ tat, ...op })
  const [ALT, NEU, E] = [0, 1, 2]
  const D = dritter === 'aufgegangen' ? 3 : 2
  const [gedrehtA, gedrehtN, vomDritten] = [wie & 1, wie & 2, wie & 4]
  const beide = [[ALT, a, gedrehtA], [NEU, n, gedrehtN]]
  // Erst Texte, die sich nicht ähneln, sonst stünden schon Vorschläge da.
  tue('neu', { text: 'Spannzange gewechselt', ort: 0, wer: 'a' })
  tue('neu', { text: 'Lager gefettet', ort: 0, wer: 'b' })
  if (D > E) tue('neu', { text: 'Späne abgesaugt', ort, wer: 'c' })
  tue('neu', { text: 'Vorschub gedrosselt', ort, wer: 'c' })
  tue('sagt', { x: NEU, y: ALT, art: 'gleich', einzeln: true })
  if (D > E) tue('sagt', { x: D, y: E, art: 'gleich', einzeln: true })
  // Gefragt ist, wer seinen Text zuletzt geändert hat. Eine Verbindung fehlt, wenn dabei der andere gerade abgelegt war.
  const ohne = (fort, tun) => { for (const x of fort) tue('legt', { x }); tun(); for (const x of fort) tue('holt', { x }) }
  const text = (x) => tue('aendert', { x, text: x === D || (x === NEU) !== neuerText ? TEXT : MEHR })
  const vorDemDritten = ([, z, gedreht]) => z === 'fragt den Dritten' || (gedreht && !['fehlt', 'fragt ihn'].includes(z))
  for (const b of beide) if (vorDemDritten(b)) text(b[0])
  text(D)
  for (const b of beide) if (!vorDemDritten(b)) ohne(b[1] === 'fehlt' ? [D] : [], () => text(b[0]))
  // Wer freigegeben werden kann, wird es, auch wenn danach ein Widerspruch dazukommt.
  const beantwortet = beide.filter(([, z]) => !z.startsWith('fragt') && z !== 'fehlt')
  for (const [x] of beantwortet) tue('ordnet', { x, y: D, art: 'verwandt' })
  tue('ordnet', { x: NEU, y: ALT, art: 'gleich' })
  if (D > E) { tue('ordnet', { x: D, y: E, art: 'gleich' }); tue('sagt', { x: E, y: ALT, art: 'verwandt' }) }
  const gibFrei = () => { for (const x of [ALT, NEU, D]) { tue('karte', { x, wer: 'buero' }); tue('gibtFrei', { x }) } }
  gibFrei()
  for (const [x, z] of beantwortet) {
    // Überholt ist eine Antwort, wenn sich danach einer der beiden Texte ändert.
    const aendere = (kritisch) => {
      if (!z.includes('überholt')) return
      if (vomDritten) ohne(beide.filter(([, y]) => y === 'fehlt').map(([y]) => y), () => tue('aendert', { x: D, kritisch }))
      else tue('aendert', { x, kritisch })
    }
    aendere(true)
    tue('ordnet', { x, y: D, art: z.split(',')[0] })
    if (z === GEKLAERT || z === UEBERHOLT_GEKLAERT) tue('klaert', { x, y: D, satz: x === ALT ? 'Nur kalt.' : 'Nur bei Guss.' })
    aendere(false)
  }
  tue('ordnet', { x: NEU, y: ALT, art: 'gleich' })
  gibFrei()
  if (dritter === 'abgelegt') tue('legt', { x: D })
  if (dritter === 'aufgegangen') tue('fuehrt', { x: D, y: E })

  const [alt, neu, d] = [ALT, NEU, D].map((i) => s.bausteine[i])
  const ist = [zustand(s, alt, d), zustand(s, neu, d), dritter === 'lebendig' ? s.g.lebt(d) : dritter === 'abgelegt' ? s.g.abgelegt.has(d) : s.g.worin.has(d)]
  if (ist.join() !== [a, n, true].join()) return { nicht: `steht dann auf „${ist[0]}“ und „${ist[1]}“${ist[2] ? '' : `, der Dritte ist nicht ${dritter}`}` }
  const kern = stand.kern(s.w.daten.baustein.get(alt))
  s.prueft = true
  if (!tue('fuehrt', { x: NEU, y: ALT })) return { nicht: `lässt sich nicht zusammenführen: ${s.abgelehnt}` }
  const { daten } = s.w
  if ((stand.kern(daten.baustein.get(alt)) !== kern) !== neuerText) return { nicht: 'der Text ist anders als gedacht' }
  if (dritter !== 'lebendig') tue('holt', { x: D })
  // Was zwischen dem gemeinsamen und dem Dritten gilt, sobald beide dastehen.
  const sperrt = (x, y) => sperren(s.w.daten, x, y).map((o) => (o.vergleich ? 'nicht verglichen' : o.wer === 'fach' ? 'Widerspruch' : 'nicht eingeordnet'))
  const b = s.w.daten.baustein.get(alt)
  const danach = { gemeinsamer: sperrt(alt, d), dritter: sperrt(d, alt), saetze: klaerungenVon(b, s.w.daten), gefragt: runde.zuVergleichen(b, s.w.daten).some((e) => e.id === d) }
  tue('holt', { x: NEU })
  return { verletzt: s.verletzt, danach, kern: stand.kern(b) }
}

// wie sagt, auf welcher Seite der Dritte in den beiden Verbindungen steht und wer sich geändert hat, wenn eine überholt ist. Reihum
// kommt alles dran, mit MODELL_GITTER=ganz jede Zelle auf alle acht Weisen.
const ALLE = process.env.MODELL_GITTER === 'ganz'
const JEDER = ['lebendig', 'abgelegt', 'aufgegangen']
const ZELLEN = ZUSTAENDE.flatMap((a, i) => ZUSTAENDE.flatMap((n, j) => [0, 1, 2, 3].flatMap((k) =>
  (ALLE ? [0, 1, 2, 3, 4, 5, 6, 7] : [(k * 5 + i + j) % 8]).flatMap((wie) => JEDER.map((dritter) => ({ a, n, neuerText: k > 1, ort: k % 2, dritter, wie }))))))
for (const z of ZELLEN) z.ergebnis = zelle(z)
const erreicht = ZELLEN.filter((z) => !z.ergebnis.nicht)
const heisst = ({ a, n, neuerText, ort, dritter, wie }) => `älterer „${a}“, neuerer „${n}“, ${neuerText ? 'neuer' : 'kein neuer'} Text, ${ort ? 'anderer' : 'gleicher'} Anker, der Dritte ist ${dritter}, Weise ${wie}`
const nenne = (zellen, was) => `${zellen.length} von ${erreicht.length} Zellen, zum Beispiel:\n${zellen.slice(0, 5).map((z) => `${heisst(z)}\n  => ${was(z)}`).join('\n')}`

test('Das Gitter lässt sich über die Oberfläche aufbauen, was nicht geht, steht hier', (t) => {
  assert.ok(erreicht.length > ZELLEN.length / 2)
  t.diagnostic(`${erreicht.length} von ${ZELLEN.length} Zellen aufgebaut`)
  const nicht = Object.groupBy(ZELLEN.filter((z) => z.ergebnis.nicht), (z) => `${z.dritter}: ${z.ergebnis.nicht}`)
  for (const [warum, l] of Object.entries(nicht)) t.diagnostic(`${l.length}-mal nicht erreichbar, der Dritte ist ${warum}. Zum Beispiel ${heisst(l[0])}`)
})
for (const [nr, satz] of Object.entries({ ...EIGENSCHAFTEN, Liste: DAZU.Liste, Panne: DAZU.Panne })) test(`Im ganzen Gitter gilt Eigenschaft ${nr}: ${satz}`, () => {
  const falsch = erreicht.filter((z) => z.ergebnis.verletzt.has(nr))
  assert.equal(falsch.length, 0, nenne(falsch, (z) => z.ergebnis.verletzt.get(nr).text))
})

// Der Zustand des Dritten darf keinen Unterschied machen, abgelegt oder aufgegangen kann er zurückkommen. Verglichen wird, wo der
// gemeinsame Text derselbe ist: Sein Titel weicht nur Titeln aus, die gerade zu sehen sind.
test('Ist der Dritte zurück, steht alles so da, als wäre er nie weg gewesen', () => {
  const ort = (z) => heisst({ ...z, dritter: '' })
  const lebendig = new Map(erreicht.filter((z) => z.dritter === 'lebendig').map((z) => [ort(z), z.ergebnis]))
  const gleicherText = erreicht.filter((z) => lebendig.get(ort(z))?.kern === z.ergebnis.kern)
  assert.ok(gleicherText.length > erreicht.length / 2)
  const falsch = gleicherText.filter((z) => !isDeepStrictEqual(z.ergebnis.danach, lebendig.get(ort(z)).danach))
  assert.equal(falsch.length, 0, nenne(falsch, (z) => `${JSON.stringify(z.ergebnis.danach)} statt ${JSON.stringify(lebendig.get(ort(z)).danach)}`))
})
// Die Eigenschaften sagen nur, dass kein Widerspruch verschwindet. Wann seine Klärung weiter gilt, steht im Entwurf.
test('Eine Klärung gilt nach dem Zusammenführen nur weiter, wenn sie den gemeinsamen Text deckt', () => {
  const falsch = erreicht.filter(({ a, n, neuerText, ergebnis: { danach } }) => {
    if (![a, n].some((z) => z.startsWith('widerspricht'))) return false
    const gilt = a === GEKLAERT && ![OFFEN, UEBERHOLT_GEKLAERT].includes(n) && (!neuerText || n === GEKLAERT)
    return [danach.gemeinsamer, danach.dritter].some((l) => l.includes('Widerspruch') === gilt)
  })
  assert.equal(falsch.length, 0, nenne(falsch, (z) => JSON.stringify(z.ergebnis.danach)))
})
