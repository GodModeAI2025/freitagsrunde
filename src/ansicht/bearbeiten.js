// Einen Baustein von Hand ändern. Gemerkt werden nur die Felder, die jemand anfasst, jeweils mit dem Text von vorher.
// So überschreibt kein Fenster, was ein anderes gerade geändert hat.
import { INHALT, kennung } from '../kern/typen.js'
import { aendereInhalt } from '../kern/runde.js'
import { bewerte } from '../kern/stand.js'
import { h, zeichen } from './bau.js'
import { ankerDialog } from './aufnahme.js'
import { gefahrenIn } from './gang.js'
import { anzugleichen } from './verbindung.js'
import { ankerliste, kopfseite, persoenlichHinweis, tippe } from './teile.js'
import { daten, eigen, geh, hole, ich, lage, leute, melde, tue, zeichne } from '../lage.js'

const NAME = { titel: 'Titel', anker: 'Anker', ausloeser: 'Woran man es erkennt', schritte: 'Schritte', hilfsmittel: 'Hilfsmittel', sicherheit: 'Sicherheit', bedingungen: 'Wann es gilt', stolperstellen: 'Was leicht falsch läuft', kritisch: 'Einstufung' }
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const zeilen = (t) => t.split('\n').map((z) => z.trim()).filter(Boolean)

export function bearbeiten(b) {
  const ort = `${b.id}/bearbeiten/${ich().id}` // Was jemand begonnen hat, speichert niemand anderes unter seinem Namen.
  const e = () => lage.s.eingabe(ort) ?? {}
  const wert = (feld) => (feld in e() ? e()[feld].neu : b[feld])
  const setze = (feld, neu) => tippe(ort, { ...e(), [feld]: { basis: e()[feld]?.basis ?? hole('baustein', b.id)[feld], neu } })
  const strittig = INHALT.filter((f) => f in e() && !gleich(e()[f].basis, b[f]) && !gleich(e()[f].neu, b[f]))
  const w = bewerte(b, daten())
  const p = ich()
  const andereFach = leute().some((x) => x.fachverantwortung && x.id !== p.id && !b.erfasser.includes(x.id))

  const speichere = (ev) => {
    ev.preventDefault()
    tue(async () => {
      if (!wert('titel').trim()) throw eigen('Ohne Titel findet es niemand wieder.')
      let etwas = false
      await lage.s.zusammen((d) => aendereInhalt(d, b.id, (x) => {
        const werte = {}
        for (const [feld, { basis, neu }] of Object.entries(e())) {
          const sauber = feld === 'schritte' ? neu.filter((s) => s.text.trim()).map((s) => ({ ...s, text: s.text.trim(), woran: zeilen(s.woran).join('\n') })) : feld === 'titel' ? neu.trim() : typeof neu === 'string' ? zeilen(neu).join('\n') : neu?.liste ? { keine: neu.keine && !zeilen(neu.liste.join('\n')).length, liste: zeilen(neu.liste.join('\n')) } : neu
          if (gleich(sauber, x[feld])) continue
          if (!gleich(basis, x[feld])) throw eigen(`„${NAME[feld]}“ wurde inzwischen in einem anderen Fenster geändert. Sieh dir dort die neue Fassung an.`)
          werte[feld] = sauber
        }
        etwas = Object.keys(werte).length > 0
        return etwas ? werte : null
      }, ich()), { erledigt: [ort] })
      melde(etwas ? 'Gespeichert.' : 'Es hat sich nichts geändert.')
      geh('#/wissen/' + b.id)
    })
  }
  const streit = (feld) => strittig.includes(feld) && h('div.hinweis', h('p', 'Inzwischen steht hier: ', h('q', kurz(b[feld]))), h('div.wege',
    h('button.klein', { type: 'button', onclick: () => tippe(ort, { ...e(), [feld]: { basis: b[feld], neu: e()[feld].neu } }) }, 'Meine Fassung nehmen'),
    h('button.klein', { type: 'button', onclick: () => { const { [feld]: weg, ...rest } = e(); tippe(ort, rest) } }, 'Die andere nehmen')))
  const lang = (feld, hinweis) => h('div.gruppe', h('label.feld', { for: 'b' + feld }, NAME[feld], hinweis && h('small', hinweis), h('textarea', { id: 'b' + feld, rows: 3, maxlength: 8000, value: wert(feld), oninput: (ev) => setze(feld, ev.target.value) })), persoenlichHinweis(wert(feld)), streit(feld))
  const nennung = (feld, hinweis) => {
    const n = wert(feld)
    return h('div.gruppe', h('label.feld', { for: 'b' + feld }, NAME[feld], h('small', hinweis), h('textarea', { id: 'b' + feld, rows: 2, value: n.liste.join('\n'), oninput: (ev) => setze(feld, { keine: false, liste: ev.target.value.split('\n') }) })),
      h('label.haken', h('input', { type: 'checkbox', checked: n.keine, onchange: (ev) => setze(feld, { keine: ev.target.checked, liste: ev.target.checked ? [] : n.liste }) }), h('span', 'Keine nötig')), streit(feld))
  }
  const schritte = wert('schritte')
  const schritt = (i, werte) => setze('schritte', schritte.map((s, n) => (n === i ? { ...s, ...werte } : s)))
  const tausche = (i, j) => { const l = [...schritte]; [l[i], l[j]] = [l[j], l[i]]; setze('schritte', l) }
  const funde = gefahrenIn(b)

  return h('main#inhalt.schmal', { 'data-k': 'e' + b.id },
    kopfseite('Baustein ändern', b.titel),
    anzugleichen(b),
    w.status === 'kuratiert' && h('p.hinweis.gross', 'Dieser Baustein ist freigegeben. Sobald du etwas am Inhalt änderst, fällt die Freigabe weg, und jemand muss ihn neu prüfen.'),
    w.status === 'klaerung' && h('p.hinweis.gross', 'Zu diesem Baustein sind schon Karten verschickt. Ändert sich der Inhalt, zählen die Antworten darauf nicht mehr.'),
    !b.erfasser.includes(p.id) && h('p.hinweis.gross', `Wer ändert, gilt danach als Mitautor und kann diesen Baustein weder prüfen noch freigeben.${b.kritisch && p.fachverantwortung && !andereFach ? ' Außer dir trägt hier niemand Fachverantwortung, dann könnte ihn keiner mehr freigeben.' : ''}`),
    h('form.bearbeiten', { onsubmit: speichere },
      h('div.gruppe', h('label.feld', { for: 'btitel' }, 'Titel', h('input#btitel', { value: wert('titel'), maxlength: 160, oninput: (ev) => setze('titel', ev.target.value) })), streit('titel')),
      h('div.gruppe', h('p.feldname', 'Anker'), wert('anker').length ? ankerliste(wert('anker')) : h('p.leise', 'Noch keiner'), h('button.klein', { type: 'button', 'data-k': 'anker', onclick: () => ankerDialog({ titel: 'Wo oder wobei gilt das?', fuer: b.id, mehrere: true, gewaehlt: () => (hole('baustein', b.id) ? e().anker?.neu ?? hole('baustein', b.id).anker : []), nimm: async (wie) => setze('anker', wie(e().anker?.neu ?? hole('baustein', b.id).anker)) }) }, zeichen('map-pin'), 'Anker ändern'), streit('anker')),
      lang('ausloeser', 'Je Zeile ein Satz'),
      h('fieldset.gruppe', h('legend', 'Schritte'), h('ol.schrittliste', schritte.map((s, i) => h('li', { 'data-k': s.id },
        h('label.feld', { for: 's' + s.id }, `Schritt ${i + 1}`, h('textarea', { id: 's' + s.id, rows: 2, maxlength: 1000, value: s.text, oninput: (ev) => schritt(i, { text: ev.target.value }) })),
        h('label.feld', { for: 'w' + s.id }, 'Woran man es merkt', h('textarea', { id: 'w' + s.id, rows: 1, maxlength: 8000, value: s.woran, oninput: (ev) => schritt(i, { woran: ev.target.value }) })),
        h('div.wege', i > 0 && h('button.klein', { type: 'button', onclick: () => tausche(i, i - 1) }, 'Nach oben', h('span.nurton', ` Schritt ${i + 1}`)), h('button.klein', { type: 'button', onclick: () => setze('schritte', schritte.filter((_, n) => n !== i)) }, zeichen('trash-2'), 'Entfernen', h('span.nurton', ` Schritt ${i + 1}`)))))),
        h('button.klein', { type: 'button', onclick: () => setze('schritte', [...schritte, { id: kennung(), text: '', woran: '' }]) }, zeichen('plus'), 'Schritt dazu'), streit('schritte')),
      nennung('sicherheit', 'Je Zeile ein Punkt'),
      nennung('hilfsmittel', 'Je Zeile eins'),
      lang('bedingungen', 'Nur bei, ab, bis'),
      lang('stolperstellen', 'Was jemand, der neu ist, verwechselt oder vergisst'),
      h('fieldset.gruppe', h('legend', 'Kann sich jemand verletzen, wenn das falsch gemacht wird?'), funde.length > 0 && h('p.leise', `Im Text steht ${funde.map((f) => `„${f.wort}“`).join(', ')}.`), h('div.wahl', [[true, 'Ja, sicherheitskritisch'], [false, 'Nein']].map(([k, t]) => h('label', h('input', { type: 'radio', name: 'kritisch', checked: wert('kritisch') === k, onchange: () => setze('kritisch', k) }), h('span', t)))), streit('kritisch')),
      h('div.wege.fest', h('button.haupt', 'Speichern'), h('button.neben', { type: 'button', onclick: () => { lage.s.merke(ort, undefined); geh('#/wissen/' + b.id); zeichne() } }, 'Verwerfen')),
    ),
  )
}
const kurz = (x) => (typeof x === 'string' ? x : Array.isArray(x) ? x.map((e) => e.text ?? e.wert).join(' / ') : x?.liste ? x.liste.join(' / ') || (x.keine ? 'Keine nötig' : 'leer') : x === null ? 'offen' : x ? 'Ja' : 'Nein')
