import test from 'node:test'
import assert from 'node:assert/strict'
import { SAMMLUNGEN, pruefe, wendeAn } from '../../src/kern/typen.js'
import { beispiel } from '../../src/kern/beispiel.js'
import { beantworte, briefing, buendle, starte, woche, zuVergleichen } from '../../src/kern/runde.js'
import { inhalt } from '../../src/kern/entwurf.js'
import { bewerte } from '../../src/kern/stand.js'
import { persoenliches } from '../../src/kern/hinweise.js'
import { bei } from '../../src/kern/sprache.js'

// Jeder Wochentag, der Jahreswechsel mit Woche 53, beide Zeitumstellungen und der Schalttag.
const TAGE = [
  ...Array.from({ length: 15 }, (_, i) => new Date(2026, 11, 23 + i, 9)),
  new Date(2027, 0, 1, 0, 0), new Date(2027, 0, 3, 23, 59),
  new Date(2026, 2, 29, 12), new Date(2026, 9, 25, 12), new Date(2028, 1, 29, 9), new Date(2026, 6, 17, 16),
]

const nach = (daten, name) => [...daten.person.values()].find((p) => p.name === name)
const alleRunden = (heute) => {
  let daten = beispiel(heute)
  const vorher = new Set(daten.baustein.keys())
  const runden = {}
  for (const name of ['Beispiel Montage', 'Beispiel Mechatronik', 'Beispiel Innendienst', 'Beispiel Außendienst']) {
    const person = nach(daten, name)
    runden[name] = briefing(person, daten, heute)
    const schon = new Set(daten.baustein.keys())
    daten = wendeAn(daten, starte(daten, person, heute))
    runden[name].dran = [...daten.baustein.values()].filter((b) => !schon.has(b.id)).flatMap((b) => zuVergleichen(b, daten, heute).filter((e) => e.dran)).length
  }
  return { daten, vorher, runden, neue: [...daten.baustein.values()].filter((b) => !vorher.has(b.id)) }
}

// Woher ein Satz stammen darf: die Aufnahme, eine Antwort oder eine Eingabe von Hand.
const quelltext = (daten, b, h) => h.art === 'aufnahme' ? daten.aufnahme.get(h.id)?.text : h.art === 'antwort' ? b.gespraech.find((g) => g.id === h.id)?.antwort : h.text

for (const heute of TAGE) {
  const tag = heute.toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit' })

  test(`Beispielwoche am ${tag}: Bestand vor der Runde`, () => {
    const daten = beispiel(heute)
    for (const s of SAMMLUNGEN) for (const satz of daten[s].values()) assert.deepEqual(pruefe(s, satz), [], s)
    const alt = [...daten.baustein.values()]
    assert.equal(alt.length, 9)
    assert.equal(daten.verbindung.size, 0)
    const status = alt.map((b) => [b, bewerte(b, daten)])
    for (const [b, w] of status) assert.equal(w.status, b.freigabe ? 'kuratiert' : 'klaerung', b.titel)
    assert.equal(alt.filter((b) => b.freigabe).length, 7)
    assert.ok(alt.some((b) => b.kritisch && b.freigabe && daten.person.get(b.freigabe.person).fachverantwortung))

    const karten = [...daten.karte.values()]
    const wartend = karten.filter((k) => !k.antwort)
    assert.deepEqual(wartend.map((k) => daten.person.get(k.person).rekorder), [false])
    const einwaende = karten.filter((k) => k.antwort && [k.antwort.nachvollziehbar, k.antwort.passt, k.antwort.richtig].includes('nein'))
    assert.ok(einwaende.length === 1 && einwaende[0].antwort.kommentar && !einwaende[0].abgewendet)

    // Nur die Aufnahmen der Woche sind noch frei. Sie liegen von Montag bis Donnerstag und in der Vergangenheit.
    const frei = [...daten.aufnahme.values()].filter((a) => !a.baustein)
    assert.equal(frei.length, 16)
    assert.equal(new Set(frei.map((a) => woche(new Date(a.zeitpunkt)).kennung)).size, 1)
    for (const a of frei) {
      const d = new Date(a.zeitpunkt)
      assert.ok(d < heute && d.getDay() >= 1 && d.getDay() <= 4, a.zeitpunkt)
      assert.ok(heute - d < 11.1 * 864e5, a.zeitpunkt)
    }
    assert.equal(new Set(frei.map((a) => daten.person.get(a.person).rolle)).size, 4)
    assert.ok(frei.some((a) => a.freigabe === 'privat'))
    assert.ok(frei.some((a) => !a.text && !a.ton))
    const mitNummer = frei.filter((a) => persoenliches(a.text).some((p) => p.art === 'telefon'))
    assert.deepEqual(mitNummer.map((a) => a.freigabe), ['offen'])
    assert.ok(alt.every((b) => b.aufnahmen.every((id) => new Date(daten.aufnahme.get(id).zeitpunkt) < new Date(frei[0].zeitpunkt))))
  })

  test(`Beispielwoche am ${tag}: Verbindungen, Fragen und Herkunft`, () => {
    const { daten, neue, runden } = alleRunden(heute)
    for (const s of SAMMLUNGEN) for (const satz of daten[s].values()) assert.deepEqual(pruefe(s, satz), [], s)
    const verbunden = [...daten.verbindung.values()].map((v) => [v.vorschlag.art, daten.baustein.get(v.neu).anker[0].wert, daten.baustein.get(v.alt).anker[0].wert].join(' ')).sort()
    assert.deepEqual(verbunden, ['ergaenzt Förderband 3 Förderband 3', 'ergaenzt Getriebe 2 Getriebe 2', 'praezisiert Kühltor 2 Kühltor 2', 'verwandt Retouren Retouren', 'widerspricht Pumpe B3 Pumpe B3'])
    // Beide erfahren von der Häufung, und beide behalten ihre Notiz.
    assert.deepEqual(['Beispiel Montage', 'Beispiel Mechatronik'].map((n) => runden[n].themen.filter((t) => t.haeufung).map((t) => t.aufnahmen[0].anker[0].wert)), [['Förderband 3'], ['Förderband 3']])
    assert.ok(neue.every((b) => b.erfasser.length === 1))
    assert.ok(Object.values(runden).every((r) => r.minuten <= 10 && !r.rest.length))
    assert.ok(Object.values(runden).some((r) => r.themen.some((t) => t.neu)))
    // Was auf jede Person zukommt. Steigt eine dieser Zahlen, gehört das in die Abwägung.
    assert.deepEqual(Object.values(runden).map((r) => [r.fragen, r.tipps, r.eintraege, r.minuten]), [[16, 8, 2, 10], [9, 5, 2, 6], [6, 3, 1, 4], [8, 3, 0, 5]])

    // Die Vorschau nennt genau die Einträge, nach denen danach gefragt wird.
    assert.deepEqual(Object.values(runden).map((r) => r.dran), Object.values(runden).map((r) => r.eintraege))

    for (const v of daten.verbindung.values()) {
      assert.ok(v.vorschlag.belege.length)
      for (const beleg of v.vorschlag.belege) {
        assert.ok(inhalt(daten.baustein.get(v.neu)).some((s) => s.text === beleg.neu || beleg.neu === s.text.split(', ')[0]), beleg.neu)
        if (beleg.alt) assert.ok(inhalt(daten.baustein.get(v.alt)).some((s) => s.text === beleg.alt), beleg.alt)
      }
    }

    // Kein Satz ohne Quelle: das ist die Grundregel, auch in den älteren Bausteinen mit Antworten.
    for (const b of daten.baustein.values()) for (const satz of inhalt(b)) {
      const h = b.herkunft[satz.feld].find((x) => x.text === satz.text)
      assert.ok(h, `${b.titel}: „${satz.text}“ ohne Herkunft`)
      assert.ok(quelltext(daten, b, h).includes(satz.text), `${b.titel}: „${satz.text}“ steht nicht in der Quelle`)
    }

    const mitText = new Map(neue.map((b) => [b.id, b.aufnahmen.map((id) => daten.aufnahme.get(id))]))
    for (const b of neue) {
      assert.ok(b.gespraech.length >= 1 && b.gespraech.length <= 3, b.titel)
      assert.equal(b.kritisch, null)
      const quellen = mitText.get(b.id)
      for (const g of b.gespraech) {
        assert.match(g.frage, /[.?!]$/)
        assert.doesNotMatch(g.frage, /undefined|null|NaN|\[object|\s\s|„“|\.\.|\?\?/)
        assert.ok(g.frage.includes(bei(b.anker[0])), g.frage)
        assert.match(g.frage, /Montag|Dienstag|Mittwoch|Donnerstag/)
        if (g.feld === 'notiz') continue
        // Der eigene Satz steht wörtlich da, bis auf ein Ordnungswort oder den ersten Buchstaben. Beim zweiten Mal reicht sein Anfang.
        const satz = inhalt(b).map((s) => s.text.replace(/^(?:danach|dann) /i, '').slice(1, 45))
        assert.ok(satz.some((s) => g.frage.includes(s)), g.frage)
        assert.ok(quellen.length)
      }
    }
  })
}

test('Private und unentschiedene Aufnahmen tauchen nirgends auf', () => {
  const { daten, runden } = alleRunden(TAGE[2])
  const gesperrt = [...daten.aufnahme.values()].filter((a) => a.freigabe !== 'freitag')
  assert.equal(gesperrt.length, 3)
  assert.ok(gesperrt.every((a) => !a.baustein))
  const sichtbar = JSON.stringify([[...daten.baustein.values()], [...daten.verbindung.values()], Object.values(runden).map((r) => r.themen)])
  for (const a of gesperrt) assert.ok(!sichtbar.includes(a.text) && !sichtbar.includes(a.id), a.text)
  assert.doesNotMatch(sichtbar, /3920011|Muster|Rückruf|nachtragen/)
  assert.equal(runden['Beispiel Innendienst'].unentschieden.length, 1)
})

test('Gebündelt wird unabhängig von der Reihenfolge der Eingabe', () => {
  const daten = beispiel(TAGE[2])
  const frei = [...daten.aufnahme.values()].filter((a) => !a.baustein)
  const bild = (liste) => buendle(liste).map((e) => e.aufnahmen.map((a) => a.id).sort().join()).sort()
  assert.deepEqual(bild(frei.toReversed()), bild(frei))
})

test('Der ganze Weg am Beispiel: alle Fragen beantwortet, jede Antwort bleibt wörtlich', () => {
  const { daten, neue } = alleRunden(TAGE[2])
  for (const b of neue) {
    let x = b
    for (const g of b.gespraech) x = beantworte(x, g, 'Erst messen, dann entscheiden.', TAGE[2])
    assert.ok(inhalt(x).map((s) => s.text).join(', ').includes('Erst messen, dann entscheiden'), b.titel)
    assert.deepEqual(pruefe('baustein', x), [])
  }
  assert.ok(daten.runde.size >= 4)
})
