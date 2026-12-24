// Speichert den Bestand in IndexedDB. Jedes Fenster hält ihn ohne die Töne im Arbeitsspeicher. Ein Zähler in der
// Datenbank steigt mit jeder Änderung und sagt den Fenstern, ob ihr Stand noch stimmt.
import { FELDER, SAMMLUNGEN, klartext, leer, pruefe } from './kern/typen.js'
import { heile } from './kern/sicherung.js'

const DATENBANK = { eigen: 'freitagsrunde', beispiel: 'freitagsrunde-beispiel' }
const OHNE_TON = SAMMLUNGEN.filter((s) => s !== 'ton')
const LAGER = [...SAMMLUNGEN, 'eingabe', 'zaehler']

const TEXTE = {
  voll: 'Der Speicher ist voll. Das wurde nicht gespeichert, deine Eingabe steht noch da.',
  weg: 'Diesen Eintrag gibt es nicht mehr, er wurde inzwischen gelöscht.',
  verloren: 'Der Browser hat die gespeicherten Daten verworfen, etwa weil Browserdaten geleert wurden. Dieses Fenster zeigt noch den letzten Stand. Sichere ihn als Datei, bevor du neu lädst.',
  veraltet: 'In einem anderen Fenster läuft eine neuere Fassung. Bitte lade dieses Fenster neu.',
}
export class Speicherfehler extends Error {
  constructor(art, text = TEXTE[art]) {
    super(text)
    this.art = art
  }
}

const antwort = (r) =>
  new Promise((ok, nein) => {
    r.onsuccess = () => ok(r.result)
    r.onerror = () => nein(r.error)
  })

function verbinde(name) {
  const r = indexedDB.open(name, 1)
  r.onupgradeneeded = () => {
    for (const lager of LAGER) r.result.createObjectStore(lager, { keyPath: 'id' })
  }
  return antwort(r)
}

// arbeit(t) darf nur auf t.hole und t.alle warten, sonst ist die Transaktion schon zu Ende.
const imBrowser = (db) => async (modus, arbeit) => {
  const t = db.transaction(LAGER, modus, { durability: 'strict' })
  const ende = new Promise((ok) => {
    t.oncomplete = () => ok(true)
    t.onabort = () => ok(false)
  })
  let ergebnis, grund
  try {
    ergebnis = await arbeit({
      hole: (s, id) => antwort(t.objectStore(s).get(id)),
      alle: (s) => antwort(t.objectStore(s).getAll()),
      setze: (s, satz) => void t.objectStore(s).put(satz),
      loesche: (s, id) => void t.objectStore(s).delete(id),
      leere: (s) => void t.objectStore(s).clear(),
    })
  } catch (fehler) {
    grund = fehler
    try {
      t.abort()
    } catch {
      // Die Datenbank hat schon selbst abgebrochen, der Grund steht dann in t.error.
    }
  }
  if ((await ende) && !grund) return ergebnis
  // WebKit bricht bei voller Platte ohne jede Angabe ab.
  throw t.error ?? grund ?? new DOMException('Abbruch ohne Angabe von Gründen', 'UnknownError')
}

// Je Bereich ein Lager für das ganze Fenster, sonst wäre nach einem Blick ins Beispiel der eigene Bestand weg.
const ersatzlager = {}
function imArbeitsspeicher(name) {
  const lager = (ersatzlager[name] ??= Object.fromEntries(LAGER.map((s) => [s, new Map()])))
  return async (modus, arbeit) => {
    const danach = []
    const ergebnis = await arbeit({
      hole: async (s, id) => lager[s].get(id),
      alle: async (s) => [...lager[s].values()],
      setze: (s, satz) => danach.push(() => lager[s].set(satz.id, satz)),
      loesche: (s, id) => danach.push(() => lager[s].delete(id)),
      leere: (s) => danach.push(() => lager[s].clear()),
    })
    for (const tue of danach) tue()
    return ergebnis
  }
}

// Wer einen gelesenen Satz verändert statt eines neuen zu liefern, soll das sofort merken.
function friere(wert) {
  if (typeof wert === 'object' && wert && !Object.isFrozen(wert) && !(wert instanceof Blob)) Object.values(Object.freeze(wert)).forEach(friere)
  return wert
}

// Ein Ton liegt als Bytes in der Datenbank. WebKit nimmt in privaten Fenstern keinen Blob an.
const alsZeile = async (ton) => ({ ...ton, blob: await ton.blob.arrayBuffer() })
const alsTon = (zeile) => zeile && { ...zeile, blob: new Blob([zeile.blob], { type: zeile.typ }) }

function pruefeStreng(sammlung, satz) {
  const [fehler] = pruefe(sammlung, satz)
  if (fehler) throw new Speicherfehler('ungueltig', `Das lässt sich so nicht speichern: ${klartext(fehler)}.`)
}

// Verweise, die nicht ins Leere zeigen dürfen, weil sonst die eigene Sicherung unlesbar wird.
const verweise = (sammlung, satz) => sammle({ typ: 'objekt', felder: FELDER[sammlung] }, satz)
function sammle(art, wert) {
  if (wert == null) return [] // Felder, die später dazukamen, fehlen in alten Beständen.
  if (art.typ === 'verweis') return art.lose ? [] : [{ auf: art.auf, id: wert }]
  if (art.typ === 'liste') return wert.flatMap((w) => sammle(art.von, w))
  if (art.typ === 'objekt') return Object.entries(art.felder).flatMap(([name, a]) => sammle(a, wert[name]))
  return []
}

export async function oeffne(bereich = 'eigen') {
  const name = DATENBANK[bereich]
  let daten = leer()
  let rev = 0
  let unlesbar = []
  let kaputt // Speicherfehler, nach dem dieses Fenster nichts mehr schreiben darf.
  const eingaben = new Map()
  const eigene = new Set() // Orte, an denen in diesem Fenster getippt wurde.
  const liegt = new Map() // Was nach Kenntnis dieses Fensters unter einem Ort in der Datenbank steht.
  const hoerer = new Set()
  // Eigener Schritt je Zuhörer, damit ein Fehler dort nie wie ein gescheitertes Speichern aussieht.
  const sage = (ereignis) => hoerer.forEach((fn) => queueMicrotask(() => fn(ereignis)))
  const brich = (art) => {
    if (kaputt) return
    kaputt = new Speicherfehler(art)
    sage({ was: art, text: kaputt.message })
  }

  let db, fuehreAus, ersatz
  try {
    db = await verbinde(name)
    db.onversionchange = async () => {
      await tippt
      db.close()
      brich('veraltet')
    }
    db.onclose = () => brich('verloren')
    fuehreAus = imBrowser(db)
  } catch (fehler) {
    ersatz = fehler?.name === 'VersionError' ? 'Dein Bestand stammt aus einer neueren Fassung. Bitte öffne die neuere Datei.' : `Der Browser gibt keinen Speicher frei. Was du hier eingibst, ist nach dem Schließen weg, sichere es vorher als Datei. (${fehler?.message || fehler})`
    fuehreAus = imArbeitsspeicher(name)
  }

  // Alles in diesem Fenster läuft nacheinander, jedes sieht den Stand des vorigen.
  let reihe = Promise.resolve()
  function transaktion(modus, arbeit) {
    const lauf = reihe.then(async () => {
      if (kaputt) throw kaputt
      try {
        return await fuehreAus(modus, arbeit)
      } catch (fehler) {
        if (!(fehler instanceof DOMException)) throw fehler
        if (kaputt) throw kaputt
        if (fehler.name === 'QuotaExceededError') throw new Speicherfehler('voll')
        const lage = modus === 'readwrite' ? 'Das wurde nicht gespeichert, deine Eingabe steht noch da. Vielleicht ist die Platte voll.' : 'Der Bestand ließ sich nicht lesen.'
        throw new Speicherfehler('browser', `${lage} Der Browser meldet: ${fehler.message || fehler.name}`)
      }
    })
    reihe = lauf.catch(() => {})
    return lauf
  }

  // Zähler und Sätze kommen aus derselben Transaktion, sonst fehlte dazwischen Geschriebenes für immer.
  // shortcut: liest nach einer fremden Änderung alles neu, erst bei vielen tausend Sätzen nur das Geänderte holen
  async function frischeAuf(t) {
    const stand = (await t.hole('zaehler', 'stand'))?.zahl ?? 0
    if (stand === rev) return
    if (stand < rev) {
      brich('verloren')
      throw kaputt
    }
    const zeilen = await Promise.all(OHNE_TON.map((s) => t.alle(s)))
    const gelesen = leer()
    unlesbar = []
    OHNE_TON.forEach((sammlung, i) => {
      for (const satz of zeilen[i]) {
        const [fehler] = pruefe(sammlung, satz)
        if (fehler) unlesbar.push({ sammlung, satz, grund: `${fehler.feld} ${fehler.text}` })
        else gelesen[sammlung].set(satz.id, satz)
      }
    })
    // Nur das, woran Ansichten abbrechen. Wer etwas festgehalten oder bestätigt hat, bleibt stehen, sonst schriebe die
    // nächste Änderung den Satz ohne diese Person zurück.
    daten = heile(gelesen, ['baustein', 'verbindung']).daten
    for (const s of OHNE_TON) {
      for (const [id, satz] of gelesen[s]) if (!daten[s].has(id)) unlesbar.push({ sammlung: s, satz, grund: 'bezieht sich auf einen Eintrag, der fehlt' })
      daten[s].forEach(friere)
    }
    await holeEingaben(t)
    rev = stand
    sage({ was: 'bestand', fremd: true })
  }
  // Was hier niemand angefasst hat, folgt dem anderen Fenster. Sonst hielte dieses einen Text für offen, der dort längst abgeschickt ist.
  async function holeEingaben(t) {
    for (const ort of liegt.keys()) if (!eigene.has(ort)) eingaben.delete(ort), liegt.delete(ort)
    for (const { id, wert } of await t.alle('eingabe')) if (!eigene.has(id)) eingaben.set(id, wert), liegt.set(id, wert)
  }

  const kanal = window.BroadcastChannel && !ersatz ? new BroadcastChannel(name) : undefined
  let gebeten
  function uebernimm(neu) {
    daten = neu
    rev++
    kanal?.postMessage(rev)
    sage({ was: 'bestand', fremd: false })
    // Bittet den Browser einmal, den Bestand bei Platznot nicht wegzuwerfen. Auf die Antwort wartet niemand.
    if (bereich === 'eigen' && !ersatz) gebeten ??= navigator.storage?.persisted?.().then((ja) => ja || navigator.storage.persist()).catch(() => {}) ?? true
  }

  // aenderungen ist eine Liste von {sammlung, id, wie} oder eine Funktion, die sie aus dem frischesten Stand
  // berechnet. wie(satz) liefert den neuen Satz oder null zum Löschen. Wirft eine davon, geschieht nichts.
  // erledigt nennt Eingaben, die mit derselben Transaktion verschwinden. Ein neuer Ton braucht die Liste.
  async function zusammen(aenderungen, { erledigt = [] } = {}) {
    // Ein noch laufendes merke käme sonst nach dem Löschen und brächte die Eingabe zurück.
    await tippt
    // Bytes kann man nicht innerhalb einer Transaktion holen. Ein Ton entsteht einmal und ändert sich nie.
    const toene = []
    if (Array.isArray(aenderungen))
      for (const { sammlung, wie } of aenderungen)
        if (sammlung === 'ton') {
          const ton = { ...wie(), rev: 1 }
          pruefeStreng('ton', ton)
          toene.push(await alsZeile(ton))
        }
    const gemerkt = new Map(erledigt.map((ort) => [ort, eingaben.get(ort)]))
    const geaendert = []
    const geloescht = []
    const neu = await transaktion('readwrite', async (t) => {
      await frischeAuf(t)
      const neu = { ...daten }
      const jetzt = new Date().toISOString()
      for (const zeile of toene) t.setze('ton', zeile)
      for (const { sammlung, id, wie } of typeof aenderungen === 'function' ? aenderungen(daten) : aenderungen) {
        if (sammlung === 'ton') {
          if (toene.length) continue
          throw Error('Ein neuer Ton braucht die Listenform.')
        }
        const alt = neu[sammlung].get(id)
        let satz
        try {
          satz = wie(alt)
        } catch (fehler) {
          // Eine Änderung rechnet mit einem Satz. Fehlt er, greift sie ins Leere.
          throw !alt && fehler instanceof TypeError ? new Speicherfehler('weg') : fehler
        }
        if (satz === alt || (!satz && !alt)) continue
        if (neu[sammlung] === daten[sammlung]) neu[sammlung] = new Map(neu[sammlung])
        if (satz) {
          if (!alt && satz.id !== id) throw new Speicherfehler('weg')
          satz = { ...satz, id, rev: (alt?.rev ?? 0) + 1, geaendert: jetzt }
          pruefeStreng(sammlung, satz)
          neu[sammlung].set(id, friere(satz))
          t.setze(sammlung, satz)
          geaendert.push([sammlung, satz])
        } else {
          neu[sammlung].delete(id)
          t.loesche(sammlung, id)
          geloescht.push(id)
        }
        if (alt?.ton && alt.ton !== satz?.ton) t.loesche('ton', alt.ton)
      }
      if (geloescht.length && OHNE_TON.some((s) => [...neu[s].values()].some((satz) => verweise(s, satz).some(({ id }) => geloescht.includes(id)))))
        throw new Speicherfehler('verweis', 'Das lässt sich nicht löschen, anderes bezieht sich noch darauf.')
      for (const [sammlung, satz] of geaendert)
        for (const { auf, id } of verweise(sammlung, satz)) {
          const da = auf === 'ton' ? daten.aufnahme.get(satz.id)?.ton === id || toene.some((z) => z.id === id) || (await t.hole('ton', id)) : neu[auf].has(id)
          if (!da) throw new Speicherfehler('verweis', 'Etwas, worauf sich das bezieht, wurde inzwischen gelöscht.')
        }
      // Liegt dort inzwischen, was jemand in einem anderen Fenster tippt, bleibt es stehen.
      for (const ort of erledigt) if (JSON.stringify((await t.hole('eingabe', ort))?.wert) === JSON.stringify(liegt.get(ort))) t.loesche('eingabe', ort)
      if (geloescht.length) for (const { id } of await t.alle('eingabe')) if (geloescht.some((weg) => id.startsWith(weg + '/'))) t.loesche('eingabe', id)
      if (!toene.length && OHNE_TON.every((s) => neu[s] === daten[s])) return
      t.setze('zaehler', { id: 'stand', zahl: rev + 1 })
      return neu
    })
    // Wer während des Speicherns weitergetippt hat, behält das Neue.
    for (const [ort, wert] of gemerkt) if (eingaben.get(ort) === wert) for (const m of [eingaben, wartend, eigene, liegt]) m.delete(ort)
    if (neu) uebernimm(neu)
  }

  // Ersetzt den ganzen Bestand, für Sicherung und Beispiel. Eine Transaktion: entweder alles oder nichts.
  async function ersetze(neu) {
    await tippt
    const toene = await Promise.all([...neu.ton.values()].map(alsZeile))
    await transaktion('readwrite', async (t) => {
      await frischeAuf(t)
      for (const s of [...SAMMLUNGEN, 'eingabe']) t.leere(s)
      for (const s of OHNE_TON) for (const satz of neu[s].values()) t.setze(s, satz)
      for (const zeile of toene) t.setze('ton', zeile)
      t.setze('zaehler', { id: 'stand', zahl: rev + 1 })
    })
    for (const m of [eingaben, wartend, eigene, liegt]) m.clear()
    unlesbar = []
    for (const s of OHNE_TON) neu[s].forEach(friere)
    uebernimm({ ...neu, ton: new Map() })
  }

  // Laufende Eingaben. ort beginnt mit der id des Satzes, etwa „<id>/text“, wert undefined verwirft. Sie zählen
  // nicht als Änderung, sonst zeichnete jeder Buchstabe das andere Fenster neu.
  const wartend = new Set()
  let tippt
  let spaeter
  let gescheitert = false
  function merke(ort, wert) {
    eingaben.set(ort, wert)
    eigene.add(ort)
    wartend.add(ort)
    return schreibeEingaben()
  }
  function schreibeEingaben() {
    clearTimeout(spaeter)
    return (tippt ??= (async () => {
      try {
        while (wartend.size) {
          const orte = [...wartend]
          wartend.clear()
          const werte = orte.map((id) => [id, eingaben.get(id)])
          await transaktion('readwrite', async (t) => {
            for (const [id, wert] of werte) wert === undefined ? t.loesche('eingabe', id) : t.setze('eingabe', { id, wert })
          }).catch((fehler) => {
            for (const id of orte) wartend.add(id)
            throw fehler
          })
          for (const [id, wert] of werte) liegt.set(id, wert)
        }
        if (gescheitert) sage({ was: 'eingabe', text: '' })
        gescheitert = false
        return true
      } catch (fehler) {
        gescheitert = true
        if (!kaputt) spaeter = setTimeout(schreibeEingaben, 4000) // Vielleicht ist dann wieder Platz.
        sage({ was: 'eingabe', text: `Deine Eingabe steht nur in diesem Fenster und ist nicht gesichert.${fehler.art === 'voll' ? ' Der Speicher ist voll.' : ''}` })
        return false
      } finally {
        tippt = undefined
      }
    })())
  }

  await transaktion('readonly', async (t) => {
    await frischeAuf(t)
    await holeEingaben(t)
  })

  // WebKit stellt per Doppelklick über den Kanal nichts zu, dort trägt die Abfrage allein.
  let fragt = false
  async function frage() {
    if (fragt || kaputt) return
    fragt = true
    await transaktion('readonly', frischeAuf).catch(() => {}) // Die nächste Abfrage versucht es wieder.
    fragt = false
  }
  const ende = new AbortController()
  if (!ersatz) {
    if (kanal) kanal.onmessage = frage
    const uhr = setInterval(() => document.hidden || frage(), 2000)
    ende.signal.addEventListener('abort', () => clearInterval(uhr))
    for (const art of ['focus', 'pageshow']) addEventListener(art, frage, { signal: ende.signal })
    document.addEventListener('visibilitychange', () => document.hidden || frage(), { signal: ende.signal })
  }

  return {
    bereich,
    ersatz, // Grund, wenn nur der Arbeitsspeicher bleibt. Dann gehört ein dauerhafter Hinweis auf die Seite.
    get daten() {
      return daten
    },
    get unlesbar() {
      return unlesbar
    },
    zusammen,
    async aendere(sammlung, id, wie, mehr) {
      await zusammen([{ sammlung, id, wie }], mehr)
      return daten[sammlung].get(id)
    },
    ersetze,
    ton: async (id) => alsTon(await transaktion('readonly', (t) => t.hole('ton', id))),
    // Alles samt Tönen aus einem Augenblick, für die Sicherung. Einzeln geholt könnte dazwischen ein Ton verschwinden.
    alles: () =>
      transaktion('readonly', async (t) => {
        await frischeAuf(t)
        return { ...daten, ton: new Map((await t.alle('ton')).map((zeile) => [zeile.id, alsTon(zeile)])) }
      }),
    merke,
    eingabe: (ort) => eingaben.get(ort),
    get ungesichert() {
      return gescheitert && wartend.size > 0
    },
    beobachte(fn) {
      hoerer.add(fn)
      return () => hoerer.delete(fn)
    },
    async schliesse() {
      ende.abort()
      clearTimeout(spaeter)
      hoerer.clear()
      await tippt
      await reihe
      kanal?.close()
      db?.close()
    },
  }
}
