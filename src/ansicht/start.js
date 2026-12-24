// Der erste Eindruck: das Gerät, daraus der Streifen mit der Beispielwoche, und zwei Wege hinein.
import { marke } from './teile.js'
import { ROLLEN, neu, wendeAn } from '../kern/typen.js'
import { beispiel } from '../kern/beispiel.js'
import { starte, woche } from '../kern/runde.js'
import { amSelbenAnker } from '../kern/worte.js'
import { h, zeichen } from './bau.js'
import { band } from './band.js'
import { geh, lage, lege, melde, tue, wechsle, werde, zeichne } from '../lage.js'

// Rechnet die Beispielwoche einmal durch, mit denselben Regeln wie im Betrieb.
let schau
function beispielwoche() {
  if (schau) return schau
  const jetzt = new Date()
  let d = beispiel(jetzt)
  const frisch = new Set([...d.aufnahme.values()].filter((a) => !a.baustein).map((a) => a.id))
  for (const p of d.person.values()) if (p.rekorder) d = wendeAn(d, starte(d, p, jetzt))
  const marken = [...frisch].map((id) => d.aufnahme.get(id)).filter((a) => a.freigabe !== 'privat')
  const neue = [...d.baustein.values()].filter((b) => b.aufnahmen.some((id) => frisch.has(id)))
  const doppelt = new Set(neue.filter((b) => neue.some((x) => x.erfasser[0] !== b.erfasser[0] && amSelbenAnker(x, b))).map((b) => b.id))
  const streit = [...d.verbindung.values()].find((v) => v.vorschlag.art === 'widerspricht' && !v.bestaetigt)
  const stumm = marken.find((a) => !a.text)
  const offen = marken.find((a) => a.freigabe === 'offen')
  const { tage } = woche(new Date(marken[0].zeitpunkt))
  schau = {
    tage: tage.slice(0, 4),
    kanaele: ROLLEN.slice(0, 4).map((r) => ({ id: r.id, titel: r.titel })),
    marken: marken.map((a) => ({ ...marke(a), kanal: d.person.get(a.person).rolle, nummer: a === stumm ? 1 : a === offen ? 2 : 0 })),
    knoten: [...new Set(marken.map((a) => a.baustein))].filter(Boolean).map((id) => ({ id, titel: d.baustein.get(id).anker[0]?.wert ?? '', nummer: doppelt.has(id) ? 3 : id === streit?.neu ? 4 : 0 })),
  }
  return schau
}

const ZU = [
  'Nur ein Tipp, keine Notiz. Er ist für Freitag freigegeben, deshalb fragt der Azubi, was da war.',
  'Noch nicht entschieden, ob das in die Runde soll. Bis dahin bleibt es draußen.',
  'Zwei Leute melden denselben Fehler, ohne voneinander zu wissen. Der Azubi legt beide Notizen nebeneinander.',
  'Im letzten Jahr ging hier jemand anders vor. Jetzt wird geklärt, wann welcher Weg gilt.',
]

export function start() {
  const w = beispielwoche()
  return h('main.start#inhalt', { 'data-k': 'start' },
    h('div.gehaeuse',
      h('div.innen',
        h('p.schild', h('b', 'Freitagsrunde'), h('span', 'Human Flight Recorder')),
        h('h1', { tabindex: -1 }, 'Was du bei der Arbeit merkst, soll nicht mit dir in Rente gehen.'),
        h('p.vorspann', 'Ein Tipp hält den Moment fest. Am Freitag fragt ein Azubi nach, der deine Notizen gelesen hat. Dann schauen andere drauf, die es selbst schon gemacht haben. Übrig bleibt Wissen, auf das man sich verlassen kann.'),
        h('div.wege',
          h('button.dunkel', { type: 'button', onclick: () => wechsle('beispiel').then(() => geh('#/freitag')) }, 'Beispielwoche ausprobieren', zeichen('arrow-right')),
          h('a.umriss', { href: '#/anfangen' }, 'Selbst anfangen'),
        ),
        h('p.klappe', { 'aria-hidden': 'true' }, 'Bitte öffnen', h('small', 'Wissensrekorder')),
      ),
      h('div.schlitz'),
    ),
    h('section.streifen.quer.gross', { 'aria-label': 'Die Beispielwoche als Wochenband' },
      h('div.innen',
        band({ name: 'start', ...w, laeuft: true }),
        h('ol.legende', ZU.map((t, i) => h('li', h('span.nr', { 'aria-hidden': 'true' }, i + 1), t))),
        h('p.leise', 'Eine erfundene Woche aus vier Berufen. Links wird aufgenommen, rechts steht, was daraus geworden ist. Je höher der Ausschlag, desto länger die Notiz.'),
      ),
    ),
    h('footer.innen.fuss', h('p', 'Alles bleibt auf diesem Gerät. Kein Konto, kein Server, kein Netz. ', h('a', { href: '#/hilfe' }, 'Wie es rechnet und wo die Grenzen liegen'))),
  )
}

export function anfangen() {
  const e = lage.s.eingabe('neu/start') ?? { name: '', rolle: '' }
  const setze = (werte) => { lage.s.merke('neu/start', { ...(lage.s.eingabe('neu/start') ?? e), ...werte }); zeichne() }
  return h('main.start#inhalt', { 'data-k': 'anfangen' },
    h('div.gehaeuse.flach', h('div.innen', h('p.schild', h('b', 'Freitagsrunde'), h('span', 'Human Flight Recorder')), h('h1', { tabindex: -1 }, 'Wer hält hier fest?')), h('div.schlitz')),
    h('form.innen.anfang', { onsubmit: (ev) => {
      ev.preventDefault()
      const werte = lage.s.eingabe('neu/start') ?? e
      if (!werte.name.trim() || !werte.rolle) return melde(werte.rolle ? 'Es fehlt noch ein Kürzel.' : 'Wähle noch, was du machst.', { ernst: true })
      const p = neu('person', { name: werte.name.trim(), rolle: werte.rolle, rekorder: true })
      tue(async () => {
        await lage.s.zusammen([lege('person', p)], { erledigt: ['neu/start'] })
        werde(p.id)
        geh('#/erfassen')
      })
    } },
      h('label.feld', { for: 'name' }, 'Kürzel oder Name', h('input#name', { value: e.name, maxlength: 60, autocomplete: 'off', oninput: (ev) => setze({ name: ev.target.value }) })),
      h('p.leise', 'Es gibt keine Anmeldung. Das Kürzel sagt nur, wer gerade arbeitet, und lässt sich später ändern.'),
      h('fieldset', h('legend', 'Was machst du?'), h('div.wahl', ROLLEN.map((r) => h('label', h('input', { type: 'radio', name: 'rolle', value: r.id, checked: e.rolle === r.id, onchange: () => setze({ rolle: r.id }) }), h('span', r.titel))))),
      h('p.leise', 'Danach richten sich deine fünf Tasten.'),
      h('div.wege', h('button.haupt', 'Los geht es'), h('a.neben', { href: '#/' }, 'Zurück')),
    ),
  )
}
