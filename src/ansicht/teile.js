// Teile, die in mehreren Bereichen vorkommen.
import { ANKER, ARTEN, ROLLEN, VERBINDUNGSARTEN } from '../kern/typen.js'
import { einstufung } from '../kern/karte.js'
import { persoenliches } from '../kern/hinweise.js'
import { loese } from '../kern/runde.js'
import { h, tagKurz, uhr, zeichen } from './bau.js'
import { eigen, hole, ich, lage, melde, tue, zeichne, zusammen } from '../lage.js'

const titelIn = (liste) => (id) => liste.find((e) => e.id === id)?.titel ?? id
export const artTitel = titelIn(ARTEN)
export const ankerTitel = titelIn(ANKER)
export const rolleTitel = titelIn(ROLLEN)
export const verbindungTitel = (art) => (art === 'keine' ? 'Kein Zusammenhang' : titelIn(VERBINDUNGSARTEN)(art))
export const name = (id) => hole('person', id)?.name ?? 'Unbekannt'

export const ARTZEICHEN = { handgriff: 'hand', montagefalle: 'triangle-alert', hilfsmittel: 'wrench', sicherheit: 'shield-check', stoerung: 'zap', entscheidung: 'signpost', loesung: 'lightbulb', grenzwert: 'gauge', sonderfall: 'asterisk', rueckfrage: 'message-circle-question-mark', schnittstelle: 'cable', besonderheit: 'fingerprint', erwartung: 'ear', hindernis: 'construction' }

// Eine Aufnahme als Marke auf dem Wochenband.
export const marke = (a) => ({ id: a.id, kanal: a.art, zeit: a.zeitpunkt, titel: a.anker[0]?.wert ?? artTitel(a.art), menge: a.text.length + (a.ton ? 60 : 0), zustand: a.freigabe, knoten: a.baustein })

export const ankerliste = (anker) => h('ul.ankerliste', anker.map((a) => h('li', h('span', ankerTitel(a.typ)), ' ', a.wert)))

export const STATUS = { kuratiert: 'Kuratiertes Erfahrungswissen', klaerung: 'In Klärung', entwurf: 'Entwurf' }
export const KRITERIEN = [['vollstaendig', 'Vollständig'], ['widerspruchsfrei', 'Widerspruchsfrei'], ['richtig', 'Richtig']]

// Drei Segmente, je Kriterium eines. Ein gefülltes Segment trägt einen Haken, ein offenes bleibt hohl.
const bogen = (i, r) => {
  const p = (grad) => `${(50 + r * Math.sin((grad * Math.PI) / 180)).toFixed(1)} ${(50 - r * Math.cos((grad * Math.PI) / 180)).toFixed(1)}`
  return `M${p(i * 120 + 7)}A${r} ${r} 0 0 1 ${p(i * 120 + 113)}`
}
export function siegel(w, klasse = '') {
  const erfuellt = KRITERIEN.filter(([k]) => w.kriterien[k].ok)
  return h('svg', { class: `siegel ${w.status} ${klasse}`, viewBox: '0 0 100 100', role: 'img', 'aria-label': `${erfuellt.length} von 3 Kriterien erfüllt${erfuellt.length ? ': ' + erfuellt.map(([, t]) => t).join(', ') : ''}` },
    KRITERIEN.map(([k], i) => [h('path.rand', { d: bogen(i, 40) }), h('path', { class: w.kriterien[k].ok ? 'voll' : 'hohl', d: bogen(i, 40) })]),
    w.status === 'kuratiert' ? h('path.haken', { d: 'M32 51l13 13 24-27' }) : h('text.mitte', { x: 50, y: 61, 'text-anchor': 'middle' }, erfuellt.length),
  )
}

export const persoenlichHinweis = (text) => {
  const funde = persoenliches(text)
  return funde.length > 0 && h('p.hinweis.persoenlich', zeichen('eye'), h('span', h('b', 'Hinweis auf Persönliches: '), funde.map((f) => `„${f.fund}“`).join(', '), '. ', [...new Set(funde.map((f) => f.text))].join(' ')))
}

// Laufende Eingaben landen mit jedem Tastendruck in der Datenbank und überstehen Neuladen und Absturz.
export async function tippe(ort, wert) {
  const gesichert = lage.s.merke(ort, wert)
  zeichne()
  if ((await gesichert) && lage.dauerhaft.startsWith('Deine Eingabe')) {
    lage.dauerhaft = ''
    zeichne()
  }
}
// Am Telefon weiß nicht jeder, dass die Tastatur selbst zuhört. Am Rechner steht der Satz nicht da.
export const diktat = () => h('p.leise.diktat', 'Diktieren geht mit dem Mikrofon der Tastatur.')
export function textfeld({ id, ort, stand = '', zeilen = 2, max = 4000, mehr = {} }) {
  return h('textarea', { id, rows: zeilen, maxlength: max, value: lage.s.eingabe(ort) ?? stand, oninput: (e) => tippe(ort, e.target.value), ...mehr })
}

// Es spielt immer höchstens ein Ton.
let spielt = null
export function stille() {
  if (!spielt) return
  spielt.ton.pause()
  URL.revokeObjectURL(spielt.ton.src)
  spielt = null
}
export function tonknopf(a) {
  if (!a.ton) return null
  const an = spielt?.id === a.ton
  return h('button.klein', { type: 'button', onclick: () => {
    stille()
    zeichne()
    if (an) return
    tue(async () => {
      const satz = await lage.s.ton(a.ton)
      if (!satz) throw eigen('Diese Tonnotiz gibt es nicht mehr.')
      const ton = new Audio(URL.createObjectURL(satz.blob))
      spielt = { id: a.ton, ton }
      ton.onended = () => { stille(); zeichne() }
      zeichne()
      await ton.play().catch((fehler) => {
        stille()
        if (fehler.name !== 'AbortError') throw eigen('Dieser Browser kann die Tonnotiz nicht abspielen.')
      })
    })
  } }, zeichen(an ? 'square' : 'play'), an ? 'Anhalten' : 'Anhören')
}

// Die Aufnahme, auf die sich eine Frage oder ein Satz bezieht, als Abriss vom Streifen.
export function abriss(id, satz = '') {
  const a = hole('aufnahme', id)
  if (!a) return h('div.abriss', h('p.leise', 'Aufnahme gelöscht.'))
  const i = satz ? a.text.indexOf(satz) : -1
  return h('div.abriss', { 'data-k': 'a' + id },
    h('p.kopfzeile', h('time', { datetime: a.zeitpunkt }, `${tagKurz(a.zeitpunkt)} ${uhr(a.zeitpunkt)}`), h('span', zeichen(ARTZEICHEN[a.art]), artTitel(a.art))),
    a.anker.length > 0 && ankerliste(a.anker),
    a.text ? h('p.wortlaut', i < 0 ? a.text : [a.text.slice(0, i), h('mark', satz), a.text.slice(i + satz.length)]) : h('p.leise', a.ton ? 'Als Tonnotiz aufgesprochen.' : 'Nur getippt, ohne Notiz.'),
    a.ton && tonknopf(a),
    h('p.leise.wer', a.person === ich()?.id ? 'Von dir' : `Aus dem Bereich ${rolleTitel(hole('person', a.person)?.rolle)}`),
  )
}

const HERKUNFT = { antwort: 'Antwort im Gespräch', hand: 'von Hand ergänzt' }
function woher(quellen, text) {
  const q = quellen?.filter((x) => x.text === text) ?? []
  if (!q.length) return null
  return h('span.herkunft', [...new Set(q.map((x) => {
    if (x.art !== 'aufnahme') return HERKUNFT[x.art]
    const a = hole('aufnahme', x.id)
    return a ? `Aufnahme ${tagKurz(a.zeitpunkt)} ${uhr(a.zeitpunkt)}, ${rolleTitel(hole('person', a.person)?.rolle)}` : 'Aufnahme gelöscht'
  }))].join(' und '))
}

// Der Baustein als Blatt. inhalt ist ein Baustein oder das, was mit einer Karte hinausgeht.
export function blatt(inhalt, { herkunft, neues = new Set(), ueberschrift = 'h3', gefahr = [] } = {}) {
  const satz = (feld, text) => [neues.has(text) ? h('mark', text) : text, herkunft && woher(herkunft[feld], text)]
  const offen = () => h('p.offen', 'Noch offen')
  const zeilen = (feld) => (inhalt[feld] ? inhalt[feld].split('\n').filter(Boolean).map((t) => h('p', satz(feld, t))) : offen())
  const nennung = (feld) => (inhalt[feld].liste.length ? h('ul', inhalt[feld].liste.map((t) => h('li', satz(feld, t)))) : inhalt[feld].keine ? h('p', 'Keine nötig') : offen())
  const teil = (titel, ...was) => h('section', h(ueberschrift, titel), was)
  return h('div.blatt',
    teil('Woran man es erkennt', zeilen('ausloeser')),
    // Sichern steht vor den Schritten, so wie es auch bei der Arbeit zuerst kommt.
    h('section', { class: inhalt.kritisch ? 'sicher kritisch' : 'sicher' }, h(ueberschrift, 'Sicherheit'), inhalt.kritisch ? h('p.warnmarke', zeichen('triangle-alert'), einstufung(true)) : h('p.einstufung', einstufung(inhalt.kritisch)),
      // Wer freigibt, bestätigt die Einstufung mit. Dafür muss zu sehen sein, was dagegen spricht.
      inhalt.kritisch === false && gefahr.length > 0 && h('p.hinweis', `Im Text steht aber ${gefahr.slice(0, 3).map((f) => `„${f.wort}“`).join(' und ')}.`), nennung('sicherheit')),
    teil('So geht es', inhalt.schritte.length ? h('ol.schritte', inhalt.schritte.map((s) => h('li', h('p', satz('schritte', s.text)), s.woran && s.woran.split('\n').map((t) => h('p.woran', satz('schritte', t)))))) : offen()),
    teil('Hilfsmittel', nennung('hilfsmittel')),
    inhalt.bedingungen && teil('Wann es gilt', zeilen('bedingungen')),
    inhalt.stolperstellen && teil('Was leicht falsch läuft', zeilen('stolperstellen')),
    inhalt.klaerungen?.length > 0 && teil('Wann welcher Weg gilt', inhalt.klaerungen.map((t) => h('p.vorzeilen', t))),
  )
}

export async function kopiere(text) {
  let ok = true
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    // Der ältere Weg geht auch ohne das Recht auf die Zwischenablage.
    const feld = h('textarea', { value: text })
    const vorher = document.activeElement
    ;(document.querySelector('dialog[open]') ?? document.body).append(feld)
    feld.select()
    ok = document.execCommand('copy')
    feld.remove()
    vorher?.focus({ preventScroll: true })
  }
  melde(ok ? 'Kopiert.' : 'Kopieren ging nicht. Markiere den Text bitte von Hand.', { ernst: !ok })
}

export const kopfseite = (titel, unter, ...rechts) => h('header.kopfseite', h('div', h('h1', { tabindex: -1 }, titel), unter && h('p.unter', unter)), rechts)

export const gehoertNichtDazu = (b, id) => h('button.klein', { type: 'button', onclick: async () => {
  if (!(await zusammen((d) => loese(d, d.baustein.get(b.id), d.aufnahme.get(id))))) return
  const bei = hole('aufnahme', id).baustein
  melde(bei ? `Herausgelöst. Die Aufnahme gehört wieder zu „${hole('baustein', bei).titel}“.` : 'Herausgelöst. Die Aufnahme steht für die nächste Runde bereit.')
} }, 'Gehört nicht dazu')
