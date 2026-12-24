// Fälle aus der vierten Prüfung, vor allem Bestände aus der Fassung davor. Die Satzpaare stehen in paare.mjs, was ohne jede
// Erkennung gelten muss, in pruefstein.test.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { pruefe } from '../../src/kern/typen.js'
import { aendereInhalt, antworte, entscheide, fuehreZusammen, fuelle, gegenstimmen, ordneEin, zuVergleichen } from '../../src/kern/runde.js'
import { bewerte, darfAblegen, gibFrei } from '../../src/kern/stand.js'
import { leereAntwort } from '../../src/kern/entwurf.js'
import { gefahren } from '../../src/kern/hinweise.js'
import { JA, JETZT, VOLL, fertig, sagtGleich, welt } from './hilfe.mjs'

const jetzt = (w, b) => w.daten.baustein.get(b.id)
// Zwei Bausteine zweier Personen am selben Anker, dazu die Verbindung, wie die alte Fassung sie hinterlassen hat.
function bestand(eins, zwei, vorschlag, art) {
  const w = welt()
  w.notiz(w.a, eins, { art: 'handgriff', tag: 14 })
  const [a] = w.runde(w.a, new Date(2026, 11, 18, 9))
  w.notiz(w.b, zwei, { art: 'handgriff' })
  const [b] = w.runde(w.b)
  const [v] = w.verbindungen(b)
  w.aendere('verbindung', v.id, (x) => ({ ...x, vorschlag, bestaetigt: art ? { art, person: w.b.id, zeit: JETZT.toISOString() } : null }))
  return { w, a, b, v: w.daten.verbindung.get(v.id) }
}

// Fund 9

test('Strom, Hitze ohne „C“ und Hydraulik sind Gefahren', () => {
  const art = (t, technisch) => gefahren(t, technisch).map((g) => g.art)
  for (const [t, soll] of [['Steckdose getauscht, war noch unter Strom', 'spannung'], ['Leitung stromführend', 'spannung'], ['Sicherungskasten offen', 'spannung'], ['Fett auf 180° halten', 'heiss'], ['Vorsicht, Hitze', 'heiss'], ['Hydraulik geöffnet, spritzt', 'druck'], ['Hydraulikschlauch gelöst', 'druck'], ['Druckspeicher ausgebaut', 'druck'], ['Druckminderer verstellt', 'druck']]) assert.ok(art(t).includes(soll), t)
  for (const t of ['um 90° geschwenkt', 'Stromlaufplan gesucht', 'Bestromung geplant']) assert.deepEqual(art(t), [], t)
  assert.deepEqual(art('Der Strom ist teurer geworden', false), [])
})

// Fund 12

test('Mit „solange“, „vor“ oder „nach“ im Satz wird gefragt und nichts behauptet', () => {
  for (const [eins, zwei] of [['Deckel erst öffnen wenn sie steht', 'Deckel nicht öffnen solange sie dreht'], ['Hauptschalter aus vor dem Reinigen', 'Hauptschalter ein nach dem Reinigen']]) {
    const w = welt()
    fertig(w, eins)
    w.notiz(w.b, zwei)
    const [n] = w.runde(w.b)
    for (const v of w.verbindungen(n)) assert.ok(v.vorschlag.art !== 'widerspricht' || v.vorschlag.unsicher, zwei)
  }
})

// Fund 14

test('Früher als verwandt bestätigt: Die Freigabe bleibt, der Hinweis steht da, bis jemand nachgesehen hat', () => {
  const { w, a, b, v } = bestand('Nach dem Wechsel Deckelschrauben mit 80 Nm angezogen', 'Bei der Wartung Deckelschrauben mit 60 Nm angezogen', { art: 'verwandt', belege: [] }, 'verwandt')
  w.aendere('baustein', a.id, (x) => ({ ...x, ...VOLL }))
  w.karte(a, w.c, JA)
  w.aendere('baustein', a.id, (x) => gibFrei(x, w.fach, w.daten, JETZT))
  for (const x of [a, b]) {
    const hinweise = gegenstimmen(jetzt(w, x), w.daten)
    assert.deepEqual(hinweise.map((h) => h.verbindung), [v.id])
    assert.match(hinweise[0].text, /^Hier stimmt vielleicht etwas nicht überein\./)
    assert.equal(bewerte(jetzt(w, x), w.daten).kriterien.widerspruchsfrei.ok, true)
  }
  assert.equal(bewerte(jetzt(w, a), w.daten).status, 'kuratiert')
  const danach = ordneEin(v, 'verwandt', w.b, w.daten, JETZT)
  assert.deepEqual(pruefe('verbindung', danach), [])
  w.aendere('verbindung', v.id, () => danach)
  for (const x of [a, b]) assert.deepEqual(gegenstimmen(jetzt(w, x), w.daten), [])
  w.aendere('verbindung', v.id, () => ordneEin(v, 'widerspricht', w.b, w.daten, JETZT))
  assert.equal(bewerte(jetzt(w, a), w.daten).status, 'klaerung')
})

test('Früher still zusammengelegt: Zwei Angaben zweier Personen in einem Baustein fallen auf', () => {
  const w = welt()
  const eins = w.notiz(w.a, 'Schieber vor dem Start schließen', { art: 'handgriff' })
  const zwei = w.notiz(w.b, 'Schieber vor dem Start öffnen', { art: 'handgriff' })
  const [b] = w.runde(w.a)
  assert.deepEqual(gegenstimmen(b, { ...w.daten, aufnahme: new Map([[eins.id, eins]]) }), [])
  const alt = { ...b, erfasser: [w.a.id, w.b.id], aufnahmen: [eins.id, zwei.id], schritte: [...b.schritte, { id: 'e'.repeat(32), text: 'Schieber vor dem Start öffnen', woran: '' }] }
  const [hinweis] = gegenstimmen(alt, w.daten)
  assert.match(hinweis.text, /^Hier stehen zwei Angaben von verschiedenen Leuten/)
  assert.deepEqual([hinweis.neu, hinweis.alt].sort(), ['Schieber vor dem Start schließen', 'Schieber vor dem Start öffnen'].sort())
})

// Fund 15

test('Eine alte offene Vermutung „gleich“ gilt nicht mehr, gefragt wird mit dem, was die Regeln heute sehen', () => {
  const { w, a, b, v } = bestand('Schieber vor dem Start öffnen', 'Schieber vor dem Start schließen', { art: 'gleich', belege: [] }, null)
  const liste = zuVergleichen(jetzt(w, b), w.daten)
  assert.deepEqual(liste.map((e) => [e.id, e.vorschlag.art, e.verdacht, e.dran]), [[a.id, 'widerspricht', true, true]])
  assert.throws(() => entscheide(w.daten, w.b, jetzt(w, b), liste, {}, JETZT), (e) => e.eigen === true && /eigene Antwort/.test(e.message))
  w.anwenden(entscheide(w.daten, w.b, jetzt(w, b), liste, { [a.id]: 'widerspricht' }, JETZT))
  const danach = w.daten.verbindung.get(v.id)
  assert.deepEqual([danach.vorschlag.art, danach.bestaetigt.art, w.daten.verbindung.size], ['widerspricht', 'widerspricht', 1])
})

// Fund 13 und 16

test('Fehlt „bearbeitet“, zählt, wer etwas aufgenommen hat, auch nach der nächsten Änderung', () => {
  const w = welt()
  const b = fertig(w)
  const { bearbeitet, ...ohne } = { ...jetzt(w, b), erfasser: [w.a.id, w.b.id] }
  w.aendere('baustein', b.id, () => ohne)
  const rechte = () => [w.a, w.b, w.fach].map((p) => darfAblegen(p, jetzt(w, b), w.daten))
  assert.deepEqual(rechte(), [true, false, true])
  w.anwenden(aendereInhalt(w.daten, b.id, { titel: 'Pumpe B3 läuft unrund' }, w.fach, JETZT))
  assert.deepEqual(jetzt(w, b).bearbeitet, [w.b.id, w.fach.id])
  assert.deepEqual(rechte(), [true, false, true])
  w.aendere('baustein', b.id, () => ohne)
  const neu = fertig(w, 'Druck schwankt. Danach den Filter gereinigt.', {}, w.c)
  sagtGleich(w, ohne, neu)
  assert.deepEqual(fuehreZusammen(ohne, neu, w.daten, JETZT).satz.bearbeitet, [w.b.id, w.c.id])
})

// Fund 17

test('Wer die Notiz im Gespräch ändert, wird nicht nach der alten gefragt', () => {
  const w = welt()
  w.notiz(w.a, '')
  const [b] = w.runde(w.a)
  const [erste] = b.gespraech
  const sage = (id, text) => w.anwenden(antworte(w.daten, w.a, b.id, id, text, JETZT))
  const offen = () => jetzt(w, b).gespraech.filter((g) => !g.zeit)
  sage(erste.id, 'Haken klemmt.')
  const alte = offen()
  assert.ok(alte.some((g) => g.frage.includes('Haken klemmt')))
  sage(erste.id, 'Motor brummt nur.')
  assert.ok(offen().length)
  for (const g of jetzt(w, b).gespraech) assert.doesNotMatch(g.frage + g.bezug.satz, /Haken/)
  // Dieselbe Frage behält ihre id, daran hängt, was dort schon angefangen steht.
  const naechste = offen().find((g) => g.schluessel === alte[0].schluessel)
  assert.equal(naechste.id, alte[0].id)
  // Was schon beantwortet ist, bleibt stehen und wird nicht noch einmal gefragt.
  sage(naechste.id, 'Die Bremse gelöst.')
  sage(erste.id, 'Seil hängt schief.')
  const da = jetzt(w, b).gespraech
  assert.equal(da.find((g) => g.id === naechste.id).antwort, 'Die Bremse gelöst.')
  assert.equal(new Set(da.map((g) => g.schluessel)).size, da.length)
  assert.ok(da.length <= 3)
  assert.deepEqual(pruefe('baustein', jetzt(w, b)), [])
})

test('Mit einem anderen Anker nennen die offenen Fragen den neuen', () => {
  const w = welt()
  w.notiz(w.a, 'Riemen quietscht. Den Riemen gespannt.', { wert: null })
  const [b] = w.runde(w.a)
  const g = b.gespraech.find((x) => x.feld === 'anker')
  for (const wert of ['Lüfter 2', 'Lüfter 3']) w.anwenden(antworte(w.daten, w.a, b.id, g.id, wert, JETZT))
  const offen = jetzt(w, b).gespraech.filter((x) => !x.zeit)
  assert.ok(offen.length)
  for (const x of offen) assert.equal(x.bezug.anker, 'Lüfter 3', x.frage)
})

// Fund 18

test('„Wüsste nicht“ füllt keine Lücke', () => {
  const w = welt()
  w.notiz(w.a, 'Druck schwankt. Zuerst den Bypass geprüft.')
  const [b] = w.runde(w.a)
  for (const t of ['wüsste nicht', 'Wüßte ich jetzt nicht.', 'da weiß ich leider nichts', 'weiß ich jetzt nicht so genau', 'wüsste keine']) {
    assert.ok(leereAntwort(t), t)
    assert.equal(fuelle(b, 'hilfsmittel', t), null, t)
  }
  for (const t of ['Genau nach Plan', 'Weiß nicht jeder: Linksgewinde', 'Nichts Genaues ohne Messuhr']) assert.ok(!leereAntwort(t), t)
})
