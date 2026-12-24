import { leer, neu, wendeAn } from './typen.js'
import { beantworte, bearbeite, starte, woche } from './runde.js'
import { karteAus, nimmAn } from './karte.js'
import { gibFrei } from './stand.js'

// Alles hier ist erfunden. Die älteren Bausteine laufen durch dieselben Funktionen wie echte Eingaben: aufnehmen, Runde, antworten, prüfen, freigeben.

const PERSONEN = {
  montage: { name: 'Beispiel Montage', rolle: 'monteur', gebiete: ['Pumpe B3', 'Getriebe 2', 'Förderband 1', 'Kühltor 2'], rekorder: true },
  mechatronik: { name: 'Beispiel Mechatronik', rolle: 'mechatroniker', gebiete: ['Pumpe B3', 'Kompressor 1', 'Schaltschrank 4', 'Förderband 1'], rekorder: true },
  innendienst: { name: 'Beispiel Innendienst', rolle: 'innendienst', gebiete: ['Retouren', 'Eilauftrag', 'Demokunde 02'], rekorder: true },
  aussendienst: { name: 'Beispiel Außendienst', rolle: 'aussendienst', gebiete: ['Demokunde 01', 'Demokunde 02', 'Demokunde 03', 'Eilauftrag'], rekorder: true },
  ohneRekorder: { name: 'Beispiel ohne Rekorder', rolle: 'monteur', gebiete: ['Pumpe B3', 'Getriebe 2', 'Förderband 1', 'Kompressor 1'], rekorder: false },
  fach: { name: 'Beispiel Fachverantwortung', rolle: 'mechatroniker', gebiete: ['Schaltschrank 4', 'Pumpe B3'], rekorder: false, fachverantwortung: true },
}

const JA = { nachvollziehbar: 'ja', passt: 'ja', richtig: 'ja', erfahrung: 'selbst', kommentar: '' }
const KEINE = { keine: true, liste: [] }
const nenne = (...liste) => ({ keine: false, liste })

// tage: wie lange her. antworten: Anfang des Schlüssels der Frage. pruefer ohne Antwort haben die Karte noch offen.
const FRUEHER = [
  {
    tage: 285, wer: 'mechatronik', art: 'stoerung', anker: [['anlage', 'Pumpe B3']],
    text: 'Druck schwankt. Zuerst die Steuerung neu gestartet, danach den Sensor abgeglichen.',
    antworten: { anfaenger: 'Man gleicht den Sensor ab, solange die Pumpe noch läuft.', grenze: 'Den Sensor tauschen' },
    nachtrag: { hilfsmittel: nenne('Manometer'), sicherheit: nenne('Vor dem Abgleich die Pumpe abschalten und gegen Einschalten sichern', 'Vor dem Tausch die Absperrhähne schließen und die Leitung entlasten, bis das Manometer auf null steht'), kritisch: false },
    pruefer: [['ohneRekorder', JA]], frei: 'fach',
  },
  {
    tage: 230, wer: 'montage', art: 'handgriff', anker: [['anlage', 'Getriebe 2']],
    text: 'Ölwechsel ist fällig. Die Ablassschraube hinter dem Blech gelöst und das alte Öl abgelassen.',
    antworten: { anfaenger: 'Die Schraube daneben sieht genauso aus, hält aber das Lager.' },
    nachtrag: { hilfsmittel: nenne('Ölwanne'), sicherheit: nenne('Antrieb abschalten, abschließen und das Öl erst abkühlen lassen'), kritisch: false }, pruefer: [['ohneRekorder', JA]], frei: 'mechatronik',
  },
  {
    tage: 195, wer: 'mechatronik', art: 'sicherheit', anker: [['anlage', 'Schaltschrank 4']],
    text: 'Hauptschalter aus, abgeschlossen und Spannungsfreiheit geprüft. Danach die Klemmen der Einspeisung nachgezogen.',
    antworten: { ausloeser: 'Eine Klemme ist auf dem Wärmebild deutlich heller als die anderen.', anfaenger: 'Der Schrank hat eine zweite Einspeisung von der Notversorgung.' },
    nachtrag: { hilfsmittel: nenne('Zweipoliger Spannungsprüfer', 'Drehmomentschlüssel'), bedingungen: 'Nur für Elektrofachkräfte', kritisch: true },
    pruefer: [['ohneRekorder', JA]], frei: 'fach',
  },
  {
    tage: 160, wer: 'montage', art: 'stoerung', anker: [['anlage', 'Kühltor 2']],
    text: 'Tor bleibt auf halber Höhe stehen. Die Lichtschranke gereinigt.',
    antworten: { anfaenger: 'Man wischt nur die Seite, die man sieht. Der Empfänger sitzt gegenüber.' },
    nachtrag: { hilfsmittel: nenne('Weiches Tuch'), sicherheit: nenne('Niemand steht unter dem Tor, solange es offen hängt'), kritisch: false },
    pruefer: [['mechatronik', JA]], frei: 'fach',
  },
  {
    tage: 125, wer: 'innendienst', art: 'sonderfall', anker: [['prozess', 'Retouren']],
    text: 'Retoure kommt ohne Lieferschein. Auftragsnummer auf dem Paketaufkleber gesucht und von Hand gebucht.',
    antworten: { anfaenger: 'Auf dem Aufkleber stehen zwei Nummern. Die kürzere ist die richtige.' },
    nachtrag: { hilfsmittel: KEINE, sicherheit: KEINE, kritisch: false }, pruefer: [['aussendienst', JA]], frei: 'fach',
  },
  {
    tage: 97, wer: 'innendienst', art: 'sonderfall', anker: [['sonderfall', 'Eilauftrag']],
    text: 'Bestellung kommt nach 15 Uhr und soll noch am selben Tag raus. Direkt im Versand angerufen, die Mail wird dort erst morgens gelesen.',
    antworten: { grenze: 'Freitags geht es nur bis 13 Uhr.' },
    nachtrag: { hilfsmittel: KEINE, sicherheit: KEINE, kritisch: false }, pruefer: [['aussendienst', JA]], frei: 'fach',
  },
  {
    tage: 62, wer: 'mechatronik', art: 'stoerung', anker: [['anlage', 'Kompressor 1']],
    text: 'Schaltet am Morgen nicht ein. Den Ablauf für das Kondensat gereinigt, er war zugesetzt.',
    antworten: { anfaenger: 'Das kleine Sieb fällt beim Öffnen heraus und fehlt dann.' },
    nachtrag: { hilfsmittel: nenne('Dünne Bürste'), sicherheit: nenne('Abschalten und den Behälter am Handventil ganz entlasten, bis das Manometer auf null steht'), kritisch: true }, pruefer: [['ohneRekorder', JA]], frei: 'fach',
  },
  {
    // Der offene Einwand.
    tage: 34, wer: 'aussendienst', art: 'erwartung', anker: [['kunde', 'Demokunde 02']],
    text: 'Will bei jedem Besuch zuerst die alte Anlage gezeigt haben. Zeit dafür einplanen, sonst wird der Termin zu knapp.',
    antworten: { schritte: 'Den Rundgang an den Anfang legen und erst danach über das Angebot reden' },
    nachtrag: { hilfsmittel: KEINE, sicherheit: nenne('In der Halle gilt Helmpflicht'), kritisch: false },
    pruefer: [['innendienst', { nachvollziehbar: 'ja', passt: 'nein', richtig: 'unsicher', erfahrung: 'kenne', kommentar: 'Beim letzten Mal wollten sie den Rundgang ausdrücklich nicht mehr. Bitte noch einmal nachfragen.' }]],
  },
  {
    // Die wartende Karte.
    tage: 20, wer: 'mechatronik', art: 'stoerung', anker: [['anlage', 'Förderband 1']],
    text: 'Band läuft schief und schleift am Rahmen. Die Umlenkrolle in kleinen Schritten nachgestellt.',
    antworten: { sicherheit: 'Zum Verstellen ausschalten und abschließen, zum Beobachten wieder frei machen', anfaenger: 'Man stellt zu viel auf einmal. Das Band braucht ein paar Umläufe, bis es reagiert.' },
    nachtrag: { hilfsmittel: nenne('Gabelschlüssel', 'Stift zum Markieren der alten Stellung'), kritisch: true }, pruefer: [['ohneRekorder', null]],
  },
]

// [Tag ab Montag, Uhrzeit, wer, Art, Anker, Notiz, Freigabe]
const WOCHE = [
  [0, '8:05', 'aussendienst', 'hindernis', [['kunde', 'Demokunde 03']], 'Vorne passt der Transporter nicht unter der Schranke durch. Über den Hof von hinten angefahren.'],
  [0, '9:15', 'montage', 'hilfsmittel', [['anlage', 'Getriebe 2']], 'Die Ablassschraube hinter dem Blech mit dem Winkelspiegel gesucht und gelöst.'],
  [0, '13:30', 'montage', 'stoerung', [['anlage', 'Förderband 3']], 'Band bleibt nach der Pause stehen. Lichtschranke abgewischt, dann lief es wieder.'],
  [1, '7:50', 'innendienst', 'sonderfall', [['prozess', 'Retouren']], 'Wieder eine Retoure ohne Lieferschein. Auftragsnummer auf dem Paketaufkleber gesucht und von Hand gebucht.'],
  [1, '10:20', 'montage', 'stoerung', [['anlage', 'Pumpe B3']], 'Druck schwankt. Zuerst den Bypass geprüft, danach den Sensor getauscht.'],
  [1, '15:10', 'aussendienst', 'erwartung', [['kunde', 'Demokunde 01']], 'Möchte eine Stunde vorher angerufen werden, weil jemand das Tor aufschließen muss.'],
  [2, '8:40', 'mechatronik', 'stoerung', [['anlage', 'Förderband 3']], 'Band bleibt nach der Pause stehen, Lichtschranke meldet dauernd belegt. Den Halter neu ausgerichtet.'],
  [2, '10:42', 'montage', 'stoerung', [['anlage', 'Station Nord']], ''],
  [2, '11:15', 'innendienst', 'rueckfrage', [['kunde', 'Demokunde 01']], 'Herr Muster fragt, wann die Lieferung kommt. Rückruf unter 0171 3920011.', 'offen'],
  [2, '14:05', 'mechatronik', 'stoerung', [['anlage', 'Kühltor 2']], 'Tor bleibt auf halber Höhe stehen. Nur bei Frost: Die Heizung der Lichtschranke geprüft.'],
  [2, '16:20', 'montage', 'handgriff', [], 'Stunden von Montag noch nachtragen', 'privat'],
  [3, '7:45', 'mechatronik', 'loesung', [['maschinentyp', 'Palettierer P5']], 'Fehler 417 nach einem Stromausfall. Die Achsen von Hand in die Grundstellung gefahren, vorher hilft kein Quittieren.'],
  [3, '9:30', 'montage', 'sicherheit', [['anlage', 'Dachlüfter 3']], 'Lüfter pfeift. Zuerst am Reparaturschalter abgeschaltet und abgeschlossen, dann den Keilriemen gewechselt.'],
  [3, '11:00', 'innendienst', 'sonderfall', [['prozess', 'Teillieferung']], 'Kunde will die halbe Menge sofort. Den Auftrag in zwei Teile geteilt und dem Lager beide Nummern gegeben.'],
  [3, '13:45', 'aussendienst', 'besonderheit', [['objekt', 'Objekt 14']], 'Schlüssel gibt es beim Empfang nur bis 16 Uhr.'],
  [3, '15:30', 'mechatronik', 'grenzwert', [['anlage', 'Kompressor 1']], 'Öltemperatur war bei 95 Grad, der Kühler sitzt manchmal voll Staub.', 'offen'],
]

const anker = (paare) => paare.map(([typ, wert]) => ({ typ, wert }))

export function beispiel(heute) {
  let daten = leer()
  const anfang = new Date(heute.getFullYear() - 1, heute.getMonth(), heute.getDate(), 8).toISOString()
  const p = {}
  const lege = (sammlung, werte) => {
    const satz = neu(sammlung, werte)
    daten = wendeAn(daten, [{ sammlung, id: satz.id, wie: () => satz }])
    return satz
  }
  for (const [wer, werte] of Object.entries(PERSONEN)) p[wer] = lege('person', { ...werte, erstellt: anfang, geaendert: anfang })
  const nimmAuf = (wer, zeitpunkt, art, paare, text, freigabe = 'freitag') => {
    const zeit = zeitpunkt.toISOString()
    return lege('aufnahme', { person: p[wer].id, art, anker: anker(paare), text, zeitpunkt: zeit, freigabe, erstellt: zeit, geaendert: zeit })
  }

  for (const f of FRUEHER) {
    const { tage } = woche(new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() - f.tage))
    const um = (tag, h) => new Date(tage[tag].getFullYear(), tage[tag].getMonth(), tage[tag].getDate(), h)
    nimmAuf(f.wer, um(1, 10), f.art, f.anker, f.text)
    const freitag = um(4, 9)
    const vorher = new Set(daten.baustein.keys())
    daten = wendeAn(daten, starte(daten, p[f.wer], freitag))
    const id = [...daten.baustein.keys()].find((k) => !vorher.has(k))
    const runde = [...daten.runde.values()].find((r) => r.bausteine.includes(id))
    const aendere = (sammlung, k, wie) => { daten = wendeAn(daten, [{ sammlung, id: k, wie }]) }
    for (const g of daten.baustein.get(id).gespraech) {
      const wort = Object.keys(f.antworten).find((a) => g.schluessel.startsWith(a))
      aendere('baustein', id, (b) => beantworte(b, g, wort ? f.antworten[wort] : null, freitag))
    }
    aendere('baustein', id, (b) => bearbeite(b, f.nachtrag, p[f.wer], freitag))
    aendere('runde', runde.id, (r) => ({ ...r, beendet: um(4, 10).toISOString() }))
    for (const [wer, antwort] of f.pruefer) {
      const { satz } = karteAus(daten.baustein.get(id), daten, { person: p[wer], weg: p[wer].rekorder ? 'app' : 'nachricht', jetzt: um(4, 10) })
      aendere('karte', satz.id, () => satz)
      if (antwort) daten = wendeAn(daten, nimmAn({ karte: satz.id, stand: satz.stand, ...antwort, zeit: um(4, 14).toISOString() }, daten, { uebertragen: !p[wer].rekorder }).aenderungen)
    }
    if (f.frei) aendere('baustein', id, (b) => gibFrei(b, p[f.frei], daten, um(4, 15)))
  }

  // Die letzte Woche, deren Donnerstag schon vorbei ist.
  let { tage } = woche(heute)
  if (heute < tage[4]) ({ tage } = woche(new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() - 7)))
  for (const [tag, uhr, wer, art, paare, text, freigabe] of WOCHE) {
    const [h, m] = uhr.split(':').map(Number)
    nimmAuf(wer, new Date(tage[tag].getFullYear(), tage[tag].getMonth(), tage[tag].getDate(), h, m), art, paare, text, freigabe)
  }
  return daten
}
