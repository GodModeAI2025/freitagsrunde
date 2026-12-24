import { ANKER, ROLLEN } from './typen.js'

// Satzteile für die Fragen. Fremde Wörter werden nie gebeugt: Passt eine Notiz nicht sicher in den Satz, steht sie als Zitat da.

const TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
const mitternacht = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())

// „Am Dienstag“ gilt nur für die letzten sieben Tage, sonst wäre der falsche Dienstag gemeint.
export function wann(zeitpunkt, jetzt) {
  const d = new Date(zeitpunkt)
  const tage = Math.round((mitternacht(jetzt) - mitternacht(d)) / 864e5)
  if (!tage) return 'Heute'
  if (tage > 0 && tage < 7) return `Am ${TAGE[d.getDay()]}`
  const montag = mitternacht(jetzt)
  montag.setDate(montag.getDate() - ((montag.getDay() + 6) % 7) - 7)
  if (d >= montag && d <= jetzt) return `Am ${TAGE[d.getDay()]} letzter Woche`
  if (tage >= 0 && tage < 45) return `Am ${d.getDate()}. ${MONATE[d.getMonth()]}`
  if (tage >= 0 && tage < 330) return `Im ${MONATE[d.getMonth()]}`
  return `Im ${MONATE[d.getMonth()]} ${d.getFullYear()}`
}

export const uhrzeit = (zeitpunkt) => {
  const d = new Date(zeitpunkt)
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')} Uhr`
}

export const jemand = (rolle) => `jemand ${ROLLEN.find((r) => r.id === rolle)?.aus ?? 'aus dem Kollegium'}`

const NOMEN = {
  f: 'pumpe anlage maschine station presse halle batterie linie weiche klappe walze säge fräse bühne winde rampe tür kammer zelle klemme welle düse lampe filiale baustelle zentrale werkstatt trommel feder kette bremse platine kamera brücke leuchte schranke elektronik mechanik hydraulik pneumatik'.split(' '),
  m: 'kompressor motor schrank kessel lüfter aufzug kran filter turm raum sensor fühler regler brenner verteiler behälter tank antrieb umrichter taster schalter stapler roboter keller speicher server schacht generator bypass trafo wechsler tauscher kanal zähler riemen schieber mischer förderer trockner kühler melder geber stecker schlauch hahn zylinder schütz auftrag'.split(' '),
  n: 'ventil band tor gerät getriebe werk lager netz haus gebläse becken relais display portal büro gebäude dach rad kabel modul netzteil gitter sieb gestell'.split(' '),
}

function geschlecht(nomen) {
  const n = nomen.toLowerCase()
  if (/(?:ung|heit|keit|ion|tät)$/.test(n)) return 'f'
  let beste = ''
  let g = null
  for (const [art, liste] of Object.entries(NOMEN)) for (const wort of liste) if (n.endsWith(wort) && wort.length > beste.length) [beste, g] = [wort, art]
  return g
}

const BEUGT = /^(?:der|die|das|den|dem|ein|eine|unser|unsere|mein|alle|beide|(?:alt|neu|groß|gross|klein|ober|unter|link|recht|vorder|hinter|erst|zweit|dritt|rot|blau|grün|gelb|weiß|schwarz|defekt|kaputt)(?:e|er|es|en))$/i
const NAMEN = new Set(['anlage', 'standort', 'baugruppe', 'maschinentyp', 'steuerung', 'kunde', 'objekt', 'ort'])

export function bei(anker) {
  const typ = ANKER.find((a) => a.id === anker.typ)
  const wert = anker.wert.trim()
  const teile = wert.split(/\s+/)
  const alsName = NAMEN.has(anker.typ) && /^[\p{Lu}\d]/u.test(wert) && !BEUGT.test(teile[0]) && !teile.slice(1).some((t) => /^\p{Ll}/u.test(t))
  if (alsName && teile.length === 1 && !/\d/.test(wert) && anker.typ !== 'kunde') {
    const g = /ort$/.test(anker.typ) ? null : geschlecht(wert)
    if (g) return `${g === 'f' ? 'bei der' : 'beim'} ${wert}`
  } else if (alsName && (/\d/.test(wert) || anker.typ === 'kunde' || geschlecht(teile[0]))) {
    return `${/^(?:ort|standort)$/.test(anker.typ) && /(?:halle|raum|werk|keller|lager|gebäude)$/i.test(teile[0]) ? 'in' : 'bei'} ${wert}`
  }
  return `${typ.bei} „${wert}“`
}
// Etwas steht an Presse 9, aber bei einem Kunden.
export const an = (anker) => (anker.typ === 'kunde' ? bei(anker) : bei(anker).replace(/^bei (?=[\p{Lu}\d])/u, 'an '))

const PARTIZIP = /^(?:\p{Ll}*ge\p{Ll}{2,}(?:t|en)|\p{Ll}{2,}iert|(?:be|ver|er|ent|zer|über|unter)\p{Ll}{2,}(?:t|en))$/u
const KEINS = /^(?:gestern|gegen|gelegentlich|geht|gelt|gerat|gesamt|unten|erst|überhaupt|bereit|besten|ersten|verdammt|bekannt|entlang|gegangen|gefahren|gestiegen|gekommen|geworden|gewesen|gelaufen|geblieben|gesprungen|gefallen|gerannt|geplatzt|geschehen|aus\p{Ll}*gefallen|\p{Ll}+(?:gelaufen|gegangen|gefahren|gestiegen|gekommen|gefallen|geblieben|gesprungen)|verschwunden|entstanden|passiert|explodiert|erschienen)$/u
const FINIT = /(?<!\p{L})(?:ich|du|er|sie|es|wir|ihr|man|ist|war|sind|waren|wird|wurde|wurden|hat|hatte|hatten|haben|habe|hab|kann|konnte|muss|musste|soll|sollte|will|darf|geht|ging|kommt|kam|weil|dass|wenn|damit|sonst|aber|nicht|nie|kein\p{Ll}*|worden|gewesen)(?!\p{L})/iu
// Verlangt ein großgeschriebenes Hauptwort: Eine hastige, kleingeschriebene Notiz sähe im Satz falsch aus.
const ANFANG = /^(?:(?:zuerst|erst|erstmal|als erstes|gleich|direkt|sofort|vorher|vorsichtig) )?(?:den|die|das|einen|eine|ein|alle|beide|mit|am|im|beim|an|in|auf|vom|zum|zur|bei|von|unter|über|hinter) (?:(?:der|dem|den|die|das|einem|einer|einen|eine|ein|zwei|drei) )?(?:\p{Ll}+(?:e|en|er|es|em) )?[\p{Lu}\d]/u

export function endetMitPartizip(satz) {
  const letztes = satz.trim().split(/\s+/).at(-1)
  return PARTIZIP.test(letztes) && !KEINS.test(letztes) && !FINIT.test(satz.replace(/^(?:ich )?habe? /i, ''))
}

// „Zuerst den Bypass geprüft“ wird „zuerst den Bypass geprüft“ und passt hinter „hast du bei Pumpe B3“. Alles andere liefert null.
export function tat(satz) {
  const roh = satz.trim().replace(/^(?:ich )?(?:hab|habe|haben)(?: ich| wir)? /i, '').replace(/^(?:und |dann |danach |anschließend )+/i, '')
  const t = roh.charAt(0).toLowerCase() + roh.slice(1)
  if (!ANFANG.test(t) || FINIT.test(t) || /[,:;!?()„“"]/.test(t) || t.split(/\s+/).length > 12) return null
  const letztes = t.split(/\s+/).at(-1)
  if (!PARTIZIP.test(letztes) || KEINS.test(letztes)) return null
  return t
}

// „den Bypass geprüft“ wird „der Bypass“. Nur ohne Beiwort und nur, wenn die Einzahl sicher ist.
export function gegenstand(satz) {
  const m = tat(satz)?.match(/^(?:(?:zuerst|erst|erstmal|als erstes|gleich|direkt|sofort|vorher) )?(den|das|die) (\p{Lu}[\p{L}-]+(?: [A-Z]+\d+)?) (?:geprüft|kontrolliert|gemessen|getauscht|ausgetauscht|gewechselt|ersetzt|gereinigt|gespült|entlüftet)$/u)
  if (!m) return null
  if (m[1] === 'die' && geschlecht(m[2].split(' ')[0]) !== 'f') return null
  return `${m[1] === 'den' ? 'der' : m[1]} ${m[2]}`
}
