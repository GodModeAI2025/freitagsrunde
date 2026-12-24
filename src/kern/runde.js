import { INHALT, ROLLEN, kennung, klartext, meldung, neu as neuerSatz, pruefe } from './typen.js'
import { aehnlich, amSelbenAnker, gleicherAnker, saetze, wortgleich } from './worte.js'
import { ankerText, entwirf, hat, inhalt, leereAntwort, lege, nichtNoetig, nimmZurueck, ordne, titelVon, zeilen } from './entwurf.js'
import { streit, vergleiche } from './vergleich.js'
import { abdruecke, amAnker, aufgegangen, bestaetige, darfEinordnen, einordnung, fassung, fragt, geklaert, gestempelt, kern, nurBearbeitet, offeneEinwaende, verlangeDa } from './stand.js'
import { jemand } from './sprache.js'
import { fragen, gekuerzt } from './fragen.js'

export { entwirf, vergleiche, fragen }

const SEKUNDEN = { frage: 40, station: 20, tipp: 5, lesen: 8, wiedersehen: 6, runde: 600 }
const NAH = 30 * 6e4

export function woche(datum) {
  const montag = new Date(datum.getFullYear(), datum.getMonth(), datum.getDate() - ((datum.getDay() + 6) % 7))
  const tage = Array.from({ length: 7 }, (_, i) => new Date(montag.getFullYear(), montag.getMonth(), montag.getDate() + i))
  // Die Woche gehört zu dem Jahr, in dem ihr Donnerstag liegt.
  const jahr = tage[3].getFullYear()
  const tagImJahr = Math.round((tage[3] - new Date(jahr, 0, 1)) / 864e5)
  return { kennung: `${jahr}-W${String(Math.floor(tagImJahr / 7) + 1).padStart(2, '0')}`, tage }
}

const ERST = ['stoerung', 'hindernis', 'rueckfrage', 'sonderfall', 'schnittstelle']
const DANN = ['loesung', 'entscheidung', 'handgriff', 'sicherheit', 'hilfsmittel', 'grenzwert']

const selberOrt = (a, b) => a.anker.length > 0 && b.anker.length > 0 && gleicherAnker(a.anker[0].wert, b.anker[0].wert)
function aehnlichesNotiert(a, b, texte) {
  if (!selberOrt(a, b)) return false
  const v = aehnlich(a.text, b.text, texte, `${a.anker[0].wert} ${b.anker[0].wert}`)
  return v.wert >= 0.3 && v.gemeinsam.length >= (v.wert >= 0.6 ? 1 : 2)
}

function gehoertZusammen(a, b, texte) {
  if (aehnlichesNotiert(a, b, texte)) return true
  if (!selberOrt(a, b)) return false
  const [frueh, spaet] = [a, b].sort((x, y) => x.zeitpunkt.localeCompare(y.zeitpunkt))
  const abstand = Date.parse(spaet.zeitpunkt) - Date.parse(frueh.zeitpunkt)
  // Erst die Störung, später am selben Tag die Lösung: das ist eine Geschichte.
  if (abstand < 4 * 36e5 && ERST.includes(frueh.art) && DANN.includes(spaet.art)) return true
  return abstand <= NAH && (!a.text.trim() || !b.text.trim() || a.art !== b.art)
}

const texteVon = (bestand) => [...(bestand.values?.() ?? bestand)].map((b) => inhalt(b).map((i) => i.text).join('\n'))
const dieselbeNotiz = (a, b) => a.text.trim() && a.art === b.art && !a.ton && !b.ton && a.anker.length === b.anker.length && a.anker.every((k) => b.anker.some((x) => gleicherAnker(k.wert, x.wert))) && selberOrt(a, b) && wortgleich(a.text, b.text)

// Eine Geschichte erzählt immer nur eine Person, denn sie hat danach den fertigen Baustein vor sich. Von mehreren kommt nur
// zusammen, was Wort für Wort dasselbe ist. Alles andere legt der Azubi später nebeneinander und fragt.
export function buendle(aufnahmen, bestand = []) {
  const einzeln = new Map()
  const allein = (a) => einzeln.get(a.id) ?? einzeln.set(a.id, entwirf({ aufnahmen: [a] })).get(a.id)
  const streitet = (a, b) => vergleiche(allein(b), [allein(a)])[0]?.vorschlag.art === 'widerspricht'
  const texte = texteVon(bestand)
  const episoden = []
  for (const a of [...aufnahmen].filter((x) => x.freigabe === 'freitag' && !x.baustein).sort((x, y) => x.zeitpunkt.localeCompare(y.zeitpunkt))) {
    const passend = episoden.find((e) => e.aufnahmen[0].person === a.person && e.aufnahmen.some((x) => gehoertZusammen(x, a, texte)) && !e.aufnahmen.some((x) => streitet(x, a)))
    if (passend) passend.aufnahmen.push(a)
    else episoden.push({ anker: a.anker[0] ?? null, aufnahmen: [a] })
  }
  const ganz = []
  for (const e of episoden) {
    const gleich = ganz.find((x) => x.aufnahmen.every((a) => e.aufnahmen.every((b) => dieselbeNotiz(a, b))))
    if (gleich) gleich.aufnahmen.push(...e.aufnahmen)
    else ganz.push(e)
  }
  return ganz
}

// Was in einem Thema auf jemanden zukommt. Werkzeug, Aufpassen und Einstufung sind zusammen eine Station, eine Karte
// braucht am Ende jeder Baustein.
// Alle Texte am selben Anker stehen in einer Liste: Jeder will gelesen sein, bestätigt wird mit einem Tipp. Nur ein Verdacht
// braucht eine eigene Antwort und danach meist einen Satz, wann welcher Weg gilt. Hat das Gespräch schon danach gefragt, steht
// der Satz da und kostet nur noch einen Tipp. Was in dieser Runde schon einmal zu lesen war, steht neben der nächsten Notiz wieder
// ganz da. Es geht schneller, will aber überflogen sein: Ein voller Eintrag hat um die 46 Wörter.
function aufwand({ baustein: b, eintraege, verdacht, bekannt }) {
  const gefragt = new Set(b.gespraech.map((g) => g.feld))
  // Auf eine Aufnahme ohne Notiz folgt meist eine zweite Frage.
  const nochDazu = gefragt.has('notiz') ? 1 : [['ausloeser', b.ausloeser], ['schritte', b.schritte.length]].filter(([feld, da]) => !da && !gefragt.has(feld)).length
  const besprochen = Math.min(verdacht, b.gespraech.filter((g) => g.schluessel.startsWith('widerspruch:')).length)
  const fragen = b.gespraech.length + nochDazu + verdacht - besprochen
  const tipps = 1 + (eintraege > verdacht ? 1 : 0) + verdacht + besprochen
  return { fragen: fragen + 1, tipps, sekunden: fragen * SEKUNDEN.frage + SEKUNDEN.station + tipps * SEKUNDEN.tipp + (eintraege - bekannt) * SEKUNDEN.lesen + bekannt * SEKUNDEN.wiedersehen }
}

// Hat noch jemand dort etwas Ähnliches notiert? Auch eine schon besprochene Notiz derselben Woche zählt, sonst sähe es nur,
// wer zuerst dran ist. Sie bleibt, wo sie ist.
function haeuftSich(aufnahmen, alle, person, texte) {
  const wochen = new Set(aufnahmen.map((a) => woche(new Date(a.zeitpunkt)).kennung))
  return alle.some((x) => x.person !== person.id && x.freigabe === 'freitag' && (!x.baustein || wochen.has(woche(new Date(x.zeitpunkt)).kennung)) && aufnahmen.some((a) => aehnlichesNotiert(a, x, texte)))
}

// Eines, das nicht in einen Baustein passt, darf die anderen nicht aufhalten.
// seit: nur, was nach diesem Zeitpunkt dazukam oder freigegeben wurde.
function entwuerfe(daten, person, jetzt, seit = '') {
  const bisher = [...daten.aufnahme.values()].filter((a) => Date.parse(a.zeitpunkt) <= jetzt.getTime())
  const texte = texteVon(daten.baustein)
  const alle = buendle(bisher.filter((a) => a.geaendert > seit), daten.baustein).filter((e) => e.aufnahmen.some((a) => a.person === person.id))
    .map((e) => ({ ...e, baustein: entwirf({ ...e, rolle: person.rolle, erfasser: [person.id] }, jetzt), haeufung: haeuftSich(e.aufnahmen, bisher, person, texte) }))
  const passt = (t) => !pruefe('baustein', t.baustein).length
  return { passend: alle.filter(passt), zuGross: alle.filter((t) => !passt(t)) }
}
const kurz = (t) => ({ titel: t.baustein.titel, aufnahmen: t.aufnahmen })
// Wie briefing().zuGross, ohne die ganze Runde zu planen.
export const zuGross = (daten, person, jetzt) => entwuerfe(daten, person, jetzt).zuGross.map(kurz)

// Notizen von anderen am selben Anker, die noch auf ihre Runde warten. Sie zählen auch, wenn den Regeln nichts auffällt.
export const wartende = (b, daten) => [...daten.aufnahme.values()].filter((a) => a.freigabe === 'freitag' && !a.baustein && !b.erfasser.includes(a.person) && amSelbenAnker(a, b))

const stutzt = (v) => v?.vorschlag.art === 'widerspricht' && v.vorschlag.belege[0]
// Frühere Fassungen haben ähnliche Aufnahmen verschiedener Leute still in einen Baustein gelegt. Solange das kein Mensch
// bestätigt hat, steht es zum Nachsehen da, auch wenn die Regeln schweigen. Wer zusammenführt, hat es damit bestätigt.
export function inSich(b, daten) {
  const quellen = b.aufnahmen.map((id) => daten.aufnahme.get(id)).filter(Boolean)
  if (b.gesichtet || new Set(quellen.map((a) => a.person)).size < 2) return []
  const vorher = [...daten.baustein.values()].filter((x) => aufgegangen(x) && x.aufnahmen.some((id) => b.aufnahmen.includes(id)))
  const da = inhalt(b).map((i) => i.text)
  const wort = (a) => (a.text.trim() ? `„${gekuerzt(a.text.trim(), 300)}“` : 'eine Aufnahme ohne Text')
  return quellen.flatMap((x, i) => quellen.slice(0, i).filter((y) => y.person !== x.person && !wortgleich(x.text, y.text) && !vorher.some((z) => z.aufnahmen.includes(x.id) !== z.aufnahmen.includes(y.id))).map((y) => {
    const beleg = stutzt(vergleiche(entwirf({ aufnahmen: [x] }), [entwirf({ aufnahmen: [y] })])[0])
    return beleg && da.includes(beleg.neu) && da.includes(beleg.alt)
      ? { text: `Hier stehen zwei Angaben von verschiedenen Leuten, die vielleicht nicht zusammenpassen: „${beleg.neu}“ und „${beleg.alt}“.`, neu: beleg.neu, alt: beleg.alt, aufnahme: x.id, verbindung: null }
      : { text: `Hier stehen zwei Angaben von verschiedenen Leuten: ${wort(y)} und ${wort(x)}. Ob das zusammengehört, hat noch niemand bestätigt.`, neu: x.text, alt: y.text, aufnahme: x.id, verbindung: null }
  }))
}
export function sichte(b, person, jetzt = new Date(), daten) {
  if (daten) verlangeDa(daten, b.id)
  if (!person?.aktiv || !(person.fachverantwortung || b.erfasser.includes(person.id))) throw meldung('Bestätigen kann das, wer den Baustein mit festgehalten hat oder Fachverantwortung trägt.')
  return { ...b, gesichtet: { person: person.id, zeit: jetzt.toISOString() } }
}

// Was andere für Freitag bereitgelegt oder schon dagegen festgehalten haben. Es ist eine Vorsicht und kein offener Punkt:
// Ein bloßer Vorschlag stuft nichts herab. neu ist die Stelle in b, alt die beim anderen.
export function gegenstimmen(b, daten) {
  if (b.ruht) return []
  const wer = (id) => { const w = jemand(daten.person.get(id)?.rolle); return w.charAt(0).toUpperCase() + w.slice(1) }
  const wartend = wartende(b, daten).flatMap((a) => {
    const [v] = vergleiche(b, [entwirf({ aufnahmen: [a] })])
    if (v?.vorschlag.art !== 'widerspricht') return []
    const { neu, alt } = v.vorschlag.belege[0]
    return [{ text: `${wer(a.person)} hat dazu etwas anderes notiert: „${alt}“. Das klärt sich, sobald diese Notiz in einer Runde drankommt.`, neu, alt, aufnahme: a.id, verbindung: null }]
  })
  const vorgeschlagen = [...daten.verbindung.values()].filter((v) => [v.neu, v.alt].includes(b.id) && !einordnung(v, daten) && !fragt(v, b.id, daten) && v.vorschlag.art === 'widerspricht' && v.vorschlag.belege.length).flatMap((v) => {
    const andere = daten.baustein.get(v.neu === b.id ? v.alt : v.neu)
    if (!andere || andere.ruht) return []
    const { neu: dort, alt: hier } = gedreht(v.vorschlag, v.neu === b.id).belege[0]
    return { text: `${wer(andere.erfasser[0])} hat dazu etwas anderes festgehalten: „${dort}“. Ob sich das widerspricht, ist noch nicht eingeordnet.`, neu: hier, alt: dort, aufnahme: null, verbindung: v.id }
  })
  // In älteren Beständen ist manches als verwandt bestätigt, wobei die Regeln heute stutzen. Das bleibt gültig, steht aber zum
  // Nachsehen da.
  const frueher = amAnker(b, daten).filter((n) => n.verglichen && n.verbindungen.every((v) => v.bestaetigt.art !== 'widerspricht' && v.vorschlag.art !== 'widerspricht')).flatMap(({ baustein, verbindungen }) => {
    const beleg = stutzt(vergleiche(b, [baustein])[0])
    return beleg ? [{ text: `Hier stimmt vielleicht etwas nicht überein. Bei „${baustein.titel}“ steht: „${beleg.alt}“. Sieh noch einmal nach, ob beides gilt.`, neu: beleg.neu, alt: beleg.alt, aufnahme: null, verbindung: verbindungen.at(-1).id }] : []
  })
  return [...inSich(b, daten), ...vorgeschlagen, ...frueher, ...wartend]
}

// Die Liste zu „Das steht schon an Presse 9“: alles, was mit b noch niemand verglichen hat. Verdächtiges zuerst, dann was der
// eigenen Notiz am nächsten kommt, dann das Neueste. Dazu, was die Regeln an einem anderen Anker für verwandt halten. Der
// Vorschlag ist immer frisch gerechnet, ein gespeicherter kann alt sein.
// dran: Diese Frage gehört zu b. Sonst stellt sie sich beim anderen, der neuer ist oder sich zuletzt geändert hat.
// wieder: Bausteine, zu denen jemand seine Antwort ändern will. bisher ist diese Antwort, sie gilt bis zur neuen. klaerung ist
// der Satz dazu, der mit einer anderen Antwort wegfiele.
export function zuVergleichen(b, daten, jetzt = new Date(), wieder = []) {
  const hier = amAnker(b, daten).filter((n) => !n.verglichen || wieder.includes(n.baustein.id))
  const woanders = [...daten.verbindung.values()].filter((v) => (!v.bestaetigt && [v.neu, v.alt].includes(b.id) && fragt(v, b.id, daten)) || (v.neu === b.id && wieder.includes(v.alt)) || (v.alt === b.id && wieder.includes(v.neu)))
    .map((v) => ({ baustein: daten.baustein.get(v.neu === b.id ? v.alt : v.neu), verbindungen: [v] })).filter(({ baustein: x }) => x && !x.ruht && !amSelbenAnker(x, b))
  const voll = (x) => inhalt(x).map((i) => i.text).join('\n')
  return [...hier, ...woanders].map(({ baustein: x, verbindungen }) => {
    const offen = verbindungen.find((v) => !einordnung(v, daten))
    const { bestaetigt: bisher = null, klaerung } = (wieder.includes(x.id) && verbindungen.at(-1)) || {}
    const vorschlag = vergleiche(b, [x], jetzt)[0]?.vorschlag ?? { art: 'verwandt', belege: [] }
    const satz = { id: x.id, titel: x.titel, kern: kern(x), vorschlag, verdacht: vorschlag.art === 'widerspricht', bisher, klaerung: bisher?.art === 'widerspricht' ? klaerung?.text : undefined, dran: Boolean(bisher) || (offen ? fragt(offen, b.id, daten) : b.erstellt > x.erstellt || (b.erstellt === x.erstellt && b.id > x.id)) }
    return { satz, naehe: aehnlich(voll(b), voll(x), null, `${ankerText(b)} ${ankerText(x)}`).wert, erstellt: x.erstellt }
  }).sort((x, y) => y.satz.verdacht - x.satz.verdacht || y.naehe - x.naehe || y.erstellt.localeCompare(x.erstellt)).map((x) => x.satz)
}

// Hat diese Person den Text seit diesem Zeitpunkt schon neben einem anderen gelesen?
export const schonGelesen = (id, person, daten, seit) => [...daten.verbindung.values()].some(({ neu, alt, bestaetigt: a }) => a?.person === person.id && a.zeit >= seit && [[neu, a.kernNeu], [alt, a.kernAlt]].some(([x, k]) => x === id && k === kern(daten.baustein.get(id))))

// Der Sammeltipp. antworten nennt je Baustein die eigene Antwort, alles Übrige aus der Liste passt zusammen. b und liste sind so,
// wie sie zu sehen waren: Gezählt wird nur, was jemand gelesen hat. geaendert trägt ein Eintrag, der erst hinter der offenen
// Liste neu oder anders wurde. Vom Sammeltipp hat er nichts, sonst bestätigte jemand Ungelesenes.
export function entscheide(daten, person, b, liste, antworten = {}, jetzt = new Date()) {
  const heute = daten.baustein.get(b.id)
  if (!heute) throw meldung(FEHLT)
  const geaendert = meldung('Einer der Texte hat sich gerade geändert. Sieh bitte noch einmal hin.')
  if (kern(heute) !== kern(b)) throw geaendert
  return liste.flatMap((e) => {
    if (e.bisher && !e.geaendert && !antworten[e.id]) return [] // Ohne neue Antwort gilt die alte weiter.
    const x = daten.baustein.get(e.id)
    if (!x || kern(x) !== e.kern) throw geaendert
    if (!darfEinordnen(person, { neu: b.id, alt: x.id }, daten)) throw meldung('Vergleichen kann das, wer einen der beiden Bausteine festgehalten hat oder Fachverantwortung trägt.')
    if (e.verdacht && !antworten[e.id]) throw meldung(`Bei „${x.titel}“ stimmt vielleicht etwas nicht überein. Dazu braucht es eine eigene Antwort.`)
    if (e.geaendert && !antworten[e.id]) throw meldung(`Bei „${x.titel}“ hat sich gerade etwas geändert. Dazu braucht es eine eigene Antwort.`)
    const da = [...daten.verbindung.values()].filter((v) => [v.neu, v.alt].includes(b.id) && [v.neu, v.alt].includes(x.id))
    const [neu, alt] = e.dran ? [b.id, x.id] : [x.id, b.id]
    const zeit = jetzt.toISOString()
    // Inzwischen hat jemand anderes dieses Paar eingeordnet. Eine eigene Antwort darauf geht nicht still verloren.
    const gilt = (v) => einordnung(v, daten) && v.bestaetigt.zeit !== e.bisher?.zeit
    if (antworten[e.id] && da.length && da.every(gilt)) throw meldung(`Zu „${x.titel}“ hat gerade jemand anderes geantwortet. Sieh bitte noch einmal hin.`)
    const saetze = da.length ? da.filter((v) => !gilt(v)) : [neuerSatz('verbindung', { neu, alt, vorschlag: e.vorschlag, erstellt: zeit, geaendert: zeit })]
    return saetze.map((v) => ({ sammlung: 'verbindung', id: v.id, wie: (satz) => bestaetige({ ...(satz ?? v), vorschlag: gedreht(e.vorschlag, (satz ?? v).neu !== b.id) }, antworten[e.id] ?? 'verwandt', person, jetzt, daten) }))
  })
}
// Der Vorschlag ist aus Sicht von b gerechnet. Steht b in der Verbindung auf der anderen Seite, tauschen die Belege den Platz.
const gedreht = (vorschlag, tauschen) => (tauschen ? { ...vorschlag, belege: vorschlag.belege.map((x) => ({ ...x, neu: x.alt, alt: x.neu })) } : vorschlag)

// Eine einzelne Verbindung einordnen oder umordnen. Der Vorschlag wird dabei aufgefrischt: Was die Regeln heute dazu sagen, hat
// die Person jetzt gesehen, und der Hinweis zum Nachsehen verschwindet.
export function ordneEin(verbindung, art, person, daten, jetzt = new Date()) {
  const [neu, alt] = [daten.baustein.get(verbindung.neu), daten.baustein.get(verbindung.alt)]
  return bestaetige({ ...verbindung, vorschlag: vergleiche(neu, [alt], jetzt)[0]?.vorschlag ?? verbindung.vorschlag }, art, person, jetzt, daten)
}
// „Zurückholen“ nach dem Umordnen. vorher ist die Verbindung davor, seither der Bestand gleich danach. Ist seitdem jemand in einem
// der beiden aufgegangen, steht dessen Widerspruch nur noch an dieser Verbindung und ginge mit der alten Antwort verloren.
export function holeZurueck(verbindung, vorher, seither, daten) {
  const paar = [verbindung.neu, verbindung.alt]
  verlangeDa(daten, ...paar)
  if (fassung(verbindung.id, seither) !== fassung(verbindung.id, daten)) throw meldung('Dazu hat inzwischen jemand geantwortet oder etwas geklärt.')
  const darin = (d) => [...d.baustein.values()].filter((b) => paar.includes(b.ruht?.in)).map((b) => b.id)
  if (darin(daten).some((id) => !darin(seither).includes(id))) throw meldung('Inzwischen wurde einer der beiden mit einem weiteren Baustein zusammengeführt. Sieh es dir bitte noch einmal an.')
  return { ...verbindung, bestaetigt: vorher.bestaetigt, ...(vorher.beide && { beide: true }) }
}

// Bliebe der Titel eines anderen Bausteins am selben Anker, wären die beiden in keiner Liste auseinanderzuhalten.
const vergeben = (b, daten, ohne) => [...daten.baustein.values()].filter((x) => x.id !== b.id && x.id !== ohne && !x.ruht && amSelbenAnker(x, b)).map((x) => x.titel)
// Hat den Titel jemand selbst geschrieben, oder kommt er aus den Sätzen darunter? Es kann jeder davon sein: Nach dem
// Zusammenführen ergäbe sich oft ein anderer, und der alte gälte sonst als selbst geschrieben.
export const vonHand = (b) => ![undefined, ...inhalt(b).map((i) => i.text)].some((satz) => { const kurz = titelVon(b, null, [], satz); return b.titel === kurz || b.titel === titelVon(b, null, [kurz], satz) })

// Vorschau und Start rechnen über dieselbe Planung, damit das Briefing nichts anderes verspricht.
function plane(daten, person, jetzt, seit) {
  const bestand = [...daten.baustein.values()]
  const { passend, zuGross } = entwuerfe(daten, person, jetzt, seit)
  const alle = passend.map((t, i) => ({
    ...t,
    unterEinander: vergleiche(t.baustein, passend.slice(0, i).map((x) => x.baustein), jetzt).filter((v) => v.vorschlag.art === 'widerspricht'),
    verbindungen: vergleiche(t.baustein, bestand, jetzt),
  }))
  const gegner = new Set(alle.flatMap((t) => t.unterEinander.flatMap((v) => [v.neu, v.alt])))
  const rang = (t) => (gegner.has(t.baustein.id) || t.verbindungen.some((v) => v.vorschlag.art === 'widerspricht') ? 0 : t.haeufung ? 1 : t.verbindungen.length || amAnker(t.baustein, daten).length ? 2 : 3)
  alle.sort((a, b) => rang(a) - rang(b) || a.aufnahmen[0].zeitpunkt.localeCompare(b.aufnahmen[0].zeitpunkt))
  const themen = []
  const rest = []
  let summe = 0
  const gelesen = new Set() // Was in dieser Runde bis dahin schon einmal auf dem Schirm stand.
  const mit = { ...daten, baustein: new Map(daten.baustein) }
  for (const t of alle) {
    // Bleibt der Gegner für das nächste Mal liegen, findet ihn der Abgleich dort.
    const verbindungen = [...t.unterEinander.filter((v) => mit.baustein.has(v.alt)), ...t.verbindungen]
    // Stehen zwei Themen am selben Anker, fragt das spätere nach dem früheren. Deshalb eine Millisekunde Abstand.
    const baustein = { ...t.baustein, titel: titelVon(t.baustein, t.aufnahmen[0].art, vergeben(t.baustein, mit)), erstellt: new Date(jetzt.getTime() + themen.length).toISOString(), gespraech: fragen(t.baustein, verbindungen, mit) }
    const liste = zuVergleichen(baustein, mit, jetzt)
    const zahlen = { eintraege: liste.length, verdacht: liste.filter((e) => e.verdacht).length, bekannt: liste.filter((e) => !e.verdacht && gelesen.has(e.id)).length }
    const thema = { ...t, baustein, verbindungen, ...zahlen, ...aufwand({ baustein, ...zahlen }) }
    if (themen.length && summe + thema.sekunden > SEKUNDEN.runde) { rest.push(t); continue }
    summe += thema.sekunden
    themen.push(thema)
    mit.baustein.set(baustein.id, baustein)
    for (const id of [baustein.id, ...liste.map((e) => e.id)]) gelesen.add(id)
  }
  return { themen, rest, zuGross, summe }
}

export function briefing(person, daten, jetzt) {
  const { themen, rest, zuGross, summe } = plane(daten, person, jetzt)
  const titel = (id) => (daten.baustein.get(id) ?? themen.find((t) => t.baustein.id === id).baustein).titel
  const zaehle = (was) => themen.reduce((s, t) => s + t[was], 0)
  return {
    themen: themen.map((t) => ({ ...kurz(t), haeufung: t.haeufung, neu: !t.eintraege, eintraege: t.eintraege, verdacht: t.verdacht, fragen: t.fragen, verbindungen: t.verbindungen.map((v) => ({ art: v.vorschlag.art, alt: v.alt, titel: titel(v.alt) })), gegenstimmen: gegenstimmen(t.baustein, daten) })),
    haeufungen: themen.filter((t) => t.haeufung).length,
    verbindungen: themen.reduce((s, t) => s + t.verbindungen.length, 0),
    eintraege: zaehle('eintraege'),
    fragen: zaehle('fragen'),
    tipps: zaehle('tipps'),
    minuten: Math.ceil(summe / 60),
    rest: rest.map(kurz),
    zuGross: zuGross.map(kurz),
    unentschieden: [...daten.aufnahme.values()].filter((a) => a.person === person.id && a.freigabe === 'offen' && !a.baustein),
  }
}

export function starte(daten, person, jetzt, seit) {
  const { themen } = plane(daten, person, jetzt, seit)
  if (!themen.length) return []
  const ids = themen.map((t) => t.baustein.id)
  const offen = [...daten.runde.values()].find((r) => r.person === person.id && !r.beendet)
  const zeit = jetzt.toISOString()
  const runde = offen ?? neuerSatz('runde', { woche: woche(jetzt).kennung, person: person.id, begonnen: zeit, erstellt: zeit, geaendert: zeit })
  const anlegen = (sammlung, satz) => ({ sammlung, id: satz.id, wie: () => satz })
  return [
    { sammlung: 'runde', id: runde.id, wie: (r) => ({ ...(r ?? runde), bausteine: [...(r ?? runde).bausteine, ...ids] }) },
    ...themen.map((t) => anlegen('baustein', t.baustein)),
    ...themen.flatMap((t) => t.verbindungen.map((v) => anlegen('verbindung', v))),
    ...themen.flatMap((t) => t.aufnahmen.map((a) => ({
      sammlung: 'aufnahme', id: a.id,
      wie: (satz) => {
        if (!satz || satz.baustein || satz.freigabe !== 'freitag') throw meldung('Eine der Aufnahmen ist inzwischen schon verarbeitet oder zurückgezogen. Starte die Runde bitte noch einmal.')
        return { ...satz, baustein: t.baustein.id }
      },
    }))),
  ]
}

const KEINE_NOETIG = 'Keine nötig'

export function beantworte(baustein, frage, antwort, jetzt = new Date(), andere = []) {
  const g = baustein.gespraech.find((x) => x.id === frage.id)
  if (!g) throw meldung('Diese Frage gehört nicht zu diesem Baustein.')
  const automatisch = !vonHand(baustein)
  let b = nimmZurueck(baustein, g.id)
  const nennung = g.feld === 'hilfsmittel' || g.feld === 'sicherheit'
  if (nennung && g.antwort === KEINE_NOETIG) b[g.feld].keine = false
  if (g.feld === 'anker' && g.antwort && b.anker[0]?.wert === g.antwort.slice(0, 120)) b.anker = b.anker.slice(1)
  const keine = antwort?.keine === true || (nennung && !b[g.feld].liste.length && typeof antwort === 'string' && nichtNoetig(antwort))
  if (keine && !nennung) throw meldung('„Keine nötig“ gibt es nur bei Hilfsmitteln und Sicherheit.')
  const text = keine ? KEINE_NOETIG : (antwort ?? '').trim()
  b.gespraech = b.gespraech.map((x) => (x.id === g.id ? { ...x, antwort: text, uebersprungen: !text, zeit: jetzt.toISOString() } : x))
  if (keine) {
    if (b[g.feld].liste.length) throw meldung('Dazu steht schon etwas im Baustein. „Keine nötig“ passt nicht dazu.')
    b[g.feld].keine = true
  } else if (text && !leereAntwort(text)) {
    const quelle = { art: 'antwort', id: g.id }
    if (g.feld === 'anker') {
      const typ = ROLLEN.find((r) => r.id === b.rolle).anker[0]
      if (!b.anker.length) b.anker = [{ typ, wert: text.slice(0, 120) }]
    } else if (g.feld === 'notiz') b = lege(b, ordne(text, 'stoerung', b.rolle), quelle)
    else b = lege(b, saetze(text).map((t) => ({ feld: g.feld, text: t })), quelle, g.bezug.schritt)
  }
  if (automatisch) b.titel = titelVon(b, null, andere)
  return b
}

// Nach jeder Änderung am Inhalt: frische Vorschläge. Gegebene Antworten bleiben stehen, ob sie noch gelten, sagt ihr Abdruck.
function gleicheAb(b, vorher, daten, jetzt) {
  if (kern(b) === kern(vorher)) return { neue: [], geaendert: [] }
  const da = [...daten.verbindung.values()].filter((v) => [v.neu, v.alt].includes(b.id) && daten.baustein.has(v.neu) && daten.baustein.has(v.alt))
  const geaendert = da.filter((v) => v.bestaetigt?.art !== 'widerspricht').map((v) => {
    const [neu, alt] = [v.neu, v.alt].map((id) => (id === b.id ? b : daten.baustein.get(id)))
    return { ...gestempelt(v, daten), vorschlag: vergleiche(neu, [alt], jetzt)[0]?.vorschlag ?? { art: 'verwandt', belege: [] } }
  }).filter((v) => JSON.stringify(v) !== JSON.stringify(daten.verbindung.get(v.id)))
  if (b.ruht) return { neue: [], geaendert }
  const frei = [...daten.baustein.values()].filter((x) => !da.some((v) => [v.neu, v.alt].includes(x.id)))
  const zaehlen = da.filter((v) => ![v.neu, v.alt].some((id) => aufgegangen(daten.baustein.get(id)))).length
  const neue = vergleiche(b, frei, jetzt).filter((v, i) => v.vorschlag.art === 'widerspricht' || i < 3 - zaehlen)
  return { neue, geaendert }
}
const schreibe = (b, { neue, geaendert }) => [{ sammlung: 'baustein', id: b.id, wie: () => b }, ...[...geaendert, ...neue].map((v) => ({ sammlung: 'verbindung', id: v.id, wie: () => v }))]
const FEHLT = 'Diesen Baustein gibt es nicht mehr.'

// Der Weg der Oberfläche: rechnet mit dem frischesten Stand und liefert Änderungen. gesehen ist die Zeit der letzten
// Antwort, wie sie das Fenster gezeigt hat.
export function antworte(daten, person, id, frage, antwort, jetzt = new Date(), gesehen) {
  const vorher = daten.baustein.get(id)
  if (!vorher) throw meldung(FEHLT)
  verlangeDa(daten, id)
  if (!person?.aktiv || !vorher.erfasser.includes(person.id)) throw meldung('Antworten kann hier nur, wer den Baustein mit erfasst hat.')
  const g = vorher.gespraech.find((x) => x.id === frage)
  if (g && gesehen !== undefined && g.zeit !== gesehen) throw meldung('Diese Frage ist in einem anderen Fenster schon beantwortet. Deine Antwort steht noch da.')
  const b = beantworte(vorher, { id: frage }, antwort, jetzt, vergeben(vorher, daten))
  const abgleich = gleicheAb(b, vorher, daten, jetzt)
  // Nachgefragt wird nur, wenn vorher noch gar nichts oder kein Anker da war. Sonst nähme das Gespräch kein Ende.
  if (!['notiz', 'anker'].includes(g.feld)) return schreibe(b, abgleich)
  // Offene Fragen aus der alten Antwort zitieren etwas, das nicht mehr dasteht. Neu gestellt behalten sie ihre id, damit Angefangenes stehen bleibt.
  const alte = g.zeit ? b.gespraech.filter((x) => !x.zeit) : []
  b.gespraech = b.gespraech.filter((x) => !alte.includes(x))
  const danach = { ...daten, baustein: new Map(daten.baustein).set(id, b) }
  const da = [...daten.verbindung.values()].filter((v) => v.neu === id && !aufgegangen(daten.baustein.get(v.alt))).map((v) => abgleich.geaendert.find((x) => x.id === v.id) ?? v).map((v) => (einordnung(v, danach) ? v : { ...v, bestaetigt: null }))
  const mehr = fragen(b, [...da, ...abgleich.neue], daten).map((f) => ({ ...f, id: alte.find((x) => x.schluessel === f.schluessel)?.id ?? f.id }))
  return schreibe({ ...b, gespraech: [...b.gespraech, ...mehr] }, abgleich)
}

// Gemeinsamer Weg für Lücken und Bearbeiten. werte ist ein Objekt oder rechnet es aus dem frischesten Satz.
export function aendereInhalt(daten, id, werte, person, jetzt = new Date()) {
  const vorher = daten.baustein.get(id)
  if (!vorher) throw meldung(FEHLT)
  verlangeDa(daten, id)
  const neu = typeof werte === 'function' ? werte(vorher) : werte
  if (!neu) return []
  const b = bearbeite({ ...vorher, bearbeitet: nurBearbeitet(vorher, daten) }, neu, person, jetzt, vergeben({ ...vorher, ...neu }, daten))
  return schreibe(b, gleicheAb(b, vorher, daten, jetzt))
}

// Eine Antwort auf eine Lücke. null heißt: Damit ist sie nicht gefüllt.
export function fuelle(b, feld, text) {
  if ((feld === 'hilfsmittel' || feld === 'sicherheit') && nichtNoetig(text) && !b[feld].liste.length) return { [feld]: { keine: true, liste: [] } }
  const saetzeDarin = saetze(text)
  if (!saetzeDarin.length || leereAntwort(text)) return null
  if (feld === 'anker') return { anker: [...b.anker, { typ: ROLLEN.find((r) => r.id === b.rolle).anker[0], wert: text.trim().slice(0, 120) }] }
  if (feld === 'schritte') return { schritte: [...b.schritte, ...saetzeDarin.map((t) => ({ id: kennung(), text: t, woran: '' }))] }
  if (feld === 'hilfsmittel' || feld === 'sicherheit') return { [feld]: { keine: false, liste: [...b[feld].liste, ...saetzeDarin] } }
  return { [feld]: [...zeilen(b[feld]), ...saetzeDarin].join('\n') }
}

export function bearbeite(baustein, werte, person, jetzt = new Date(), andere = []) {
  const fremd = Object.keys(werte).find((k) => !INHALT.includes(k))
  if (fremd) throw meldung(`„${fremd}“ lässt sich hier nicht ändern.`)
  const b = structuredClone({ ...baustein, ...werte })
  for (const feld of ['hilfsmittel', 'sicherheit']) if (b[feld].liste.length) b[feld].keine = false
  for (const feld of Object.keys(b.herkunft)) {
    const da = inhalt(b).filter((i) => i.feld === feld).map((i) => i.text)
    const bekannt = b.herkunft[feld].filter((h) => da.includes(h.text))
    b.herkunft[feld] = [...bekannt, ...[...new Set(da)].filter((t) => !bekannt.some((h) => h.text === t)).map((text) => ({ art: 'hand', id: person.id, text }))]
  }
  // Sonst stünden oben 60 Nm und im Schritt darunter 80. Einen selbst geschriebenen Titel rührt niemand an.
  if (!('titel' in werte) && !vonHand(baustein)) b.titel = titelVon(b, null, andere)
  // Wer den Inhalt ändert, bestätigt ihn später nicht selbst.
  if (!b.erfasser.includes(person.id)) {
    b.erfasser = [...b.erfasser, person.id]
    b.bearbeitet = [...b.bearbeitet, person.id]
  }
  const fehler = pruefe('baustein', b)
  if (fehler.length) throw meldung(klartext(fehler[0]) + '.')
  return b
}

export function loese(daten, baustein, aufnahme, jetzt = new Date()) {
  verlangeDa(daten, baustein.id)
  if (baustein.aufnahmen.length < 2) throw meldung('Das ist die einzige Aufnahme in diesem Baustein.')
  const b = { ...nimmZurueck(baustein, aufnahme.id), aufnahmen: baustein.aufnahmen.filter((id) => id !== aufnahme.id) }
  if (!vonHand(baustein)) b.titel = titelVon(b, null, vergeben(b, daten))
  // Kam die Aufnahme beim Zusammenführen her und der andere ist wieder da, gehört sie ihm. Sonst machte die nächste Runde einen dritten daraus.
  const zurueck = [...daten.baustein.values()].find((x) => x.id !== b.id && !x.ruht && x.aufnahmen.includes(aufnahme.id))
  return [
    ...schreibe(b, gleicheAb(b, baustein, daten, jetzt)),
    { sammlung: 'aufnahme', id: aufnahme.id, wie: (a) => ({ ...a, baustein: zurueck?.id ?? null }) },
  ]
}

function verschmelze(alt, neu, daten) {
  const satz = structuredClone(alt)
  const zugaben = []
  for (const k of neu.anker) if (!satz.anker.some((a) => gleicherAnker(a.wert, k.wert))) { satz.anker.push({ ...k }); zugaben.push({ feld: 'anker', text: k.wert, art: 'angehaengt' }) }
  // „Anzeige zurückgesetzt“ kann drüben ein Merkmal sein und hier ein Schritt. Nur Gleiches mit Gleichem vergleichen.
  const vorhanden = (feld, text) => inhalt(alt).some((i) => i.feld === feld && !i.woran && i.text.toLowerCase() === text.toLowerCase())
  for (const i of inhalt(neu)) {
    if (i.woran || vorhanden(i.feld, i.text)) continue
    zugaben.push({ feld: i.feld, text: i.text, art: inhalt(alt).some((x) => x.feld === i.feld) ? 'angehaengt' : 'uebernommen' })
    if (i.feld === 'schritte') {
      const s = neu.schritte.find((x) => x.id === i.schritt && x.text === i.text)
      // Zurückgeholt und geändert kommt derselbe Schritt ein zweites Mal, mit anderem Text.
      satz.schritte.push({ ...s, ...(satz.schritte.some((x) => x.id === s.id) && { id: kennung() }) })
    } else if (typeof satz[i.feld] === 'string') satz[i.feld] = [satz[i.feld], i.text].filter(Boolean).join('\n')
    else { satz[i.feld].liste.push(i.text); satz[i.feld].keine = false }
  }
  for (const s of neu.schritte) {
    const da = satz.schritte.find((x) => x.text.toLowerCase() === s.text.toLowerCase())
    const fehlt = zeilen(s.woran).filter((z) => !hat(zeilen(da.woran), z))
    zugaben.push(...fehlt.map((text) => ({ feld: 'schritte', text, art: da.woran ? 'angehaengt' : 'uebernommen' })))
    da.woran = [...zeilen(da.woran), ...fehlt].join('\n')
  }
  for (const feld of ['hilfsmittel', 'sicherheit']) if (!satz[feld].liste.length && neu[feld].keine) satz[feld].keine = true
  for (const feld of Object.keys(satz.herkunft)) satz.herkunft[feld].push(...neu.herkunft[feld].filter((h) => !satz.herkunft[feld].some((x) => x.id === h.id && x.text === h.text)))
  // Die strengere Einstufung gewinnt, eine fehlende bleibt offen.
  satz.kritisch = alt.kritisch === true || neu.kritisch === true ? true : alt.kritisch ?? neu.kritisch
  satz.erfasser = [...new Set([...alt.erfasser, ...neu.erfasser])]
  satz.bearbeitet = [...new Set([...nurBearbeitet(alt, daten), ...neu.erfasser.filter((p) => !alt.erfasser.includes(p))])]
  satz.aufnahmen = [...new Set([...alt.aufnahmen, ...neu.aufnahmen])]
  // Hervorgeholt und noch einmal zusammengeführt kommen dieselben Fragen wieder. Es gilt, was zuletzt geantwortet wurde.
  const juengste = (g) => neu.gespraech.find((x) => x.id === g.id && x.zeit > (g.zeit ?? '')) ?? g
  satz.gespraech = [...alt.gespraech.map(juengste), ...neu.gespraech.filter((g) => !alt.gespraech.some((x) => x.id === g.id))]
  if (inSich(neu, daten).length) satz.gesichtet = null
  // Ohne neuen Text bleibt auch der Titel. Sonst kostete er eine Freigabe, obwohl nichts dazukam.
  if (zugaben.length && !vonHand(alt)) satz.titel = titelVon(satz, null, vergeben(satz, daten, neu.id))
  return { satz, zugaben }
}

const krach = (v) => v?.bestaetigt?.art === 'widerspricht'
const tausche = (x) => (x?.kernNeu === undefined ? x : { ...x, kernNeu: x.kernAlt, kernAlt: x.kernNeu })
// Vorschlag und Antwort werden dabei ohnehin neu gesetzt.
const drehe = (v) => ({ ...v, neu: v.alt, alt: v.neu, klaerung: tausche(v.klaerung) })

// Ohne Abdruck gilt eine Klärung nicht. Dann sieht jemand noch einmal hin, ob die Sätze den gemeinsamen Text decken.
const UNGEDECKT = { kernNeu: '', kernAlt: '' }

// Was zwischen dem gemeinsamen Baustein und einem Dritten steht. a ist die Verbindung des älteren zum Dritten, n die des neueren,
// eine davon darf fehlen. alt und neu sind die beiden ids, vorher und danach die Bestände vor und nach dem neuen Text. Die Tabelle
// dazu steht im Vertrag.
export function vereinige(a, n, { alt, neu, vorher, danach, neuerText, jetzt }) {
  // n, als gehörte sie schon dem gemeinsamen. Ihre Antwort gilt weiter nur den Texten, zu denen sie gegeben wurde. Ein Satz, der
  // nach dem Umordnen nur noch ruht, bleibt beim neueren, zu diesem Paar hat ihn niemand geschrieben.
  const m = n && { ...gestempelt(n, vorher), ...(n.neu === neu ? { neu: alt } : { alt }), klaerung: krach(n) ? n.klaerung : null }
  const v = a ? gestempelt(a, vorher) : m
  if (krach(n)) {
    const geltende = [a, n].filter((x) => krach(x) && x.klaerung).map((x) => x.klaerung)
    const juengste = geltende.reduce((x, y) => (y.zeit > x.zeit ? y : x), geltende[0])
    const w = krach(a) ? a : { ...m, id: v.id, rev: v.rev, erstellt: v.erstellt, geaendert: v.geaendert }
    const deckt = krach(a) && geklaert(a, vorher) && geklaert(n, vorher) ? abdruecke(w, danach) : UNGEDECKT
    return { ...w, klaerung: juengste ? { ...juengste, text: [...new Set(geltende.flatMap((x) => zeilen(x.text)))].join('\n'), ...deckt } : null }
  }
  // Durfte jemand die Klärung nicht geben, wird sie auch dadurch nicht gültig, dass diese Person den neueren mit erfasst hat.
  if (krach(a)) return !geklaert(a, vorher) && geklaert(a, danach) ? { ...a, klaerung: { ...a.klaerung, ...UNGEDECKT } } : a
  const dritter = v.neu === alt ? v.alt : v.neu
  // Eine überholte Antwort gilt wieder, wenn durch das Zusammenführen genau der Text entsteht, zu dem sie gegeben wurde.
  const antwortA = a && (einordnung(a, vorher) ?? einordnung(a, danach))
  const antwortN = n && einordnung(n, vorher)
  const schuldet = (x, id) => Boolean(x && !x.bestaetigt && fragt(x, id, vorher))
  // Der Vorschlag am neueren trifft den gemeinsamen nur mit neuem Text. Den Dritten trifft er immer, außer jemand hat genau die
  // Texte verglichen, die danach dastehen. Zwei verschiedene Antworten fragt der gemeinsame neu, der Dritte hat sich nicht geändert.
  const er = schuldet(a, alt) || (neuerText && schuldet(n, neu)) || Boolean(antwortA && antwortN && antwortA !== antwortN)
  const auchDritter = schuldet(a, dritter) || (schuldet(n, dritter) && (neuerText || !antwortA))
  const frisch = (x) => {
    const [vorn, hinten] = [x.neu, x.alt].map((id) => ({ ...danach.baustein.get(id), ruht: null })) // Mit Abgelegten vergliche er sonst nicht.
    return { ...x, vorschlag: vergleiche(vorn, [hinten], jetzt)[0]?.vorschlag ?? { art: 'verwandt', belege: [] } }
  }
  if (er || auchDritter) {
    const { beide, ...rest } = !(er && auchDritter) && v.neu !== (er ? alt : dritter) ? drehe(v) : v
    return frisch({ ...rest, bestaetigt: null, ...(er && auchDritter && { beide: true }) })
  }
  if (!v.bestaetigt) return null
  if (antwortA && antwortA === antwortN) return { ...v, bestaetigt: { ...v.bestaetigt, ...abdruecke(v, danach) } }
  return einordnung(v, danach) ? v : frisch(v)
}

// Für alte Sicherungen: Aus mehreren Verbindungen zu einem Paar wird eine. Der Text gilt als neu, sonst verlöre eine offene Frage
// gegen eine Antwort. Ein Widerspruch schlägt jede Frage. Er kommt zuerst, dann, was gilt, und bei gleichem Rang entscheidet die
// id: Zu dritt käme sonst je nach Reihenfolge in der Datei etwas anderes heraus.
export function eineJePaar(daten, jetzt = new Date()) {
  const rang = (v) => (krach(v) ? 0 : einordnung(v, daten) ? 1 : v.bestaetigt ? 2 : 3)
  const paare = new Map()
  for (const v of daten.verbindung.values()) {
    const paar = [v.neu, v.alt].sort().join()
    if (paare.has(paar)) paare.get(paar).push(v)
    else paare.set(paar, [v])
  }
  const zuEiner = (l) => l.sort((x, y) => rang(x) - rang(y) || x.id.localeCompare(y.id)).reduce((a, n) => vereinige(a, n, { alt: a.neu, neu: a.neu, vorher: daten, danach: daten, neuerText: true, jetzt }))
  return new Map([...paare.values()].map(zuEiner).map((v) => [v.id, v]))
}

// Hier stutzen die Regeln nur, weil die Wörter anders stehen. Das kann ein Mensch richtigstellen, einen genannten Gegensatz nicht.
const NUR_GESTELLT = /^(?:Dieselben Wörter, anders verteilt|Andere Reihenfolge)$/
// hinweise: Sätze, bei denen die Regeln stutzen, obwohl ein Mensch „Dasselbe“ gesagt hat. Dann fragt die Ansicht noch einmal nach.
// Der jüngere geht im älteren auf. Welcher an der Verbindung vorn steht, sagt nur, wer zuletzt gefragt war.
export function fuehreZusammen(x, y, daten, jetzt = new Date()) {
  const [alt, neu] = x.erstellt > y.erstellt ? [y, x] : [x, y]
  if (alt.ruht || neu.ruht) throw meldung('Einer der beiden Bausteine ist abgelegt.')
  const beanstandet = [neu, alt].find((b) => offeneEinwaende(b, daten).length)
  if (beanstandet) throw meldung(`Gegen „${beanstandet.titel}“ ist noch ein Einwand offen. Er ginge beim Zusammenführen verloren.`)
  const paar = [alt.id, neu.id]
  const zwischen = [...daten.verbindung.values()].filter((v) => paar.includes(v.neu) && paar.includes(v.alt))
  if (zwischen.some((v) => einordnung(v, daten) === 'widerspricht' && !geklaert(v, daten))) throw meldung(`Zwischen „${alt.titel}“ und „${neu.titel}“ ist noch ein Widerspruch offen. Er ginge beim Zusammenführen verloren.`)
  const bestaetigt = zwischen.some((v) => einordnung(v, daten) === 'gleich')
  const stutzig = streit(neu, alt)
  const strittig = stutzig.find((s) => !bestaetigt || !NUR_GESTELLT.test(s.zeichen))
  if (strittig) throw Object.assign(meldung(`Dafür müssten beide Sätze gleich lauten: „${strittig.neu.text}“ und „${strittig.alt.text}“. Gleiche einen an oder lass beide stehen.`), { angleichen: true })
  // Die Regeln oben übersehen Gegensätze. Deshalb reicht ihr Schweigen nicht.
  if (!bestaetigt) throw meldung('Dass beide dasselbe sagen, hat noch niemand bestätigt.')
  const zeit = jetzt.toISOString()
  const { satz, zugaben } = verschmelze(alt, neu, daten)
  // Der neuere behält seine Verbindungen, wie sie sind, und kommt mit ihnen zurück, wenn ihn jemand hervorholt. Was zwischen dem
  // gemeinsamen und einem Dritten steht, entsteht aus beiden neu. Ob der Dritte gerade abgelegt ist, spielt keine Rolle.
  const danach = { ...daten, baustein: new Map(daten.baustein).set(alt.id, satz) }
  const alle = [...daten.verbindung.values()].filter((v) => daten.baustein.has(v.neu) && daten.baustein.has(v.alt))
  const zu = (b, dritter) => alle.filter((v) => [v.neu, v.alt].includes(b.id) && [v.neu, v.alt].includes(dritter))
  const dritte = new Set(alle.flatMap((v) => (paar.includes(v.neu) ? [v.alt] : paar.includes(v.alt) ? [v.neu] : [])).filter((id) => !paar.includes(id)))
  const verbindungen = [...dritte].flatMap((dritter) => {
    const [a] = zu(alt, dritter)
    const n = zu(neu, dritter)
    const wie = { alt: alt.id, neu: neu.id, vorher: daten, danach, neuerText: kern(satz) !== kern(alt), jetzt }
    // Ältere Bestände haben zu einem Paar manchmal mehrere.
    const v = (n.length ? n : [undefined]).reduce((bisher, x) => vereinige(bisher, x, wie), a)
    if (!v || JSON.stringify(v) === JSON.stringify(a)) return []
    return [a ? v : { ...v, id: kennung(), rev: 0, erstellt: zeit, geaendert: zeit }]
  })
  return {
    satz,
    zugaben,
    hinweise: stutzig.map((s) => ({ neu: s.neu.text, alt: s.alt.text })),
    aenderungen: [
      { sammlung: 'baustein', id: alt.id, wie: (a) => verschmelze(a, neu, daten).satz },
      { sammlung: 'baustein', id: neu.id, wie: (n) => {
        if (n.ruht) throw meldung('Dieser Baustein ist schon abgelegt.')
        return { ...n, ruht: { grund: `Zusammengeführt mit „${alt.titel}“`, zeit, in: alt.id } }
      } },
      ...neu.aufnahmen.filter((id) => daten.aufnahme.has(id)).map((id) => ({ sammlung: 'aufnahme', id, wie: (a) => ({ ...a, baustein: alt.id }) })),
      ...[...zwischen.map((v) => gestempelt(v, daten)), ...verbindungen].filter((v) => v !== daten.verbindung.get(v.id)).map((v) => ({ sammlung: 'verbindung', id: v.id, wie: () => v })),
    ],
  }
}
