// Karten beantworten, Antworten von außen annehmen, Einwände und Widersprüche klären.
import { ERFAHRUNG, PRUEFFRAGEN, URTEILE, liesAntwort, nimmAn } from '../kern/karte.js'
import { gegenstimmen, inSich } from '../kern/runde.js'
import { aufgegangen, bewerte, darfFreigeben, einordnung, klaerungenVon, stand, warumAbgelegt, wendeEinwandAb } from '../kern/stand.js'
import { h, datum, zahl, zeichen } from './bau.js'
import { einmal, naechster, streit } from './gang.js'
import { gegenueber, darfKlaeren, klaerung, zuTun } from './verbindung.js'
import { nachfrage, nochEinmal, personenwahl } from './versand.js'
import { ankerliste, blatt, kopfseite, name, siegel, textfeld, tippe } from './teile.js'
import { daten, eigen, geh, hole, ich, lage, melde, tue, zeichne, zusammen } from '../lage.js'

const FRAGEN = [...PRUEFFRAGEN.map((f) => ({ ...f, wahl: URTEILE })), { id: 'erfahrung', frage: 'Hast du das selbst schon gemacht?', wahl: ERFAHRUNG }]
const WEG = { app: 'in der App', datei: 'als Datei', nachricht: 'als Nachricht' }
const veraltet = (k) => stand(hole('baustein', k.baustein), daten()) !== k.stand

const offenes = einmal((p) => {
  const d = daten()
  const karten = [...d.karte.values()].filter((k) => !d.baustein.get(k.baustein)?.ruht)
  const bausteine = [...d.baustein.values()].filter((b) => !b.ruht).map((b) => ({ b, w: bewerte(b, d) }))
  const streite = new Map(bausteine.flatMap(({ b, w }) => streit(b, w, d)).filter(darfKlaeren).map((v) => [v.id, v]))
  return {
    fuerMich: karten.filter((k) => k.person === p.id && !k.antwort),
    // Ist der Baustein aufgegangen, kommt die Antwort auf eine verschickte Karte trotzdem noch, und irgendwo muss sie einzutragen sein.
    unterwegs: [...d.karte.values()].filter((k) => k.person !== p.id && !k.antwort && !veraltet(k)).filter((k) => { const b = d.baustein.get(k.baustein); return !b.ruht || (aufgegangen(b) && k.weg !== 'app') }),
    einwaende: bausteine.flatMap(({ w }) => Object.values(w.kriterien).flatMap((k) => k.offen)).filter((o) => o.wohin.sammlung === 'karte').map((o) => o.wohin.id).filter((id, i, l) => l.indexOf(id) === i).map((id) => d.karte.get(id)),
    streite: [...streite.values()],
    frei: bausteine.filter(({ b }) => darfFreigeben(p, b, d).ok).map(({ b }) => b),
    // Alles andere ist erledigt, nur der Vergleich hält die Freigabe noch auf.
    vergleiche: bausteine.filter(({ b, w }) => { const offen = Object.values(w.kriterien).flatMap((k) => k.offen); return w.status !== 'kuratiert' && offen.length > 0 && offen.every((o) => o.vergleich || d.verbindung.get(o.wohin.id)?.bestaetigt === null) && zuTun(b).length > 0 }).map(({ b }) => b),
    // Schon freigegeben oder beantwortet, aber für einen anderen Stand als heute. Von allein merkt das niemand. Liegt eine Karte
    // zum heutigen Stand vor oder ist sie unterwegs, ist es erledigt.
    neueKarte: bausteine.filter(({ b }) => p.fachverantwortung || b.erfasser.includes(p.id)).filter(({ b, w }) => {
      const meine = karten.filter((k) => k.baustein === b.id)
      const staende = [b.freigabe?.stand, ...meine.filter((k) => k.antwort).map((k) => k.stand)].filter(Boolean)
      return staende.length > 0 && ![...staende, ...meine.map((k) => k.stand)].includes(w.stand)
    }).map(({ b }) => ({ b, art: naechster(b, d, new Set()).art })).filter(({ art }) => !EIGENER_TEIL.has(art)),
  }
})
// Für beides hat diese Seite einen eigenen Abschnitt.
const EIGENER_TEIL = new Set(['klaeren', 'einwand'])
const VORHER = { vergleich: 'Vorher noch vergleichen', frage: 'Vorher ist im Gespräch noch etwas offen', luecke: 'Vorher fehlt noch eine Angabe', station: 'Vorher fehlt noch eine Angabe' }
// Zahl an der Navigation: nur, was diese Person selbst tun kann.
export function wartend() {
  if (!ich()) return 0
  const o = offenes(ich())
  return o.fuerMich.filter((k) => !veraltet(k)).length + o.frei.length + o.vergleiche.length + o.neueKarte.length + o.streite.length + o.einwaende.filter((k) => darfAbwenden(k) || ausMeinem(k)).length
}
// Was heute auffiele, aber längst bestätigt ist, kommt aus einer älteren Fassung der App. Es bleibt gültig und steht zum
// Nachsehen da. gegenstimmen bekommt immer nur das eine Paar zu sehen, sonst käme es doppelt.
const nachzusehen = einmal((p) => {
  const d = daten()
  const zuzweit = [...d.baustein.values()].filter((b) => !b.ruht && (p.fachverantwortung || b.erfasser.includes(p.id))).flatMap((b) => inSich(b, d).slice(0, 1).map((s) => [b, s]))
  const paare = [...d.verbindung.values()].filter((v) => einordnung(v, d) && darfKlaeren(v)).map((v) => [v, d.baustein.get(v.neu), d.baustein.get(v.alt)]).filter(([, neu, alt]) => neu && alt && !neu.ruht && !alt.ruht)
    .flatMap(([v, neu, alt]) => gegenstimmen(neu, { ...d, aufnahme: new Map(), baustein: new Map([neu, alt].map((b) => [b.id, b])), verbindung: new Map([[v.id, v]]) }).map((s) => [neu, s]))
  return [...zuzweit, ...paare]
})
const ausMeinem = (k) => hole('baustein', k.baustein).erfasser.includes(ich()?.id)
const darfAbwenden = (k) => ich()?.fachverantwortung && k.person !== ich().id && !ausMeinem(k)

export function pruefen() {
  const o = offenes(ich())
  const nochmal = nachzusehen(ich())
  const gueltig = o.fuerMich.filter((k) => !veraltet(k))
  const alt = o.fuerMich.filter(veraltet)
  const auf = gueltig.find((k) => k.id === lage.karte) ?? gueltig[0]
  return h('main#inhalt',
    kopfseite('Prüfen', gueltig.length ? `${zahl(gueltig.length, 'Karte liegt', 'Karten liegen')} bei dir. Eine dauert etwa eine Minute.` : 'Bei dir liegt gerade keine Karte.'),
    gueltig.length > 1 && h('ul.stapel', gueltig.map((k) => h('li', h('button', { type: 'button', 'aria-pressed': String(k === auf), onclick: () => { lage.karte = k.id; zeichne() } }, hole('baustein', k.baustein).titel)))),
    auf && karteFuerMich(auf),
    alt.length > 0 && h('p.hinweis.gross', `${zahl(alt.length, 'Karte ist', 'Karten sind')} überholt, weil sich der Baustein seit dem Versand geändert hat: ${alt.map((k) => `„${hole('baustein', k.baustein).titel}“`).join(', ')}. Dafür braucht es eine neue Karte.`),
    o.frei.length > 0 && h('section.teil', h('h2', 'Bereit zur Freigabe'), h('p.leise', 'Alle drei Kriterien sind erfüllt. Sieh es dir an, bevor du es freigibst.'), h('ul.register', o.frei.map((b) => h('li', { 'data-k': b.id }, h('a', { href: '#/wissen/' + b.id }, siegel(bewerte(b, daten())), h('span.titel', b.titel), h('span.leise', 'Ansehen und freigeben')))))),
    o.vergleiche.length > 0 && h('section.teil', h('h2', 'Vor der Freigabe vergleichen'), h('p.leise', 'Alles andere ist bestätigt. Es fehlt nur noch, dass jemand die Einträge nebeneinander liest.'), h('ul.register', o.vergleiche.map((b) => h('li', { 'data-k': b.id }, h('a', { href: '#/wissen/' + b.id }, siegel(bewerte(b, daten())), h('span.titel', b.titel), h('span.leise', `Mit ${zahl(zuTun(b).length, 'Eintrag', 'Einträgen')} vergleichen`)))))),
    o.neueKarte.length > 0 && h('section.teil', h('h2', 'Braucht eine neue Karte'), h('p.leise', 'Seit der letzten Antwort kam eine Klärung oder ein neuer Text dazu. Ohne neue Karte sieht sich das niemand an, und die Freigabe bleibt offen.'), h('ul.register', o.neueKarte.map(({ b, art }) => h('li', { 'data-k': 'k' + b.id }, h('a', { href: '#/wissen/' + b.id }, siegel(bewerte(b, daten())), h('span.titel', b.titel), h('span.leise', VORHER[art] ?? 'Ansehen, was sich geändert hat')), !VORHER[art] && h('details', { 'data-k': 'wahl' }, h('summary', 'Karte verschicken'), personenwahl(b)))))),
    o.streite.length > 0 && h('section.teil', h('h2', 'Widersprüche ohne Klärung'), o.streite.map((v) => h('article.verbindung', { 'data-k': v.id }, gegenueber(v), klaerung(v)))),
    o.einwaende.length > 0 && h('section.teil', h('h2', 'Offene Einwände'), o.einwaende.map(einwand)),
    nochmal.length > 0 && h('section.teil', h('h2', 'Noch einmal ansehen'), h('p.leise', 'Das steht schon länger so da und gilt weiter. Sieh trotzdem nach, ob es zusammenpasst.'), h('ul.register', nochmal.map(([b, s], i) => h('li', { 'data-k': 'n' + b.id + i }, h('a', { href: '#/wissen/' + b.id }, siegel(bewerte(b, daten())), h('span.titel', b.titel), h('span.leise', s.text)))))),
    h('section.teil', h('h2', 'Antwort einfügen'), einfuegen()),
    o.unterwegs.length > 0 && h('section.teil', h('h2', 'Noch unterwegs'), h('ul.register', o.unterwegs.map(unterwegs))),
  )
}

function bogen(k, uebertragen) {
  // Ein halb ausgefüllter Bogen gehört der Person, die ihn ausfüllt. Sonst gäbe die nächste ihn als eigene Antwort ab.
  const ort = `${k.id}/${uebertragen ? 'vonhand' : 'antwort'}/${ich().id}`
  const e = lage.s.eingabe(ort) ?? {}
  const setze = (werte) => tippe(ort, { ...lage.s.eingabe(ort), ...werte })
  const nein = PRUEFFRAGEN.some((f) => e[f.id] === 'nein')
  return h('form.pult.bogen', { onsubmit: async (ev) => {
    ev.preventDefault()
    const w = lage.s.eingabe(ort) ?? {}
    const fehlt = FRAGEN.find((f) => !w[f.id])
    if (fehlt) {
      melde(`Hier fehlt noch etwas: ${fehlt.frage}`, { ernst: true })
      return document.querySelector(`input[name="${k.id}-${fehlt.id}"]`)?.focus()
    }
    const antwort = { karte: k.id, stand: k.stand, ...Object.fromEntries(FRAGEN.map((f) => [f.id, w[f.id]])), kommentar: (w.kommentar ?? '').trim(), zeit: new Date().toISOString() }
    if (await uebernimm(antwort, uebertragen, [ort])) lage.karte = ''
  } },
    FRAGEN.map((f) => h('fieldset', { 'data-k': f.id }, h('legend', f.frage), h('div', { class: f.id === 'erfahrung' ? 'urteil lang' : 'urteil' }, f.wahl.map((u) => h('label', h('input', { type: 'radio', name: `${k.id}-${f.id}`, value: u.id, checked: e[f.id] === u.id, onchange: () => setze({ [f.id]: u.id }) }), h('span', u.titel)))))),
    h('label.feld', { for: 'c' + k.id }, nein ? 'Was stimmt nicht? Ein Satz hilft weiter.' : 'Möchtest du etwas ergänzen? (freiwillig)', h('textarea', { id: 'c' + k.id, rows: 3, maxlength: 1000, value: e.kommentar ?? '', oninput: (ev) => setze({ kommentar: ev.target.value }) })),
    h('div.wege', h('button.haupt', uebertragen ? 'Eintragen' : 'Antwort abgeben')),
  )
}
const wohin = ({ grund, nach }) => `Der Baustein ist inzwischen abgelegt: ${grund}.${nach ? ` Weiter geht es bei „${nach.titel}“.` : ''}`
async function uebernimm(antwort, uebertragen, erledigt) {
  let r
  const gut = await zusammen((d) => {
    r = nimmAn(antwort, d, { uebertragen })
    if (!r.ok) throw eigen(r.grund)
    return r.aenderungen
  }, { erledigt })
  const nach = gut && r.abgelegt?.nach
  // Unter Prüfen taucht das nicht mehr auf. Wer es einträgt, ist die letzte Person, die davon erfährt.
  if (gut && r.abgelegt) melde(`Eingetragen, aber sie erreicht hier niemanden mehr. ${wohin(r.abgelegt)}`, { ernst: true, ...(nach && { knopf: 'Dorthin', tue: () => geh('#/wissen/' + nach.id) }) })
  else if (gut) melde(r.veraltet ? 'Eingetragen. Die Antwort bezieht sich auf eine ältere Fassung und zählt deshalb nicht.' : 'Danke, die Antwort ist eingetragen.')
  return gut
}

function karteFuerMich(k) {
  const b = hole('baustein', k.baustein)
  return h('section.pruefkarte', { 'data-k': k.id, 'aria-label': 'Karte' },
    h('div.streifen', ankerliste(b.anker), h('h2', b.titel), blatt({ ...b, klaerungen: klaerungenVon(b, daten()) }), k.weg !== 'app' && h('p.leise', `Diese Karte ging ${WEG[k.weg]} hinaus. Hier lässt sie sich genauso beantworten.`)),
    bogen(k, false),
  )
}

function unterwegs(k) {
  const b = hole('baustein', k.baustein)
  const auf = lage.eintragen === k.id
  return h('li', { 'data-k': k.id }, h('div', h('span.titel', b.titel), h('span.leise', `Bei ${name(k.person)}, ${WEG[k.weg]} verschickt am ${datum(k.verschickt)}`), b.ruht && h('span.leise', `${warumAbgelegt(b, daten())}. Dort zählt die Antwort nicht.`)),
    h('div.wege', k.weg === 'datei' && !b.ruht && h('button.klein', { type: 'button', onclick: () => tue(async () => nochEinmal(k)) }, zeichen('download'), 'Datei noch einmal'), h('button.klein', { type: 'button', 'aria-expanded': String(auf), onclick: () => { lage.eintragen = auf ? '' : k.id; zeichne() } }, 'Antwort von Hand eintragen')),
    auf && h('div.eintragen', h('p.leise', `Trag ein, was ${name(k.person)} geantwortet hat. Es bleibt als übertragen gekennzeichnet.`), bogen(k, true)))
}

export const urteilstext = (a) => [...PRUEFFRAGEN.map((f) => `${{ nachvollziehbar: 'verständlich', passt: 'passt', richtig: 'richtig' }[f.id]}: ${a[f.id]}`), ERFAHRUNG.find((e) => e.id === a.erfahrung).titel].join(' · ')

function einfuegen() {
  const ort = 'neu/code'
  const text = lage.s.eingabe(ort) ?? ''
  const gelesen = text.trim() && liesAntwort(text)
  const geprueft = gelesen?.ok && nimmAn(gelesen.antwort, daten())
  const k = geprueft?.ok && hole('karte', gelesen.antwort.karte)
  return h('div.einfuegen',
    h('label.feld', { for: 'code' }, 'Den Code aus der Mail oder dem Teamkanal, gern mit dem Text drumherum', textfeld({ id: 'code', ort, zeilen: 3, max: 60000, mehr: { spellcheck: 'false' } })),
    h('div', { role: 'status' },
      gelesen && !gelesen.ok && h('p.hinweis', gelesen.grund),
      geprueft && !geprueft.ok && h('p.hinweis', geprueft.grund),
      k && h('div.fund', h('p', 'Antwort von ', h('b', name(k.person)), ` zu „${hole('baustein', k.baustein).titel}“`), h('p.leise', urteilstext(gelesen.antwort)), gelesen.antwort.kommentar && h('blockquote', gelesen.antwort.kommentar), geprueft.abgelegt ? h('p.hinweis', wohin(geprueft.abgelegt)) : geprueft.veraltet && h('p.hinweis', 'Sie bezieht sich auf eine ältere Fassung und zählt deshalb nicht.'))),
    k && h('div.wege', h('button.haupt', { type: 'button', onclick: () => uebernimm(gelesen.antwort, false, [ort]) }, 'Antwort übernehmen')),
  )
}

function einwand(k) {
  const b = hole('baustein', k.baustein)
  const ort = `${k.id}/einwand/${ich().id}`
  return h('article.einwand', { 'data-k': k.id, id: 'e' + k.id },
    h('p', h('a', { href: '#/wissen/' + b.id }, b.titel)),
    h('blockquote', k.antwort.kommentar || 'Ohne Begründung'),
    h('p.leise', `${name(k.person)} · ${urteilstext(k.antwort)}`),
    nachfrage(k),
    darfAbwenden(k)
      ? h('form', { onsubmit: (ev) => { ev.preventDefault(); zusammen((d) => [{ sammlung: 'karte', id: k.id, wie: (x) => wendeEinwandAb(x, lage.s.eingabe(ort) ?? '', ich(), d) }], { erledigt: [ort] }).then((gut) => gut && melde('Einwand geklärt, die Begründung steht im Verlauf.')) } },
          h('label.feld', { for: 'g' + k.id }, 'Warum ist der Einwand erledigt?', textfeld({ id: 'g' + k.id, ort, max: 1000 })),
          h('div.wege', h('button.haupt', 'Einwand klären'), h('a.neben', { href: `#/wissen/${b.id}/bearbeiten` }, 'Lieber den Baustein ändern')))
      : b.erfasser.includes(ich().id)
        ? [h('p', 'Stimmt der Einwand? Dann ändere den Baustein und schick die Karte neu. Stimmt er nicht, klärt das jemand mit Fachverantwortung.'), h('div.wege', h('a.haupt', { href: `#/wissen/${b.id}/bearbeiten` }, zeichen('pencil'), 'Baustein ändern'))]
      : h('p.hinweis', 'Klären kann das eine Person mit Fachverantwortung, die ihn weder erhoben noch den Baustein festgehalten hat. Oder jemand ändert den Baustein.'),
  )
}
