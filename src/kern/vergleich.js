import { neu as neuerSatz } from './typen.js'
import { aehnlich, amSelbenAnker, begriffe, werte, wortgleich } from './worte.js'
import { NEIN_WORTE, ankerText, bedingung, inhalt, istTatwort, quelleVon } from './entwurf.js'
import { sagtDasselbe, streit as streitIm } from './aussage.js'

export { abweichung } from './aussage.js'

const voll = (b) => inhalt(b).map((i) => i.text).join('\n')
const zeilen = (text) => text.split('\n').filter(Boolean)
const dinge = (text) => begriffe(text).filter((x) => !istTatwort(x.wort.toLowerCase()) && !/^(?:rein|raus|drauf|dran)$/i.test(x.wort))

const ZUERST = /(?<!\p{L})(?:zu(?:aller)?erst|als (?:erstes|allererstes)|erst ?mal|immer erst)(?!\p{L})|^erst(?! (?:nach|seit|ab|wenn|gestern|heute|um|am|im|bei|beim|mit|dann|wieder|recht|später|vor|zum|kurz|als))(?!\p{L})/iu
const DANACH = /[,;]\s+|\s+(?=(?:und )?(?:dann|danach)\s)/iu
const VERNEINT = new RegExp(`(?<!\\p{L})(?:${NEIN_WORTE}|falsch|bringt|umsonst|vergeblich)(?!\\p{L})`, 'iu')
export const GEMESSEN = /(?<!\p{L})(?:gemessen|zeigt\p{L}*|angezeigt|anzeige|steht|stand|lag|liegt|gefallen|gestiegen|statt|nur noch|war|waren|hatte|ist|sind|runter auf|hoch auf)(?!\p{L})/iu
export const ersterSchritt = (b) => b.schritte.find((s) => ZUERST.test(s.text) && !VERNEINT.test(s.text)) ?? null

const beideAnker = (neu, alt) => `${ankerText(neu)} ${ankerText(alt)}`

// Der eine fängt mit der Steuerung an, der andere mit dem Bypass. Nennt nur einer ein Fehlerbild, fragt der Azubi erst
// danach, und der Vergleich läuft dann noch einmal.
function andererAnfang(neu, alt) {
  const [en, ea] = [ersterSchritt(neu), ersterSchritt(alt)]
  if (!en || !ea) return []
  const anker = beideAnker(neu, alt)
  const lage = aehnlich(neu.ausloeser, alt.ausloeser, null, anker)
  const selbesBild = lage.wert >= 0.4 && lage.gemeinsam.length >= 2
  if (!selbesBild && (neu.ausloeser.trim() || alt.ausloeser.trim())) return []
  const [x, y] = [en, ea].map((s) => dinge(s.text.split(DANACH).find((t) => ZUERST.test(t)).replace(ZUERST, '')).map((d) => d.wort).join(' '))
  if (!x || !y || aehnlich(x, y).gemeinsam.length) return []
  return [{ zeichen: `Anderer erster Schritt${selbesBild ? ' beim selben Fehlerbild' : ''}`, neu: { feld: 'schritte', text: en.text }, alt: { feld: 'schritte', text: ea.text }, woerter: lage.gemeinsam, sicher: selbesBild, anfang: true }]
}

// Alles, worin sich zwei Bausteine nicht einig sind, Sicheres zuerst. Der Anker spielt hier keine Rolle: Auch 80 Nm an V4 und
// 60 Nm an V5 gehören nicht untereinander in einen Baustein.
export const streit = (neu, alt) => [...andererAnfang(neu, alt), ...streitIm(neu, alt, beideAnker(neu, alt))].sort((a, b) => b.sicher - a.sicher)

// „Gleich“ behauptet die App nur, wenn jeder Text Wort für Wort und an derselben Stelle auch drüben steht. Alles andere
// entscheidet ein Mensch.
function istGleich(neu, alt) {
  const [n, a] = [inhalt(neu), inhalt(alt)]
  return neu.schritte.length > 0 && n.length === a.length && n.every((i, k) => i.feld === a[k].feld && wortgleich(i.text, a[k].text))
}

const RANG = ['widerspricht', 'praezisiert', 'gleich', 'ergaenzt', 'verwandt']
const FEHLT = { hilfsmittel: 'Hilfsmittel, das dort nicht steht', sicherheit: 'Sicherheitshinweis, der dort nicht steht', schritte: 'Schritt, der dort nicht steht', stolperstellen: 'Stolperstelle, die dort nicht steht' }

function vergleichePaar(neu, alt, texte) {
  const anker = beideAnker(neu, alt)
  const gleichDort = amSelbenAnker(neu, alt)
  const gesamt = aehnlich(voll(neu), voll(alt), texte, anker)
  const paare = inhalt(neu).map((n) => {
    let beste = { wert: 0, gemeinsam: [], alt: null }
    for (const a of inhalt(alt)) {
      const v = aehnlich(n.text, a.text, texte, anker)
      if (v.wert > beste.wert) beste = { ...v, alt: a.text }
    }
    return { ...n, ...beste }
  })
  const bestes = [...paare].sort((a, b) => b.gemeinsam.length * b.wert - a.gemeinsam.length * a.wert)[0]
  const beleg = (zeichen, n, a, woerter, feld) => ({ zeichen: zeichen.slice(0, 200), neu: n, alt: a, woerter: woerter.slice(0, 20).map((w) => w.slice(0, 80)), quelle: quelleVon(neu, feld, n)?.art === 'aufnahme' ? quelleVon(neu, feld, n).id : null })
  const grund = bestes?.alt ? [beleg(gleichDort ? 'Gleicher Anker, gleiche Wörter' : 'Ähnlich, aber an anderer Stelle', bestes.text, bestes.alt, bestes.gemeinsam, bestes.feld)] : []

  // Woanders: nur ein Hinweis auf Verwandtes, und nur wenn wirklich viel übereinstimmt.
  if (!gleichDort) return grund.length && gesamt.wert >= 0.45 && gesamt.gemeinsam.length >= 3 ? { art: 'verwandt', staerke: gesamt.wert, belege: grund } : null

  const lage = aehnlich(neu.ausloeser, alt.ausloeser, texte, anker)
  const thema = (gesamt.gemeinsam.length >= 2 && gesamt.wert >= 0.25) || (lage.wert >= 0.5 && lage.gemeinsam.length >= 2)
  const nurNeu = zeilen(neu.bedingungen).map((z) => ({ z, teil: bedingung(z) })).filter(({ teil }) => teil && !aehnlich(teil, voll(alt), null).gemeinsam.length && !werte(teil).some((w) => werte(voll(alt)).some((v) => v.einheit === w.einheit && v.von === w.von)))
  const strittig = streit(neu, alt)
  const staerke = 1 + gesamt.wert
  // Eine genannte Einschränkung erklärt einen anderen Anfang. Einen anderen Wert oder eine andere Richtung erklärt sie nicht.
  if (nurNeu.length && thema && strittig.every((s) => s.anfang)) {
    const satz = inhalt(neu).find((i) => i.feld !== 'bedingungen' && i.text.includes(nurNeu[0].teil)) ?? { feld: 'bedingungen', text: nurNeu[0].z }
    const p = paare.find((x) => x.text === satz.text && x.alt) ?? bestes
    return { art: 'praezisiert', staerke, belege: [beleg(`Gilt mit Einschränkung: ${nurNeu[0].teil}`, satz.text, p.alt ?? '', p.gemeinsam, satz.feld), ...grund] }
  }
  if (strittig.length) {
    const sicher = strittig[0].sicher && !(strittig[0].anfang && zeilen(alt.bedingungen).some(bedingung))
    return { art: 'widerspricht', ...(sicher ? {} : { unsicher: true }), staerke, belege: [...strittig.slice(0, 3).map((s) => beleg(s.zeichen, s.neu.text, s.alt.text, s.woerter, s.neu.feld)), ...grund] }
  }
  if (istGleich(neu, alt)) return { art: 'gleich', staerke, belege: grund }
  if (!thema) return null
  const fremd = paare.filter((p) => p.wert < 0.35 && !p.woran && FEHLT[p.feld] && !inhalt(alt).some((a) => sagtDasselbe(p.text, a.text)))
  if (fremd.length) {
    const stuecke = [...fremd].sort((a, b) => Object.keys(FEHLT).indexOf(a.feld) - Object.keys(FEHLT).indexOf(b.feld)).slice(0, 3)
    return { art: 'ergaenzt', staerke, belege: [...stuecke.map((p) => beleg(FEHLT[p.feld], p.text, '', [], p.feld)), ...grund] }
  }
  return { art: 'verwandt', staerke, belege: grund }
}

// Höchstens drei Verbindungen je Baustein, Widersprüche kommen immer alle mit.
export function vergleiche(baustein, bestand, jetzt = new Date()) {
  const andere = [...(bestand.values?.() ?? bestand)].filter((b) => b.id !== baustein.id && !b.ruht)
  const texte = andere.map(voll)
  const zeit = jetzt.toISOString()
  return andere.map((alt) => ({ alt, ...vergleichePaar(baustein, alt, texte) }))
    .filter((v) => v.art)
    .sort((a, b) => RANG.indexOf(a.art) - RANG.indexOf(b.art) || b.staerke - a.staerke)
    .filter((v, i) => v.art === 'widerspricht' || i < 3)
    .map((v) => neuerSatz('verbindung', { neu: baustein.id, alt: v.alt.id, vorschlag: { art: v.art, ...(v.unsicher && { unsicher: true }), belege: v.belege }, erstellt: zeit, geaendert: zeit }))
}
