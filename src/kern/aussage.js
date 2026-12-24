import { begriffe, werte } from './worte.js'
import { NEIN_WORTE, bedingung, inhalt, istPartizip, istTatwort, keinTatwort } from './entwurf.js'

// Was sagt ein Satz, und streitet er mit einem anderen? Drei Regeln, im Zweifel wird gefragt:
// 1. Gegensätze am selben Ding: 80 und 60 Nm, auf und zu, Phase 1 und Phase 2, vor und nach dem Start.
// 2. Gleiches Ding, und jede Seite rät etwas Eigenes dazu: mit Öl oder mit Fett schmieren, Lager ziehen oder austreiben.
// 3. Der eine rät ab, wozu der andere rät.
// Nennt eine Seite kein Ding, ist der Anker gemeint.

const wort = (muster) => new RegExp(`(?<!\\p{L})(?:${muster})(?!\\p{L})`, 'giu')
const trifft = (muster, text) => text.search(muster) >= 0
// „Hahn auf, dann“ und „zu lassen“ sagen etwas über den Hahn, „auf 4 bar“ und „zu heiß“ nicht.
const ENDE = '(?=\\s*(?:$|[,;.:!)]|(?:und|dann|danach|(?:ge)?(?:lass|mach|stell|dreh|halt|halten)\\p{L}*|bleib\\p{L}*|blieb|steh\\p{L}*|sein|bei|beim|vor|während|solange|wenn)(?!\\p{L})))'
// Nur Verbformen: „Ablassschraube“ und „Füllstand“ sagen nichts über Ablassen und Füllen.
const V = '(?:e?n|e?t|e)?'
const E = '(?:e[nrsm]?)?'
const vorsilbe = (vor, tun) => `(?:${vor})(?:ge|zu)?(?:${tun})${V}`
const DREHEN = 'mach|dreh|zieh|zog|schieb|schob|sperr|klapp|schraub'
const FEST = 'klemm|steck|häng|kuppel'
const HOEHE = 'dreh|stell|setz|regel|klapp|zieh|zog|schieb|schob'

// Je Reihe die Wörter, die einander ausschließen. Hier steht nur, was auch bei verschiedenem Tun streitet.
const REIHEN = {
  auf: [`öffne[nt]?|geöffnet|offen${E}|${vorsilbe('auf', DREHEN)}|auf${ENDE}`, `(?:ver)?schließ${V}|(?:ver|ge)schlossen${E}|${vorsilbe('zu', DREHEN)}|zu${ENDE}`],
  an: [`${vorsilbe('ein|an', 'schalt')}|${vorsilbe('an', 'stell')}|${vorsilbe('an|hoch', 'fahr')}|anmachen|angemacht|start(?:en|e)|gestartet|(?:an)?laufen (?:ge)?lassen|an(?:ge)?lassen|on|an${ENDE}|ein${ENDE}`, `${vorsilbe('aus|ab', 'schalt|stell')}|ausmachen|ausgemacht|(?:ge)?stopp${V}|${vorsilbe('herunter|runter', 'fahr')}|anhalten|angehalten|aus(?:ge)?lassen|off|aus${ENDE}|ab${ENDE}`],
  mehr: [`erhöh${V}|(?:ge)?steiger${V}|(?:ver)?länger${V}|höher${E}|mehr|${vorsilbe('hoch|rauf|herauf', HOEHE)}`, `(?:ab)?(?:ge)?senk${V}|(?:ver)?ringer${V}|reduzier${V}|(?:ge)?drossel${V}|(?:ver|ge)?kürz(?:er)?${V}|niedriger${E}|weniger|${vorsilbe('herunter|runter', HOEHE)}`],
  fest: [`lös${V}|gelöst|lose|(?:ge)?locker${V}|${vorsilbe('los|ab', 'dreh|schraub')}`, `${vorsilbe('an|fest|nach', 'zieh|zog|schraub|dreh')}|fest|stramm|straff`],
  dran: [`${vorsilbe('an|ein', FEST)}|dran(?:ge)?lassen|(?:dran|drauf)${ENDE}`, `${vorsilbe('ab|aus', FEST)}|abnehmen|abgenommen|weg(?:ge)?lassen|weg${ENDE}`],
  drin: [vorsilbe('ein', 'bau|setz'), vorsilbe('aus', 'bau')],
  voll: [`(?:ge|be)?füll${V}|${vorsilbe('auf|nach|ein', 'füll')}`, `(?:ge|ent)?leer(?:en|t)|entwässer${V}|${vorsilbe('ab|aus', 'lass|leer|pump')}`],
  luft: [`belüfte${V}`, `entlüfte${V}`],
  riegel: [`verriegel${V}|(?:ab)?(?:ge)?sperr(?:t|en)`, `entriegel${V}|entsperr${V}`],
  annahme: ['annehmen|angenommen|akzeptier(?:en|t)', 'ablehnen|abgelehnt|abweisen|abgewiesen|zurückweisen|zurückgewiesen'],
  ortLang: ['vorne?|vorder(?:e[nrsm]?|seite)', 'hinten|hinter(?:e[nrsm]?|seite)'],
  ortSeite: ['link(?:s\\p{L}*|e[nrsm]?)|(?:ent)?gegen (?:de[nm] )?uhr(?:zeiger(?:sinn)?)?', 'recht(?:s\\p{L}*|e[nrsm]?)|(?:im|in|mit dem) uhrzeigersinn'],
  ortHoch: ['oben|ober(?:e[nrsm]?|seite|halb)', 'unten|unter(?:e[nrsm]|seite|halb)'],
  ortTief: ['innen\\p{L}*|innere[nrsm]?|rein|hinein', 'au(?:ß|ss)en\\p{L}*|äußere[nrsm]?|raus|hinaus'],
  folge: ['zu(?:aller)?erst|als erstes|erst ?mal|erst(?! (?:nach|seit|ab|wenn|gestern|heute|um|am|im|bei|beim|dann|wieder|recht|später|vor|zum|kurz|als|morgens?|ein))', 'zuletzt|als letztes|am schluss|zum schluss'],
  wann: ['sofort|umgehend', 'später|erst(?= nach)'],
  pol: ['plus(?:pol)?', 'minus(?:pol)?'],
  // „weiß“ allein ist meistens das Verb.
  farbe: [...['rot', 'grün', 'blau', 'gelb', 'schwarz', 'braun', 'grau', 'orange'].map((f) => f + E), 'wei(?:ß|ss)e[nrsm]?'],
}
const POLE = Object.entries(REIHEN).flatMap(([reihe, pole]) => pole.map((muster, wert) => ({ reihe, wert, muster: wort(muster) })))
// „Erst öffnen, wenn sie steht“ und „nicht öffnen, solange sie dreht“ sagen dasselbe. Hier wird gefragt und nichts behauptet.
const ZEITLICH = wort('erst wenn|erst \\p{L}+ wenn|solange|bevor|nachdem|vor|nach')
// Orte, Farben und Nummern trennen oft wirklich zwei Fälle. Fragen ja, behaupten nein.
const OFT_ZWEI = /^(?:ort|farbe|nummer|kennzeichen|reihenfolge)/

const NEIN = wort(NEIN_WORTE + '|verboten|untersagt|vermeid\\p{L}*|tabu|unzulässig|verbot|statt|sparen|überflüssig|unnötig')
const VERBOT = wort('nie|niemals|keinesfalls|auf keinen fall|verboten|untersagt|vermeid\\p{L}*|tabu|unzulässig|verbot|statt|sparen|überflüssig|unnötig|reich(?:t|en)|genüg(?:t|en)|darf\\p{L}*|dürfen|brauch\\p{L}*|nötig|notwendig|erforderlich')
const GEFORDERT = wort('muss|müssen|soll|sollen|immer|brauch\\p{L}*|nötig|notwendig|erforderlich|pflicht|darf|dürfen|ok|okay|erlaubt|zulässig|gestattet')
// „hat nix gebracht“ und „noch nicht dran“ raten von nichts ab. „nicht zu fest“ nennt nur das Maß.
const OHNE_URTEIL = wort('(?:nix|nichts|nicht|net|ned|wenig) (?:gebracht|geholfen|genützt)|(?:bringt|bringts|hilft|nützt) (?:nix|nichts|nicht|net|ned)|w(?:ei|oi)(?:ß|ss) (?:ich )?(?:nicht|net|ned)|umsonst|vergeblich|(?:nicht|net|ned) zu (?!mach)\\p{L}+')
const AUFGESCHOBEN = wort('noch (?:nicht|net|ned)|(?:über)?morgen|später|nächste[nrsm]?|demnächst|(?:kommt|kommen) (?:\\p{L}+ )*dran')
const VERSAGT = wort('(?:hat|hatte|haben|hatten|geht|ging|gehen|gingen|läuft|lief|laufen|startet|kommt|kam|konnte|kann|war|waren|dreht|öffnet|schließt|schaltet|zieht|hält|zeigt) (?:\\p{L}+ ){0,2}(?:nicht|net|ned|nimmer|kein\\p{L}*)(?! (?:erlaubt|zulässig|gestattet|nötig|notwendig|erforderlich|gut))')
const BEOBACHTET = wort('war|waren|stand|standen|blieb|blieben|hatten?|(?:leuchte|blink|flacker|brenn|tropf|leck|quietsch|klopf|brumm|vibrier|ratter|schleif|ruckel|klemm|häng|hak|streif)(?:t|te|ten)|läuft|lief|zeigte?|meldete?|gemeldet')
// „stand heut bei 5,2 bar“ ist abgelesen und keine Vorgabe.
const ABGELESEN = wort('gemessen|zeigt\\p{L}*|angezeigt|steht|stand|lag|liegt|gefallen|gestiegen|war|waren|hatte')

const VERHAELTNIS = Object.fromEntries('mit ohne an am:an ans:an auf aufs:auf in im:in ins:in bei beim:bei von vom:von vor vorm:vor nach über unter neben hinter zwischen für gegen zu zum:zu zur:zu aus durch um seit während wegen bis ab pro je per'.split(' ').map((x) => x.split(':')).map(([w, p]) => [w, p ?? w]))
// Der Wortschatz überliest diese Wörter. Neben gleichem Tun machen sie einen Unterschied.
const ZAEHLT = new Set('ganz oft selten manchmal vorher nachher früh abend mittag nachmittag vormittag'.split(' '))
const BINDEWORT = /^(?:bevor|ehe|nachdem|sonst|weil|denn|damit|sobald|sondern)$/
const NIMM = 'nehmen'
const NEHMEN = /^(?:(?:wieder)?verwende[nt]|benutz(?:en|t)|nehmen|genommen|nimm)$/
const GEGENWORT = [['vor', 'nach'], ['vor', 'hinter'], ['mit', 'ohne'], ['über', 'unter'], ['in', 'aus'], ['in', 'gegen'], ['von', 'zu']]
const SAGT_SELBST = new Set(['vor', 'nach', 'ohne', 'über', 'unter'])
// Sagen für sich nichts: Ein Satz mit und einer ohne sie bleibt derselbe.
const HARMLOS = new Set('der die das den dem des ein eine einen einem einer eines ne nen ner und wieder noch auch mal halt eben ja so da dann danach ich wir man hab habe haben hat wurde wurden kommt bitte'.split(' '))
// Ein Wort zu viel hier heißt nur: Das Ding gilt als ungenannt, und der Azubi fragt eher.
const KEIN_DING = /^(?:neu\p{L}{0,2}|alte?[nrsm]?|fest|gut|gleich|heut|wert|bloß|bloss|sondern|stattdessen|unbedingt|gründlich|sauber|genau|leicht|schwer|extra|laut|okay|recht|falsch\p{L}*|richtig\p{L}*|halb\p{L}{0,2}|alleine?|zweit|dritt|viert|zusammen|getrennt|doppelt|einzeln|reichen|genügen|\p{L}*viertel|\p{L}*(?:morgens|mittags|abends|nachts)|\p{L}*(?:ig|lich|sam|haft|isch|weise))$/iu
// Eine Nummer dahinter sagt, um welchen Fall es geht.
const FALLNUMMER = /^(?:\p{L}*fehler\p{L}*|\p{L}*code|meldung\p{L}*|störung\p{L}*|alarm\p{L}*|auftrag\p{L}*|baujahr|bj|version|fassung|firmware|serie|baureihe|typ)$/iu
const ANLASS = /^(?:bei|vor|nach|zu|gegen)$/ // gegen Einschalten sichern
const KENNZEICHEN = /^(?:\p{L}{1,3}\d|\d+\p{L})[\p{L}\d]*$/u // M12, DN80, 13er, 5W30
// „ausfahren“ und „überbrücken“ sind auch mitten im Satz ein Tun, „Einstellungen“ und „Unterlagen“ nicht.
const VORSILBE = /^(?:ab|an|auf|aus|be|durch|ein|ent|er|fest|her|hin|hoch|los|nach|raus|rein|runter|über|um|unter|ver|vor|weg|zer|zu|zusammen)\p{Ll}{3,}(?:en|eln|ern)$/u
const KEIN_VERB = /(?:ungen|(?<!h)lagen|gaben|nahmen|schriften|deren|schieden|frieden|sammen|reichen|genügen)$/
const EINHEITSNAME = /^(?:(?:dreh|anzugs?|anzieh)?moment|\p{L}*wert)$/iu

const ZAHLWORT = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf']
const ABSTAND = [['täglich|jeden tag', 1], ['wöchentlich|jede woche|(?:einmal|1x) (?:die|pro|in der) woche', 7], ['monatlich|jeden monat|(?:einmal|1x) (?:im|pro) monat', 30], ['vierteljährlich|jedes quartal|quartalsweise', 90], ['halbjährlich|jedes halbe jahr', 180], ['jährlich|jedes jahr|(?:einmal|1x) (?:im|pro) jahr', 360]]
const NICHT = '(?:nicht|net|ned|nie|niemals|keinesfalls|auf keinen fall)'
const VERBOTEN = '(?:verboten|untersagt|tabu|unzulässig|vermeiden|nicht erlaubt|nicht zulässig)'
const grenzen = [['über|mehr als|höher als|oberhalb(?: von)?', 'max'], ['unter|weniger als|niedriger als|unterhalb(?: von)?', 'mindestens']]
const GLATT = [
  ...ABSTAND.map(([muster, tage]) => [wort(muster), `alle ${tage} Tage`]),
  ...ZAHLWORT.flatMap((w, i) => [[wort(w), String(i)], [wort(`${i === 1 ? 'ein' : w}mal`), `${i} mal`]]),
  [/(?<!\p{L})eine?[nrm]? (?=(?:stunde|minute|sekunde|tag|woche|monat|jahr|meter|liter)(?!\p{L}))/giu, '1 '],
  [wort('der reihe nach'), 'reihum'],
  [wort('zu (zweit|dritt|viert)'), '$1'],
  [/(?<!\d)(\d+):(\d+)(?!\d| ?uhr)/giu, '$1zu$2'],
  [/(?<!\p{L})erst ([^,;]+?) (?:wenn|sobald) /giu, '$1 nachdem '],
  [/(?<!\p{L})minus (?=\d)/giu, '-'],
  [/(?<![\p{L}\d])(\p{L}|HLP|DN|SAE|ISO|VG) (\d{1,4})(?![\d.,]*\d|\s*(?:mm|cm|bar|grad|°|nm|%))/gu, '$1$2'],
  [wort(`${NICHT} ohne`), 'mit'],
  // „ist nicht zu öffnen“ ist ein Verbot, „nicht zu machen“ meint den Hahn und „nicht zu fest“ das Maß.
  [/(?<!\p{L})(nicht|net|ned) zu (?!mach)(?=\p{L}{3,}en(?!\p{L}))/giu, '$1 '],
  [wort('(?:nicht|net|ned) (?:vergessen|nur)'), ''],
  // „nie über 60“ und „über 60 ist verboten“ nennen dieselbe Obergrenze.
  ...grenzen.flatMap(([muster, grenze]) => [
    [new RegExp(`(?<!\\p{L})${NICHT} (?:${muster}) (?=-?\\d)`, 'giu'), `${grenze} `],
    [new RegExp(`(?<!\\p{L})(?:${muster}) (-?\\d[^,;.]*?)(?: (?:ist|sind|unbedingt|streng))* ${VERBOTEN}(?!\\p{L})`, 'giu'), `${grenze} $1`],
  ]),
  [/ statt (?:(?:de[mnrs]|die|das) )?([^\s\d,;.]+)/giu, ', statt $1, '],
]
const glaette = (satz) => GLATT.reduce((t, [muster, ersatz]) => t.replace(muster, ersatz), satz)
const TEILER = /,?\s+(?:aber|sondern|jedoch)\s+|[,;:(]\s+|\s+(?=(?:und )?(?:dann|danach|anschließend|sonst|weil|denn|damit|bevor|ehe|nachdem)\s)/iu

const OBEN = /(?:unter|unterhalb(?: von)?|max\.?|maximal|höchstens|bis(?: zu)?)\s*$/i
const UNTEN = /(?:über|oberhalb(?: von)?|ab|mind\.?|mindestens|min\.?|minimal)\s*$/i
const UHRZEIT = /(?<!\d)(\d{1,2})(?:[:.](\d\d))? ?uhr(?!\p{L})/giu
// Werte mit Einheit und Uhrzeiten, dazu die Grenze davor. Abstände zählen alle in Tagen, der Monat zu dreißig.
export function groessen(text) {
  const uhr = [...text.matchAll(UHRZEIT)].map((m) => ({ text: m[0], von: Number(m[1]) + Number(m[2] ?? 0) / 60, bis: Number(m[1]) + Number(m[2] ?? 0) / 60, einheit: 'Uhr', stelle: m.index }))
  return [...werte(text).filter((w) => !uhr.some((u) => w.stelle >= u.stelle && w.stelle < u.stelle + u.text.length)), ...uhr].map((w) => {
    const minus = /(?:^|\s)-$/.test(text.slice(0, w.stelle))
    const davor = text.slice(0, w.stelle - minus)
    const mal = (w.einheit === 'Monate' ? 30 : 1) * (minus ? -1 : 1)
    const grenze = davor.match(OBEN) ?? davor.match(UNTEN)
    return { ...w, einheit: w.einheit === 'Monate' ? 'Tage' : w.einheit, von: w.von * mal, bis: w.bis * mal, grenze: !grenze ? '' : OBEN.test(davor) ? 'oben' : 'unten', anfang: grenze ? grenze.index : w.stelle - minus, ende: w.stelle + w.text.length }
  })
}

function treffer(text) {
  const alle = POLE.flatMap(({ reihe, wert, muster }) => [...text.matchAll(muster)].map((m) => ({ reihe, wert, was: `${reihe} ${wert}`, text: m[0], anfang: m.index, ende: m.index + m[0].length })))
  // Das längere Wort gewinnt: „im Uhrzeigersinn“ steckt auch in „gegen den Uhrzeigersinn“.
  return alle.filter((p) => !alle.some((q) => q !== p && q.anfang <= p.anfang && q.ende >= p.ende && q.ende - q.anfang > p.ende - p.anfang))
}

const stammVon = (w) => begriffe(w)[0]?.stamm

// Ein Satzteil: Dinge, Tun, Kennzeichen, alle sachtragenden Wörter und die Angaben, die streiten können.
function lies(teil, nein, davor) {
  const zahlen = groessen(teil)
  const pole = treffer(teil).filter((p) => !zahlen.some((z) => p.anfang < z.ende && p.ende > z.anfang))
  const t = { nein, hart: trifft(VERBOT, teil), soll: trifft(GEFORDERT, teil), dinge: [], taten: [], marken: [], worte: [], angaben: [], wert: zahlen.length > 0, raet: false }
  const sag = (reihe, wert, text, mehr) => t.angaben.push({ reihe, wert, text, objekt: '', teil: t, ...mehr })
  const merke = (was, w, art = '') => t.worte.push({ was, text: w.text, art })
  const alle = [...teil.matchAll(/\d+[.,]\d+|[\p{L}\d]+(?:-[\p{L}\d]+)*/gu)].map((m) => ({ text: m[0], klein: m[0].toLowerCase(), anfang: m.index }))
  const darin = (liste, w) => liste.find((x) => w.anfang >= x.anfang && w.anfang < x.ende)
  const ende = alle.findLast((w) => !trifft(NEIN, w.text) && !/^(?:ist|sind|werden|darf)$/.test(w.klein))
  // Am Ende eines Satzteils steht das Tun, auch wenn das Wort niemand kennt: „am Tor klingeln“, „überbrückt“.
  const gefuehrt = (w) => { const v = alle[alle.indexOf(w) - 1]?.klein; return Object.hasOwn(VERHAELTNIS, v ?? '') || /^(?:d(?:er|ie|as|en|em|es)|eine?[nrms]?)$/.test(v) }
  const tut = (w) => istTatwort(w.klein) || (!KEIN_VERB.test(w.text) && (VORSILBE.test(w.text) || (w === ende && !gefuehrt(w) && /^(?:\p{Ll}{3,}(?:e?n|iert)|\p{Ll}*(?:ge|be|ver|er|ent|zer|über|unter)\p{Ll}{2,}t)$/u.test(w.text) && !keinTatwort(w.text) && Boolean(stammVon(w.text)))))
  // „ziehen“ rät, „gezogen“ berichtet.
  const rat = (w) => /n$/.test(w.klein) && !istPartizip(w.klein)
  const nomen = (w) => w && !trifft(NEIN, w.text) && !darin(zahlen, w) && !darin(pole, w) && !tut(w) && !/\d/.test(w.text) && stammVon(w.text)
  let von = null
  let zuletzt = null
  const bezogen = (objekt, w) => {
    for (const [a, b] of GEGENWORT) if (von === a || von === b) sag(`${a} oder ${b}`, von, `${von} ${w.text}`, { objekt })
  }
  alle.forEach((w, i) => {
    const zahl = darin(zahlen, w)
    if (zahl) { if (!t.worte.some((x) => x.zahl === zahl)) t.worte.push({ was: `${zahl.einheit} ${zahl.von} ${zahl.bis} ${zahl.grenze}`, text: zahl.text, zahl }); von = null; return }
    const pol = darin(pole, w)
    if (pol) {
      if (von === 'von' || von === 'nach') sag(`richtung ${von}`, pol.was, `${von} ${pol.text}`)
      if (!tut(w)) { if (w.anfang === pol.anfang) merke(pol.was, pol); return }
      const s = stammVon(w.text) ?? w.klein
      // „vor dem Öffnen“ sagt wann, nicht was.
      if (ANLASS.test(von)) { pol.anlass = true; bezogen(s, w); merke(s, w, 'neben') } else { t.raet ||= rat(w); t.taten.push(s, pol.was); merke(pol.was, w, 'tat') }
      von = null
      return
    }
    if (Object.hasOwn(VERHAELTNIS, w.klein)) { von = VERHAELTNIS[w.klein]; if (SAGT_SELBST.has(von)) merke(von, w); return }
    if (w.klein === 'und') { von = zuletzt; return }
    if (trifft(NEIN, w.text) || BINDEWORT.test(w.klein)) return
    zuletzt = null
    if (/^\d/.test(w.text) && !/\p{L}/u.test(w.text)) {
      const [vorn, dahinter] = [alle[i - 1], alle[i + 1]]
      if (vorn && FALLNUMMER.test(vorn.text)) t.marken.push(w.text)
      else {
        // „Wind über 6“: Das Ding steht vor dem Verhältniswort.
        const ding = von && Object.hasOwn(VERHAELTNIS, vorn?.klein ?? '') ? alle[i - 2] : vorn
        if (nomen(ding)) sag('nummer', w.text, `${ding.text} ${w.text}`, { objekt: stammVon(ding.text) })
        if (nomen(dahinter) || dahinter?.klein === 'mal') sag('nummer', w.text, `${w.text} ${dahinter.text}`, { objekt: stammVon(dahinter.text) ?? 'mal' })
      }
      merke(w.text, w)
      von = null
      return
    }
    const s = stammVon(w.text)
    if (tut(w) && !ANLASS.test(von)) { t.raet ||= rat(w); t.taten.push(NEHMEN.test(w.klein) ? NIMM : (s ?? w.klein).replace(/(?<=^(?:be|ver|er|ent|zer|uber|unter).{3,}|.ier)e?t$/, '')); merke(t.taten.at(-1), w, 'tat'); von = null; return }
    if (/^\p{L}$/u.test(w.text)) { t.dinge.push(w.klein); merke(w.klein, w, 'ding'); return } // erst L, dann N
    if (!s) { if (ZAEHLT.has(w.klein)) merke(w.klein, w); return }
    if (KENNZEICHEN.test(s)) { t.marken.push(s); merke(s, w); if (!FALLNUMMER.test(alle[i - 1]?.text ?? '')) sag('kennzeichen', s, w.text); von = null; return }
    if (KEIN_DING.test(w.text)) { merke(s, w); return }
    // „reicht“ und „passt“ sind keine Dinge, „Fett nehmen“ und „Blatt gewechselt“ nennen eines.
    if (!von) { const ding = !/^\p{Ll}+t$/u.test(w.text) || t.hart || alle.some(tut); if (ding) t.dinge.push(s); merke(s, w, ding ? 'ding' : ''); return }
    merke(s, w, 'neben')
    // „mit dem großen Schlüssel“: Ein gebeugtes Beiwort gehört noch zum Verhältniswort.
    if (/^\p{Ll}+e[nms]?$/u.test(w.text) && nomen(alle[i + 1])) return
    bezogen(s, w)
    zuletzt = von
    von = null
  })
  t.beobachtet = !t.taten.length && trifft(BEOBACHTET, teil)
  if (!t.beobachtet) for (const p of pole) if (!p.anlass) sag(p.reihe, p.wert, p.text)
  for (const z of zahlen) {
    const vorgabe = z.einheit !== 'Uhr' || /(?:bis|ab|vor|nach|spätestens|immer|jeden \p{L}+)\s*(?:um )?$/iu.test(teil.slice(0, z.stelle))
    if (vorgabe) sag(z.einheit, z, z.text, { abgelesen: trifft(ABGELESEN, teil) })
  }
  const eigene = t.dinge.filter((d) => !EINHEITSNAME.test(d))
  t.eigen = eigene.length > 0
  t.bezug = t.eigen ? eigene : davor?.bezug ?? []
  t.tun = t.taten.length ? t.taten : davor?.tun ?? []
  // „Handschuhe tragen“ streitet mit „ohne Handschuhe arbeiten“.
  if (t.taten.length || pole.length || t.soll) for (const w of t.worte.filter((x) => x.art === 'ding' || x.art === 'tat')) sag('mit oder ohne', 'mit', w.text, { objekt: w.was, selbst: true })
  // „Ventil vor dem Filter“ und „Filter vor dem Ventil“ nennen dieselben Wörter und meinen das Gegenteil.
  const reihe = (a, b, text) => { if (a && b && a !== b) sag('reihenfolge', a, text, { objekt: [a, b].sort().join(' ') }) }
  for (const a of t.angaben.filter((x) => x.reihe === 'vor oder nach')) for (const d of t.bezug.slice(0, 3)) if (a.wert === 'vor') reihe(d, a.objekt, a.text); else reihe(a.objekt, d, a.text)
  const kopf = (x) => x?.dinge[0] ?? x?.taten[0]
  if (/^(?:und )?(?:dann|danach|anschließend|bevor|ehe)\s/i.test(teil)) reihe(kopf(davor), kopf(t), teil)
  if (/^nachdem\s/i.test(teil)) reihe(kopf(t), kopf(davor), teil)
  return t
}

// „gelöst und das Öl abgelassen“ sind zwei Handgriffe, „Laufrollen und Schiene gefettet“ ist einer.
const getan = (text) => text.split(/[^\p{L}]+/u).some((w) => istTatwort(w.toLowerCase()))
const anUnd = (teil) => teil.split(/\s+und\s+(?!(?:dann|danach|anschließend)\s)/i).reduce((l, x) => (l.length && !(getan(l.at(-1)) && getan(x)) ? [...l.slice(0, -1), `${l.at(-1)} und ${x}`] : [...l, x]), [])

// Der Abgleich fragt dieselben Sätze immer wieder an.
const einmal = (rechne) => {
  const fertig = new Map()
  return (satz) => {
    if (!fertig.has(satz)) {
      if (fertig.size > 5000) fertig.clear()
      fertig.set(satz, rechne(satz))
    }
    return fertig.get(satz)
  }
}
const zerlegt = einmal((satz) => {
  const spaeter = trifft(AUFGESCHOBEN, satz)
  let davor = null
  const teile = glaette(satz).split(TEILER).filter((x) => x?.trim() && x.trim() !== 'und').flatMap(anUnd).map((teil) => {
    // null: Der Teil meldet etwas oder schiebt es auf, er rät weder zu noch ab.
    // „Nicht nachgezogen, kommt noch dran“ berichtet, „nicht einschalten, Wartung kommt morgen“ verbietet.
    const verschoben = trifft(AUFGESCHOBEN, teil) || (spaeter && teil.split(/[^\p{L}]+/u).some(istPartizip))
    const nein = trifft(OHNE_URTEIL, teil) || (trifft(NEIN, teil) && (verschoben || trifft(VERSAGT, teil))) ? null : trifft(NEIN, teil)
    return (davor = lies(teil, nein, davor))
  })
  for (const t of teile) t.umfeld = teile.flatMap((x) => x.dinge)
  return teile
})

// Ob „Leitung“ und „Leistung“ ein Tippfehler sind, weiß hier niemand. Beim Suchen nach Streit gelten sie als dasselbe Ding,
// beim Zusammenführen nie.
function tippfehler(a, b) {
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1 || a.slice(0, 3) !== b.slice(0, 3) || /\d/.test(a + b)) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
}
// „Schrauben“ und „Deckelschrauben“ können dasselbe Ding sein, „Ablassschraube“ und „Deckelschraube“ nicht. Und „entspannen“
// ist kein „spannen“.
const KEHRT_UM = /^(?:un|ent|ver|ab|auf|aus|be)$/
function verwandt(a, b) {
  const [kurz, lang] = a.length < b.length ? [a, b] : [b, a]
  if (lang.endsWith(kurz) && KEHRT_UM.test(lang.slice(0, -kurz.length))) return false
  return a === b || tippfehler(a, b) || (kurz.length >= 4 && (lang.endsWith(kurz) || lang.startsWith(kurz)))
}
const teilen = (a, b) => a.some((x) => b.some((y) => verwandt(x, y)))
const nurHier = (a, b, gleich = Object.is) => { const frei = [...b]; return a.filter((x) => { const i = frei.findIndex((y) => gleich(x.was, y.was)); if (i >= 0) frei.splice(i, 1); return i < 0 }) }

const enthaelt = (x, y) => x.von <= y.von && x.bis >= y.bis
const gleicherWert = (x, y) => typeof x.wert === 'object'
  ? (enthaelt(x.wert, y.wert) || enthaelt(y.wert, x.wert)) && !(x.wert.grenze && y.wert.grenze && x.wert.grenze !== y.wert.grenze)
  : x.wert === y.wert
const selbeReihe = (x, y) => x.reihe === y.reihe && (x.objekt === y.objekt || (x.reihe !== 'reihenfolge' && verwandt(x.objekt, y.objekt)))
const amSelben = (s, t) => !s.bezug.length || !t.bezug.length || teilen(s.bezug, t.bezug)
// Verschiedene Kennzeichen am Wert heißen: zwei Fälle. „2x“ und „19er“ sind keine.
const marken = (t) => t.marken.filter((m) => !/^\d+\p{L}/u.test(m))
const andereMarke = (s, t) => marken(s).length > 0 && marken(t).length > 0 && !marken(s).some((m) => t.marken.includes(m))
const passend = (x, y) => x.reihe === 'reihenfolge' || x.selbst || y.selbst || (amSelben(x.teil, y.teil) && (x.reihe === 'kennzeichen' || !andereMarke(x.teil, y.teil)))
// Steht dieselbe Angabe drüben bei etwas anderem, etwa 60 Nm hinten statt vorne, zählt sie nicht als Gegenstück.
const kippt = (x, y) => x.teil.angaben.some((u) => u !== x && y.teil.angaben.some((v) => v !== y && selbeReihe(u, v) && !gleicherWert(u, v)) && !y.teil.angaben.some((v) => selbeReihe(u, v) && gleicherWert(u, v)))
const auchDort = (x, dort) => dort.some((y) => x.teil.nein === y.teil.nein && selbeReihe(x, y) && gleicherWert(x, y) && passend(x, y) && !kippt(x, y))

const gleichesTun = (s, t) => !s.taten.length || !t.taten.length || teilen(s.taten, t.taten)

// Regel 1
function gegensatz(x, y) {
  if (x.teil.nein === null || x.teil.nein !== y.teil.nein || !selbeReihe(x, y) || gleicherWert(x, y) || !passend(x, y)) return false
  if (x.abgelesen || y.abgelesen) return x.teil.bezug.length > 0 && y.teil.bezug.length > 0
  if (x.reihe !== 'kennzeichen' && x.reihe !== 'nummer') return true
  // M12 mit 80 Nm und M16 mit 200 Nm sind zwei Fälle, Klemme an L1 und Klemme an L2 nicht.
  const gleichViel = x.teil.angaben.some((u) => typeof u.wert === 'object' && y.teil.angaben.some((v) => selbeReihe(u, v) && gleicherWert(u, v)))
  return gleichesTun(x.teil, y.teil) && (!(x.teil.wert && y.teil.wert) || gleichViel)
}

const rest = (s, t) => nurHier(s.worte, t.worte, verwandt).filter((w) => w.art !== 'ding' || t.bezug.length)
// „Anlieferung nur werktags“ sagt etwas ohne Tun, „Lager mit Abzieher ziehen“ rät zu einem anderen Tun als „Lager mit Hammer
// austreiben“. Verschiedene Anzeichen einer Störung streiten nicht, auch nicht „Filter gereinigt“ und „Filter getauscht“.
const raet = (t) => t.eigen && !t.beobachtet && !['ausloeser', 'hilfsmittel'].includes(t.satz.feld) && (t.raet || !t.taten.length)
// Genannt wird nur ein Wort oder Wert je Seite. Aus Wortfetzen wie „Hier eingesetzt, dort Ausbau“ wird niemand schlau, dann
// sprechen die ganzen Sätze für sich.
function gegenueber(hier, dort) {
  const beide = (form) => form.test(hier) && form.test(dort)
  return beide(/^\p{Lu}\p{L}*$/u) || beide(/^\p{Ll}+$/u) || beide(/^(?=.*\d)\S+(?: \S+)?$/) ? `Hier ${hier}, dort ${dort}` : ''
}
// Regel 2
function eigenesDazu(s, t) {
  if (s.nein === null || s.nein !== t.nein || andereMarke(s, t)) return null
  if (!(teilen(s.taten, t.taten) ? amSelben(s, t) : raet(s) && raet(t) && teilen(s.bezug, t.bezug))) return null
  const [hier, dort] = [rest(s, t), rest(t, s)]
  const worte = (l) => l.map((w) => w.text).join(' ')
  if (!hier.length || !dort.length) return null
  // Lässt sich kein Wort gegen eines stellen, steht das Eigene beim anderen vielleicht nur in einem anderen Satzteil.
  const auchDa = (l, x) => { const da = zerlegt(x.satz.text).flatMap((y) => y.worte); return l.every((w) => da.some((y) => verwandt(w.was, y.was))) }
  const nurFolge = (l) => l.every((w) => /^(?:folge|vorher)/.test(w.was))
  return gegenueber(worte(hier), worte(dort)) || (auchDa(hier, t) && auchDa(dort, s) ? verteilt(s.satz.text, t.satz.text) : nurFolge(hier) && nurFolge(dort) ? 'Andere Reihenfolge' : '')
}

// Regel 3. Nennt der Rat etwas Eigenes, ist es ein anderer: „nicht vor dem Start“ lässt „nach dem Start“ zu.
// Sicher ist es nur beim selben Ding und demselben Tun, oder wenn das Verbot sonst nichts nennt.
function abgeraten(n, p) {
  if (n.nein !== true || p.nein !== false || (!p.taten.length && !p.angaben.length && !p.soll)) return null
  const dinge = (t) => t.worte.filter((w) => w.art === 'ding' || w.art === 'neben').map((w) => w.was)
  const [hier, dort] = [n.eigen || n.worte.some((w) => w.art === 'neben') ? dinge(n) : n.umfeld, [...dinge(p), ...p.bezug, ...p.taten]]
  // „Multimeter nicht nehmen“ rät von jedem Gebrauch ab, „nicht ausblasen“ nur vom Ausblasen.
  const tun = n.taten.filter((x) => x !== NIMM)
  const [selbesDing, selbesTun] = [teilen(hier, dort), teilen(tun, [...p.tun, ...dinge(p)])]
  const einWort = teilen(n.worte.map((w) => w.was), p.worte.map((w) => w.was))
  if (hier.length && dort.length ? !selbesDing : !selbesTun && !einWort) return null
  const [nurNein, nurJa] = [rest(n, p), rest(p, n)]
  // „Nie entfernen“ gilt auch für den, der es abbaut: Bei einem Verbot am selben Ding zählt das andere Wort nicht.
  const trifftZu = (n.hart && selbesDing) || (tun.length ? selbesTun && !(nurNein.length && nurJa.some((w) => w.art !== 'ding')) : n.hart || n.taten.length > 0 || (n.worte.length > 0 && !nurNein.length))
  return trifftZu ? { sicher: selbesDing && (selbesTun || !nurNein.length) } : null
}

// Was nur ein Ausschnitt eines anderen Satzes ist („vor dem Start“), sagt nichts Eigenes.
const eigene = (b) => { const alle = inhalt(b); return alle.filter((i) => !alle.some((x) => x !== i && x.text.length > i.text.length && x.text.includes(i.text))) }

// Ankerwörter sagen nicht, um welches Ding es geht. Nennt sie nur eine Seite, sind sie trotzdem ein Unterschied.
function teileVon(b, anker) {
  const ohne = (l) => l.filter((d) => !anker.has(d))
  return eigene(b).flatMap((satz) => zerlegt(satz.text).map((roh) => {
    const t = { ...roh, satz, bezug: ohne(roh.bezug), umfeld: ohne(roh.umfeld), marken: ohne(roh.marken), worte: roh.worte }
    t.angaben = roh.angaben.filter((a) => a.reihe !== 'kennzeichen' || !anker.has(a.wert)).map((a) => ({ ...a, teil: t }))
    return t
  }))
}

// Dieselben Handgriffe in anderer Folge: erst Motor, dann Hahn, und drüben umgekehrt.
function vertauscht(hier, dort) {
  const reihe = (teile) => teile.filter((t) => t.nein === false && t.satz.feld === 'schritte' && !t.satz.woran && t.bezug.length && t.eigen)
  const [a, b] = [reihe(hier), reihe(dort)]
  const passt = (s, t) => teilen(s.bezug, t.bezug) && gleichesTun(s, t)
  // Kommt ein Ding mehrmals vor, etwa Deckel ab und Deckel drauf, ist die Folge nicht eindeutig.
  const gegen = a.map((s) => b.flatMap((t, j) => (passt(s, t) ? [j] : [])))
  const paare = gegen.flatMap((da, i) => (da.length === 1 && gegen.filter((x) => x.includes(da[0])).length === 1 ? [[i, da[0]]] : []))
  const k = paare.findIndex(([, j], n) => n > 0 && j < paare[n - 1][1])
  return k < 0 ? null : [a[paare[k - 1][0]], b[paare[k][1]]]
}

const benenne = (x, y) => typeof x.wert === 'object' ? `Anderer Wert: ${x.text} statt ${y.text}` : x.reihe === 'reihenfolge' ? 'Andere Reihenfolge' : gegenueber(x.text, y.text)

// Alles, worin sich zwei Bausteine nicht einig sind: [{zeichen, neu, alt, woerter, sicher}]. neu und alt sind Sätze aus inhalt().
export function streit(neu, alt, ankerText) {
  const anker = new Set(begriffe(ankerText).map((x) => x.stamm))
  const [hier, dort] = [teileVon(neu, anker), teileVon(alt, anker)]
  const [an, aa] = [hier, dort].map((l) => l.flatMap((t) => t.angaben))
  const offenHier = an.filter((x) => !auchDort(x, aa))
  const offenDort = aa.filter((y) => !auchDort(y, an))
  const funde = []
  const da = (s, t) => funde.some((f) => f.neu === s.satz && f.alt === t.satz)
  // Steht der eine Satz wörtlich auch auf der anderen Seite, kommt zwischen den beiden nichts Neues auf.
  const wortlaut = (teile) => new Set(teile.map((t) => t.satz.text).map(wortfolge))
  const [hierSo, dortSo] = [wortlaut(hier), wortlaut(dort)]
  const schonBeisammen = (s, t) => dortSo.has(wortfolge(s.satz.text)) || hierSo.has(wortfolge(t.satz.text))
  const melde = (s, t, zeichen, sicher) => funde.push({ zeichen, neu: s.satz, alt: t.satz, woerter: s.worte.filter((w) => w.art === 'ding' && teilen([w.was], t.dinge)).map((w) => w.text), sicher: sicher && !trifft(ZEITLICH, `${s.satz.text} ${t.satz.text}`) && !bedingung(s.satz.text) && !bedingung(t.satz.text) })
  // shortcut: Nach zwanzig Funden ist Schluss, gezeigt werden drei. Mehr braucht es erst, wenn die Ansicht alle auflistet.
  const jeden = (tu) => { for (const s of hier) for (const t of dort) if (funde.length < 20 && !da(s, t) && !schonBeisammen(s, t)) tu(s, t) }
  jeden((s, t) => {
    const [hierNein, dortNein] = [abgeraten(s, t), abgeraten(t, s)]
    if (hierNein) melde(s, t, 'Hier abgelehnt, dort empfohlen', hierNein.sicher)
    else if (dortNein) melde(s, t, 'Hier gemacht, dort abgelehnt', dortNein.sicher)
  })
  const mehrere = (x, alle) => alle.filter((u) => u.teil.satz === x.teil.satz && u.reihe === x.reihe).length > 1
  for (const x of offenHier) for (const y of offenDort) if (funde.length < 20 && gegensatz(x, y) && !da(x.teil, y.teil)) {
    const nur = abweichung(x.teil.satz.text, y.teil.satz.text)
    const [hierum, dortum] = [x.teil.bezug, y.teil.bezug]
    const selbesDing = teilen(hierum, dortum) || !(hierum.length + dortum.length)
    melde(x.teil, y.teil, benenne(x, y), selbesDing && !OFT_ZWEI.test(x.reihe) && !x.abgelesen && !y.abgelesen && !mehrere(x, an) && !mehrere(y, aa) && Math.min(nur.neu.length, nur.alt.length) <= 1)
  }
  jeden((s, t) => { const beides = eigenesDazu(s, t); if (beides !== null) melde(s, t, beides, false) })
  for (const s of eigene(neu)) for (const t of eigene(alt)) if (funde.length < 20 && gleicheWoerter(s.text, t.text) && !sagtDasselbe(s.text, t.text)) melde({ satz: s, worte: [] }, { satz: t }, verteilt(s.text, t.text), false)
  const andersrum = vertauscht(hier, dort)
  if (andersrum && !da(...andersrum)) melde(...andersrum, 'Andere Reihenfolge', false)
  return funde
}

// Die sachtragenden Teile eines Satzes in vergleichbarer Form, mit ihrer Stelle im Text.
const mitDann = einmal((satz) => {
  const zahlen = groessen(satz).map((z) => ({ anfang: z.anfang, ende: z.ende, was: `${z.einheit} ${z.von} ${z.bis} ${z.grenze}` }))
  const fest = [...zahlen, ...treffer(satz).filter((p) => !zahlen.some((z) => p.anfang < z.ende && p.ende > z.anfang))]
  const uebrig = [...satz.matchAll(/[\p{L}\d]+/gu)].filter((m) => !fest.some((f) => m.index >= f.anfang && m.index < f.ende)).flatMap((m) => {
    const klein = m[0].toLowerCase()
    const dann = /^(?:dann|danach|anschließend)$/.test(klein)
    if (HARMLOS.has(klein) && !dann) return []
    return [{ anfang: m.index, ende: m.index + m[0].length, was: dann ? 'dann' : /^(?:nicht|net|ned|nie|niemals|kein(?:e[nrsm]?)?|keinesfalls)$/.test(klein) ? 'nein' : VERHAELTNIS[klein] ?? stammVon(m[0]) ?? klein }]
  })
  return [...fest, ...uebrig].sort((a, b) => a.anfang - b.anfang)
})
const zeichen = (satz) => mitDann(satz).filter((z) => z.was !== 'dann')
const wortfolge = (satz) => mitDann(satz).map((z) => z.was).join(' ')

// Stellen, die nur auf einer Seite stehen: {neu: [[von, bis]], alt: [[von, bis]]}. Beides leer heißt: dieselben Wörter.
export function abweichung(neu, alt) {
  const [a, b] = [zeichen(neu), zeichen(alt)]
  const stellen = (l) => l.map((x) => [x.anfang, x.ende])
  return { neu: stellen(nurHier(a, b)), alt: stellen(nurHier(b, a)) }
}

const wertfolge = (satz) => groessen(satz).map((z) => z.von).join()
const verteilt = (a, b) => `Dieselben ${wertfolge(a) === wertfolge(b) ? 'Wörter' : 'Werte'}, anders verteilt`
const gleicheWoerter = (a, b) => { const { neu, alt } = abweichung(a, b); return !neu.length && !alt.length }
// Ohne jede sachliche Abweichung, bis auf Beugung und Füllwörter, und in derselben Reihenfolge: „vorne 60, hinten 80“ und
// „vorne 80, hinten 60“ bestehen aus denselben Wörtern. Nur eine Angabe wie „vor dem Start“ darf als Ganzes woanders stehen.
// Ein „danach“ am Anfang verweist nur auf den Schritt davor.
const folge = (satz) => satz.replace(/^(?:und )?(?:dann|danach|anschließend) /i, '').split(TEILER).filter((t) => t?.trim()).map((teil) => {
  const [angaben, uebrig] = [[], []]
  const alle = mitDann(teil).map((z) => z.was)
  while (alle.length) if (Object.hasOwn(VERHAELTNIS, alle[0]) || /^(?:folge|dann)/.test(alle[0])) angaben.push(alle.splice(0, 2).join(' ')); else uebrig.push(alle.shift())
  return [...angaben, '', ...uebrig].join(' ')
}).join()
export const sagtDasselbe = (a, b) => folge(a) === folge(b)
