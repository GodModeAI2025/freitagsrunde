import { INHALT, VERBINDUNGSARTEN, meldung } from './typen.js'
import { leereAntwort, zeilen } from './entwurf.js'
import { amSelbenAnker } from './worte.js'
import { an } from './sprache.js'

const liste = (x) => [...(x.values?.() ?? x)]

// FNV-1a mit 64 Bit. Erkennt Änderungen, schützt nicht vor Fälschung.
function abdruck(text) {
  let h = 0xcbf29ce484222325n
  for (const byte of new TextEncoder().encode(text)) h = BigInt.asUintN(64, (h ^ BigInt(byte)) * 0x100000001b3n)
  return h.toString(16).padStart(16, '0')
}

const inhaltVon = (b) => INHALT.map((f) => (f === 'schritte' ? b.schritte.map((s) => [s.text, s.woran]) : f === 'anker' ? b.anker.map((a) => [a.typ, a.wert]) : typeof b[f] === 'object' && b[f] ? [b[f].keine, b[f].liste] : b[f]))

export const kern = (baustein) => abdruck(JSON.stringify(inhaltVon(baustein)))

// Wer in einem anderen aufgegangen ist, zählt nirgends mit. Was zu ihm gesagt wurde, steht dann bei dem anderen.
export const aufgegangen = (b) => Boolean(b?.ruht?.in)
// Jede Zeile für sich und einmal: Zwei Klärungen ergeben so vor und nach dem Zusammenführen denselben Stand.
export const klaerungenVon = (baustein, daten) => [...new Set(liste(daten.verbindung)
  .filter((v) => (v.neu === baustein.id || v.alt === baustein.id) && v.bestaetigt?.art === 'widerspricht' && v.klaerung && !aufgegangen(daten.baustein.get(v.neu === baustein.id ? v.alt : v.neu)))
  .flatMap((v) => zeilen(v.klaerung.text)))].sort()

export const stand = (baustein, daten) => abdruck(JSON.stringify([inhaltVon(baustein), klaerungenVon(baustein, daten)]))

// Die Antwort gilt den beiden Texten, die dabei zu sehen waren.
export const abdruecke = (v, daten) => ({ kernNeu: kern(daten.baustein.get(v.neu)), kernAlt: kern(daten.baustein.get(v.alt)) })
// Woran sich erkennen lässt, ob jemand noch dasselbe vor sich hat: beim Baustein der Text, bei der Verbindung Antwort und Klärung.
// Zwei ids mit Leerzeichen stehen für alles, was zwischen den beiden schon geantwortet ist. Ein bloßer Vorschlag ist keine Antwort.
export function fassung(id, daten) {
  const [b, v] = [daten.baustein.get(id), daten.verbindung.get(id)]
  if (b || v) return b ? kern(b) : [v.bestaetigt?.zeit, v.klaerung?.zeit, v.klaerung?.text].join()
  const [x, y] = id.split(' ')
  return y ? liste(daten.verbindung).filter((z) => z.bestaetigt && [z.neu, z.alt].includes(x) && [z.neu, z.alt].includes(y)).map((z) => fassung(z.id, daten)).sort().join(' ') : ''
}
// Ältere Antworten tragen keinen Abdruck und zählen. Bevor sich ein Text ändert, bekommen sie den von bisher.
export const gestempelt = (v, daten) => (v.bestaetigt && !v.bestaetigt.kernNeu ? { ...v, bestaetigt: { ...v.bestaetigt, ...abdruecke(v, daten) } } : v)
function seitherAnders({ neu, alt, bestaetigt }, daten) {
  return bestaetigt?.kernNeu ? [[neu, bestaetigt.kernNeu], [alt, bestaetigt.kernAlt]].filter(([id, k]) => daten.baustein.has(id) && kern(daten.baustein.get(id)) !== k).map(([id]) => id) : []
}
// Die Einordnung, die noch gilt, sonst null. Ein Widerspruch bleibt einer, seine Klärung prüft geklaert.
export const einordnung = (v, daten) => (v.bestaetigt && (v.bestaetigt.art === 'widerspricht' || !seitherAnders(v, daten).length) ? v.bestaetigt.art : null)
// Gehört die offene Frage diesem Baustein? Sie gehört dem, der sich seit der Antwort geändert hat, sonst dem neueren oder beiden.
export const fragt = (v, id, daten) => { const l = seitherAnders(v, daten); return l.length === 1 ? l[0] === id : v.neu === id || Boolean(v.beide) }

// Zusammengeführt lebt ein Baustein im älteren weiter, und dieser vielleicht in einem noch älteren. schon bricht einen Kreis ab.
export function ziel(b, daten, schon = []) {
  const weiter = aufgegangen(b) && daten.baustein.get(b.ruht.in)
  return weiter && !schon.includes(weiter) ? ziel(weiter, daten, [...schon, b]) : b
}
// Der gemeinsame heißt heute vielleicht anders als beim Zusammenführen, oder er ist selbst weitergegangen.
export const warumAbgelegt = (b, daten) => (aufgegangen(b) ? `Zusammengeführt mit „${ziel(b, daten).titel}“` : b.ruht.grund)
// Was jemand zu einem Aufgegangenen sagt oder schreibt, gälte nirgends. Ein zweites Fenster weiß davon vielleicht noch nichts.
export function verlangeDa(daten, ...ids) {
  const b = ids.map((id) => daten.baustein.get(id)).find(aufgegangen)
  if (b) throw Object.assign(meldung(`„${b.titel}“ ist inzwischen mit einem anderen Baustein zusammengeführt. Weiter geht es dort.`), { hin: ziel(b, daten).id })
}

const FRAGEN = ['nachvollziehbar', 'passt', 'richtig']
const hatNein = (k) => FRAGEN.some((f) => k.antwort[f] === 'nein')
// Durfte diese Person damals als Fachverantwortung handeln? Wer sie später abgibt, entwertet nichts.
const fachAm = (p, zeit) => Boolean(p?.fachverantwortung || (p?.fachBis && zeit <= p.fachBis))
// Auch aus einer eingelesenen Datei zählt eine Klärung nur, wenn diese Person sie geben durfte.
const abgewendet = (k, b, daten) => {
  const e = k.antwort.einwand
  return Boolean(e && e.person !== k.person && !b.erfasser.includes(e.person) && fachAm(daten.person.get(e.person), e.zeit))
}
// Nie zählt das Urteil von jemandem, der miterfasst hat.
const urteileZu = (b, daten) => liste(daten.karte).filter((k) => k.baustein === b.id && k.antwort && daten.person.has(k.person) && !b.erfasser.includes(k.person))
// Ein Nein gilt dem Inhalt, eine Klärung allein räumt es nicht weg.
const zumInhalt = (b, daten, heute = stand(b, daten), inhalt = kern(b)) => urteileZu(b, daten).filter((k) => k.stand === heute || k.kern === inhalt)
// Je Person und Frage zählt die jüngste Antwort. Ein Nein nimmt nur ein Ja zurück, kein „Unsicher“ und keine Antwort auf
// eine ältere Karte.
const ueberholt = (k, frage, alle) => alle.some((x) => x.person === k.person && x.antwort.zeit > k.antwort.zeit && x.verschickt >= k.verschickt && (x.antwort[frage] !== 'unsicher' || k.antwort[frage] !== 'nein'))
const sagt = (k, frage, was, alle) => k.antwort[frage] === was && !ueberholt(k, frage, alle)
const einwaende = (b, daten, alle) => alle.filter((k) => FRAGEN.some((f) => sagt(k, f, 'nein', alle)) && !abgewendet(k, b, daten))
export const offeneEinwaende = (b, daten) => einwaende(b, daten, zumInhalt(b, daten))
// Zählt eine Antwort auf diese Karte noch?
export const zaehltNoch = (karte, antwort, b, daten) => karte.stand === stand(b, daten) || (hatNein({ antwort }) && karte.kern === kern(b))

const LUECKEN = [
  ['anker', (b) => b.anker.length, 'Es fehlt, wo oder wobei das gilt.'],
  ['ausloeser', (b) => b.ausloeser.trim(), 'Es fehlt, woran man den Fall erkennt.'],
  ['schritte', (b) => b.schritte.length, 'Es fehlt, was zu tun ist.'],
  ['hilfsmittel', (b) => b.hilfsmittel.keine || b.hilfsmittel.liste.length, 'Hilfsmittel sind offen. Nenne sie oder wähle „Keine nötig“.'],
  ['sicherheit', (b) => b.sicherheit.keine || b.sicherheit.liste.length, 'Sicherheit ist offen. Nenne, worauf zu achten ist, oder wähle „Keine nötig“.'],
  ['kritisch', (b) => b.kritisch !== null, 'Es ist noch nicht entschieden, ob das sicherheitskritisch ist.'],
]

export function geklaert(v, daten) {
  if (!v.klaerung) return false
  const [neu, alt] = [daten.baustein.get(v.neu), daten.baustein.get(v.alt)]
  const p = v.klaerung.person
  if (![neu, alt].some((b) => b?.erfasser.includes(p)) && !fachAm(daten.person.get(p), v.klaerung.zeit)) return false
  return Boolean(neu && alt && kern(neu) === v.klaerung.kernNeu && kern(alt) === v.klaerung.kernAlt)
}

// Womit b verglichen sein muss: jeder andere, nicht abgelegte Baustein am selben Anker. Nur eine Antwort zählt, nie das
// Schweigen der Regeln.
export function amAnker(b, daten) {
  const meine = liste(daten.verbindung).filter((v) => v.neu === b.id || v.alt === b.id)
  return liste(daten.baustein).filter((x) => x.id !== b.id && !x.ruht && amSelbenAnker(x, b)).map((x) => {
    const verbindungen = meine.filter((v) => v.neu === x.id || v.alt === x.id)
    return { baustein: x, verbindungen, verglichen: verbindungen.length > 0 && verbindungen.every((v) => einordnung(v, daten)) }
  })
}

function kriterien(b, daten, heute) {
  const alle = zumInhalt(b, daten, heute)
  const ja = (frage) => alle.filter((k) => k.stand === heute && sagt(k, frage, 'ja', alle))
  const nein = einwaende(b, daten, alle)
  const einwand = (frage, text) => nein.filter((k) => sagt(k, frage, 'nein', alle)).map((k) => ({ text, wer: 'fach', wohin: { sammlung: 'karte', id: k.id, feld: frage } }))
  const hier = (feld) => ({ sammlung: 'baustein', id: b.id, feld })

  const vollstaendig = LUECKEN.filter(([, da]) => !da(b)).map(([feld, , text]) => ({ text, wer: 'erfasser', wohin: hier(feld) }))
  vollstaendig.push(...einwand('nachvollziehbar', 'Jemand kann den Ablauf nicht nachvollziehen.'))
  if (!ja('nachvollziehbar').length) vollstaendig.push({ text: 'Noch niemand aus dem Kollegium hat bestätigt, dass man es ohne Rückfrage versteht.', wer: 'peer', wohin: hier('karte') })

  const nachbarn = amAnker(b, daten)
  const ohne = nachbarn.filter((n) => !n.verglichen).map((n) => n.baustein)
  const widerspruchsfrei = []
  if (!b.anker.length) widerspruchsfrei.push({ text: 'Ohne Anker lässt sich das mit nichts vergleichen.', wer: 'erfasser', wohin: hier('anker') })
  // Nur dieser Punkt trägt vergleich. Er sperrt eine neue Freigabe, nimmt aber keine alte weg.
  if (ohne.length) widerspruchsfrei.push({ text: `Mit ${ohne.length === 1 ? '1 Eintrag' : `${ohne.length} Einträgen`} ${b.anker.filter((k) => ohne.some((x) => amSelbenAnker(x, { anker: [k] }))).map(an).join(' und ')} noch nicht verglichen.`, wer: 'erfasser', wohin: hier('vergleich'), vergleich: ohne.map((x) => x.id) })
  for (const v of liste(daten.verbindung)) {
    if (v.neu !== b.id && v.alt !== b.id) continue
    const andere = daten.baustein.get(v.neu === b.id ? v.alt : v.neu)
    if (andere?.ruht) continue
    const wohin = { sammlung: 'verbindung', id: v.id, feld: '' }
    if (!v.bestaetigt) {
      // Ob sich seit der Antwort etwas geändert hat, zählt nur am selben Anker, siehe amAnker. An einem anderen Anker trifft der bloße Vorschlag nur den Baustein, den er fragt, der andere behält seinen Status.
      if (fragt(v, b.id, daten) && !nachbarn.some((n) => n.baustein === andere)) widerspruchsfrei.push({ text: `Die Verbindung zu „${andere?.titel ?? 'einem fehlenden Baustein'}“ ist noch nicht eingeordnet.`, wer: 'erfasser', wohin })
    } else if (v.bestaetigt.art === 'widerspricht' && !geklaert(v, daten)) {
      const titel = `„${andere?.titel ?? 'einem fehlenden Baustein'}“`
      widerspruchsfrei.push({ text: !v.klaerung ? `Im Widerspruch zu ${titel}. Es fehlt, wann welcher Weg gilt.` : v.klaerung.kernNeu ? `Seit der Klärung mit ${titel} hat sich ein Baustein geändert. Bitte noch einmal ansehen.` : `Die Klärung mit ${titel} hat nach dem Zusammenführen noch niemand bestätigt.`, wer: 'fach', wohin })
    }
  }
  widerspruchsfrei.push(...einwand('passt', 'Jemand kennt es anders.'))

  const richtig = einwand('richtig', 'Jemand hält das für falsch.')
  if (!ja('richtig').some((k) => k.antwort.erfahrung === 'selbst')) richtig.push({ text: 'Es fehlt die Bestätigung von jemandem, der das selbst schon gemacht hat.', wer: 'peer', wohin: hier('karte') })

  const k = Object.fromEntries(Object.entries({ vollstaendig, widerspruchsfrei, richtig }).map(([name, offen]) => [name, { ok: !offen.length, offen }]))
  // Für die Anzeige: was sonst noch an diesem Anker steht, und wer womit verglichen hat.
  Object.assign(k.widerspruchsfrei, { andere: nachbarn.map((n) => n.baustein.id), verglichen: nachbarn.filter((n) => n.verglichen).map((n) => ({ mit: n.baustein.id, ...n.verbindungen.at(-1).bestaetigt })) })
  return k
}

function persoenlicheGruende(person, b, zeit) {
  const gruende = []
  if (!person?.aktiv) gruende.push('Diese Person ist nicht mehr aktiv.')
  if (b.erfasser.includes(person?.id)) gruende.push('Wer den Baustein mit erfasst hat, gibt ihn nicht selbst frei.')
  if (b.kritisch === true && !fachAm(person, zeit)) gruende.push('Sicherheitskritisches gibt nur eine Person mit Fachverantwortung frei.')
  return gruende
}

export function bewerte(baustein, daten) {
  const heute = stand(baustein, daten)
  const k = kriterien(baustein, daten, heute)
  const f = baustein.freigabe
  // Auch eine eingelesene Freigabe gilt nur, wenn diese Person sie geben durfte. Später nicht mehr aktiv zu sein, schadet nicht.
  const frei = f && f.stand === heute && Object.values(k).every((x) => x.offen.every((o) => o.vergleich)) && daten.person.has(f.person) && !persoenlicheGruende({ ...daten.person.get(f.person), aktiv: true }, baustein, f.zeit).length
  const unterwegs = liste(daten.karte).some((x) => x.baustein === baustein.id)
  return { status: frei ? 'kuratiert' : unterwegs ? 'klaerung' : 'entwurf', stand: heute, kriterien: k }
}

export function darfFreigeben(person, baustein, daten) {
  const gruende = persoenlicheGruende(person, baustein)
  if (baustein.ruht) gruende.push('Der Baustein ist abgelegt.')
  const { status, kriterien: k } = bewerte(baustein, daten)
  if (status === 'kuratiert') gruende.push('Der Baustein ist schon freigegeben.')
  gruende.push(...Object.values(k).flatMap((x) => x.offen.map((o) => o.text)))
  return { ok: !gruende.length, gruende }
}

export function darfPruefen(person, baustein, daten) {
  const gruende = []
  if (!person?.aktiv) gruende.push('Diese Person ist nicht mehr aktiv.')
  if (baustein.erfasser.includes(person?.id)) gruende.push('Wer den Baustein mit erfasst hat, prüft ihn nicht selbst.')
  if (baustein.ruht) gruende.push('Der Baustein ist abgelegt.')
  return { ok: !gruende.length, gruende }
}

function verlange(bedingung, text) {
  if (!bedingung) throw meldung(text)
}

export function gibFrei(baustein, person, daten, jetzt = new Date()) {
  const { ok, gruende } = darfFreigeben(person, baustein, daten)
  verlange(ok, gruende[0])
  return { ...baustein, freigabe: { stand: stand(baustein, daten), person: person.id, zeit: jetzt.toISOString() } }
}

// Der Klärungssatz bleibt beim Umordnen stehen, zählt aber nur, solange „widerspricht“ gilt.
// Ohne daten entsteht eine Antwort wie in älteren Beständen, ohne Abdruck.
export function bestaetige(verbindung, art, person, jetzt = new Date(), daten) {
  verlange(art === 'keine' || VERBINDUNGSARTEN.some((v) => v.id === art), 'Diese Einordnung gibt es nicht.')
  verlange(person?.aktiv, 'Diese Person ist nicht mehr aktiv.')
  if (daten) verlangeDa(daten, verbindung.neu, verbindung.alt)
  const { beide, ...rest } = verbindung // Mit einer Antwort schuldet niemand mehr eine.
  return { ...rest, bestaetigt: { art, person: person.id, zeit: jetzt.toISOString(), ...(daten && abdruecke(verbindung, daten)) } }
}

// Welche Bausteine verlieren zwischen zwei Beständen ihre Freigabe oder zählende Antworten? Wer aufgeht, verliert sie, wenn der
// gemeinsame sie nicht auch hat, von Hand Abgelegte zählen nicht. Betroffen ist nur, wer sich geändert hat oder mit so jemandem
// verbunden ist. Alle zu bewerten, dauerte bei großem Bestand Sekunden.
export function faellt(vorher, danach, ids) {
  const anders = (sammlung, id) => vorher[sammlung].get(id) !== danach[sammlung].get(id)
  const betroffen = ids ?? new Set([...liste(vorher.baustein).map((b) => b.id).filter((id) => anders('baustein', id)), ...liste(danach.verbindung).filter((v) => anders('verbindung', v.id) || [v.neu, v.alt].some((id) => anders('baustein', id))).flatMap((v) => [v.neu, v.alt])])
  const frei = (b, d) => Boolean(b.freigabe) && bewerte(b, d).status === 'kuratiert'
  const zaehlend = (b, d) => urteileZu(b, d).filter((k) => zaehltNoch(k, k.antwort, b, d)).length
  return [...betroffen].map((id) => vorher.baustein.get(id)).filter((b) => {
    const nun = ziel(danach.baustein.get(b?.id), danach)
    return nun && !b.ruht && !nun.ruht && ((frei(b, vorher) && !frei(nun, danach)) || zaehlend(nun, danach) < zaehlend(b, vorher))
  })
}
// Und wenn diese Verbindung anders eingeordnet wird?
export const wegfall = (v, art, daten) => faellt(daten, { ...daten, verbindung: new Map(daten.verbindung).set(v.id, { ...v, bestaetigt: { ...v.bestaetigt, art } }) }, [v.neu, v.alt])

export const darfEinordnen = (person, v, daten) => Boolean(person?.aktiv && (person.fachverantwortung || [v.neu, v.alt].some((id) => daten.baustein.get(id)?.erfasser.includes(person.id))))

export function klaere(verbindung, text, person, daten, jetzt = new Date()) {
  const [neu, alt] = [daten.baustein.get(verbindung.neu), daten.baustein.get(verbindung.alt)]
  verlange(verbindung.bestaetigt?.art === 'widerspricht', 'Zu klären gibt es nur einen bestätigten Widerspruch.')
  verlange(neu && alt, 'Einer der beiden Bausteine fehlt.')
  verlangeDa(daten, neu.id, alt.id)
  verlange(text.trim() && !leereAntwort(text), 'Schreib dazu, wann welcher Weg gilt.')
  verlange(darfEinordnen(person, verbindung, daten), 'Klären kann das, wer einen der beiden Wege erfasst hat oder Fachverantwortung trägt.')
  return { ...verbindung, klaerung: { text: text.trim(), person: person.id, zeit: jetzt.toISOString(), kernNeu: kern(neu), kernAlt: kern(alt) } }
}

export function wendeEinwandAb(karte, grund, person, daten, jetzt = new Date()) {
  const b = daten.baustein.get(karte.baustein)
  verlange(karte.antwort && hatNein(karte), 'Auf dieser Karte steht kein Einwand.')
  verlange(!b || !abgewendet(karte, b, daten), 'Dieser Einwand ist schon geklärt.')
  verlange(person?.aktiv && person.fachverantwortung, 'Einen Einwand klärt nur eine Person mit Fachverantwortung.')
  verlange(b && !b.erfasser.includes(person.id), 'Wer den Baustein mit erfasst hat, klärt keinen Einwand dagegen.')
  verlange(person.id !== karte.person, 'Den eigenen Einwand klärt jemand anderes.')
  verlange(grund.trim(), 'Schreib dazu, warum der Einwand erledigt ist.')
  return { ...karte, antwort: { ...karte.antwort, einwand: { person: person.id, grund: grund.trim(), zeit: jetzt.toISOString() } } }
}

// Ein abgelegter Baustein hält keinen anderen mehr auf. Deshalb legt niemand fremde ab, um einen Widerspruch loszuwerden,
// auch nicht, wer daran nur etwas geändert hat. In älteren Beständen steht das nicht dabei, dort zählt, wer etwas aufgenommen hat.
export const nurBearbeitet = (b, daten) => b.bearbeitet ?? b.erfasser.filter((p) => !b.aufnahmen.some((id) => daten.aufnahme.get(id)?.person === p))
const hatFestgehalten = (person, b, daten) => b.erfasser.includes(person.id) && !nurBearbeitet(b, daten).includes(person.id)
export const darfAblegen = (person, b, daten) => Boolean(person?.aktiv && (person.fachverantwortung || hatFestgehalten(person, b, daten)))
const NICHT_DEINER = 'Ablegen und hervorholen kann das, wer den Baustein selbst festgehalten hat oder Fachverantwortung trägt. Etwas daran zu ändern, reicht nicht.'
export function legeAb(b, grund, person, daten, jetzt = new Date()) {
  verlange(darfAblegen(person, b, daten), NICHT_DEINER)
  verlangeDa(daten, b.id)
  verlange(!b.ruht, 'Der Baustein ist schon abgelegt.')
  verlange(grund.trim(), 'Schreib kurz dazu, warum.')
  return { ...b, ruht: { grund: grund.trim(), zeit: jetzt.toISOString() } }
}
export function holeHervor(b, person, daten) {
  verlange(darfAblegen(person, b, daten), NICHT_DEINER)
  return { ...b, ruht: null }
}

export function aenderePerson(p, werte, jetzt = new Date()) {
  const danach = { ...p, ...werte }
  return { ...danach, fachBis: danach.fachverantwortung ? null : p.fachverantwortung ? jetzt.toISOString() : p.fachBis ?? null }
}
