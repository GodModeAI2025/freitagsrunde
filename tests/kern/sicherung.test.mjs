import test from 'node:test'
import assert from 'node:assert/strict'
import { FELDER, SAMMLUNGEN } from '../../src/kern/typen.js'
import { packe, lies } from '../../src/kern/sicherung.js'
import { bewerte, gibFrei } from '../../src/kern/stand.js'
import { beispiel } from '../../src/kern/beispiel.js'
import { JA, JETZT, fertig, welt } from './hilfe.mjs'

async function gefuellt() {
  const w = welt()
  const b = fertig(w)
  w.karte(b, w.c, JA)
  w.aendere('baustein', b.id, (x) => gibFrei(x, w.fach, w.daten, JETZT))
  const ton = w.lege('ton', { blob: new Blob([new Uint8Array([0, 1, 254, 255])], { type: 'audio/webm' }), typ: 'audio/webm;codecs=opus', dauer: 1.5 })
  w.notiz(w.a, '', { ton: ton.id, tag: 24 })
  return { w, b, text: await packe(w.daten, JETZT) }
}

test('Sicherung kommt Feld für Feld gleich zurück, auch der Ton', async () => {
  const { w, b, text } = await gefuellt()
  const { ok, daten, zahlen, hinweise } = lies(text)
  assert.equal(ok, true)
  assert.deepEqual(hinweise, [])
  assert.equal(zahlen.person, 5)
  assert.equal(await packe(daten, JETZT), text)
  const [ton] = daten.ton.values()
  assert.deepEqual([...new Uint8Array(await ton.blob.arrayBuffer())], [0, 1, 254, 255])
  assert.equal(bewerte(daten.baustein.get(b.id), daten).status, 'kuratiert')
  for (const s of SAMMLUNGEN) for (const satz of w.daten[s].values()) assert.deepEqual(Object.keys(satz).filter((k) => !(k in FELDER[s])).sort(), ['erstellt', 'geaendert', 'id', 'rev'])
})

test('Auch die Beispielwoche übersteht den Rückweg', async () => {
  const text = await packe(beispiel(JETZT), JETZT)
  const e = lies(text)
  assert.deepEqual([e.ok, e.hinweise], [true, []])
  assert.equal(await packe(e.daten, JETZT), text)
})

test('Manipulierte Sicherungen werden abgelehnt', async () => {
  const { text } = await gefuellt()
  const mit = (wie) => { const o = JSON.parse(text); wie(o, o.daten); return JSON.stringify(o) }
  const faelle = {
    'kein JSON': text.slice(0, -5), 'fremde App': mit((o) => { o.app = 'andere' }), 'fremde Fassung': mit((o) => { o.fassung = 2 }), 'unbekannter Teil': mit((o) => { o.mehr = 1 }), 'unbekannte Sammlung': mit((o, d) => { d.boese = [] }),
    'fehlende Sammlung': mit((o, d) => { delete d.karte }), 'unbekanntes Feld': mit((o, d) => { d.person[0].admin = true }), 'fehlendes Feld': mit((o, d) => { delete d.person[0].aktiv }), 'falscher Typ': mit((o, d) => { d.person[0].aktiv = 'ja' }),
    'doppelte Kennung': mit((o, d) => { d.person.push(d.person[0]) }), 'Verweis ins Leere': mit((o, d) => { d.karte[0].person = 'f'.repeat(32) }), 'tiefer Verweis ins Leere': mit((o, d) => { d.baustein[0].freigabe.person = 'f'.repeat(32) }),
    'Seiteninhalt als Ton': mit((o, d) => { d.ton[0].typ = 'text/html' }), 'kaputter Ton': mit((o, d) => { d.ton[0].blob = '***' }), 'zu langer Text': mit((o, d) => { d.aufnahme[0].text = 'x'.repeat(4001) }), 'Prototyp': text.replace('"person":[{', '"person":[{"__proto__":{"aktiv":true},'),
    'Satz ist null': mit((o, d) => { d.aufnahme[0] = null }), 'Ton ist null': mit((o, d) => { d.ton[0] = null }), 'Zahl statt Datei': '5', 'null': 'null',
  }
  for (const [name, t] of Object.entries(faelle)) {
    const e = lies(t)
    assert.equal(e.ok, false, name)
    assert.ok(e.fehler[0].length > 10 && e.daten === null, name)
  }
})

test('Eine gefälschte Freigabe wird nicht geglaubt', async () => {
  const { w, b, text } = await gefuellt()
  const faelschungen = {
    'Urteil gestrichen': (d) => { d.karte[0].antwort = null },
    'Inhalt geändert': (d) => { d.baustein[0].schritte[0].text = 'Zuerst alles aufdrehen' },
    'vom Erfasser freigegeben': (d) => { d.baustein[0].freigabe.person = w.a.id },
    'Einwand steht drin': (d) => { d.karte[0].antwort.passt = 'nein' },
  }
  for (const [name, wie] of Object.entries(faelschungen)) {
    const o = JSON.parse(text)
    wie(o.daten)
    const e = lies(JSON.stringify(o))
    assert.equal(e.ok, true, name)
    assert.notEqual(bewerte(e.daten.baustein.get(b.id), e.daten).status, 'kuratiert', name)
    assert.equal(e.hinweise.length, 1, name)
  }
})

test('Gelöschte Aufnahmen dürfen im Baustein stehen bleiben', async () => {
  const { text } = await gefuellt()
  const o = JSON.parse(text)
  o.daten.aufnahme = o.daten.aufnahme.filter((a) => !a.baustein)
  assert.equal(lies(JSON.stringify(o)).ok, true)
})
