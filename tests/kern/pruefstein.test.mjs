// Der Prüfstein: Die Erkennung von Gegensätzen ist hier ganz abgeschaltet. Auch dann kommt nichts still zusammen, und
// nichts gilt als dasselbe oder als widerspruchsfrei, solange kein Mensch beide Texte vor sich hatte und geantwortet hat.
import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { FRAGT, GLEICH, NICHT, UEBERSEHEN } from './paare.mjs'

registerHooks({
  load(url, umfeld, weiter) {
    const datei = weiter(url, umfeld)
    if (!url.endsWith('/kern/vergleich.js')) return datei
    const stumm = String(datei.source).replace(/^export const streit = .*$/m, 'export const streit = () => []')
    assert.notEqual(stumm, String(datei.source), 'Die Erkennung ließ sich nicht abschalten')
    return { ...datei, source: stumm }
  },
})
const { JA, JETZT, VOLL, welt } = await import('./hilfe.mjs')
const { aendereInhalt, antworte, buendle, entscheide, fuehreZusammen, loese, ordneEin, zuVergleichen } = await import('../../src/kern/runde.js')
const { bewerte, darfFreigeben, gibFrei, holeHervor, kern, klaere, legeAb, ziel } = await import('../../src/kern/stand.js')
const { inhalt } = await import('../../src/kern/entwurf.js')
const { vergleiche } = await import('../../src/kern/vergleich.js')
const { lies, packe } = await import('../../src/kern/sicherung.js')

const PAARE = [...FRAGT, ...UEBERSEHEN, ...NICHT, ...GLEICH]
const beide = (eins, zwei) => [[eins, zwei], [zwei, eins]]
const satz = (w, b) => w.daten.baustein.get(b.id)
const frei = (w, b) => bewerte(satz(w, b), w.daten).kriterien.widerspruchsfrei
const NICHT_VERGLICHEN = /noch nicht verglichen/
// Kein Text einer Person steht in einem Baustein der anderen, und beide warten auf einen Vergleich.
function getrennt(w, a, b) {
  assert.notEqual(a.id, b.id)
  for (const x of [a, b]) {
    assert.equal(new Set(satz(w, x).aufnahmen.map((id) => w.daten.aufnahme.get(id).person)).size, 1, 'Zwei Personen in einem Baustein')
    assert.equal(frei(w, x).ok, false, `Ungefragt widerspruchsfrei: ${x.titel}`)
    assert.ok(darfFreigeben(w.fach, satz(w, x), w.daten).gruende.some((g) => NICHT_VERGLICHEN.test(g)))
  }
  for (const v of w.daten.verbindung.values()) assert.notEqual(v.vorschlag.art, 'gleich', 'Die App behauptet, es sei dasselbe')
  for (const [x, y] of beide(a, b)) assert.throws(() => fuehreZusammen(satz(w, x), satz(w, y), w.daten, JETZT), /noch niemand bestätigt/)
}
const vergleiche1 = (w, b, art, person = w.b) => w.anwenden(entscheide(w.daten, person, satz(w, b), zuVergleichen(satz(w, b), w.daten), art ? Object.fromEntries(zuVergleichen(satz(w, b), w.daten).map((e) => [e.id, art])) : {}, JETZT))

for (const [wert, eins, zwei, nurArt] of PAARE) test(`Nur ein Mensch vergleicht: „${eins}“ und „${zwei}“`, () => {
  for (const art of nurArt ? [nurArt] : ['handgriff', 'stoerung']) for (const [alt, neu] of beide(eins, zwei)) {
    const w = welt()
    w.notiz(w.a, alt, { wert, art, tag: 14 })
    const [a] = w.runde(w.a, new Date(2026, 11, 18, 9))
    w.notiz(w.b, neu, { wert, art })
    const [b] = w.runde(w.b)
    getrennt(w, a, b)

    // In derselben Woche, und jede der beiden Personen fängt einmal an.
    for (const reihe of [['a', 'b'], ['b', 'a']]) {
      const s = welt()
      s.notiz(s.a, alt, { wert, art, tag: 21 })
      s.notiz(s.b, neu, { wert, art, tag: 22 })
      const [x, ...mehrX] = s.runde(s[reihe[0]])
      const [y, ...mehrY] = s.runde(s[reihe[1]])
      assert.deepEqual([mehrX.length, mehrY.length], [0, 0])
      assert.ok(y, 'Die Notiz der anderen Person ist verbraucht')
      getrennt(s, x, y)
    }
  }
})

test('Gegenprobe: Die Erkennung schweigt hier wirklich, und Wort für Wort Gleiches kommt zusammen', () => {
  const paar = (eins, zwei, mehr = {}) => {
    const w = welt()
    w.notiz(w.a, eins, { wert: 'Ventil V4', tag: 21 })
    w.notiz(w.b, zwei, { wert: 'Ventil V4', tag: 22, ...mehr })
    return { w, zahl: buendle([...w.daten.aufnahme.values()]).length }
  }
  const { w } = paar('Deckel mit 80 Nm angezogen', 'Deckel mit 60 Nm angezogen')
  const [x] = w.runde(w.a)
  const [y] = w.runde(w.b)
  assert.notEqual(vergleiche(x, [y])[0]?.vorschlag.art, 'widerspricht')
  assert.equal(paar('Deckel mit 80 Nm angezogen.', ' deckel  mit 80 Nm angezogen').zahl, 1)
  // Ein Komma, ein anderes Wort oder eine andere Stelle, und es sind zwei.
  for (const [eins, zwei, mehr] of [['Hahn nicht, abschalten', 'Hahn nicht abschalten'], ['Hahn nicht\nabschalten', 'Hahn nicht abschalten'], ['Auf -5 Grad stellen', 'Auf 5 Grad stellen'], ['vorne 60 hinten 80', 'vorne 80 hinten 60'], ['Hahn zu', 'Hahn zu', { wert: 'Ventil V5' }], ['', '']]) assert.equal(paar(eins, zwei, mehr).zahl, 2, eins)
})

test('Wort für Wort Gleiches zerreißt keine Geschichte derselben Person und zieht nichts Drittes mit', () => {
  for (const [eins, zwei, drei] of [['a1', 'b1', 'a2'], ['a1', 'a2', 'b1'], ['b1', 'a1', 'a2']]) {
    const w = welt()
    const wer = { a1: [w.a, 'Druck schwankt am Manometer'], b1: [w.b, 'Druck schwankt am Manometer'], a2: [w.a, 'Hahn zugedreht', 'loesung'] }
    for (const [i, k] of [eins, zwei, drei].entries()) w.notiz(wer[k][0], wer[k][1], { art: wer[k][2] ?? 'stoerung', stunde: 8 + i })
    assert.deepEqual(buendle([...w.daten.aufnahme.values()]).map((e) => [...new Set(e.aufnahmen.map((a) => a.person))].length).sort(), [1, 1])
  }
})

// Zwei Bausteine am selben Anker, der zweite ist verglichen und vollständig.
function verglichen(alt = 'Hahn vor dem Start öffnen', neu = 'Filter gereinigt') {
  const w = welt()
  w.notiz(w.a, alt, { art: 'handgriff', tag: 14 })
  const [a] = w.runde(w.a, new Date(2026, 11, 18, 9))
  w.notiz(w.b, neu, { art: 'handgriff' })
  const [b] = w.runde(w.b)
  for (const [x, p] of [[a, w.a], [b, w.b]]) w.anwenden(aendereInhalt(w.daten, x.id, { ...VOLL, ausloeser: 'Bei jedem Anfahren', schritte: satz(w, x).schritte }, p, JETZT))
  vergleiche1(w, b)
  return { w, a, b }
}

test('Nach der Antwort eines Menschen ist es erfüllt, und es steht da, wer womit verglichen hat', () => {
  const { w, a, b } = verglichen()
  for (const [x, y] of [[a, b], [b, a]]) {
    const { ok, verglichen: mit } = frei(w, x)
    assert.equal(ok, true)
    assert.deepEqual(mit.map((m) => [m.mit, m.person, m.art]), [[y.id, w.b.id, 'verwandt']])
  }
  w.karte(b, w.c, JA)
  w.aendere('baustein', b.id, (x) => gibFrei(x, w.fach, w.daten, JETZT))
  assert.equal(bewerte(satz(w, b), w.daten).status, 'kuratiert')
  vergleiche1(w, b)
  // Ein bestätigter Widerspruch nimmt die Freigabe, bis er geklärt ist.
  const [v] = w.daten.verbindung.values()
  w.aendere('verbindung', v.id, (x) => ({ ...x, bestaetigt: { ...x.bestaetigt, art: 'widerspricht' } }))
  assert.equal(bewerte(satz(w, b), w.daten).status, 'klaerung')
  w.aendere('verbindung', v.id, (x) => klaere(x, 'Im Winter den einen, im Sommer den anderen', w.b, w.daten, JETZT))
  assert.equal(frei(w, b).ok, true)
})

test('Ändert sich danach ein Text, ist der Vergleich wieder offen, egal auf welchem Weg', () => {
  const wege = {
    Bearbeiten: (w, b) => aendereInhalt(w.daten, b.id, { schritte: [{ ...satz(w, b).schritte[0], text: 'Hahn vor dem Start schließen' }] }, w.b, JETZT),
    Antwort: (w, b) => antworte(w.daten, w.b, b.id, satz(w, b).gespraech[0].id, 'Hahn vor dem Start schließen', JETZT),
  }
  for (const [name, weg] of Object.entries(wege)) {
    const { w, a, b } = verglichen()
    w.anwenden(weg(w, b))
    for (const x of [a, b]) assert.equal(frei(w, x).ok, false, name)
    // Gefragt wird, wer geändert hat.
    assert.deepEqual([a, b].map((x) => zuVergleichen(satz(w, x), w.daten).map((e) => e.dran)), [[false], [true]], name)
  }
  // Ändert sich der ältere, fragt der ältere.
  const { w, a, b } = verglichen()
  w.anwenden(aendereInhalt(w.daten, a.id, { sicherheit: { keine: false, liste: ['Filter nie öffnen'] } }, w.a, JETZT))
  assert.deepEqual([a, b].map((x) => [frei(w, x).ok, zuVergleichen(satz(w, x), w.daten)[0].dran]), [[false, true], [false, false]])
  // Auch Titel, Einstufung, „Keine nötig“ und die Stelle eines Satzes stehen beim Vergleichen da.
  const [s] = satz(w, b).schritte
  for (const werte of [{ titel: 'Hahn nie öffnen' }, { kritisch: true }, { hilfsmittel: { keine: false, liste: ['Lampe'] } }, { schritte: [], stolperstellen: s.text }, { schritte: [{ ...s, woran: 'Es zischt' }] }]) {
    const x = verglichen()
    x.w.anwenden(aendereInhalt(x.w.daten, x.b.id, werte, x.w.b, JETZT))
    assert.equal(frei(x.w, x.b).ok, false, Object.keys(werte).join())
  }
})

// Die Antwort gilt den beiden Texten, die dabei zu sehen waren. Jeder Weg hier führte früher an einer neuen Frage vorbei.
const ruhe = (w, x, p) => w.aendere('baustein', x.id, (s) => legeAb(s, 'Umgebaut', p, w.daten, JETZT))
const hervor = (w, x, p) => w.aendere('baustein', x.id, (s) => holeHervor(s, p, w.daten))
const dazu = (w, x, p, text) => w.anwenden(aendereInhalt(w.daten, x.id, (s) => ({ schritte: [...s.schritte, { id: 'c'.repeat(32), text, woran: '' }] }), p, JETZT))
const haenge = (w, x, p, wert) => w.anwenden(aendereInhalt(w.daten, x.id, { anker: [{ typ: 'anlage', wert }] }, p, JETZT))
const UMWEGE = {
  'der andere ändert sich, solange dieser abgelegt ist': ({ w, a, b }) => { ruhe(w, b, w.b); dazu(w, a, w.a, 'Gegenlauf fahren'); hervor(w, b, w.b) },
  'er ändert sich, solange er selbst abgelegt ist': ({ w, a }) => { ruhe(w, a, w.a); dazu(w, a, w.a, 'Gegenlauf fahren'); hervor(w, a, w.a) },
  'er ändert sich an einem anderen Anker und kommt zurück': ({ w, a }) => { haenge(w, a, w.a, 'Fräskopf 13'); dazu(w, a, w.a, 'Gegenlauf fahren'); haenge(w, a, w.a, 'Pumpe B3') },
  'die Einordnung wird zurückgeholt, nachdem er sich geändert hat': ({ w, a }) => {
    const [v] = w.daten.verbindung.values()
    w.aendere('verbindung', v.id, (x) => ordneEin(x, 'widerspricht', w.b, w.daten, JETZT))
    dazu(w, a, w.a, 'Gegenlauf fahren')
    w.aendere('verbindung', v.id, (x) => ({ ...x, bestaetigt: v.bestaetigt }))
  },
  'beide ändern sich nach „Dasselbe“, einer davon abgelegt': ({ w, a, b }) => { ruhe(w, a, w.a); dazu(w, b, w.b, 'Kühlschmierstoff voll aufdrehen'); dazu(w, a, w.a, 'Trocken fräsen'); hervor(w, a, w.a) },
}
for (const [name, weg] of Object.entries(UMWEGE)) test(`Eine Antwort gilt nur den gelesenen Texten: ${name}`, async () => {
  // Bis auf das Zurückholen auch bei Antworten aus älteren Beständen, die sich noch keinen Text gemerkt haben.
  for (const frueher of name.includes('zurückgeholt') ? [false] : [false, true]) {
    const x = verglichen('Kegel abwischen', 'Gleichlauf fahren')
    const { w, a, b } = x
    const [v] = w.daten.verbindung.values()
    if (name.includes('Dasselbe')) w.aendere('verbindung', v.id, (y) => ordneEin(y, 'gleich', w.b, w.daten, JETZT))
    if (frueher) w.aendere('verbindung', v.id, ({ bestaetigt: { art, person, zeit }, ...y }) => ({ ...y, bestaetigt: { art, person, zeit } }))
    assert.deepEqual([frei(w, a).ok, frei(w, b).ok], [true, true])
    weg(x)
    for (const y of [a, b]) {
      assert.equal(frei(w, y).ok, false)
      assert.ok(darfFreigeben(w.fach, satz(w, y), w.daten).gruende.some((g) => NICHT_VERGLICHEN.test(g)))
    }
    assert.throws(() => fuehreZusammen(satz(w, a), satz(w, b), w.daten, JETZT), /noch niemand bestätigt/)
    // Auch eine Sicherung bringt die alte Antwort nicht zurück.
    const { daten } = lies(await packe(w.daten, JETZT))
    assert.equal(bewerte(daten.baustein.get(a.id), daten).kriterien.widerspruchsfrei.ok, false)
  }
})

test('Ablegen, umhängen und zurück ohne neuen Text öffnet nichts, und alte Antworten ohne Abdruck zählen weiter', () => {
  const { w, a, b } = verglichen()
  const [v] = w.daten.verbindung.values()
  ruhe(w, a, w.a)
  hervor(w, a, w.a)
  haenge(w, b, w.b, 'Fräskopf 13')
  haenge(w, b, w.b, 'Pumpe B3')
  assert.deepEqual([frei(w, a).ok, frei(w, b).ok], [true, true])
  w.aendere('verbindung', v.id, ({ bestaetigt: { art, person, zeit }, ...y }) => ({ ...y, bestaetigt: { art, person, zeit } }))
  assert.deepEqual([frei(w, a).ok, frei(w, b).ok], [true, true])
})

test('Hervorgeholt nach dem Zusammenführen: Hat sich der Nachfolger geändert, ist „Dasselbe“ wieder offen', () => {
  const { w, a, b } = verglichen()
  const [v] = w.daten.verbindung.values()
  w.aendere('verbindung', v.id, (x) => ordneEin(x, 'gleich', w.b, w.daten, JETZT))
  w.anwenden(fuehreZusammen(satz(w, a), satz(w, b), w.daten, JETZT).aenderungen)
  dazu(w, a, w.a, 'Hahn vor dem Start schließen')
  assert.equal(ziel(satz(w, b), w.daten).id, a.id, 'der Weg zum Nachfolger bleibt')
  hervor(w, b, w.b)
  assert.equal(frei(w, b).ok, false)
  assert.throws(() => fuehreZusammen(satz(w, a), satz(w, b), w.daten, JETZT), /noch niemand bestätigt/)
})

test('„Passt zusammen“ für zwei verschiedene Anker zählt nicht, wenn beide später denselben tragen', () => {
  const w = welt()
  w.notiz(w.a, 'Deckel mit 80 Nm über Kreuz anziehen', { wert: 'Ventil V4', art: 'handgriff', tag: 14 })
  const [a] = w.runde(w.a, new Date(2026, 11, 18, 9))
  w.notiz(w.b, 'Deckel mit 60 Nm über Kreuz anziehen', { wert: 'Ventil V5', art: 'handgriff' })
  const [b] = w.runde(w.b)
  const [v] = w.verbindungen(b)
  w.aendere('verbindung', v.id, (x) => ordneEin(x, 'verwandt', w.b, w.daten, JETZT))
  assert.equal(frei(w, b).ok, true)
  haenge(w, b, w.b, 'Ventil V4')
  for (const x of [a, b]) assert.equal(frei(w, x).ok, false)
})

test('Nur wer sich ändert, muss neu geprüft werden. Die Freigabe des anderen bleibt', () => {
  const { w, a, b } = verglichen()
  for (const x of [a, b]) { w.karte(x, w.c, JA); w.aendere('baustein', x.id, (s) => gibFrei(s, w.fach, w.daten, JETZT)) }
  dazu(w, a, w.a, 'Hahn vor dem Start schließen')
  assert.deepEqual([a, b].map((x) => bewerte(satz(w, x), w.daten).status), ['klaerung', 'kuratiert'])
  assert.deepEqual([a, b].map((x) => zuVergleichen(satz(w, x), w.daten)[0].dran), [true, false])
})

test('Jeder Weg, auf dem ein Mensch antwortet, merkt sich beide Texte', () => {
  const { w, a, b } = verglichen()
  const [v] = w.daten.verbindung.values()
  const merkt = () => { const x = w.daten.verbindung.get(v.id); return [x.bestaetigt.kernNeu === kern(satz(w, { id: x.neu })), x.bestaetigt.kernAlt === kern(satz(w, { id: x.alt }))] }
  assert.deepEqual(merkt(), [true, true], 'entscheide')
  w.aendere('verbindung', v.id, (x) => ordneEin(x, 'verwandt', w.b, w.daten, JETZT))
  assert.deepEqual(merkt(), [true, true], 'ordneEin')
  // Beim Zusammenführen zieht die Antwort zu einem Dritten mit um.
  w.notiz(w.c, 'Lager gefettet', { art: 'handgriff' })
  const [c] = w.runde(w.c)
  vergleiche1(w, c, 'verwandt', w.c)
  w.aendere('verbindung', v.id, (x) => ordneEin(x, 'gleich', w.b, w.daten, JETZT))
  w.anwenden(fuehreZusammen(satz(w, a), satz(w, b), w.daten, JETZT).aenderungen)
  assert.deepEqual([frei(w, a).ok, frei(w, c).ok], [true, true])
})

test('Fällt eine Aufnahme heraus oder kommt ein Baustein zurück, wird neu gefragt', () => {
  const { w, a, b } = verglichen()
  const bei = w.notiz(w.b, 'Nur bei Frost', { art: 'besonderheit' })
  w.aendere('aufnahme', bei.id, (x) => ({ ...x, baustein: b.id }))
  w.aendere('baustein', b.id, (x) => ({ ...x, aufnahmen: [...x.aufnahmen, bei.id], bedingungen: 'Nur bei Frost', herkunft: { ...x.herkunft, bedingungen: [{ art: 'aufnahme', id: bei.id, text: 'Nur bei Frost' }] } }))
  vergleiche1(w, b)
  assert.equal(frei(w, b).ok, true)
  w.anwenden(loese(w.daten, satz(w, b), bei, JETZT))
  assert.equal(frei(w, b).ok, false)
  vergleiche1(w, b)
  assert.equal(frei(w, b).ok, true)

  w.aendere('baustein', a.id, (x) => legeAb(x, 'Umgebaut', w.a, w.daten, JETZT))
  assert.deepEqual([frei(w, b).ok, frei(w, b).andere.length], [true, 0])
  w.notiz(w.c, 'Hahn vor dem Start schließen', { art: 'handgriff' })
  const [c] = w.runde(w.c)
  vergleiche1(w, c, 'verwandt', w.c)
  assert.equal(frei(w, c).ok, true)
  w.aendere('baustein', a.id, (x) => holeHervor(x, w.a, w.daten))
  // Mit b ist a schon verglichen, und beide Texte sind noch dieselben. Mit c nicht.
  assert.deepEqual([frei(w, a).ok, frei(w, c).ok, frei(w, b).ok], [false, false, true])
})

test('Zusammengeführt gilt ein Dritter nur als verglichen, wenn beide Seiten mit ihm verglichen sind', () => {
  for (const [wer, ok] of [[['a', 'b'], true], [['a'], false], [['b'], false]]) {
    const w = welt()
    const lege = (person, text, tag) => { w.notiz(person, text, { art: 'handgriff', tag }); return w.runde(person, new Date(2026, 11, tag + 1, 9))[0] }
    const c = lege(w.c, 'Hahn vor dem Start schließen', 7)
    const a = lege(w.a, 'Filter gereinigt', 14)
    const b = lege(w.b, 'Hahn vor dem Start öffnen', 21)
    const mit = (x, y, p, art) => w.anwenden(entscheide(w.daten, p, satz(w, x), zuVergleichen(satz(w, x), w.daten).filter((e) => e.id === y.id), { [y.id]: art }, JETZT))
    if (wer.includes('a')) mit(a, c, w.a, 'verwandt')
    if (wer.includes('b')) mit(b, c, w.b, 'verwandt')
    mit(b, a, w.b, 'gleich')
    w.anwenden(fuehreZusammen(satz(w, a), satz(w, b), w.daten, JETZT).aenderungen)
    assert.deepEqual([frei(w, a).ok, frei(w, c).ok], [ok, ok], wer.join())
  }
})

test('Der Sammeltipp gilt nur dem, was zu sehen war', () => {
  const w = welt()
  for (const [i, text] of ['Filter gereinigt', 'Hahn geschlossen', 'Riemen gespannt'].entries()) { w.notiz(w.a, text, { art: 'handgriff', tag: 7 + i }); w.runde(w.a, new Date(2026, 11, 8 + i, 12)) }
  w.notiz(w.b, 'Hahn geöffnet', { art: 'handgriff' })
  const [b] = w.runde(w.b)
  const liste = zuVergleichen(b, w.daten)
  assert.equal(liste.length, 3)
  assert.match(frei(w, b).offen[0].text, /^Mit 3 Einträgen an Pumpe B3 noch nicht verglichen/)

  // Während die Liste offen ist, kommt ein Eintrag dazu. Er bleibt offen.
  w.notiz(w.c, 'Lager gefettet', { art: 'handgriff' })
  const [c] = w.runde(w.c)
  w.anwenden(entscheide(w.daten, w.b, b, liste, { [liste[0].id]: 'widerspricht' }, JETZT))
  assert.deepEqual(zuVergleichen(satz(w, b), w.daten).map((e) => e.id), [c.id])
  assert.equal(w.verbindungen(b).filter((v) => v.bestaetigt).length, 3)

  // Hat sich ein gezeigter Text geändert, zählt der Tipp nicht.
  const offen = zuVergleichen(satz(w, c), w.daten)
  const nimm = () => entscheide(w.daten, w.c, c, offen, {}, JETZT)
  assert.ok(nimm().length)
  const anders = [...w.daten.baustein.values()].find((x) => x.id === offen[0].id)
  w.anwenden(aendereInhalt(w.daten, anders.id, { ausloeser: 'Bei Frost' }, w.fach, JETZT))
  assert.throws(nimm, /gerade geändert/)
  assert.throws(() => entscheide(w.daten, w.buero, satz(w, c), zuVergleichen(satz(w, c), w.daten), {}, JETZT), /festgehalten/)
})

test('Eine Freigabe bleibt, wenn später jemand etwas dazu festhält. Neu freigeben lässt sich ohne Vergleich nichts', () => {
  const w = welt()
  w.notiz(w.a, 'Hahn vor dem Start öffnen', { art: 'handgriff', tag: 14 })
  const [a] = w.runde(w.a, new Date(2026, 11, 18, 9))
  assert.deepEqual([frei(w, a).ok, frei(w, a).andere.length], [true, 0])
  w.anwenden(aendereInhalt(w.daten, a.id, { ...VOLL, ausloeser: 'Bei jedem Anfahren' }, w.a, JETZT))
  w.karte(a, w.c, JA)
  const vorher = w.daten
  w.aendere('baustein', a.id, (x) => gibFrei(x, w.fach, w.daten, JETZT))
  w.notiz(w.b, 'Hahn vor dem Start schließen', { art: 'handgriff' })
  const [b] = w.runde(w.b)
  const stand = bewerte(satz(w, a), w.daten)
  assert.deepEqual([stand.status, stand.kriterien.widerspruchsfrei.ok], ['kuratiert', false])
  assert.deepEqual([a, b].map((x) => zuVergleichen(satz(w, x), w.daten)[0].dran), [false, true])
  vergleiche1(w, b, 'widerspricht')
  assert.equal(bewerte(satz(w, a), w.daten).status, 'klaerung')

  w.daten = vorher
  w.notiz(w.b, 'Hahn vor dem Start schließen', { art: 'handgriff' })
  w.runde(w.b)
  assert.throws(() => gibFrei(satz(w, a), w.fach, w.daten, JETZT), NICHT_VERGLICHEN)
})

test('Notizen derselben Person bilden eine Geschichte, denn sie hat den fertigen Baustein vor sich', () => {
  const w = welt()
  w.notiz(w.a, 'Druck schwankt am Manometer', { stunde: 8 })
  w.notiz(w.a, 'Hahn zugedreht', { art: 'loesung', stunde: 9 })
  const [b, ...mehr] = w.runde(w.a)
  assert.equal(mehr.length, 0)
  assert.deepEqual(inhalt(b).map((i) => i.text), ['Druck schwankt am Manometer', 'Hahn zugedreht'])
})
