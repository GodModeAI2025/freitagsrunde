// Fälle aus der dritten Prüfung. Die Satzpaare stehen in paare.test.mjs. Zu jedem Fund scheiterte ein Test an der Fassung davor.
import test from 'node:test'
import assert from 'node:assert/strict'
import { pruefe } from '../../src/kern/typen.js'
import * as runde from '../../src/kern/runde.js'
import * as stand from '../../src/kern/stand.js'
import { karteAus, nimmAn } from '../../src/kern/karte.js'
import { bedingung, leereAntwort } from '../../src/kern/entwurf.js'
import { gefahren } from '../../src/kern/hinweise.js'
import { JA, JETZT, VOLL, fertig, sagtGleich, welt } from './hilfe.mjs'

const { bestaetige, bewerte, darfAblegen, gibFrei, klaere } = stand
const jetzt = (w, b) => w.daten.baustein.get(b.id)
const wert = (w, b) => bewerte(jetzt(w, b), w.daten)
const eigen = (muster) => (e) => e.eigen === true && muster.test(e.message)
const einordnen = (w, v, art, wer) => w.aendere('verbindung', v.id, (x) => bestaetige(x, art, wer, JETZT))
function kuratiert(w, ...rest) {
  const b = fertig(w, ...rest)
  w.karte(b, w.c, JA)
  w.aendere('baustein', b.id, (x) => gibFrei(x, w.fach, w.daten, JETZT))
  return jetzt(w, b)
}
const ALT = 'Druck schwankt am Manometer. Zuerst die Steuerung neu gestartet.'

// Fund 3

function geklaert() {
  const w = welt()
  const alt = fertig(w, ALT, {}, w.b)
  w.notiz(w.a, 'Druck schwankt am Manometer. Zuerst den Bypass geprüft.')
  const [neu] = w.runde(w.a)
  w.aendere('baustein', neu.id, (x) => runde.bearbeite(x, VOLL, w.a, JETZT))
  const [v] = w.verbindungen(neu)
  einordnen(w, v, 'widerspricht', w.a)
  w.aendere('verbindung', v.id, (x) => klaere(x, 'Im Sommer die Steuerung, im Winter der Bypass.', w.a, w.daten, JETZT))
  for (const b of [alt, neu]) {
    w.karte(b, w.c, JA)
    w.aendere('baustein', b.id, (x) => gibFrei(x, w.fach, w.daten, JETZT))
  }
  return { w, alt, neu, v: w.daten.verbindung.get(v.id) }
}

test('Umordnen nennt vorher, was wegfällt, und zurück ist alles wieder da', () => {
  const { w, alt, neu, v } = geklaert()
  const beide = [neu.id, alt.id]
  assert.deepEqual(beide.map((id) => wert(w, { id }).status), ['kuratiert', 'kuratiert'])
  assert.deepEqual(stand.wegfall(v, 'verwandt', w.daten).map((b) => b.id), beide)
  assert.deepEqual(stand.wegfall(v, 'widerspricht', w.daten), [])
  einordnen(w, v, 'verwandt', w.a)
  assert.equal(w.daten.verbindung.get(v.id).klaerung.text, 'Im Sommer die Steuerung, im Winter der Bypass.')
  assert.equal(wert(w, alt).status, 'klaerung')
  einordnen(w, v, 'widerspricht', w.a)
  assert.deepEqual(beide.map((id) => wert(w, { id }).status), ['kuratiert', 'kuratiert'])
})

test('Umordnen ohne Folgen meldet nichts', () => {
  const w = welt()
  kuratiert(w, ALT, {}, w.b)
  w.notiz(w.a, 'Druck schwankt am Manometer.')
  const [b] = w.runde(w.a)
  const [v] = w.verbindungen(b)
  assert.deepEqual(stand.wegfall(einordnen(w, v, 'verwandt', w.a), 'ergaenzt', w.daten), [])
})

// Fund 4

test('„Gleich“ heißt ein Baustein nur, wenn jeder Text dasteht, und nur solange', () => {
  const w = welt()
  const alt = kuratiert(w, ALT, {}, w.b)
  w.notiz(w.a, '')
  const [b] = w.runde(w.a)
  w.anwenden(runde.antworte(w.daten, w.a, b.id, b.gespraech[0].id, null, JETZT))
  w.anwenden(runde.aendereInhalt(w.daten, b.id, (x) => runde.fuelle(x, 'ausloeser', 'Druck schwankt am Manometer.'), w.a, JETZT))
  assert.deepEqual(w.verbindungen(b).map((v) => v.vorschlag.art), ['verwandt'])
  const mit = (schritt) => w.anwenden(runde.aendereInhalt(w.daten, b.id, (x) => runde.fuelle({ ...x, schritte: [] }, 'schritte', schritt), w.a, JETZT))
  mit('Zuerst die Steuerung neu gestartet')
  assert.deepEqual(w.verbindungen(b).map((v) => v.vorschlag.art), ['verwandt'], 'drüben steht noch ein Sicherheitshinweis')
  w.anwenden(runde.aendereInhalt(w.daten, b.id, { sicherheit: alt.sicherheit }, w.a, JETZT))
  assert.deepEqual(w.verbindungen(b).map((v) => v.vorschlag.art), ['gleich'])
  mit('Zuerst den Bypass geprüft')
  assert.deepEqual(w.verbindungen(b).map((v) => v.vorschlag.art), ['widerspricht'])
})

// Fund 5

test('Ein Verbot wird nie zur Bedingung, auch wenn es hinten steht', () => {
  for (const satz of ['über 85 grad nimmer fahren', 'über 60 grad öffnen ist lebensgefährlich', 'über 60 grad öffnen. verboten!', 'über 80 grad schadet der folie', 'bei frost nix mehr einlegen', 'über 85°C fahren ist verboten, sonst schmilzt die folie', 'über 85 grad unbedingt vermeiden', 'über 85 grad ist tabu', 'über 85 grad schmilzt die folie', 'ab 60 grad ist öffnen untersagt', 'über 85 grad darf man nicht fahren']) {
    assert.equal(bedingung(satz), null, satz)
    const w = welt()
    w.notiz(w.b, satz, { art: 'grenzwert', wert: 'Trockner 2' })
    assert.equal(w.runde(w.b)[0].bedingungen, '', satz)
  }
  // Ohne „nur“ steht die Grenze im Schritt selbst, dort liest man sie im Zusammenhang.
  assert.deepEqual(['Ab 60 Grad den Lüfter zuschalten', 'Nur ab 60 Grad den Lüfter zuschalten'].map(bedingung), [null, 'Nur ab 60 Grad'])
})

// Fund 6

test('Wer an einem fremden Baustein nur etwas ändert, darf ihn nicht ablegen', () => {
  const w = welt()
  const alt = kuratiert(w, ALT, {}, w.b)
  assert.equal(darfAblegen(w.a, alt, w.daten), false)
  w.anwenden(runde.aendereInhalt(w.daten, alt.id, { titel: alt.titel + '.' }, w.a, JETZT))
  const danach = jetzt(w, alt)
  assert.ok(danach.erfasser.includes(w.a.id), 'prüfen darf sie ihn trotzdem nicht mehr')
  assert.equal(darfAblegen(w.a, danach, w.daten), false)
  assert.throws(() => stand.legeAb(danach, 'x', w.a, w.daten, JETZT), eigen(/selbst festgehalten/))
  assert.throws(() => stand.holeHervor({ ...danach, ruht: { grund: 'x', zeit: JETZT.toISOString() } }, w.a, w.daten), eigen(/selbst festgehalten/))
  for (const wer of [w.b, w.fach]) assert.ok(stand.legeAb(danach, 'Veraltet', wer, w.daten, JETZT).ruht)
})

test('Auch Zusammenführen gibt niemandem das Recht, den fremden Baustein abzulegen', () => {
  const w = welt()
  const alt = fertig(w, undefined, {}, w.b)
  const neu = fertig(w)
  sagtGleich(w, alt, neu)
  const { satz } = runde.fuehreZusammen(alt, neu, w.daten, JETZT)
  assert.deepEqual([w.b, w.a].map((p) => darfAblegen(p, satz, w.daten)), [true, false])
  assert.deepEqual(pruefe('baustein', satz), [])
})

// Fund 7

function antwortet(w, b, wer, urteil, minute) {
  const zeit = (m) => new Date(JETZT.getTime() + m * 6e4).toISOString()
  const heute = jetzt(w, b)
  w.lege('karte', { baustein: b.id, stand: stand.stand(heute, w.daten), kern: stand.kern(heute), person: wer.id, weg: 'app', verschickt: zeit(minute), antwort: { ...JA, ...urteil, uebertragen: false, einwand: null, zeit: zeit(minute + 1) } })
}

test('Wer später Ja sagt, nimmt das eigene Nein zurück', () => {
  const w = welt()
  const b = fertig(w)
  const nein = { richtig: 'nein', kommentar: 'Es fehlt, wann das gilt' }
  antwortet(w, b, w.c, nein, 0)
  assert.equal(wert(w, b).kriterien.richtig.ok, false)
  antwortet(w, b, w.c, { richtig: 'unsicher' }, 5)
  assert.equal(stand.offeneEinwaende(jetzt(w, b), w.daten).length, 1, '„Unsicher“ hebt kein Nein auf')
  antwortet(w, b, w.buero, {}, 10)
  assert.equal(stand.offeneEinwaende(jetzt(w, b), w.daten).length, 1, 'auch nicht das Ja einer anderen Person')
  antwortet(w, b, w.c, {}, 15)
  assert.equal(stand.offeneEinwaende(jetzt(w, b), w.daten).length, 0)
  assert.equal(wert(w, b).kriterien.richtig.ok, true)
  assert.equal(w.daten.karte.size, 4, 'im Verlauf bleibt alles stehen')
  antwortet(w, b, w.c, nein, 20)
  assert.equal(wert(w, b).kriterien.richtig.ok, false, 'und ein neues Nein zählt wieder')
})

test('Nach der Klärung und einer neuen Karte ist der eigene Einwand erledigt', () => {
  const w = welt()
  fertig(w, ALT, {}, w.b)
  w.notiz(w.a, 'Druck schwankt am Manometer. Zuerst den Bypass geprüft.')
  const [b] = w.runde(w.a)
  w.aendere('baustein', b.id, (x) => runde.bearbeite(x, VOLL, w.a, JETZT))
  const [v] = w.verbindungen(b)
  einordnen(w, v, 'widerspricht', w.a)
  w.karte(b, w.c, { ...JA, richtig: 'nein', kommentar: 'Es fehlt, wann das gilt' })
  w.aendere('verbindung', v.id, (x) => klaere(x, 'Im Winter der Bypass.', w.a, w.daten, JETZT))
  assert.equal(stand.offeneEinwaende(jetzt(w, b), w.daten).length, 1, 'die Klärung allein räumt nichts weg')
  const spaeter = new Date(JETZT.getTime() + 36e5)
  const { satz } = karteAus(jetzt(w, b), w.daten, { person: w.c, weg: 'app', jetzt: spaeter })
  w.aendere('karte', satz.id, () => satz)
  w.anwenden(nimmAn({ karte: satz.id, stand: satz.stand, ...JA, zeit: spaeter.toISOString() }, w.daten).aenderungen)
  assert.deepEqual(stand.offeneEinwaende(jetzt(w, b), w.daten), [])
  assert.deepEqual(Object.values(wert(w, b).kriterien).map((k) => k.ok), [true, true, true])
})

// Fund 8

test('Wer zuerst startet, erfährt vom Gegenwert der anderen', () => {
  const w = welt()
  const v4 = { art: 'handgriff', wert: 'Ventil V4' }
  w.notiz(w.a, 'deckelschrauben 80 Nm angezogen', { ...v4, tag: 21 })
  const dagegen = w.notiz(w.b, 'deckelschrauben 60 Nm angezogen, mehr reisst das gewinde aus', { ...v4, tag: 22 })
  const [stimme] = runde.briefing(w.a, w.daten, JETZT).themen[0].gegenstimmen
  assert.equal(stimme.aufnahme, dagegen.id)
  assert.match(stimme.text, /Mechatronik hat dazu etwas anderes notiert: „deckelschrauben 60 Nm/)
  const [b] = w.runde(w.a)
  assert.equal(runde.gegenstimmen(jetzt(w, b), w.daten).length, 1)
  assert.equal(wert(w, b).kriterien.widerspruchsfrei.ok, true, 'es warnt und hält nicht auf')
  // Kommt die andere Notiz dran, steht statt ihrer die Verbindung da, bis jemand einordnet.
  const [n] = w.runde(w.b)
  const [v] = w.verbindungen(n)
  assert.deepEqual(runde.gegenstimmen(jetzt(w, b), w.daten).map((g) => [g.aufnahme, g.verbindung]), [[null, v.id]])
  // Eine eingelesene Sicherung darf eine Vermutung ohne Beleg enthalten. Daran bräche sonst die Seite ab.
  const ohneBeleg = new Map(w.daten.verbindung).set(v.id, { ...v, vorschlag: { ...v.vorschlag, belege: [] } })
  assert.deepEqual(runde.gegenstimmen(jetzt(w, b), { ...w.daten, verbindung: ohneBeleg }), [])
  einordnen(w, v, 'widerspricht', w.b)
  assert.deepEqual(runde.gegenstimmen(jetzt(w, b), w.daten), [])
  assert.equal(wert(w, b).kriterien.widerspruchsfrei.ok, false)
})

test('Was nicht für Freitag bereitliegt, bleibt privat und wird nicht erwähnt', () => {
  const w = welt()
  const v4 = { art: 'handgriff', wert: 'Ventil V4' }
  w.notiz(w.a, 'deckelschrauben 80 Nm angezogen', v4)
  for (const freigabe of ['offen', 'privat']) w.notiz(w.b, 'deckelschrauben 60 Nm angezogen', { ...v4, freigabe })
  w.notiz(w.b, 'deckelschrauben 80 Nm angezogen', v4)
  assert.deepEqual(runde.briefing(w.a, w.daten, JETZT).themen[0].gegenstimmen, [])
})

// Fund 9

test('Ein Merkmal, das drüben ein Schritt ist, bricht das Zusammenführen nicht ab', () => {
  const w = welt()
  const alt = fertig(w, 'Druck schwankt am Manometer. Zuerst den Bypass geprüft.', {}, w.b)
  const [s] = alt.schritte
  w.anwenden(runde.aendereInhalt(w.daten, alt.id, { schritte: [{ ...s, woran: 'Anzeige zurückgesetzt' }] }, w.b, JETZT))
  const neu = fertig(w, 'Druck schwankt am Manometer. Zuerst den Bypass geprüft. Anzeige zurückgesetzt.')
  sagtGleich(w, alt, neu)
  const { satz } = runde.fuehreZusammen(jetzt(w, alt), neu, w.daten, JETZT)
  assert.deepEqual(satz.schritte.map((x) => [x.text, x.woran]), [['Zuerst den Bypass geprüft', 'Anzeige zurückgesetzt'], ['Anzeige zurückgesetzt', '']])
})

test('Zwei verschiedene Werte kommen auch von zwei Ventilen nicht in einen Baustein', () => {
  const w = welt()
  const alt = fertig(w, 'Deckelschrauben mit 80 Nm angezogen', {}, w.b)
  w.notiz(w.a, 'Deckelschrauben mit 60 Nm angezogen', { wert: 'Pumpe B4' })
  const [neu] = w.runde(w.a)
  assert.throws(() => runde.fuehreZusammen(alt, neu, w.daten, JETZT), eigen(/beide Sätze gleich lauten: „Deckelschrauben mit 60 Nm angezogen“/))
})

test('Meldungen des Kerns sind als eigene zu erkennen', () => {
  const w = welt()
  const b = fertig(w)
  for (const [tue, muster] of [
    [() => runde.fuehreZusammen({ ...b, ruht: { grund: 'x', zeit: JETZT.toISOString() } }, b, w.daten), /abgelegt/],
    [() => runde.antworte(w.daten, w.b, b.id, 'x', 'y', JETZT), /mit erfasst/],
    [() => runde.bearbeite(b, { fremd: 1 }, w.a), /nicht ändern/],
    [() => gibFrei(b, w.fach, w.daten), /./],
  ]) assert.throws(tue, eigen(muster))
})

// Fund 11

test('Gedreht wird am Regler oder am Bogen, heiß ist nur eines davon', () => {
  const heiss = (t) => gefahren(t).some((g) => g.art === 'heiss')
  for (const t of ['heizung auf 90 grad gedreht, danach folie eingelegt', 'regler auf 90 grad gedreht', 'thermostat auf 70 grad gedreht', 'ofen auf 200 grad hochgedreht', 'temperatur auf 80 grad runtergedreht', 'auf 90 grad gedreht']) assert.ok(heiss(t), t)
  for (const t of ['bogen 90 grad gedreht', 'um 180 grad gewendet', 'teil um 90 grad gekippt', 'die teile heißen anders', 'blech auf 90 grad gekantet']) assert.ok(!heiss(t), t)
})

// Fund 12

test('„Weiß ich grad nicht“ füllt keine Lücke, „nicht nötig“ heißt „Keine nötig“', () => {
  const w = welt()
  w.notiz(w.a, 'Druck schwankt. Zuerst den Bypass geprüft.')
  const [b] = w.runde(w.a)
  for (const t of ['weiß ich grad nicht', 'weiss net', 'nein, nichts', '?', 'leider keine Ahnung', 'woiß i ned', 'k.A.']) {
    assert.ok(leereAntwort(t), t)
    for (const feld of ['hilfsmittel', 'sicherheit', 'schritte']) assert.equal(runde.fuelle(b, feld, t), null, `${feld}: ${t}`)
  }
  for (const t of ['nicht nötig', 'braucht man nicht', 'Ist nicht nötig.', 'nix, braucht man net']) {
    for (const feld of ['hilfsmittel', 'sicherheit']) assert.deepEqual(runde.fuelle(b, feld, t), { [feld]: { keine: true, liste: [] } }, `${feld}: ${t}`)
    assert.equal(runde.fuelle(b, 'schritte', t), null)
  }
  // Steht schon etwas da, nimmt „nicht nötig“ es nicht weg.
  assert.equal(runde.fuelle({ ...b, sicherheit: { keine: false, liste: ['Brille'] } }, 'sicherheit', 'nicht nötig'), null)
  for (const t of ['Nicht ohne Handschuhe', 'Weißes Fett', 'Nichts anfassen', 'Leiter nicht nötig, Tritt reicht']) assert.ok(!leereAntwort(t), t)
})

test('Auch im Gespräch heißt „braucht man nicht“ „Keine nötig“', () => {
  const w = welt()
  w.notiz(w.a, 'Druck schwankt. Zuerst den Bypass geprüft.')
  const [b] = w.runde(w.a)
  const g = { ...b.gespraech[0], id: 'e'.repeat(32), feld: 'hilfsmittel' }
  const danach = runde.beantworte({ ...b, gespraech: [g] }, g, 'braucht man nicht', JETZT)
  assert.deepEqual(danach.hilfsmittel, { keine: true, liste: [] })
})

// Fund 14

test('Was nicht in einen Baustein passt, lässt sich getrennt vom Rest abfragen', () => {
  const w = welt()
  const lang = w.notiz(w.a, Array.from({ length: 330 }, (_, i) => `Hahn ${i}`).join('. '), { art: 'handgriff' })
  w.notiz(w.a, 'Kette rasselt. Den Spanner nachgestellt.', { wert: 'Förderer 9' })
  const v = runde.briefing(w.a, w.daten, JETZT)
  assert.equal(v.zuGross.length, 1)
  assert.deepEqual(runde.zuGross(w.daten, w.a, JETZT), v.zuGross)
  w.runde(w.a)
  assert.deepEqual(runde.zuGross(w.daten, w.a, JETZT).map((t) => t.aufnahmen.map((a) => a.id)), [[lang.id]])
  assert.deepEqual(runde.briefing(w.a, w.daten, JETZT).rest, [])
})

// Unsicherer Widerspruch

test('Ohne gemeinsames Ding behauptet der Azubi keinen Widerspruch', () => {
  for (const [alt, neu] of [['drehzahl runtergedreht', 'verlängert'], ['nie allein ins silo', 'kurz rein geht auch allein'], ['chlor und säure nie zusammen', 'säure unten ins regal']]) {
    const w = welt()
    fertig(w, alt, {}, w.b)
    w.notiz(w.a, neu, { art: 'handgriff' })
    for (const v of w.verbindungen(w.runde(w.a)[0])) assert.ok(v.vorschlag.art !== 'widerspricht' || v.vorschlag.unsicher, neu)
  }
})

test('Was drüben wörtlich steht, wird nicht als Zugabe genannt', () => {
  const w = welt()
  const text = 'max 3 t. last mit vier gurten anschlagen'
  w.notiz(w.a, text, { art: 'sicherheit' })
  w.runde(w.a)
  w.notiz(w.b, text, { art: 'sicherheit' })
  assert.deepEqual(w.verbindungen(w.runde(w.b)[0]).map((v) => v.vorschlag.art), ['verwandt'])
})

test('Ist der Azubi unsicher, fragt er mit dem Einordnen und nicht noch einmal im Gespräch', () => {
  const w = welt()
  fertig(w, 'Nach dem Wechsel Deckelschrauben mit 80 Nm angezogen', {}, w.b)
  w.notiz(w.a, 'Bei der Wartung Deckelschrauben mit 60 Nm angezogen')
  const [b] = w.runde(w.a)
  const [v] = w.verbindungen(b)
  assert.deepEqual([v.vorschlag.art, v.vorschlag.unsicher], ['widerspricht', true])
  assert.ok(!b.gespraech.some((g) => g.bezug.verbindung === v.id))
  assert.deepEqual(pruefe('verbindung', v), [])
  const { unsicher, ...frueher } = v.vorschlag
  assert.deepEqual(pruefe('verbindung', { ...v, vorschlag: frueher }), [])
  assert.equal(pruefe('verbindung', { ...v, vorschlag: { ...frueher, unsicher: false } }).length, 1)
})

test('„Zwei verschiedene Fälle“ gilt für die Texte, die dabei zu sehen waren', () => {
  const w = welt()
  fertig(w, 'Deckelschrauben bei Stahl mit 80 Nm angezogen', {}, w.b)
  w.notiz(w.a, 'Deckelschrauben bei Guss mit 60 Nm angezogen')
  const [b] = w.runde(w.a)
  const [v] = w.verbindungen(b)
  einordnen(w, v, 'verwandt', w.a)
  const aendere = (werte) => w.anwenden(runde.aendereInhalt(w.daten, b.id, werte, w.a, JETZT))
  const gilt = () => stand.einordnung(w.daten.verbindung.get(v.id), w.daten)
  assert.equal(gilt(), 'verwandt')
  aendere({ titel: 'Deckel am Guss' })
  assert.equal(gilt(), null, 'auch der Titel stand dabei')
  einordnen(w, v, 'verwandt', w.a)
  aendere((x) => runde.fuelle(x, 'schritte', 'Deckelschrauben nie anziehen'))
  assert.equal(gilt(), null)
  assert.equal(w.daten.verbindung.get(v.id).vorschlag.art, 'widerspricht')
})
