// Einzige Stelle, an der Felder, erlaubte Werte und Grenzen stehen. Speicher, Sicherung und Tests lesen von hier.

export const ROLLEN = [
  { id: 'monteur', titel: 'Montage', aus: 'aus der Montage', arten: ['handgriff', 'montagefalle', 'hilfsmittel', 'sicherheit', 'stoerung'], anker: ['anlage', 'standort', 'baugruppe'] },
  { id: 'mechatroniker', titel: 'Mechatronik', aus: 'aus der Mechatronik', arten: ['stoerung', 'entscheidung', 'loesung', 'grenzwert', 'sicherheit'], anker: ['anlage', 'maschinentyp', 'fehlerbild', 'steuerung'] },
  { id: 'innendienst', titel: 'Innendienst', aus: 'aus dem Innendienst', arten: ['sonderfall', 'entscheidung', 'rueckfrage', 'schnittstelle', 'loesung'], anker: ['prozess', 'kunde', 'sonderfall'] },
  { id: 'aussendienst', titel: 'Außendienst', aus: 'aus dem Außendienst', arten: ['besonderheit', 'erwartung', 'hindernis', 'entscheidung', 'loesung'], anker: ['kunde', 'objekt', 'einsatzart'] },
  { id: 'andere', titel: 'Andere Aufgabe', aus: 'aus dem Kollegium', arten: ['handgriff', 'stoerung', 'entscheidung', 'loesung', 'sicherheit'], anker: ['anlage', 'prozess', 'kunde'] },
]

export const ARTEN = [
  { id: 'handgriff', titel: 'Handgriff' },
  { id: 'montagefalle', titel: 'Montagefalle' },
  { id: 'hilfsmittel', titel: 'Hilfsmittel' },
  { id: 'sicherheit', titel: 'Sicherheit' },
  { id: 'stoerung', titel: 'Störung' },
  { id: 'entscheidung', titel: 'Entscheidung' },
  { id: 'loesung', titel: 'Lösung' },
  { id: 'grenzwert', titel: 'Grenzwert' },
  { id: 'sonderfall', titel: 'Sonderfall' },
  { id: 'rueckfrage', titel: 'Rückfrage' },
  { id: 'schnittstelle', titel: 'Schnittstelle' },
  { id: 'besonderheit', titel: 'Besonderheit' },
  { id: 'erwartung', titel: 'Erwartung' },
  { id: 'hindernis', titel: 'Hindernis' },
]

// bei: Rahmen für einen Wert, der nicht ohne Artikel in den Satz passt. frei: jede Rolle darf diesen Anker setzen.
export const ANKER = [
  { id: 'anlage', titel: 'Anlage', bei: 'bei der Anlage' },
  { id: 'standort', titel: 'Standort', bei: 'am Standort' },
  { id: 'baugruppe', titel: 'Baugruppe', bei: 'bei der Baugruppe' },
  { id: 'maschinentyp', titel: 'Maschinentyp', bei: 'beim Maschinentyp' },
  { id: 'fehlerbild', titel: 'Fehlerbild', bei: 'beim Fehlerbild' },
  { id: 'steuerung', titel: 'Steuerung', bei: 'bei der Steuerung' },
  { id: 'prozess', titel: 'Prozess', bei: 'beim Prozess' },
  { id: 'kunde', titel: 'Kunde', bei: 'beim Kunden' },
  { id: 'sonderfall', titel: 'Sonderfall', bei: 'beim Sonderfall' },
  { id: 'objekt', titel: 'Objekt', bei: 'beim Objekt' },
  { id: 'einsatzart', titel: 'Einsatzart', bei: 'bei der Einsatzart' },
  { id: 'ort', titel: 'Ort', bei: 'am Ort', frei: true },
  { id: 'zustand', titel: 'Zustand', bei: 'im Zustand', frei: true },
  { id: 'ritual', titel: 'Ritual', bei: 'beim Ritual', frei: true },
]

export const VERBINDUNGSARTEN = [
  { id: 'gleich', titel: 'Dasselbe' },
  { id: 'ergaenzt', titel: 'Ergänzt' },
  { id: 'praezisiert', titel: 'Präzisiert' },
  { id: 'widerspricht', titel: 'Widerspricht sich' },
  { id: 'verwandt', titel: 'Passt zusammen' },
]

const ids = (liste) => liste.map((e) => e.id)
const text = (max, mehr) => ({ typ: 'text', max, ...mehr })
const eins = (aus, mehr) => ({ typ: 'eins', aus, ...mehr })
const liste = (von, max) => ({ typ: 'liste', von, max })
const objekt = (felder, mehr) => ({ typ: 'objekt', felder, ...mehr })
const verweis = (auf, mehr) => ({ typ: 'verweis', auf, ...mehr })
const id = { typ: 'id' }
const zeit = { typ: 'zeit' }
const jaNein = { typ: 'jaNein' }
const LEER = { leer: true }

const anker = liste(objekt({ typ: eins(ids(ANKER)), wert: text(120, { pflicht: true }) }), 12)
const nennung = objekt({ keine: jaNein, liste: liste(text(1000, { pflicht: true }), 200) })
const quellen = liste(objekt({ art: eins(['aufnahme', 'antwort', 'hand']), id, text: text(2000) }), 600)
const urteil = eins(['ja', 'nein', 'unsicher'])

const GRUND = { id, rev: { typ: 'zahl', min: 0 }, erstellt: zeit, geaendert: zeit }

// lose: Der Satz darf inzwischen gelöscht sein. leer: null ist erlaubt. spaeter: Das Feld kam erst nach der ersten
// Fassung dazu und darf in älteren Sätzen fehlen.
export const FELDER = {
  person: {
    name: text(60, { pflicht: true }),
    rolle: eins(ids(ROLLEN)),
    gebiete: liste(text(120, { pflicht: true }), 60),
    rekorder: jaNein,
    fachverantwortung: jaNein,
    // Wer sie abgibt, behält die Freigaben von vorher.
    fachBis: { ...zeit, leer: true, spaeter: true },
    aktiv: { ...jaNein, ab: true },
  },
  aufnahme: {
    person: verweis('person'),
    art: eins(ids(ARTEN)),
    anker,
    text: text(4000),
    ton: verweis('ton', LEER),
    zeitpunkt: zeit,
    freigabe: eins(['offen', 'freitag', 'privat'], { ab: 'offen' }),
    baustein: verweis('baustein', LEER),
  },
  ton: {
    blob: { typ: 'blob', max: 5e6 },
    typ: text(100),
    dauer: { typ: 'zahl', min: 0, max: 90, bruch: true },
  },
  baustein: {
    titel: text(160, { pflicht: true }),
    rolle: eins(ids(ROLLEN)),
    anker,
    // Doppelt so lang wie eine Notiz, damit eine einzelne immer hineinpasst.
    ausloeser: text(8000),
    schritte: liste(objekt({ id, text: text(1000, { pflicht: true }), woran: text(8000) }), 200),
    hilfsmittel: nennung,
    sicherheit: nennung,
    bedingungen: text(8000),
    stolperstellen: text(8000),
    kritisch: { ...jaNein, leer: true },
    erfasser: liste(verweis('person'), 60),
    // Wer nur durch Ändern oder Zusammenführen unter die Erfasser kam. Ablegen darf er oder sie deshalb nicht.
    bearbeitet: { ...liste(verweis('person'), 60), spaeter: true },
    aufnahmen: liste(verweis('aufnahme', { lose: true }), 200),
    herkunft: objekt({ ausloeser: quellen, schritte: quellen, hilfsmittel: quellen, sicherheit: quellen, bedingungen: quellen, stolperstellen: quellen }),
    gespraech: liste(objekt({
      id,
      schluessel: text(120, { pflicht: true }),
      frage: text(1500, { pflicht: true }),
      umformuliert: text(240),
      feld: eins(['notiz', 'anker', 'ausloeser', 'schritte', 'woran', 'hilfsmittel', 'sicherheit', 'bedingungen', 'stolperstellen']),
      bezug: objekt({ aufnahme: verweis('aufnahme', { lose: true, leer: true }), satz: text(1000), anker: text(120), schritt: { ...id, leer: true }, verbindung: verweis('verbindung', LEER) }),
      antwort: text(4000),
      uebersprungen: jaNein,
      zeit: { ...zeit, leer: true },
    }), 60),
    freigabe: objekt({ stand: text(40, { pflicht: true }), person: verweis('person'), zeit }, LEER),
    // in: der ältere Baustein, in dem dieser aufgegangen ist. Von Hand Abgelegtes hat keinen.
    ruht: objekt({ grund: text(500, { pflicht: true }), zeit, in: verweis('baustein', { leer: true, spaeter: true }) }, LEER),
    // Frühere Fassungen haben Aufnahmen verschiedener Leute still zusammengelegt. Wer hat bestätigt, dass sie zusammengehören?
    gesichtet: objekt({ person: verweis('person'), zeit }, { leer: true, spaeter: true }),
  },
  verbindung: {
    neu: verweis('baustein'),
    alt: verweis('baustein'),
    vorschlag: objekt({
      art: eins(ids(VERBINDUNGSARTEN)),
      // Nur bei „widerspricht“: Vielleicht gelten beide Angaben, jede für ihren Fall.
      unsicher: eins([true], { spaeter: true }),
      belege: liste(objekt({ zeichen: text(200), neu: text(1000), alt: text(1000), woerter: liste(text(80), 20), quelle: verweis('aufnahme', { lose: true, leer: true }) }), 20),
    }),
    // An einem anderen Anker schuldet sonst nur neu eine Antwort. Nach einem Zusammenführen können es beide sein.
    beide: eins([true], { spaeter: true }),
    // „keine“ braucht es, damit ein Mensch einen falschen Vorschlag abweisen kann.
    // kernNeu und kernAlt: die beiden Texte, die dabei zu sehen waren.
    bestaetigt: objekt({ art: eins([...ids(VERBINDUNGSARTEN), 'keine']), person: verweis('person'), zeit, kernNeu: text(40, { spaeter: true }), kernAlt: text(40, { spaeter: true }) }, LEER),
    // Getippt werden höchstens 2000 Zeichen. Nach einem Zusammenführen stehen hier die Sätze mehrerer Klärungen.
    klaerung: objekt({ text: text(20000, { pflicht: true }), person: verweis('person'), zeit, kernNeu: text(40), kernAlt: text(40) }, LEER),
  },
  karte: {
    baustein: verweis('baustein'),
    stand: text(40, { pflicht: true }),
    // Der Inhalt ohne Klärungen. Ein Nein gilt, bis sich dieser ändert.
    kern: text(40, { spaeter: true }),
    person: verweis('person'),
    weg: eins(['app', 'datei', 'nachricht']),
    verschickt: zeit,
    antwort: objekt({
      nachvollziehbar: urteil,
      passt: urteil,
      richtig: urteil,
      erfahrung: eins(['selbst', 'kenne', 'nein']),
      kommentar: text(1000),
      zeit,
      uebertragen: jaNein,
      einwand: objekt({ person: verweis('person'), grund: text(1000, { pflicht: true }), zeit }, LEER),
    }, LEER),
  },
  runde: {
    woche: text(8, { pflicht: true, muster: /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/ }),
    person: verweis('person'),
    begonnen: zeit,
    beendet: { ...zeit, leer: true },
    bausteine: liste(verweis('baustein'), 60),
  },
}

// Was am Baustein Inhalt ist: Nur das steht auf der Karte, nur das ändert den Stand, nur das darf man von Hand ändern.
export const INHALT = ['titel', 'anker', 'ausloeser', 'schritte', 'hilfsmittel', 'sicherheit', 'bedingungen', 'stolperstellen', 'kritisch']

export const SAMMLUNGEN = Object.keys(FELDER)

export const felderVon = (sammlung) => ({ ...GRUND, ...FELDER[sammlung] })

export const leer = () => Object.fromEntries(SAMMLUNGEN.map((s) => [s, new Map()]))

// Ein absichtlicher Einwand des Kerns. Die Ansicht zeigt nur solche Sätze wörtlich, alles andere ist eine Panne.
export const meldung = (text) => Object.assign(new Error(text), { eigen: true })

export const kennung = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')

function vorgabe(art) {
  if ('ab' in art) return art.ab
  if (art.leer) return null
  if (art.typ === 'text') return ''
  if (art.typ === 'liste') return []
  if (art.typ === 'jaNein') return false
  if (art.typ === 'objekt') return Object.fromEntries(Object.entries(art.felder).map(([n, a]) => [n, vorgabe(a)]))
  return undefined
}

// rev 0 heißt: noch nie geschrieben. Hochzählen und geaendert setzen ist Sache des Speichers.
export function neu(sammlung, werte = {}) {
  const jetzt = werte.erstellt ?? new Date().toISOString()
  const satz = { id: kennung(), rev: 0, erstellt: jetzt, geaendert: jetzt }
  for (const [name, art] of Object.entries(FELDER[sammlung])) satz[name] = vorgabe(art)
  Object.assign(satz, werte)
  const fehler = pruefe(sammlung, satz)
  if (fehler.length) throw new Error(`${sammlung}: ${fehler[0].feld} ${fehler[0].text}`)
  return satz
}

export function pruefe(sammlung, satz) {
  const fehler = []
  if (!Object.hasOwn(FELDER, sammlung)) return [{ feld: sammlung, text: 'ist keine bekannte Sammlung' }]
  pruefeWert({ typ: 'objekt', felder: felderVon(sammlung) }, satz, '', fehler)
  return fehler
}

// Für Meldungen: „schritte[0].text“ sagt niemandem etwas.
const NAMEN = { name: 'Name', gebiete: 'Kennt sich aus mit', text: 'Notiz', titel: 'Titel', anker: 'Anker', ausloeser: 'Woran man es erkennt', schritte: 'Schritte', hilfsmittel: 'Hilfsmittel', sicherheit: 'Sicherheit', bedingungen: 'Wann es gilt', stolperstellen: 'Was leicht falsch läuft', kritisch: 'Einstufung', gespraech: 'Gespräch', antwort: 'Antwort', klaerung: 'Klärung' }
export function klartext({ feld, text }) {
  const [, name, nr] = feld.match(/^(\w+)[^[]*(?:\[(\d+)\])?/)
  return `${NAMEN[name] ? `„${NAMEN[name]}“` : 'Eine Angabe'}${nr ? `, Eintrag ${Number(nr) + 1},` : ''} ${text}`
}

const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/

function pruefeWert(art, wert, feld, fehler) {
  const nein = (text) => fehler.push({ feld: feld || 'Satz', text })
  if (wert === null && art.leer) return
  if (wert === undefined && art.spaeter) return
  if (wert === undefined || wert === null) return nein('fehlt')
  switch (art.typ) {
    case 'text':
      if (typeof wert !== 'string') return nein('ist kein Text')
      if (wert.length > art.max) return nein(`ist länger als ${art.max} Zeichen`)
      if (art.pflicht && !wert.trim()) return nein('ist leer')
      if (art.muster && !art.muster.test(wert)) return nein('hat die falsche Form')
      return
    case 'eins':
      return art.aus.includes(wert) ? undefined : nein('hat einen unbekannten Wert')
    case 'jaNein':
      return typeof wert === 'boolean' ? undefined : nein('muss ja oder nein sein')
    case 'zahl':
      if (typeof wert !== 'number' || !Number.isFinite(wert) || (!art.bruch && !Number.isInteger(wert))) return nein('ist keine gültige Zahl')
      return wert < art.min || wert > (art.max ?? Infinity) ? nein('liegt außerhalb der Grenzen') : undefined
    case 'zeit':
      return typeof wert === 'string' && ISO.test(wert) && !Number.isNaN(Date.parse(wert)) ? undefined : nein('ist kein gültiger Zeitpunkt')
    case 'id':
    case 'verweis':
      return typeof wert === 'string' && /^[0-9a-f]{32}$/.test(wert) ? undefined : nein('ist keine gültige Kennung')
    case 'blob':
      if (!(wert instanceof Blob)) return nein('ist keine Tonaufnahme')
      return wert.size > art.max ? nein('ist zu groß') : undefined
    case 'liste':
      if (!Array.isArray(wert)) return nein('ist keine Liste')
      if (wert.length > art.max) return nein(`hat mehr als ${art.max} Einträge`)
      wert.forEach((w, i) => pruefeWert(art.von, w, `${feld}[${i}]`, fehler))
      return
    case 'objekt': {
      if (typeof wert !== 'object' || Array.isArray(wert)) return nein('hat die falsche Form')
      const vor = feld ? feld + '.' : ''
      for (const name of Object.keys(wert)) if (!Object.hasOwn(art.felder, name)) fehler.push({ feld: vor + name, text: 'ist unbekannt' })
      for (const [name, a] of Object.entries(art.felder)) pruefeWert(a, Object.hasOwn(wert, name) ? wert[name] : undefined, vor + name, fehler)
    }
  }
}

// Eine Änderung ist {sammlung, id, wie}. wie bekommt den frischesten Satz oder undefined und liefert den neuen.
// Wirft wie, gilt die ganze Gruppe als nicht geschehen.
export function wendeAn(daten, aenderungen) {
  const danach = { ...daten }
  for (const { sammlung, id, wie } of aenderungen) {
    if (danach[sammlung] === daten[sammlung]) danach[sammlung] = new Map(daten[sammlung])
    danach[sammlung].set(id, wie(danach[sammlung].get(id)))
  }
  return danach
}
