import { ARTEN, kennung } from './typen.js'
import { aehnlich, begriffe, werte } from './worte.js'
import { bei, gegenstand, jemand, tat, uhrzeit, wann } from './sprache.js'
import { gefahren } from './hinweise.js'
import { inhalt, istTat, quelleVon } from './entwurf.js'
import { GEMESSEN, ersterSchritt } from './vergleich.js'
import { groessen } from './aussage.js'

const HOECHSTENS = 3

const SCHUTZ = {
  spannung: 'Wie stellst du vorher sicher, dass da keine Spannung mehr drauf ist?',
  gas: 'Wie prüfst du vorher, ob Gas in der Luft ist?',
  hoehe: 'Wie sicherst du dich dort oben?',
  enge: 'Was muss geklärt sein, bevor da jemand hineingeht?',
  last: 'Wie sicherst du die Last?',
  druck: 'Wie machst du die Stelle vorher drucklos?',
  heiss: 'Wie schützt du dich vor der Hitze?',
  rotierend: 'Wie sorgst du dafür, dass dabei nichts anläuft?',
  bewegung: 'Wie sorgst du dafür, dass sich dabei nichts von selbst bewegt?',
  chemie: 'Welchen Schutz trägst du dabei?',
}

const WIE_WEITER = {
  stoerung: 'Was machst du dann als Erstes?', hindernis: 'Wie bist du damit umgegangen?', rueckfrage: 'Was antwortest du darauf?', sonderfall: 'Wie gehst du damit um?',
  schnittstelle: 'Wen sprichst du darauf an, und was brauchst du von dort?', erwartung: 'Wie stellst du dich darauf ein?', besonderheit: 'Wie stellst du dich darauf ein?',
  hilfsmittel: 'Wobei nimmst du das, und was machst du damit?', sicherheit: 'Bei welcher Arbeit kommt das vor, und wie gehst du dann vor?', montagefalle: 'Wie gehst du vor, damit das nicht passiert?', entscheidung: 'Was hast du stattdessen gemacht?',
}

const WORAN = {
  handgriff: 'Wann steht das an?', hilfsmittel: 'Wann steht das an?', montagefalle: 'Wann steht das an?', loesung: 'Was war vorher das Problem?', entscheidung: 'Was gab den Ausschlag?',
  sicherheit: 'Bei welcher Arbeit kommt das vor?', grenzwert: 'Wobei brauchst du diesen Wert?',
}

// Allgemeine Fragen nach der Grenze eines Wegs: [Feld, Frage].
const GRENZE = {
  stoerung: ['schritte', 'Wenn es danach immer noch so ist, was machst du dann?'], loesung: ['schritte', 'Wenn das nicht hilft, was machst du dann?'],
  hindernis: ['schritte', 'Was machst du beim nächsten Mal anders?'], entscheidung: ['bedingungen', 'Wann hättest du anders entschieden?'],
}
const NEU_HIER = {
  technik: ['Was macht jemand, der neu ist, bei diesem Schritt leicht falsch?', 'Worauf würdest du jemanden hinweisen, der das zum ersten Mal macht?'],
  buero: ['Was übersieht jemand, der neu ist, dabei leicht?', 'Was müsste jemand wissen, der dich dabei vertritt?'],
}
const EINGRIFF = /(?:tausch|wechsel|gelöst|lösen|geöffnet|öffnen|ausgebaut|ausbauen|abgeschraubt|abschrauben|gereinigt|reinigen|gewischt|nachgestellt|nachgezogen|ausgerichtet|eingestellt|gespannt|gefahren)/i
const OEFFNET = /(?:tausch|wechsel|gelöst|lösen|geöffnet|öffnen|ausgebaut|ausbauen|abgeschraubt|abschrauben|gereinigt|reinigen|entlüft)/i

const BEDENKE = [
  [/frost|minus|kält|hitze|winter|sommer|regen|nässe|schnee|glätte|null|grad|°/i, 'Ab wann ist es für dich so weit?'],
  [/baujahr|bj|fassung|version|firmware|stand|baureihe|serie/i, 'Was machst du bei den anderen?'],
  [/./, 'Was machst du, wenn das nicht zutrifft?'],
]

const spaeter = (zeitwort) => zeitwort.replace('Heute', 'zu heute').replace(/^Am (\p{Lu}\p{Ll}+tag|Mittwoch)/u, 'zum $1').replace(/^Am /, 'zum ').replace(/^Im /, 'zum ')

function streuwert(text) {
  let h = 0
  for (const z of text) h = (h * 31 + z.codePointAt(0)) >>> 0
  return h
}

export const gekuerzt = (text, laenge) => (text.length > laenge ? text.slice(0, laenge).replace(/\s+\S*$/, '').replace(/[.,;:\s]+$/, '') + ' …' : text.replace(/[.,;\s]+$/, ''))

// Der Satz, der sagt, worauf sich die Frage bezieht: Tag, Anker und der wirkliche Schritt.
// schon: Der Satz stand in diesem Gespräch bereits ganz da, dann reicht sein Anfang.
function aufhaenger({ aufnahme, satz, anker }, gefragt, daten, jetzt, stelle, schon = false) {
  const tag = wann(aufnahme.zeitpunkt, jetzt)
  const ort = anker ? ` ${bei(anker)}` : ''
  const eigen = aufnahme.person === gefragt
  const wer = eigen ? 'hast du' : `hat ${jemand(daten.person.get(aufnahme.person)?.rolle)}`
  const t = tat(satz)
  // Ein einzelnes Wort wie „tauschen“ sagt zu wenig, dann steht die ganze Notiz da.
  const zitat = gekuerzt(satz.split(/\s+/).length < 3 && aufnahme.text.includes(satz) ? aufnahme.text.trim().replace(/\s+/g, ' ') : satz, schon ? 60 : 300)
  // Steht der Anker schon im Satz, würde er sonst doppelt genannt.
  const doppelt = t && anker && begriffe(anker.wert).some((x) => begriffe(t).some((y) => y.stamm === x.stamm))
  if (stelle > 0 && eigen) {
    const vorn = `${stelle === 1 ? 'Noch' : 'Und noch'} ${spaeter(tag)}${ort}`
    return t && !doppelt ? `${vorn}, als du ${t} hast:` : `${vorn}: „${zitat}“.`
  }
  if (t && !doppelt) return `${tag} ${wer}${ort} ${t}.`
  return `${tag} ${wer}${ort} notiert: „${zitat}“.`
}

function damals(alt, satz, feld, gefragt, daten, jetzt, wie) {
  const q = quelleVon(alt, feld, satz)
  const aufnahme = q?.art === 'aufnahme' ? daten.aufnahme.get(q.id) : null
  const person = aufnahme?.person ?? alt.erfasser[0]
  const wer = person === gefragt ? 'hast du' : `hat ${jemand(daten.person.get(person)?.rolle ?? alt.rolle)}`
  const erste = alt.aufnahmen.map((id) => daten.aufnahme.get(id)?.zeitpunkt).filter(Boolean).sort()[0]
  const zeit = wann(aufnahme?.zeitpunkt ?? erste ?? alt.erstellt, jetzt)
  if (satz === null) return `${zeit} ${wer} das schon fast genauso beschrieben.`
  const t = tat(satz)
  return t ? `${zeit} ${wer} ${wie} ${t}.` : `${zeit} ${wer} dazu notiert: „${gekuerzt(satz, 300)}“.`
}

export function fragen(baustein, verbindungen, daten) {
  const b = baustein
  const gestellt = new Set(b.gespraech.map((g) => g.schluessel))
  const gefragt = b.erfasser[0]
  const jetzt = new Date(b.erstellt)
  const aufnahmen = b.aufnahmen.map((id) => daten.aufnahme.get(id)).filter(Boolean)
  const eigene = [...aufnahmen.filter((a) => a.person === gefragt), ...aufnahmen.filter((a) => a.person !== gefragt)]
  if (!eigene.length) return []
  const ankerVon = (a) => a.anker[0] ?? b.anker[0] ?? null
  const technisch = !['innendienst', 'aussendienst'].includes(b.rolle)
  const liste = []

  // Woher stammt der Satz? Lieber die eigene Aufnahme als die von jemand anderem.
  const bezugVon = (feld, text, schritt = null, verbindung = null) => {
    const quellen = b.herkunft[feld].filter((h) => h.text === text)
    const aufnahme = eigene.find((a) => quellen.some((q) => q.id === a.id)) ?? eigene[0]
    return { aufnahme, satz: text, anker: ankerVon(aufnahme), schritt, verbindung }
  }
  const dazu = (rang, schluessel, feld, bezug, frage, vor = '') => { if (bezug && !gestellt.has(schluessel)) liste.push({ rang, schluessel, feld, bezug, frage, vor }) }

  const stumm = aufnahmen.every((a) => !a.text.trim()) && !inhalt(b).length
  if (stumm) {
    const a = eigene[0]
    const art = ARTEN.find((x) => x.id === a.art).titel
    const ort = ankerVon(a) ? ` ${bei(ankerVon(a))}` : ''
    const wer = `${wann(a.zeitpunkt, jetzt)} um ${uhrzeit(a.zeitpunkt)} ${a.person === gefragt ? 'hast du' : 'hat jemand'}${ort}`
    const frage = a.ton ? `${wer} etwas zu „${art}“ aufgesprochen. Worum ging es?` : `${wer} „${art}“ getippt. Was war da?`
    return gestellt.has('notiz') ? [] : [eintrag({ schluessel: 'notiz', feld: 'notiz', bezug: { aufnahme: a, satz: '', anker: ankerVon(a), schritt: null, verbindung: null } }, frage)]
  }

  const alle = inhalt(b)
  const erster = ersterSchritt(b) ?? b.schritte[0] ?? null
  const tragend = erster ? bezugVon('schritte', erster.text, erster.id) : alle[0] && bezugVon(alle[0].feld, alle[0].text)
  const art = eigene[0].art
  const mehrere = erster && werte(erster.text).length > 1
  const nurWert = erster && !istTat(erster.text) && werte(erster.text)[0]

  if (!b.anker.length) dazu(0, 'anker', 'anker', tragend, technisch ? 'An welcher Anlage oder an welchem Ort war das?' : 'Zu welchem Vorgang oder zu wem gehört das?')

  for (const v of verbindungen.values?.() ?? verbindungen) {
    if (v.neu !== b.id) continue
    const alt = daten.baustein.get(v.alt)
    const beleg = v.vorschlag.belege[0]
    const einordnung = v.bestaetigt?.art ?? v.vorschlag.art
    if (!alt || !beleg) continue
    const fund = alle.find((i) => i.text === beleg.neu)
    if (!fund) continue
    const bezug = bezugVon(fund.feld, fund.text, fund.schritt ?? null, v.id)
    const eigen = alt.erfasser.includes(gefragt)
    if (einordnung === 'gleich') {
      dazu(1, `gleich:${v.id}`, 'bedingungen', bezug, eigen ? 'Was war diesmal anders?' : 'Was machst du anders?', damals(alt, null, '', gefragt, daten, jetzt))
    } else if (einordnung === 'widerspricht') {
      // Unsicher heißt: Das Einordnen selbst ist die Frage.
      if (v.vorschlag.unsicher && !v.bestaetigt) continue
      const fundAlt = inhalt(alt).find((i) => i.text === beleg.alt)
      if (!fundAlt) continue
      const zitat = damals(alt, beleg.alt, fundAlt.feld, gefragt, daten, jetzt, /Fehlerbild$/.test(beleg.zeichen) ? 'beim selben Fehlerbild' : 'dort')
      const frage = /^Anderer erster/.test(beleg.zeichen) ? (eigen ? 'Wann nimmst du welchen Weg?' : 'Wann ist dein Weg der bessere?') : /^Anderer Wert/.test(beleg.zeichen) ? 'Welcher Wert gilt wann?' : 'Wovon hängt ab, was richtig ist?'
      dazu(1, `widerspruch:${v.id}`, 'bedingungen', bezug, frage, zitat)
    } else if (einordnung === 'praezisiert') {
      const teil = beleg.zeichen.replace(/^[^:]*: /, '')
      dazu(4, `bedingung:${v.id}`, 'bedingungen', bezug, `Von „${teil.charAt(0).toLowerCase() + teil.slice(1)}“ war bisher keine Rede. ${BEDENKE.find(([m]) => m.test(teil))[1]}`)
    } else if (einordnung === 'ergaenzt' && fund.feld === 'hilfsmittel') {
      const satz = b.schritte.find((s) => s.text.includes(fund.text))
      dazu(4, `hilfsmittel:${v.id}`, 'hilfsmittel', satz ? bezugVon('schritte', satz.text, satz.id, v.id) : bezug, `${satz ? `„${fund.text}“` : 'Das'} stand dazu bisher nirgends. Was nimmst du, wenn das gerade fehlt?`)
    } else if (einordnung === 'ergaenzt' && fund.feld === 'schritte' && alt.schritte.length && !aehnlich(fund.text, alt.schritte[0].text).gemeinsam.length) {
      // Teilen sich beide Schritte ein Wort, ist es oft derselbe in anderen Worten. Dann wäre „beides“ Unsinn.
      dazu(4, `schritt:${v.id}`, 'bedingungen', bezug, 'Wann braucht es beides?', damals(alt, alt.schritte[0].text, 'schritte', gefragt, daten, jetzt, 'dort'))
    }
  }

  // Nach dem Schutz wird bei dem Schritt gefragt, der eingreift, nicht beim Hinsehen davor.
  if (technisch && b.schritte.length && !nurWert && !b.sicherheit.keine && !b.sicherheit.liste.length) {
    // Der Anker zählt nicht mit: An „Presse 9“ bekäme sonst jede Notiz dieselbe Frage.
    const gefahr = gefahren(alle.map((i) => i.text).join('\n'), technisch)[0]
    const eingriff = b.schritte.find((s) => EINGRIFF.test(s.text)) ?? erster
    // Wer nur nachsieht, muss nichts drucklos machen.
    if (gefahr && (gefahr.art !== 'druck' || OEFFNET.test(eingriff.text))) dazu(2, 'sicherheit', 'sicherheit', bezugVon('schritte', eingriff.text, eingriff.id), SCHUTZ[gefahr.art])
  }

  const wertlos = /(?:nix|nichts|net|nicht|wenig) (?:gebracht|geholfen)|umsonst|vergeblich/i.exec(b.stolperstellen)
  if (!b.schritte.length) {
    const satz = wertlos ? alle.find((i) => i.feld === 'stolperstellen' && i.text.includes(wertlos[0])) : null
    dazu(3, 'schritte', 'schritte', satz ? bezugVon('stolperstellen', satz.text) : tragend, satz && technisch ? 'Was hat am Ende geholfen?' : WIE_WEITER[art] ?? 'Wie gehst du dabei vor?')
  } else if (nurWert) {
    // „über 95 Grad schaltet er ab“ sagt schon, ab wann es ernst wird.
    if (GEMESSEN.test(erster.text) && groessen(erster.text).some((z) => z.grenze)) dazu(3, 'normal', 'ausloeser', tragend, 'Welcher Wert ist normal?')
    else if (GEMESSEN.test(erster.text)) dazu(3, 'ernst', 'bedingungen', tragend, 'Ab welchem Wert wird es ernst?')
    else if (!b.ausloeser.trim()) dazu(3, 'ausloeser', 'ausloeser', tragend, mehrere ? 'Wobei brauchst du diese Werte?' : WORAN.grenzwert)
    if (nurWert.einheit === 'Nm') dazu(4, 'wert', 'stolperstellen', tragend, 'Was passiert, wenn man fester anzieht?')
    else dazu(4, 'wert', 'schritte', tragend, GEMESSEN.test(erster.text) ? 'Was machst du, wenn es so weit ist?' : `Was machst du, wenn ${mehrere ? 'einer davon' : 'der Wert'} nicht stimmt?`)
  } else if (!b.ausloeser.trim() && !(art === 'entscheidung' && /(?<!\p{L})(?:weil|denn|wegen|hatten?|waren?)(?!\p{L})/iu.test(erster.text))) dazu(3, 'ausloeser', 'ausloeser', tragend, WORAN[art] ?? (technisch ? 'Woran merkst du, dass das nötig ist?' : 'Woran erkennst du so einen Fall?'))
  else if (technisch && !erster.woran) {
    const ding = gegenstand(erster.text)
    const naechster = b.schritte.filter((s) => s !== erster).map((s) => gegenstand(s.text)).find((g) => g && g !== ding)
    if (ding) dazu(3, `woran:${erster.id}`, 'woran', tragend, naechster ? `Woran merkst du, dass es ${ding} ist und nicht ${naechster}?` : `Woran merkst du, dass es wirklich ${ding} ist?`)
  }

  if (!b.bedingungen.trim()) {
    const mal = alle.map((i) => ({ i, m: i.text.match(/(?<!\p{L})(?:manchmal|meistens|meist|ab und zu|gelegentlich|hin und wieder|oft)(?!\p{L})/iu) })).find((x) => x.m)
    const wert = technisch && !nurWert && b.schritte.map((s) => ({ s, w: werte(s.text).find((w) => !GEMESSEN.test(s.text) && (/^(?:Nm|bar|mm|Grad|kN|l)$/.test(w.einheit) || (w.einheit === 'min' && /wart|lüft|trock|kühl|laufen/i.test(s.text)))) })).find((x) => x.w)
    if (mal) dazu(4, 'bedingung', 'bedingungen', bezugVon(mal.i.feld, mal.i.text, mal.i.schritt ?? null), `Du schreibst „${mal.m[0]}“. Wovon hängt es ab?`)
    else if (wert) dazu(4, 'bedingung', 'bedingungen', bezugVon('schritte', wert.s.text, wert.s.id), `Wann passt „${wert.w.text}“ nicht?`)
    else if (erster) {
      const [feld, frage] = GRENZE[art] ?? (technisch && b.ausloeser.trim() && !['handgriff', 'hilfsmittel', 'montagefalle'].includes(art) ? GRENZE.stoerung : null) ?? ['bedingungen', 'Wann geht das so nicht?']
      dazu(art === 'hindernis' ? 4 : 6, 'grenze', feld, bezugVon('schritte', b.schritte.at(-1).text, b.schritte.at(-1).id), frage)
    }
  }
  if (!b.stolperstellen.trim() && b.schritte.length) {
    const schwer = b.schritte.at(-1)
    dazu(5, 'anfaenger', 'stolperstellen', bezugVon('schritte', schwer.text, schwer.id), NEU_HIER[technisch ? 'technik' : 'buero'][streuwert(schwer.text) % 2])
  }

  const gleich = liste.find((f) => f.schluessel.startsWith('gleich:'))
  // Ist alles schon bekannt, reicht eine Frage. Und zweimal nach der Bedingung zu fragen, klingt nach Verhör.
  const reihe = (gleich ? [gleich] : liste).map((f, i) => ({ ...f, i })).sort((x, y) => x.rang - y.rang || x.i - y.i)
    .filter((f, i, l) => f.feld !== 'bedingungen' || l.findIndex((g) => g.feld === 'bedingungen') === i)
  // Allgemeine Fragen füllen nur auf, damit nicht jeder Baustein nach demselben Muster endet.
  const gezielt = reihe.filter((f) => f.rang < 5).slice(0, HOECHSTENS)
  const allgemein = reihe.filter((f) => f.rang >= 5)
  if (allgemein.length > 1 && streuwert(tragend.satz) % 3 === 0) allgemein.reverse()
  const frei = HOECHSTENS - b.gespraech.length
  const wahl = gezielt.length + b.gespraech.length >= 2 ? gezielt : [...gezielt, ...allgemein.slice(0, 2 - gezielt.length - b.gespraech.length)]
  const zitiert = new Set(b.gespraech.map((g) => g.bezug.satz))
  return wahl.slice(0, Math.max(0, frei)).map((f, n) => {
    const kopf = aufhaenger(f.bezug, gefragt, daten, jetzt, n + b.gespraech.length, zitiert.has(f.bezug.satz))
    zitiert.add(f.bezug.satz)
    return eintrag(f, [kopf, f.vor, f.frage].filter(Boolean).join(' '))
  })
}

const eintrag = ({ schluessel, feld, bezug }, frage) => ({
  id: kennung(), schluessel, frage, umformuliert: '', feld,
  bezug: { aufnahme: bezug.aufnahme.id, satz: bezug.satz, anker: bezug.anker?.wert ?? '', schritt: bezug.schritt, verbindung: bezug.verbindung },
  antwort: '', uebersprungen: false, zeit: null,
})
