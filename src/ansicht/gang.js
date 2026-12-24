// Was an einem Baustein als Nächstes dran ist. Gespräch, Faden und Wissen fragen alle hier.
import { inhalt } from '../kern/entwurf.js'
import { gefahren } from '../kern/hinweise.js'
import { gegenstimmen, zuVergleichen } from '../kern/runde.js'
import { bewerte, ziel } from '../kern/stand.js'
import { daten, ich, lage } from '../lage.js'

export { ziel }
const LUECKEN = ['anker', 'ausloeser', 'schritte']
// Werkzeug, Aufpassen und Verletzungsgefahr sind drei Tipps und stehen deshalb zusammen.
const STATION = ['hilfsmittel', 'sicherheit', 'kritisch']
export const merkzettel = (b, zug) => [b.id, zug.art, zug.g?.id ?? zug.v?.id ?? zug.feld ?? ''].join('/')

// Verglichen wird der fertige Text, denn jede Änderung am Inhalt öffnet den Vergleich und die Klärung wieder. spaeter
// überspringt, was in dieser Sitzung zurückgestellt ist.
export function naechster(b, d, spaeter = lage.spaeter) {
  if (b.ruht) return null
  if (lage.wieder?.id === b.id && vergleichbar(b).length) return { art: 'vergleich' }
  const w = bewerte(b, d)
  const fehlt = new Set(w.kriterien.vollstaendig.offen.filter((o) => o.wer === 'erfasser').map((o) => o.wohin.feld))
  const felder = STATION.filter((feld) => fehlt.has(feld))
  const zuege = [
    ...b.gespraech.filter((g) => !g.antwort && !g.uebersprungen).map((g) => ({ art: 'frage', g })),
    ...LUECKEN.filter((feld) => fehlt.has(feld)).map((feld) => ({ art: 'luecke', feld })),
    ...(felder.length ? [{ art: 'station', felder }] : []),
    ...(vergleichbar(b).some((e) => e.dran) ? [{ art: 'vergleich' }] : []),
    ...streit(b, w, d).map((v) => ({ art: 'klaeren', v })),
  ].filter((z) => !spaeter.has(merkzettel(b, z)))
  if (zuege.length) return zuege[0]
  if (w.status === 'kuratiert') return null
  const offen = Object.values(w.kriterien).flatMap((k) => k.offen)
  const nein = offen.filter((o) => o.wohin.sammlung === 'karte').map((o) => d.karte.get(o.wohin.id))
  if (nein.length) return { art: 'einwand', karten: [...new Set(nein)] }
  if (!offen.length) return { art: 'freigabe' }
  const unterwegs = [...d.karte.values()].filter((k) => k.baustein === b.id && k.stand === w.stand && !k.antwort)
  // Die Frage gehört zum anderen Baustein. Fehlt hier sonst nichts, wartet niemand auf dessen Runde.
  const zug = offen.every((o) => o.vergleich) ? { art: 'vergleich' } : unterwegs.length ? { art: 'warten', karten: unterwegs } : { art: 'versand' }
  return spaeter.has(merkzettel(b, zug)) ? null : zug
}

// Rechnet je Stand, Satz und Tag nur einmal. Bei großem Bestand dauert ein Vergleich spürbar, gezeichnet wird bei jeder Taste.
export function einmal(rechne) {
  let alt = {}
  return (satz) => {
    const tag = new Date().toDateString()
    if (alt.daten !== daten() || alt.tag !== tag) alt = { daten: daten(), tag, werte: new Map() }
    if (!alt.werte.has(satz.id)) alt.werte.set(satz.id, rechne(satz))
    return alt.werte.get(satz.id)
  }
}
const unverglichen = einmal((b) => zuVergleichen(b, daten()))
const nochmal = einmal(({ b, mit }) => zuVergleichen(b, daten(), new Date(), mit))
// Was mit b noch niemand verglichen hat, Verdächtiges zuerst. Ändert jemand seine Antwort, steht dabei, worum es geht.
export const vergleichbar = (b) => (lage.wieder?.id === b.id ? nochmal({ id: [b.id, ...lage.wieder.mit].join(), b, mit: lage.wieder.mit }) : unverglichen(b))
// Was andere dazu notiert haben und was nicht dazu passt.
export const vorsicht = einmal((b) => gegenstimmen(b, daten()))

// Wer im Lauf der Zeit in b aufgegangen ist. Was jemand dort angefangen hat zu schreiben, steht noch unter dessen Kennung.
export const darin = einmal((b) => [...daten().baustein.values()].filter((x) => x.ruht && x !== b && ziel(x, daten()) === b))

// Bestätigte Widersprüche, denen noch eine gültige Klärung fehlt.
export const streit = (b, w, d) => w.kriterien.widerspruchsfrei.offen.filter((o) => o.wohin.sammlung === 'verbindung').map((o) => d.verbindung.get(o.wohin.id)).filter((v) => v.bestaetigt)

export const laufendeRunde = (p = ich()) => [...daten().runde.values()].find((r) => r.person === p?.id && !r.beendet)
export const technisch = (b) => !['innendienst', 'aussendienst'].includes(b.rolle)
export const gefahrenIn = (b) => gefahren([...inhalt(b).map((i) => i.text), ...b.anker.map((a) => a.wert)].join('\n'), technisch(b))

// Was noch im Gespräch zu tun ist, im Unterschied zu dem, was andere tun.
export const HAND = new Set(['frage', 'luecke', 'station', 'vergleich', 'klaeren'])
const REIHE = [...HAND, 'versand', 'warten', 'einwand', 'freigabe']

// Der Faden im Beispielbereich. Alles, was die Person selbst angefasst hat, trägt eine Fassung über null.
export function faden(d) {
  const angefasst = (sammlung) => [...d[sammlung].values()].filter((x) => x.rev > 0)
  const leute = [...d.person.values()].filter((p) => p.aktiv)
  const mitRekorder = leute.find((p) => p.rekorder)
  const runden = angefasst('runde')
  // Abgelegtes ist nicht geschafft, es fällt heraus.
  const themen = runden.flatMap((r) => r.bausteine.map((id) => ({ r, b: ziel(d.baustein.get(id), d) }))).filter(({ b }) => !b.ruht)
  const selbst = { text: 'Selbst etwas festhalten', wer: mitRekorder, weg: '#/erfassen' }
  if (!themen.length) return runden.length ? { ...selbst, text: 'Halte mit einem Tipp etwas fest', dann: { text: 'Gleich zur Runde', weg: '#/freitag' } } : { text: 'Starte die Freitagsrunde', wer: mitRekorder, weg: '#/freitag' }
  const stufe = ({ b }) => { const z = naechster(b, d, new Set()); return z ? REIHE.indexOf(z.art) : 99 }
  const { r, b } = themen.sort((x, y) => stufe(y) - stufe(x))[0]
  const zug = naechster(b, d, new Set())
  const kurz = b.anker[0]?.wert ?? b.titel
  if (!zug) return { text: `Geschafft. „${kurz}“ gilt jetzt als Wissen`, fertig: true, wer: null, weg: '#/wissen/' + b.id, dann: selbst }
  if (HAND.has(zug.art)) return { text: `Sprich mit dem Azubi über „${kurz}“`, wer: d.person.get(r.person), weg: '#/freitag/' + b.id }
  if (zug.art === 'versand') return { text: `Schick die Karte zu „${kurz}“ an jemanden, der das kennt`, wer: d.person.get(r.person), weg: '#/freitag/' + b.id }
  if (zug.art === 'warten') { const p = d.person.get(zug.karten[0].person); return { text: `Beantworte die Karte als „${p.name}“`, wer: p, weg: '#/pruefen' } }
  const frei = leute.find((p) => p.fachverantwortung && !b.erfasser.includes(p.id))
  if (zug.art === 'einwand') return { text: `Kläre den Einwand zu „${kurz}“`, wer: frei, weg: '#/pruefen' }
  return { text: `Gib „${kurz}“ als Fachverantwortung frei`, wer: frei, weg: '#/wissen/' + b.id }
}
