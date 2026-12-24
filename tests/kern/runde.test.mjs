import test from 'node:test'
import assert from 'node:assert/strict'
import { antworte, beantworte, bearbeite, briefing, buendle, fragen, fuehreZusammen, loese, starte, woche } from '../../src/kern/runde.js'
import { inhalt } from '../../src/kern/entwurf.js'
import { bestaetige, bewerte } from '../../src/kern/stand.js'
import { JETZT, fertig, sagtGleich, welt } from './hilfe.mjs'

const jetzt = (w, b) => w.daten.baustein.get(b.id)

test('Wochennummern nach ISO, auch Woche 53 und Zeitumstellung', () => {
  for (const [d, soll] of [[[2026, 11, 24], '2026-W52'], [[2026, 11, 31], '2026-W53'], [[2027, 0, 1], '2026-W53'], [[2027, 0, 3, 23, 59], '2026-W53'], [[2027, 0, 4], '2027-W01'], [[2025, 11, 29], '2026-W01'], [[2026, 2, 29], '2026-W13'], [[2026, 9, 25, 23], '2026-W43']]) {
    const w = woche(new Date(...d))
    assert.equal(w.kennung, soll, d.join('-'))
    assert.deepEqual(w.tage.map((t) => [t.getDay(), t.getHours()]), [1, 2, 3, 4, 5, 6, 0].map((n) => [n, 0]))
  }
})

test('Bündeln: gleicher Anker und Inhalt oder zeitliche Nähe, aber nur bei derselben Person', () => {
  const w = welt()
  const a = w.notiz(w.a, 'Druck schwankt am Manometer', { tag: 21 })
  const b = w.notiz(w.a, 'druck schwankt schon wieder', { tag: 23, wert: 'pumpe b3' })
  const g = w.notiz(w.b, 'druck schwankt schon wieder am Manometer', { tag: 23 })
  const c = w.notiz(w.a, 'Dichtung am Flansch erneuert', { tag: 23, stunde: 15, art: 'handgriff' })
  const d = w.notiz(w.a, 'Druck schwankt am Manometer', { tag: 21, wert: 'Pumpe B4' })
  const e = w.notiz(w.a, 'Anzeige bleibt dunkel', { tag: 22, stunde: 8, wert: 'Presse 1' })
  const f = w.notiz(w.a, 'Stecker neu gesteckt', { tag: 22, stunde: 11, art: 'loesung', typ: 'anlage', wert: 'Presse 1' })
  w.notiz(w.a, 'privat', { freigabe: 'privat' })
  w.notiz(w.a, 'unentschieden', { freigabe: 'offen' })
  const gruppen = buendle([...w.daten.aufnahme.values()]).map((g) => g.aufnahmen.map((x) => x.id))
  assert.deepEqual(gruppen.map((g) => g.join()).sort(), [[a.id, b.id], [g.id], [d.id], [e.id, f.id], [c.id]].map((g) => g.join()).sort())
})

test('Eine Runde nimmt nur Themen der Person. Wer dasselbe bemerkt hat, wird genannt und behält seine Notiz', () => {
  const w = welt()
  w.notiz(w.a, 'Druck schwankt. Zuerst den Bypass geprüft.')
  w.notiz(w.b, 'Druck schwankt wieder. Den Sensor abgeglichen.', { tag: 23 })
  w.notiz(w.b, 'Kette rasselt', { wert: 'Förderer 9' })
  const vorschau = briefing(w.a, w.daten, JETZT)
  assert.deepEqual([vorschau.themen.length, vorschau.haeufungen, vorschau.themen[0].haeufung], [1, 1, true])
  const [b] = w.runde(w.a)
  assert.deepEqual(b.erfasser, [w.a.id])
  assert.equal(vorschau.fragen, b.gespraech.length + 1, 'dazu eine Station für Werkzeug, Aufpassen und Einstufung')
  // Auch wer später dran ist, erfährt davon, und jetzt gibt es dort etwas zu vergleichen.
  const danach = briefing(w.b, w.daten, JETZT)
  assert.deepEqual(danach.themen.map((t) => [t.haeufung, t.eintraege]).sort(), [[false, 0], [true, 1]])
  assert.equal(danach.haeufungen, 1)
  assert.equal(w.runde(w.b).length, 2)
  // Eine Woche später ist es keine Häufung mehr.
  w.notiz(w.c, 'Druck schwankt am Manometer', { tag: 29 })
  assert.equal(briefing(w.c, w.daten, new Date(2026, 11, 30, 9)).haeufungen, 0)
})

test('Privates und Unentschiedenes anderer Leute zählt nicht als Häufung', () => {
  const w = welt()
  w.notiz(w.a, 'Druck schwankt am Manometer')
  for (const freigabe of ['privat', 'offen']) w.notiz(w.b, 'Druck schwankt am Manometer', { freigabe })
  assert.equal(briefing(w.a, w.daten, JETZT).haeufungen, 0)
})

test('Zweimal starten: dieselbe Runde läuft weiter, dieselbe Aufnahme wird nie doppelt verarbeitet', () => {
  const w = welt()
  w.notiz(w.a, 'Druck schwankt. Bypass geprüft.')
  const doppelt = [starte(w.daten, w.a, JETZT), starte(w.daten, w.a, JETZT)]
  w.anwenden(doppelt[0])
  assert.throws(() => w.anwenden(doppelt[1]), /noch einmal/)
  assert.deepEqual(starte(w.daten, w.a, JETZT), [])
  w.notiz(w.a, 'Kette rasselt', { wert: 'Förderer 9' })
  w.runde(w.a)
  assert.equal(w.daten.runde.size, 1)
  const [r] = w.daten.runde.values()
  assert.equal(r.bausteine.length, 2)
  w.aendere('runde', r.id, (x) => ({ ...x, beendet: JETZT.toISOString() }))
  w.notiz(w.a, 'Lampe flackert', { wert: 'Halle 4' })
  w.runde(w.a)
  assert.equal(w.daten.runde.size, 2)
})

test('Eine Runde bleibt unter zehn Minuten, der Rest wird genannt und kommt beim nächsten Mal', () => {
  const w = welt()
  for (let i = 1; i <= 12; i++) w.notiz(w.a, `Lager ${'abcdefghijkl'[i - 1].repeat(5)} pfeift. Zuerst den Regler geprüft.`, { wert: `Anlage ${i}`, stunde: 6 + i })
  const v = briefing(w.a, w.daten, JETZT)
  assert.ok(v.minuten >= 9 && v.minuten <= 10, String(v.minuten))
  assert.equal(v.themen.length + v.rest.length, 12)
  assert.ok(v.rest.length > 0 && v.rest[0].titel)
  assert.equal(w.runde(w.a).length, v.themen.length)
  assert.equal(briefing(w.a, w.daten, JETZT).themen.length + briefing(w.a, w.daten, JETZT).rest.length, v.rest.length)
})

test('Ein Tipp ohne Notiz: eine Frage mit Uhrzeit, danach geht es normal weiter', () => {
  const w = welt()
  w.notiz(w.a, '', { wert: 'Station Nord', tag: 23, zeitpunkt: new Date(2026, 11, 23, 10, 42).toISOString() })
  let [b] = w.runde(w.a)
  assert.equal(b.titel, 'Station Nord: Störung')
  assert.deepEqual(b.gespraech.map((g) => g.frage), ['Am Mittwoch um 10:42 Uhr hast du bei Station Nord „Störung“ getippt. Was war da?'])
  b = beantworte(b, b.gespraech[0], 'Pumpe lief trocken. Den Zulauf geöffnet.', JETZT)
  assert.deepEqual([b.ausloeser, b.schritte[0].text], ['Pumpe lief trocken', 'Den Zulauf geöffnet'])
  assert.equal(b.titel, 'Station Nord: Pumpe lief trocken')
  const weiter = fragen(b, [], w.daten)
  assert.ok(weiter.length >= 1 && weiter.length <= 2)
  assert.match(weiter[0].frage, /Mittwoch bei Station Nord/)
})

test('Fragen gehen nur einmal hinaus und nie mehr als drei je Baustein', () => {
  const w = welt()
  w.notiz(w.a, 'Druck schwankt. Zuerst den Bypass geprüft, danach den Sensor getauscht.')
  const [b] = w.runde(w.a)
  assert.ok(b.gespraech.length >= 1 && b.gespraech.length <= 3)
  assert.ok(fragen(b, [], w.daten).length + b.gespraech.length <= 3)
  assert.ok(b.gespraech.some((g) => g.frage.endsWith('Woran merkst du, dass es der Bypass ist und nicht der Sensor?')))
})

test('Antworten landen mit Herkunft im richtigen Feld, noch einmal antworten ersetzt', () => {
  const w = welt()
  w.notiz(w.a, 'Druck schwankt. Zuerst den Bypass geprüft, danach den Sensor getauscht.')
  const [b] = w.runde(w.a)
  const g = (feld) => b.gespraech.find((x) => x.feld === feld)
  let x = beantworte(b, g('woran'), 'Er wird warm. Man fühlt es mit der Hand.', JETZT)
  assert.equal(x.schritte[0].woran, 'Er wird warm\nMan fühlt es mit der Hand')
  assert.deepEqual(x.herkunft.schritte.at(-1), { art: 'antwort', id: g('woran').id, text: 'Man fühlt es mit der Hand' })
  x = beantworte(x, g('woran'), 'Er pfeift.', JETZT)
  assert.equal(x.schritte[0].woran, 'Er pfeift')
  x = beantworte(x, g('sicherheit'), { keine: true }, JETZT)
  assert.deepEqual(x.sicherheit, { keine: true, liste: [] })
  x = beantworte(x, g('sicherheit'), 'Hahn vorher schließen', JETZT)
  assert.deepEqual(x.sicherheit, { keine: false, liste: ['Hahn vorher schließen'] })
  x = beantworte(x, g('sicherheit'), null, JETZT)
  assert.deepEqual([x.sicherheit, x.gespraech.find((y) => y.feld === 'sicherheit').uebersprungen], [{ keine: false, liste: [] }, true])
  assert.throws(() => beantworte(x, g('woran'), { keine: true }), /nur bei/)
  assert.deepEqual(b.sicherheit, { keine: false, liste: [] }, 'der alte Satz bleibt unberührt')
})

test('„Weiß nicht“ und „nein“ füllen keine Lücke', () => {
  const w = welt()
  w.notiz(w.a, 'Druck schwankt. Zuerst den Bypass geprüft, danach den Sensor getauscht.')
  const [b] = w.runde(w.a)
  for (const t of ['weiß nicht', 'Nein.', 'keine Ahnung', 'nix']) for (const g of b.gespraech) assert.deepEqual(inhalt(beantworte(b, g, t)), inhalt(b), t)
})

test('Ohne Anker wird zuerst danach gefragt', () => {
  const w = welt()
  w.notiz(w.a, 'Riemen quietscht. Den Riemen gespannt.', { wert: null })
  const [b] = w.runde(w.a)
  assert.match(b.gespraech[0].frage, /^Am Dienstag hast du .*An welcher Anlage/)
  let x = beantworte(b, b.gespraech[0], 'Lüfter 2', JETZT)
  assert.deepEqual([x.anker, x.titel], [[{ typ: 'anlage', wert: 'Lüfter 2' }], 'Lüfter 2: Riemen quietscht'])
  x = beantworte(x, b.gespraech[0], 'Lüfter 3', JETZT)
  assert.deepEqual(x.anker, [{ typ: 'anlage', wert: 'Lüfter 3' }])
})

test('Von Hand geändert: Herkunft stimmt, wer ändert, wird Erfasser', () => {
  const w = welt()
  const b = fertig(w)
  const x = bearbeite(b, { ausloeser: 'Druck schwankt\nNur beim Anfahren' }, w.c, JETZT)
  assert.deepEqual(x.herkunft.ausloeser.map((h) => [h.art, h.text]), [['aufnahme', 'Druck schwankt'], ['hand', 'Nur beim Anfahren']])
  assert.ok(x.erfasser.includes(w.c.id))
  assert.throws(() => bearbeite(b, { freigabe: null }, w.a), /lässt sich hier nicht ändern/)
  assert.throws(() => bearbeite(b, { titel: '' }, w.a), /leer/)
})

test('Eine Aufnahme lässt sich lösen, ihre Sätze gehen mit', () => {
  const w = welt()
  w.notiz(w.a, 'Druck schwankt. Den Bypass geprüft.')
  const fremd = w.notiz(w.a, 'Druck schwankt. Den Halter ausgerichtet.', { tag: 23 })
  const [b] = w.runde(w.a)
  assert.equal(b.schritte.length, 2)
  w.anwenden(loese(w.daten, b, fremd, JETZT))
  assert.deepEqual([jetzt(w, b).schritte.map((s) => s.text), jetzt(w, b).ausloeser], [['Den Bypass geprüft'], 'Druck schwankt'])
  assert.equal(w.daten.aufnahme.get(fremd.id).baustein, null)
  assert.throws(() => loese(w.daten, jetzt(w, b), fremd), /einzige/)
  assert.equal(w.runde(w.a).length, 1)
})

test('Zusammenführen übernimmt alles, markiert es und lässt keinen Widerspruch verschwinden', () => {
  const w = welt()
  const dritter = fertig(w, 'Druck schwankt. Zuerst die Steuerung neu gestartet.', {}, w.c)
  const alt = fertig(w, 'Druck schwankt. Zuerst den Bypass geprüft.')
  w.notiz(w.b, 'Druck schwankt. Zuerst den Bypass geprüft. Der Hebel klemmt gern, aufpassen.', { tag: 23 })
  const [neuer] = w.runde(w.b)
  const v = w.verbindungen(neuer).find((x) => x.alt === dritter.id)
  w.aendere('verbindung', v.id, (x) => bestaetige(x, 'widerspricht', w.b, JETZT))
  assert.throws(() => fuehreZusammen(alt, neuer, w.daten, JETZT), (e) => e.eigen === true && /noch niemand bestätigt/.test(e.message))
  sagtGleich(w, alt, neuer)
  const { satz, zugaben, aenderungen } = fuehreZusammen(alt, neuer, w.daten, JETZT)
  assert.deepEqual(zugaben, [{ feld: 'stolperstellen', text: 'Der Hebel klemmt gern, aufpassen', art: 'uebernommen' }])
  assert.deepEqual([satz.schritte.length, satz.erfasser.length, satz.aufnahmen.length], [1, 2, 2])
  w.anwenden(aenderungen)
  assert.ok(jetzt(w, neuer).ruht)
  assert.ok(satz.aufnahmen.every((id) => w.daten.aufnahme.get(id).baustein === alt.id))
  assert.equal(bewerte(jetzt(w, alt), w.daten).kriterien.widerspruchsfrei.ok, false)
  assert.equal(bewerte(jetzt(w, dritter), w.daten).kriterien.widerspruchsfrei.ok, false)
  assert.throws(() => w.anwenden(aenderungen), /schon abgelegt/)
})

test('Beim Zusammenführen gewinnt die strengere Einstufung', () => {
  const w = welt()
  const alt = fertig(w)
  const neuer = fertig(w, 'Druck schwankt. Zuerst den Bypass geprüft.', { kritisch: true }, w.c)
  sagtGleich(w, alt, neuer)
  assert.equal(fuehreZusammen(alt, neuer, w.daten).satz.kritisch, true)
  assert.equal(fuehreZusammen(neuer, alt, w.daten).satz.kritisch, true)
  assert.equal(fuehreZusammen({ ...alt, kritisch: null }, { ...alt, id: neuer.id, kritisch: null }, w.daten).satz.kritisch, null)
})

test('Eine nachgereichte Notiz wird mit dem Bestand verglichen und bekommt Nachfragen', () => {
  const w = welt()
  const alt = fertig(w, 'Druck schwankt. Zuerst die Steuerung neu gestartet.', {}, w.b)
  w.notiz(w.a, '')
  const [b] = w.runde(w.a)
  assert.equal(w.verbindungen(b).length, 0)
  const g = b.gespraech[0]
  assert.equal(g.feld, 'notiz')
  assert.throws(() => antworte(w.daten, w.c, b.id, g.id, 'Druck schwankt.', JETZT), /mit erfasst/)
  w.anwenden(antworte(w.daten, w.a, b.id, g.id, 'Druck schwankt. Zuerst den Bypass geprüft, danach den Sensor getauscht.', JETZT))
  const [v, ...rest] = w.verbindungen(b)
  assert.deepEqual([v.alt, v.vorschlag.art, rest.length], [alt.id, 'widerspricht', 0])
  assert.ok(jetzt(w, b).gespraech.some((x) => x.bezug.verbindung === v.id), 'es wird nach dem Widerspruch gefragt')
  assert.ok(jetzt(w, b).gespraech.length > 1 && jetzt(w, b).gespraech.length <= 3)
  // Dieselbe Notiz noch einmal geändert: keine zweite Verbindung zum selben Baustein.
  w.anwenden(antworte(w.daten, w.a, b.id, g.id, 'Druck schwankt. Zuerst den Filter gewechselt.', JETZT))
  assert.equal(w.verbindungen(b).length, 1)
})

test('Mit dem nachgereichten Anker findet sich der ältere Baustein, Überspringen löst nichts aus', () => {
  const w = welt()
  const alt = fertig(w, 'Druck schwankt. Zuerst die Steuerung neu gestartet.', {}, w.b)
  w.notiz(w.a, 'Druck schwankt. Zuerst den Bypass geprüft.', { wert: null })
  const [b] = w.runde(w.a)
  const g = b.gespraech.find((x) => x.feld === 'anker')
  const vorher = w.verbindungen(b).length
  w.anwenden(antworte(w.daten, w.a, b.id, g.id, null, JETZT))
  assert.equal(w.verbindungen(b).length, vorher)
  w.anwenden(antworte(w.daten, w.a, b.id, g.id, 'Pumpe B3', JETZT))
  assert.ok(w.verbindungen(b).some((v) => v.alt === alt.id && v.vorschlag.art === 'widerspricht'), JSON.stringify(w.verbindungen(b).map((v) => v.vorschlag.art)))
})
