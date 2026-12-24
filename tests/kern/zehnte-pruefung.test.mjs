// Fälle aus den beiden Prüfungen nach dem Umbau des Zusammenführens. K1 bis K9 kommen aus der Prüfung des Kerns, B1 bis B10 aus
// der Prüfung im Browser. An der Fassung davor scheitern alle bis auf die zu K8: Die prüfen, was richtig war, aber von
// keinem Test bemerkt worden wäre, wenn es kaputtgeht.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as runde from '../../src/kern/runde.js'
import * as stand from '../../src/kern/stand.js'
import { nimmAn } from '../../src/kern/karte.js'
import { lies, packe } from '../../src/kern/sicherung.js'
import { kennung, pruefe } from '../../src/kern/typen.js'
import { JA, VOLL, welt } from './hilfe.mjs'
import { dialogZu, seiteVon } from './seite.mjs'

const FILTER = 'Filter gereinigt'
const MEHR = 'Filter gereinigt. Dichtung geprüft'
const ZANGE = 'Spannzange gewechselt'
const HYDRAULIK = 'Hydraulikfilter gereinigt, Dichtung geprüft und Ventil eingesetzt'
const GUSS = 'Nur bei Guss.'
const KALT = 'Nur kalt.'

// Jede Handlung geschieht eine Minute nach der vorigen, sonst ließe sich nicht sagen, welche Antwort die jüngere ist.
let uhr = Date.parse('2026-12-20T08:00:00.000Z')
const zeit = () => new Date((uhr += 60000))
function betrieb() {
  const w = welt()
  w.fach2 = w.lege('person', { name: 'Fachverantwortung zwei', rolle: 'mechatroniker', fachverantwortung: true })
  return w
}
const jetzt = (w, b) => w.daten.baustein.get(b.id)
const zwischen = (w, x, y) => [...w.daten.verbindung.values()].filter((v) => [v.neu, v.alt].includes(x.id) && [v.neu, v.alt].includes(y.id))
function schreibe(w, person, text, tag, wert = 'Presse 9') {
  w.notiz(person, text, { wert, art: 'handgriff', tag })
  const [b] = w.runde(person, new Date(2026, 11, tag + 1, 9))
  w.anwenden(runde.aendereInhalt(w.daten, b.id, { ...VOLL, ausloeser: 'Beim Werkzeugwechsel' }, person, zeit()))
  return jetzt(w, b)
}
const sagt = (w, x, y, art, person = w.fach) => w.anwenden(runde.entscheide(w.daten, person, jetzt(w, x), runde.zuVergleichen(jetzt(w, x), w.daten, zeit(), [y.id]).filter((e) => e.id === y.id), { [y.id]: art }, zeit()))
const ordne = (w, x, y, art) => w.aendere('verbindung', zwischen(w, x, y)[0].id, (v) => runde.ordneEin(v, art, w.fach, w.daten, zeit()))
const klaert = (w, x, y, text, person = w.fach) => w.aendere('verbindung', zwischen(w, x, y)[0].id, (v) => stand.klaere(v, text, person, w.daten, zeit()))
const fuehre = (w, x, y) => { const r = runde.fuehreZusammen(jetzt(w, x), jetzt(w, y), w.daten, zeit()); w.anwenden(r.aenderungen); return r }
const hole = (w, b) => w.aendere('baustein', b.id, (x) => stand.holeHervor(x, w.fach, w.daten))
const status = (w, b) => stand.bewerte(jetzt(w, b), w.daten).status
const offen = (w, b) => stand.bewerte(jetzt(w, b), w.daten).kriterien.widerspruchsfrei.offen.map((o) => o.text)
const karte = (w, b) => stand.klaerungenVon(jetzt(w, b), w.daten)
const gibFrei = (w, b) => { w.karte(jetzt(w, b), w.buero, JA); w.aendere('baustein', b.id, (x) => stand.gibFrei(x, w.fach2, w.daten, zeit())) }
const dialog = (w, x, y) => dialogZu(w, zwischen(w, x, y)[0], w.fach)
// alt vom 3., neu vom 5., D vom 7. Dezember, alle an Presse 9.
function trio(textAlt = FILTER, textNeu = FILTER, textD = ZANGE) {
  const w = betrieb()
  return { w, alt: schreibe(w, w.a, textAlt, 2), neu: schreibe(w, w.b, textNeu, 4), d: schreibe(w, w.c, textD, 6) }
}
// So steht es da, wenn alt entstand, während D abgelegt war.
const trenne = (w, x, y) => { const fort = zwischen(w, x, y); w.daten = { ...w.daten, verbindung: new Map([...w.daten.verbindung].filter(([, v]) => !fort.includes(v))) } }
const eigen = (muster) => (e) => e.eigen && muster.test(e.message)

test('K1: Der jüngere geht im älteren auf, auch wenn sich die Verbindung gedreht hat', () => {
  const { w, alt, neu, d } = trio(MEHR, FILTER, FILTER)
  sagt(w, d, alt, 'verwandt'); sagt(w, d, neu, 'gleich'); sagt(w, neu, alt, 'gleich')
  gibFrei(w, alt)
  fuehre(w, alt, neu)
  sagt(w, alt, d, 'gleich')
  const [v] = zwischen(w, alt, d)
  assert.deepEqual([v.neu, v.alt], [alt.id, d.id], 'Die Frage gehört dem gemeinsamen Baustein, deshalb steht er vorn')
  assert.equal(status(w, alt), 'kuratiert')
  assert.doesNotMatch(dialog(w, alt, d), /freigegeben/)
  fuehre(w, jetzt(w, { id: v.alt }), jetzt(w, { id: v.neu }))
  assert.equal(status(w, alt), 'kuratiert')
  assert.equal(stand.ziel(jetzt(w, d), w.daten).id, alt.id)
})

test('K1: Ist der freigegeben, der aufgeht, sagt es der Dialog', () => {
  const { w, alt, neu } = trio()
  sagt(w, neu, alt, 'gleich')
  for (const b of w.daten.baustein.values()) if (![alt.id, neu.id].includes(b.id)) for (const x of [alt, neu]) sagt(w, b, x, 'verwandt')
  gibFrei(w, neu)
  assert.ok(dialog(w, alt, neu).includes('„Presse 9: Filter gereinigt“ (an Presse 9, 5. Dezember, Mechatronik) ist freigegeben. Die Freigabe geht nicht auf „Presse 9: Filter gereinigt“ (an Presse 9, 3. Dezember, Montage) über'), dialog(w, alt, neu))
  // Ist auch der ältere freigegeben und bleibt es, geht nichts verloren.
  gibFrei(w, alt)
  assert.doesNotMatch(dialog(w, alt, neu), /freigegeben/)
})

test('K2: Ein Satz, den das Zusammenführen dazubringt, ist eine neue Fassung der Verbindung', () => {
  const { w, alt, neu, d } = trio()
  sagt(w, d, neu, 'widerspricht'); klaert(w, d, neu, GUSS)
  sagt(w, d, alt, 'widerspricht'); klaert(w, d, alt, KALT)
  sagt(w, neu, alt, 'gleich')
  const [v] = zwischen(w, alt, d)
  const vorher = stand.fassung(v.id, w.daten)
  fuehre(w, alt, neu)
  assert.deepEqual(karte(w, d), [GUSS, KALT])
  assert.notEqual(stand.fassung(v.id, w.daten), vorher)
})

// Fenster 1 ordnet alt und D um, die Meldung bietet „Zurückholen“ an.
function umgeordnet(w, x, y, art) {
  const [v] = zwischen(w, x, y)
  const vorher = stand.gestempelt(v, w.daten)
  ordne(w, x, y, art)
  const seither = w.daten
  return () => w.aendere('verbindung', v.id, (z) => runde.holeZurueck(z, vorher, seither, w.daten))
}
test('K3: „Zurückholen“ geht, solange dahinter nichts geschah', () => {
  const { w, alt, neu, d } = trio()
  sagt(w, d, alt, 'verwandt'); sagt(w, d, neu, 'verwandt')
  const zurueck = umgeordnet(w, alt, d, 'widerspricht')
  ordne(w, neu, d, 'gleich') // Ein anderes Paar.
  zurueck()
  assert.equal(stand.einordnung(zwischen(w, alt, d)[0], w.daten), 'verwandt')
})
test('K3: Ist seither jemand in einem der beiden aufgegangen, verliert „Zurückholen“ dessen Widerspruch nicht', () => {
  const { w, alt, neu, d } = trio()
  sagt(w, d, alt, 'verwandt'); sagt(w, d, neu, 'widerspricht'); sagt(w, neu, alt, 'gleich')
  const zurueck = umgeordnet(w, alt, d, 'widerspricht')
  fuehre(w, alt, neu)
  assert.throws(zurueck, eigen(/zusammengeführt/))
  for (const b of [alt, d]) assert.ok(offen(w, b).some((t) => /^Im Widerspruch/.test(t)), offen(w, b).join(' '))
})
test('B8: „Zurückholen“ an einem, der inzwischen aufgegangen ist, führt zum gemeinsamen', () => {
  const { w, alt, neu, d } = trio()
  sagt(w, d, alt, 'verwandt'); sagt(w, d, neu, 'widerspricht'); sagt(w, neu, alt, 'gleich')
  const zurueck = umgeordnet(w, neu, d, 'verwandt')
  fuehre(w, alt, neu)
  assert.throws(zurueck, (e) => e.eigen && e.hin === alt.id)
})

test('K4: Eine Klärung ohne Berechtigung gilt auch nach dem Zusammenführen nicht', () => {
  const { w, alt, neu, d } = trio()
  sagt(w, d, alt, 'widerspricht'); klaert(w, d, alt, GUSS)
  // So stünde es in einer fremden Datei: Diese Person hat weder alt noch D festgehalten, wohl aber neu.
  w.aendere('verbindung', zwischen(w, alt, d)[0].id, (v) => ({ ...v, klaerung: { ...v.klaerung, person: w.b.id } }))
  sagt(w, neu, alt, 'gleich')
  assert.ok(offen(w, d).some((t) => /Klärung/.test(t)))
  fuehre(w, alt, neu)
  for (const b of [alt, d]) assert.ok(offen(w, b).some((t) => /Klärung/.test(t)), offen(w, b).join(' '))
  assert.deepEqual(karte(w, d), [GUSS])
})

test('K5: Ein ruhender Klärungssatz taucht nicht an einem Paar auf, zu dem ihn niemand schrieb', () => {
  const { w, alt, neu, d } = trio(FILTER, 'Lager gefettet')
  sagt(w, d, neu, 'widerspricht'); klaert(w, d, neu, GUSS); ordne(w, d, neu, 'verwandt')
  sagt(w, neu, alt, 'gleich')
  trenne(w, alt, d)
  fuehre(w, alt, neu)
  sagt(w, alt, d, 'widerspricht')
  assert.deepEqual(karte(w, d), [])
  assert.ok(offen(w, d).some((t) => /Es fehlt, wann welcher Weg gilt/.test(t)), offen(w, d).join(' '))
  hole(w, neu); ordne(w, neu, d, 'widerspricht')
  assert.deepEqual(karte(w, d), [GUSS], 'Dort, wo er geschrieben wurde, steht er noch')
})

const alsDatei = async (w, verbindungen) => lies(await packe({ ...w.daten, verbindung: new Map(verbindungen.map((v) => [v.id, v])) }))
test('K6: Was das Einlesen aus doppelten Verbindungen macht, nimmt auch der Speicher an', async () => {
  const { w, alt, d } = trio()
  sagt(w, d, alt, 'widerspricht'); klaert(w, d, alt, 'x'.repeat(19999))
  const [v] = zwischen(w, alt, d)
  const zweite = (laenge) => ({ ...v, id: 'a'.repeat(32), klaerung: { ...v.klaerung, text: 'y'.repeat(laenge) } })
  const zuLang = await alsDatei(w, [v, zweite(19999)])
  assert.equal(zuLang.ok, false)
  assert.match(zuLang.fehler.join(), /Klärung/)
  const passt = await alsDatei(w, [{ ...v, klaerung: { ...v.klaerung, text: KALT } }, zweite(2000)])
  assert.ok(passt.ok, passt.fehler.join())
  for (const x of passt.daten.verbindung.values()) assert.deepEqual(pruefe('verbindung', x), [])
})

test('K7: „Dasselbe“ aus älteren Beständen gilt nicht weiter, wenn beim Zusammenführen Text dazukommt', () => {
  const { w, alt, neu } = trio(FILTER, 'Lager gefettet')
  sagt(w, neu, alt, 'gleich')
  w.aendere('verbindung', zwischen(w, alt, neu)[0].id, (v) => { const { kernNeu, kernAlt, ...b } = v.bestaetigt; return { ...v, bestaetigt: b } })
  fuehre(w, alt, neu)
  hole(w, neu)
  assert.ok(runde.zuVergleichen(jetzt(w, alt), w.daten).some((e) => e.id === neu.id))
  assert.equal(stand.einordnung(zwischen(w, alt, neu)[0], w.daten), null)
})

test('K8: Unter vereinten Klärungen steht, wer die jüngste geschrieben hat', () => {
  for (const [zuerst, danach] of [['alt', 'neu'], ['neu', 'alt']]) {
    const t = trio()
    const { w, alt, neu, d } = t
    sagt(w, d, t[zuerst], 'widerspricht'); klaert(w, d, t[zuerst], KALT, w.fach)
    sagt(w, d, t[danach], 'widerspricht'); klaert(w, d, t[danach], GUSS, w.fach2)
    sagt(w, neu, alt, 'gleich')
    fuehre(w, alt, neu)
    assert.equal(zwischen(w, alt, d)[0].klaerung.person, w.fach2.id, `${danach} zuletzt`)
  }
})
test('K8: Eine Antwort aus älteren Beständen zählt nach dem Zusammenführen nur für den Text von damals', () => {
  const { w, alt, neu, d } = trio(FILTER, 'Lager gefettet')
  trenne(w, neu, d) // Eine offene Frage am neueren öffnete das Paar auch ohne den Abdruck.
  sagt(w, d, alt, 'verwandt')
  w.aendere('verbindung', zwischen(w, alt, d)[0].id, (v) => { const { kernNeu, kernAlt, ...b } = v.bestaetigt; return { ...v, bestaetigt: b } })
  sagt(w, neu, alt, 'gleich')
  fuehre(w, alt, neu)
  assert.ok(runde.zuVergleichen(jetzt(w, alt), w.daten).some((e) => e.id === d.id), 'D muss neu verglichen werden')
})
test('K8: Entsteht der Text wieder, zu dem jemand anders geantwortet hat, wird trotzdem neu gefragt', () => {
  const { w, alt, neu, d } = trio(FILTER, 'Lager gefettet')
  sagt(w, neu, alt, 'gleich')
  fuehre(w, alt, neu)
  sagt(w, d, alt, 'verwandt')
  w.anwenden(runde.aendereInhalt(w.daten, alt.id, { schritte: jetzt(w, alt).schritte.slice(0, 1) }, w.a, zeit()))
  hole(w, neu)
  sagt(w, neu, alt, 'gleich'); sagt(w, d, neu, 'gleich')
  assert.equal(stand.einordnung(zwischen(w, alt, d)[0], w.daten), null)
  fuehre(w, alt, neu)
  assert.equal(stand.einordnung(zwischen(w, alt, d)[0], w.daten), null, '„Passt zusammen“ gälte sonst wieder, obwohl neu und D dasselbe sagen')
  assert.ok(runde.zuVergleichen(jetzt(w, alt), w.daten).some((e) => e.id === d.id))
})
test('K8: Fehlt eine Verbindung zum älteren, bleibt die Antwort zum neueren am gemeinsamen stehen', () => {
  const w = betrieb()
  const alt = schreibe(w, w.a, FILTER, 2)
  const neu = schreibe(w, w.b, HYDRAULIK, 4)
  const d = schreibe(w, w.c, HYDRAULIK, 6, 'Presse 4')
  trenne(w, alt, d)
  ordne(w, neu, d, 'verwandt')
  sagt(w, neu, alt, 'gleich')
  fuehre(w, alt, neu)
  const [v] = zwischen(w, alt, d)
  assert.equal(v?.bestaetigt?.art, 'verwandt')
  assert.equal(stand.einordnung(v, w.daten), null, 'Sie galt nur dem Text des neueren')
})
test('K8: Bringt der neuere einen Gegensatz zu einem Dritten mit, steht er dort, auch wenn der gerade abgelegt war', () => {
  for (const [abgelegt, tag] of [[false, 6], [true, 6], [true, 1]]) {
    const w = betrieb()
    const d = schreibe(w, w.c, 'Matrize mit 80 Nm anziehen', tag), alt = schreibe(w, w.a, FILTER, 2), neu = schreibe(w, w.b, 'Matrize mit 60 Nm anziehen', 4)
    trenne(w, neu, d)
    sagt(w, d, alt, 'verwandt'); sagt(w, neu, alt, 'gleich')
    if (abgelegt) w.aendere('baustein', d.id, (b) => stand.legeAb(b, 'Gilt nicht mehr', w.fach, w.daten, zeit()))
    fuehre(w, alt, neu)
    if (abgelegt) hole(w, d)
    assert.deepEqual(runde.gegenstimmen(jetzt(w, d), w.daten).map((s) => [s.neu, s.alt]), [['Matrize mit 80 Nm anziehen', 'Matrize mit 60 Nm anziehen']], `abgelegt: ${abgelegt}, vom ${tag}.`)
  }
})
test('K8: Der ruhende Satz am älteren gilt nach dem Zusammenführen wieder, sobald jemand „Widerspricht sich“ sagt', () => {
  const { w, alt, neu, d } = trio()
  sagt(w, d, alt, 'widerspricht'); klaert(w, d, alt, GUSS)
  ordne(w, d, alt, 'verwandt'); sagt(w, d, neu, 'gleich'); sagt(w, neu, alt, 'gleich')
  assert.equal(zwischen(w, alt, d)[0].neu, d.id)
  fuehre(w, alt, neu)
  assert.equal(zwischen(w, alt, d)[0].neu, alt.id, 'Gefragt ist jetzt der gemeinsame')
  ordne(w, alt, d, 'widerspricht')
  assert.ok(stand.geklaert(zwischen(w, alt, d)[0], w.daten))
})
test('K8: Aufgegangene nehmen neuen Vorschlägen keinen Platz weg', () => {
  const w = betrieb()
  const alt = schreibe(w, w.a, FILTER, 1)
  for (const tag of [2, 3, 4]) { const x = schreibe(w, w.b, FILTER, tag); sagt(w, x, alt, 'gleich'); fuehre(w, alt, x) }
  const fern = schreibe(w, w.c, HYDRAULIK, 6, 'Presse 4')
  trenne(w, alt, fern)
  w.anwenden(runde.aendereInhalt(w.daten, alt.id, { schritte: [{ id: kennung(), text: HYDRAULIK, woran: '' }] }, w.a, zeit()))
  assert.equal(zwischen(w, alt, fern).length, 1)
})
test('K8: Das Gespräch fragt nach dem gemeinsamen Baustein und nicht noch einmal nach dem aufgegangenen', () => {
  const w = betrieb()
  const alt = schreibe(w, w.a, 'Matrize mit 60 Nm anziehen', 2), neu = schreibe(w, w.b, 'Matrize mit 60 Nm anziehen', 4)
  w.notiz(w.c, '', { wert: 'Presse 9', tag: 6 })
  const [b] = w.runde(w.c, new Date(2026, 11, 7, 9))
  const antwortet = (text) => w.anwenden(runde.antworte(w.daten, w.c, b.id, b.gespraech.find((g) => g.feld === 'notiz').id, text, zeit()))
  antwortet('Matrize mit 80 Nm anziehen')
  trenne(w, b, alt) // Gefragt wird nach dem ersten, was passt. So käme der Aufgegangene zuerst.
  sagt(w, b, neu, 'widerspricht'); sagt(w, neu, alt, 'gleich')
  fuehre(w, alt, neu)
  antwortet('Matrize mit 80 Nm anziehen. Danach nachmessen')
  assert.deepEqual(jetzt(w, b).gespraech.map((g) => g.bezug.verbindung).filter(Boolean), zwischen(w, b, alt).map((v) => v.id))
})

test('K9: Beim Einlesen hängt nichts daran, in welcher Reihenfolge die Verbindungen in der Datei stehen', async () => {
  const w = betrieb()
  const x = schreibe(w, w.a, FILTER, 2), y = schreibe(w, w.b, ZANGE, 4, 'Presse 4')
  const v = w.lege('verbindung', { neu: y.id, alt: x.id, vorschlag: { art: 'verwandt', belege: [] } })
  const antwort = (id, art, neu, alt) => ({ ...v, id: id.repeat(32), neu: neu.id, alt: alt.id, bestaetigt: { art, person: w.fach.id, zeit: zeit().toISOString(), ...stand.abdruecke({ neu: neu.id, alt: alt.id }, w.daten) } })
  const drei = [antwort('1', 'gleich', x, y), antwort('2', 'verwandt', y, x), { ...v, id: '3'.repeat(32), neu: x.id, alt: y.id }]
  const wie = []
  for (const l of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const e = await alsDatei(w, l.map((i) => drei[i]))
    assert.ok(e.ok, e.fehler.join())
    wie.push(JSON.stringify([...e.daten.verbindung.values()].map(({ id, neu, alt, bestaetigt, beide }) => ({ id, neu, alt, bestaetigt, beide }))))
  }
  assert.equal(new Set(wie).size, 1, [...new Set(wie)].join('\n'))
})

test('K9: Eine geltende Klärung bleibt beim Einlesen geklärt, auch wenn offene Fragen zum selben Paar eine kleinere Kennung haben', async () => {
  const w = betrieb()
  const x = schreibe(w, w.a, FILTER, 2), y = schreibe(w, w.b, ZANGE, 4, 'Presse 4')
  const v = w.lege('verbindung', { neu: y.id, alt: x.id, vorschlag: { art: 'verwandt', belege: [] } })
  const streit = stand.klaere(stand.bestaetige({ ...v, id: '3'.repeat(32) }, 'widerspricht', w.fach, zeit(), w.daten), GUSS, w.fach, w.daten, zeit())
  const e = await alsDatei(w, [{ ...v, id: '1'.repeat(32) }, { ...v, id: '2'.repeat(32) }, streit])
  assert.ok(e.ok, e.fehler.join())
  const [eine, ...mehr] = e.daten.verbindung.values()
  assert.equal(mehr.length, 0)
  assert.equal(eine.klaerung.text, GUSS)
  assert.ok(stand.geklaert(eine, e.daten))
})

test('B1: Was jemand noch zu einem Aufgegangenen sagt, wird abgelehnt und führt zum gemeinsamen', () => {
  const { w, alt, neu, d } = trio()
  sagt(w, d, alt, 'verwandt'); sagt(w, neu, alt, 'gleich'); sagt(w, d, neu, 'widerspricht')
  // Das zweite Fenster hat das noch vor sich.
  const vorher = { d: jetzt(w, d), neu: jetzt(w, neu), liste: runde.zuVergleichen(jetzt(w, d), w.daten, zeit(), [neu.id]).filter((e) => e.id === neu.id), v: zwischen(w, neu, d)[0], g: jetzt(w, neu).gespraech[0] }
  fuehre(w, alt, neu)
  const davor = w.daten
  const zumGemeinsamen = (e) => e.eigen && e.hin === alt.id && /zusammengeführt/.test(e.message)
  assert.throws(() => w.anwenden(runde.entscheide(w.daten, w.fach, vorher.d, vorher.liste, { [neu.id]: 'verwandt' }, zeit())), zumGemeinsamen)
  assert.throws(() => runde.ordneEin(vorher.v, 'verwandt', w.fach, w.daten, zeit()), zumGemeinsamen)
  assert.throws(() => stand.klaere(vorher.v, GUSS, w.fach, w.daten, zeit()), zumGemeinsamen)
  assert.throws(() => runde.antworte(w.daten, w.b, neu.id, vorher.g?.id, 'Mit Druckluft', zeit()), zumGemeinsamen)
  assert.throws(() => runde.aendereInhalt(w.daten, neu.id, { bedingungen: 'Nur kalt' }, w.b, zeit()), zumGemeinsamen)
  assert.throws(() => runde.loese(w.daten, jetzt(w, neu), w.daten.aufnahme.get(neu.aufnahmen[0]), zeit()), zumGemeinsamen)
  assert.throws(() => runde.sichte(vorher.neu, w.fach, zeit(), w.daten), zumGemeinsamen)
  assert.equal(w.daten, davor)
})

test('B1: Ging der gemeinsame selbst weiter, führt die Ablehnung bis zum heutigen', () => {
  const { w, alt, neu, d } = trio(FILTER, FILTER, FILTER)
  sagt(w, d, neu, 'gleich'); sagt(w, neu, alt, 'gleich')
  fuehre(w, neu, d); fuehre(w, alt, neu)
  assert.equal(jetzt(w, d).ruht.in, neu.id)
  assert.throws(() => runde.aendereInhalt(w.daten, d.id, { bedingungen: 'Nur kalt' }, w.c, zeit()), (e) => e.hin === alt.id)
})

test('Hervorgeholt und danach herausgelöst: Die Aufnahme gehört wieder dem Hervorgeholten und wird kein dritter Baustein', () => {
  const { w, alt, neu } = trio()
  sagt(w, neu, alt, 'gleich')
  fuehre(w, alt, neu)
  const [id] = neu.aufnahmen
  const loese = () => w.anwenden(runde.loese(w.daten, jetzt(w, alt), w.daten.aufnahme.get(id), zeit()))
  const vorher = w.daten
  loese()
  assert.equal(w.daten.aufnahme.get(id).baustein, null, 'Solange der andere abgelegt ist, kommt sie in die nächste Runde')
  w.daten = vorher
  hole(w, neu)
  loese()
  assert.equal(w.daten.aufnahme.get(id).baustein, neu.id)
  assert.deepEqual(w.runde(w.b, new Date(2026, 11, 23, 9)), [])
})

test('B3: Wer aufgegangen ist, lässt sich nicht noch einmal ablegen', () => {
  const { w, alt, neu, d } = trio()
  sagt(w, neu, alt, 'gleich')
  fuehre(w, alt, neu)
  assert.throws(() => stand.legeAb(jetzt(w, neu), 'Steht schon woanders', w.fach, w.daten, zeit()), (e) => e.eigen && e.hin === alt.id)
  w.aendere('baustein', d.id, (b) => stand.legeAb(b, 'Umgebaut', w.fach, w.daten, zeit()))
  assert.throws(() => stand.legeAb(jetzt(w, d), 'Veraltet', w.fach, w.daten, zeit()), eigen(/schon abgelegt/))
  assert.equal(jetzt(w, d).ruht.grund, 'Umgebaut')
})

test('B6: Nach dem Zusammenführen steht nicht da, ein Text habe sich geändert, wenn sich keiner geändert hat', () => {
  const { w, alt, neu, d } = trio()
  sagt(w, d, neu, 'widerspricht'); klaert(w, d, neu, GUSS)
  sagt(w, neu, alt, 'gleich')
  fuehre(w, alt, neu)
  for (const b of [alt, d]) {
    const [text] = offen(w, b).filter((t) => /Klärung/.test(t))
    assert.match(text, /Zusammenführen/)
    assert.doesNotMatch(text, /geändert/)
  }
  // Ändert sich dagegen wirklich ein Text, steht genau das da.
  klaert(w, alt, d, GUSS)
  w.anwenden(runde.aendereInhalt(w.daten, d.id, { bedingungen: 'Nur im Stillstand' }, w.c, zeit()))
  assert.ok(offen(w, d).some((t) => /^Seit der Klärung.* geändert/.test(t)), offen(w, d).join(' '))
})

test('B9: Wer hervorgeholt und wieder zusammengeführt wird, bringt sein Gespräch nicht doppelt mit', () => {
  const w = betrieb()
  const alt = schreibe(w, w.a, FILTER, 2)
  w.notiz(w.b, 'Lager gefettet', { wert: 'Presse 9', art: 'handgriff', tag: 4 })
  const [neu] = w.runde(w.b, new Date(2026, 11, 5, 9))
  const [frage] = jetzt(w, neu).gespraech
  assert.ok(frage, 'ohne Frage prüft das nichts')
  sagt(w, neu, alt, 'gleich')
  fuehre(w, alt, neu)
  hole(w, neu)
  w.anwenden(runde.antworte(w.daten, w.b, neu.id, frage.id, 'Bei jedem Schichtwechsel', zeit()))
  sagt(w, neu, alt, 'gleich')
  fuehre(w, alt, neu)
  const ids = jetzt(w, alt).gespraech.map((g) => g.id)
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(jetzt(w, alt).gespraech.find((g) => g.id === frage.id).antwort, 'Bei jedem Schichtwechsel', 'Die jüngere Antwort gilt')
})

test('B10: Am Abgelegten und in der Meldung zur Karte steht, wie der gemeinsame heute heißt', () => {
  const { w, alt, neu, d } = trio()
  sagt(w, neu, alt, 'gleich'); sagt(w, neu, d, 'verwandt')
  const satz = w.karte(jetzt(w, neu), w.buero)
  fuehre(w, alt, neu)
  w.anwenden(runde.aendereInhalt(w.daten, alt.id, { titel: 'Filter an Presse 9' }, w.a, zeit()))
  assert.match(seiteVon(w, jetzt(w, neu), w.fach).text, /Abgelegt: Zusammengeführt mit „Filter an Presse 9“/)
  const { abgelegt } = nimmAn({ karte: satz.id, stand: satz.stand, ...JA, zeit: zeit().toISOString() }, w.daten)
  assert.deepEqual([abgelegt.grund, abgelegt.nach.titel], ['Zusammengeführt mit „Filter an Presse 9“', 'Filter an Presse 9'])
})
test('B10: Gleich benannte Bausteine sind im Dialog auseinanderzuhalten, mehrere Namen trennt ein Komma', () => {
  const w = betrieb()
  const alt = schreibe(w, w.a, FILTER, 2), neu = schreibe(w, w.b, FILTER, 4)
  const dritte = [[ZANGE, 6], ['Lager gefettet', 8], ['Vorschub gedrosselt', 10]].map(([text, tag]) => schreibe(w, w.c, text, tag))
  w.anwenden(runde.aendereInhalt(w.daten, dritte[0].id, { titel: alt.titel }, w.c, zeit()))
  sagt(w, neu, alt, 'gleich')
  for (const x of [...dritte, alt]) for (const y of [...dritte, alt]) if (x.erstellt > y.erstellt) sagt(w, x, y, 'verwandt')
  for (const x of dritte) sagt(w, x, neu, 'verwandt')
  for (const b of [alt, ...dritte]) gibFrei(w, b)
  for (const x of dritte) { ordne(w, x, neu, 'widerspricht'); klaert(w, x, neu, GUSS) }
  for (const b of dritte) gibFrei(w, b)
  const text = dialog(w, alt, neu)
  const gleich = (tag, wer) => `„Presse 9: Filter gereinigt“ (an Presse 9, ${tag}. Dezember, ${wer})`
  assert.ok(text.includes(`${gleich(3, 'Montage')}, ${gleich(7, 'Montage zwei')}, „Presse 9: Lager gefettet“ und „Presse 9: Vorschub gedrosselt“ sind freigegeben.`), text)
})
