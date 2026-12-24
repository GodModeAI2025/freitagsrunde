// Wer auf diesem Gerät vorkommt. Selbst angegeben, ohne Anmeldung.
import { ROLLEN, neu } from '../kern/typen.js'
import { aenderePerson } from '../kern/stand.js'
import { h, zeichen } from './bau.js'
import { kopfseite, rolleTitel, tippe } from './teile.js'
import { daten, eigen, hole, istIch, lage, lege, leute, schliesseDialog, tue, werde, zeichne, zeigeDialog } from '../lage.js'

export function kollegium() {
  const alle = [...daten().person.values()].sort((a, b) => b.aktiv - a.aktiv || a.name.localeCompare(b.name, 'de'))
  return h('main#inhalt',
    kopfseite('Kollegium', 'Wer hier festhält, prüft und freigibt. Eine Anmeldung gibt es nicht, die Namen sind selbst angegeben.', h('button.haupt', { type: 'button', onclick: () => personDialog(null) }, zeichen('plus'), 'Person aufnehmen')),
    h('ul.register.leute', alle.map((p) => h('li', { 'data-k': p.id, class: p.aktiv ? '' : 'ruht' },
      h('div', h('span.titel', p.name, istIch(p.id) && h('span.stempel', 'arbeitet gerade')),
        h('span.leise', [rolleTitel(p.rolle), p.rekorder ? 'mit Rekorder' : 'ohne Rekorder', p.fachverantwortung && 'Fachverantwortung', !p.aktiv && 'nicht mehr dabei'].filter(Boolean).join(' · ')),
        p.gebiete.length > 0 && h('span.gebiete', 'Kennt sich aus mit ', p.gebiete.join(', '))),
      h('button.klein', { type: 'button', 'aria-label': `${p.name} ändern`, onclick: () => personDialog(p.id) }, zeichen('pencil'), 'Ändern'),
    ))),
  )
}

// Was im Dialog steht, bleibt als laufende Eingabe erhalten, auch wenn ihn jemand mit Escape schließt. Zu jedem Feld
// gehört der Wert, den es vorher hatte, damit kein Fenster still überschreibt, was ein anderes gerade gespeichert hat.
const FELD = { name: 'Name oder Kürzel', rolle: 'Bereich', gebiete: 'Kennt sich aus mit', rekorder: 'Nimmt selbst auf', fachverantwortung: 'Trägt Fachverantwortung', aktiv: 'Gehört noch dazu' }
const alsForm = (p) => ({ name: p.name, rolle: p.rolle, gebiete: p.gebiete.join('\n'), rekorder: p.rekorder, fachverantwortung: p.fachverantwortung, aktiv: p.aktiv })
const NEU = { name: '', rolle: 'andere', gebiete: '', rekorder: false, fachverantwortung: false, aktiv: true }
const lesbar = (feld, wert) => (feld === 'rolle' ? rolleTitel(wert) : typeof wert === 'boolean' ? (wert ? 'ja' : 'nein') : wert.replace(/\n/g, ', ') || 'leer')
export function personDialog(id, danach) {
  const ort = (id ?? 'neu') + '/person'
  const eingabe = () => lage.s.eingabe(ort) ?? {}
  let gefunden = Object.keys(eingabe()).length > 0 // Von vorhin, nie gespeichert.
  zeigeDialog(() => {
    const p = hole('person', id)
    const grund = p ? alsForm(p) : NEU
    const e = Object.fromEntries(Object.entries(grund).map(([feld, wert]) => [feld, eingabe()[feld]?.neu ?? wert]))
    const setze = (feld, neu) => tippe(ort, { ...eingabe(), [feld]: { basis: eingabe()[feld]?.basis ?? grund[feld], neu } })
    const strittig = Object.entries(eingabe()).filter(([feld, { basis, neu }]) => grund[feld] !== basis && grund[feld] !== neu).map(([feld]) => feld)
    const haken = (feld, was) => h('label.haken', h('input', { type: 'checkbox', checked: e[feld], onchange: (ev) => setze(feld, ev.target.checked) }), h('span', h('b', FELD[feld]), h('small', was)))
    const verwirf = () => { gefunden = false; lage.s.merke(ort, undefined); zeichne() }
    const speichere = (ev) => {
      ev.preventDefault()
      tue(async () => {
        const wie = e.name.trim()
        if (!wie) throw eigen('Es fehlt noch ein Name oder Kürzel.')
        if ([...daten().person.values()].some((x) => x.id !== id && x.name.toLowerCase() === wie.toLowerCase())) throw eigen(`„${wie}“ gibt es schon. Ergänze etwas, das die beiden unterscheidet.`)
        if (!e.aktiv && !leute().some((x) => x.id !== id)) throw eigen('Das ist die letzte Person, die hier noch mitarbeitet. Nimm zuerst jemand anderen auf.')
        const werte = Object.fromEntries(Object.entries(eingabe()).map(([feld, { neu }]) => [feld, feld === 'name' ? neu.trim() : feld === 'gebiete' ? [...new Set(neu.split('\n').map((g) => g.trim()).filter(Boolean))].slice(0, 60) : neu]))
        const satz = id ? null : neu('person', { rolle: 'andere', ...werte })
        await lage.s.zusammen([satz ? lege('person', satz) : { sammlung: 'person', id, wie: (x) => {
          const fremd = Object.entries(eingabe()).find(([feld, { basis, neu }]) => ![basis, neu].includes(alsForm(x)[feld]))
          if (fremd) throw eigen(`„${FELD[fremd[0]]}“ wurde gerade in einem anderen Fenster geändert. Entscheide oben, was gelten soll.`)
          return aenderePerson(x, werte)
        } }], { erledigt: [ort] })
        if (danach) danach(satz ?? hole('person', id))
        else schliesseDialog()
      })
    }
    return h('form', { onsubmit: speichere },
      h('h2', p ? p.name : 'Person aufnehmen'),
      strittig.length > 0
        ? h('div.hinweis', h('p', 'Ein anderes Fenster hat inzwischen gespeichert: ', strittig.map((feld) => [FELD[feld], ' ', h('q', lesbar(feld, grund[feld])), '. '])),
            h('div.wege', h('button.klein', { type: 'button', onclick: () => tippe(ort, Object.fromEntries(Object.entries(eingabe()).map(([feld, w]) => [feld, { ...w, basis: grund[feld] }]))) }, 'Meine Angaben nehmen'), h('button.klein', { type: 'button', onclick: verwirf }, 'Die anderen nehmen')))
        : gefunden && Object.keys(eingabe()).length > 0 && h('div.hinweis', h('p', 'Das hier hast du vorhin angefangen und nicht gespeichert.'), h('div.wege', h('button.klein', { type: 'button', onclick: verwirf }, 'Verwerfen'))),
      h('label.feld', { for: 'pname' }, FELD.name, h('input#pname', { value: e.name, autofocus: true, maxlength: 60, autocomplete: 'off', oninput: (ev) => setze('name', ev.target.value) })),
      h('label.feld', { for: 'prolle' }, FELD.rolle, h('select#prolle', { value: e.rolle, onchange: (ev) => setze('rolle', ev.target.value) }, ROLLEN.map((r) => h('option', { value: r.id }, r.titel)))),
      h('label.feld', { for: 'pgebiete' }, FELD.gebiete, h('small', 'Anlagen, Kunden oder Vorgänge, je Zeile eins. Danach schlägt die App vor, wer etwas prüfen kann.'), h('textarea#pgebiete', { rows: 3, value: e.gebiete, oninput: (ev) => setze('gebiete', ev.target.value) })),
      haken('rekorder', 'Ohne Rekorder kommen die Karten als Datei oder Nachricht'),
      haken('fachverantwortung', 'Darf Sicherheitskritisches freigeben und Einwände klären. Was schon freigegeben ist, bleibt es auch ohne den Haken'),
      p && haken('aktiv', 'Ohne Haken bleibt der Name an alten Bausteinen stehen, mehr nicht'),
      h('div.dialogfuss', h('button.haupt', 'Speichern'), p && p.aktiv && !istIch(p.id) && h('button.neben', { type: 'button', onclick: () => { werde(p.id); schliesseDialog() } }, 'Arbeitet jetzt'), h('button.neben', { type: 'button', onclick: () => { lage.s.merke(ort, undefined); schliesseDialog() } }, 'Abbrechen')),
    )
  })
}
