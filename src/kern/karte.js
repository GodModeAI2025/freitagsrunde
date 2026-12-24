import { ANKER, meldung, neu, pruefe } from './typen.js'
import { persoenliches } from './hinweise.js'
import { darfPruefen, kern, klaerungenVon, stand, warumAbgelegt, zaehltNoch, ziel } from './stand.js'

export const PRUEFFRAGEN = [
  { id: 'nachvollziehbar', frage: 'Könnte jemand, der neu ist, das ohne Rückfrage nachmachen?' },
  { id: 'passt', frage: 'Passt es zu dem, was du kennst?' },
  { id: 'richtig', frage: 'Ist es fachlich richtig und aktuell?' },
]
export const URTEILE = [{ id: 'ja', titel: 'Ja' }, { id: 'nein', titel: 'Nein' }, { id: 'unsicher', titel: 'Unsicher' }]
export const ERFAHRUNG = [
  { id: 'selbst', titel: 'Das habe ich selbst schon gemacht' },
  { id: 'kenne', titel: 'Das kenne ich vom Zusehen oder Hörensagen' },
  { id: 'nein', titel: 'Damit hatte ich noch nicht zu tun' },
]

const KENNUNG = 'FRA1.'
const LAENGE = 8192

export function karteAus(baustein, daten, { person, weg, namen = false, jetzt = new Date() }) {
  const { ok, gruende } = darfPruefen(person, baustein, daten)
  if (!ok) throw meldung(gruende[0])
  const heute = stand(baustein, daten)
  if ([...daten.karte.values()].some((k) => k.baustein === baustein.id && k.person === person.id && k.stand === heute)) throw meldung('Diese Person hat zu dieser Fassung schon eine Karte.')
  const zeit = jetzt.toISOString()
  const satz = neu('karte', { baustein: baustein.id, stand: heute, kern: kern(baustein), person: person.id, weg, verschickt: zeit, erstellt: zeit, geaendert: zeit })
  const b = structuredClone(baustein)
  const inhalt = {
    kennung: 'freitagsrunde-karte/1', karte: satz.id, stand: heute, titel: b.titel, anker: b.anker, ausloeser: b.ausloeser,
    schritte: b.schritte.map(({ text, woran }) => ({ text, woran })), hilfsmittel: b.hilfsmittel, sicherheit: b.sicherheit,
    bedingungen: b.bedingungen, stolperstellen: b.stolperstellen, kritisch: b.kritisch, klaerungen: klaerungenVon(b, daten),
    erfasser: namen ? b.erfasser.map((id) => daten.person.get(id)?.name).filter(Boolean) : [],
  }
  const texte = [b.titel, ...b.anker.map((a) => a.wert), b.ausloeser, ...inhalt.schritte.flatMap((s) => [s.text, s.woran]), ...b.hilfsmittel.liste, ...b.sicherheit.liste, b.bedingungen, b.stolperstellen, ...inhalt.klaerungen]
  const funde = persoenliches(texte.join('\n'))
  return { satz, inhalt, hinweise: funde.filter((f, i) => funde.findIndex((g) => g.fund === f.fund) === i) }
}

// Auch ein Nein ist eine Entscheidung. Wer prüft, bestätigt sie mit und muss sie sehen.
export const einstufung = (kritisch) => (kritisch === null ? 'Ob es sicherheitskritisch ist, hat noch niemand eingestuft' : `Als ${kritisch ? '' : 'nicht '}sicherheitskritisch eingestuft`)

export function alsNachricht(inhalt) {
  const block = (titel, text) => (text ? [`${titel}:`, text, ''] : [])
  const nennung = (n) => (n.keine ? 'Keine nötig' : n.liste.map((t) => `- ${t}`).join('\n') || 'Noch offen')
  return [
    'Kannst du dir das kurz ansehen? Es dauert etwa eine Minute.', '',
    inhalt.titel, inhalt.anker.map((a) => `${ANKER.find((x) => x.id === a.typ).titel}: ${a.wert}`).join(', '),
    einstufung(inhalt.kritisch), '',
    ...block('Woran man es erkennt', inhalt.ausloeser),
    ...block('Schritte', inhalt.schritte.map((s, i) => `${i + 1}. ${s.text}${s.woran ? `\n   Woran man es merkt: ${s.woran.replace(/\n/g, ' ')}` : ''}`).join('\n')),
    ...block('Hilfsmittel', nennung(inhalt.hilfsmittel)),
    ...block('Sicherheit', nennung(inhalt.sicherheit)),
    ...block('Wann es gilt', inhalt.bedingungen),
    ...block('Was leicht falsch läuft', inhalt.stolperstellen),
    ...block('Wann welcher Weg gilt', inhalt.klaerungen.join('\n')),
    ...(inhalt.erfasser.length ? [`Erfasst von: ${inhalt.erfasser.join(', ')}`, ''] : []),
    'Bitte antworte kurz auf diese Fragen, jeweils mit ja, nein oder unsicher:',
    ...PRUEFFRAGEN.map((f, i) => `${i + 1}. ${f.frage}`),
    '4. Hast du das selbst schon gemacht?', '',
    'Wenn etwas nicht stimmt, schreib bitte dazu, was.',
  ].join('\n').replace(/\n{3,}/g, '\n\n')
}

// Feste Feldliste, dieselbe Prüfung wie im Speicher: Der Teil ohne Karte und Stand ist eine normale Antwort.
function pruefeAntwort(a) {
  if (typeof a !== 'object' || !a || Array.isArray(a)) return false
  const { karte, stand: s, ...rest } = a
  const antwort = { ...rest, uebertragen: false, einwand: null }
  if ('uebertragen' in rest || 'einwand' in rest) return false
  const zeit = new Date(0).toISOString()
  const probe = { id: karte, rev: 0, erstellt: zeit, geaendert: zeit, baustein: karte, stand: s, person: karte, weg: 'app', verschickt: zeit, antwort }
  return /^[0-9a-f]{16}$/.test(s) && !pruefe('karte', probe).length
}

export function alsCode(antwort) {
  if (!pruefeAntwort(antwort)) throw meldung('Die Antwort ist unvollständig.')
  const bytes = new TextEncoder().encode(JSON.stringify(antwort))
  return KENNUNG + btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// Der Code hat kein Endzeichen. Was aus einer Mail dahinter klebt, wird mitgelesen und nach der schließenden Klammer verworfen.
function entziffere(roh) {
  const zeichen = roh.replace(/[^A-Za-z0-9_-]/g, '').slice(0, LAENGE)
  const kurz = zeichen.slice(0, zeichen.length - (zeichen.length % 4 === 1 ? 1 : 0)).replace(/-/g, '+').replace(/_/g, '/')
  const bytes = Uint8Array.from(atob(kurz), (z) => z.charCodeAt(0))
  for (let i = bytes.indexOf(125); i >= 0; i = bytes.indexOf(125, i + 1)) {
    try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, i + 1))) } catch { /* noch nicht das Ende */ }
  }
  return null
}

export function liesAntwort(text) {
  const start = text.indexOf(KENNUNG)
  if (start < 0) return { ok: false, grund: 'Darin steckt kein Antwortcode. Er beginnt mit FRA1.' }
  // Bis zum ersten Zeichen, das weder zum Code noch zu einem Umbruch oder Zitatzeichen gehört.
  const roh = text.slice(start + KENNUNG.length).match(/^[A-Za-z0-9_\-\s>|\u00ad\u200b]*/)[0]
  const antwort = entziffere(roh)
  if (!antwort) return { ok: false, grund: 'Der Antwortcode ist unvollständig. Kopiere ihn bitte noch einmal ganz.' }
  if (!pruefeAntwort(antwort)) return { ok: false, grund: 'Der Antwortcode enthält etwas, das nicht hineingehört. Er wurde nicht übernommen.' }
  return { ok: true, antwort }
}

export function nimmAn(antwort, daten, { uebertragen = false } = {}) {
  if (!pruefeAntwort(antwort)) return { ok: false, grund: 'Die Antwort ist unvollständig.' }
  const { karte: id, stand: s, ...rest } = antwort
  const karte = daten.karte.get(id)
  const baustein = karte && daten.baustein.get(karte.baustein)
  if (!karte || !baustein) return { ok: false, grund: 'Zu dieser Antwort gibt es hier keine Karte. Vielleicht wurde sie auf einem anderen Gerät verschickt.' }
  if (karte.stand !== s) return { ok: false, grund: 'Die Antwort passt nicht zu der Fassung, die verschickt wurde.' }
  const doppelt = 'Auf diese Karte gibt es schon eine Antwort.'
  if (karte.antwort) return { ok: false, grund: doppelt }
  return {
    ok: true,
    veraltet: !zaehltNoch(karte, rest, baustein, daten),
    abgelegt: baustein.ruht && { grund: warumAbgelegt(baustein, daten), nach: [ziel(baustein, daten)].find((b) => b !== baustein) ?? null },
    aenderungen: [{ sammlung: 'karte', id, wie: (k) => {
      if (k.antwort) throw meldung(doppelt)
      return { ...k, antwort: { ...rest, uebertragen, einwand: null } }
    } }],
  }
}
