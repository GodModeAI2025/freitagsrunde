// Fälle aus der Nachprüfung. Jeder scheiterte an der Fassung davor.
import test from 'node:test'
import assert from 'node:assert/strict'
import { ARTEN, leer, pruefe, wendeAn } from '../../src/kern/typen.js'
import * as runde from '../../src/kern/runde.js'
import * as stand from '../../src/kern/stand.js'
import * as karte from '../../src/kern/karte.js'
import * as sicherung from '../../src/kern/sicherung.js'
import { bedingung, inhalt, ordne } from '../../src/kern/entwurf.js'
import { gefahren } from '../../src/kern/hinweise.js'
import { JA, JETZT, VOLL, fertig, sagtGleich, welt } from './hilfe.mjs'

const { bestaetige, bewerte, gibFrei, kern, klaere, wendeEinwandAb } = stand
const jetzt = (w, b) => w.daten.baustein.get(b.id)
const wert = (w, b) => bewerte(jetzt(w, b), w.daten)
const arten = (w, b) => w.verbindungen(b).map((v) => v.vorschlag.art)
const frei = (w, b, wer = w.fach) => w.aendere('baustein', b.id, (x) => gibFrei(x, wer, w.daten, JETZT))
function kuratiert(w, ...rest) {
  const b = fertig(w, ...rest)
  w.karte(b, w.c, JA)
  frei(w, b)
  return jetzt(w, b)
}
const ALT = 'Druck schwankt am Manometer. Zuerst die Steuerung neu gestartet.'

// Verglichen wird nach jeder Änderung am Inhalt

test('Ein Widerspruch fällt auch auf, wenn der Inhalt erst als Antwort kommt', () => {
  const w = welt()
  kuratiert(w, ALT, {}, w.b)
  w.notiz(w.a, 'Zuerst den Bypass geprüft.', { art: 'handgriff' })
  const [b] = w.runde(w.a)
  assert.ok(!arten(w, b).includes('widerspricht'))
  const g = b.gespraech.find((x) => x.feld === 'ausloeser')
  w.anwenden(runde.antworte(w.daten, w.a, b.id, g.id, 'Druck schwankt am Manometer.', JETZT))
  assert.deepEqual(arten(w, b), ['widerspricht'])
  assert.equal(wert(w, b).kriterien.widerspruchsfrei.ok, false)
})

test('Ein Widerspruch fällt auch auf, wenn der Inhalt über Lücken oder Bearbeiten kommt', () => {
  const w = welt()
  const alt = kuratiert(w, ALT, {}, w.b)
  w.notiz(w.a, '')
  const [b] = w.runde(w.a)
  w.anwenden(runde.antworte(w.daten, w.a, b.id, b.gespraech[0].id, null, JETZT))
  w.anwenden(runde.aendereInhalt(w.daten, b.id, (x) => runde.fuelle(x, 'ausloeser', 'Druck schwankt am Manometer.'), w.a, JETZT))
  w.anwenden(runde.aendereInhalt(w.daten, b.id, (x) => runde.fuelle(x, 'schritte', 'Zuerst den Bypass geprüft.'), w.a, JETZT))
  const v = w.verbindungen(b).find((x) => x.alt === alt.id)
  assert.equal(v?.vorschlag.art, 'widerspricht')
  assert.equal(wert(w, alt).status, 'kuratiert', 'ein bloßer Vorschlag stuft den alten nicht herab')
})

test('Taucht der Widerspruch erst nach dem Einordnen auf, wird noch einmal gefragt', () => {
  const w = welt()
  kuratiert(w, ALT, {}, w.b)
  w.notiz(w.a, 'Druck schwankt am Manometer.')
  const [b] = w.runde(w.a)
  const [v] = w.verbindungen(b)
  w.aendere('verbindung', v.id, (x) => bestaetige(x, 'verwandt', w.a, JETZT))
  w.anwenden(runde.aendereInhalt(w.daten, b.id, { ...VOLL, schritte: [{ id: 'a'.repeat(32), text: 'Zuerst den Bypass geprüft', woran: '' }] }, w.a, JETZT))
  const danach = w.daten.verbindung.get(v.id)
  assert.deepEqual([danach.vorschlag.art, stand.einordnung(danach, w.daten), w.daten.verbindung.size], ['widerspricht', null, 1])
  // Wer den alten Baustein ändert, muss einordnen, nicht die Gegenseite.
  w.aendere('verbindung', v.id, (x) => bestaetige(x, 'widerspricht', w.a, JETZT))
  w.anwenden(runde.aendereInhalt(w.daten, b.id, { stolperstellen: 'Der Hahn klemmt' }, w.a, JETZT))
  assert.equal(stand.einordnung(w.daten.verbindung.get(v.id), w.daten), 'widerspricht', 'Entschiedenes bleibt entschieden')
})

// Ein Nein verschwindet nicht von selbst

function mitNein() {
  const w = welt()
  const alt = kuratiert(w, 'Druck schwankt. Zuerst den Bypass geprüft.')
  const neuer = fertig(w, 'Druck schwankt. Zuerst den Bypass geprüft.', {}, w.b)
  const k = w.karte(neuer, w.buero, { ...JA, richtig: 'nein', kommentar: 'Das ist gefährlich falsch' })
  return { w, alt, neuer, k }
}

test('Zusammenführen geht nicht, solange an einem der beiden ein Einwand offen ist', () => {
  const { w, alt, neuer, k } = mitNein()
  assert.throws(() => runde.fuehreZusammen(alt, jetzt(w, neuer), w.daten, JETZT), /Einwand/)
  assert.throws(() => runde.fuehreZusammen(jetzt(w, neuer), alt, w.daten, JETZT), /Einwand/)
  w.aendere('karte', k.id, (x) => wendeEinwandAb(x, 'Betrifft nur die alte Ausführung.', w.fach, w.daten, JETZT))
  sagtGleich(w, alt, neuer)
  assert.ok(runde.fuehreZusammen(alt, jetzt(w, neuer), w.daten, JETZT).satz)
})

test('Eine Antwort zu einem abgelegten Baustein sagt, dass er abgelegt ist und wo es weitergeht', () => {
  const w = welt()
  const alt = fertig(w)
  const neuer = fertig(w, 'Druck schwankt. Zuerst den Bypass geprüft.', {}, w.b)
  const k = w.karte(neuer, w.c)
  const v = w.verbindungen(neuer)[0]
  w.aendere('verbindung', v.id, (x) => bestaetige(x, 'gleich', w.b, JETZT))
  w.anwenden(runde.fuehreZusammen(jetzt(w, alt), jetzt(w, neuer), w.daten, JETZT).aenderungen)
  const e = karte.nimmAn({ karte: k.id, stand: k.stand, ...JA, richtig: 'nein', zeit: JETZT.toISOString() }, w.daten)
  assert.equal(e.ok, true)
  assert.match(e.abgelegt.grund, /Zusammengeführt/)
  assert.equal(e.abgelegt.nach.id, alt.id)
})

test('Ein Nein bleibt offen, wenn nur eine Klärung dazukommt oder eine Einordnung wechselt', () => {
  const w = welt()
  const alt = kuratiert(w, ALT)
  w.notiz(w.b, 'Druck schwankt am Manometer. Zuerst den Bypass geprüft.', { tag: 23 })
  const [neuer] = w.runde(w.b)
  const [v] = w.verbindungen(neuer)
  w.aendere('baustein', neuer.id, (x) => runde.bearbeite(x, VOLL, w.b, JETZT))
  w.aendere('verbindung', v.id, (x) => bestaetige(x, 'widerspricht', w.b, JETZT))
  const k = w.karte(neuer, w.c, { ...JA, richtig: 'nein', kommentar: 'Neustart ist gefährlich' })
  const vorher = kern(jetzt(w, neuer))
  w.aendere('verbindung', v.id, (x) => klaere(x, 'Neustart nur im Sommer.', w.b, w.daten, JETZT))
  assert.equal(kern(jetzt(w, neuer)), vorher)
  const offen = () => wert(w, neuer).kriterien.richtig.offen.map((o) => o.wohin.id)
  assert.ok(offen().includes(k.id), 'nach der Klärung')
  w.karte(neuer, w.a, JA)
  assert.throws(() => frei(w, neuer))
  w.aendere('verbindung', v.id, (x) => bestaetige(x, 'verwandt', w.b, JETZT))
  assert.ok(offen().includes(k.id), 'nach der anderen Einordnung')
  w.aendere('karte', k.id, (x) => wendeEinwandAb(x, 'Gilt nur für den alten Antrieb.', w.fach, w.daten, JETZT))
  assert.ok(!offen().includes(k.id))
  assert.equal(wert(w, alt).status, 'kuratiert')
})

test('Kommt das Nein erst nach der Klärung herein, zählt es und wird nicht als veraltet gemeldet', () => {
  const w = welt()
  kuratiert(w, ALT)
  w.notiz(w.b, 'Druck schwankt am Manometer. Zuerst den Bypass geprüft.', { tag: 23 })
  const [neuer] = w.runde(w.b)
  const [v] = w.verbindungen(neuer)
  w.aendere('verbindung', v.id, (x) => bestaetige(x, 'widerspricht', w.b, JETZT))
  const k = w.karte(neuer, w.c)
  w.aendere('verbindung', v.id, (x) => klaere(x, 'Neustart nur im Sommer.', w.b, w.daten, JETZT))
  const antwort = (mehr) => ({ karte: k.id, stand: k.stand, ...JA, ...mehr, zeit: JETZT.toISOString() })
  assert.equal(karte.nimmAn(antwort({}), w.daten).veraltet, true)
  const e = karte.nimmAn(antwort({ passt: 'nein' }), w.daten)
  assert.equal(e.veraltet, false)
  w.anwenden(e.aenderungen)
  assert.ok(wert(w, neuer).kriterien.widerspruchsfrei.offen.some((o) => o.wohin.id === k.id))
})

// Ablegen, Einordnen, Zusammenführen

test('Ablegen und Hervorholen dürfen nur Erfassende und Fachverantwortung', () => {
  const w = welt()
  const b = fertig(w)
  assert.throws(() => stand.legeAb(b, 'x', w.b, w.daten, JETZT), /festgehalten/)
  assert.throws(() => stand.legeAb(b, ' ', w.a, w.daten, JETZT), /warum/)
  for (const wer of [w.a, w.fach]) assert.equal(stand.legeAb(b, 'Veraltet', wer, w.daten, JETZT).ruht.grund, 'Veraltet')
  const ruht = stand.legeAb(b, 'Veraltet', w.a, w.daten, JETZT)
  assert.throws(() => stand.holeHervor(ruht, w.b, w.daten), /festgehalten/)
  assert.equal(stand.holeHervor(ruht, w.a, w.daten).ruht, null)
})

test('Einordnen dürfen beide Seiten und die Fachverantwortung', () => {
  const w = welt()
  fertig(w, ALT, {}, w.b)
  w.notiz(w.a, 'Druck schwankt am Manometer. Zuerst den Bypass geprüft.')
  const [b] = w.runde(w.a)
  const [v] = w.verbindungen(b)
  assert.deepEqual([w.a, w.b, w.fach, w.c].map((p) => stand.darfEinordnen(p, v, w.daten)), [true, true, true, false])
  assert.equal(stand.darfEinordnen({ ...w.a, aktiv: false }, v, w.daten), false)
})

test('Zusammenführen: ein uneingeordneter Vorschlag stuft den alten Baustein nicht herab', () => {
  const w = welt()
  const alt = kuratiert(w, 'Druck schwankt. Zuerst den Bypass geprüft.')
  const dritter = fertig(w, 'Druck schwankt. Zuerst die Steuerung neu gestartet.', {}, w.b)
  w.notiz(w.a, 'Druck schwankt. Zuerst den Bypass geprüft.', { tag: 23 })
  const [neuer] = w.runde(w.a)
  assert.ok(w.verbindungen(neuer).some((v) => v.alt === dritter.id && !v.bestaetigt))
  for (const v of w.daten.verbindung.values()) if (v.alt === alt.id) w.aendere('verbindung', v.id, (x) => bestaetige(x, v.neu === neuer.id ? 'gleich' : 'verwandt', w.a, JETZT))
  assert.equal(wert(w, alt).status, 'kuratiert')
  const { zugaben, aenderungen } = runde.fuehreZusammen(alt, neuer, w.daten, JETZT)
  assert.deepEqual(zugaben, [])
  w.anwenden(aenderungen)
  assert.equal(wert(w, alt).status, 'kuratiert')
})

test('Zusammenführen behält ein abweichendes Merkmal und nennt es als Zugabe', () => {
  const w = welt()
  const schritt = (woran) => ({ schritte: [{ id: 'b'.repeat(32), text: 'Den Bypass geprüft', woran }] })
  const alt = fertig(w, undefined, schritt('Das Rohr ist handwarm'))
  const neuer = fertig(w, undefined, schritt('Der Zeiger pendelt langsam'), w.b)
  sagtGleich(w, alt, neuer)
  const { satz, zugaben } = runde.fuehreZusammen(alt, neuer, w.daten, JETZT)
  assert.equal(satz.schritte[0].woran, 'Das Rohr ist handwarm\nDer Zeiger pendelt langsam')
  assert.deepEqual(zugaben, [{ feld: 'schritte', text: 'Der Zeiger pendelt langsam', art: 'angehaengt' }])
})

test('Mit einem abgelegten Baustein wird nichts zusammengeführt', () => {
  const w = welt()
  const alt = fertig(w)
  const neuer = fertig(w, undefined, {}, w.b)
  assert.throws(() => runde.fuehreZusammen({ ...alt, ruht: { grund: 'x', zeit: JETZT.toISOString() } }, neuer, w.daten), /abgelegt/)
})

// Fachverantwortung und gefälschte Sicherungen

test('Wer Fachverantwortung abgibt, nimmt frühere Freigaben und Klärungen nicht mit', () => {
  const w = welt()
  const b = fertig(w, undefined, { kritisch: true })
  w.karte(b, w.c, JA)
  const k = w.karte(b, w.b, { ...JA, passt: 'nein' })
  w.aendere('karte', k.id, (x) => wendeEinwandAb(x, 'Betrifft eine andere Pumpe.', w.fach, w.daten, JETZT))
  frei(w, b)
  assert.equal(wert(w, b).status, 'kuratiert')
  const spaeter = new Date(+JETZT + 36e5)
  const ex = w.aendere('person', w.fach.id, (x) => stand.aenderePerson(x, { fachverantwortung: false }, spaeter))
  assert.deepEqual(pruefe('person', ex), [])
  assert.equal(wert(w, b).status, 'kuratiert')
  // Danach gegeben, gilt sie nicht.
  w.aendere('baustein', b.id, (x) => ({ ...x, freigabe: { ...x.freigabe, zeit: new Date(+spaeter + 1).toISOString() } }))
  assert.equal(wert(w, b).status, 'klaerung')
})

test('Sätze von früher ohne die neuen Felder bleiben lesbar', () => {
  const w = welt()
  const k = w.karte(fertig(w), w.c)
  const { fachBis, ...person } = w.a
  const { kern: _, ...alteKarte } = k
  assert.deepEqual([pruefe('person', person), pruefe('karte', alteKarte)], [[], []])
})

test('Eine gefälschte Klärung zählt nicht', async () => {
  const w = welt()
  const alt = kuratiert(w, ALT)
  const b = fertig(w, 'Druck schwankt am Manometer. Zuerst den Bypass geprüft.', {}, w.b)
  w.karte(b, w.c, JA)
  const k = w.karte(b, w.buero, { ...JA, richtig: 'nein' })
  const v = w.verbindungen(b).find((x) => x.alt === alt.id)
  w.aendere('karte', k.id, (x) => wendeEinwandAb(x, 'Geklärt', w.fach, w.daten, JETZT))
  frei(w, b)
  assert.equal(wert(w, b).status, 'kuratiert')
  const text = await sicherung.packe(w.daten, JETZT)
  const mit = (wie) => { const o = JSON.parse(text); wie(o.daten); return sicherung.lies(JSON.stringify(o)) }
  for (const wer of [w.b, w.buero, w.c]) {
    const e = mit((d) => { d.karte.find((x) => x.id === k.id).antwort.einwand.person = wer.id })
    assert.equal(bewerte(e.daten.baustein.get(b.id), e.daten).status, 'klaerung', wer.name)
    assert.equal(e.hinweise.length, 1)
  }
  const e = mit((d) => {
    const x = d.verbindung.find((y) => y.id === v.id)
    x.bestaetigt.art = 'widerspricht'
    x.klaerung = { text: 'Egal', person: w.c.id, zeit: JETZT.toISOString(), kernNeu: kern(jetzt(w, b)), kernAlt: kern(alt) }
  })
  assert.equal(bewerte(e.daten.baustein.get(b.id), e.daten).kriterien.widerspruchsfrei.ok, false)
  const leerer = mit((d) => { d.baustein.find((x) => x.id === b.id).erfasser = [] })
  assert.equal(leerer.ok, false)
  assert.match(leerer.fehler[0], /festgehalten/)
})

// Lange Notizen

const wort = (n) => Array.from({ length: n }, (_, i) => `wort${i}`).join(' ')
test('Keine erlaubte Notiz sperrt die Runde, gleich welcher Art', () => {
  const faelle = [
    ...ARTEN.map((a) => [a.id, wort(500).slice(0, 4000)]), ['handgriff', 'x'.repeat(4000)],
    ['handgriff', Array.from({ length: 70 }, (_, i) => `Den Hahn ${i} geprüft`).join('. ')], ['sicherheit', Array.from({ length: 45 }, (_, i) => `Schutzbrille ${i} tragen`).join('. ')],
    ['stoerung', 'Zuerst den Bypass ' + wort(300) + ' geprüft'], ['stoerung', `nur bei Frost ${wort(200)}`], ['handgriff', 'Donaudampfschifffahrt'.repeat(20) + ' geprüft'],
  ]
  for (const [art, text] of faelle) {
    const w = welt()
    fertig(w, text.slice(0, 900), {}, w.c)
    w.notiz(w.a, text, { art, wert: 'Pumpe B3' })
    w.notiz(w.a, 'Kette rasselt. Den Spanner nachgestellt.', { wert: 'Förderer 9', tag: 23 })
    assert.equal(w.runde(w.a).length, 2, `${art}: ${text.slice(0, 30)}`)
    for (const b of w.daten.baustein.values()) for (const s of inhalt(b)) assert.ok(s.text.length <= 1000)
  }
  const w = welt()
  w.notiz(w.a, 'Druck schwankt', { wert: 'A'.repeat(120) })
  assert.equal(w.runde(w.a).length, 1, 'langer Anker')
})

test('Ein Thema, das trotzdem nicht passt, bleibt allein zurück und wird genannt', () => {
  const w = welt()
  // Fünf lange Notizen kurz nacheinander am selben Ort gehören zusammen und ergeben zu viel Text.
  const lang = (c) => Array.from({ length: 400 }, (_, i) => `${c}${'bcdfghklmn'[i % 10]}${'aeiou'[Math.floor(i / 10) % 5]}${'prstvwzx'[Math.floor(i / 50)]}`).join(' ')
  for (let i = 0; i < 5; i++) w.notiz(w.a, `Druck schwankt ${lang('abcde'[i])}`, { tag: 21, art: i % 2 ? 'hindernis' : 'stoerung', zeitpunkt: new Date(2026, 11, 21, 8, i * 5).toISOString() })
  w.notiz(w.a, 'Kette rasselt', { wert: 'Förderer 9' })
  const v = runde.briefing(w.a, w.daten, JETZT)
  assert.deepEqual([v.themen.length, v.zuGross.length], [1, 1])
  assert.match(v.zuGross[0].titel, /Druck schwankt/)
  assert.equal(w.runde(w.a).length, 1)
})

test('Fehlertexte nennen das Feld in Alltagssprache', () => {
  const w = welt()
  const b = fertig(w)
  assert.throws(() => runde.bearbeite(b, { schritte: [{ id: 'a'.repeat(32), text: 'x'.repeat(1001), woran: '' }] }, w.a), /^Error: „Schritte“, Eintrag 1, ist länger als 1000 Zeichen/)
})

test('Der Titel kommt vom Zustand, nicht vom Ende hinter dem Pfeil', () => {
  const w = welt()
  w.notiz(w.b, 'abschlusswiderstand stand auf on mitten in der linie -> aus, bus läuft', { art: 'loesung', wert: 'SPS Linie 2' })
  const [b] = w.runde(w.b)
  assert.equal(b.titel, 'SPS Linie 2: abschlusswiderstand stand auf on mitten in der linie')
  assert.deepEqual(b.schritte.map((s) => s.text), ['aus, bus läuft'])
  // Mehrere Pfeile reihen Schritte auf.
  assert.deepEqual(ordne('Deckel abgenommen -> Filter getauscht -> Dichtung geprüft', 'handgriff', 'monteur').map((f) => f.feld), ['schritte', 'schritte', 'schritte'])
})

// Leere Antworten

test('„Weiß nicht“ füllt weder eine Lücke noch klärt es einen Widerspruch', () => {
  const w = welt()
  fertig(w, ALT, {}, w.b)
  w.notiz(w.a, 'Druck schwankt am Manometer. Zuerst den Bypass geprüft.')
  const [b] = w.runde(w.a)
  for (const feld of ['hilfsmittel', 'sicherheit', 'ausloeser', 'schritte', 'anker']) for (const t of ['weiß nicht', 'Keine Ahnung.', 'nein']) assert.equal(runde.fuelle(b, feld, t), null, `${feld}: ${t}`)
  assert.deepEqual(runde.fuelle(b, 'hilfsmittel', 'Lampe. Ratsche'), { hilfsmittel: { keine: false, liste: ['Lampe', 'Ratsche'] } })
  const v = bestaetige(w.verbindungen(b)[0], 'widerspricht', w.a, JETZT)
  assert.throws(() => klaere(v, 'weiß nicht', w.a, w.daten), /wann welcher Weg/)
})

// Bedingungen

test('Eine Verneinung wird nie zur Bedingung', () => {
  for (const [satz, soll] of [
    ['folie nie über 85°C fahren sonst schmilzt sie', null], ['über 85 Grad nie fahren', null], ['nicht unter 10 °C lagern', null], ['auf keinen Fall ab 60 Grad öffnen', null],
    ['deckel geht nur ab wenn man die 2 schrauben hinten zuerst löst, sonst verkantet', null], ['geht nur auf wenn man drückt', null],
    ['unterschrift nur bis 6000 euro weglassen', 'nur bis 6000 euro'], ['Nur bei Frost zuerst die Heizung prüfen', 'Nur bei Frost'], ['Läuft nicht an, nur bei Frost', 'nur bei Frost'], ['Schlüssel gibt es beim Empfang nur bis 16 Uhr', 'nur bis 16 Uhr'],
    ['Ab 60 Grad den Lüfter zuschalten', null],
  ]) assert.equal(bedingung(satz), soll, satz)
  const w = welt()
  w.notiz(w.b, 'folie nie über 85°C fahren sonst schmilzt sie', { art: 'grenzwert', wert: 'Trockner 2' })
  const [b] = w.runde(w.b)
  assert.equal(b.bedingungen, '')
  assert.ok(inhalt(b).some((s) => s.text === 'folie nie über 85°C fahren sonst schmilzt sie'))
  assert.ok(!ordne('war schon 2x', 'besonderheit', 'aussendienst').some((f) => f.feld === 'bedingungen'))
})

// Widerspruch in derselben Woche

test('Was sich in derselben Woche widerspricht, wird nicht ein Baustein', () => {
  for (const [eins, zwei, art] of [
    ['deckelschrauben 80 Nm angezogen', 'deckelschrauben 60 Nm angezogen, mehr reisst das gewinde aus', 'handgriff'],
    ['zuerst steuerung neu gestartet', 'steuerung nie neu starten, zuerst bypass prüfen', 'loesung'],
    ['Druck schwankt am Manometer. Zuerst den Bypass geprüft.', 'Druck schwankt am Manometer. Zuerst die Steuerung neu gestartet.', 'stoerung'],
  ]) {
    // Zwei Leute: Beim zweiten steht der erste schon im Bestand.
    const w = welt()
    w.notiz(w.a, eins, { art, tag: 21, wert: 'Ventil V4' })
    w.notiz(w.b, zwei, { art, tag: 22, wert: 'Ventil V4' })
    const [x] = w.runde(w.a)
    assert.equal(x.aufnahmen.length, 1, eins)
    const [y] = w.runde(w.b)
    assert.deepEqual(w.verbindungen(y).map((v) => [v.alt, v.vorschlag.art]), [[x.id, 'widerspricht']], eins)
    assert.equal(wert(w, y).kriterien.widerspruchsfrei.ok, false)
    // Eine Person: beide in derselben Runde, schon verbunden.
    const s = welt()
    s.notiz(s.a, eins, { art, tag: 21, wert: 'Ventil V4' })
    s.notiz(s.a, zwei, { art, tag: 22, wert: 'Ventil V4' })
    const neue = s.runde(s.a)
    assert.equal(neue.length, 2, eins)
    const v = [...s.daten.verbindung.values()]
    assert.deepEqual([v.length, v[0].vorschlag.art], [1, 'widerspricht'])
    const g = s.daten.baustein.get(v[0].neu).gespraech.find((q) => q.bezug.verbindung === v[0].id)
    assert.ok(g, 'und es wird danach gefragt')
  }
})

test('Passt nur einer von zwei verbundenen Bausteinen in die Runde, zeigt keine Verbindung ins Leere', () => {
  const w = welt()
  for (let i = 1; i <= 9; i++) {
    w.notiz(w.a, `deckelschrauben ${10 * i} Nm angezogen`, { art: 'handgriff', wert: `Ventil V${i}`, tag: 21 })
    w.notiz(w.a, `deckelschrauben ${10 * i + 5} Nm angezogen`, { art: 'handgriff', wert: `Ventil V${i}`, tag: 22 })
  }
  for (let i = 0; i < 9 && w.runde(w.a).length; i++) for (const v of w.daten.verbindung.values()) assert.ok(w.daten.baustein.has(v.neu) && w.daten.baustein.has(v.alt))
  assert.equal(w.daten.baustein.size, 18)
  assert.equal([...w.daten.verbindung.values()].filter((v) => v.vorschlag.art === 'widerspricht').length, 9)
})

// Zeit und Fragen

test('Die Vorschau zählt alles mit, was im Gespräch kommt', () => {
  const w = welt()
  w.notiz(w.a, 'Druck schwankt. Den Bypass geprüft.')
  const v = runde.briefing(w.a, w.daten, JETZT)
  const [b] = w.runde(w.a)
  assert.equal(v.fragen, b.gespraech.length + 1, 'Werkzeug, Sicherheit und Einstufung sind eine Station')
  assert.equal(v.tipps, 1, 'und jemand muss die Karte bekommen')
  assert.ok(v.minuten * 60 >= v.fragen * 30)
})

test('Dazugekommen ist nur, was nach dem Start freigegeben wurde', () => {
  const w = welt()
  for (let i = 1; i <= 12; i++) w.notiz(w.a, `Lager pfeift ${i}. Zuerst den Regler geprüft.`, { wert: `Anlage ${i}`, stunde: 6 + i })
  const beginn = new Date(+JETZT + 1000)
  w.runde(w.a, beginn)
  const rest = [...w.daten.aufnahme.values()].filter((a) => !a.baustein).length
  assert.ok(rest > 0)
  assert.deepEqual(runde.starte(w.daten, w.a, new Date(+JETZT + 9e6), beginn.toISOString()), [], 'der Rest kommt nicht über „Mit aufnehmen“')
  const zeit = new Date(+JETZT + 8e6).toISOString()
  w.notiz(w.a, 'Lampe flackert', { wert: 'Halle 4', zeitpunkt: zeit, erstellt: zeit, geaendert: zeit })
  w.anwenden(runde.starte(w.daten, w.a, new Date(+JETZT + 9e6), beginn.toISOString()))
  assert.equal([...w.daten.aufnahme.values()].filter((a) => !a.baustein).length, rest)
})

test('Zitiert wird ein Satz nur in der ersten Frage dazu, die letzte wird nicht versprochen', () => {
  const w = welt()
  w.notiz(w.a, 'bogen am rohr hinter der halterung um 90 grad gedreht, dann passt die schelle wieder drauf', { art: 'handgriff' })
  const [b] = w.runde(w.a)
  const gesehen = new Set()
  assert.ok(b.gespraech.length > 1)
  for (const g of b.gespraech) {
    assert.doesNotMatch(g.frage, /letzte Frage/)
    assert.match(g.frage, /Dienstag/)
    if (gesehen.has(g.bezug.satz)) assert.ok(!g.frage.includes(g.bezug.satz), g.frage)
    gesehen.add(g.bezug.satz)
  }
})

test('Die Art heißt in der Frage wie auf der Taste, heute heißt heute', () => {
  const w = welt()
  w.notiz(w.buero, '', { art: 'rueckfrage', typ: 'kunde', wert: 'Demokunde 03', tag: 25, stunde: 8 })
  const [b] = w.runde(w.buero)
  assert.match(b.gespraech[0].frage, /^Heute um 8:00 Uhr hast du bei Demokunde 03 „Rückfrage“ getippt/)
  const v = welt()
  v.notiz(v.b, 'Druck schwankt. Zuerst den Bypass geprüft.', { tag: 24 })
  v.runde(v.b)
  v.notiz(v.a, 'Druck schwankt. Zuerst den Bypass geprüft.')
  const [n] = v.runde(v.a)
  assert.match(n.gespraech.map((g) => g.frage).join(), /Am Donnerstag hat jemand aus der Mechatronik das schon fast genauso/)
})

// Zwei Fenster

test('Hat ein anderes Fenster die Frage schon beantwortet, wird nichts überschrieben', () => {
  const w = welt()
  w.notiz(w.a, 'Druck schwankt. Zuerst den Bypass geprüft.')
  const [b] = w.runde(w.a)
  const g = b.gespraech[0]
  w.anwenden(runde.antworte(w.daten, w.a, b.id, g.id, 'EINS', JETZT, null))
  assert.throws(() => runde.antworte(w.daten, w.a, b.id, g.id, 'ZWEI', JETZT, null), /anderen Fenster/)
  const zeit = jetzt(w, b).gespraech[0].zeit
  w.anwenden(runde.antworte(w.daten, w.a, b.id, g.id, 'ZWEI', JETZT, zeit))
  assert.equal(jetzt(w, b).gespraech[0].antwort, 'ZWEI')
})

// Gefahren

test('Winkel, „heißt“ und Spannungen im Büro sind keine Gefahr', () => {
  const art = (t, technisch) => gefahren(t, technisch).map((g) => g.art)
  for (const t of ['bogen 90 grad gedreht, dann passt die halterung', 'um 90° geschwenkt', 'im Winkel von 75 Grad angesetzt', 'das heißt aber nicht', 'Der Kunde heisst Muster']) assert.deepEqual(art(t), [], t)
  assert.deepEqual(art('spannungen wegen letzter lieferung', false), [])
  assert.deepEqual(art('Klemme im Schaltschrank bei 400 V', false), ['spannung'])
  assert.deepEqual(art('Rohr ist 90 Grad heiß'), ['heiss'])
  assert.deepEqual(art('Öl hat 95 Grad'), ['heiss'])
})

test('Die Einstufung steht auch dann auf Karte und Nachricht, wenn sie „nicht kritisch“ lautet', () => {
  const w = welt()
  for (const [kritisch, muss] of [[false, /Als nicht sicherheitskritisch eingestuft/], [true, /Als sicherheitskritisch eingestuft/], [null, /noch niemand eingestuft/]]) {
    const b = fertig(w, `Lampe flackert ${kritisch}. Den Starter getauscht.`, { kritisch })
    assert.match(karte.alsNachricht(karte.karteAus(b, w.daten, { person: w.c, weg: 'nachricht' }).inhalt), muss)
  }
})

// Sicherung trotz unlesbarer Einträge

test('Fehlt ein Eintrag, entsteht trotzdem eine Sicherung, die sich einlesen lässt', async () => {
  const w = welt()
  const b = fertig(w)
  w.karte(b, w.c, JA)
  fertig(w, 'Druck schwankt. Zuerst den Bypass geprüft.', {}, w.b)
  const daten = { ...w.daten, baustein: new Map(w.daten.baustein) }
  daten.baustein.delete(b.id)
  const roh = [{ sammlung: 'baustein', satz: { ...jetzt(w, b), fremd: 1n }, grund: 'fremd ist unbekannt' }]
  const { daten: heil, hinweise } = sicherung.heile(daten)
  assert.match(hinweise.join(' '), /1 Verbindung, 1 Karte/)
  const e = sicherung.lies(await sicherung.packe(heil, JETZT, roh))
  assert.equal(e.ok, true, e.fehler.join())
  assert.equal(e.daten.karte.size, 0)
  assert.ok([...e.daten.aufnahme.values()].some((a) => a.baustein === null))
  assert.match(e.hinweise.join(' '), /nicht lesen/)
  assert.deepEqual(sicherung.heile(w.daten), { daten: w.daten, hinweise: [] })
})

test('Beim Öffnen fällt nur heraus, was an einem fehlenden Baustein hängt', () => {
  const w = welt()
  const b = fertig(w)
  w.karte(b, w.c, JA)
  const auf = (daten) => sicherung.heile(daten, ['baustein', 'verbindung']).daten
  // Töne sind dann noch nicht gelesen, und eine unlesbare Person darf nicht aus den Sätzen verschwinden.
  const a = [...w.daten.aufnahme.values()][0]
  const mitTon = { ...w.daten, person: new Map(), aufnahme: new Map(w.daten.aufnahme).set(a.id, { ...a, ton: 'f'.repeat(32) }) }
  assert.equal(auf(mitTon), mitTon)
  const ohne = { ...w.daten, baustein: new Map() }
  assert.equal(auf(ohne).karte.size, 0)
  assert.ok([...auf(ohne).aufnahme.values()].every((x) => x.baustein === null))
})
