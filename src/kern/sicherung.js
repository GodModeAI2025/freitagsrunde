import { FELDER, SAMMLUNGEN, leer, pruefe } from './typen.js'
import { bewerte } from './stand.js'
import { eineJePaar } from './runde.js'

const KENNUNG = 'freitagsrunde'
const FASSUNG = 1
const GROESSE = 300e6
const MENGE = 50000

function zuBase64(bytes) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(s)
}

const alsText = (satz) => { try { return JSON.stringify(satz, (_, w) => (typeof w === 'bigint' ? String(w) : w)) } catch { return String(satz) } }

// unlesbar: Einträge, mit denen die App nichts anfangen kann. Sie reisen als Text mit, damit nichts verloren geht.
export async function packe(daten, jetzt = new Date(), unlesbar = []) {
  const inhalt = {}
  for (const name of SAMMLUNGEN) inhalt[name] = [...daten[name].values()]
  inhalt.ton = await Promise.all(inhalt.ton.map(async (t) => ({ ...t, blob: zuBase64(new Uint8Array(await t.blob.arrayBuffer())) })))
  return JSON.stringify({ app: KENNUNG, fassung: FASSUNG, erstellt: jetzt.toISOString(), daten: inhalt, ...(unlesbar.length && { unlesbar: unlesbar.map(({ sammlung, grund, satz }) => ({ sammlung, grund, text: alsText(satz) })) }) })
}

const WORT = { person: ['Person', 'Personen'], aufnahme: ['Aufnahme', 'Aufnahmen'], ton: ['Tonnotiz', 'Tonnotizen'], baustein: ['Baustein', 'Bausteine'], verbindung: ['Verbindung', 'Verbindungen'], karte: ['Karte', 'Karten'], runde: ['Runde', 'Runden'] }
const FORT = Symbol('verweist ins Leere')
function ohneLeere(art, wert, da) {
  if (wert === null || wert === undefined) return wert
  if (art.typ === 'verweis') return art.lose || da(art.auf, wert) ? wert : art.leer ? null : FORT
  if (art.typ === 'liste') { const l = wert.map((w) => ohneLeere(art.von, w, da)); return l.every((w, i) => w === wert[i]) ? wert : l.filter((w) => w !== FORT) }
  if (art.typ !== 'objekt') return wert
  const paare = Object.entries(wert).map(([n, w]) => [n, art.felder[n] ? ohneLeere(art.felder[n], w, da) : w])
  if (paare.some(([, w]) => w === FORT)) return art.leer ? null : FORT
  return paare.every(([n, w]) => w === wert[n]) ? wert : Object.fromEntries(paare)
}

// Fehlt ein Eintrag, zeigen andere ins Leere. Daran bräche jede Ansicht ab, und die Sicherung ließe sich nicht mehr einlesen.
// worauf: nur Verweise auf diese Sammlungen prüfen.
export function heile(daten, worauf = SAMMLUNGEN) {
  let heil = daten
  const fort = {}
  for (let weiter = true; weiter;) {
    weiter = false
    const stand = heil
    const da = (sammlung, id) => !worauf.includes(sammlung) || stand[sammlung].has(id)
    for (const name of SAMMLUNGEN) for (const [id, satz] of stand[name]) {
      const neu = ohneLeere({ typ: 'objekt', felder: FELDER[name] }, satz, da)
      if (neu === satz) continue
      if (heil[name] === stand[name]) heil = { ...heil, [name]: new Map(stand[name]) }
      weiter = true
      if (neu !== FORT) heil[name].set(id, neu)
      else { heil[name].delete(id); fort[name] = (fort[name] ?? 0) + 1 }
    }
  }
  const teile = SAMMLUNGEN.filter((n) => fort[n]).map((n) => `${fort[n]} ${WORT[n][fort[n] === 1 ? 0 : 1]}`)
  return { daten: heil, hinweise: heil === daten ? [] : [`Verweise auf Fehlendes sind in der Sicherung geleert.${teile.length ? ` Es fehlen dort deshalb auch: ${teile.join(', ')}.` : ''}`] }
}

// Sammelt alle Verweise nach der Feldliste, damit kein neues Feld vergessen werden kann.
function verweise(art, wert, feld = '') {
  if (wert === null || wert === undefined) return []
  if (art.typ === 'verweis') return [{ auf: art.auf, id: wert, lose: art.lose, feld }]
  if (art.typ === 'liste') return wert.flatMap((w) => verweise(art.von, w, feld))
  if (art.typ === 'objekt') return Object.entries(art.felder).flatMap(([name, a]) => verweise(a, wert[name], feld ? `${feld}.${name}` : name))
  return []
}

// Führt „aufgegangen in“ irgendwo zu sich selbst zurück? Die App schreibt das nie, eine fremde Datei könnte es enthalten.
function imKreis({ baustein }) {
  const geprueft = new Set()
  for (const b of baustein.values()) {
    const weg = new Set()
    for (let id = b.id; id && !geprueft.has(id); id = baustein.get(id)?.ruht?.in) {
      if (weg.has(id)) return true
      weg.add(id)
    }
    for (const id of weg) geprueft.add(id)
  }
  return false
}
const nein = (...fehler) => ({ ok: false, fehler, daten: null, zahlen: {}, hinweise: [] })
const istObjekt = (x) => typeof x === 'object' && x !== null && !Array.isArray(x)

export function lies(text) {
  if (text.length > GROESSE) return nein('Die Datei ist größer als 300 MB.')
  let roh
  try { roh = JSON.parse(text) } catch { return nein('Die Datei ist keine lesbare Sicherung.') }
  if (!istObjekt(roh) || roh.app !== KENNUNG) return nein('Die Datei stammt nicht aus der Freitagsrunde.')
  if (roh.fassung !== FASSUNG) return nein('Die Sicherung stammt aus einer anderen Fassung der App.')
  const fremd = Object.keys(roh).find((k) => !['app', 'fassung', 'erstellt', 'daten', 'unlesbar'].includes(k))
  if (fremd || !istObjekt(roh.daten) || Object.keys(roh.daten).some((k) => !SAMMLUNGEN.includes(k))) return nein('Die Sicherung enthält unbekannte Teile.')

  const fehler = []
  let daten = leer()
  for (const name of SAMMLUNGEN) {
    const saetze = roh.daten[name]
    if (!Array.isArray(saetze) || saetze.length > MENGE) return nein(`In der Sicherung fehlt „${name}“ oder ist viel zu groß.`)
    saetze.forEach((satz, i) => {
      if (name === 'ton' && typeof satz?.blob === 'string') {
        // Der Typ wird später abgespielt. Nur echte Tonformate, sonst könnte eine Datei Seiteninhalt einschleusen.
        if (!/^audio\/[\w.+-]+(?:; ?codecs="?[\w.,+-]+"?)?$/.test(satz.typ)) { fehler.push(`ton ${i + 1}: typ ist kein Tonformat`); return }
        try { satz = { ...satz, blob: new Blob([Uint8Array.from(atob(satz.blob), (z) => z.charCodeAt(0))], { type: satz.typ }) } } catch { /* die Prüfung meldet es */ }
      }
      const f = pruefe(name, satz)
      if (f.length) fehler.push(`${name} ${i + 1}: ${f[0].feld} ${f[0].text}`)
      else if (daten[name].has(satz.id)) fehler.push(`${name} ${i + 1}: kommt doppelt vor`)
      else daten[name].set(satz.id, satz)
    })
  }
  if (fehler.length) return nein(...fehler.slice(0, 10))

  for (const name of SAMMLUNGEN) for (const satz of daten[name].values()) {
    for (const v of verweise({ typ: 'objekt', felder: FELDER[name] }, satz)) {
      if (!v.lose && !daten[v.auf].has(v.id)) fehler.push(`${name}: ${v.feld} verweist auf etwas, das in der Datei fehlt`)
    }
    if (name === 'baustein' && satz.aufnahmen.some((id) => daten.aufnahme.has(id) && !satz.erfasser.includes(daten.aufnahme.get(id).person))) fehler.push('baustein: Wer eine der Aufnahmen gemacht hat, fehlt unter denen, die ihn festgehalten haben')
    if (name === 'verbindung' && satz.neu === satz.alt) fehler.push('verbindung: Ein Baustein ist mit sich selbst verbunden')
  }
  if (imKreis(daten)) fehler.push('baustein: Einer ist in sich selbst aufgegangen')
  if (fehler.length) return nein(...new Set(fehler.slice(0, 10)))
  // Ältere Fassungen haben zu einem Paar manchmal mehrere Verbindungen geführt. Fragen, die auf eine davon zeigten, verlieren den Bezug.
  daten = heile({ ...daten, verbindung: eineJePaar(daten) }, ['verbindung']).daten
  if ([...daten.verbindung.values()].some((v) => pruefe('verbindung', v).length)) return nein('verbindung: Zu einem Paar stehen mehrere Klärungen in der Datei, zusammen sind sie zu lang')

  // Eine Freigabe aus der Datei wird nachgerechnet, nicht geglaubt.
  const hinweise = []
  const offen = [...daten.baustein.values()].filter((b) => b.freigabe && !b.ruht && bewerte(b, daten).status !== 'kuratiert').length
  if (offen) hinweise.push(offen === 1 ? 'Ein Baustein trägt eine Freigabe, die nicht mehr gilt. Er steht wieder in Klärung.' : `${offen} Bausteine tragen eine Freigabe, die nicht mehr gilt. Sie stehen wieder in Klärung.`)
  if (Array.isArray(roh.unlesbar) && roh.unlesbar.length) hinweise.push(`${roh.unlesbar.length === 1 ? 'Einen Eintrag' : roh.unlesbar.length + ' Einträge'} konnte die App schon beim Sichern nicht lesen. Der Rohtext steht in der Datei, übernommen wird er nicht.`)
  return { ok: true, fehler: [], daten, zahlen: Object.fromEntries(SAMMLUNGEN.map((n) => [n, daten[n].size])), hinweise }
}
