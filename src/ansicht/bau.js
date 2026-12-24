// Baut DOM-Bäume und gleicht die vorhandene Seite daran an. Texte gehen immer als Text ins DOM, nie als HTML.
const SVG = 'http://www.w3.org/2000/svg'
const GEZEICHNET = new Set(['svg', 'g', 'path', 'circle', 'line', 'rect', 'text', 'title', 'use'])
const EIGENSCHAFT = new Set(['value', 'checked', 'disabled', 'hidden', 'open', 'files'])
const HOERT = ['onclick', 'oninput', 'onchange', 'onsubmit', 'onkeydown', 'onpointerenter', 'onpointerleave']

// h('button.haupt#los', { onclick }, 'Text', [weitere], null)
export function h(art, eigen, ...kinder) {
  if (eigen == null || typeof eigen !== 'object' || Array.isArray(eigen) || eigen instanceof Node) {
    kinder.unshift(eigen)
    eigen = {}
  }
  const [, name, rest] = art.match(/^([a-z0-9]+)(.*)$/)
  const e = GEZEICHNET.has(name) ? document.createElementNS(SVG, name) : document.createElement(name)
  const klassen = [...rest.matchAll(/\.([\w-]+)/g)].map((m) => m[1])
  const id = rest.match(/#([\w-]+)/)
  if (id) e.id = id[1]
  if (eigen.class) klassen.push(eigen.class)
  if (klassen.length) e.setAttribute('class', klassen.join(' '))
  e.append(...kinder.flat(Infinity).filter((k) => k != null && k !== false && k !== ''))
  for (const [n, wert] of Object.entries(eigen)) {
    if (n === 'class' || wert == null) continue
    if (n === 'stil') for (const [s, w] of Object.entries(wert)) e.style.setProperty(s, w)
    else if (n.startsWith('on') || EIGENSCHAFT.has(n)) e[n] = wert
    else if (wert !== false || n.startsWith('aria-')) e.setAttribute(n, wert === true && !n.startsWith('aria-') ? '' : wert)
  }
  return e
}

export const zeichen = (name, klasse) => h('svg', { class: klasse ? `z ${klasse}` : 'z', 'aria-hidden': 'true' }, h('use', { href: '#z-' + name }))

const schluessel = (e) => e.id || e.dataset?.k || ''

// Ändert die vorhandene Seite, bis sie aussieht wie neu. Felder, Fokus, Einfügemarke und Diktat bleiben dabei am selben Element.
export function gleicheAn(alt, neu) {
  if (alt.nodeType !== 1) {
    if (alt.data !== neu.data) alt.data = neu.data
    return
  }
  for (const { name, value } of [...neu.attributes]) if (name !== 'style' && alt.getAttribute(name) !== value) alt.setAttribute(name, value)
  for (const { name } of [...alt.attributes]) if (name !== 'style' && name !== 'open' && !neu.hasAttribute(name) && !(name === 'tabindex' && alt === document.activeElement)) alt.removeAttribute(name)
  // Als Attribut sperrt die CSP Stile, über diesen Weg nicht.
  if (alt.style.cssText !== neu.style.cssText) alt.style.cssText = neu.style.cssText
  for (const n of HOERT) if (alt[n] !== neu[n]) alt[n] = neu[n]

  const bleiben = new Set([...neu.children].map(schluessel))
  const nach = new Map()
  for (const k of [...alt.children]) if (schluessel(k)) bleiben.has(schluessel(k)) ? nach.set(schluessel(k), k) : k.remove()
  let zeiger = alt.firstChild
  for (const n of [...neu.childNodes]) {
    const s = schluessel(n)
    if (s && nach.has(s)) while (zeiger && !schluessel(zeiger)) zeiger = weg(zeiger)
    const da = s ? nach.get(s) : zeiger && !schluessel(zeiger) ? zeiger : null
    if (!da || da.nodeName !== n.nodeName) alt.insertBefore(n, zeiger)
    else {
      if (da === zeiger) zeiger = zeiger.nextSibling
      else alt.insertBefore(da, zeiger)
      gleicheAn(da, n)
    }
  }
  while (zeiger) zeiger = weg(zeiger)

  for (const n of ['value', 'checked']) if (n in neu && alt.localName !== 'li' && alt.localName !== 'button' && alt[n] !== neu[n]) alt[n] = neu[n]
  if ('disabled' in neu && alt.disabled !== neu.disabled) alt.disabled = neu.disabled
}
function weg(knoten) {
  const naechster = knoten.nextSibling
  knoten.remove()
  return naechster
}

const TAG = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })
const KURZ = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })
const DATUM = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })
const UHR = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' })
export const tagLang = (d) => TAG.format(new Date(d))
export const tagKurz = (d) => KURZ.format(new Date(d)).replace(/\.,/, '')
export const datum = (d) => DATUM.format(new Date(d)).replace(' ', '\u00a0')
export const uhr = (d) => UHR.format(new Date(d))
export const zahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`

export function groesse(bytes) {
  const [w, e] = bytes < 1e6 ? [bytes / 1e3, 'KB'] : [bytes / 1e6, 'MB']
  return `${w.toLocaleString('de-DE', { maximumFractionDigits: w < 10 ? 1 : 0 })} ${e}`
}

export function ladeHerunter(name, inhalt, typ) {
  const a = h('a', { href: URL.createObjectURL(new Blob([inhalt], { type: typ })), download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
