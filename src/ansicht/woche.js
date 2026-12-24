// Die Woche der gewählten Person: das Band als Übersicht und Weg zu den Tagen, darunter die Liste.
import { ARTEN, ROLLEN } from '../kern/typen.js'
import { woche } from '../kern/runde.js'
import { h, tagLang, zahl, zeichen } from './bau.js'
import { band } from './band.js'
import { zeile } from './aufnahme.js'
import { kopfseite, marke } from './teile.js'
import { daten, hole, ich, lage, weg } from '../lage.js'

const TAG = 864e5
const mittagsVon = (kennung) => {
  // Der 4. Januar liegt immer in Woche 1.
  const [jahr, w] = kennung.split('-W').map(Number)
  const montag = woche(new Date(jahr, 0, 4)).tage[0]
  return new Date(montag.getFullYear(), montag.getMonth(), montag.getDate() + (w - 1) * 7, 12)
}
const spanne = (tage) => {
  const [a, b] = [tage[0], tage[4]]
  const monat = (d) => d.toLocaleDateString('de-DE', { month: 'long' })
  return `${a.getDate()}.${a.getMonth() === b.getMonth() ? '' : ` ${monat(a)}`} bis ${b.getDate()}. ${monat(b)} ${b.getFullYear()}`
}

export function wochenansicht() {
  const p = ich()
  const heute = woche(new Date())
  const alle = [...daten().aufnahme.values()].filter((a) => a.person === p.id).sort((a, b) => a.zeitpunkt.localeCompare(b.zeitpunkt))
  const in_ = (w) => alle.filter((a) => woche(new Date(a.zeitpunkt)).kennung === w)
  // Ist die laufende Woche noch leer, zeigt die Seite die jüngste mit Aufnahmen.
  const kennung = /^\d{4}-W\d\d$/.test(weg()[1]) ? weg()[1] : in_(heute.kennung).length || !alle.length ? heute.kennung : woche(new Date(alle.at(-1).zeitpunkt)).kennung
  const w = woche(mittagsVon(kennung))
  const liste = in_(kennung)
  const tage = w.tage.filter((t, i) => i < 5 || liste.some((a) => new Date(a.zeitpunkt).toDateString() === t.toDateString()))
  const rolle = ROLLEN.find((r) => r.id === p.rolle)
  const arten = [...new Set([...rolle.arten, ...liste.map((a) => a.art)])]
  const offen = liste.filter((a) => a.freigabe === 'offen' && !a.baustein)
  const daneben = (n) => '#/woche/' + woche(new Date(+mittagsVon(kennung) + n * 7 * TAG)).kennung
  const springe = (t) => { const e = document.getElementById('tag' + t.getDay()); e?.scrollIntoView({ block: 'start' }); e?.focus({ preventScroll: true }) }

  return h('main#inhalt',
    kopfseite(kennung === heute.kennung ? 'Diese Woche' : `Woche ${Number(kennung.slice(6))}`, spanne(w.tage),
      h('nav.blaettern', { 'aria-label': 'Woche wechseln' },
        h('a.nurzeichen', { href: daneben(-1), 'aria-label': 'Eine Woche zurück' }, zeichen('chevron-left')),
        kennung < heute.kennung && h('a.nurzeichen', { href: daneben(1), 'aria-label': 'Eine Woche weiter' }, zeichen('chevron-right')),
      )),
    h('section.streifen.quer', { 'aria-label': 'Wochenband' },
      band({ name: 'woche', tage, tagweg: springe,
        kanaele: arten.map((id) => ({ id, titel: ARTEN.find((a) => a.id === id).titel })),
        marken: liste.map(marke),
        knoten: [...new Set(liste.map((a) => a.baustein))].filter(Boolean).map((id) => ({ id, titel: hole('baustein', id)?.anker[0]?.wert ?? hole('baustein', id)?.titel ?? 'Baustein' })) })),
    liste.length > 0 && h('p.zeichenerklaerung', h('span.mz.freitag', 'Für Freitag'), h('span.mz.offen', 'Noch offen'), h('span.mz.privat', 'Nur für mich')),
    offen.length > 0 && h('p.hinweis.gross', `${zahl(offen.length, 'Aufnahme wartet', 'Aufnahmen warten')} noch auf deine Entscheidung. Ohne sie kommt nichts in die Freitagsrunde.`),
    liste.length === 0
      ? h('div.leerseite', h('p.vorspann', 'In dieser Woche ist nichts aufgenommen.'), h('a.haupt', { href: '#/erfassen' }, 'Etwas festhalten'))
      : tage.map((t) => {
          const am = liste.filter((a) => new Date(a.zeitpunkt).toDateString() === t.toDateString())
          return am.length > 0 && h('section.tag', { 'data-k': +t }, h('h2', { id: 'tag' + t.getDay(), tabindex: -1 }, tagLang(t)), h('ol.zettel', am.map((a) => zeile(a, { auf: lage.auf === a.id }))))
        }),
    liste.some((a) => a.freigabe === 'freitag' && !a.baustein) && h('div.wege', h('a.haupt', { href: '#/freitag' }, 'Zur Freitagsrunde', zeichen('arrow-right'))),
  )
}
