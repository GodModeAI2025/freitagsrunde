// Ein Tipp merkt den Moment. Alles andere ist freiwillig.
import { ROLLEN, neu } from '../kern/typen.js'
import { h, uhr, zeichen } from './bau.js'
import { ankerDialog, ergaenzen, klappe, loesche, zeile } from './aufnahme.js'
import { ARTZEICHEN, ankerTitel, artTitel } from './teile.js'
import { aendere, daten, hole, ich, lage, lege, melde, merkeWahl, satzZu, wahl } from '../lage.js'

const eigene = (p) => [...daten().aufnahme.values()].filter((a) => a.person === p.id).sort((a, b) => b.zeitpunkt.localeCompare(a.zeitpunkt))
// Der selbst gewählte Ort gilt für eine Aufnahme, danach trägt sie ihn und gibt ihn weiter.
const geradeBei = (p) => wahl.ort[p.id] ?? eigene(p)[0]?.anker.slice(0, 1) ?? []

let zuletzt = { art: '', wann: 0 }
async function erfasse(p, art) {
  // Ein Handschuh prellt. Zweimal dieselbe Taste in einer halben Sekunde ist ein Tipp.
  if (zuletzt.art === art && performance.now() - zuletzt.wann < 500) return
  zuletzt = { art, wann: performance.now() }
  const a = neu('aufnahme', { person: p.id, art, anker: geradeBei(p), zeitpunkt: new Date().toISOString() })
  try {
    await lage.s.zusammen([lege('aufnahme', a)])
  } catch (fehler) {
    return melde(['voll', 'browser'].includes(fehler.art) ? 'Dieser Moment ist nicht festgehalten, der Browser konnte nichts speichern. Schreib ihn dir kurz auf und mach Platz auf dem Gerät.' : satzZu(fehler), { ernst: true })
  }
  navigator.vibrate?.(30)
  klappe(a.id)
  merkeWahl({ ort: { ...wahl.ort, [p.id]: undefined } })
}

export function erfassen() {
  const p = ich()
  const rolle = ROLLEN.find((r) => r.id === p.rolle)
  if (!p.rekorder)
    return h('main#inhalt.ruhig', h('h1', { tabindex: -1 }, 'Ohne Rekorder'), h('p.vorspann', `${p.name} nimmt nicht selbst auf, sondern sieht sich an, was andere festgehalten haben.`), h('div.wege', h('a.haupt', { href: '#/pruefen' }, 'Zu den Karten'), h('button.neben', { type: 'button', onclick: () => aendere('person', p.id, (x) => ({ ...x, rekorder: true })) }, 'Rekorder einschalten')))
  const heute = new Date().toDateString()
  const liste = eigene(p)
  const offen = hole('aufnahme', lage.auf)
  const a = offen && offen.person === p.id && !offen.baustein ? offen : null
  const rest = liste.filter((x) => x !== a && new Date(x.zeitpunkt).toDateString() === heute)
  const bei = geradeBei(p)
  return h('main#inhalt', { class: a ? 'rekorder offen' : 'rekorder' },
    h('h1.nurton', { tabindex: -1 }, 'Erfassen'),
    h('div.streifen.ausgabe',
      h('div', { role: 'status' }, a && h('p.gemerkt', { 'data-k': a.id }, h('b.ziffern', uhr(a.zeitpunkt)), h('span', zeichen(ARTZEICHEN[a.art]), artTitel(a.art)))),
      a
        ? [
            h('div.zurueck', h('button.klein', { type: 'button', onclick: () => loesche(a) }, zeichen('undo-2'), 'Rückgängig'), h('button.klein', { type: 'button', onclick: () => klappe('') }, zeichen('check'), 'Fertig')),
            h('div', { 'data-k': 'e' + a.id }, ergaenzen(a)),
          ]
        : h('p.leer', rest.length ? 'Heute' : 'Heute noch nichts. Ein Tipp auf eine Taste genügt. Am Freitag sagst du, was in die Runde darf.'),
      rest.length > 0 && h('ol.zettel', rest.map((x) => zeile(x))),
    ),
    h('section.tastatur', { 'aria-label': 'Aufnehmen' },
      h('button.ort', { type: 'button', onclick: () => ankerDialog({ titel: 'Wo bist du gerade?', fuer: p.id, gewaehlt: () => geradeBei(p), nimm: async (wie) => merkeWahl({ ort: { ...wahl.ort, [p.id]: wie(geradeBei(p)) } }) }) },
        zeichen('map-pin'), h('span', bei.length ? [h('small', ankerTitel(bei[0].typ)), bei[0].wert] : 'Ohne Anker'), h('span.aendern', 'Ändern')),
      h('div.tasten', rolle.arten.map((art) => h('button.taste', { type: 'button', 'data-k': art, onclick: () => erfasse(p, art) }, zeichen(ARTZEICHEN[art]), h('span', artTitel(art))))),
    ),
  )
}
