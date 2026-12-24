import { leer, neu, wendeAn } from '../../src/kern/typen.js'
import { bearbeite, starte } from '../../src/kern/runde.js'
import { karteAus, nimmAn } from '../../src/kern/karte.js'
import { bestaetige } from '../../src/kern/stand.js'

export const JETZT = new Date(2026, 11, 25, 9)
export const JA = { nachvollziehbar: 'ja', passt: 'ja', richtig: 'ja', erfahrung: 'selbst', kommentar: '' }

// Ein kleiner Bestand, der sich Schritt für Schritt fortschreiben lässt.
export function welt() {
  const w = {
    daten: leer(),
    lege(sammlung, werte) {
      const satz = neu(sammlung, werte)
      w.daten = wendeAn(w.daten, [{ sammlung, id: satz.id, wie: () => satz }])
      return satz
    },
    aendere(sammlung, id, wie) { w.daten = wendeAn(w.daten, [{ sammlung, id, wie }]); return w.daten[sammlung].get(id) },
    anwenden(aenderungen) { w.daten = wendeAn(w.daten, aenderungen) },
    notiz(person, text, { art = 'stoerung', wert = 'Pumpe B3', typ = 'anlage', tag = 22, stunde = 10, ...mehr } = {}) {
      return w.lege('aufnahme', { person: person.id, art, text, anker: wert ? [{ typ, wert }] : [], freigabe: 'freitag', zeitpunkt: new Date(2026, 11, tag, stunde).toISOString(), ...mehr })
    },
    runde(person, jetzt = JETZT) {
      const vorher = new Set(w.daten.baustein.keys())
      w.anwenden(starte(w.daten, person, jetzt))
      return [...w.daten.baustein.values()].filter((b) => !vorher.has(b.id))
    },
    verbindungen: (b) => [...w.daten.verbindung.values()].filter((v) => v.neu === b.id),
    karte(b, person, antwort, extra) {
      const { satz } = karteAus(w.daten.baustein.get(b.id), w.daten, { person, weg: 'app', jetzt: JETZT })
      w.aendere('karte', satz.id, () => satz)
      if (antwort) {
        const e = nimmAn({ karte: satz.id, stand: satz.stand, ...antwort, zeit: JETZT.toISOString() }, w.daten, extra)
        w.anwenden(e.aenderungen)
      }
      return w.daten.karte.get(satz.id)
    },
  }
  const person = (name, rolle, mehr = {}) => w.lege('person', { name, rolle, ...mehr })
  w.a = person('Montage', 'monteur')
  w.b = person('Mechatronik', 'mechatroniker')
  w.c = person('Montage zwei', 'monteur')
  w.fach = person('Fachverantwortung', 'mechatroniker', { fachverantwortung: true })
  w.buero = person('Innendienst', 'innendienst')
  return w
}

// Zusammenführen geht erst, wenn ein Mensch „Dasselbe“ gesagt hat.
export function sagtGleich(w, a, b, person = w.fach) {
  const paar = [a.id, b.id]
  const v = [...w.daten.verbindung.values()].find((x) => paar.includes(x.neu) && paar.includes(x.alt)) ?? w.lege('verbindung', { neu: b.id, alt: a.id, vorschlag: { art: 'verwandt', belege: [] } })
  return w.aendere('verbindung', v.id, (x) => bestaetige(x, 'gleich', person, JETZT))
}

export const VOLL = { hilfsmittel: { keine: true, liste: [] }, sicherheit: { keine: false, liste: ['Pumpe abschalten und gegen Einschalten sichern'] }, kritisch: false }

// Ein vollständiger Baustein von Person a, alle Vorschläge als verwandt eingeordnet.
export function fertig(w, text = 'Druck schwankt. Zuerst den Bypass geprüft.', mehr = {}, person = w.a) {
  w.notiz(person, text)
  const [b] = w.runde(person)
  for (const v of w.verbindungen(b)) w.aendere('verbindung', v.id, (x) => bestaetige(x, 'verwandt', person, JETZT))
  return w.aendere('baustein', b.id, (x) => bearbeite(x, { ...VOLL, ...mehr }, person, JETZT))
}
