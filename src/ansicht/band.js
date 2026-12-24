// Das Wochenband: ein Aufzeichnungsstreifen. Jeder Kanal hat eine Stiftspur, jede Aufnahme schlägt aus, und von dort
// läuft ein Faden zu dem Knoten, in dem sie am Freitag landet.
import { h, zahl } from './bau.js'
import { zeichne } from '../lage.js'

const WOCHENTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
const LANG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']
const selberTag = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
const rund = (n) => Math.round(n * 10) / 10

const stift = document.createElement('canvas').getContext('2d')
function laenge(text, schrift) {
  stift.font = schrift
  return stift.measureText(text).width
}
function kuerze(text, platz, schrift) {
  if (laenge(text, schrift) <= platz) return text
  let t = text
  while (t && laenge(t + '…', schrift) > platz) t = t.slice(0, -1)
  return t.trimEnd() + '…'
}

// Gezeichnet wird in echten Pixeln, sonst schrumpft die Schrift auf dem Telefon mit. Dafür muss die Breite bekannt sein.
const breiten = {}
const waechter = new ResizeObserver(() => requestAnimationFrame(messe))
export function messe() {
  let neu = false
  for (const e of document.querySelectorAll('[data-band]')) {
    waechter.observe(e)
    const b = Math.floor(e.clientWidth)
    if (b && breiten[e.dataset.band] !== b) {
      breiten[e.dataset.band] = b
      neu = true
    }
  }
  if (neu) zeichne()
  return neu
}

// tage: Date je Spalte. marken: { id, kanal, zeit, titel, menge, zustand, knoten, nummer }. knoten: { id, titel, nummer }.
// tagweg macht die Köpfe zu Verweisen auf den Tag.
export function band({ name, kanaele, marken, knoten = [], tage, jetzt = new Date(), laeuft = false, tagweg }) {
  const breite = breiten[name] ?? Math.min(innerWidth - 32, 1100)
  const weit = breite >= 760
  const rinne = weit ? 118 : 0
  const ziel = knoten.length ? (weit ? 264 : Math.max(52, breite * 0.16)) : 0
  const spalte = (breite - rinne - ziel) / tage.length
  const ende = rinne + spalte * tage.length
  const spur = weit ? 4.5 : 3
  const klein = weit ? '600 13px system-ui' : '600 12px system-ui'

  const stunde = (d) => d.getHours() + d.getMinutes() / 60
  const zeiten = marken.map((m) => ({ ...m, zeit: new Date(m.zeit) })).sort((a, b) => a.zeit - b.zeit)
  const von = Math.min(6, ...zeiten.map((m) => Math.floor(stunde(m.zeit)))) - 0.7
  const bis = Math.max(18, ...zeiten.map((m) => Math.ceil(stunde(m.zeit)))) + 0.7
  const x = (d) => {
    const tag = tage.findIndex((t) => selberTag(t, d))
    return tag < 0 ? null : rinne + spalte * (tag + (stunde(d) - von) / (bis - von))
  }

  // Jeder Kanal bekommt so viel Höhe, wie Ausschlag, Namen und Fäden brauchen.
  const jeKanal = kanaele.map((k) => zeiten.filter((m) => m.kanal === k.id && x(m.zeit) !== null))
  const unten = jeKanal.map((l) => 12 + spur * l.filter((m) => m.knoten).length)
  let oben = weit ? 62 : 40
  const mindestens = knoten.length * (weit ? 27 : 17)
  oben = Math.max(oben, (mindestens - unten.reduce((a, b) => a + b, 0)) / kanaele.length)
  let y = 6
  const mitte = kanaele.map((_, i) => {
    const m = y + oben
    y = m + unten[i]
    return m
  })
  const hoehe = Math.round(y + 8)

  const heute = tage.some((t) => selberTag(t, jetzt))
  const schluss = heute ? x(jetzt) : jetzt < tage[0] ? rinne : ende
  const gemalt = []
  const schwuenge = kanaele.map((k, i) => {
    const m0 = mitte[i]
    let d = `M${rinne} ${m0}`
    let zuletzt = rinne
    const belegt = []
    const faeden = jeKanal[i].filter((m) => m.knoten)
    for (const m of jeKanal[i]) {
      const px = x(m.zeit)
      const aus = (weit ? 9 : 6) + Math.min(1, m.menge / 110) * (weit ? 21 : 13)
      const a = Math.max(zuletzt, px - 6)
      d += `L${rund(a)} ${m0}L${rund(px)} ${rund(m0 - aus)}L${rund(px + 3.5)} ${rund(m0 + aus * 0.28)}L${rund(px + 6.5)} ${m0}`
      zuletzt = px + 6.5
      // Früheres läuft weiter außen, dann kreuzt kein späterer Faden einen früheren.
      const bahn = m0 + 7 + spur * (faeden.length - faeden.indexOf(m))
      gemalt.push({ ...m, px, py: m0 - aus, m0, bahn })
      belegt.push([px - 10, m0 - aus - 10, px + 10, m0])
    }
    if (schluss > zuletzt) d += `L${rund(schluss)} ${m0}`
    // Namen nur, wo Platz ist: über der Marke, sonst eine Zeile höher, sonst gar nicht. Die Liste nennt sie alle.
    if (weit)
      for (const m of gemalt.filter((g) => g.kanal === k.id)) {
        const w = laenge(m.titel, klein)
        const links = Math.max(rinne + 4, Math.min(m.px - w / 2, ende - w - 4))
        for (const hoch of [0, 15, 30]) {
          const f = [links - 3, m.py - 27 - hoch, links + w + 3, m.py - 11 - hoch]
          if (f[1] < m0 - oben - 2 || belegt.some((b) => b[0] < f[2] && b[2] > f[0] && b[1] < f[3] && b[3] > f[1])) continue
          belegt.push(f)
          m.schrift = [links, m.py - 15 - hoch]
          break
        }
      }
    return h('path.schwung', { d })
  })

  // Die Knoten stehen in der Höhe, aus der ihre Fäden kommen. So kreuzen sich wenige.
  const kx = weit ? ende + 96 : breite - 13
  const reihe = knoten
    .map((k) => ({ ...k, von: gemalt.filter((m) => m.knoten === k.id) }))
    .filter((k) => k.von.length)
    .map((k) => ({ ...k, mitte: k.von.reduce((s, m) => s + m.bahn, 0) / k.von.length }))
    .sort((a, b) => a.mitte - b.mitte)
  const abstand = Math.min(weit ? 40 : 30, (hoehe - 28) / Math.max(1, reihe.length - 1))
  reihe.forEach((k, i) => (k.y = rund(hoehe / 2 + (i - (reihe.length - 1) / 2) * abstand)))

  const faeden = reihe.flatMap((k) =>
    k.von.map((m, n) => {
      const halb = (kx - ende) / 2
      const pfad = `M${rund(m.px + 1)} ${rund(m.m0 + 3)}C${rund(m.px + 2)} ${rund(m.bahn)} ${rund(m.px + 4)} ${rund(m.bahn)} ${rund(m.px + 12)} ${rund(m.bahn)}L${rund(ende)} ${rund(m.bahn)}C${rund(ende + halb)} ${rund(m.bahn)} ${rund(kx - halb)} ${k.y} ${rund(kx)} ${k.y}`
      return h('path.faden', { d: pfad, pathLength: 1, stil: { '--n': reihe.indexOf(k) + n } })
    }),
  )

  const nummer = (nr, mx, my) => nr && [h('circle.nummer', { cx: rund(mx), cy: rund(my), r: 10 }), h('text.ziffer', { x: rund(mx), y: rund(my + 4.2), 'text-anchor': 'middle' }, nr)]
  const bild = h('svg', { class: 'bandbild', width: breite, height: hoehe, viewBox: `0 0 ${breite} ${hoehe}`, role: 'img', 'aria-label': beschreibe(tage, zeiten, reihe) },
    tage.map((t, i) => [
      h('line.tagstrich', { x1: rund(rinne + spalte * i), x2: rund(rinne + spalte * i), y1: 0, y2: hoehe }),
      [9, 12, 15].map((s) => { const sx = rund(rinne + spalte * (i + (s - von) / (bis - von))); return h('line', { class: s === 12 ? 'stundenstrich mittag' : 'stundenstrich', x1: sx, x2: sx, y1: 0, y2: hoehe }) }),
    ]),
    h('line.tagstrich', { x1: rund(ende) - (ziel ? 0 : 1), x2: rund(ende) - (ziel ? 0 : 1), y1: 0, y2: hoehe }),
    kanaele.map((k, i) => h('line.ruhe', { x1: rinne, x2: rund(ende), y1: mitte[i], y2: mitte[i] })),
    h('g.faeden', faeden),
    h('g.schwuenge', schwuenge),
    kanaele.map((k, i) => (weit ? h('text.kanal', { x: 0, y: mitte[i] + 4 }, k.titel) : h('text.kanal', { x: 4, y: rund(mitte[i] - oben + 13) }, k.titel))),
    heute && schluss < ende && kanaele.map((_, i) => h('path.feder', { d: `M${rund(schluss)} ${mitte[i]}l7 -4v8z` })),
    gemalt.map((m) => h('g', { class: `marke ${m.zustand}`, 'data-k': 'm' + m.id },
      h('title', m.titel),
      m.zustand === 'privat' ? h('rect.punkt', { x: rund(m.px - 5), y: rund(m.py - 5), width: 10, height: 10, rx: 2 }) : h('circle.punkt', { cx: rund(m.px), cy: rund(m.py), r: weit ? 6.5 : 5.5 }),
      m.schrift && h('text.name', { x: rund(m.schrift[0]), y: rund(m.schrift[1]) }, m.titel),
      nummer(m.nummer, m.px, m.py),
    )),
    reihe.map((k, i) => h('g.knoten', { 'data-k': 'k' + k.id, stil: { '--n': i } },
      k.von.length > 1 && h('circle.ring', { cx: rund(kx), cy: k.y, r: weit ? 13 : 10.5 }),
      h('circle.punkt', { cx: rund(kx), cy: k.y, r: weit ? 7.5 : 6 }),
      weit && h('text.name', { x: rund(kx + 20), y: k.y + 4.5 }, kuerze(k.titel, ziel - 96 - 24, klein)),
      nummer(k.nummer, kx, k.y),
    )),
  )

  const kopf = (t, i) => {
    const n = zeiten.filter((m) => selberTag(m.zeit, t)).length
    const inhalt = [h('b', WOCHENTAG[t.getDay()]), h('span', `${t.getDate()}.${breite < 420 ? '' : t.getMonth() + 1 + '.'}`)]
    return tagweg ? h('button', { type: 'button', 'data-k': 't' + i, disabled: !n, onclick: () => tagweg(t) }, inhalt, h('span.nurton', `, ${zahl(n, 'Aufnahme', 'Aufnahmen')}`)) : h('span', { 'data-k': 't' + i }, inhalt)
  }
  return h('div', { class: `band${laeuft ? ' laeuft' : ''}` },
    h('div.bandkopf', { stil: { '--rinne': rinne + 'px', '--ziel': ziel + 'px', '--tage': tage.length } }, tage.map(kopf), ziel > 0 && h('span.zielkopf', h('b', weit ? 'Freitagsrunde' : 'Fr'))),
    h('div.bandflaeche', { 'data-band': name }, bild),
  )
}

function beschreibe(tage, marken, knoten) {
  const teile = tage.map((t) => [LANG[t.getDay()], marken.filter((m) => selberTag(m.zeit, t)).length]).map(([t, n]) => `${t} ${n || 'keine'}`)
  return `Wochenband mit ${zahl(marken.length, 'Aufnahme', 'Aufnahmen')}: ${teile.join(', ')}.${knoten.length ? ` Sie laufen zu ${zahl(knoten.length, 'Baustein', 'Bausteinen')} zusammen: ${knoten.map((k) => k.titel).join(', ')}.` : ''}`
}
