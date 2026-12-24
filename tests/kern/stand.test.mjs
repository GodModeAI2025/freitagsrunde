import test from 'node:test'
import assert from 'node:assert/strict'
import { neu } from '../../src/kern/typen.js'
import { bestaetige, bewerte, darfFreigeben, darfPruefen, gibFrei, kern, klaere, stand, wendeEinwandAb } from '../../src/kern/stand.js'
import { bearbeite, vergleiche } from '../../src/kern/runde.js'
import { JA, JETZT, VOLL, fertig, welt } from './hilfe.mjs'

const jetzt = (w, b) => w.daten.baustein.get(b.id)
const wert = (w, b) => bewerte(jetzt(w, b), w.daten)
const frei = (w, b, wer = w.fach) => w.aendere('baustein', b.id, (x) => gibFrei(x, wer, w.daten, JETZT))

function kuratiert(w, ...rest) {
  const b = fertig(w, ...rest)
  w.karte(b, w.c, JA)
  frei(w, b)
  return b
}

test('Entwurf, In Klärung und kuratiert folgen aus Karte, Urteil und Freigabe', () => {
  const w = welt()
  const b = fertig(w)
  assert.equal(wert(w, b).status, 'entwurf')
  w.karte(b, w.b)
  assert.equal(wert(w, b).status, 'klaerung')
  w.karte(b, w.c, JA)
  assert.deepEqual(Object.values(wert(w, b).kriterien).map((k) => k.ok), [true, true, true])
  assert.equal(wert(w, b).status, 'klaerung', 'ohne Freigabe noch nicht kuratiert')
  frei(w, b)
  assert.equal(wert(w, b).status, 'kuratiert')
})

test('Vollständig: jede fehlende Angabe hält auf', () => {
  for (const [feld, leerWert] of Object.entries({ anker: [], ausloeser: '', schritte: [], hilfsmittel: { keine: false, liste: [] }, sicherheit: { keine: false, liste: [] }, kritisch: null })) {
    const w = welt()
    const b = fertig(w, undefined, { [feld]: leerWert })
    w.karte(b, w.c, JA)
    const { ok, offen } = wert(w, b).kriterien.vollstaendig
    assert.equal(ok, false, feld)
    assert.deepEqual(offen.map((o) => [o.wer, o.wohin.feld]), [['erfasser', feld]])
    assert.throws(() => gibFrei(jetzt(w, b), w.fach, w.daten))
  }
})

test('Leer ist nicht „keine nötig“', () => {
  const w = welt()
  const b = fertig(w, undefined, { hilfsmittel: { keine: false, liste: [] } })
  w.karte(b, w.c, JA)
  assert.equal(wert(w, b).kriterien.vollstaendig.ok, false)
  w.aendere('baustein', b.id, (x) => bearbeite(x, { hilfsmittel: { keine: true, liste: [] } }, w.a))
  w.karte(b, w.c, JA)
  assert.equal(wert(w, b).kriterien.vollstaendig.ok, true)
})

test('Unsicher ist nicht ja und sperrt nicht', () => {
  for (const [frage, kriterium] of [['nachvollziehbar', 'vollstaendig'], ['richtig', 'richtig']]) {
    const w = welt()
    const b = fertig(w)
    w.karte(b, w.c, { ...JA, [frage]: 'unsicher' })
    assert.equal(wert(w, b).kriterien[kriterium].ok, false, frage)
    w.karte(b, w.b, JA)
    assert.equal(wert(w, b).kriterien[kriterium].ok, true, `${frage} wird von einem zweiten Urteil erfüllt`)
  }
})

test('Richtig braucht jemanden, der es selbst gemacht hat', () => {
  for (const erfahrung of ['kenne', 'nein']) {
    const w = welt()
    const b = fertig(w)
    w.karte(b, w.c, { ...JA, erfahrung })
    assert.equal(wert(w, b).kriterien.richtig.ok, false)
    assert.equal(wert(w, b).kriterien.vollstaendig.ok, true)
  }
})

test('Wer erfasst hat, prüft nicht, bestätigt nicht und gibt nicht frei', () => {
  const w = welt()
  const b = fertig(w)
  assert.equal(darfPruefen(w.a, b, w.daten).ok, false)
  assert.throws(() => w.karte(b, w.a, JA), /prüft ihn nicht selbst/)
  // Auch ein untergeschobenes Urteil zählt nicht.
  const heute = stand(b, w.daten)
  w.lege('karte', { baustein: b.id, stand: heute, person: w.a.id, weg: 'app', verschickt: JETZT.toISOString(), antwort: { ...JA, zeit: JETZT.toISOString(), uebertragen: false, einwand: null } })
  assert.equal(wert(w, b).kriterien.richtig.ok, false)
  w.karte(b, w.c, JA)
  assert.equal(darfFreigeben(w.a, jetzt(w, b), w.daten).ok, false)
  assert.throws(() => gibFrei(jetzt(w, b), w.a, w.daten), /nicht selbst frei/)
  assert.equal(darfFreigeben(w.b, jetzt(w, b), w.daten).ok, true)
})

test('Wer nach dem Urteil mitschreibt, dessen Urteil zählt nicht mehr', () => {
  const w = welt()
  const b = fertig(w)
  w.karte(b, w.c, JA)
  w.aendere('baustein', b.id, (x) => bearbeite(x, {}, w.c))
  assert.equal(kern(jetzt(w, b)), kern(b), 'der Inhalt ist derselbe')
  assert.equal(wert(w, b).kriterien.richtig.ok, false)
})

test('Sicherheitskritisches gibt nur Fachverantwortung frei', () => {
  const w = welt()
  const b = fertig(w, undefined, { kritisch: true })
  w.karte(b, w.c, JA)
  assert.throws(() => gibFrei(jetzt(w, b), w.b, w.daten), /Fachverantwortung/)
  frei(w, b)
  assert.equal(wert(w, b).status, 'kuratiert')
  // Untergeschobene Freigabe ohne Fachverantwortung.
  w.aendere('baustein', b.id, (x) => ({ ...x, freigabe: { ...x.freigabe, person: w.b.id } }))
  assert.equal(wert(w, b).status, 'klaerung')
})

test('Eine Freigabe überlebt den Ruhestand der Person', () => {
  const w = welt()
  const b = kuratiert(w)
  for (const p of [w.fach, w.c]) w.aendere('person', p.id, (x) => ({ ...x, aktiv: false }))
  assert.equal(wert(w, b).status, 'kuratiert')
  assert.equal(darfFreigeben(w.daten.person.get(w.fach.id), b, w.daten).ok, false)
})

test('Ein veraltetes Urteil zählt nicht, auch kein veralteter Einwand', () => {
  const w = welt()
  const b = fertig(w)
  w.karte(b, w.c, JA)
  w.karte(b, w.b, { ...JA, richtig: 'nein' })
  assert.match(wert(w, b).kriterien.richtig.offen[0].text, /falsch/)
  w.aendere('baustein', b.id, (x) => bearbeite(x, { stolperstellen: 'Der Hahn klemmt gern.' }, w.a))
  const { offen } = wert(w, b).kriterien.richtig
  assert.deepEqual(offen.map((o) => o.wer), ['peer'])
})

test('Jede Inhaltsänderung hebt die Freigabe auf, eine reine Verwaltungsangabe nicht', () => {
  const aenderungen = {
    titel: 'Anderer Titel', anker: [{ typ: 'anlage', wert: 'Pumpe B4' }], ausloeser: 'Druck fällt', schritte: [], hilfsmittel: { keine: false, liste: ['Lampe'] },
    sicherheit: { keine: true, liste: [] }, bedingungen: 'Nur nachts', stolperstellen: 'Vorsicht Kante', kritisch: true,
  }
  for (const [feld, neuerWert] of Object.entries(aenderungen)) {
    const w = welt()
    const b = kuratiert(w)
    w.aendere('baustein', b.id, (x) => bearbeite(x, { [feld]: neuerWert }, w.a))
    assert.notEqual(wert(w, b).status, 'kuratiert', feld)
  }
  const w = welt()
  const b = kuratiert(w)
  w.aendere('baustein', b.id, (x) => ({ ...x, rev: x.rev + 1, geaendert: new Date().toISOString() }))
  assert.equal(wert(w, b).status, 'kuratiert')
})

test('Ein Einwand sperrt, bis Fachverantwortung ihn begründet klärt', () => {
  for (const [frage, kriterium] of [['nachvollziehbar', 'vollstaendig'], ['passt', 'widerspruchsfrei'], ['richtig', 'richtig']]) {
    const w = welt()
    const b = fertig(w)
    w.karte(b, w.c, JA)
    const k = w.karte(b, w.b, { ...JA, [frage]: 'nein' })
    assert.equal(wert(w, b).kriterien[kriterium].ok, false, frage)
    assert.equal(wert(w, b).kriterien[kriterium].offen[0].wohin.id, k.id)
    assert.throws(() => wendeEinwandAb(k, 'Passt schon', w.c, w.daten), /Fachverantwortung/)
    assert.throws(() => wendeEinwandAb(k, '  ', w.fach, w.daten), /warum/)
    w.aendere('karte', k.id, (x) => wendeEinwandAb(x, 'Das betrifft nur die alte Ausführung.', w.fach, w.daten, JETZT))
    assert.equal(wert(w, b).kriterien[kriterium].ok, true, frage)
    assert.throws(() => wendeEinwandAb(w.daten.karte.get(k.id), 'Noch einmal', w.fach, w.daten), /schon geklärt/)
  }
})

test('Fachverantwortung klärt keinen Einwand gegen den eigenen Baustein', () => {
  const w = welt()
  const b = fertig(w, undefined, {}, w.fach)
  const k = w.karte(b, w.b, { ...JA, richtig: 'nein' })
  assert.throws(() => wendeEinwandAb(k, 'Stimmt aber', w.fach, w.daten), /mit erfasst/)
})

function streit() {
  const w = welt()
  const alt = kuratiert(w, 'Druck schwankt. Zuerst die Steuerung neu gestartet.')
  w.notiz(w.b, 'Druck schwankt. Zuerst den Bypass geprüft.', { tag: 23 })
  const [neuer] = w.runde(w.b)
  const [v] = w.verbindungen(neuer)
  assert.equal(v.vorschlag.art, 'widerspricht')
  w.aendere('baustein', neuer.id, (x) => bearbeite(x, VOLL, w.b, JETZT))
  return { w, alt, neuer, v }
}

test('Ein Vorschlag stuft den alten Baustein nicht herab, der neue muss ihn einordnen', () => {
  const { w, alt, neuer, v } = streit()
  assert.equal(stand(alt, w.daten), stand(alt, { ...w.daten, verbindung: new Map() }))
  assert.equal(wert(w, alt).status, 'kuratiert')
  assert.equal(wert(w, neuer).kriterien.widerspruchsfrei.ok, false)
  w.aendere('verbindung', v.id, (x) => bestaetige(x, 'keine', w.b, JETZT))
  assert.equal(wert(w, neuer).kriterien.widerspruchsfrei.ok, true)
  assert.equal(wert(w, alt).status, 'kuratiert')
})

test('Ein bestätigter Widerspruch sperrt beide, die Klärung löst ihn', () => {
  const { w, alt, neuer, v } = streit()
  assert.throws(() => klaere(v, 'Erst danach', w.fach, w.daten), /bestätigten Widerspruch/)
  w.aendere('verbindung', v.id, (x) => bestaetige(x, 'widerspricht', w.b, JETZT))
  assert.equal(wert(w, alt).status, 'klaerung')
  assert.equal(wert(w, neuer).kriterien.widerspruchsfrei.ok, false)
  const offen = w.daten.verbindung.get(v.id)
  assert.throws(() => klaere(offen, ' ', w.fach, w.daten), /wann welcher Weg/)
  assert.throws(() => klaere(offen, 'Text', w.c, w.daten), /erfasst hat oder Fachverantwortung/)
  w.aendere('verbindung', v.id, (x) => klaere(x, 'Bei springender Anzeige die Steuerung, sonst der Bypass.', w.fach, w.daten, JETZT))
  for (const b of [alt, neuer]) assert.equal(wert(w, b).kriterien.widerspruchsfrei.ok, true)
  assert.equal(wert(w, alt).status, 'klaerung', 'die Klärung gehört zum Stand und wird neu geprüft')
  w.karte(alt, w.c, JA)
  frei(w, alt)
  assert.equal(wert(w, alt).status, 'kuratiert')

  // Ändert sich die andere Seite, ist die Klärung wieder offen.
  w.aendere('baustein', neuer.id, (x) => bearbeite(x, { bedingungen: 'Nur im Handbetrieb' }, w.b, JETZT))
  assert.equal(wert(w, alt).kriterien.widerspruchsfrei.ok, false)
  assert.match(wert(w, alt).kriterien.widerspruchsfrei.offen[0].text, /geändert/)
  assert.equal(wert(w, alt).status, 'klaerung')
})

test('Eine spätere andere Einordnung setzt die Klärung aus, der Satz bleibt', () => {
  const { w, neuer, v } = streit()
  w.aendere('verbindung', v.id, (x) => bestaetige(x, 'widerspricht', w.b, JETZT))
  const geklaert = w.aendere('verbindung', v.id, (x) => klaere(x, 'So und so', w.fach, w.daten, JETZT))
  const mit = stand(jetzt(w, neuer), w.daten)
  const anders = w.aendere('verbindung', v.id, (x) => bestaetige(x, 'verwandt', w.b, JETZT))
  assert.deepEqual(anders.klaerung, geklaert.klaerung)
  assert.notEqual(stand(jetzt(w, neuer), w.daten), mit, 'solange sie nicht gilt, steht sie auch nicht im Abdruck')
  w.aendere('verbindung', v.id, (x) => bestaetige(x, 'widerspricht', w.b, JETZT))
  assert.equal(stand(jetzt(w, neuer), w.daten), mit)
  assert.equal(wert(w, neuer).kriterien.widerspruchsfrei.ok, true)
  assert.throws(() => bestaetige(v, 'erfunden', w.b))
})

test('Ein abgelegter Gegner hält nicht mehr auf', () => {
  const { w, alt, neuer, v } = streit()
  w.aendere('verbindung', v.id, (x) => bestaetige(x, 'widerspricht', w.b, JETZT))
  w.aendere('baustein', alt.id, (x) => ({ ...x, ruht: { grund: 'Veraltet', zeit: JETZT.toISOString() } }))
  assert.equal(wert(w, neuer).kriterien.widerspruchsfrei.ok, true)
  assert.equal(darfPruefen(w.c, jetzt(w, alt), w.daten).ok, false)
  assert.equal(vergleiche(jetzt(w, neuer), w.daten.baustein).length, 0)
})

test('Der Abdruck hängt am Inhalt, nicht an Kennungen', () => {
  const satz = (werte) => neu('baustein', { titel: 'T', rolle: 'monteur', ...werte })
  const schritt = (id) => ({ schritte: [{ id: id.repeat(32), text: 'Tun', woran: '' }] })
  assert.equal(kern(satz(schritt('a'))), kern(satz(schritt('b'))))
  assert.notEqual(kern(satz({ bedingungen: 'x' })), kern(satz({ stolperstellen: 'x' })))
  assert.match(kern(satz({})), /^[0-9a-f]{16}$/)
})
