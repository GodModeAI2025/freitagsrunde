// Fälle aus der fünften Prüfung. Was die Antwort eines Menschen angeht, steht im Prüfstein. Zu jedem Fund scheiterte ein Test
// an der Fassung davor.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as runde from '../../src/kern/runde.js'
import * as stand from '../../src/kern/stand.js'
import { gleicherAnker, wortgleich } from '../../src/kern/worte.js'
import { lies, packe } from '../../src/kern/sicherung.js'
import { neu, pruefe } from '../../src/kern/typen.js'
import { titelVon } from '../../src/kern/entwurf.js'
import { JA, JETZT, VOLL, fertig, sagtGleich, welt } from './hilfe.mjs'

const jetzt = (w, b) => w.daten.baustein.get(b.id)
const liste = (w, b, ...rest) => runde.zuVergleichen(jetzt(w, b), w.daten, JETZT, ...rest)
const presse = { wert: 'Presse 9', art: 'handgriff' }
const schreibe = (w, person, text, mehr = presse, wann = JETZT) => { w.notiz(person, text, mehr); return w.runde(person, wann)[0] }
const zwei = (eins, andere, mehr = {}) => {
  const w = welt()
  const a = schreibe(w, w.a, eins, { ...presse, tag: 14, ...mehr }, new Date(2026, 11, 18, 9))
  return { w, a, b: schreibe(w, w.b, andere, { ...presse, ...mehr }) }
}

// Antwort ändern

test('Wer eine Antwort ändert, sieht die alte. Sie gilt, bis eine neue da ist', () => {
  const { w, a, b } = zwei('Deckel mit 60 Nm anziehen', 'Deckel mit 80 Nm anziehen')
  w.anwenden(runde.entscheide(w.daten, w.b, b, liste(w, b), { [a.id]: 'widerspricht' }, JETZT))
  assert.deepEqual(liste(w, b), [])
  const [e] = liste(w, b, [a.id])
  assert.deepEqual([e.id, e.bisher.art, e.dran], [a.id, 'widerspricht', true])
  const gilt = () => [...w.daten.verbindung.values()].map((v) => stand.einordnung(v, w.daten))
  assert.deepEqual(gilt(), ['widerspricht'])
  // Hat inzwischen jemand anderes geantwortet, überschreibt die neue Antwort das nicht still.
  const spaeter = new Date(+JETZT + 6e4)
  const v = [...w.daten.verbindung.values()][0]
  const vorher = w.daten
  w.aendere('verbindung', v.id, (x) => runde.ordneEin(x, 'gleich', w.a, w.daten, spaeter))
  assert.throws(() => runde.entscheide(w.daten, w.b, b, [e], { [a.id]: 'verwandt' }, spaeter), /jemand anderes geantwortet/)
  w.daten = vorher
  w.anwenden(runde.entscheide(w.daten, w.b, b, [e], { [a.id]: 'verwandt' }, spaeter))
  assert.deepEqual(gilt(), ['verwandt'])
})

test('Was sich hinter der offenen Liste geändert hat, braucht eine eigene Antwort', () => {
  const { w, a, b } = zwei('Filter gereinigt', 'Riemen gespannt')
  const offen = liste(w, b).map((e) => ({ ...e, geaendert: true }))
  assert.throws(() => runde.entscheide(w.daten, w.b, b, offen, {}, JETZT), /gerade etwas geändert.*eigene Antwort/)
  assert.equal(runde.entscheide(w.daten, w.b, b, offen, { [a.id]: 'verwandt' }, JETZT).length, 1)
})

// Wartende Notizen

test('Eine wartende Notiz am selben Anker wird immer genannt, auch wenn die Regeln nichts dazu sagen', () => {
  const w = welt()
  const b = schreibe(w, w.a, 'Trocken fräsen')
  assert.equal(runde.wartende(b, w.daten).length, 0)
  const n = w.notiz(w.b, 'Kühlschmierstoff voll aufdrehen', presse)
  for (const mehr of [{ freigabe: 'privat' }, { freigabe: 'offen' }, { wert: 'Presse 8' }]) w.notiz(w.b, 'Hahn zu', { ...presse, ...mehr })
  w.notiz(w.a, 'Eigene Notiz', presse)
  assert.deepEqual(runde.wartende(b, w.daten).map((a) => a.id), [n.id])
})

// Wortgleich und Anker

test('Großschreibung zählt, wo sie eine Einheit unterscheidet', () => {
  for (const [eins, andere, soll] of [
    ['Isolation muss über 1 MOhm liegen', 'Isolation muss über 1 mOhm liegen', false], ['Wert in MOhm notieren', 'Wert in mOhm notieren', false], ['5 M Kabel', '5 m Kabel', false],
    ['Deckel mit 80 Nm angezogen.', ' deckel  mit 80 Nm angezogen', true], ['Phase L1 geprüft', 'phase l1 geprüft', true], ['ÖL gewechselt', 'Öl gewechselt', false],
  ]) assert.equal(wortgleich(eins, andere), soll, `${eins} / ${andere}`)
})

test('Derselbe Anker, anders geschrieben oder in anderer Schrift', () => {
  for (const [eins, andere, soll] of [
    ['Насос', 'Насос', true], ['Насос 4', 'насос 4', true], ['Насос 4', 'Насос 5', false], ['Presse 9', 'Presse9', true], ['Presse 9', 'Presse Nr. 9', true], ['Presse9', 'Presse Nr 9', true], ['№', '№', true],
    ['B3', 'Pumpe B3', true], ['KTL4', 'Ofen KTL4', true], ['Halle 3', 'Halle 3 Kompressor', false], ['Presse 9', 'Alte Presse 9', false], ['Presse 9', 'Presse 90', false], ['Tor 2', '2. Tor', true], ['Pumpe B3', 'Pumpe B4', false], ['Насос', 'Кран', false],
  ]) for (const [x, y] of [[eins, andere], [andere, eins]]) assert.equal(gleicherAnker(x, y), soll, `${x} / ${y}`)
})

test('Findet eine Fassung neue Nachbarn, fällt deshalb keine Freigabe', () => {
  const w = welt()
  const a = fertig(w)
  w.aendere('baustein', a.id, (x) => ({ ...x, anker: [{ typ: 'anlage', wert: 'Presse 9' }] }))
  w.karte(a, w.c, JA)
  w.aendere('baustein', a.id, (x) => stand.gibFrei(x, w.fach, w.daten, JETZT))
  const b = schreibe(w, w.b, 'Filter gereinigt', { ...presse, wert: 'Presse9' })
  assert.deepEqual(liste(w, b).map((e) => e.id), [a.id])
  assert.equal(stand.bewerte(jetzt(w, a), w.daten).status, 'kuratiert')
})

// Zusammenführen

test('Nur anders gestellte Wörter lassen sich nach „Dasselbe“ zusammenführen, verschiedene Werte nicht', () => {
  for (const [eins, andere, geht, gewarnt = geht] of [
    ['Matrize mit 60 Nm anziehen, über Kreuz', 'Matrize über Kreuz anziehen, 60 Nm', true], ['Matrize mit 60 Nm anziehen, über Kreuz', 'Matrize über Kreuz mit 60 Nm anziehen', true],
    ['Führung einmal die Woche ölen', 'Einmal die Woche die Führung ölen', true], ['Filter reinigen, vorher Haube aushängen', 'Erst Haube aushängen, dann Filter reinigen', true], ['Deckel mit 4 Schrauben fest', 'Deckel fest mit vier Schrauben', true, false],
    ['Matrize mit 60 Nm anziehen', 'Matrize mit 80 Nm anziehen', false], ['vorne 60 Nm hinten 80 Nm anziehen', 'vorne 80 Nm hinten 60 Nm anziehen', false], ['Hahn auf, dann starten', 'Hahn zu, dann starten', false], ['Klemmen nachziehen', 'Klemmen nicht nachziehen', false],
  ]) {
    const { w, a, b } = zwei(eins, andere)
    sagtGleich(w, a, b)
    const los = () => runde.fuehreZusammen(jetzt(w, a), jetzt(w, b), w.daten, JETZT)
    if (!geht) { assert.throws(los, /beide Sätze gleich lauten/, eins); continue }
    const { hinweise, satz } = los()
    assert.equal(hinweise.length > 0, gewarnt, `${eins}: ${JSON.stringify(hinweise)}`)
    assert.deepEqual(pruefe('baustein', satz), [])
  }
})

// Titel

test('Der Titel ist der Satz aus der Aufnahme, nicht die Antwort auf „Wann steht das an?“', () => {
  const w = welt()
  const titel = []
  for (const text of ['Matrize mit Handschuhen einsetzen', 'Führung ölen und abwischen']) {
    const b = schreibe(w, w.a, text)
    const g = b.gespraech.find((x) => x.feld === 'ausloeser')
    w.anwenden(runde.antworte(w.daten, w.a, b.id, g.id, 'Beim Werkzeugwechsel.', JETZT))
    titel.push(jetzt(w, b).titel)
  }
  assert.deepEqual(titel, ['Presse 9: Matrize mit Handschuhen einsetzen', 'Presse 9: Führung ölen und abwischen'])
  // Wer nur getippt hat, bekommt den Titel aus der ersten Antwort. Bei einer Störung bleibt es ihr Bild.
  const s = schreibe(w, w.b, '', { wert: 'Station Nord', art: 'stoerung' })
  w.anwenden(runde.antworte(w.daten, w.b, s.id, s.gespraech[0].id, 'Pumpe lief trocken. Den Zulauf geöffnet.', JETZT))
  assert.equal(jetzt(w, s).titel, 'Station Nord: Pumpe lief trocken')
})

test('Heißt am selben Anker schon etwas so, kommt der erste Schritt dazu', () => {
  const w = welt()
  const stoerung = { wert: 'Presse 9', art: 'stoerung' }
  const eins = schreibe(w, w.a, 'Presse bleibt stehen. Den Endschalter gereinigt.', stoerung)
  const zweite = schreibe(w, w.b, 'Presse bleibt stehen. Die Sicherung getauscht.', stoerung)
  assert.deepEqual([eins, zweite].map((b) => b.titel), ['Presse 9: Presse bleibt stehen', 'Presse 9: Presse bleibt stehen. Die Sicherung getauscht'])
  // Auch wenn der Schritt erst im Gespräch kommt. Der Titel gilt weiter als automatisch und wächst nicht mit jeder Antwort.
  const dritte = schreibe(w, w.c, 'Presse bleibt stehen.', stoerung)
  assert.equal(dritte.titel, 'Presse 9: Presse bleibt stehen')
  const g = dritte.gespraech.find((x) => x.feld === 'schritte')
  w.anwenden(runde.antworte(w.daten, w.c, dritte.id, g.id, 'Das Ventil entlüftet.', JETZT))
  assert.equal(jetzt(w, dritte).titel, 'Presse 9: Presse bleibt stehen. Das Ventil entlüftet')
  assert.equal(titelVon(jetzt(w, dritte)), 'Presse 9: Presse bleibt stehen')
  const offen = jetzt(w, dritte).gespraech.find((x) => !x.zeit)
  if (offen) w.anwenden(runde.antworte(w.daten, w.c, dritte.id, offen.id, 'Den Hahn nicht vergessen.', JETZT))
  assert.equal(jetzt(w, dritte).titel, 'Presse 9: Presse bleibt stehen. Das Ventil entlüftet')
  assert.equal(runde.vonHand(jetzt(w, dritte)), false)
  assert.equal(runde.vonHand({ ...jetzt(w, dritte), titel: 'Mein Titel' }), true)
})

// Reihenfolge der Liste

test('Nach dem Verdacht steht oben, was der eigenen Notiz am ähnlichsten ist, dann das Neueste', () => {
  const w = welt()
  for (const [i, text] of ['Kette gefettet', 'Lager gewechselt', 'Schutzgitter ausgehängt und Matrize gewogen', 'Haube geputzt'].entries()) schreibe(w, w.a, text, { ...presse, tag: 1 + i }, new Date(2026, 11, 2 + i, 9))
  const b = schreibe(w, w.b, 'Matrize gewogen und eingesetzt')
  assert.deepEqual(liste(w, b).map((e) => e.titel.replace('Presse 9: ', '')), ['Schutzgitter ausgehängt und Matrize gewogen', 'Haube geputzt', 'Lager gewechselt', 'Kette gefettet'])
})

// Früher still zusammengelegt

const still = (w, eins, andere) => {
  const b = schreibe(w, w.a, eins, { wert: 'Welle 3', art: 'handgriff' })
  const a = w.notiz(w.b, andere, { wert: 'Welle 3', art: 'handgriff', baustein: b.id })
  return [w.aendere('baustein', b.id, (x) => ({ ...x, erfasser: [w.a.id, w.b.id], aufnahmen: [...x.aufnahmen, a.id], schritte: [...x.schritte, { ...x.schritte[0], id: 'd'.repeat(32), text: andere }], herkunft: { ...x.herkunft, schritte: [...x.herkunft.schritte, { art: 'aufnahme', id: a.id, text: andere }] } })), a]
}
test('Aufnahmen verschiedener Leute in einem Baustein stehen zum Nachsehen da, bis jemand sie bestätigt', async () => {
  const w = welt()
  const [b, a] = still(w, 'Lager vorne mit Abzieher gezogen', 'Lager vorne mit Hammer ausgetrieben')
  const [vorher] = [stand.kern(b)]
  assert.equal(runde.inSich(b, w.daten).length, 1)
  assert.throws(() => runde.sichte(b, w.buero, JETZT), /festgehalten/)
  w.aendere('baustein', b.id, (x) => runde.sichte(x, w.fach, JETZT))
  assert.deepEqual(runde.inSich(jetzt(w, b), w.daten), [])
  assert.equal(stand.kern(jetzt(w, b)), vorher, 'Nachsehen ändert keinen Stand')
  assert.equal(lies(await packe(w.daten, JETZT)).ok, true)
  const { gesichtet, ...frueher } = jetzt(w, b)
  assert.deepEqual(pruefe('baustein', frueher), [], 'ältere Bestände kennen das Feld nicht')
  // Oder eine Aufnahme fällt heraus.
  w.aendere('baustein', b.id, () => b)
  w.anwenden(runde.loese(w.daten, b, a, JETZT))
  assert.deepEqual(runde.inSich(jetzt(w, b), w.daten), [])
})
test('Wort für Wort Gleiches und was ein Mensch zusammengeführt hat, steht nicht zum Nachsehen da', () => {
  const w = welt()
  const [b] = still(w, 'Lager vorne mit Abzieher gezogen', 'lager vorne mit Abzieher gezogen.')
  assert.deepEqual(runde.inSich(b, w.daten), [])
  const { w: x, a, b: n } = zwei('Matrize mit 60 Nm anziehen, über Kreuz', 'Matrize über Kreuz mit 60 Nm anziehen')
  sagtGleich(x, a, n)
  x.anwenden(runde.fuehreZusammen(jetzt(x, a), jetzt(x, n), x.daten, JETZT).aenderungen)
  assert.equal(jetzt(x, a).aufnahmen.length, 2)
  assert.deepEqual(runde.inSich(jetzt(x, a), x.daten), [])
})

// Fragen

test('Heißt der Ort „Presse“, fragt der Azubi nicht bei jeder Notiz nach der Sicherheit', () => {
  const w = welt()
  const fragt = (text) => schreibe(w, w.a, text).gespraech.some((g) => g.feld === 'sicherheit')
  assert.equal(fragt('Etikett an der Rückseite erneuert'), false)
  assert.equal(fragt('Führung geölt und abgewischt'), false)
  assert.equal(fragt('Keilriemen gewechselt'), true, 'das steht in der Notiz')
})

test('Steht der Grenzwert schon da, fragt niemand noch einmal danach', () => {
  const w = welt()
  const fragenZu = (text) => schreibe(w, w.b, text, { wert: 'Kompressor 2', art: 'grenzwert' }).gespraech.map((g) => g.frage).join('\n')
  const mit = fragenZu('über 95 Grad schaltet er ab, Kühler war zu')
  assert.doesNotMatch(mit, /Ab welchem Wert wird es ernst/)
  assert.match(mit, /Welcher Wert ist normal\?/)
  assert.match(fragenZu('stand heut bei 5,2 bar, muss ma beobachten'), /Ab welchem Wert wird es ernst\?/)
})

test('Der Verdacht nennt ein Wort oder einen Wert, sonst lieber die ganzen Sätze', () => {
  for (const [eins, andere, soll] of [
    ['Führung trocken, verkantet', 'Vor Reinigen Hauptschalter aus', /^$/], ['Lager vorne mit Hammer austreiben', 'Lager vorne mit Abzieher ziehen', /^(?:$|Hier \S+, dort \S+$)/], ['Matrize mit 80 Nm anziehen', 'Matrize mit 60 Nm anziehen', /^Anderer Wert: 60 Nm statt 80 Nm$/], ['Messer nach dem Ausbau reinigen', 'Messer eingesetzt und gereinigt', /^$/],
  ]) {
    const { w, b } = zwei(eins, andere)
    for (const e of liste(w, b)) if (e.verdacht) for (const x of e.vorschlag.belege.slice(0, -1)) assert.match(x.zeichen, soll, `${eins} / ${andere}`)
  }
  const { w, b } = zwei('Matrize mit Öl schmieren', 'Matrize mit Fett schmieren')
  assert.equal(liste(w, b)[0].vorschlag.belege[0].zeichen, 'Hier Fett, dort Öl')
})

// Zeit

test('Ein Verdacht kostet einen Tipp und eine getippte Antwort', () => {
  const vorschau = (eins, andere) => {
    const w = welt()
    schreibe(w, w.a, eins, { ...presse, tag: 14 }, new Date(2026, 11, 18, 9))
    w.notiz(w.b, andere, presse)
    const { themen, fragen, tipps } = runde.briefing(w.b, w.daten, JETZT)
    const [b] = w.runde(w.b)
    return { verdacht: themen[0].verdacht, imGespraech: b.gespraech.length, schonGefragt: b.gespraech.some((g) => g.schluessel.startsWith('widerspruch:')), fragen, tipps }
  }
  // Die Station zählt als eine Frage, die Karte als ein Tipp.
  assert.deepEqual(vorschau('Filter gereinigt', 'Riemen gespannt'), { verdacht: 0, imGespraech: 2, schonGefragt: false, fragen: 3, tipps: 2 })
  assert.deepEqual(vorschau('Lager mit Hammer austreiben', 'Lager mit Abzieher ziehen'), { verdacht: 1, imGespraech: 2, schonGefragt: false, fragen: 4, tipps: 2 })
  // Hat der Azubi im Gespräch schon gefragt, wann welcher Weg gilt, steht der Satz da und braucht nur noch einen Tipp.
  assert.deepEqual(vorschau('Deckel mit 60 Nm anziehen', 'Deckel mit 80 Nm anziehen'), { verdacht: 1, imGespraech: 2, schonGefragt: true, fragen: 3, tipps: 3 })
})

test('Zwei Themen an derselben Anlage: Schon Gelesenes zählt beim zweiten Mal weniger', () => {
  const w = welt()
  const ding = ['Kette', 'Lager', 'Haube', 'Matrize', 'Stempel', 'Filter', 'Schlauch', 'Bolzen', 'Lampe', 'Anschlag', 'Greifer', 'Messer', 'Düse', 'Sieb', 'Rahmen', 'Magnet']
  for (const [i, d] of ding.entries()) schreibe(w, w.a, `${d} gereinigt`, { ...presse, tag: 1 + i }, new Date(2026, 11, 2 + i, 9))
  w.notiz(w.b, 'Spindel markiert', { ...presse, tag: 21 })
  const eins = runde.briefing(w.b, w.daten, JETZT)
  w.notiz(w.b, 'Zahnriemen nachgespannt', { ...presse, tag: 23 })
  const beide = runde.briefing(w.b, w.daten, JETZT)
  assert.deepEqual([eins.themen.length, beide.themen.length], [1, 2])
  assert.ok(beide.minuten <= eins.minuten + 4, `${eins.minuten} und ${beide.minuten}`)
  // Gelesen hat es, wer in dieser Runde schon dazu geantwortet hat, solange der Text derselbe ist.
  const [x, y] = w.runde(w.b)
  const { begonnen } = [...w.daten.runde.values()].find((r) => r.person === w.b.id)
  const gelesen = () => liste(w, y).filter((e) => runde.schonGelesen(e.id, w.b, w.daten, begonnen)).length
  assert.equal(gelesen(), 0)
  w.anwenden(runde.entscheide(w.daten, w.b, jetzt(w, x), liste(w, x), {}, JETZT))
  assert.equal(gelesen(), ding.length)
  const [e] = liste(w, y).filter((z) => z.id !== x.id)
  w.anwenden(runde.aendereInhalt(w.daten, e.id, { bedingungen: 'Nur nachts' }, w.a, JETZT))
  assert.equal(gelesen(), ding.length - 1)
})
