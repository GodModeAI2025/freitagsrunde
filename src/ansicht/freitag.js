// Die Freitagsrunde: Briefing, dann je Thema ein Gespräch mit dem Azubi, am Ende die Übersicht.
import { ROLLEN } from '../kern/typen.js'
import { aendereInhalt, antworte, briefing, fuelle, starte, woche, zuGross } from '../kern/runde.js'
import { bewerte, einordnung, wegfall } from '../kern/stand.js'
import { formuliere, verfuegbar } from '../sprachmodell.js'
import { h, tagKurz, zahl, zeichen } from './bau.js'
import { band } from './band.js'
import { entscheide } from './aufnahme.js'
import { HAND, darin, einmal, gefahrenIn, laufendeRunde, merkzettel, naechster, technisch, vorsicht, ziel } from './gang.js'
import { gegenueber, klaerung, vergleich, vergleicheNeu, warnung, zusammenlegen } from './verbindung.js'
import { nachfrage, personenwahl } from './versand.js'
import { STATUS, abriss, ankerliste, artTitel, blatt, diktat, gehoertNichtDazu, kopfseite, marke, name, persoenlichHinweis, siegel, tippe, verbindungTitel } from './teile.js'
import { aendere, daten, eigen, geh, hole, ich, lage, melde, schweig, wahl, weg, zeichne, zusammen } from '../lage.js'

const DAUER = 2300
let uebergang = null // { bis, id }: die kurze Bewegung beim Start, in der die Marken zu Knoten werden.

const themenVon = (r) => [...new Set(r.bausteine.map((id) => ziel(hole('baustein', id), daten())))]
const redet = (zug) => HAND.has(zug?.art) || zug?.art === 'versand'
const imGespraech = (b) => redet(naechster(b, daten()))
const freie = (p, freigabe) => [...daten().aufnahme.values()].filter((a) => a.person === p.id && !a.baustein && a.freigabe === freigabe)
// Was für Freitag bereitliegt und auch in einen Baustein passt. Alles andere kommt nie dran, bis jemand es kürzt.
function bereite(p, wann) {
  const liste = freie(p, 'freitag').filter(wann)
  if (!liste.length) return liste
  const draussen = zuLang(p).flatMap((t) => t.aufnahmen)
  return liste.filter((a) => !draussen.some((x) => x.id === a.id))
}
const plan = einmal((p) => briefing(p, daten(), new Date()))
const zuLang = einmal((p) => zuGross(daten(), p, new Date()))
const kuerze = (liste) => liste.length > 0 && h('p.hinweis.gross', { 'data-k': 'zulang' }, `Das passt nicht in einen Baustein und bleibt draußen: ${liste.map((t) => `„${t.titel}“`).join(', ')}. Kürze die Notiz in der Woche.`)

// Das Band einer Runde: nur Tage, an denen etwas war, wenn mehr als eine Woche zusammenkommt.
function rundenband(liste, knoten, laeuft) {
  const wochen = new Map(liste.map((a) => { const w = woche(new Date(a.zeitpunkt)); return [w.kennung, w] }))
  const belegt = new Set(liste.map((a) => new Date(a.zeitpunkt).toDateString()))
  const tage = [...wochen.values()].sort((a, b) => a.kennung.localeCompare(b.kennung)).flatMap((w) => w.tage).filter((t, i) => belegt.has(t.toDateString()) || (wochen.size === 1 && i < 4))
  const rollen = new Set(liste.map((a) => hole('person', a.person)?.rolle))
  // Mehrere Bereiche: je Bereich ein Kanal. Sonst je Taste einer.
  const kanaele = rollen.size > 1 ? ROLLEN.filter((r) => rollen.has(r.id)).map((r) => ({ id: r.id, titel: r.titel })) : [...new Set(liste.map((a) => a.art))].map((id) => ({ id, titel: artTitel(id) }))
  return band({ name: 'runde', tage: tage.slice(-10), kanaele, knoten, laeuft, marken: liste.map((a) => ({ ...marke(a), kanal: rollen.size > 1 ? hole('person', a.person)?.rolle : a.art, knoten: knoten.find((k) => k.aufnahmen.has(a.id))?.id })) })
}

// seit nimmt in eine laufende Runde nur auf, was nach diesem Zeitpunkt dazukam.
async function starteRunde(seit) {
  const p = ich()
  const vorher = new Set(laufendeRunde(p)?.bausteine)
  if (!(await zusammen((d) => {
    const liste = starte(d, p, new Date(), seit)
    if (!liste.length) throw eigen('Es liegt nichts für die Runde bereit.')
    return liste
  }))) return
  const r = laufendeRunde(p)
  formuliereVor(r)
  const neue = themenVon(r).filter((b) => !vorher.has(b.id))
  const erstes = neue.find(imGespraech) ?? neue[0]
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return geh('#/freitag/' + erstes.id)
  uebergang = { r: r.id, ziel: erstes.id }
  zeichne()
  scrollTo({ top: 0 })
  setTimeout(weiter, DAUER)
}
function weiter() {
  if (!uebergang) return
  const { ziel } = uebergang
  uebergang = null
  if (weg()[0] === 'freitag') geh('#/freitag/' + ziel)
}

// Ab Werk aus. Umformuliert wird nur, was noch nicht zu sehen ist, sonst wechselte der Text unter den Augen.
async function formuliereVor(r) {
  if (!wahl.modell || !(await verfuegbar())) return
  const alle = themenVon(r).flatMap((b) => b.gespraech.filter((g) => !g.zeit && !g.umformuliert).map((g) => [b.id, g]))
  for (const [id, g] of alle.slice(1)) {
    const text = await formuliere(g.frage, g.bezug.anker)
    if (text) await lage.s.aendere('baustein', id, (b) => ({ ...b, gespraech: b.gespraech.map((x) => (x.id === g.id && !x.zeit ? { ...x, umformuliert: text } : x)) })).catch(() => {}) // Dann bleibt der Regeltext.
  }
}

export function freitag() {
  const p = ich()
  if (uebergang) return bewegung()
  const [, id] = weg()
  const r = laufendeRunde(p)
  const b = id && id !== 'schluss' && ziel(hole('baustein', id), daten())
  if (b) return gespraech(b, r)
  if (id && id !== 'schluss') return h('main#inhalt.ruhig', h('h1', { tabindex: -1 }, 'Nicht gefunden'), h('p', 'Diesen Baustein gibt es hier nicht.'), h('a.haupt', { href: '#/freitag' }, 'Zur Freitagsrunde'))
  if (!r) return vorschau(p)
  const offen = themenVon(r).find(imGespraech)
  return id === 'schluss' || !offen ? schluss(r) : gespraech(offen, r)
}

function bewegung() {
  const r = hole('runde', uebergang.r)
  const themen = r.bausteine.map((id) => hole('baustein', id))
  const liste = themen.flatMap((b) => b.aufnahmen.map((a) => hole('aufnahme', a)))
  return h('main#inhalt.buehne', { 'data-k': 'buehne' }, h('h1', { tabindex: -1 }, `${zahl(liste.length, 'Aufnahme wird', 'Aufnahmen werden')} zu ${zahl(themen.length, 'Baustein', 'Bausteinen')}`),
    h('div.streifen.quer', rundenband(liste, themen.map((b) => ({ id: b.id, titel: b.anker[0]?.wert ?? b.titel, aufnahmen: new Set(b.aufnahmen) })), true)),
    h('div.wege', h('button.neben', { type: 'button', onclick: weiter }, 'Gleich weiter')))
}

// Was noch keine Entscheidung hat. Steht vor dem Start in der Vorschau und während der Runde im Abschluss.
function unentschieden(liste) {
  return liste.length > 0 && h('section.unentschieden', { 'data-k': 'unentschieden' }, h('h2#unentschieden', { tabindex: -1 }, 'Noch nicht entschieden'), h('p.leise', 'Das bleibt draußen, solange du nichts sagst.'),
    liste.length > 1 && h('div.wege', alleFuerFreitag(liste)),
    h('ul.zettel', liste.map((a) => h('li.zeile.offen', { 'data-k': a.id }, h('time', { datetime: a.zeitpunkt }, tagKurz(a.zeitpunkt)), h('div.was', h('p.kopfzeile', h('span.artname', artTitel(a.art)), a.anker.map((k) => h('span.wo', k.wert))), h('p.wortlaut', a.text || 'Nur getippt'), persoenlichHinweis(a.text), h('div.entscheidung', h('button', { type: 'button', onclick: () => entscheide(a.id, 'freitag') }, zeichen('messages-square'), 'Für Freitag'), h('button', { type: 'button', onclick: () => entscheide(a.id, 'privat') }, zeichen('lock'), 'Nur für mich')))))))
}
const alleFuerFreitag = (liste) => h('button.klein', { type: 'button', onclick: () => zusammen(liste.map((a) => ({ sammlung: 'aufnahme', id: a.id, wie: (x) => (x.baustein || x.freigabe !== 'offen' ? x : { ...x, freigabe: 'freitag' }) }))) }, zeichen('messages-square'), 'Alle für Freitag')

function vorschau(p) {
  const v = plan(p)
  const alte = [...daten().runde.values()].filter((r) => r.person === p.id && r.beendet).sort((a, b) => b.beendet.localeCompare(a.beendet))[0]
  const wartet = v.unentschieden.length
  if (!v.themen.length)
    return h('main#inhalt', kopfseite('Freitagsrunde', null),
      h('div.leerseite', h('p.vorspann', wartet ? `${zahl(wartet, 'Aufnahme wartet', 'Aufnahmen warten')} auf deine Entscheidung. Was für Freitag ist, bespricht der Azubi gleich mit dir.` : alte ? 'Die letzte Runde ist abgeschlossen, seitdem ist nichts Neues dazugekommen.' : 'Hier wird aus deinen Aufnahmen ein Gespräch, sobald etwas für Freitag bereitliegt.'),
        !wartet && h('div.wege', h('a.haupt', { href: '#/erfassen' }, 'Etwas festhalten'), alte && h('a.neben', { href: '#/wissen' }, 'Zu den Bausteinen'))),
      kuerze(v.zuGross), unentschieden(v.unentschieden))
  const liste = v.themen.flatMap((t) => t.aufnahmen)
  const knoten = v.themen.map((t, i) => ({ id: 't' + i, titel: t.aufnahmen.find((a) => a.anker.length)?.anker[0].wert ?? t.titel, aufnahmen: new Set(t.aufnahmen.map((a) => a.id)) }))
  return h('main#inhalt',
    kopfseite(`${zahl(v.themen.length, 'Thema', 'Themen')}, etwa ${zahl(v.minuten, 'Minute', 'Minuten')}`, 'Der Azubi hat deine Aufnahmen gelesen und sortiert. Er fragt nur nach, was er nicht versteht.'),
    wartet > 0 && h('p.hinweis.gross', `${zahl(wartet, 'Aufnahme ist', 'Aufnahmen sind')} noch nicht entschieden und deshalb nicht dabei.`, h('span.wege', alleFuerFreitag(v.unentschieden), h('button.klein', { type: 'button', onclick: () => { const e = document.getElementById('unentschieden'); e.scrollIntoView(); e.focus({ preventScroll: true }) } }, 'Einzeln ansehen'))),
    h('section.streifen.quer', { 'aria-label': 'Wochenband dieser Runde' }, rundenband(liste, knoten, false)),
    h('div.los', h('button.haupt.gross', { type: 'button', onclick: () => starteRunde() }, 'Runde starten', zeichen('arrow-right')), h('p.leise', `${zahl(v.fragen, 'Frage', 'Fragen')}, dazu ${zahl(v.tipps, 'kurze Entscheidung', 'kurze Entscheidungen')}. Überspringen geht immer, aufhören auch.`)),
    kuerze(v.zuGross),
    h('ol.themen', v.themen.map((t, i) => h('li', { 'data-k': 't' + i }, h('b', t.titel), h('p.leise', [
      t.aufnahmen.length > 1 && zahl(t.aufnahmen.length, 'Aufnahme', 'Aufnahmen'), t.haeufung && 'von mehreren Leuten bemerkt', t.neu ? 'neues Thema' : `${zahl(t.eintraege, 'Eintrag', 'Einträge')} zum Vergleichen`,
      ...t.verbindungen.filter((x) => x.art === 'widerspricht').map((x) => `klingt anders als „${x.titel}“`), zahl(t.fragen, 'Frage', 'Fragen')].filter(Boolean).join(' · ')), warnung(t.gegenstimmen)))),
    v.rest.length > 0 && h('section', h('h2', 'Bleibt für das nächste Mal'), h('p.leise', 'Mehr als zehn Minuten soll die Runde nicht dauern.'), h('ul', v.rest.map((t) => h('li', t.titel)))),
    unentschieden(v.unentschieden),
  )
}

// Hinten steht die eigentliche Frage, davor, worauf sie sich bezieht.
function geteilt(frage) {
  const m = frage.match(/^(.*[.:“])\s+(\p{Lu}[^?]*\?)$/su)
  return m ? [m[1], m[2]] : ['', frage]
}
const azubi = (k, ...inhalt) => h('li.azubi', { 'data-k': k }, h('span.wer', 'Azubi'), h('div.rede', inhalt))
const selbst = (k, inhalt, knopf) => h('li.selbst', { 'data-k': k }, h('div.rede', inhalt), knopf)
const frage = (...text) => h('p.frage', { tabindex: -1 }, text)

function gestellt(g) {
  const [vor, eigentlich] = geteilt(g.umformuliert || g.frage)
  return [vor && h('p', vor), frage(eigentlich), g.umformuliert && h('details.umformuliert', h('summary', 'Umformuliert vom Sprachmodell auf diesem Gerät'), h('p', g.frage))]
}

const antwortBei = (b, g) => `${b.id}/antwort/${g.id}`
// Hat jemand die Antwort bei einem angefangen, der inzwischen hier aufgegangen ist, geht sie dort weiter.
const antwortOrt = (b, g) => [b, ...darin(b)].map((x) => antwortBei(x, g)).find((ort) => lage.s.eingabe(ort) !== undefined) ?? antwortBei(b, g)
// Hier hat jemand zu einer Frage geschrieben, die inzwischen beantwortet ist, meist in einem anderen Fenster.
const angefangen = (b, g) => { const text = lage.s.eingabe(antwortOrt(b, g))?.trim(); return g.zeit && text && text !== g.antwort }

function gespraech(b, r) {
  const d = daten()
  const geoeffnet = lage.besprochen?.id !== b.id
  // „Später“ gilt, bis jemand das Thema wieder aufmacht.
  if (geoeffnet) for (const m of lage.spaeter) if (m.startsWith(b.id + '/')) lage.spaeter.delete(m)
  const themen = r ? themenVon(r) : []
  const drin = themen.some((t) => t.id === b.id)
  const mein = b.erfasser.includes(ich().id)
  const nochmal = mein && (b.gespraech.find((g) => g.id === lage.nochmal) ?? b.gespraech.find((g) => angefangen(b, g)))
  const zug = nochmal ? { art: 'frage', g: nochmal } : naechster(b, d)
  const weiteres = themen.find((t) => t.id !== b.id && imGespraech(t))
  const bezug = zug?.g?.bezug ?? {}
  const fertig = [
    ...b.gespraech.filter((g) => g !== zug?.g && (g.antwort || g.uebersprungen)).map((g) => [g.id, [
      azubi('f' + g.id, gestellt(g)),
      selbst('a' + g.id, g.uebersprungen ? h('p.leise', 'Übersprungen, die Lücke bleibt offen.') : h('p.vorzeilen', g.antwort), mein && h('button.klein', { type: 'button', 'aria-label': `${g.uebersprungen ? 'Doch beantworten' : 'Antwort ändern'}: ${geteilt(g.frage)[1]}`, onclick: () => { lage.nochmal = g.id; zeichne(); zeigeEnde() } }, g.uebersprungen ? 'Doch beantworten' : 'Ändern')),
    ]]),
    ...(mein ? entschieden(b, zug) : []),
  ]
  if (geoeffnet) lage.besprochen = { id: b.id, alt: new Set(fertig.map(([k]) => k)) }
  const alt = fertig.filter(([k]) => lage.besprochen.alt.has(k))
  return h('main#inhalt.runde', { 'data-k': 'g' + b.id },
    drin && h('nav.faden', { 'aria-label': 'Themen dieser Runde' }, h('ol', themen.map((t) => h('li', h('a', { href: '#/freitag/' + t.id, 'aria-current': t.id === b.id ? 'step' : null, class: imGespraech(t) ? '' : 'fertig' }, h('i'), h('span', t.anker[0]?.wert ?? t.titel))))), h('a.klein', { href: '#/freitag/schluss' }, 'Abschluss')),
    !drin && h('a.klein.zurueck', { href: '#/wissen/' + b.id }, zeichen('chevron-left'), 'Zum Baustein'),
    drin && nachgekommen(r),
    h('div.raum',
      h('div.verlauf',
        h('h1', { tabindex: -1 }, b.titel),
        warnung(vorsicht(b)),
        // Beim Wiederkommen zählt der offene Schritt. Was schon besprochen war, steht zugeklappt darüber.
        alt.length > 0 && h('details.bisher', { 'data-k': 'bisher', open: !mein }, h('summary', `Bisher besprochen, ${zahl(alt.length, 'Punkt', 'Punkte')}`), h('ol', alt.map(([, zeilen]) => zeilen))),
        h('div', { role: 'log', 'aria-label': 'Gespräch' }, h('ol.reden',
          fertig.filter((e) => !alt.includes(e)).map(([, zeilen]) => zeilen),
          mein ? dran(b, zug, weiteres) : azubi('fremd', frage('Dieses Gespräch führt, wer es festgehalten hat.'), h('a.neben', { href: '#/wissen/' + b.id }, 'Zum Baustein')),
        )),
      ),
      h('aside.quelle', { 'aria-label': 'Quelle' },
        h('h2', bezug.aufnahme ? 'Darauf bezieht sich die Frage' : 'Deine Aufnahmen dazu'),
        (bezug.aufnahme ? [bezug.aufnahme] : b.aufnahmen).map((id) => [abriss(id, bezug.satz), mein && b.aufnahmen.length > 1 && hole('aufnahme', id) && gehoertNichtDazu(b, id)]),
        bezug.verbindung && hole('verbindung', bezug.verbindung) && h('details', h('summary', 'Was schon im Bestand steht'), gegenueber(hole('verbindung', bezug.verbindung), () => null)),
      ),
    ),
  )
}

// Der Rest, der nicht mehr in die Runde passte, war angekündigt und zählt hier nicht als neu.
function nachgekommen(r) {
  const neu = bereite(ich(), (a) => a.geaendert > r.begonnen).length
  const offen = freie(ich(), 'offen').filter((a) => a.zeitpunkt > r.begonnen).length
  return [
    neu > 0 && h('p.hinweis.gross', { 'data-k': 'neu' }, `Seit dem Start ist etwas dazugekommen: ${zahl(neu, 'Aufnahme', 'Aufnahmen')}. `, h('button.klein', { type: 'button', onclick: () => starteRunde(r.begonnen) }, 'Mit aufnehmen')),
    offen > 0 && weg()[1] !== 'schluss' && h('p.hinweis.gross', { 'data-k': 'offen' }, `${zahl(offen, 'neue Aufnahme wartet', 'neue Aufnahmen warten')} auf deine Entscheidung. `, h('a.klein', { href: '#/freitag/schluss' }, 'Ansehen')),
  ]
}

// Auch was mit einem Knopf entschieden wurde, gehört zum Gespräch. Gespeichert ist es am Baustein und an der Verbindung.
function entschieden(b, zug) {
  const d = daten()
  const gefragt = new Set(b.gespraech.map((g) => g.feld))
  const anderer = (v) => d.baustein.get(v.neu === b.id ? v.alt : v.neu)
  const meine = [...d.verbindung.values()].filter((v) => [v.neu, v.alt].includes(b.id) && v.bestaetigt?.person === ich().id && anderer(v) && !anderer(v).ruht && einordnung(v, d))
  const paar = (k, was, antwort, knopf) => [k, [azubi(k, frage(was)), selbst('w' + k, h('p.vorzeilen', antwort), knopf)]]
  const gesagt = [...new Set(meine.map((v) => v.bestaetigt.art))].map((art) => { const l = meine.filter((v) => v.bestaetigt.art === art); return `${verbindungTitel(art)}: ${l.length > 3 ? `${l.length} Einträge` : l.map((v) => `„${anderer(v).titel}“`).join(', ')}` })
  // Hängt schon eine Prüfung daran, geht das Ändern über den Baustein. Dort steht vorher, was wegfällt.
  const aendern = meine.every((v) => !wegfall(v, 'verwandt', d).length) && h('button.klein', { type: 'button', 'aria-label': 'Antwort ändern: Passt das zu dem, was schon dasteht?', onclick: () => vergleicheNeu(b, meine).then(zeigeEnde) }, 'Ändern')
  // Während jemand seine Antwort ändert, steht sie beim jeweiligen Eintrag.
  const offen = lage.wieder?.id === b.id
  return [
    ...['hilfsmittel', 'sicherheit'].filter((feld) => b[feld].keine && !gefragt.has(feld)).map((feld) => paar('l' + feld, FEHLT[feld], 'Keine nötig')),
    ...(b.kritisch === null ? [] : [paar('kritisch', FEHLT.kritisch, b.kritisch ? 'Ja, sicherheitskritisch' : 'Nein')]),
    ...(meine.length && !offen ? [paar('verglichen' + meine.length, 'Passt das zu dem, was schon dasteht?', gesagt.join('\n'), aendern)] : []),
    ...meine.filter((v) => v.klaerung && v.bestaetigt.art === 'widerspricht' && v !== zug?.v).map((v) => paar('k' + v.id, 'Wann gilt welcher Weg?', v.klaerung.text)),
  ]
}

// Was der Azubi jetzt sagt, samt dem Pult für die Antwort.
function dran(b, zug, weiteres) {
  const spaeter = (text = 'Später') => h('button.neben', { type: 'button', onclick: () => { lage.spaeter.add(merkzettel(b, zug)); zeichne(); zeigeEnde() } }, text)
  const weiterweg = weiteres ? h('a.haupt', { href: '#/freitag/' + weiteres.id }, 'Nächstes Thema', zeichen('arrow-right')) : h('a.haupt', { href: '#/freitag/schluss' }, 'Zum Abschluss', zeichen('arrow-right'))
  if (!zug || zug.art === 'freigabe' || zug.art === 'einwand' || zug.art === 'warten') {
    const w = bewerte(b, daten())
    const satz = zug?.art === 'warten' ? `Die Karte ist unterwegs zu ${zug.karten.map((k) => name(k.person)).join(' und ')}. Mehr brauche ich hier gerade nicht.`
      : zug?.art === 'freigabe' ? 'Alles bestätigt. Jetzt fehlt nur noch die Freigabe durch jemanden, der es nicht selbst festgehalten hat.'
      : zug?.art === 'einwand' ? 'Jemand sieht das anders. Ändere den Baustein, oder die Fachverantwortung klärt den Einwand.'
      : w.status === 'kuratiert' ? 'Das ist schon freigegeben. Hier ist nichts mehr zu tun.' : 'Gut, dann lassen wir das so stehen. Was fehlt, bleibt als offen markiert.'
    return azubi('ende', frage(satz), zug?.art === 'einwand' && zug.karten.map(nachfrage), h('div.wege', weiterweg, h('a.neben', { href: '#/wissen/' + b.id }, 'Baustein ansehen')))
  }
  if (zug.art === 'frage') return antwortpult(b, zug.g)
  if (zug.art === 'vergleich') return azubi('vergleich', vergleich(b, { kopf: frage, mehr: lage.wieder ? h('button.neben', { type: 'button', onclick: () => { lage.wieder = null; zeichne(); zeigeEnde() } }, 'So lassen') : spaeter() }))
  if (zug.art === 'klaeren') return azubi('k' + zug.v.id, h('p', zug.v.klaerung ? (zug.v.klaerung.kernNeu ? 'Seit der Klärung hat sich etwas geändert.' : 'Seit der Klärung wurden zwei Bausteine zusammengeführt.') : 'Beide Wege stehen jetzt nebeneinander.'), frage(zug.v.klaerung ? 'Stimmt der Satz noch?' : 'Ein Satz fehlt noch für alle, die später beides lesen.'), gegenueber(zug.v), klaerung(zug.v, { mehr: spaeter() }))
  if (zug.art === 'luecke') return luecke(b, zug.feld, spaeter)
  if (zug.art === 'station') return station(b, zug.felder, spaeter)
  // Erst danach steht fest, welcher Text hinausgeht.
  const zettel = (v) => merkzettel(b, { art: 'zusammen', v })
  const doppelt = [...daten().verbindung.values()].find((v) => [v.neu, v.alt].includes(b.id) && [v.neu, v.alt].every((id) => hole('baustein', id)?.ruht === null) && einordnung(v, daten()) === 'gleich' && !lage.spaeter.has(zettel(v)))
  if (doppelt) return azubi('zusammen' + doppelt.id, zusammenlegen(doppelt, { kopf: frage, mehr: h('button.neben', { type: 'button', onclick: () => { lage.spaeter.add(zettel(doppelt)); zeichne(); zeigeEnde() } }, 'Getrennt lassen') }))
  return [azubi('entwurf', frage('So habe ich es verstanden. Stimmt das so?'), h('div.streifen', ankerliste(b.anker), blatt(b, { ueberschrift: 'h2' })), h('div.wege', h('a.klein', { href: `#/wissen/${b.id}/bearbeiten` }, zeichen('pencil'), 'Selbst ändern'))),
    azubi('versand', frage('Wer hat das selbst schon gemacht und sieht es sich an?'), personenwahl(b), h('div.wege', spaeter('Später entscheiden')))]
}
// Bringt den offenen Schritt ins Bild. Der Fokus geht auf die Frage und nie auf eine Taste, die zustimmt: Ein zweites
// Enter bestätigte sonst etwas, das noch niemand gelesen hat.
export function zeigeOffenes(schreiben = true) {
  const e = document.querySelector('.reden > li:last-child')
  // Was höher ist als der Schirm, beginnt oben. „nearest“ ließe es stehen, wo es gerade durchläuft.
  e?.scrollIntoView({ block: e.offsetHeight > innerHeight ? 'start' : 'nearest' })
  const pult = e?.matches('.pult')
  ;(pult && schreiben ? e.querySelector('textarea') : (pult ? e.previousElementSibling : e)?.querySelector('.frage'))?.focus({ preventScroll: true })
}
const zeigeEnde = () => queueMicrotask(() => zeigeOffenes())

const KEINE = 'Keine nötig'
function antwortpult(b, g) {
  const ort = antwortOrt(b, g)
  const nennung = g.feld === 'hilfsmittel' || g.feld === 'sicherheit'
  const schon = g.zeit !== null
  const fremd = schon && lage.nochmal !== g.id
  const zu = () => { lage.nochmal = ''; if (lage.meldung?.ernst) schweig(); zeichne(); zeigeEnde() }
  // Mit der Zeit der letzten Antwort, wie sie hier zu sehen ist. Hat ein anderes Fenster inzwischen geantwortet, wird gefragt.
  const schreibe = (antwort, gesehen) => zusammen((d) => antworte(d, ich(), b.id, g.id, antwort, new Date(), gesehen), { erledigt: [ort] })
  const sende = (antwort) => schreibe(antwort, g.zeit).then((gut) => (gut && zu(), gut))
  const lassen = () => { lage.s.merke(ort, undefined); zu() }
  const entferne = async () => {
    if (await sende(null)) melde('Antwort entfernt.', { knopf: 'Zurückholen', zu: 'a' + g.id, tue: () => schreibe(g.antwort === KEINE && nennung ? { keine: true } : g.antwort) })
  }
  const taste = (text, tue) => h('button.neben', { type: 'button', onclick: tue }, text)
  return [
    azubi('f' + g.id, gestellt(g), fremd && h('p.hinweis', { role: 'status' }, 'Dazu steht schon eine andere Antwort da: ', h('q', g.antwort || 'übersprungen'), ' Welche soll gelten?')),
    h('li.pult', { 'data-k': 'p' + g.id }, eingabe({ ort, stand: g.antwort, sende, name: geteilt(g.frage)[1], knopf: fremd ? 'Meine nehmen' : 'Antworten', strittig: fremd },
      nennung && !b[g.feld].liste.length && taste(KEINE, () => sende({ keine: true })),
      !schon ? taste('Überspringen', () => sende(null)) : [taste(fremd ? 'Die andere lassen' : 'Abbrechen', lassen), !fremd && g.antwort && taste('Antwort entfernen', entferne)])),
  ]
}

// Bis dahin gilt ein zweites Absenden als Prellen. Es träfe schon das nächste Feld oder eine Wahl, die noch niemand gelesen hat.
let ruhe = 0
function eingabe({ ort, stand = '', sende, name, zeilen = 3, platz = 'So, wie du es jemandem erklären würdest', knopf = 'Antworten', strittig = false }, ...mehr) {
  const los = async (enter) => {
    if (performance.now() < ruhe) return
    // Enter drückt auch, wer die andere Antwort noch gar nicht gesehen hat.
    if (strittig && enter) return melde('Dazu steht schon eine andere Antwort da. Wähl mit einer Taste, welche gelten soll.')
    const t = (lage.s.eingabe(ort) ?? stand).trim()
    if (!t) return melde('Schreib etwas oder überspring die Frage.')
    ruhe = Infinity
    try {
      await sende(t)
    } finally {
      if (ruhe) ruhe = performance.now() + 600
    }
  }
  return h('form', { onsubmit: (e) => { e.preventDefault(); los() } },
    h('textarea', { id: 'antwort', 'aria-label': name, rows: zeilen, maxlength: 4000, enterkeyhint: 'send', placeholder: platz, value: lage.s.eingabe(ort) ?? stand,
      oninput: (e) => { ruhe = 0; tippe(ort, e.target.value) }, // Wer weiterschreibt, meint das nächste Enter auch so.
      // Eingabe schickt ab wie in jedem Chat. Während ein Wort zusammengesetzt wird, gehört die Taste der Tastatur.
      onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!e.repeat) los(true) } } }),
    diktat(),
    h('div.wege', h('button.haupt', zeichen('send'), knopf), mehr))
}

const FEHLT = {
  anker: 'Wo oder wobei gilt das? Sonst findet es niemand wieder.',
  ausloeser: 'Woran erkennt man, dass es so weit ist?',
  schritte: 'Und was ist dann zu tun? Ein Satz je Schritt.',
  hilfsmittel: 'Braucht man dafür Werkzeug oder andere Hilfsmittel?',
  sicherheit: 'Muss man dabei auf etwas aufpassen, damit niemandem etwas passiert?',
  kritisch: 'Kann sich jemand verletzen, wenn das falsch gemacht wird?',
}
const trage = (b, werte, ort) => zusammen((d) => aendereInhalt(d, b.id, werte, ich()), { erledigt: [ort] }).then((gut) => gut && zeigeEnde())

function luecke(b, feld, spaeter) {
  const ort = `${b.id}/luecke/${feld}`
  const sende = (text) => (fuelle(b, feld, text) ? trage(b, (x) => fuelle(x, feld, text), ort) : melde('Damit bleibt die Lücke offen. Weißt du es gerade nicht, wähl „Später“.'))
  return [azubi('l' + feld, frage(FEHLT[feld])), h('li.pult', { 'data-k': 'pl' + feld }, eingabe({ ort, sende, name: FEHLT[feld], zeilen: 2, platz: '' }, spaeter()))]
}

function station(b, felder, spaeter) {
  const ort = `${b.id}/luecke/station`
  const e = lage.s.eingabe(ort) ?? {}
  const setze = (werte) => tippe(ort, { ...lage.s.eingabe(ort), ...werte })
  const funde = gefahrenIn(b)
  const rechne = (x, was) => Object.assign({}, ...felder.map((feld) => {
    if (feld === 'kritisch') return typeof was.kritisch === 'boolean' ? { kritisch: was.kritisch } : null
    return was[feld]?.keine ? (x[feld].liste.length ? null : { [feld]: { keine: true, liste: [] } }) : fuelle(x, feld, was[feld]?.text ?? '')
  }))
  const halteFest = (was) => {
    const leer = felder.some((feld) => was[feld]?.text?.trim() && !fuelle(b, feld, was[feld].text))
    if (leer) melde('Das lässt einen Punkt offen. Braucht es dort nichts, wähl „Keine nötig“.')
    if (Object.keys(rechne(b, was)).length) return trage(b, (x) => rechne(x, was), ort)
    if (!leer) melde('Beantworte mindestens einen Punkt, oder wähl „Später“.')
  }
  const nichts = () => halteFest({ ...Object.fromEntries(felder.map((feld) => [feld, feld === 'kritisch' ? false : { keine: true }])), ...Object.fromEntries(Object.entries(e).filter(([, w]) => w === true || w?.text?.trim())) })
  return azubi('station', frage(['', 'Ein Punkt fehlt noch.', 'Zwei Punkte fehlen noch.', 'Drei Punkte fehlen noch.'][felder.length]),
    h('form.station', { onsubmit: (ev) => { ev.preventDefault(); halteFest(lage.s.eingabe(ort) ?? {}) } },
      felder.map((feld) => feld === 'kritisch'
        ? h('fieldset', { 'data-k': feld }, h('legend', FEHLT.kritisch), h('div.wahl', [[true, 'Ja, sicherheitskritisch'], [false, 'Nein']].map(([wert, text]) => h('label', h('input', { type: 'radio', name: 'kritisch', checked: e.kritisch === wert, onchange: () => setze({ kritisch: wert }) }), h('span', text)))),
          funde.length > 0 && h('p.hinweis', `Mir ist ${funde.slice(0, 3).map((f) => `„${f.wort}“`).join(' und ')} aufgefallen.`), h('p.leise', 'Bei Ja gibt es am Ende nur jemand mit Fachverantwortung frei.'))
        : h('div', { 'data-k': feld }, h('label.feld', { for: 'st' + feld }, FEHLT[feld], h('textarea', { id: 'st' + feld, rows: 1, maxlength: 4000, value: e[feld]?.text ?? '', oninput: (ev) => setze({ [feld]: { text: ev.target.value, keine: false } }) })),
          h('label.haken', h('input', { type: 'checkbox', checked: !!e[feld]?.keine, onchange: (ev) => setze({ [feld]: { text: '', keine: ev.target.checked } }) }), h('span', KEINE)))),
      // Im Büro ist meist nichts davon dran. Steht doch ein Gefahrenwort da, muss jemand einzeln antworten.
      h('div.wege', h('button.haupt', 'Festhalten'), !technisch(b) && !funde.length && h('button.neben', { type: 'button', onclick: nichts }, 'Trifft hier nicht zu'), spaeter())))
}

// Zählt nach der Lage im Bestand. „Später“ schließt hier nichts ab, sonst wartete jemand auf eine Karte, die niemand hat.
function schluss(r) {
  const themen = themenVon(r).map((b) => ({ b, zug: naechster(b, daten(), new Set()) }))
  const liste = r.bausteine.flatMap((id) => [...daten().aufnahme.values()].filter((a) => a.baustein === id || ziel(hole('baustein', id), daten())?.id === a.baustein && hole('baustein', id).aufnahmen.includes(a.id)))
  const art = (...was) => themen.filter(({ zug }) => was.includes(zug?.art))
  const [offen, zuSchicken, unterwegs] = [art(...HAND), art('versand'), art('warten')]
  const karten = zuSchicken.length > 0 && `${zahl(zuSchicken.length, 'Karte ist', 'Karten sind')} noch nicht verschickt.`
  const rest = bereite(ich(), (a) => a.geaendert <= r.begonnen).length
  const text = offen.length ? [`${zahl(offen.length, 'Thema ist', 'Themen sind')} noch nicht zu Ende besprochen.`, karten, 'Du kannst jederzeit weitermachen.'] : karten ? [karten, 'Bis dahin sieht es sich niemand an.'] : [unterwegs.length ? 'Ab hier sind die anderen dran.' : 'Hier ist gerade nichts mehr zu tun.']
  return h('main#inhalt',
    kopfseite(offen.length ? 'Für heute genug?' : karten ? 'Besprochen' : 'Alles besprochen', text.filter(Boolean).join(' ')),
    nachgekommen(r),
    liste.length > 0 && h('section.streifen.quer', { 'aria-label': 'Wochenband dieser Runde' }, rundenband(liste, themen.map(({ b }) => ({ id: b.id, titel: b.anker[0]?.wert ?? b.titel, aufnahmen: new Set(b.aufnahmen) })), false)),
    h('ul.register', themen.map(({ b, zug }) => { const w = bewerte(b, daten()); return h('li', { 'data-k': b.id }, h('a', { href: (redet(zug) ? '#/freitag/' : '#/wissen/') + b.id }, siegel(w), h('span.titel', b.titel), h('span.leise', HAND.has(zug?.art) ? 'Gespräch fortsetzen' : zug?.art === 'versand' ? 'Karte verschicken' : STATUS[w.status]))) })),
    h('div.wege', !offen.length && karten && h('a.haupt', { href: '#/freitag/' + zuSchicken[0].b.id }, zuSchicken.length > 1 ? 'Zur ersten Karte' : 'Zur Karte', zeichen('arrow-right')),
      h('button', { type: 'button', class: offen.length || karten ? 'neben' : 'haupt', onclick: async () => { if (await aendere('runde', r.id, (x) => ({ ...x, beendet: new Date().toISOString() }))) { geh('#/wissen'); melde('Runde abgeschlossen. Alles steht im Wissen, auch was noch offen ist.') } } }, 'Runde abschließen')),
    rest > 0 && h('p.hinweis.gross', `${zahl(rest, 'Aufnahme passte', 'Aufnahmen passten')} nicht mehr in die zehn Minuten und ${rest === 1 ? 'kommt' : 'kommen'} beim nächsten Mal dran. `, h('button.klein', { type: 'button', onclick: () => starteRunde() }, 'Doch jetzt besprechen')),
    kuerze(zuLang(ich())),
    unentschieden(freie(ich(), 'offen')),
  )
}
