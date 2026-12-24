import test from 'node:test'
import assert from 'node:assert/strict'
import { alsCode, alsNachricht, karteAus, liesAntwort, nimmAn } from '../../src/kern/karte.js'
import { bewerte } from '../../src/kern/stand.js'
import { bearbeite } from '../../src/kern/runde.js'
import { JA, JETZT, fertig, welt } from './hilfe.mjs'

const code = (roh) => 'FRA1.' + Buffer.from(typeof roh === 'string' ? roh : JSON.stringify(roh)).toString('base64url')

function verschickt() {
  const w = welt()
  const b = fertig(w)
  const k = w.karte(b, w.c)
  return { w, b, k, antwort: { karte: k.id, stand: k.stand, ...JA, kommentar: 'Grüße, passt so {wirklich}', zeit: JETZT.toISOString() } }
}

test('Antwortcode hin und zurück, auch mit Umbrüchen und Text aus einer Mail', () => {
  const { antwort } = verschickt()
  const c = alsCode(antwort)
  assert.match(c, /^FRA1\.[A-Za-z0-9_-]+$/)
  const zeilen = c.match(/.{1,60}/g)
  for (const text of [c, `  ${c}\n`, `Hallo,\n\nhier mein Code:\n${c}\n\nViele Grüße\nMontage`, zeilen.join('\r\n'), `Am Freitag schrieb jemand:\n> ${zeilen.join('\n> ')}\n> Gruss vom Bau\n`, `(${c})`, `${c} Danke`]) {
    assert.deepEqual(liesAntwort(text), { ok: true, antwort }, text.slice(0, 40))
  }
})

test('Unvollständige und manipulierte Codes werden mit Grund abgelehnt', () => {
  const { antwort } = verschickt()
  const falsch = {
    'kein Code': 'Danke, passt!', abgeschnitten: alsCode(antwort).slice(0, 90), 'kein JSON': code('{nix}'), Liste: code('[1]'), 'null': code('null'),
    'fremdes Feld': code({ ...antwort, extra: 1 }), Prototyp: code(JSON.stringify(antwort).replace('{', '{"__proto__":{},')), 'falscher Wert': code({ ...antwort, richtig: 'JA' }), 'fehlendes Feld': code({ ...antwort, richtig: undefined }),
    'als übertragen getarnt': code({ ...antwort, uebertragen: true }), 'mit Klärung getarnt': code({ ...antwort, einwand: { person: antwort.karte, grund: 'x', zeit: antwort.zeit } }),
    'zu langer Kommentar': code({ ...antwort, kommentar: 'x'.repeat(1001) }), 'über 8 KB': code({ ...antwort, kommentar: 'x'.repeat(9000) }), 'falsche Kennung': code({ ...antwort, karte: '1' }), 'falsche Zeit': code({ ...antwort, zeit: 'gestern' }), 'Kommentar ist kein Text': code({ ...antwort, kommentar: { x: 1 } }),
  }
  for (const [name, text] of Object.entries(falsch)) {
    const e = liesAntwort(text)
    assert.equal(e.ok, false, name)
    assert.ok(e.grund.length > 20, name)
  }
  assert.throws(() => alsCode({ ...antwort, passt: '' }))
})

test('Angenommen wird nur eine bekannte Karte, genau einmal', () => {
  const { w, b, k, antwort } = verschickt()
  assert.match(nimmAn({ ...antwort, karte: 'f'.repeat(32) }, w.daten).grund, /keine Karte/)
  assert.match(nimmAn({ ...antwort, stand: 'f'.repeat(16) }, w.daten).grund, /Fassung/)
  assert.equal(nimmAn({ ...antwort, richtig: 'vielleicht' }, w.daten).ok, false)
  const e = nimmAn(antwort, w.daten, { uebertragen: true })
  assert.equal(e.veraltet, false)
  w.anwenden(e.aenderungen)
  assert.equal(w.daten.karte.get(k.id).antwort.uebertragen, true)
  assert.equal(bewerte(b, w.daten).kriterien.richtig.ok, true)
  assert.match(nimmAn(antwort, w.daten).grund, /schon eine Antwort/)
  // Zwei Fenster nehmen gleichzeitig an: Das zweite scheitert erst beim Schreiben.
  assert.throws(() => w.anwenden(e.aenderungen), /schon eine Antwort/)
})

test('Eine Antwort auf eine ältere Fassung wird angenommen, zählt aber nicht', () => {
  const { w, b, antwort } = verschickt()
  w.aendere('baustein', b.id, (x) => bearbeite(x, { bedingungen: 'Nur im Winter' }, w.a))
  const e = nimmAn(antwort, w.daten)
  assert.deepEqual([e.ok, e.veraltet], [true, true])
  w.anwenden(e.aenderungen)
  assert.equal(bewerte(w.daten.baustein.get(b.id), w.daten).kriterien.richtig.ok, false)
})

test('Hinaus geht nur der Baustein, Namen nur auf Wunsch', () => {
  const w = welt()
  w.notiz(w.a, 'Druck schwankt. Zuerst den Bypass geprüft.')
  const [b0] = w.runde(w.a)
  const b = w.aendere('baustein', b0.id, (x) => bearbeite(x, { stolperstellen: 'Rückruf 0171 3920011' }, w.a))
  const { satz, inhalt, hinweise } = karteAus(b, w.daten, { person: w.c, weg: 'datei', jetzt: JETZT })
  const alles = JSON.stringify(inhalt) + alsNachricht(inhalt)
  for (const geheim of [w.a.name, w.c.name, w.a.id, w.c.id, b.id, ...b.aufnahmen, b.gespraech[0].frage]) assert.ok(!alles.includes(geheim), geheim)
  assert.deepEqual([inhalt.karte, inhalt.stand], [satz.id, satz.stand])
  assert.deepEqual(hinweise.map((h) => h.fund), ['0171 3920011'])
  const mit = karteAus(b, w.daten, { person: w.c, weg: 'datei', namen: true })
  assert.deepEqual(mit.inhalt.erfasser, [w.a.name])
  assert.match(alsNachricht(mit.inhalt), /Erfasst von: Montage/)
})

test('Die Nachricht nennt Inhalt, offene Stellen und die Fragen', () => {
  const w = welt()
  const b = fertig(w, undefined, { sicherheit: { keine: false, liste: [] }, kritisch: true })
  const text = alsNachricht(karteAus(b, w.daten, { person: w.c, weg: 'nachricht' }).inhalt)
  for (const teil of ['Pumpe B3', '1. Zuerst den Bypass geprüft', 'Hilfsmittel:\nKeine nötig', 'Sicherheit:\nNoch offen', 'Als sicherheitskritisch eingestuft', 'ohne Rückfrage', 'ja, nein oder unsicher']) assert.ok(text.includes(teil), teil)
})

test('Zur selben Fassung gibt es je Person nur eine Karte', () => {
  const { w, b } = verschickt()
  assert.throws(() => w.karte(b, w.c), /schon eine Karte/)
})
