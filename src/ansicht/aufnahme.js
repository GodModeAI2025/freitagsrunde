// Eine Aufnahme ansehen und ergänzen: Anker, Notiz, Ton, Entscheidung. Benutzt von Erfassen und Woche.
import { ANKER, ROLLEN, neu } from '../kern/typen.js'
import { gleicherAnker } from '../kern/worte.js'
import { luecken } from '../kern/hinweise.js'
import { GRENZE, nimmAuf } from '../ton.js'
import { h, tagLang, uhr, zeichen } from './bau.js'
import { ARTZEICHEN, ankerliste, artTitel, ankerTitel, diktat, persoenlichHinweis, tippe, tonknopf } from './teile.js'
import { aendere, daten, eigen, hole, ich, lage, lege, melde, satzZu, schliesseDialog, tue, zeichne, zeigeDialog, zusammen } from '../lage.js'

const VERARBEITET = 'Diese Aufnahme steckt schon in einem Baustein. Was du noch weißt, gehört jetzt dorthin.'

// Die Notiz speichert sich beim Tippen selbst. basis ist der Text, auf dem das Getippte aufsetzt: Hat ein anderes
// Fenster ihn inzwischen geändert, wird nichts überschrieben, sondern gefragt.
const ORT = (id) => id + '/text'
const uhren = new Map()
function schreibe(a, text) {
  tippe(ORT(a.id), { text, basis: lage.s.eingabe(ORT(a.id))?.basis ?? a.text })
  clearTimeout(uhren.get(a.id))
  uhren.set(a.id, setTimeout(() => sichere(a.id), 700))
}
export async function sichere(id, leise = false) {
  clearTimeout(uhren.get(id))
  const s = lage.s
  const e = s?.eingabe(ORT(id))
  if (!e || strittig(hole('aufnahme', id), e) || hole('aufnahme', id)?.baustein) return
  try {
    await s.aendere('aufnahme', id, (a) => {
      if (a.baustein) throw eigen(VERARBEITET)
      return a.text === e.basis ? { ...a, text: e.text } : a
    }, { erledigt: [ORT(id)] })
  } catch (fehler) {
    if (!leise) melde(satzZu(fehler), { ernst: true })
    if (['voll', 'browser'].includes(fehler.art)) uhren.set(id, setTimeout(() => sichere(id, true), 5000)) // Vielleicht ist dann wieder Platz.
    return
  }
  if (leise) melde('Jetzt ist die Notiz gespeichert.')
  const weiter = s.eingabe(ORT(id))
  if (weiter) s.merke(ORT(id), { ...weiter, basis: e.text })
}
const strittig = (a, e) => a && e && a.text !== e.basis && a.text !== e.text
// Was ein Absturz oder ein geschlossenes Fenster übrig gelassen hat.
export const sichereReste = () => Promise.all([...daten().aufnahme.keys()].filter((id) => lage.s.eingabe(ORT(id))).map(sichere))

export function entscheide(id, freigabe) {
  return aendere('aufnahme', id, (a) => {
    if (a.baustein) throw eigen(VERARBEITET)
    return { ...a, freigabe }
  })
}

export async function loesche({ id }) {
  if (laeuft?.id === id) laeuft.ab.abort()
  await sichere(id) // Was eben noch getippt wurde, soll beim Zurückholen dabei sein.
  const nr = hole('aufnahme', id)?.ton
  const ton = nr && (await lage.s.ton(nr))
  let weg // Der Satz, den genau diese Transaktion löscht, nicht der zuletzt gezeichnete.
  if (!(await aendere('aufnahme', id, (a) => ((weg = a), null)))) return
  melde('Aufnahme gelöscht.', { knopf: 'Zurückholen', zu: id, tue: () => zusammen([...(ton ? [lege('ton', ton)] : []), lege('aufnahme', weg)]) })
}

// Klappt eine Aufnahme auf oder, mit leerer Kennung, alle zu. Ein Mikrofon, das man nicht mehr sieht, darf nicht weiterlaufen.
export function klappe(id) {
  if (laeuft && laeuft.id !== id) beendeAufnahme()
  if (lage.auf && lage.auf !== id) sichere(lage.auf)
  lage.auf = id
  zeichne()
  // In Erfassen wandert die geöffnete Aufnahme nach oben.
  if (id && document.querySelector('.rekorder')) scrollTo({ top: 0 })
}

// Tonaufnahme. Es läuft höchstens eine.
let laeuft = null
export const nimmtAuf = () => !!laeuft
export const beendeAufnahme = () => (laeuft?.stopp ? laeuft.stopp() : laeuft?.ab.abort())
// Steht die Aufnahme gerade nicht aufgeklappt da, zeigt die Hülle, dass das Mikrofon läuft.
export const mikrofonleiste = () => (laeuft && laeuft.id !== lage.auf ? [h('p.dauerhinweis', { role: 'alert', 'data-k': 'mikrofon' }, zeichen('mic'), 'Das Mikrofon läuft noch.', h('button.klein', { type: 'button', onclick: beendeAufnahme }, zeichen('square'), 'Aufnahme beenden'))] : [])
async function sprich(a) {
  const ende = new AbortController()
  laeuft = { id: a.id, seit: 0, ab: ende }
  zeichne()
  const takt = setInterval(zeichne, 500)
  const s = lage.s
  await tue(async () => {
    // Diese Sätze sind schon für Menschen geschrieben.
    const sag = (fehler) => { throw eigen(fehler.message) }
    const lauf = await nimmAuf(ende.signal).catch(sag)
    laeuft = { id: a.id, seit: Date.now(), stopp: lauf.stopp, ab: ende }
    zeichne()
    const ton = neu('ton', await lauf.fertig.catch(sag))
    await s.zusammen([lege('ton', ton), { sammlung: 'aufnahme', id: a.id, wie: (x) => ({ ...x, ton: ton.id }) }])
  }, ende.signal).finally(() => clearInterval(takt))
  laeuft = null
  zeichne()
}
async function loescheTon({ id, ton: nr }) {
  const ton = await lage.s.ton(nr)
  if (!(await aendere('aufnahme', id, (a) => ({ ...a, ton: null })))) return
  melde('Tonnotiz gelöscht.', ton && { knopf: 'Zurückholen', zu: id, tue: () => zusammen([lege('ton', ton), { sammlung: 'aufnahme', id, wie: (a) => ({ ...a, ton: nr }) }]) })
}
function tonteil(a) {
  if (a.ton) return h('div.ton', tonknopf(a), h('button.klein', { type: 'button', onclick: () => loescheTon(a) }, zeichen('trash-2'), 'Ton löschen'))
  if (laeuft?.id === a.id) {
    const sek = laeuft.seit ? Math.min(GRENZE, Math.floor((Date.now() - laeuft.seit) / 1000)) : 0
    return h('div.ton.an', h('button.klein.rot', { type: 'button', disabled: !laeuft.seit, onclick: beendeAufnahme }, zeichen('square'), 'Fertig'), h('span.ziffern', laeuft.seit ? `${sek} von ${GRENZE} s` : 'Warte auf das Mikrofon'))
  }
  return h('div.ton', h('button.klein', { type: 'button', disabled: !!laeuft, onclick: () => sprich(a) }, zeichen('mic'), 'Aufsprechen'))
}

const gleich = (a, b) => a.typ === b.typ && a.wert === b.wert
// nimm bekommt eine Funktion, die aus den frischesten Ankern die neuen macht. So überleben zwei Fenster einander.
export function ankerDialog({ titel, fuer, gewaehlt, mehrere, nimm }) {
  const p = ich()
  const rolle = ROLLEN.find((r) => r.id === p.rolle)
  const typen = [...rolle.anker, ...ANKER.filter((a) => a.frei).map((a) => a.id)]
  const alle = [...daten().aufnahme.values()].filter((a) => a.person === p.id).sort((a, b) => b.zeitpunkt.localeCompare(a.zeitpunkt)).flatMap((a) => a.anker)
  for (const b of daten().baustein.values()) alle.push(...b.anker.filter((a) => typen.includes(a.typ) && p.gebiete.some((g) => gleicherAnker(g, a.wert))))
  const vorrat = alle.filter((a, i) => alle.findIndex((b) => gleicherAnker(b.wert, a.wert)) === i).slice(0, 8)
  const ort = fuer + '/anker'
  zeigeDialog(() => {
    const jetzt = gewaehlt()
    const e = lage.s.eingabe(ort) ?? { typ: typen[0], wert: '' }
    const waehle = async (a) => {
      await nimm((liste) => (mehrere ? (liste.some((b) => gleich(a, b)) ? liste : [...liste, a]) : [a]))
      lage.s.merke(ort, undefined)
      if (!mehrere) schliesseDialog()
      else zeichne()
    }
    const getippt = () => { const w = lage.s.eingabe(ort); return w?.wert.trim() && { typ: w.typ, wert: w.wert.trim() } }
    return h('div', h('h2', titel),
      h('p.leise', mehrere ? 'Woran findet man das wieder? Beim Bündeln zählt der erste Anker.' : 'Gilt für die nächste Aufnahme.'),
      mehrere && jetzt.length > 0 && h('ul.anker.gesetzt', jetzt.map((a) => h('li', { 'data-k': a.typ + a.wert }, h('span', h('small', ankerTitel(a.typ)), a.wert), h('button.nurzeichen', { type: 'button', 'aria-label': `${a.wert} entfernen`, onclick: () => tue(() => nimm((liste) => liste.filter((b) => !gleich(a, b)))) }, zeichen('x'))))),
      vorrat.length > 0 && h('div.vorrat', vorrat.filter((a) => !jetzt.some((b) => gleicherAnker(a.wert, b.wert))).map((a) => h('button.anker', { type: 'button', 'data-k': a.typ + a.wert, onclick: () => tue(() => waehle(a)) }, h('small', ankerTitel(a.typ)), a.wert))),
      h('form.neuanker', { onsubmit: (ev) => { ev.preventDefault(); const a = getippt(); if (a) tue(() => waehle(a)) } },
        h('label.feld', { for: 'ankerwert' }, 'Bezeichnung', h('input#ankerwert', { value: e.wert, autofocus: true, maxlength: 120, autocomplete: 'off', enterkeyhint: 'done', oninput: (ev) => tippe(ort, { ...(lage.s.eingabe(ort) ?? e), wert: ev.target.value }) })),
        h('label.feld', { for: 'ankertyp' }, 'Art', h('select#ankertyp', { value: e.typ, onchange: (ev) => tippe(ort, { ...(lage.s.eingabe(ort) ?? e), typ: ev.target.value }) }, typen.map((t) => h('option', { value: t }, ankerTitel(t))))),
        h('button.haupt', mehrere ? 'Dazunehmen' : 'Übernehmen'),
      ),
      h('div.dialogfuss', !mehrere && jetzt.length > 0 && h('button.neben', { type: 'button', onclick: () => tue(async () => { await nimm(() => []); schliesseDialog() }) }, 'Ohne Anker'),
        // Was noch im Feld steht, ist gemeint. „Fertig“ nimmt es mit.
        h('button.neben', { type: 'button', onclick: () => tue(async () => { const a = mehrere && getippt(); if (a) await waehle(a); schliesseDialog() }) }, mehrere ? 'Fertig' : 'Abbrechen')),
    )
  })
}

function entscheidung(a) {
  const taste = (wert, text, z) => h('button', { type: 'button', 'aria-pressed': String(a.freigabe === wert), onclick: () => entscheide(a.id, a.freigabe === wert ? 'offen' : wert) }, zeichen(z), text)
  return h('div.entscheidung', { role: 'group', 'aria-label': 'Wofür ist die Aufnahme?' }, taste('freitag', 'Für Freitag', 'messages-square'), taste('privat', 'Nur für mich', 'lock'))
}

// Das aufgeklappte Stück Streifen, auf dem ergänzt wird.
export function ergaenzen(a) {
  const e = lage.s.eingabe(ORT(a.id))
  const text = e?.text ?? a.text
  return h('div.ergaenzen',
    entscheidung(a),
    h('div.ankerzeile', a.anker.length ? ankerliste(a.anker) : h('span.leise', 'Noch ohne Anker'), h('button.klein', { type: 'button', 'data-k': 'anker', onclick: () => ankerDialog({ titel: 'Wo oder wobei war das?', fuer: a.id, mehrere: true, gewaehlt: () => hole('aufnahme', a.id)?.anker ?? [], nimm: (wie) => lage.s.aendere('aufnahme', a.id, (x) => ({ ...x, anker: wie(x.anker) })) }) }, zeichen('map-pin'), a.anker.length ? 'Ändern' : 'Anker setzen')),
    h('label.feld', { for: 'n' + a.id }, 'Notiz', h('textarea', { id: 'n' + a.id, rows: 3, maxlength: 4000, value: text, placeholder: 'Stichworte genügen', oninput: (ev) => schreibe(a, ev.target.value), onchange: () => sichere(a.id) })),
    diktat(),
    strittig(a, e) && h('div.hinweis', h('p', 'Ein anderes Fenster hat hier inzwischen das geschrieben: ', h('q', a.text)), h('div.wege', h('button.klein', { type: 'button', onclick: () => { lage.s.merke(ORT(a.id), { text: e.text, basis: a.text }); sichere(a.id) } }, 'Meinen Text nehmen'), h('button.klein', { type: 'button', onclick: () => { lage.s.merke(ORT(a.id), undefined); zeichne() } }, 'Den anderen lassen'))),
    persoenlichHinweis(text),
    tonteil(a),
  )
}

const luecke = (a) => luecken({ ...a, text: lage.s.eingabe(ORT(a.id))?.text ?? a.text })

// Eine Zeile im Wochenbuch. auf sagt, ob sie gerade ergänzt wird.
export function zeile(a, { auf = false } = {}) {
  const rest = lage.s.eingabe(ORT(a.id))
  return h('li', { class: `zeile ${a.freigabe}${auf ? ' auf' : ''}`, 'data-k': a.id, onpointerenter: () => betone(a.id, true), onpointerleave: () => betone(a.id, false) },
    h('time', { datetime: a.zeitpunkt }, uhr(a.zeitpunkt)),
    h('div.was',
      h('p.kopfzeile', h('span.artname', zeichen(ARTZEICHEN[a.art]), artTitel(a.art)), !auf && a.anker.map((k) => h('span.wo', k.wert))),
      auf ? ergaenzen(a) : [
        a.text ? h('p.wortlaut', a.text) : h('p.leise', a.ton ? 'Aufgesprochen, noch ohne Text' : 'Nur getippt'),
        a.ton && tonknopf(a),
        !a.baustein && luecke(a).filter((l) => a.text || l.feld !== 'text').map((l) => h('p.hinweis', l.text)),
        persoenlichHinweis(a.text),
        rest && a.baustein && h('div.hinweis', h('p', 'Nicht mehr übernommen, weil die Runde schon lief: ', h('q', rest.text)), h('button.klein', { type: 'button', onclick: () => { lage.s.merke(ORT(a.id), undefined); zeichne() } }, 'Verwerfen')),
        !a.baustein && a.freigabe === 'offen' && entscheidung(a),
      ],
    ),
    h('div.rand',
      a.baustein ? h('a.klein', { href: '#/wissen/' + a.baustein, 'aria-label': `Zum Baustein, Aufnahme von ${uhr(a.zeitpunkt)}` }, 'Im Baustein', zeichen('arrow-right')) : [
        !auf && a.freigabe !== 'offen' && h('span.stempel', a.freigabe === 'privat' ? [zeichen('lock'), 'Nur für mich'] : 'Für Freitag'),
        h('button.klein', { type: 'button', 'data-k': 'klapp', 'aria-expanded': String(auf), 'aria-label': `${auf ? 'Fertig' : 'Ergänzen'}, ${artTitel(a.art)} ${tagLang(a.zeitpunkt)} ${uhr(a.zeitpunkt)}`, onclick: () => klappe(auf ? '' : a.id) }, auf ? 'Fertig' : 'Ergänzen'),
        auf && h('button.klein', { type: 'button', 'data-k': 'weg', onclick: () => loesche(a) }, zeichen('trash-2'), 'Löschen'),
      ],
    ),
  )
}
const betone = (id, an) => document.querySelector(`[data-k="m${id}"]`)?.classList.toggle('betont', an)
