const falte = (wort) => wort.toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u')
  .replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/(?<![aeq])ue/g, 'u')

const FUELL = new Set(`
der die das den dem des ein eine einen einem einer eines kein keine keinen keinem keiner
ich du er sie es wir ihr mich mir dich dir ihn ihm uns euch sich man mein meine meinen dein deine deinen sein seine seinen unser unsere ihre ihren ihrem ihrer wer was wen wem wo wie warum
und oder aber doch denn weil dass daß ob wenn als also so da damit dabei daran darauf davon dafür dazu danach dann dort hier davor darin drin dran drauf drunter drüber
in im ins an am ans auf aufs aus bei beim bis durch für gegen mit nach ohne seit über um unter von vom vor zu zum zur zwischen ab hinter neben wegen statt trotz
ist sind war waren wird werden wurde wurden worden bin bist sei gewesen hat habe hab haben hatte hatten gehabt kann können konnte muss müssen musste soll sollen sollte will wollen wollte darf dürfen mag geht ging gehen gegangen gibt gab macht machen gemacht mach tut tun getan lassen lässt ließ kommt kam kommen gekommen steht stand liegt lag bleibt blieb
nicht nie niemals nichts nix net ned nur noch schon mal wieder immer oft meist meistens manchmal auch sehr ganz etwas einfach gleich halt eben eigentlich erst zuerst erstmal vorher nachher später sonst weiter weg mehr viel wenig alle alles allem jeder jede jedes jeden jedem andere anderen anderer andere selbst selber genau ungefähr etwa circa ca bitte ja nein ok
heute gestern vorgestern morgen montag dienstag mittwoch donnerstag freitag samstag sonntag uhr früh abend mittag nachmittag vormittag
isch ischt hob ham mer des dia dr de n nen ner nem m s z b bzw usw etc evtl ggf inkl max min nr pro je per
dieser diese dieses diesen diesem solche solcher welche welcher selbe selben gleichen gleiche
`.trim().split(/\s+/).map(falte))

const VORSILBEN = '(?:aus|ab|an|auf|ein|nach|vor|zu|weg|los|fest|um|durch|mit|hoch|runter|raus|rein|frei|bereit|zurück|zuruck|weiter)'
const STARK = { zog: 'zieh', nomm: 'nehm', schloss: 'schliess', hob: 'heb', schrieb: 'schreib', ruf: 'ruf', bog: 'bieg', trieb: 'treib', schob: 'schieb', bracht: 'bring', riss: 'reiss', schnitt: 'schneid', sproch: 'sprech', fund: 'find', worf: 'werf', broch: 'brech', bund: 'bind', drung: 'dring' }
const KEIN_PARTIZIP = /^ge(rat|wind|trieb|haus|lenk|stell|blas|wicht|sund|ruch|fahr|schoss|bau|land|lander|frier|bot|biet|nerat)/

export function stamm(wort) {
  const w = falte(wort)
  if (/\d/.test(w)) return w
  const p = KEIN_PARTIZIP.test(w) ? null : w.match(new RegExp(`^(${VORSILBEN})?ge(\\p{L}{3,}?)(?:et|t|en)$`, 'u'))
  if (p) return (p[1] ?? '') + (STARK[p[2]] ?? p[2])
  let s = w
  for (const ende of ['ern', 'en', 'er', 'em', 'es', 'e', 'n', 's']) {
    if (ende === 's' && /[sai]s$/.test(s)) break // Bypass, Gas, Basis
    if (s.endsWith(ende) && s.length - ende.length >= 3) { s = s.slice(0, -ende.length); break }
  }
  return s
}

const EINHEITEN = [
  [/^(?:mbar)$/i, 'bar', 0.001], [/^bar$/i, 'bar', 1], [/^nm$/i, 'Nm', 1], [/^kn$/i, 'kN', 1],
  [/^µm$/, 'mm', 0.001], [/^mm$/i, 'mm', 1], [/^cm$/i, 'mm', 10], [/^(?:m|meter)$/, 'mm', 1000], [/^km$/i, 'mm', 1e6],
  [/^(?:°c|° c|grad|°)$/i, 'Grad', 1], [/^mv$/i, 'V', 0.001], [/^(?:v|volt)$/i, 'V', 1], [/^kv$/i, 'V', 1000],
  [/^ma$/i, 'A', 0.001], [/^(?:A|Ampere|ampere)$/, 'A', 1], [/^khz$/i, 'Hz', 1000], [/^hz$/i, 'Hz', 1],
  [/^kw$/i, 'W', 1000], [/^(?:W|watt)$/i, 'W', 1], [/^l\/min$/i, 'l/min', 1], [/^m(?:³|3)\/h$/i, 'm³/h', 1], [/^ml$/i, 'l', 0.001], [/^(?:l|liter)$/i, 'l', 1],
  [/^(?:%|prozent)$/i, '%', 1], [/^(?:s|sek|sekunden?)$/i, 'min', 1 / 60], [/^(?:min|minuten?)$/i, 'min', 1], [/^(?:h|std|stunden?)$/i, 'min', 60],
  [/^(?:werk|arbeits)tage?n?$/i, 'Werktage', 1], [/^tage?n?$/i, 'Tage', 1], [/^wochen?$/i, 'Tage', 7],
  [/^monate?n?$/i, 'Monate', 1], [/^jahre?n?$/i, 'Monate', 12], [/^(?:stück|stk)$/i, 'Stück', 1],
  [/^kg$/i, 'kg', 1], [/^g$/, 'kg', 0.001], [/^t$/, 'kg', 1000], [/^kohm$|^kω$/i, 'Ohm', 1000], [/^(?:ohm|ω)$/i, 'Ohm', 1], [/^u\/min$/i, 'U/min', 1], [/^(?:€|euro)$/i, 'Euro', 1],
]
const ZAHL = '\\d+(?:[.,]\\d+)?'
const EINHEIT = 'mbar|bar|Nm|kN|µm|mm|cm|km|m³/h|m3/h|ml|meter|m|°\\s?C|Grad|°|mV|kV|Volt|V|mA|Ampere|A|kHz|Hz|kW|Watt|W|l/min|Liter|l|%|Prozent|Sekunden?|sek|s|Minuten?|min|Stunden?|Std|h|Werktage?n?|Arbeitstage?n?|Tage?n?|Wochen?|Monate?n?|Jahre?n?|Stück|Stk|kg|g|t|kOhm|kΩ|Ohm|Ω|U/min|Euro|€'
const MIT_EINHEIT = new RegExp(`(?<![\\p{L}\\d.,:/])(${ZAHL})(?:\\s*(?:-|–|bis)\\s*(${ZAHL}))?\\s*(${EINHEIT})(?![\\p{L}\\d/])`, 'giu')

// Werte mit Einheit, in Grundeinheiten umgerechnet: [{text, von, bis, einheit, stelle}]
export function werte(text) {
  return [...text.matchAll(MIT_EINHEIT)].flatMap((m) => {
    const zeile = EINHEITEN.find(([muster]) => muster.test(m[3].replace(/\s/g, ' ')))
    if (!zeile) return []
    const zahl = (z) => Math.round(parseFloat(z.replace(',', '.')) * zeile[2] * 1e6) / 1e6
    return [{ text: m[0], von: zahl(m[1]), bis: zahl(m[2] ?? m[1]), einheit: zeile[1], stelle: m.index }]
  })
}

// Der Abgleich fragt dieselben Wörter tausendfach an, der Wortschatz bleibt klein. null heißt: zählt nicht.
const bekannt = new Map()
function deute(wort) {
  if (!bekannt.has(wort)) bekannt.set(wort, FUELL.has(falte(wort)) || /^\d$/.test(wort) || (wort.length < 2 && !/\d/.test(wort)) ? null : stamm(wort.replace(/-/g, '')))
  return bekannt.get(wort)
}

export function begriffe(text) {
  const rest = text.replace(MIT_EINHEIT, ' ').replace(/\d{1,2}[:.]\d\d(?!\d)(?:\s*Uhr)?/gi, ' ').replace(/(?<![\p{L}\d])(\p{L}) (\d{1,4})(?!\d)/gu, '$1$2')
  const gefunden = new Map()
  for (const [wort] of rest.matchAll(/[\p{L}\d]+(?:-[\p{L}\d]+)*/gu)) {
    const s = deute(wort)
    if (s !== null && !gefunden.has(s)) gefunden.set(s, wort)
  }
  return [...gefunden].map(([s, wort]) => ({ wort, stamm: s }))
}

function dreier(s) {
  const d = new Set()
  const t = ` ${s} `
  for (let i = 0; i < t.length - 2; i++) d.add(t.slice(i, i + 3))
  return d
}

// 1 bei gleichem Stamm, darunter für zusammengesetzte Wörter und Tippfehler. Kennzeichen mit Ziffern passen nur genau.
export function passt(a, b) {
  if (a === b) return 1
  if (/\d/.test(a + b)) return 0
  const [kurz, lang] = a.length < b.length ? [a, b] : [b, a]
  if (kurz.length >= 4 && lang.length - kurz.length >= 3 && (lang.endsWith(kurz) || lang.startsWith(kurz))) return 0.75
  if (kurz.length < 5 || a[0] !== b[0]) return 0
  const x = dreier(a)
  const y = dreier(b)
  const wert = (2 * [...x].filter((d) => y.has(d)).length) / (x.size + y.size)
  return wert >= 0.65 ? wert : 0
}

const haeufigkeiten = new WeakMap()
function gewichte(bestand) {
  if (!bestand?.length) return () => 1
  let zahl = haeufigkeiten.get(bestand)
  if (!zahl) {
    zahl = new Map()
    for (const text of bestand) for (const { stamm: s } of begriffe(text)) zahl.set(s, (zahl.get(s) ?? 0) + 1)
    haeufigkeiten.set(bestand, zahl)
  }
  // Bei wenigen Texten ist noch jedes Wort häufig. Bis zwanzig wird so gerechnet, als gäbe es schon mehr.
  const n = Math.max(bestand.length, 20) + 1
  return (s) => 0.3 + Math.log(n / ((zahl.get(s) ?? 0) + 1)) / Math.log(n)
}

// ohne: Text, dessen Wörter nicht zählen, etwa der gemeinsame Anker.
export function aehnlich(a, b, bestand, ohne = '') {
  const gewicht = gewichte(bestand)
  const raus = new Set(begriffe(ohne).map((x) => x.stamm))
  let [eins, zwei] = [begriffe(a), begriffe(b)].map((l) => l.filter((x) => !raus.has(x.stamm)))
  const summe = (l) => l.reduce((s, x) => s + gewicht(x.stamm), 0)
  if (!eins.length || !zwei.length) return { wert: 0, gemeinsam: [] }
  let treffer = 0
  const gemeinsam = []
  const frei = new Set(zwei)
  for (const x of eins) {
    let beste = 0
    let partner = null
    for (const y of frei) {
      const p = passt(x.stamm, y.stamm)
      if (p > beste) [beste, partner] = [p, y]
    }
    if (!partner) continue
    frei.delete(partner)
    treffer += beste * Math.min(gewicht(x.stamm), gewicht(partner.stamm))
    gemeinsam.push(x.wort)
  }
  const [wa, wb] = [summe(eins), summe(zwei)]
  return { wert: Math.min(1, (treffer / Math.min(wa, wb) + (2 * treffer) / (wa + wb)) / 2), gemeinsam }
}

const MONAT = '(?:Jan|Feb|März|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez)'
const KUERZEL = /(?:^|[\s(])(?:ca|z|b|bzw|evtl|ggf|inkl|max|min|mind|nr|std|sek|tel|abt|pos|art|vgl|fa|dr|hr|fr|sog|ungef|gem|lt|zw|str|d|h|u|a|o|s|i|bj|vers|temp|allg|ausf|usw|etc)\.$/i

// Wörtliche Teile des Textes. Zeilen, Strichpunkte und Pfeile trennen immer, Punkte nicht nach Abkürzungen und Zahlen.
export function saetze(text) {
  const teile = []
  for (const zeile of text.split(/\n|;|\s*(?:->|=>|→)\s*|\s+[-–—]\s+(?!\d)|\s*(?:^|\n)[-*•]\s+/u)) {
    let anfang = 0
    for (const m of zeile.matchAll(/[.!?]+(?=\s)/g)) {
      const ende = m.index + m[0].length
      const bisher = zeile.slice(anfang, ende)
      const danach = zeile.slice(ende).trimStart()
      if (m[0] === '.' && KUERZEL.test(bisher) && !(/(?:usw|etc)\.$/i.test(bisher) && /^\p{Lu}/u.test(danach))) continue
      if (/(?<!\d)\d{1,2}\.$/.test(bisher) && (/^\p{Ll}/u.test(danach) || new RegExp('^' + MONAT).test(danach))) continue
      teile.push(bisher)
      anfang = ende
    }
    teile.push(zeile.slice(anfang))
  }
  return teile.flatMap(stuecke).map((t) => t.replace(/^[\s\-–•*,]+(?!\d)/, '').replace(/[\s.,:]+$/, '').trim()).filter((t) => /[\p{L}\d]/u.test(t))
}
// Beim Diktieren fehlen die Punkte. Kein Feld nimmt einen Satz über 1000 Zeichen, geteilt wird an der Wortgrenze davor.
const stuecke = (satz) => satz.match(/[^]{1,1000}(?!\S)|[^]{1,999}(?![\udc00-\udfff])/g) ?? []

// Bei jeder Bewertung wird jeder Anker mit jedem verglichen, es gibt aber nur wenige verschiedene.
const zerlegt = new Map()
function ankerTeile(wert) {
  if (!zerlegt.has(wert)) {
    const ganz = falte(wert.normalize()).trim()
    const teile = (text) => new Set(text.match(/\p{L}+\d[\p{L}\d]*|\p{L}+|\d[\d\p{L}]*/gu)?.map((t) => t.replace(/^0+(?=\d)/, '')) ?? [])
    const eng = ganz.replace(/(?<![\p{L}\d])(\p{L}{1,2})[\s_/-]+(?=\d)/gu, '$1')
    // „Presse9“ und „Presse Nr. 9“ sind „Presse 9“.
    zerlegt.set(wert, { ganz, eng: teile(eng), weit: teile(eng.replace(/(?<!\p{L})(?:nr|nummer)[.\s]*(?=\d)/gu, '').replace(/(\p{L}{3})(?=\d)/gu, '$1 ')) })
  }
  return zerlegt.get(wert)
}

// „B3“ und „Pumpe B3“ sind dasselbe, „Pumpe B3“ und „Pumpe B4“ nie.
export function gleicherAnker(a, b) {
  const [x, y] = [ankerTeile(a), ankerTeile(b)]
  if (x.ganz && x.ganz === y.ganz) return true
  if (x.weit.size && x.weit.size === y.weit.size && [...x.weit].every((t) => y.weit.has(t))) return true
  let [klein, gross] = [x.eng, y.eng]
  if (klein.size > gross.size) [klein, gross] = [gross, klein]
  if (!klein.size) return false
  for (const t of klein) if (!gross.has(t)) return false
  const mehr = [...gross].filter((t) => !klein.has(t))
  return !mehr.length || ([...klein].some((t) => /\p{L}\d/u.test(t)) && !mehr.some((t) => /\d/.test(t)))
}

export const amSelbenAnker = (x, y) => x.anker.some((a) => y.anker.some((b) => gleicherAnker(a.wert, b.wert)))

// Wort für Wort gleich, auch in der Reihenfolge. Geglättet werden nur Leerzeichen, der Punkt am Ende und ein großer
// Anfangsbuchstabe. Mitten im Wort und nach einer Zahl zählt er: 1 MOhm ist nicht 1 mOhm. Kommas und Zeilen bleiben:
// „Nicht, abschalten“ ist etwas anderes als „nicht abschalten“.
const glatt = (text) => text.normalize().replace(/[^\S\n]+/g, ' ').trim().replace(/[.!\s]+$/, '').replace(/(?<![\p{L}\d]|\d )\p{Lu}(?=\p{Ll}*(?!\p{L}))/gu, (z) => z.toLowerCase())
export const wortgleich = (a, b) => glatt(a) === glatt(b)
