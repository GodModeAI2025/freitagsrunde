import { ARTEN, ROLLEN, kennung, neu } from './typen.js'
import { saetze } from './worte.js'
import { endetMitPartizip, tat } from './sprache.js'

const wort = (muster) => new RegExp(`(?<!\\p{L})(?:${muster})(?!\\p{L})`, 'iu')

const TUN = 'prüf|kontrollier|check|mess|tausch|wechsel|ersetz|reinig|wisch|putz|säuber|spül|lüft|start|schalt|stell|justier|zieh|zog|lös|öffn|schließ|schloss|dreh|klopf|fett|schmier|öl|bau|montier|setz|leg|ruf|schreib|schrieb|frag|klär|schick|send|buch|stornier|eintrag|nachtrag|teil|trenn|geb|hol|nehm|nomm|verwend|benutz|nutz|wart|lass|füll|quittier|lad|spiel|stimm|vereinbar|leit|bohr|schraub|schneid|schnitt|aufhäng|abhäng|einhäng|aushäng|markier|schieb|schob|drück|steck|wärm|kühl|trockn|blas|saug|richt|sicher|bind|kleb|isolier|such|guck|schau|sperr|informier|bring|bracht|hör|fahr|plan|mach|länger|kürz|erhöh|senk|reduzier|programmier|reparier|erneuer|abdicht|anpass|bieg|bog|trag'
const TAETIG = new RegExp(`^(?:\\p{Ll}*?ge(?:${TUN})(?:e?t|en)|\\p{Ll}*(?:be|ver|er|ent|zer|über|unter)(?:${TUN})e?t|\\p{Ll}*?(?:${TUN})e?n|\\p{Ll}*(?:kontrollier|montier|justier|quittier|stornier|informier|isolier|markier|reduzier|programmier|reparier)t|(?:kontrollier|montier|quittier|informier|reset|check|prüf|tausch|zieh|nimm|ruf|frag|lass|schalt|mach)e?)$`, 'iu')
const KEIN_TUN = /^(?:\p{L}*[^e])?bogen$|^\p{L}*(?:vertragen|fahrt|fahrten|schrauben|klemmen|platten|leitungen|leitern|bauten|stellen|teilen|fragen)$|^(?:fest|heraus|raus|sicher)gestellt$|^(?:belegt|verlegt|versetzt|geladen|gefahren|gehört|gehören|verteilt|unterteilt|leitet?|leiten|teilt|zeit|seiten|ladet|wartet|fahrt|fett|öl|setzt|start|startet|gebaut|laden|schrauben|klemmen|platten|leitungen|leitern|stellen|teilen|bauten|bringt|spielt|fragen|zieht|kühlt|läuft|dreht|schaltet|öffnet|schließt|lässt|gibt|nimmt|hält|richtet)$/iu
const KURZ = wort('neue[nrs]? (?:\\p{L}+ )?(?:rein|drauf|dran)|(?:rein|raus|dran|drauf) ?gemacht')
const WUNSCH = wort('möchten?|will|wollen|wollte|erwartet|verlangt|wünscht|mussten?')
const REIHENFOLGE = /^(?:zu)?erst |^(?:dann|danach|anschließend|hab|habe|ich hab|ich habe) /i

// „bremse hat net aufgemacht“ meldet einen Fehler, „morgen nochmal schaun“ ein Vorhaben. Beides ist kein Schritt.
const VERSAGT = /(?<!\p{L})(?:hat|hatte|haben|hatten) (?:\p{L}+ )?(?:nicht|net|ned|nimmer|nie)(?!\p{L})[^,;]*/giu
const VORHABEN = /^(?:(?:dann|also) )?(?:über)?morgen (?!früh|abend|immer)|^(?:demnächst|nächste woche)(?!\p{L})/iu

// Nennt der Satz etwas, das jemand tut? Hauptwörter („Klemmen“, „Leitung“) zählen nicht.
export function istTat(roh) {
  const satz = roh.replace(VERSAGT, '')
  if (WUNSCH.test(satz) || VORHABEN.test(satz)) return false
  if (tat(satz) || KURZ.test(satz) || (REIHENFOLGE.test(satz) && endetMitPartizip(satz))) return true
  const klein = !/\p{Lu}/u.test(satz.slice(1))
  // „war gedrückt“ beschreibt einen Zustand, keine Handlung.
  return satz.split(/[^\p{L}]+/u).some((w, i, alle) => w && (i === 0 || klein || /^\p{Ll}/u.test(w)) && TAETIG.test(w) && !KEIN_TUN.test(w)
    // „beim Hochfahren“ sagt wann, nicht was.
    && !/^(?:beim|vom)$/i.test(alle[i - 1])
    && !(istPartizip(w) && alle.slice(Math.max(0, i - 3), i).some((v) => /^(?:war|waren|ist|sind|wird|werden|wurde|wurden)$/i.test(v))))
}

export const istTatwort = (w) => TAETIG.test(w) && !KEIN_TUN.test(w)
// „schrauben“ und „klemmen“ sehen aus wie Verben und sind hier Dinge.
export const keinTatwort = (w) => KEIN_TUN.test(w)
const PARTIZIP = new RegExp(`ge(?:${TUN})(?:e?t|en)$`, 'iu')
export const istPartizip = (w) => PARTIZIP.test(w)
// Eine Liste für alle, sonst kennt die eine Regel „nimmer“ und die andere nicht.
export const NEIN_WORTE = 'nicht|net|ned|nix|nichts|nie|niemals|nimmer|koi|kein\\p{L}*|keinesfalls'
const NEIN = wort(NEIN_WORTE)
// „Rollen fetten, aber nicht die Schiene“ bleibt ein Schritt, verneint ist nur der Nachsatz.
const gelassen = (satz) => NEIN.test(satz.split(/, | aber /)[0]) && !/ sondern /i.test(satz) && !/(?:nicht|net|ned) vergessen/i.test(satz) && istTat(satz)

const SICHERN = wort('spannungsfrei\\p{L}*|spannungslos|stromlos|freigeschaltet und \\p{L}+|freischalten|gegen wieder\\p{L}+ (?:ge)?sicher[nt]|drucklos\\p{L}*|(?:rest)?druck (?:vorher )?(?:ab(?:ge)?lassen|abbauen|raus)|abkühlen(?: lassen)?|abgekühlt|schutzbrille|gehörschutz|atemschutz|schutzhandschuhe|psa|(?:nur )?mit handschuhen (?:arbeiten|anfassen|drangehen)|handschuhe (?:an|anziehen|tragen)|gaswarner|gaswarngerät|freigemessen|freimessen|erden|geerdet|hauptschalter (?:aus|abgeschlossen|abschließen)|abgeschlossen|abschließen|abgesperrt|reparaturschalter|anseilen|angeseilt|gurt|zweite person|zu zweit|lebensgefahr|absturz\\p{L}*|vorsicht|achtung')
const SONST = wort('sonst|ansonsten')
const HOPPLA = wort('(?:nix|nichts|net|nicht|wenig) (?:gebracht|geholfen)|bringt (?:nix|nichts|net)|umsonst|vergeblich|reicht (?:net|nicht)|aufpassen|achtgeben|verwechsel\\p{L}*|verwechselt|vergisst|vergessen|übersieht|übersehen|falle|tückisch|auf keinen fall|keinesfalls|bloß nicht|bloss nicht|ja nicht|niemals|nie|nicht zu \\p{L}+|leicht falsch|gern falsch|täuscht|sieht aus wie|nicht einfach|verboten|untersagt|vermeid\\p{L}*|tabu|unzulässig')
const MERKMAL = wort('merkt man|merkt ma|merkst|merk ich|erkennt man|erkennst|erkenn ich|man (?:hört|sieht|riecht|spürt|fühlt)|hört man|sieht man|riecht man|spürt man|dran zu erkennen|daran zu erkennen')
const LAGE = wort('melde[tn]?|gemeldet|zeigt|fehler|alarm|störung|ausgefallen|fällt \\p{L}*|fiel \\p{L}*|läuft|lief|startet|geht net|geht nicht|brumm\\p{L}*|pfeif\\p{L}*|klopft|quietsch\\p{L}*|kreischt|tropf\\p{L}*|leckt|undicht|schwankt|schwankend\\p{L}*|steht|blockiert|klemmt|hängt|reklamier\\p{L}*|beschwer\\p{L}*|will|möchte|wollte|fragt|ruft an|hat angerufen|fehl(?:t|en|te)|kommt|kam|kaputt|defekt|hin|laut|wackelt|rattert|stockt|ruckelt|spinnt|erwartet|ist|war|sind|waren|springt|sprang|löst aus|zu (?:hoch|niedrig|heiß|laut|langsam)|flacker\\p{L}*|vibrier\\p{L}*|knackt|stinkt|riecht|qualmt|raucht|überhitz\\p{L}*|(?:an|ein|fest)gefroren|verstopft|verklebt|lose|locker|gerissen|gebrochen|verbogen|durchgebrannt|belegt|voll|leer|blieb|bleibt|bleiben|verliert|taktet|wird|doppelt|falsch|verloren|verschwunden|verspätet|zu (?:spät|früh)|\\p{L}*(?:gegangen|gefallen|gesprungen|geplatzt|gekommen)')
const GEHT_WIEDER = wort('(?:läuft|lief|geht|ging|gings|gehts|funktioniert|klappt)(?: \\p{L}+)? (?:wieder|normal|sauber)|(?:dann|danach) (?:gings|ging es|lief es|lief sie|war ruhe|ok)|wieder (?:ok|in ordnung|dicht|ruhe)')
const WERKZEUG = '\\p{L}*(?:schlüssel|zange|lampe|spiegel|multimeter|messgerät|spannungsprüfer|abzieher|dreher|ratsche|hammer|fett|spray|klebeband|gewebeband|kamera|schablone|lehre|waage|haken|magnet|pinsel|bürste|lappen|kabelbinder|laptop|tablet|formular|checkliste|vorlage|tabelle|skizze|lageplan|keil|wagenheber|heber|leiter|stethoskop|schraubendreher|messuhr|schieblehre|thermometer|manometer|endoskop|föhn|trichter|eimer|sackkarre|hubwagen)'
const MIT_WERKZEUG = new RegExp(`(?<!\\p{L})mit(?: (?:dem|der|einem|einer|nem|ner|meinem|meiner|so einem))?(?: \\p{Ll}+(?:en|em|er))? (${WERKZEUG})(?!\\p{L})`, 'giu')
const EINPACKEN = wort('mitnehmen|mitgenommen|mitbringen|dabei\\s?haben|einpacken|bereitlegen')
const DABEI = wort('braucht man|braucht ma|brauchst|gebraucht|dabei')

const WETTER = '(?:(?:starkem|strengem|leichtem) )?(?:frost|minusgraden|minustemperaturen|kälte|hitze|regen|nässe|schnee|glätte)'
const FASSUNG = '(?:baujahr|bj\\.?|fassung|version|firmware|softwarestand|baureihe|serie) ?[\\p{L}\\d./]+'
const BEDINGUNG = new RegExp(`(?<!\\p{L})(?:(?:gilt )?(?:nur|erst|speziell) (?:bei|beim|ab|bis|im|am|unter|über|für|in|wenn|falls|an|nach|vor|während) [^,;:.!?]+|(?:bei|im) (?:${WETTER}|winter|sommer|dauerbetrieb|teillast|volllast|kaltstart|handbetrieb|automatikbetrieb)|(?:ab|bis|vor|bei) ${FASSUNG})(?!\\p{L})`, 'iu')

const VERBOTEN = wort('verboten|untersagt|vermeid\\p{L}*|tabu|unzulässig|verbot')

// Der wörtliche Teil, der eine Einschränkung nennt, etwa „nur bei Frost“. Im Zweifel keiner: Bei „über 85 Grad schadet es der
// Folie“ sagte „über 85 Grad“ allein das Gegenteil. Der ganze Satz steht ja schon im Baustein.
export function bedingung(satz) {
  const fund = satz.match(BEDINGUNG)
  if (!fund) return null
  const davor = satz.slice(0, fund.index).split(/[,;:.!?]/).at(-1)
  const danach = satz.slice(fund.index + fund[0].length).split(/[,;:.!?]/)[0]
  const ausdruecklich = /^(?:gilt )?(?:nur|erst|speziell)/i.test(fund[0])
  if (NEIN.test(davor) || (!ausdruecklich && (NEIN.test(danach) || VERBOTEN.test(satz)))) return null
  let m = fund[0].trim()
  // „geht nur ab wenn man drückt“: Hier gehört „ab“ zum Verb.
  if (/^(?:nur|erst) (?:ab|an|auf|in|nach|vor) (?:wenn|falls|weil|man|und|oder)(?!\p{L})/iu.test(m)) return null
  // „nur bei Frost zuerst die Heizung prüfen“: Die Bedingung endet vor der Handlung.
  m = m.replace(/ (?:zuerst|erst|dann|vorher|immer|gleich) .*$/i, '')
  if (!/^\S+ (?:wenn|falls|während) /i.test(m)) {
    m = m.replace(/^((?:nur|erst|speziell|gilt nur) \p{L}+ .*?\p{L}{3,}) (?:die|den|das) .*$/iu, '$1')
    const worte = m.split(' ')
    if (worte.length > 3 && istTatwort(worte.at(-1))) m = worte.slice(0, -1).join(' ')
  }
  return m
}

const ANLASS = /(?<!\p{L})(?:jede[nrs]? (?:\p{Ll}+ )?(?:montag|dienstag|mittwoch|donnerstag|freitag|morgen|abend|tag|woche|monat|schicht\p{L}*)|täglich|wöchentlich|monatlich|alle \d+ (?:tage|wochen|monate|stunden|jahre)|bevor [^,.;]+|(?:vor|nach) (?:dem|jedem|jeder) \p{L}+)(?!\p{L})/iu

const VORGABE = {
  handgriff: 'schritte', montagefalle: 'stolperstellen', hilfsmittel: 'hilfsmittel', sicherheit: 'sicherheit', stoerung: 'ausloeser', entscheidung: 'schritte', loesung: 'schritte',
  grenzwert: 'schritte', sonderfall: 'ausloeser', rueckfrage: 'ausloeser', schnittstelle: 'ausloeser', besonderheit: 'bedingungen', erwartung: 'ausloeser', hindernis: 'ausloeser',
}

const istLage = (t) => (LAGE.test(t) || WUNSCH.test(t)) && !istTat(t)

// Teilt „Druck schwankt, zuerst den Bypass geprüft, dann den Sensor“ in Lage und Schritte. Jeder Teil bleibt wörtlich.
function zerlege(satz, art) {
  const wenn = satz.match(/^(?:immer )?(?:wenn(?:s|'s)?|falls|sobald) [^,]+(?=, )/i)
  if (wenn) return [wenn[0], satz.slice(wenn[0].length + 2)]
  if (/(?<!\p{L})(?:wenn(?:s|'s)?|falls|sobald)(?!\p{L})/iu.test(satz)) return [satz]
  // Abwechselnd Stück und Trenner. „war zu“ und „sonst tropft es“ gehören zum Stück davor.
  const roh = satz.split(/(,? (?:und )?(?=(?:dann|danach|anschließend|hinterher) )|, (?:und )?(?!(?:sonst|ansonsten|weil|da|damit|denn|aber|sondern|bis|um) )|: )/i)
  const teile = [roh[0]]
  let lage = !istTat(roh[0])
  for (let i = 1; i < roh.length; i += 2) {
    const [trenner, stueck] = [roh[i], roh[i + 1]]
    const kopf = teile.at(-1)
    const neuerSchritt = istTat(stueck) && !NEIN.test(stueck) && (!lage || istLage(kopf) || (VORGABE[art] === 'ausloeser' && kopf.split(' ').length > 2 && !bedingung(kopf)))
    if (neuerSchritt) { teile.push(stueck); lage = false } else teile[teile.length - 1] += trenner + stueck
  }
  return teile
}

function wohin(teil, art, technisch) {
  if (technisch && SICHERN.test(teil)) return 'sicherheit'
  if (/^(?:immer )?(?:wenn(?:s|'s)?|falls|sobald) /i.test(teil) && !istTat(teil)) return 'ausloeser'
  if (MERKMAL.test(teil) || (GEHT_WIEDER.test(teil) && !istTat(teil))) return 'woran'
  if (HOPPLA.test(teil)) return 'stolperstellen'
  const werkzeug = new RegExp(`(?<!\\p{L})${WERKZEUG}`, 'iu').test(teil)
  if (EINPACKEN.test(teil) || (werkzeug && DABEI.test(teil)) || (art === 'hilfsmittel' && !istTat(teil))) return 'hilfsmittel'
  // Was jemand nicht tun soll, ist kein Schritt. Was jemand diesmal gelassen hat, sagt, wann es nicht gilt.
  if (gelassen(teil)) return art !== 'montagefalle' && teil.split(/[^\p{L}]+/u).some(istPartizip) ? 'bedingungen' : 'stolperstellen'
  if (SONST.test(teil) && !istTat(teil) && VORGABE[art] !== 'ausloeser') return 'stolperstellen'
  if (VORHABEN.test(teil)) return 'ausloeser'
  if (istTat(teil)) return art === 'sicherheit' && technisch ? 'sicherheit' : 'schritte'
  if (bedingung(teil) && VORGABE[art] !== 'ausloeser') return 'bedingungen'
  if (['handgriff', 'loesung', 'entscheidung', 'sicherheit'].includes(art) && istLage(teil)) return 'ausloeser'
  // „war schon 2x“ sagt nicht, wann etwas gilt, und ein bloßes Stichwort nicht, was zu tun ist.
  if (art === 'besonderheit' || (VORGABE[art] === 'schritte' && /^\p{L}[\p{L}-]*$/u.test(teil))) return 'ausloeser'
  return VORGABE[art]
}

// Ein einzelner Pfeil führt vom Zustand zur Lösung, mehrere reihen Schritte auf.
function gepfeilt(text) {
  const teile = text.split(/->|=>|→/)
  const vorn = saetze(teile[0])
  return teile.length === 2 && vorn.length && !istTat(vorn.at(-1)) ? { vor: vorn.at(-1), nach: saetze(teile[1])[0] } : {}
}

// Liefert je Fund {feld, text}. Jeder text steht so in der Quelle.
export function ordne(text, art, rolle) {
  const technisch = !['innendienst', 'aussendienst'].includes(rolle) || art === 'sicherheit'
  // Steht das Sichern selbst schon da, sind die übrigen Handgriffe einer Sicherheitsnotiz normale Schritte.
  if (art === 'sicherheit' && SICHERN.test(text)) art = 'handgriff'
  const { vor, nach } = gepfeilt(text)
  return saetze(text).flatMap((s) => (s === vor || s === nach ? [s] : zerlege(s, art))).filter((t) => /\p{L}{2}|\d/u.test(t)).flatMap((teil, i) => {
    let feld = wohin(teil, art, technisch)
    if (teil === vor && feld === 'schritte') feld = 'ausloeser'
    if (teil === nach && VORGABE[art] !== 'stolperstellen' && ['ausloeser', 'bedingungen'].includes(feld)) feld = 'schritte'
    // Bei einer Montagefalle beschreibt der erste Satz die Falle, auch wenn er wie ein Handgriff klingt.
    if (art === 'montagefalle' && i === 0 && feld === 'schritte') feld = 'stolperstellen'
    const funde = [{ feld, text: teil }]
    const anlass = feld === 'schritte' && ['handgriff', 'hilfsmittel'].includes(art) ? teil.match(ANLASS)?.[0].trim() : null
    if (anlass) funde.push({ feld: 'ausloeser', text: anlass })
    const b = bedingung(teil)
    if (b && feld !== 'bedingungen') funde.push({ feld: 'bedingungen', text: b })
    if (feld !== 'hilfsmittel') for (const m of teil.matchAll(MIT_WERKZEUG)) funde.push({ feld: 'hilfsmittel', text: m[1] })
    return funde
  })
}

export const zeilen = (text) => text.split('\n').filter(Boolean)
export const hat = (liste, text) => liste.some((t) => t.toLowerCase() === text.toLowerCase())

// Einziger Weg, auf dem Text aus Aufnahmen und Antworten in einen Baustein kommt, immer mit Herkunft.
export function lege(baustein, funde, quelle, schritt = null) {
  const b = structuredClone(baustein)
  for (const { feld, text } of funde) {
    let ziel = feld
    if (feld === 'schritte') {
      if (!hat(b.schritte.map((s) => s.text), text)) b.schritte.push({ id: kennung(), text, woran: '' })
    } else if (feld === 'woran' && b.schritte.length) {
      const s = b.schritte.find((x) => x.id === schritt) ?? b.schritte.at(-1)
      if (!hat(zeilen(s.woran), text)) s.woran = [...zeilen(s.woran), text].join('\n')
      ziel = 'schritte'
    } else if (feld === 'hilfsmittel' || feld === 'sicherheit') {
      if (!hat(b[feld].liste, text)) b[feld].liste.push(text)
      b[feld].keine = false
    } else {
      if (feld === 'woran') ziel = 'ausloeser'
      if (!hat(zeilen(b[ziel]), text)) b[ziel] = [...zeilen(b[ziel]), text].join('\n')
    }
    if (!b.herkunft[ziel].some((h) => h.id === quelle.id && h.text === text)) b.herkunft[ziel].push({ ...quelle, text })
  }
  return b
}

// Nimmt alles zurück, was nur aus dieser Quelle kam. Was auch andere gesagt haben, bleibt.
export function nimmZurueck(baustein, id) {
  const b = structuredClone(baustein)
  for (const [feld, quellen] of Object.entries(b.herkunft)) {
    const weg = quellen.filter((q) => q.id === id && !quellen.some((p) => p.id !== id && p.text === q.text)).map((q) => q.text)
    b.herkunft[feld] = quellen.filter((q) => q.id !== id)
    if (feld === 'schritte') {
      b.schritte = b.schritte.filter((s) => !weg.includes(s.text)).map((s) => ({ ...s, woran: zeilen(s.woran).filter((z) => !weg.includes(z)).join('\n') }))
    } else if (typeof b[feld] === 'string') b[feld] = zeilen(b[feld]).filter((z) => !weg.includes(z)).join('\n')
    else b[feld].liste = b[feld].liste.filter((z) => !weg.includes(z))
  }
  return b
}

// Der Satz, nach dem ein Baustein heißt.
function aussage(b, art) {
  const anlass = zeilen(b.ausloeser)[0]
  const schritt = b.schritte[0]?.text
  // Ein Anlass aus dem Schritt selbst („jeden Montag“) sagt für sich zu wenig, ein einzelnes Wort auch.
  const saetze = [schritt?.includes(anlass) ? null : anlass, /\s/.test(schritt ?? '') ? schritt : null, zeilen(b.stolperstellen)[0], schritt, b.sicherheit.liste[0], b.hilfsmittel.liste[0], zeilen(b.bedingungen)[0]].filter(Boolean)
  // „Beim Werkzeugwechsel“ antworten viele auf dieselbe Frage. Unverwechselbar ist, was jemand notiert hat.
  const notiert = new Set(Object.values(b.herkunft).flat().filter((q) => q.art === 'aufnahme' || b.gespraech.some((g) => g.id === q.id && g.feld === 'notiz')).map((q) => q.text))
  // Hat jemand den notierten Schritt von Hand geändert, ist er immer noch die Aussage.
  // Ohne jeden Satz steht nur die Art der Aufnahme da, und die weiß danach allein der Titel.
  return saetze.find((t) => notiert.has(t)) ?? (b.herkunft.schritte.some((q) => q.art === 'hand' && q.text === schritt) ? schritt : saetze[0]) ?? (ARTEN.find((a) => a.id === art) ?? ARTEN.find((a) => a.titel === b.titel.split(': ').at(-1)))?.titel ?? 'Ohne Notiz'
}
// vergeben: Titel, die es am selben Anker schon gibt. Dann kommt der nächste Schritt dazu.
export function titelVon(b, art, vergeben = [], kern = aussage(b, art)) {
  const wert = b.anker[0]?.wert
  const grenze = 156 - (wert?.length ?? 0)
  const kuerze = (text, platz) => (text.length > platz ? text.slice(0, platz).replace(/\s+\S*$/, '') + ' …' : text)
  const amAnker = (text) => (wert && !text.toLowerCase().startsWith(wert.toLowerCase()) ? `${wert}: ${text}` : text)
  const kurz = kuerze(kern, Math.min(80, grenze))
  const mehr = vergeben.includes(amAnker(kurz)) && b.schritte.find((s) => s.text !== kern)
  return amAnker(mehr ? kuerze(`${kurz}${kurz.endsWith('…') ? '' : '.'} ${mehr.text}`, Math.min(120, grenze)) : kurz)
}

export function entwirf({ aufnahmen, rolle, erfasser }, jetzt = new Date()) {
  const reihe = [...aufnahmen].sort((a, b) => a.zeitpunkt.localeCompare(b.zeitpunkt))
  const anker = []
  for (const a of reihe) for (const k of a.anker) if (!anker.some((x) => x.typ === k.typ && x.wert.toLowerCase() === k.wert.toLowerCase())) anker.push({ ...k })
  let b = neu('baustein', {
    titel: 'Entwurf',
    rolle: rolle ?? ROLLEN.find((r) => r.arten.includes(reihe[0].art)).id,
    anker: anker.slice(0, 12),
    erfasser: [...new Set([...(erfasser ?? []), ...reihe.map((a) => a.person)])],
    aufnahmen: reihe.map((a) => a.id),
    erstellt: jetzt.toISOString(),
    geaendert: jetzt.toISOString(),
  })
  for (const a of reihe) b = lege(b, ordne(a.text, a.art, b.rolle), { art: 'aufnahme', id: a.id })
  return { ...b, titel: titelVon(b, reihe[0].art) }
}

// Alle inhaltlichen Sätze mit Feld, für Abgleich und Suche nach der Quelle.
export const inhalt = (b) => [
  ...zeilen(b.ausloeser).map((text) => ({ feld: 'ausloeser', text })),
  ...b.schritte.flatMap((s) => [{ feld: 'schritte', text: s.text, schritt: s.id }, ...zeilen(s.woran).map((text) => ({ feld: 'schritte', text, schritt: s.id, woran: true }))]),
  ...b.hilfsmittel.liste.map((text) => ({ feld: 'hilfsmittel', text })),
  ...b.sicherheit.liste.map((text) => ({ feld: 'sicherheit', text })),
  ...zeilen(b.bedingungen).map((text) => ({ feld: 'bedingungen', text })),
  ...zeilen(b.stolperstellen).map((text) => ({ feld: 'stolperstellen', text })),
]

export const ankerText = (b) => b.anker.map((a) => a.wert).join(' ')
export const quelleVon = (b, feld, text) => b.herkunft[feld]?.find((h) => h.text === text) ?? null

const BEIWERK = new RegExp(wort('ich|i|es|des|das|da|dazu|dafür|davon|man|mir|jetzt|grad(?:e)?|gerade|leider|eigentlich|halt|eben|echt|wohl|auch|so|gar|überhaupt|momentan|im moment|spontan|ehrlich gesagt|ehrlich').source, 'giu')
const LEER = /^(?:|nein|nö|nee|ja|jo|ok|okay|passt|egal|nix|nichts|keine?s?|ka|(?:w(?:ei|oi)(?:ß|ss)|wü(?:ß|ss)te) (?:nichts?|net|ned|nich|nix|keine?[ns]?)(?: genau)?|(?:keine|kein) (?:ahnung|plan|idee)|keinen plan|(?:nicht|net) bekannt)$/
const UNNOETIG = /^(?:(?:ist |sind )?(?:nicht|net|ned) (?:nötig|notwendig|erforderlich)|(?:braucht|brauch|brauche|brauchst) (?:nicht|net|ned|nix|nichts|keine?s?)|(?:nicht|nix|nichts) gebraucht|keine?s? (?:nötig|notwendig|erforderlich)|unnötig)$/
const stuecke = (text) => text.toLowerCase().replace(/k\. ?a\./g, 'ka').split(/[,;.!?]+/).map((t) => t.replace(BEIWERK, ' ').replace(/[^\p{L}\d]+/gu, ' ').trim())
// „Braucht man nicht“ ist bei Hilfsmitteln und Sicherheit eine Antwort: Keine nötig.
export const nichtNoetig = (text) => { const teile = stuecke(text).filter((t) => !LEER.test(t)); return teile.length > 0 && teile.every((t) => UNNOETIG.test(t)) }
// „Weiß ich grad nicht“ füllt keine Lücke.
export const leereAntwort = (text) => stuecke(text).every((t) => LEER.test(t) || UNNOETIG.test(t))
