// Läuft in der Kartendatei, also auf fremden Rechnern und ohne das Hauptprogramm. Alles Fremde geht als Text ins DOM.
import { ERFAHRUNG, PRUEFFRAGEN, URTEILE, alsCode, einstufung } from '../kern/karte.js'
import { ANKER } from '../kern/typen.js'

const hol = (id) => document.getElementById(id)
const karte = JSON.parse(hol('karte').textContent)

function el(art, klasse, ...kinder) {
  const e = document.createElement(art)
  if (klasse) e.className = klasse
  e.append(...kinder)
  return e
}
function zeichen(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use')
  use.setAttribute('href', '#z-' + name)
  svg.setAttribute('aria-hidden', 'true')
  svg.append(use)
  return svg
}

const OFFEN = () => el('p', 'offen', 'Nicht angegeben.')
const absatz = (text) => (text ? el('p', 'text', text) : OFFEN())
const nennung = ({ keine, liste }) => (liste.length ? el('ul', '', ...liste.map((t) => el('li', '', t))) : keine ? el('p', '', 'Keine nötig.') : OFFEN())
const abschnitt = (titel, inhalt, klasse) => el('section', klasse, el('h3', '', titel), inhalt)

document.title = 'Stimmt das so? ' + karte.titel
hol('streifen').append(
  el('ul', 'anker', ...karte.anker.map((a) => el('li', '', el('span', '', ANKER.find((x) => x.id === a.typ).titel), ' ' + a.wert))),
  el('h2', '', karte.titel),
  abschnitt('Woran du es erkennst', absatz(karte.ausloeser)),
  // Sichern steht vor den Schritten, so wie es auch bei der Arbeit zuerst kommt.
  abschnitt('Sicherheit', nennung(karte.sicherheit), karte.kritisch ? 'sicherheit kritisch' : 'sicherheit'),
  abschnitt('Hilfsmittel', nennung(karte.hilfsmittel)),
  abschnitt('So geht es', karte.schritte.length ? el('ol', 'schritte', ...karte.schritte.map((s) => el('li', '', el('p', '', s.text), ...(s.woran ? [el('p', 'woran', s.woran)] : [])))) : OFFEN()),
  ...(karte.bedingungen ? [abschnitt('Gilt, wenn', absatz(karte.bedingungen))] : []),
  ...(karte.stolperstellen ? [abschnitt('Was leicht falsch läuft', absatz(karte.stolperstellen))] : []),
  ...(karte.klaerungen.length ? [abschnitt('Wann welcher Weg gilt', el('div', '', ...karte.klaerungen.map(absatz)))] : []),
  ...(karte.erfasser.length ? [el('p', 'von', 'Festgehalten von ' + karte.erfasser.join(', '))] : []),
)
const marke = el('p', karte.kritisch ? 'marke' : 'einstufung', einstufung(karte.kritisch))
if (karte.kritisch) marke.prepend(zeichen('warnung'))
hol('streifen').querySelector('.sicherheit h3').after(marke)

const fragen = [
  ...PRUEFFRAGEN.map(({ id, frage }) => ({ id, frage, wahl: URTEILE, klasse: 'tasten' })),
  { id: 'erfahrung', frage: 'Hast du das selbst schon gemacht?', wahl: ERFAHRUNG, klasse: 'tasten lang' },
]
const pult = hol('pult')
hol('fragen').append(
  ...fragen.map(({ id, frage, wahl, klasse }) => {
    const tasten = wahl.map(({ id: wert, titel }) => {
      const knopf = el('input')
      Object.assign(knopf, { type: 'radio', name: id, value: wert })
      return el('label', '', knopf, el('span', '', titel))
    })
    return el('fieldset', '', el('legend', '', frage), el('div', klasse, ...tasten))
  }),
)
hol('spur').append(...fragen.map(() => el('i')), el('span'))

const wahl = (id) => pult.elements[id].value
let fertig = false
function zeichne() {
  const gegeben = fragen.map(({ id }) => !!wahl(id))
  const zahl = gegeben.filter(Boolean).length
  ;[...hol('spur').children].forEach((punkt, i) => punkt.classList.toggle('an', !!gegeben[i]))
  hol('spur').lastChild.textContent = `${zahl} von ${fragen.length}`
  hol('wunsch').textContent = PRUEFFRAGEN.some(({ id }) => wahl(id) === 'nein') ? 'Was stimmt nicht? Ein Satz hilft weiter.' : 'Möchtest du etwas ergänzen? (freiwillig)'
  if (zahl === fragen.length) hol('fehlt').textContent = ''
  if (!fertig) return
  const antwort = { karte: karte.karte, stand: karte.stand, kommentar: hol('kommentar').value.trim(), zeit: new Date().toISOString() }
  for (const { id } of fragen) antwort[id] = wahl(id)
  hol('code').value = alsCode(antwort)
  hol('stand').textContent = ''
  // Ein halbes Emoji im Titel ließe encodeURIComponent scheitern.
  const titel = karte.titel.replace(/[\ud800-\udfff]/gu, '\ufffd')
  const text = `Hallo,\r\n\r\nhier ist meine Antwort zur Karte „${titel}“. Bitte den Code in der Freitagsrunde unter „Antwort einfügen“ einsetzen:\r\n\r\n${hol('code').value}\r\n`
  hol('mail').href = `mailto:?subject=${encodeURIComponent('Antwort zur Karte: ' + titel)}&body=${encodeURIComponent(text)}`
}
pult.addEventListener('input', (e) => e.target !== hol('code') && zeichne())
pult.addEventListener('submit', (e) => {
  e.preventDefault()
  const luecke = fragen.find(({ id }) => !wahl(id))
  if (luecke) {
    hol('fehlt').textContent = `Hier fehlt noch etwas: ${luecke.frage}`
    pult.elements[luecke.id][0].focus()
    return
  }
  fertig = true
  hol('fertig').hidden = false
  hol('los').hidden = true // Ab jetzt folgt der Code jeder Änderung von selbst.
  zeichne()
  hol('danke').focus()
  hol('fertig').scrollIntoView({ block: 'nearest' })
})
hol('kopieren').addEventListener('click', async () => {
  const code = hol('code')
  code.select()
  let kopiert = true
  try {
    await navigator.clipboard.writeText(code.value)
  } catch {
    kopiert = document.execCommand('copy') // Manche Telefone öffnen die Datei ohne das neuere Recht.
  }
  hol('stand').textContent = kopiert ? 'Kopiert. Jetzt nur noch einfügen und abschicken.' : 'Der Code ist markiert. Bitte kopiere ihn von Hand.'
})

zeichne()
hol('blatt').hidden = false
