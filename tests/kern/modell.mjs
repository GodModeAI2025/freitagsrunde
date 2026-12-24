// Das Prüfmodell zum Zusammenführen. Es schreibt mit, was Menschen gesagt haben, und leitet daraus ab, was gelten muss. Wie der
// Kern Verbindungen ablegt, weiß es nicht: Gemessen wird an bewerte und darfFreigeben, an Listen, Karte, Seite und Dialog. Nur die
// Eigenschaften 1 und 6 handeln von den Verbindungen selbst.
import { isDeepStrictEqual } from 'node:util'
import * as runde from '../../src/kern/runde.js'
import * as stand from '../../src/kern/stand.js'
import { SAMMLUNGEN, kennung, leer, pruefe, wendeAn } from '../../src/kern/typen.js'
import { karteAus, nimmAn } from '../../src/kern/karte.js'
import { lies } from '../../src/kern/sicherung.js'
import { saetze } from '../../src/kern/worte.js'
import { JA, VOLL, welt } from './hilfe.mjs'
import { dialogZu, seiteVon } from './seite.mjs'

// stand und klaerungenVon bekamen früher nur die Verbindungen. Wer aufgegangen ist, steht aber an den Bausteinen.
const GANZ = (() => { try { return Boolean(stand.klaerungenVon({ id: '' }, leer())) } catch { return false } })()
export const standVon = (b, daten) => stand.stand(b, GANZ ? daten : daten.verbindung)
export const klaerungenVon = (b, daten) => stand.klaerungenVon(b, GANZ ? daten : daten.verbindung)

// Ein kleiner Zufallsgenerator (mulberry32). Auch die Kennungen kommen daraus, sonst liefe derselbe Startwert jedes Mal anders.
export const zufall = (saat) => () => {
  saat = (saat + 0x6d2b79f5) | 0
  let t = Math.imul(saat ^ (saat >>> 15), 1 | saat)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export const EIGENSCHAFTEN = {
  1: 'Je Paar gibt es höchstens eine Verbindung',
  2: 'Ein Widerspruch wandert mit, bis jemand ihn klärt oder anders entscheidet',
  3: 'Zusammenführen macht nie den Weg frei',
  4: 'Zusammengeführt und gleich wieder hervorgeholt ist ein Baustein wie vorher',
  5: 'Stand und zählende Antworten jedes Dritten bleiben gleich',
  6: 'Zusammenführen, Hervorholen und noch einmal Zusammenführen ergibt dasselbe wie einmal',
  7: 'Der Verweis führt zu dem Baustein, in den zusammengeführt wurde',
  8: 'Wer Freigabe oder zählende Antworten verliert, stand vorher im Dialog',
  9: 'Kein Klärungssatz verschwindet, und keiner steht bei einem fremden Paar',
}
// Was der Entwurf außerhalb der neun Eigenschaften verlangt.
export const DAZU = {
  Blatt: 'Seite und Karte zeigen dieselben Klärungssätze',
  Liste: 'Wer wegen einer offenen Frage gesperrt ist, findet sie in seiner Vergleichsliste',
  Datei: 'Die eigene Sicherung ergibt wieder denselben Bestand',
  Panne: 'Keine Handlung stürzt ab, und der Speicher nimmt jeden Satz an',
}
const WIDER = 'widerspricht'
const paar = (x, y) => [x, y].sort().join(' ')
const zwischen = (daten, x, y) => [...daten.verbindung.values()].filter((v) => [v.neu, v.alt].includes(x) && [v.neu, v.alt].includes(y))
// Nur diese beiden, beide lebendig: Was jetzt noch sperrt, sperrt wegen des anderen.
const nurZu = (daten, x, y) => ({ ...daten, baustein: new Map([x, y].map((id) => [id, { ...daten.baustein.get(id), ruht: null }])), verbindung: new Map(zwischen(daten, x, y).map((v) => [v.id, v])) })
export function sperren(daten, x, y) {
  const d = nurZu(daten, x, y)
  return stand.bewerte(d.baustein.get(x), d).kriterien.widerspruchsfrei.offen.filter((o) => o.vergleich || o.wohin.sammlung === 'verbindung')
}
const streitet = (daten, x, y) => sperren(daten, x, y).some((o) => o.wer === 'fach')
const zaehlende = (daten, b) => [...daten.karte.values()].filter((k) => k.baustein === b.id && k.antwort && !b.erfasser.includes(k.person) && stand.zaehltNoch(k, k.antwort, b, daten)).length
const frei = (daten, b) => stand.bewerte(b, daten).status === 'kuratiert'
function friere(wert) {
  if (typeof wert === 'object' && wert && !Object.isFrozen(wert)) Object.values(Object.freeze(wert)).forEach(friere)
  return wert
}

// Was Menschen gesagt haben. Eine Aussage steht bei den beiden, zu denen sie fiel (u, v). worin sagt, worin jemand aufgegangen ist.
// ueber nennt, an welchem Paar sich das später überholt hat und wie: anders (umgeordnet), geklärt, ersetzt (neuer Satz) oder
// verzichtbar. Es zählt nur, solange beide noch in diesem Paar stecken: Wer hervorgeholt wird, bringt seine eigenen Antworten mit.
// fuer sind die Textpaare, denen eine Antwort gilt.
class Gesagtes {
  aussagen = []
  klaerungen = []
  worin = new Map()
  abgelegt = new Set()

  kette(id) { const l = [id]; while (this.worin.has(l.at(-1))) l.push(this.worin.get(l.at(-1))); return l }
  traeger(id) { return this.kette(id).at(-1) }
  lebt(id) { return !this.worin.has(id) && !this.abgelegt.has(id) }
  traegerVon({ u, v }) { return [this.traeger(u), this.traeger(v)] }
  steckt({ u, v }, { x, y }) { const [a, b] = [this.kette(u), this.kette(v)]; return (a.includes(x) && b.includes(y)) || (a.includes(y) && b.includes(x)) }
  ueberholt(s, ...wie) { return s.ueber.some((e) => wie.includes(e.wie) && this.steckt(s, e)) }
  an(liste, x, y) { return liste.filter((s) => paar(...this.traegerVon(s)) === paar(x, y)) }
  // Wie es wäre, wenn d gerade hervorgeholt würde.
  ohne(d, rechne) {
    const ziel = this.worin.get(d)
    this.worin.delete(d)
    try { return rechne() } finally { if (ziel) this.worin.set(d, ziel) }
  }

  // Liefert, wie sich das zurücknehmen lässt. Was seither an einem anderen Paar gesagt wurde, bleibt dabei stehen.
  sage(x, y, art, texte) {
    const davor = [...this.an(this.aussagen, x, y), ...this.an(this.klaerungen, x, y)].map((s) => [s, [...s.ueber]])
    const anders = { x, y, wie: 'anders' }
    for (const s of this.an(this.aussagen, x, y)) if (art !== WIDER || s.art !== WIDER) s.ueber.push(anders)
    const s = { u: x, v: y, art, fuer: new Set([texte]), ueber: [] }
    for (const k of this.an(this.klaerungen, x, y)) {
      if (art !== WIDER) { k.ueber.push(anders); continue }
      // Wer zu „Widerspricht sich“ zurückstellt, hat den Satz wieder.
      k.ueber = k.ueber.filter((e) => e.wie !== 'anders' || paar(e.x, e.y) !== paar(x, y))
      if (!this.ueberholt(k, 'ersetzt', 'anders')) k.zu.push(s)
    }
    this.aussagen.push(s)
    return () => {
      this.aussagen = this.aussagen.filter((a) => a !== s)
      for (const [a, ueber] of davor) {
        a.ueber = [...a.ueber.filter((e) => e !== anders), ...ueber.filter((e) => !a.ueber.includes(e) && this.steckt(a, e))]
        if (a.zu) a.zu = a.zu.filter((z) => z !== s)
      }
    }
  }
  klaere(x, y, zeilen, texte) {
    const zu = this.an(this.aussagen, x, y).filter((s) => s.art === WIDER && !this.ueberholt(s, 'anders'))
    // Den Widerspruch hat vielleicht erst ein Zusammenführen hierher gebracht. Wer ihn hier klärt, sagt damit, dass er auch zwischen
    // genau diesen beiden besteht, und das bleibt so, wenn jemand den anderen wieder hervorholt.
    if (!zu.some((s) => paar(s.u, s.v) === paar(x, y))) { const s = { u: x, v: y, art: WIDER, fuer: new Set([texte]), ueber: [] }; this.aussagen.push(s); zu.push(s) }
    for (const s of zu) s.ueber.push({ x, y, wie: 'geklärt' })
    for (const k of this.an(this.klaerungen, x, y)) k.ueber.push({ x, y, wie: 'ersetzt' })
    this.klaerungen.push({ u: x, v: y, zeilen, zu, fuer: new Set([texte]), ueber: [], darf: new Set([paar(x, y)]) })
  }
  // Was Menschen zu genau diesen beiden Texten gesagt haben, falls es noch gilt.
  antwort(x, y, texte) {
    const da = this.an(this.aussagen, x, y).filter((s) => !this.ueberholt(s, 'anders'))
    const krach = da.filter((s) => s.art === WIDER)
    const belege = krach.length ? krach.flatMap((s) => this.saetzeZu(s, texte)) : da.filter((s) => s.fuer.has(texte))
    return belege.length && krach.every((s) => this.saetzeZu(s, texte).length) ? { art: krach.length ? WIDER : belege[0].art, belege } : undefined
  }
  saetzeZu(s, texte) { return this.klaerungen.filter((k) => k.zu.includes(s) && k.fuer.has(texte) && !this.ueberholt(k, 'ersetzt', 'anders')) }
  // texte(x, y) nennt die Texte von vorher, danach die von nachher.
  fuehre(alt, neu, dritte, texte, danach) {
    for (const d of dritte) this.ohne(d, () => {
      const [a, n] = [alt, neu].map((x) => this.antwort(x, d, texte(x, d)))
      if (a && a.art === n?.art) for (const beleg of [...a.belege, ...n.belege]) beleg.fuer.add(danach(alt, d))
    })
    for (const k of this.klaerungen) {
      const [x, y] = this.traegerVon(k)
      // Ein Satz, dessen Widerspruch jemand umgeordnet hat, muss das Zusammenführen nicht überstehen.
      if ([alt, neu].some((b) => b === x || b === y) && this.ueberholt(k, 'anders')) k.ueber.push({ x, y, wie: 'verzichtbar' })
      for (const d of dritte) if (k.darf.has(paar(neu, d))) k.darf.add(paar(alt, d))
    }
    this.worin.set(neu, alt)
  }
  hole(x) {
    this.abgelegt.delete(x)
    if (this.worin.delete(x)) for (const s of [...this.aussagen, ...this.klaerungen]) s.ueber = s.ueber.filter((e) => this.steckt(s, e))
  }
}

export const TEXTE = [
  'Filter gereinigt',
  'Filter gereinigt und wieder eingesetzt',
  'Spannzange gewechselt',
  'Lager gefettet',
  'Hydraulikfilter gereinigt, Dichtung geprüft und Ventil eingesetzt',
  'Hydraulikfilter gereinigt, Dichtung geprüft und Ventil eingesetzt. Manometer beobachtet',
]
export const ORTE = ['Presse 9', 'Presse 4']
const schritteAus = (text) => saetze(text).map((t) => ({ id: kennung(), text: t, woran: '' }))

// Ein Bestand, in dem Menschen etwas tun. Jede Handlung ist ein Satz Daten und nennt Bausteine nach ihrer Nummer, damit sich ein
// Ablauf nachstellen und kürzen lässt. tue sagt, ob sie gelang. Was die Oberfläche nicht anbietet, gelingt auch hier nicht.
export function spiel(saat = 1, { prueft = true } = {}) {
  const wuerfel = zufall(saat ^ 0x5eed)
  Object.defineProperty(globalThis.crypto, 'getRandomValues', { configurable: true, value: (feld) => { for (const i of feld.keys()) feld[i] = wuerfel() * 256; return feld } })
  const w = welt()
  w.fach2 = w.lege('person', { name: 'Fachverantwortung zwei', rolle: 'mechatroniker', fachverantwortung: true })
  const g = new Gesagtes()
  const s = { w, g, bausteine: [], log: [], verletzt: new Map(), gemessen: {}, prueft }
  let uhr = Date.parse('2026-12-14T08:00:00.000Z')
  const jetzt = () => new Date((uhr += 6e4))
  const B = (id, daten = w.daten) => daten.baustein.get(id)
  const name = (id) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[s.bausteine.indexOf(id)]
  const texte = (daten) => (x, y) => [x, y].map((id) => stand.kern(B(id, daten))).sort().join()
  const wer = (op) => w[op.wer ?? 'fach']
  const verletzung = (nr, text) => { if (!s.verletzt.has(String(nr))) s.verletzt.set(String(nr), { text, log: [...s.log] }) }
  // Jede verlangte Aussage zählt mit. Ein Maßstab, der nie anschlägt, prüft nichts.
  const verlange = (nr, gut, text) => { s.gemessen[nr] = (s.gemessen[nr] ?? 0) + 1; if (!gut) verletzung(nr, text()) }

  // Wie der Speicher: nur geprüfte Sätze, danach eingefroren.
  function schreibe(aenderungen) {
    const danach = wendeAn(w.daten, aenderungen)
    for (const { sammlung, id } of aenderungen) {
      const [fehler] = pruefe(sammlung, danach[sammlung].get(id))
      if (fehler) throw Error(`Das nimmt der Speicher nicht: ${sammlung}, ${fehler.feld} ${fehler.text}`)
      friere(danach[sammlung].get(id))
    }
    w.daten = danach
    return true
  }
  const satz = (sammlung, id, wie) => schreibe([{ sammlung, id, wie }])

  const TATEN = {
    neu({ text, ort, kritisch = false, ...op }) {
      const p = wer(op)
      const a = w.notiz(p, TEXTE[text] ?? text, { wert: ORTE[ort], art: 'handgriff', zeitpunkt: jetzt().toISOString() })
      const vorher = new Set(w.daten.baustein.keys())
      schreibe(runde.starte(w.daten, p, jetzt()))
      const da = [...w.daten.baustein.keys()].filter((id) => !vorher.has(id))
      for (const id of da) schreibe(runde.aendereInhalt(w.daten, id, { ...VOLL, sicherheit: { keine: true, liste: [] }, kritisch, ausloeser: 'Beim Werkzeugwechsel' }, p, jetzt()))
      s.bausteine.push(...da)
      return `${da.map(name).join(' und ')} neu: „${a.text}“ an ${ORTE[ort]}${kritisch ? ', sicherheitskritisch' : ''}`
    },
    // Der Vergleich am Baustein x. Ohne einzeln gilt der Tipp der ganzen Liste, der Rest passt zusammen.
    sagt({ x, y, art, einzeln, wieder, ...op }) {
      if (!g.lebt(x)) return
      const liste = runde.zuVergleichen(B(x), w.daten, jetzt(), wieder ? [y] : []).filter((e) => stand.darfEinordnen(wer(op), { neu: x, alt: e.id }, w.daten) && (!einzeln || e.id === y))
      if (!liste.some((e) => e.id === y)) return
      const antworten = Object.fromEntries(liste.map((e) => [e.id, e.id === y ? art : 'verwandt']))
      schreibe(runde.entscheide(w.daten, wer(op), B(x), liste, antworten, jetzt()))
      for (const e of liste) g.sage(x, e.id, antworten[e.id], texte(w.daten)(x, e.id))
      return `${liste.map((e) => `${name(x)} und ${name(e.id)}: ${antworten[e.id]}`).join(', ')}`
    },
    ordnet({ x, y, art, ...op }) {
      const [v] = zwischen(w.daten, x, y)
      if (x === y || !g.lebt(x) || !g.lebt(y) || !v || !stand.darfEinordnen(wer(op), v, w.daten)) return
      const vorher = stand.gestempelt(v, w.daten)
      satz('verbindung', v.id, (z) => runde.ordneEin(z, art, wer(op), w.daten, jetzt()))
      const nimm = g.sage(x, y, art, texte(w.daten)(x, y))
      // Die Meldung bleibt stehen, und in einem anderen Fenster geht es derweil weiter.
      s.meldung = vorher.bestaetigt && { id: v.id, vorher, seither: w.daten, nimm, paar: `${name(x)} und ${name(y)}` }
      return `${name(x)} und ${name(y)} umgeordnet: ${art}`
    },
    nimmtZurueck() {
      if (!s.meldung) return
      const { id, vorher, seither, nimm, paar } = s.meldung
      satz('verbindung', id, (z) => runde.holeZurueck(z, vorher, seither, w.daten))
      nimm()
      s.meldung = null
      return `${paar}: das Umordnen zurückgeholt`
    },
    // Die eigene Sicherung wieder einlesen. frueher: Die Datei stammt aus einer Fassung, in der Antworten noch keinen Abdruck trugen.
    // Damals galten sie weiter, solange niemand sie änderte.
    liestEin({ frueher }) {
      const datei = Object.fromEntries(SAMMLUNGEN.map((n) => [n, [...w.daten[n].values()]]))
      const ohneAbdruck = ({ kernNeu, kernAlt, ...rest }) => rest
      if (frueher) datei.verbindung = datei.verbindung.map((v) => (stand.einordnung(v, w.daten) ? { ...v, bestaetigt: ohneAbdruck(v.bestaetigt) } : v))
      const text = JSON.stringify({ app: 'freitagsrunde', fassung: 1, erstellt: jetzt().toISOString(), daten: datei })
      const e = lies(text)
      if (!e.ok) throw Error(`Die eigene Sicherung lässt sich nicht einlesen: ${e.fehler.join()}`)
      const anders = SAMMLUNGEN.find((n) => !isDeepStrictEqual([...e.daten[n].values()], JSON.parse(text).daten[n]))
      verlange('Datei', !anders, () => `Nach dem Einlesen ist etwas anders: ${anders}`)
      schreibe(SAMMLUNGEN.flatMap((sammlung) => [...e.daten[sammlung].values()].map((x) => ({ sammlung, id: x.id, wie: () => x }))))
      s.meldung = null
      return `Sicherung eingelesen${frueher ? ', Antworten ohne Abdruck' : ''}`
    },
    // satz fehlt: „Stimmt so“ zu dem, was schon dasteht. dazu: Der neue Satz kommt zum alten.
    klaert({ x, y, satz: neuer, dazu, ...op }) {
      if (x === y || !g.lebt(x) || !g.lebt(y)) return
      const v = zwischen(w.daten, x, y).find((z) => z.bestaetigt?.art === WIDER && !stand.geklaert(z, w.daten))
      if (!v || (!neuer && !v.klaerung)) return
      const text = [(!neuer || dazu) && v.klaerung?.text, neuer].filter(Boolean).join('\n')
      satz('verbindung', v.id, (z) => stand.klaere(z, text, wer(op), w.daten, jetzt()))
      g.klaere(x, y, text.split('\n'), texte(w.daten)(x, y))
      return `${name(x)} und ${name(y)} geklärt: „${text.replace(/\n/g, ' / ')}“`
    },
    legt({ x, ...op }) {
      if (!g.lebt(x)) return
      satz('baustein', x, (b) => stand.legeAb(b, 'Umgebaut', wer(op), w.daten, jetzt()))
      g.abgelegt.add(x)
      return `${name(x)} von Hand abgelegt`
    },
    holt({ x, ...op }) {
      if (g.lebt(x)) return
      satz('baustein', x, (b) => stand.holeHervor(b, wer(op), w.daten))
      g.hole(x)
      return `${name(x)} wieder hervorgeholt`
    },
    aendert({ x, text, dazu, kritisch, ort, wann, ...op }) {
      if (!g.lebt(x)) return
      const werte = (b) => ({
        ...(text !== undefined && { schritte: schritteAus(TEXTE[text] ?? text) }),
        ...(dazu !== undefined && { schritte: [...b.schritte, ...schritteAus(TEXTE[dazu] ?? dazu).filter((n) => !b.schritte.some((z) => z.text === n.text))] }),
        ...(kritisch !== undefined && { kritisch }),
        ...(ort !== undefined && { anker: [{ typ: 'anlage', wert: ORTE[ort] }] }),
        ...(wann !== undefined && { bedingungen: wann }),
      })
      const davor = stand.kern(B(x))
      schreibe(runde.aendereInhalt(w.daten, x, werte, wer(op), jetzt()))
      if (stand.kern(B(x)) === davor) return
      const was = Object.entries({ ausgetauscht: TEXTE[text] ?? text, dazu: TEXTE[dazu] ?? dazu, kritisch, ort: ORTE[ort], wann }).filter(([, z]) => z !== undefined)
      return `${name(x)} geändert, ${was.map(([k, z]) => `${k}: ${z}`).join(', ')}`
    },
    karte({ x, ...op }) {
      if (!g.lebt(x)) return
      const { satz: k } = karteAus(B(x), w.daten, { person: wer(op), weg: 'app', jetzt: jetzt() })
      satz('karte', k.id, () => k)
      schreibe(nimmAn({ karte: k.id, stand: k.stand, ...JA, zeit: jetzt().toISOString() }, w.daten).aenderungen)
      return `Karte zu ${name(x)}, alles ja`
    },
    gibtFrei({ x, ...op }) {
      if (!g.lebt(x)) return
      satz('baustein', x, (b) => stand.gibFrei(b, w[op.wer ?? 'fach2'], w.daten, jetzt()))
      return `${name(x)} freigegeben`
    },
    loest({ x, nr }) {
      const a = B(x).aufnahmen[nr] && w.daten.aufnahme.get(B(x).aufnahmen[nr])
      if (!g.lebt(x) || B(x).aufnahmen.length < 2 || !a) return
      schreibe(runde.loese(w.daten, B(x), a, jetzt()))
      return `Aus ${name(x)} die Aufnahme „${a.text}“ herausgelöst`
    },
    // Der jüngere geht im älteren auf, gleich wer an der Verbindung vorn steht.
    fuehrt({ x, y }) {
      const v = zwischen(w.daten, x, y).find((z) => stand.einordnung(z, w.daten) === 'gleich')
      if (x === y || !v || !g.lebt(x) || !g.lebt(y)) return
      const [alt, neu] = [x, y].sort((a, b) => s.bausteine.indexOf(a) - s.bausteine.indexOf(b))
      const vor = w.daten
      const { aenderungen } = runde.fuehreZusammen(B(v.alt), B(v.neu), vor, jetzt())
      const dialog = s.prueft && dialogZu(w, v, w.fach)
      schreibe(aenderungen)
      const dritte = s.bausteine.filter((id) => id !== alt && id !== neu)
      g.fuehre(alt, neu, dritte, texte(vor), texte(w.daten))
      s.log.push(`${name(neu)} in ${name(alt)} zusammengeführt`)
      s.gemerkt = { vor, nach: w.daten, alt, neu, dritte }
      if (s.prueft) nachDemZusammenfuehren(s.gemerkt, dialog)
      s.log.pop()
      return `${name(neu)} in ${name(alt)} zusammengeführt`
    },
  }

  // Wer vorher gesperrt war, wegen wem, und ob er es noch ist. d zählt, als wäre er hervorgeholt, er kann ja zurückkommen.
  function nieFreier({ vor, nach, alt, neu, dritte }) {
    const neuerText = stand.kern(B(alt, vor)) !== stand.kern(B(alt, nach))
    for (const d of dritte) {
      const zu = (daten, x, y) => sperren(daten, x, y).length > 0
      const [altVor, neuVor, dVor] = [zu(vor, alt, d), zu(vor, neu, d), zu(vor, d, alt) || zu(vor, d, neu)]
      if (!altVor && !neuVor && !dVor) continue
      // Hat jemand genau die beiden Texte verglichen, die jetzt dastehen, hat dieser Mensch den Weg frei gemacht.
      if (g.ohne(d, () => g.antwort(alt, d, texte(nach)(alt, d)))) continue
      if (altVor) verlange(3, zu(nach, alt, d), () => `${name(alt)} war wegen ${name(d)} gesperrt und ist es nicht mehr`)
      if (neuVor && neuerText) verlange(3, zu(nach, alt, d), () => `${name(neu)} war wegen ${name(d)} gesperrt und bringt neuen Text mit, der gemeinsame ${name(alt)} ist wegen ${name(d)} frei`)
      if (dVor) verlange(3, zu(nach, d, alt), () => `${name(d)} war wegen ${zu(vor, d, alt) ? name(alt) : name(neu)} gesperrt und ist es nicht mehr`)
    }
  }
  // Alles, was an b zu sehen ist und nichts mit ohne zu tun hat.
  function bild(daten, b, ohne) {
    const x = B(b, daten)
    return {
      Text: stand.kern(x), Status: stand.bewerte(x, daten).status, Freigabe: x.freigabe, Stand: standVon(x, daten), Klärungen: klaerungenVon(x, daten), Antworten: zaehlende(daten, x),
      ...Object.fromEntries(s.bausteine.filter((d) => d !== b && d !== ohne).map((d) => [`Verhältnis zu ${name(d)}`, [stand.fassung(`${b} ${d}`, daten), ...sperren(daten, b, d).map((o) => o.text)]])),
      Vergleichsliste: runde.zuVergleichen(x, daten).filter((e) => e.id !== ohne).map((e) => [name(e.id), e.dran, e.verdacht]),
    }
  }
  const verbindungen = (daten, ohne) => new Map([...daten.verbindung.values()].filter((v) => paar(v.neu, v.alt) !== ohne)
    // Ein Vorschlag steht nur da, solange niemand geantwortet hat.
    .map((v) => [`${name(v.neu)}-${name(v.alt)}`, { antwort: v.bestaetigt, klaerung: v.klaerung, beide: v.beide ?? false, ...(!v.bestaetigt && { vorschlag: v.vorschlag }) }]))

  function nachDemZusammenfuehren(z, dialog) {
    const { vor, nach, alt, neu, dritte } = z
    nieFreier(z)
    const zurueck = wendeAn(nach, [{ sammlung: 'baustein', id: neu, wie: (b) => stand.holeHervor(b, w.fach, nach) }])
    const [so, danach] = [vor, zurueck].map((daten) => bild(daten, neu, alt))
    const anders = Object.keys(so).find((k) => !isDeepStrictEqual(so[k], danach[k]))
    verlange(4, !anders, () => `Gleich wieder hervorgeholt ist ${name(neu)} anders. ${anders}: erst ${JSON.stringify(so[anders])}, danach ${JSON.stringify(danach[anders])}`)
    for (const d of dritte) {
      const [a, b, c] = [vor, nach, zurueck].map((daten) => standVon(B(d, daten), daten) + zaehlende(daten, B(d, daten)))
      verlange(5, a === b && a === c, () => `Der Stand von ${name(d)} oder die Zahl seiner Antworten ist ${a === b ? 'nach dem Hervorholen' : 'nach dem Zusammenführen'} anders`)
    }
    // Wer aufgeht, behält nur, was auch der gemeinsame hat.
    for (const id of [alt, neu, ...dritte]) {
      const [davor, nun] = [B(id, vor), B(id === neu ? alt : id, nach)]
      const ohneFreigabe = frei(vor, davor) && !frei(nach, nun)
      if (davor.ruht || !(ohneFreigabe || zaehlende(nach, nun) < zaehlende(vor, davor))) continue
      const genannt = dialog.replace(/Das käme zu „.*?“ dazu:/, '').replace(/Er heißt danach „.*?“\./, '')
      verlange(8, genannt.includes(`„${davor.titel}“`), () => `${name(id)} verliert ${ohneFreigabe ? 'die Freigabe' : 'zählende Antworten'}, der Dialog sagt nur: ${dialog}`)
    }
    let noch = zurueck
    const [v] = zwischen(noch, alt, neu)
    if (stand.einordnung(v, noch) !== 'gleich') noch = wendeAn(noch, [{ sammlung: 'verbindung', id: v.id, wie: (x) => runde.ordneEin(x, 'gleich', w.fach, noch, jetzt()) }])
    let zweimal
    try { zweimal = wendeAn(noch, runde.fuehreZusammen(B(alt, noch), B(neu, noch), noch, jetzt()).aenderungen) } catch (e) { if (!e.eigen) throw e; return }
    const [einmal, wieder] = [nach, zweimal].map((daten) => verbindungen(daten, paar(alt, neu)))
    const ungleich = [...new Set([...einmal.keys(), ...wieder.keys()])].filter((k) => !isDeepStrictEqual(einmal.get(k), wieder.get(k)))
    verlange(6, !ungleich.length, () => `Nach dem zweiten Mal ist ${ungleich[0]} anders, erst ${JSON.stringify(einmal.get(ungleich[0]))}, dann ${JSON.stringify(wieder.get(ungleich[0]))}`)
  }

  function nachJedemSchritt() {
    const d = w.daten
    const je = Map.groupBy(d.verbindung.values(), (v) => paar(v.neu, v.alt))
    verlange(1, je.size === d.verbindung.size, () => { const [v, ...rest] = [...je.values()].find((l) => l.length > 1); return `Zwischen ${name(v.neu)} und ${name(v.alt)} stehen ${rest.length + 1} Verbindungen` })
    for (const a of g.aussagen) {
      if (a.art !== WIDER || g.ueberholt(a, 'anders', 'geklärt')) continue
      const [x, y] = g.traegerVon(a)
      if (x === y || !g.lebt(x) || !g.lebt(y) || g.saetzeZu(a, texte(d)(x, y)).length) continue
      const falsch = [[x, y], [y, x]].flatMap(([b, z]) => [!streitet(d, b, z) && `an ${name(b)} steht er nicht`, frei(d, B(b)) && `${name(b)} ist kuratiert`, stand.darfFreigeben(w.fach2, B(b), d).ok && `${name(b)} darf freigegeben werden`]).filter(Boolean)
      verlange(2, !falsch.length, () => `Zwischen ${name(a.u)} und ${name(a.v)} hat jemand „Widerspricht sich“ gesagt, es gehört jetzt zu ${name(x)} und ${name(y)}, aber ${falsch.join(', ')}`)
    }
    for (const b of s.bausteine) {
      const ist = stand.ziel(B(b), d).id
      if (!g.lebt(b)) verlange(7, ist === g.traeger(b), () => `${name(b)} führt zu ${name(ist)} statt zu ${name(g.traeger(b))}`)
      else if (ist !== b) verletzung(7, `${name(b)} ist gar nicht abgelegt und führt zu ${name(ist)}`)
    }
    for (const x of s.bausteine.filter((b) => g.lebt(b))) {
      const fragen = stand.bewerte(B(x), d).kriterien.widerspruchsfrei.offen.filter((o) => o.wer === 'erfasser' && o.wohin.sammlung === 'verbindung')
      if (fragen.length) {
        const liste = runde.zuVergleichen(B(x), d).map((e) => e.id)
        verlange('Liste', fragen.every(({ wohin: { id } }) => liste.some((y) => [d.verbindung.get(id).neu, d.verbindung.get(id).alt].includes(y))), () => `${name(x)} ist gesperrt, in seiner Liste fehlt die Frage: ${fragen.map((o) => o.text).join(' ')}`)
      }
      const karte = klaerungenVon(B(x), d).flatMap((t) => t.split('\n'))
      const andere = s.bausteine.filter((y) => y !== x && !g.worin.has(y))
      for (const k of g.klaerungen) {
        if (!g.traegerVon(k).includes(x) || new Set(g.traegerVon(k)).size < 2 || g.ueberholt(k, 'ersetzt', 'anders', 'verzichtbar')) continue
        const fehlt = k.zeilen.find((z) => !karte.includes(z))
        verlange(9, !fehlt, () => `„${fehlt}“ (zu ${name(k.u)} und ${name(k.v)}) steht nicht mehr an ${name(x)}`)
      }
      for (const z of karte) verlange(9, g.klaerungen.some((k) => k.zeilen.includes(z) && andere.some((y) => k.darf.has(paar(x, y)))), () => `An ${name(x)} steht „${z}“, das hat dort niemand geschrieben`)
    }
  }

  // op nennt Bausteine nach ihrer Nummer. Eine Panne ist immer ein Fund, eine Ablehnung nie.
  s.tue = (op) => {
    const mit = { ...op }
    for (const k of ['x', 'y']) if (typeof op[k] === 'number') { mit[k] = s.bausteine[op[k]]; if (!mit[k]) return false }
    const davor = w.daten
    s.abgelehnt = 'Das bietet die Oberfläche gerade nicht an.'
    try {
      const zeile = TATEN[op.tat](mit)
      if (!zeile) return false
      s.log.push(zeile)
      if (s.prueft) nachJedemSchritt()
      return true
    } catch (e) {
      w.daten = davor
      if (e.eigen) { s.abgelehnt = e.message; return false }
      s.log.push(`${op.tat} ${JSON.stringify(op)}`)
      verletzung('Panne', e.stack.split('\n').slice(0, 3).join(' '))
      return false
    }
  }
  // Seite und Karte müssen dieselben Sätze zeigen. Eine Seite zu zeichnen dauert, deshalb nur am Ende eines Ablaufs.
  s.schluss = () => {
    for (const x of s.bausteine.filter((b) => g.lebt(b))) {
      const [seite, karte] = [seiteVon(w, B(x), w.fach).saetze, klaerungenVon(B(x), w.daten)].map((l) => l.join('\n').split('\n').sort().join(' / '))
      verlange('Blatt', seite === karte, () => `Auf der Seite von ${name(x)} steht „${seite}“, auf der Karte „${karte}“`)
    }
  }
  s.name = name
  return s
}

// Was als Nächstes geschieht. Gewählt wird unter dem, was gerade geht, sonst liefe fast alles in eine Ablehnung.
const GEWICHT = { sagt: 18, ordnet: 10, klaert: 14, fuehrt: 20, holt: 13, legt: 5, aendert: 9, neu: 5, karte: 5, gibtFrei: 24, loest: 5, nimmtZurueck: 8, liestEin: 4 }
const REIHE = Object.entries(GEWICHT).flatMap(([tat, n]) => Array(n).fill(tat))
export const HANDLUNGEN = Object.keys(GEWICHT)
function handlung(s, r) {
  const { w, g, bausteine } = s
  const wahl = (l) => l[Math.floor(r() * l.length)]
  const nr = (id) => bausteine.indexOf(id)
  const leben = bausteine.filter((b) => g.lebt(b))
  const tat = leben.length < 3 ? wahl(['neu', 'holt', 'holt']) : wahl(REIHE)
  const art = () => wahl(['gleich', 'gleich', 'gleich', 'verwandt', 'verwandt', WIDER, WIDER])
  const wer = r() < 0.85 ? 'fach' : wahl(['a', 'b', 'c'])
  const x = wahl(leben) ?? bausteine[0]
  const y = wahl(leben.filter((b) => b !== x)) ?? x
  const verbunden = wahl([...w.daten.verbindung.values()].filter((v) => g.lebt(v.neu) && g.lebt(v.alt)))
  switch (tat) {
    case 'neu': return bausteine.length < 7 ? { tat, text: Math.floor(r() * TEXTE.length), ort: r() < 0.7 ? 0 : 1, wer: wahl(['a', 'b', 'c']) } : { tat: 'legt', x: nr(x), wer }
    case 'sagt': {
      // Meist, wonach gerade gefragt ist, manchmal ändert jemand eine Antwort, die noch gilt.
      const wieder = r() < 0.25
      const e = wahl(runde.zuVergleichen(w.daten.baustein.get(x), w.daten))
      return { tat, x: nr(x), y: nr(e && !wieder ? e.id : y), art: art(), einzeln: r() < 0.6, wieder, wer }
    }
    case 'nimmtZurueck': if (s.meldung) return { tat } // Sonst ordnet jemand erst etwas um.
    case 'ordnet': return { tat: 'ordnet', x: nr(verbunden?.neu ?? x), y: nr(verbunden?.alt ?? y), art: r() < 0.1 ? 'keine' : art(), wer }
    case 'klaert': {
      const v = wahl([...w.daten.verbindung.values()].filter((z) => g.lebt(z.neu) && g.lebt(z.alt) && z.bestaetigt?.art === WIDER && !stand.geklaert(z, w.daten)))
      if (!v) return { tat: 'ordnet', x: nr(verbunden?.neu ?? x), y: nr(verbunden?.alt ?? y), art: WIDER, wer }
      const wie = r()
      return { tat, x: nr(v.neu), y: nr(v.alt), ...(wie > 0.3 && { satz: `Weg ${Math.floor(r() * 900) + 100} nur bei kaltem Motor.` }), dazu: wie > 0.8, wer }
    }
    case 'fuehrt': {
      const v = wahl([...w.daten.verbindung.values()].filter((z) => g.lebt(z.neu) && g.lebt(z.alt) && stand.einordnung(z, w.daten) === 'gleich'))
      return v ? { tat, x: nr(v.neu), y: nr(v.alt) } : { tat: 'sagt', x: nr(x), y: nr(y), art: 'gleich', einzeln: true, wieder: true, wer }
    }
    case 'holt': return { tat, x: nr(wahl(bausteine.filter((b) => !g.lebt(b))) ?? x), wer }
    case 'legt': return { tat, x: nr(x), wer }
    case 'liestEin': return { tat, frueher: r() < 0.6 }
    case 'aendert': return { tat, x: nr(x), ...wahl([{ text: Math.floor(r() * TEXTE.length) }, { dazu: Math.floor(r() * TEXTE.length) }, { kritisch: r() < 0.5 }, { ort: r() < 0.5 ? 0 : 1 }, { wann: r() < 0.5 ? 'Nur bei kalter Matrize' : '' }]), wer: wahl(['a', 'b', 'c']) }
    case 'karte': return { tat, x: nr(x), wer: 'buero' }
    case 'gibtFrei': {
      const bereit = wahl(leben.filter((b) => stand.darfFreigeben(w.fach2, w.daten.baustein.get(b), w.daten).ok))
      if (bereit) return { tat, x: nr(bereit) }
      // Sonst räumt jemand weg, was der Freigabe von x noch im Weg steht.
      const [weg] = stand.bewerte(w.daten.baustein.get(x), w.daten).kriterien.widerspruchsfrei.offen
      const v = w.daten.verbindung.get(weg?.wohin.id)
      const andere = nr(weg?.vergleich?.[0] ?? (v?.neu === x ? v.alt : v?.neu))
      return !weg ? { tat: 'karte', x: nr(x), wer: 'buero' } : weg.wer === 'fach' ? { tat: 'klaert', x: nr(x), y: andere, satz: `Weg ${Math.floor(r() * 900) + 100} nur bei Guss.`, wer: 'fach' } : { tat: 'sagt', x: nr(x), y: andere, art: 'verwandt', wer: 'fach' }
    }
    case 'loest': { const v = wahl(leben.filter((b) => w.daten.baustein.get(b).aufnahmen.length > 1)) ?? x; return { tat, x: nr(v), nr: Math.floor(r() * w.daten.baustein.get(v).aufnahmen.length) } }
  }
}

const spieleNach = (saat, ops, optionen) => { const s = spiel(saat, optionen); for (const op of ops) s.tue(op); s.schluss(); return s }
// Lässt weg, was für dieselbe Verletzung nicht gebraucht wird.
function kuerze(saat, ops, nr) {
  for (let weiter = true; weiter;) {
    weiter = false
    for (let i = ops.length - 1; i >= 0; i--) {
      const ohne = ops.toSpliced(i, 1)
      if (!spieleNach(saat, ohne).verletzt.has(nr)) continue
      ops = ohne
      weiter = true
    }
  }
  return ops
}

// Viele Abläufe hintereinander. Der Startwert eines Ablaufs ist start plus seine Nummer, damit läuft jeder auch allein.
export function laufe({ start, anzahl, laenge }) {
  const zahl = { ablaeufe: 0, versuche: 0, gelungen: Object.fromEntries(HANDLUNGEN.map((h) => [h, 0])), gemessen: {}, freigegeben: 0 }
  const funde = new Map()
  for (let saat = start; saat < start + anzahl; saat++) {
    const r = zufall(saat)
    const s = spiel(saat)
    const ops = []
    const tue = (op) => { ops.push(op); return s.tue(op) }
    // Jeder zweite Bestand beginnt mit freigegebenen Bausteinen, mancher mit ähnlichen Texten an zwei Ankern. Dort stehen dann
    // Vorschläge offen.
    const mitFreigabe = saat % 2 === 0
    const aehnlich = r() < 0.4
    for (let i = 0; i < 3 + (r() < 0.4 ? 1 : 0); i++) {
      tue({ tat: 'neu', ...(aehnlich ? { text: r() < 0.5 ? 4 : 5, ort: i % 2 } : { text: r() < 0.7 ? i : Math.floor(r() * TEXTE.length), ort: r() < 0.7 ? 0 : 1 }), wer: 'abc'[i % 3] })
      if (mitFreigabe) for (let y = 0; y < i; y++) tue({ tat: 'sagt', x: i, y, art: r() < 0.5 ? 'verwandt' : 'gleich', einzeln: true })
    }
    if (mitFreigabe) for (const v of [...s.w.daten.verbindung.values()].filter((z) => !z.bestaetigt)) tue({ tat: 'ordnet', x: s.bausteine.indexOf(v.neu), y: s.bausteine.indexOf(v.alt), art: 'verwandt' })
    if (mitFreigabe) for (let x = 0; x < s.bausteine.length; x++) { tue({ tat: 'karte', x, wer: 'buero' }); tue({ tat: 'gibtFrei', x }) }
    zahl.freigegeben += s.bausteine.filter((b) => frei(s.w.daten, s.w.daten.baustein.get(b))).length
    // Gezählt wird nur, was hier gelingt, nicht der Aufbau davor.
    for (let i = 0; i < laenge; i++) { const op = handlung(s, r); zahl.versuche++; if (tue(op)) zahl.gelungen[op.tat]++ }
    s.schluss()
    zahl.ablaeufe++
    for (const [k, n] of Object.entries(s.gemessen)) zahl.gemessen[k] = (zahl.gemessen[k] ?? 0) + n
    for (const [nr, { log }] of s.verletzt) {
      const f = funde.get(nr) ?? { ablaeufe: 0, laenge: Infinity }
      f.ablaeufe++
      if (log.length < f.laenge) Object.assign(f, { saat, ops: [...ops], laenge: log.length })
      funde.set(nr, f)
    }
  }
  for (const [nr, f] of funde) {
    const { log, text } = spieleNach(f.saat, kuerze(f.saat, f.ops, nr)).verletzt.get(nr)
    f.text = `in ${f.ablaeufe} von ${anzahl} Abläufen, der kürzeste gehört zu Startwert ${f.saat}:\n${log.map((l, i) => `  ${i + 1}. ${l}`).join('\n')}\n  => ${text}`
  }
  return { ...zahl, funde }
}
