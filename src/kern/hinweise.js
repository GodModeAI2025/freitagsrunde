import { begriffe, saetze } from './worte.js'

const PERSOENLICH = [
  ['telefon', 'Sieht nach einer Telefonnummer aus.', /(?<![\d.,/-])(?:\+\d{2}|00\d{2}|0)[\s/-]?\(?\d{2,5}\)?[\s/-]?\d{2,}(?:[\s/-]?\d{2,})*(?!\d|[.,]\d)/g, (f) => f.replace(/\D/g, '').length >= 9],
  ['mail', 'Sieht nach einer Mailadresse aus.', /[^\s@<>]+@[^\s@<>]+\.\p{L}{2,}/gu],
  ['iban', 'Sieht nach einer Kontonummer aus.', /\b[A-Z]{2}\d{2}(?: ?\d{4}){4,7}(?: ?\d{1,3})?\b/g],
  ['name', 'Nennt vermutlich eine Person beim Namen.', /(?<!\p{L})(?:Herrn?|Frau|Hr\.|Fr\.|Kolleg(?:e|en|in)|Familie|Chef(?:in)?) (\p{Lu}\p{Ll}{2,}(?:-\p{Lu}\p{Ll}+)?)/gu],
  ['name', 'Nennt vermutlich eine Person beim Namen.', /(?<!\p{L})(?:herrn?|hr\.|fr\.) (?!am|an|im|in|vom|von|der|die|das|hat|war|ist|will)(\p{Ll}{3,})/gu],
  ['adresse', 'Sieht nach einer Anschrift aus.', /(?<!\p{L})\p{Lu}[\p{L}-]*(?:straße|strasse|str\.|gasse|allee) ?\d{1,4}\p{Ll}?(?!\p{L})/gu],
  ['gesundheit', 'Sagt etwas über die Gesundheit einer Person.', /(?<!\p{L})(?:krank(?:heit|schreibung|geschrieben|gemeldet|meldung)?|reha|schwanger\p{L}*|burn-?out|herzinfarkt|schlaganfall)(?!\p{L})/giu],
  ['geburtstag', 'Sieht nach einem Geburtsdatum aus.', /(?<!\p{L})(?:geb\.|geboren(?: am)?) ?\d{1,2}\.\d{1,2}\.(?:\d{2,4})?/giu],
]

export function persoenliches(text) {
  return PERSOENLICH.flatMap(([art, hinweis, muster, echt]) => [...text.matchAll(muster)]
    .map((m) => m[0].trim()).filter((f) => !echt || echt(f)).map((fund) => ({ art, fund, text: hinweis })))
}

// Reihenfolge nach Schwere, die erste Gefahr bestimmt die Rückfrage.
const GEFAHREN = [
  ['spannung', 'Elektrische Spannung', /(?<!\p{L})(?:spannung(?!sfrei)\p{L}*|hochspannung|niederspannung|netzspannung|schaltschr[aä]nk\p{L}*|sammelschiene\p{L}*|klemmleiste\p{L}*|strom(?:(?:schlag|schiene|führend)\p{L}*)?|steckdose\p{L}*|sicherungsk[aä]sten|frequenzumrichter\p{L}*|umrichter|(?:[1-9]\d{2,}) ?v(?:olt)?)(?!\p{L})/giu],
  ['gas', 'Gas', /(?<!\p{L})(?:(?:erd|flüssig|propan|bio|faul|prüf)?gas(?:leck\p{L}*|geruch|leitung\p{L}*|flasche\p{L}*)?|co2|stickstoff\p{L}*|ammoniak|acetylen)(?!\p{L})/giu],
  ['hoehe', 'Arbeit in der Höhe', /(?<!\p{L})(?:auf (?:die|der|einer|eine|ner) leiter|(?:anlege|steh|steig)leiter\p{L}*|gerüst\p{L}*|(?:aufs|auf dem|auf das) \p{L}*dach|absturz\p{L}*|hubsteiger|arbeitsbühne\p{L}*)(?!\p{L})/giu],
  ['enge', 'Enger Raum', /(?<!\p{L})(?:(?:in den|im) (?:\p{L}*schacht|kanal|behälter|tank|kessel) ?(?:rein|geklettert|gestiegen|eingestiegen)?|einstieg|behälterbefahrung)(?!\p{L})/giu],
  ['last', 'Schwebende Last', /(?<!\p{L})(?:(?:hallen|lauf|brücken)?kran|kettenzug|hebezeug\p{L}*|hängende last)(?!\p{L})/giu],
  ['druck', 'Druck', /(?<!mach\p{L}* |mach\p{L}* viel |zeit)(?<!\p{L})(?:(?:über|hoch|rest|öl|wasser|luft|system|betriebs|leitungs)?druck(?:luft|(?:leitung|behälter|speicher|minderer)\p{L}*)?|hydraulik(?!öl)\p{L}*|\d+(?:[.,]\d+)? ?bar)(?!\p{L})/giu],
  ['heiss', 'Hitze', /(?<!\p{L})(?:(?<!wie )hei(?:ß|ss)(?!t(?!\p{L})|en(?: (?:anders|so|jetzt|nun|auch|hier|dort|bei|nicht|net|beide|alle|gleich|wie|doch)(?!\p{L})|\s*(?:$|[,.;!?])))\p{L}*|hitze\p{L}*|kochend\p{L}*|(?:heiß)?dampf\p{L}*|glüh\p{L}*|verbr(?:enn|üh|ann)\p{L}*|(?:[6-9]\d|\d{3}) ?(?:°(?:\s?c)?|grad))(?!\p{L})/giu],
  ['rotierend', 'Drehende Teile', /(?<!\p{L})(?:rotier\p{L}*|läuft nach|nachlauf\p{L}*|lüfterrad|keilriemen\p{L}*|riemen|(?:antriebs)?welle|(?:förder|transport)b[aä]nd\p{L}*|walzen?|kupplung(?:en)?|kettentrieb)(?!\p{L})/giu],
  ['bewegung', 'Bewegte Teile', /(?<!\p{L})(?:\p{L}*(?:roll|schnell|kühl|hallen|sektional|schiebe)tor\p{L}*|presse\p{L}*|hubtisch\p{L}*|quetsch\p{L}*|palettierer\p{L}*|roboter\p{L}*|achsen?)(?!\p{L})/giu],
  ['chemie', 'Gefahrstoff', /(?<!\p{L})(?:\p{L}*säure|\p{L}*lauge|chlor\p{L}*|lösemittel\p{L}*|lösungsmittel\p{L}*|ätz\p{L}*|frostschutzmittel)(?!\p{L})/giu],
]

// „Bogen 90 Grad gedreht“ ist nicht heiß, „Heizung auf 90 Grad gedreht“ schon.
const GEDREHT = /winkel|bogen|dreh|schwenk|kipp|neig|wend|bieg|bog|kant/i
const TEIL = /winkel|bogen|bögen|blech|rohr|biege|kante/i
const HEIZT = /heiz|ofen|öfen|regler|thermostat|temperatur|hitz|wärm|warm|glüh|brenn/i
const istWinkel = (fund, satz) => /^\d+ ?(?:grad|°)$/i.test(fund) && GEDREHT.test(satz) && !HEIZT.test(satz) && (TEIL.test(satz) || new RegExp(`(?<!\\p{L})um (?:ca\\.? |etwa |rund )?${fund}`, 'iu').test(satz))
// Im Büro stehen Spannungen und Druck nicht unter Strom.
const harmlos = (fund, satz, technisch) => istWinkel(fund, satz) || (!technisch && /^(?:spannung|druck|strom)/i.test(fund))

export function gefahren(text, technisch = true) {
  return GEFAHREN.flatMap(([art, titel, muster]) => {
    for (const satz of saetze(text)) for (const [fund] of satz.matchAll(muster)) if (!harmlos(fund.trim(), satz, technisch)) return [{ art, titel, wort: fund.trim() }]
    return []
  })
}

export function luecken(aufnahme) {
  const hinweise = []
  if (!aufnahme.anker.length) hinweise.push({ feld: 'anker', text: 'Noch ohne Anker. Mit einem findet man es später wieder.' })
  if (aufnahme.ton) return hinweise
  if (!aufnahme.text.trim()) hinweise.push({ feld: 'text', text: 'Noch ohne Notiz. Ein Stichwort reicht, sonst fragt der Azubi in der Freitagsrunde nach.' })
  else if (begriffe(aufnahme.text).length < 2 && saetze(aufnahme.text).length < 2) hinweise.push({ feld: 'text', text: 'Sehr knapp. Weißt du am Freitag noch, was gemeint war?' })
  return hinweise
}
