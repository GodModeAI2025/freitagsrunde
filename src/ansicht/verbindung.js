// Zwei Bausteine nebeneinander: vergleichen, zusammenführen, klären.
import { wendeAn } from '../kern/typen.js'
import { inhalt, zeilen } from '../kern/entwurf.js'
import { an, wann } from '../kern/sprache.js'
import { aehnlich, amSelbenAnker } from '../kern/worte.js'
import { entscheide, fuehreZusammen, holeZurueck, ordneEin as trage, schonGelesen, vergleiche, vonHand } from '../kern/runde.js'
import { bewerte, darfEinordnen, einordnung, faellt, fassung, gestempelt, kern, klaere, stand, wegfall, ziel } from '../kern/stand.js'
import { abweichung } from '../kern/vergleich.js'
import { h, datum, zahl } from './bau.js'
import { darin, einmal, streit, vergleichbar, vorsicht } from './gang.js'
import { STATUS, name, rolleTitel, textfeld, tippe, verbindungTitel } from './teile.js'
import { daten, eigen, geh, hole, ich, lage, melde, satzZu, schliesseDialog, schweig, weg, zeichne, zeigeDialog, zusammen } from '../lage.js'

const BEDEUTUNG = {
  gleich: 'Nur noch einmal aufgenommen',
  verwandt: 'Beides gilt',
  widerspricht: 'Beides zugleich geht nicht',
  keine: 'Die Ähnlichkeit ist Zufall',
}
const ANTWORTEN = ['gleich', 'verwandt', 'widerspricht']
const FELD = { anker: 'Anker', ausloeser: 'Woran man es erkennt', schritte: 'So geht es', hilfsmittel: 'Hilfsmittel', sicherheit: 'Sicherheit', bedingungen: 'Wann es gilt', stolperstellen: 'Was leicht falsch läuft' }

// So schnell hat niemand gelesen, was gerade erst dasteht. Ohne die Pause träfe ein Doppelklick schon die nächste Frage.
const wurzel = document.documentElement
let ruhe
function halteInne() {
  wurzel.classList.add('ruhe') // Solange nimmt keine Taste einen Klick an, siehe stil.css.
  clearTimeout(ruhe)
  ruhe = setTimeout(() => wurzel.classList.remove('ruhe'), 600)
}
// Durch diese eine Stelle geht jede Antwort auf Texte, die nebeneinanderstehen. Gezeichnet wird bei jeder Taste neu, gelesen hat
// das noch niemand. Es zählt deshalb, was beim ersten Blick dastand: Nach einer Änderung führt der erste Tipp nur dorthin, und
// erst der nächste gilt. ids nennt alles, woran die Antwort hängt, satz die Meldung dazu.
export function blick(ort, ids, satz) {
  if (!lage.gesehen.has(ort)) {
    lage.gesehen.set(ort, { stand: new Map(ids.map((id) => [id, fassung(id, daten())])), neu: new Set() })
    halteInne()
  }
  const da = lage.gesehen.get(ort)
  const anders = (d) => ids.filter((id) => da.stand.get(id) !== fassung(id, d))
  for (const id of anders(daten())) da.neu.add(id)
  const marke = (id) => `${ort} ${id}`
  return {
    neu: (id) => da.neu.has(id),
    marke: (id) => da.neu.has(id) && h('p.hinweis.verdacht', { 'data-neu': marke(id) }, h('b', 'Gerade geändert')),
    // null heißt: Der Tipp hat nur hingeführt. undefined heißt: Er kam zu schnell, das schafft nur noch die Eingabetaste.
    async antworte(rechne, mehr) {
      const zuFrueh = wurzel.classList.contains('ruhe')
      halteInne()
      if (zuFrueh) return undefined
      const geaendert = anders(daten())
      if (geaendert.length) {
        for (const id of geaendert) da.stand.set(id, fassung(id, daten()))
        melde(satz(geaendert), { ernst: true })
        const stelle = geaendert.map((id) => document.querySelector(`[data-neu="${marke(id)}"]`)).find(Boolean)
        ;(stelle?.closest('.eintraege > li, .wegseite') ?? stelle)?.scrollIntoView() // An den oberen Rand, unten läge die Meldung darüber.
        return null
      }
      const gut = await zusammen((d) => {
        if (anders(d).length) throw eigen(satz(anders(d)))
        return rechne(d)
      }, mehr)
      halteInne()
      if (!gut) return false
      lage.gesehen.delete(ort)
      lage.wieder = null
      lage.meldung?.ernst ? schweig() : zeichne() // „Sieh noch einmal hin“ ist damit erledigt.
      return true
    },
  }
}
const hatSichGeaendert = (was) => `${was} hat sich gerade geändert. Sieh bitte noch einmal hin.`
const blickAuf = (v) => blick(v.id, [v.neu, v.alt, v.id], (geaendert) => hatSichGeaendert(geaendert.every((id) => id === v.id) ? 'Diese Einordnung' : 'Einer der beiden Texte'))

function hebeHervor(text, stellen) {
  let bis = 0
  return [stellen.map(([a, e]) => { const teil = [text.slice(bis, a), h('mark', text.slice(a, e))]; bis = e; return teil }), text.slice(bis)]
}
// Die Markierung hängt nicht daran, ob die Regeln etwas gemeldet haben. paare nennt, was sie gemeldet haben. Kommen auf ein
// gemeinsames Wort mehr als vier andere, bleibt der Satz ohne Farbe. Sonst wäre fast alles bunt.
function satz(text, drueben, paare) {
  const gemeldet = paare.find(([hier]) => hier === text)?.[1]
  if (gemeldet) return hebeHervor(text, abweichung(text, gemeldet).neu)
  const [naechster] = drueben.map((t) => ({ t, ...aehnlich(text, t) })).sort((a, b) => b.wert - a.wert)
  if (!naechster?.gemeinsam.length) return text
  const { neu, alt } = abweichung(text, naechster.t)
  const anders = [...neu.map(([a, e]) => text.slice(a, e)), ...alt.map(([a, e]) => naechster.t.slice(a, e))].join(' ').split(/\s+/).filter(Boolean).length
  return anders <= 4 * naechster.gemeinsam.length ? hebeHervor(text, neu) : text
}
// Immer der ganze Text. Ein Auszug wäre wieder nur, was die Regeln für wichtig halten.
function wortlaut(b, andere, paare = []) {
  const liste = inhalt(b)
  const drueben = andere ? inhalt(andere).map((i) => i.text) : []
  // „Keine nötig“ und die Einstufung sind auch Aussagen, sie stehen nur in keinem Satz.
  const knapp = [...['hilfsmittel', 'sicherheit'].filter((feld) => b[feld].keine).map((feld) => `${FELD[feld]}: keine nötig`), b.kritisch !== null && (b.kritisch ? 'Sicherheitskritisch' : 'Nicht sicherheitskritisch')].filter(Boolean)
  return [liste.length ? h('dl.saetze', [...new Set(liste.map((i) => i.feld))].map((feld) => [h('dt', FELD[feld]), liste.filter((i) => i.feld === feld).map((i) => h('dd', satz(i.text, drueben, paare)))])) : h('p.leise', 'Dazu steht noch nichts da.'),
    knapp.length > 0 && h('p.leise', knapp.join(' · '))]
}
// Ein Titel aus den eigenen Sätzen sagt nichts Neues, ein selbst geschriebener schon. Ohne Sätze ist er alles, was dasteht.
const eigenerTitel = (b) => (vonHand(b) || !inhalt(b).length) && h('p', h('span.leise', 'Titel: '), b.titel)
// Der letzte von mehreren Belegen nennt nur, was beide gemeinsam haben.
const paareIn = ({ art, belege }) => (art === 'widerspricht' ? belege.slice(0, Math.max(1, belege.length - 1)).filter((x) => x.neu && x.alt).map((x) => [x.neu, x.alt]) : [])
const gedreht = (paare) => paare.map(([a, b]) => [b, a])
const herkunft = (b) => `${wann(b.erstellt, new Date()).replace(/^(?:Am|Im) /, '')}, ${rolleTitel(b.rolle)}, ${b.ruht ? 'Abgelegt' : STATUS[bewerte(b, daten()).status]}`
const seite = (kopf, b, andere, paare, marke) => h('div.wegseite', h('p.leise', kopf), marke, h('a', { href: '#/wissen/' + b.id }, b.titel), wortlaut(b, andere, paare))
function nebeneinander(...seiten) {
  const beide = h('div.zweiwege', seiten)
  return h('div.gegenueber', beide, beide.querySelector('mark') && h('p.leise', 'Markiert ist, worin sich ähnliche Sätze unterscheiden.'))
}
// Der gespeicherte Vorschlag nennt womöglich Sätze, die es nicht mehr gibt. Gezeigt wird, was heute dasteht.
const strittig = einmal((v) => paareIn(vergleiche(hole('baustein', v.neu), [hole('baustein', v.alt)])[0]?.vorschlag ?? { belege: [] }))
// Wer nur zum Nachlesen aufklappt, beantwortet damit nichts. Dort gibt es keine Marke.
export function gegenueber(v, marke = blickAuf(v).marke) {
  const [neu, alt] = [hole('baustein', v.neu), hole('baustein', v.alt)]
  return nebeneinander(seite(herkunft(neu), neu, alt, strittig(v), marke(neu.id)), seite(herkunft(alt), alt, neu, gedreht(strittig(v)), marke(alt.id)))
}

// Alle drei sind gleich nah. Nur bei Wort für Wort gleichem Text darf „Dasselbe“ hervortreten.
const tasten = (waehle, arten = ANTWORTEN, haupt) => h('div.antworten', arten.map((art) => h('button', { type: 'button', class: art === haupt ? 'haupt' : 'neben', 'data-k': art, onclick: () => waehle(art) }, h('b', verbindungTitel(art)), h('small', BEDEUTUNG[art]))))

// Was diese Person an b vergleichen darf.
export const zuTun = (b) => vergleichbar(b).filter((e) => darfEinordnen(ich(), { neu: b.id, alt: e.id }, daten()))
const ortDafuer = (b) => `${b.id}/vergleich/${ich().id}`
const paar = (b, id) => `${b.id} ${id}`
// Mit beiden Texten und der bisherigen Antwort im Schlüssel: Ändert sich etwas davon, gilt die Wahl nicht mehr.
const schluessel = (b, id) => [id, kern(hole('baustein', id)), kern(b), fassung(paar(b, id), daten())].join('/')

// kopf zeigt die Frage, mehr steht neben den Tasten.
export function vergleich(b, { kopf, mehr }) {
  const ort = ortDafuer(b)
  const mein = b.erfasser.includes(ich().id)
  const noch = 'Sieh bitte noch einmal hin und tipp dann noch einmal.'
  // Wer eine Antwort ändert, hat andere Einträge vor sich als in der offenen Liste.
  const offen = zuTun(b)
  const sicht = blick(ort + (lage.wieder ? '/wieder' : ''), [b.id, ...offen.map((e) => e.id), ...offen.map((e) => paar(b, e.id))], ([id]) => {
    if (id === b.id) return `${mein ? 'Deine Notiz' : 'Dieser Baustein'} hat sich gerade geändert. ${noch}`
    const x = hole('baustein', id)
    return x ? `„${x.titel}“ ist neu oder hat sich gerade geändert. ${liste.length > 1 ? 'Dazu braucht es eine eigene Antwort.' : noch}` : `Zu „${hole('baustein', id.split(' ')[1]).titel}“ steht inzwischen eine andere Antwort da. Welche soll gelten?`
  })
  // Hat sich die eigene Seite geändert, galten auch die bisherigen Antworten einem anderen Text.
  const liste = offen.map((e) => ({ ...e, geaendert: sicht.neu(e.id) || sicht.neu(paar(b, e.id)) || Boolean(e.bisher && sicht.neu(b.id)) }))
  // Vorausgewählt ist nur, was seit dem ersten Blick unverändert dasteht: die bisherige Antwort oder „Dasselbe“ bei gleichem Text.
  const vorweg = (e) => (e.geaendert ? null : e.bisher ? e.bisher.art : e.vorschlag.art === 'gleich' && 'gleich')
  const gewaehlt = () => Object.fromEntries(liste.map((e) => [e.id, lage.s.eingabe(ort)?.[schluessel(b, e.id)] ?? vorweg(e)]).filter(([, art]) => art))
  const halteFest = async (antworten) => {
    if ((await sicht.antworte((d) => entscheide(d, ich(), b, liste, antworten), { erledigt: [ort] })) !== false) return
    const [feld] = document.getElementsByName('v' + liste.find((e) => (e.verdacht || e.geaendert) && !antworten[e.id])?.id)
    feld?.focus({ preventScroll: true })
    feld?.closest('li').scrollIntoView()
  }
  const andere = new Map(liste.map((e) => [e.id, hole('baustein', e.id)]))
  const hier = b.anker.filter((k) => [...andere.values()].some((x) => amSelbenAnker(x, { anker: [k] })))
  const wo = hier.length ? hier.map(an).join(' und ').replace(/ (?=\S*\d)/g, '\u00a0') : 'an anderer Stelle'
  const meins = h('div.wegseite.eigenes', h('p.leise', mein ? 'Deine Notiz' : 'Dieser Baustein'), sicht.marke(b.id), eigenerTitel(b), wortlaut(b, liste.length === 1 ? andere.get(liste[0].id) : null, liste.flatMap((e) => paareIn(e.vorschlag))))
  const dort = ({ id, vorschlag }) => {
    const x = andere.get(id)
    const kopf = [!amSelbenAnker(x, b) && x.anker.map(an).join(' und '), herkunft(x)].filter(Boolean).join(', ')
    // Der Titel wiederholt meist nur den ersten Satz, der gleich darunter steht.
    return h('div.wegseite', h('a', { href: '#/wissen/' + id, 'aria-label': `${kopf}: ${x.titel}` }, kopf), liste.length === 1 && sicht.marke(id), eigenerTitel(x), wortlaut(x, b, gedreht(paareIn(vorschlag))))
  }
  const verdacht = ({ id, verdacht, bisher, klaerung, vorschlag: { art, belege: [beleg] } }, zitat) => [sicht.neu(id) ? zitat && sicht.marke(id) : sicht.marke(paar(b, id)), bisher && h('p.leise', `Bisher: „${verbindungTitel(bisher.art)}“`, klaerung && [' ', h('q', klaerung)]),
    // Lässt sich der Unterschied nicht mit einem Wort nennen, stehen beide Sätze ganz da.
    verdacht ? h('p.hinweis.verdacht', h('span', h('b', 'Hier stimmt vielleicht etwas nicht überein.'), beleg.zeichen && ` ${beleg.zeichen}.`, (zitat || !beleg.zeichen) && [` ${mein ? 'Bei dir' : 'Hier'}: `, h('q', beleg.neu)], !beleg.zeichen && [' Dort: ', h('q', beleg.alt)])) : art === 'gleich' && h('p.leise', 'Wort für Wort gleich.')]
  const frei = [b, ...andere.values()].filter((x) => bewerte(x, daten()).status === 'kuratiert')
  const folge = frei.length > 0 && h('p.leise', `${frei.length > 1 ? `${frei.length} davon sind` : `„${frei[0].titel}“ ist`} schon freigegeben. Bei „${verbindungTitel('widerspricht')}“ steht eine neue Prüfung an.`)
  if (liste.length === 1) {
    const [e] = liste
    return [kopf(`Das steht schon ${wo}. Wie passt das zu ${mein ? 'deiner Notiz' : 'diesem Baustein'}?`), verdacht(e), nebeneinander(meins, dort(e)), folge, tasten((art) => halteFest({ [e.id]: art }), ANTWORTEN, e.vorschlag.art === 'gleich' && 'gleich'), mehr && h('div.wege', mehr)]
  }
  const wahl = gewaehlt()
  const fertig = Object.keys(wahl).length
  const heikel = liste.some((e) => e.verdacht || e.geaendert)
  // Was dieselbe Person heute schon neben einem anderen Thema gelesen hat, steht für sich, aber nicht zugeklappt: Der Sammeltipp
  // gilt auch dafür, und neben dieser Notiz hat es noch niemand gelesen.
  const bekannt = liste.filter((e) => !e.verdacht && !e.geaendert && !e.bisher && schonGelesen(e.id, ich(), daten(), new Date(new Date().setHours(0, 0, 0, 0)).toISOString()))
  const eintrag = (e) => h('li', { 'data-k': e.id, class: e.verdacht || e.geaendert ? 'verdaechtig' : '' }, verdacht(e, true), dort(e),
    h('fieldset', h('legend.nurton', `Wie passt „${e.titel}“ dazu?`), h('div.wahl.drei', ANTWORTEN.map((art) => h('label', h('input', { type: 'radio', name: 'v' + e.id, checked: wahl[e.id] === art, onchange: () => { if (lage.meldung?.ernst) schweig(); tippe(ort, { ...lage.s.eingabe(ort), [schluessel(b, e.id)]: art }) } }), h('span', verbindungTitel(art)))))))
  return [kopf(`Das steht schon ${wo}. Widerspricht etwas davon ${mein ? 'deiner Notiz' : 'diesem Baustein'}?`), h('p', `Tipp an, was dasselbe sagt oder nicht passt. ${heikel ? 'Was gekennzeichnet ist, braucht deine eigene Antwort, den' : 'Den'} Rest bestätigst du unten mit einem Tipp.`), h('div.gegenueber', meins),
    // Bei langen Listen ist die eigene Notiz am Telefon längst aus dem Bild. Ihr Titel bleibt oben stehen.
    h('p.mitlaufend', { 'aria-hidden': 'true' }, b.titel),
    bekannt.length < liste.length && h('ul.eintraege', liste.filter((e) => !bekannt.includes(e)).map(eintrag)),
    bekannt.length > 0 && [h('p.leise.abstand', `${zahl(bekannt.length, 'Eintrag', 'Einträge')} hast du heute schon gelesen. Passt auch neben dieser Notiz alles?`), h('ul.eintraege', bekannt.map(eintrag))],
    folge,
    h('div.wege', h('button', { type: 'button', class: fertig === liste.length ? 'haupt' : 'neben', onclick: () => halteFest(gewaehlt()) }, fertig === liste.length ? 'Festhalten' : fertig || heikel ? 'Der Rest passt zusammen' : 'Alles passt zusammen'), mehr)]
}
// Öffnet den Vergleich mit den bisherigen Antworten. Sie gelten weiter, bis eine neue da ist: Würde ein bestätigter Widerspruch
// schon hier gelöscht, wäre der andere Baustein ohne jede Antwort wieder freigegeben.
export async function vergleicheNeu(b, meine) {
  await lage.s.merke(ortDafuer(b), undefined)
  lage.gesehen.delete(ortDafuer(b) + '/wieder')
  lage.wieder = { id: b.id, mit: meine.map((v) => (v.neu === b.id ? v.alt : v.neu)) }
  zeichne()
}

// Beide heißen oft gleich, dann hülfe die Aufzählung der Titel niemandem.
const bei = (liste) => (liste.length > 1 ? 'bei beiden Bausteinen' : `bei „${liste[0].titel}“`)
const ortZumLegen = (v) => v.id + '/zusammen'
// Wem b gerade widerspricht, ohne dass es geklärt ist.
export const imStreitMit = (b) => streit(b, bewerte(b, daten()), daten()).map((v) => hole('baustein', v.neu === b.id ? v.alt : v.neu)).filter(Boolean)
export const warnung = (stimmen) => stimmen.map((s) => h('p.hinweis', h('span', s.text)))

// Umordnen kann Freigaben, Antworten und eine Klärung mitnehmen. Das steht vorher da und lässt sich danach zurückholen.
function ordneEin(v, art) {
  const satz = v.bestaetigt?.art === 'widerspricht' && art !== 'widerspricht' && v.klaerung?.text
  if (!v.bestaetigt || (!satz && !wegfall(v, art, daten()).length)) return trageEin(v, art)
  halteInne()
  zeigeDialog(() => {
    const [frei, rest] = [true, false].map((ja) => wegfall(v, art, daten()).filter((b) => (bewerte(b, daten()).status === 'kuratiert') === ja))
    return h('div', h('h2', `Auf „${verbindungTitel(art)}“ ändern?`),
      frei.length > 0 && h('p', `Die Freigabe fällt weg ${bei(frei)}.`),
      rest.length > 0 && h('p', `Die Antworten zählen nicht mehr ${bei(rest)}.`),
      satz && h('p', 'Dieser Satz steht dann nur noch im Verlauf: ', h('q', satz)),
      h('div.dialogfuss', h('button.haupt', { type: 'button', onclick: async () => { if ((await trageEin(v, art)) !== undefined) schliesseDialog() } }, 'Ändern'), h('button.neben', { type: 'button', onclick: schliesseDialog }, 'Abbrechen')))
  })
}
async function trageEin(v, art) {
  let vorher, weg
  const gut = await blickAuf(v).antworte((d) => [{ sammlung: 'verbindung', id: v.id, wie: (x) => {
    weg = wegfall(x, art, d)
    vorher = gestempelt(x, d) // Zurückgeholt gilt die Antwort nur für die Texte von damals.
    return trage(x, art, ich(), d)
  } }])
  if (gut) lage.gesehen.delete(ortZumLegen(v)) // Wer gerade „Dasselbe“ gesagt hat, hatte beide Texte vor sich.
  if (!gut || (!vorher.bestaetigt && !weg.length)) return gut
  const seither = daten()
  melde(`Eingeordnet: ${verbindungTitel(art)}.${weg.length ? ` Eine neue Prüfung steht an ${bei(weg)}.` : ''}`, { knopf: 'Zurückholen', zu: 'v' + v.id, tue: async () => {
    const zurueck = await zusammen((d) => [{ sammlung: 'verbindung', id: v.id, wie: (x) => holeZurueck(x, vorher, seither, d) }])
    // Das war kein Fremder. Hat sich dahinter ein Text geändert, bleibt der gekennzeichnet.
    if (zurueck) lage.gesehen.get(v.id)?.stand.set(v.id, fassung(v.id, daten()))
  } })
  return gut
}
const gehtNicht = (fehler) => h('p.hinweis', `Zusammenführen geht gerade nicht. ${satzZu(fehler, 'Lass die beiden so lange getrennt, dabei geht nichts verloren.')}`)
// Beim Bearbeiten steht noch einmal da, welche Sätze gleich lauten müssten.
export function anzugleichen(b) {
  return [...daten().verbindung.values()].filter((v) => [v.neu, v.alt].includes(b.id) && einordnung(v, daten()) === 'gleich').map((v) => {
    try {
      fuehreZusammen(hole('baustein', v.alt), hole('baustein', v.neu), daten())
    } catch (fehler) {
      return fehler.angleichen && gehtNicht(fehler)
    }
  })
}
// Am Ergebnis gerechnet, für jeden Baustein: Auch ohne neuen Text kann ein Urteil wegfallen, wenn jetzt mehr Leute als erfassend
// gelten oder ein Dritter mit dem gemeinsamen im Streit liegt.
function folgen(d, aenderungen) {
  const nun = wendeAn(d, aenderungen)
  const frei = (b, e) => bewerte(b, e).status === 'kuratiert'
  const weg = faellt(d, nun)
  return [true, false].map((ja) => weg.filter((b) => (frei(b, d) && !frei(ziel(nun.baustein.get(b.id), nun), nun)) === ja))
}
const verliert = einmal(({ danach }) => folgen(daten(), danach))
// Was der Dialog davon ankündigt. Auch blick kennt es unter diesem Namen: Kommt eines dazu, führt der erste Tipp nur dorthin.
const ankuendigungen = ([frei, rest]) => [...frei.map((b) => `${b.id} frei`), ...rest.map((b) => `${b.id} weniger`)]
const aufgezaehlt = new Intl.ListFormat('de')
// Gleiche Titel unterscheidet nur, woher sie kommen. alle sind die, die nebeneinander genannt werden.
// shortcut: zwei gleich benannte derselben Person vom selben Tag und Anker sehen gleich aus, sobald das vorkommt, die Uhrzeit dazunehmen
export const nenne = (liste, alle = liste) => aufgezaehlt.format(liste.map((b) => `„${b.titel}“${alle.some((x) => x.id !== b.id && x.titel === b.titel) ? ` (${[...b.anker.map(an), wann(b.erstellt, new Date()).replace(/^(?:Am|Im) /, ''), b.erfasser.map(name).join(' und ')].join(', ')})` : ''}`))
// Was nach dem Zusammenführen an b offen ist, oder an einem Dritten seinetwegen. Dort sucht es sonst niemand.
function offeneFrage(b) {
  const d = daten()
  const zuB = new Map([...d.verbindung.values()].filter((v) => [v.neu, v.alt].includes(b.id)).map((v) => [v.id, d.baustein.get(v.neu === b.id ? v.alt : v.neu)]))
  const offen = (x) => bewerte(x, d).kriterien.widerspruchsfrei.offen.find((o) => (x === b && o.vergleich) || zuB.has(o.wohin.id))
  const x = [b, ...zuB.values()].find((y) => !y.ruht && offen(y))
  return x && { id: x.id, text: x === b ? offen(b).text : `Offen ist noch, wie „${x.titel}“ dazu passt.` }
}
export function zusammenlegen(v, { kopf = () => null, mehr } = {}) {
  let r
  try {
    r = fuehreZusammen(hole('baustein', v.alt), hole('baustein', v.neu), daten())
  } catch (fehler) {
    const [neu, alt] = [hole('baustein', v.neu), hole('baustein', v.alt)]
    const meiner = [neu, alt].find((b) => b.erfasser.includes(ich().id)) ?? neu
    return h('div.zusammen', kopf('Beides sagt dasselbe, es bleiben aber zwei Bausteine.'), gehtNicht(fehler),
      (fehler.angleichen || mehr) && h('div.wege', fehler.angleichen && h('a.neben', { href: `#/wissen/${meiner.id}/bearbeiten` }, 'Bearbeiten'), mehr))
  }
  const [alt, neu] = [r.satz.id, r.satz.id === v.alt ? v.neu : v.alt].map((id) => hole('baustein', id))
  const wegfallend = verliert({ id: v.id, danach: r.aenderungen })
  const [frei, rest] = wegfallend.map((l) => l.filter((b) => b !== neu))
  const [neuFrei, neuRest] = wegfallend.map((l) => l.includes(neu))
  const alle = [...new Set([...(neuFrei || neuRest ? [neu, alt] : []), ...frei, ...rest])]
  const gesagt = ankuendigungen(wegfallend)
  const mehrAlsGesagt = 'Es fällt jetzt mehr weg als eben noch. Sieh bitte noch einmal hin.'
  const sicht = blick(ortZumLegen(v), [v.neu, v.alt, ...gesagt], (geaendert) => (geaendert.some((id) => gesagt.includes(id)) ? mehrAlsGesagt : hatSichGeaendert('Einer der beiden Texte')))
  const marke = (...ids) => ids.map(sicht.marke).find(Boolean)
  const [markeNeu, markeFrei, markeRest] = [[neu], frei, rest].map((l) => marke(...l.flatMap((b) => [`${b.id} frei`, `${b.id} weniger`])))
  return h('div.zusammen', kopf('Beides sagt dasselbe. Soll ein Baustein daraus werden?'),
    r.zugaben.length ? [h('p', `Das käme zu „${alt.titel}“ dazu:`), h('ul', r.zugaben.map((z) => h('li', h('small', FELD[z.feld]), ' ', h('mark', z.text))))] : h('p', 'Inhaltlich kommt nichts dazu. Beide Aufnahmen stehen danach an einem Baustein.'),
    r.satz.titel !== alt.titel && h('p', `Er heißt danach „${r.satz.titel}“.`),
    r.hinweise.length > 0 && [h('p.hinweis', 'Steht wirklich beide Male dasselbe da? Danach sagt ein Baustein beides:'), r.hinweise.map((x) => h('div.zweiwege', h('blockquote', x.neu), h('blockquote', x.alt)))],
    marke(v.neu, v.alt),
    (neuFrei || neuRest) && [markeNeu, h('p.hinweis', neuFrei ? `${nenne([neu], alle)} ist freigegeben. Die Freigabe geht nicht auf ${nenne([alt], alle)} über, danach muss es noch einmal jemand ansehen.` : `Die Antworten zu ${nenne([neu], alle)} gehen nicht auf ${nenne([alt], alle)} über.`)],
    frei.length > 0 && [markeFrei, h('p.hinweis', frei.length > 1 ? `${nenne(frei, alle)} sind freigegeben. Danach muss sie noch einmal jemand ansehen.` : `${nenne(frei, alle)} ist freigegeben. Danach muss es noch einmal jemand ansehen.`)],
    rest.length > 0 && [markeRest, h('p.hinweis', `Zu ${nenne(rest, alle)} zählen danach weniger Antworten als bisher.`)],
    // Stutzen die Regeln, soll keine Farbe zum Zustimmen drängen.
    h('div.wege', h('button', { type: 'button', class: r.hinweise.length ? 'neben' : 'haupt', onclick: async () => {
      if (!(await sicht.antworte((d) => {
        const { aenderungen } = fuehreZusammen(d.baustein.get(alt.id), d.baustein.get(neu.id), d)
        // Gerade eben kann jemand noch einen Dritten freigegeben haben. Davon steht hier nichts.
        if (ankuendigungen(folgen(d, aenderungen)).some((x) => !gesagt.includes(x))) throw eigen(mehrAlsGesagt)
        return aenderungen
      }))) return
      const frage = offeneFrage(hole('baustein', alt.id))
      melde(['Zusammengeführt.', frage?.text].filter(Boolean).join(' '), frage && weg()[1] !== frage.id ? { knopf: 'Dorthin', tue: () => geh('#/wissen/' + frage.id) } : {})
    } }, r.hinweise.length ? 'Trotzdem zusammenführen' : 'Zusammenführen'), mehr),
  )
}

export const darfKlaeren = (v) => darfEinordnen(ich(), v, daten())
export function klaerung(v, { mehr } = {}) {
  const b = hole('baustein', v.neu)
  const alt = hole('baustein', v.alt)
  // Kam die Frage bei einem Baustein auf, der inzwischen in einem der beiden aufgegangen ist, steht dort noch die Verbindung dazu.
  const [hier, dort] = [b, alt].map((x) => [x, ...darin(x)].map((y) => y.id))
  const zumPaar = [...daten().verbindung.values()].filter((x) => (hier.includes(x.neu) && dort.includes(x.alt)) || (dort.includes(x.neu) && hier.includes(x.alt)))
  const gesagt = [b, alt].flatMap((x) => x.gespraech).find((g) => g.antwort && zumPaar.some((x) => x.id === g.bezug.verbindung))?.antwort ?? ''
  // Auch was jemand dort angefangen hat zu schreiben, gehört jetzt hierher.
  const orte = [v, ...zumPaar.filter((x) => x !== v)].map((x) => `${x.id}/klaerung/${ich().id}`).filter((o, i) => !i || lage.s.eingabe(o) !== undefined)
  const angefangen = orte.map((o) => lage.s.eingabe(o)).filter(Boolean).map((e) => (typeof e === 'string' ? { text: e, basis: '' } : e)) // Früher stand dort nur der Text.
  const vereint = (feld) => [...new Set(angefangen.map((e) => e[feld]))].join('\n')
  const bisher = v.klaerung?.text ?? ''
  const [text, basis] = angefangen.length ? [vereint('text'), vereint('basis')] : [bisher || gesagt, bisher]
  // Kam ein Satz dazu, als hier schon jemand schrieb, steht er nicht im Feld und ginge beim Speichern ungelesen verloren.
  const dazu = zeilen(bisher).filter((z) => !zeilen(`${basis}\n${text}`).includes(z))
  const schreibe = (neu, von = basis) => { for (const o of orte.slice(1)) lage.s.merke(o, undefined); tippe(orte[0], { text: neu, basis: von }) }
  const sicht = blickAuf(v)
  // Der Satz steht danach auf beiden Karten. Wer schon freigegeben war, muss deshalb noch einmal geprüft werden.
  const frei = [b, alt].filter((x) => x.freigabe?.stand === stand(x, daten()))
  return h('form.klaeren', { onsubmit: (e) => {
    e.preventDefault()
    const imFeld = e.target.querySelector('textarea').value
    sicht.antworte((d) => [{ sammlung: 'verbindung', id: v.id, wie: (x) => klaere(x, [...dazu, imFeld].join('\n'), ich(), d) }], { erledigt: orte })
  } },
    dazu.length > 0 && h('p.hinweis', h('span', 'Hier steht inzwischen auch: ', h('q', dazu.join(' ')), ' Das bleibt beim Speichern stehen. '), h('button.klein', { type: 'button', onclick: () => schreibe([...dazu, text].join('\n'), bisher) }, 'Ins Feld holen')),
    h('label.feld', { for: 'k' + v.id }, 'Wann gilt welcher Weg?', textfeld({ id: 'k' + v.id, ort: orte[0], zeilen: 3, max: Math.max(2000, text.length), mehr: { value: text, oninput: (e) => schreibe(e.target.value) } })),
    gesagt && !v.klaerung && !angefangen.length && h('p.leise', 'Übernommen aus dem Gespräch. Ergänze ruhig, wann der andere Weg richtig ist.'),
    frei.length > 0 && h('p.hinweis', `${v.klaerung ? 'Änderst du den Satz, fällt' : 'Mit diesem Satz fällt'} die Freigabe weg ${bei(frei)}. Er steht danach auch dort, und jemand muss es mit einer neuen Karte bestätigen.`),
    h('div.wege', h('button.haupt', v.klaerung ? 'Stimmt so' : 'Klärung festhalten'), mehr),
  )
}

export function verbindungsblock(v, b) {
  const andere = hole('baustein', v.neu === b.id ? v.alt : v.neu)
  if (!andere) return null
  // Mit dem, was darin aufgegangen ist, gibt es nichts mehr zu vergleichen, auch wenn sich der Text danach ändert.
  const art = ziel(b, daten()) === ziel(andere, daten()) ? 'gleich' : einordnung(v, daten())
  const offen = bewerte(b, daten()).kriterien.widerspruchsfrei.offen.some((o) => o.wohin.id === v.id)
  // An einem abgelegten Baustein gibt es nichts mehr einzuordnen, Zusammenführen legte auch den anderen still.
  const darf = !b.ruht && !andere.ruht && darfKlaeren(v)
  const stutzig = vorsicht(b).find((s) => s.verbindung === v.id)
  const ruhig = art && art !== 'widerspricht' && !stutzig
  return h('article.verbindung', { 'data-k': 'v' + v.id, 'data-art': art },
    h('h3', art ? verbindungTitel(art) : v.bestaetigt ? `Seit „${verbindungTitel(v.bestaetigt.art)}“ hat sich ein Text geändert` : 'Noch nicht verglichen'),
    stutzig && h('p.hinweis', h('span', stutzig.text)),
    ruhig ? h('a.anderer', { href: '#/wissen/' + andere.id }, andere.titel) : gegenueber(v),
    art === 'widerspricht' && v.klaerung && h('div.weiche', h('p.leise', 'Wann welcher Weg gilt'), h('p.vorzeilen', v.klaerung.text), h('p.leise', `${name(v.klaerung.person)}, ${datum(v.klaerung.zeit)}`)),
    art === 'widerspricht' && offen && !b.ruht && !andere.ruht && (darfKlaeren(v) ? klaerung(v) : h('p.hinweis', 'Klären kann das die Fachverantwortung oder wer einen der beiden Wege erfasst hat.')),
    darf && art === 'gleich' && zusammenlegen(v),
    // Wer noch einmal nachsieht, darf auch bei seiner Antwort bleiben.
    darf && (!art || stutzig) && tasten((wahl) => ordneEin(v, wahl)),
    art && !stutzig && (ruhig || darf) && h('details', { 'data-k': 'um' }, h('summary', darf ? (ruhig ? 'Ansehen oder ändern' : 'Einordnung ändern') : 'Beide Texte ansehen'), ruhig && gegenueber(v), darf && tasten((wahl) => ordneEin(v, wahl), [...ANTWORTEN, 'keine'].filter((a) => a !== art))),
  )
}
