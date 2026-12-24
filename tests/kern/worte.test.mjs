import test from 'node:test'
import assert from 'node:assert/strict'
import { ANKER, ARTEN, FELDER, ROLLEN, neu, pruefe } from '../../src/kern/typen.js'
import { aehnlich, begriffe, gleicherAnker, saetze, werte } from '../../src/kern/worte.js'
import { bei, gegenstand, tat, wann } from '../../src/kern/sprache.js'
import { gefahren, luecken, persoenliches } from '../../src/kern/hinweise.js'

test('Rollen, Arten und Anker passen zusammen', () => {
  for (const r of ROLLEN) {
    assert.ok(r.arten.length >= 4 && r.arten.length <= 5, r.id)
    for (const a of r.arten) assert.ok(ARTEN.some((x) => x.id === a), a)
    for (const a of r.anker) assert.ok(ANKER.some((x) => x.id === a), a)
  }
  for (const s of Object.keys(FELDER)) assert.ok(pruefe(s, {}).length, `${s} ohne Felder ist ungültig`)
  assert.throws(() => neu('person', { name: ' ', rolle: 'monteur' }), /leer/)
  assert.throws(() => neu('person', { name: 'x', rolle: 'chef' }), /unbekannten Wert/)
})

test('Sätze: Abkürzungen, Zahlen und Uhrzeiten trennen nicht', () => {
  assert.deepEqual(saetze('Ca. 5 min warten. Am 3. Dezember z. B. ging es um 10.30 Uhr. Fertig!'), ['Ca. 5 min warten', 'Am 3. Dezember z. B. ging es um 10.30 Uhr', 'Fertig!'])
  assert.deepEqual(saetze('- Hahn zu\n- entlüftet -> läuft; 2,5 bar'), ['Hahn zu', 'entlüftet', 'läuft', '2,5 bar'])
  assert.deepEqual(saetze('30 - 40 Nm'), ['30 - 40 Nm'])
  assert.deepEqual(saetze('  \n '), [])
})

test('Wörter: Beugung, Umlaute, Tippfehler und Zusammensetzungen finden zusammen', () => {
  const staemme = (t) => begriffe(t).map((b) => b.stamm)
  assert.deepEqual(staemme('geprüft prüfen gewechselt wechseln angezogen anziehen Schläuche Schlaeuche'), ['pruf', 'wechsel', 'anzieh', 'schlauch'])
  assert.deepEqual(staemme('der die nicht und um 10:42 Uhr mit 5 bar'), [])
  assert.ok(aehnlich('bypas prüfen', 'Bypass geprüft').wert > 0.8)
  assert.ok(aehnlich('Umwälzpumpe brummt', 'Pumpe brummt laut').wert > 0.6)
  assert.equal(aehnlich('Pumpe B3', 'Schrank B4').wert, 0)
  assert.equal(aehnlich('', 'Pumpe').wert, 0)
})

test('Seltene Wörter zählen mehr', () => {
  const bestand = ['Pumpe läuft', 'Pumpe steht', 'Pumpe tropft', 'Pumpe laut', 'Umlenkblech lose']
  assert.ok(aehnlich('Umlenkblech geprüft', 'Umlenkblech fehlt', bestand).wert > aehnlich('Pumpe geprüft', 'Pumpe fehlt', bestand).wert)
})

test('Werte mit Einheit', () => {
  const w = (t) => werte(t).map((x) => [x.von, x.bis, x.einheit])
  assert.deepEqual(w('2,5 bar, ca. 6bar, 5-6 bar, 500 mbar'), [[2.5, 2.5, 'bar'], [6, 6, 'bar'], [5, 6, 'bar'], [0.5, 0.5, 'bar']])
  assert.deepEqual(w('M8 um 10:42 Uhr, Teil 4711, 0171 3920011, Fassung 4.2'), [])
  assert.deepEqual(w('30 bis 40 Nm und 1,5 h'), [[30, 40, 'Nm'], [90, 90, 'min']])
})

test('Gleicher Anker trotz anderer Schreibung, nie bei anderer Nummer', () => {
  for (const [a, b, soll] of [['Pumpe B3', 'pumpe b 3', true], ['B3', 'Pumpe B3', true], ['Station 04', 'Station 4', true], ['Pumpe B3', 'Pumpe B4', false], ['Pumpe', 'Pumpe 4', false], ['Halle B3 Pumpe 1', 'B3', false], ['Halle 2', 'Halle 3', false], ['', 'Pumpe', false]]) assert.equal(gleicherAnker(a, b), soll, `${a} / ${b}`)
})

test('Der Anker steht grammatisch richtig im Satz', () => {
  const faelle = [
    ['anlage', 'Pumpe B3', 'bei Pumpe B3'], ['anlage', 'pumpe b3', 'bei der Anlage „pumpe b3“'], ['anlage', 'Kompressor', 'beim Kompressor'], ['anlage', 'Umwälzpumpe', 'bei der Umwälzpumpe'], ['anlage', 'Förderband', 'beim Förderband'],
    ['anlage', 'Pumpen', 'bei der Anlage „Pumpen“'], ['anlage', 'Alte Pumpe', 'bei der Anlage „Alte Pumpe“'], ['anlage', 'die alte Pumpe', 'bei der Anlage „die alte Pumpe“'], ['anlage', 'Station Nord', 'bei Station Nord'], ['anlage', 'Kessel im Keller', 'bei der Anlage „Kessel im Keller“'],
    ['standort', 'Halle 2', 'in Halle 2'], ['standort', 'Nordstadt', 'am Standort „Nordstadt“'], ['ort', 'Dach', 'am Ort „Dach“'], ['baugruppe', 'Kupplung', 'bei der Kupplung'], ['maschinentyp', 'Abfüller', 'beim Maschinentyp „Abfüller“'],
    ['fehlerbild', 'Druck schwankt', 'beim Fehlerbild „Druck schwankt“'], ['prozess', 'Retouren', 'beim Prozess „Retouren“'], ['kunde', 'Demokunde 01', 'bei Demokunde 01'], ['kunde', 'Bäckerei am Markt', 'beim Kunden „Bäckerei am Markt“'],
    ['einsatzart', 'Wartung', 'bei der Einsatzart „Wartung“'], ['zustand', 'Frost', 'im Zustand „Frost“'], ['ritual', 'Schichtübergabe', 'beim Ritual „Schichtübergabe“'],
  ]
  for (const [typ, wert, soll] of faelle) assert.equal(bei({ typ, wert }), soll)
  for (const a of ANKER) assert.match(bei({ typ: a.id, wert: 'xy z' }), /^(bei|beim|am|im)( \p{L}+)* „xy z“$/u)
})

test('Nur sichere Sätze werden eingebettet, der Rest wird zitiert', () => {
  for (const [satz, soll] of [
    ['Zuerst den Bypass geprüft', 'zuerst den Bypass geprüft'], ['Hab zuerst den Sensor getauscht', 'zuerst den Sensor getauscht'], ['Dann den Keilriemen gewechselt', 'den Keilriemen gewechselt'], ['Mit der Taschenlampe von unten reingeleuchtet', 'mit der Taschenlampe von unten reingeleuchtet'],
    ['bypass geprüft', null], ['Bypass geprüft', null], ['Die Pumpe ist ausgefallen', null], ['Auf die Leiter gestiegen', null], ['Den Filter nicht getauscht', null], ['Den Bypass geprüft, war zu', null], ['Die Steuerung neu starten', null], ['eine storniert und Kunde angerufen', null],
  ]) assert.equal(tat(satz), soll, satz)
  assert.equal(gegenstand('Zuerst den Bypass geprüft'), 'der Bypass')
  assert.equal(gegenstand('Die Leitung gespült'), 'die Leitung')
  assert.equal(gegenstand('Die Klemmen geprüft'), null, 'Mehrzahl oder Einzahl ist unklar')
  assert.equal(gegenstand('Den Kunden angerufen'), null)
})

test('Der Tag ist eindeutig', () => {
  const freitag = new Date(2027, 0, 1, 9)
  for (const [d, soll] of [[new Date(2026, 11, 29, 23, 59), 'Am Dienstag'], [new Date(2027, 0, 1, 7), 'Heute'], [new Date(2026, 11, 25, 9), 'Am Freitag letzter Woche'], [new Date(2026, 11, 21, 0, 1), 'Am Montag letzter Woche'], [new Date(2026, 11, 20), 'Am 20. Dezember'], [new Date(2026, 2, 10), 'Im März'], [new Date(2026, 0, 10), 'Im Januar 2026']]) assert.equal(wann(d.toISOString(), freitag), soll)
})

test('Hinweise auf Persönliches ohne ständigen Fehlalarm', () => {
  const arten = (t) => persoenliches(t).map((p) => p.art)
  assert.deepEqual(arten('Herr Muster, Rückruf 0171 3920011'), ['telefon', 'name'])
  assert.deepEqual(arten('muster@demokunde.example ist krank'), ['mail', 'gesundheit'])
  for (const t of ['Fehler 0123 an Teil 45', 'Frau am Telefon wollte etwas', 'Kran steht', 'Auftrag 0815 4711', '12.03.2024 bis 14.04.2024', 'Kranker Sensor', '6 bar bei 80 Grad']) assert.deepEqual(arten(t), [], t)
})

test('Gefahren werden erkannt, Redensarten nicht', () => {
  const arten = (t) => gefahren(t).map((g) => g.art)
  for (const [t, soll] of [['Klemme im Schaltschrank lose, 400 V', 'spannung'], ['Druckluft 6 bar', 'druck'], ['auf die Leiter und Lampe getauscht', 'hoehe'], ['Rohr ist heiß', 'heiss'], ['Keilriemen gewechselt', 'rotierend'], ['Es riecht nach Gas', 'gas'], ['Rolltor klemmt', 'bewegung']]) assert.ok(arten(t).includes(soll), t)
  for (const t of ['Der Kunde macht Druck', 'Drucker spinnt', 'Abteilungsleiter gefragt', 'Zeitdruck im Versand', 'spannungsfrei']) assert.deepEqual(arten(t), [], t)
})

test('Lücken während der Woche', () => {
  const a = (werte) => ({ anker: [{ typ: 'anlage', wert: 'P1' }], text: 'Druck schwankt beim Anfahren', ton: null, ...werte })
  assert.deepEqual(luecken(a()), [])
  assert.deepEqual(luecken(a({ anker: [], text: '' })).map((l) => l.feld), ['anker', 'text'])
  assert.deepEqual(luecken(a({ text: '', ton: 'x' })), [])
})
