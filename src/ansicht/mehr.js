// Einstellungen, Sicherung und Hilfe.
import { SAMMLUNGEN } from '../kern/typen.js'
import { heile, lies, packe } from '../kern/sicherung.js'
import { verfuegbar } from '../sprachmodell.js'
import { h, groesse, ladeHerunter, zahl, zeichen } from './bau.js'
import { kopfseite } from './teile.js'
import { daten, geh, imBeispiel, lage, melde, merkeWahl, schliesseDialog, setzeBeispielZurueck, tue, wahl, wechsle, zeichne, zeigeDialog } from '../lage.js'

let modellDa = null
let toene = null // { fuer, anzahl, bytes }, gilt für genau diesen Stand des Bestands.
function zaehleToene() {
  if (toene?.fuer === daten()) return
  toene = { ...toene, fuer: daten() }
  const s = lage.s
  s.alles().then(({ ton }) => { toene = { fuer: s.daten, anzahl: ton.size, bytes: [...ton.values()].reduce((n, t) => n + t.blob.size, 0) }; zeichne() }).catch(() => {}) // Der Knopf nennt dann keine Zahl.
}

const sichere = () => tue(async () => {
  const { daten: heil, hinweise } = heile(await lage.s.alles())
  const text = await packe(heil, new Date(), lage.s.unlesbar)
  // Ob sich eine Sicherung einlesen lässt, soll niemand erst erfahren, wenn er sie braucht.
  const probe = lies(text)
  const d = new Date()
  ladeHerunter(`${imBeispiel() ? 'Beispiel-' : ''}freitagsrunde-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`, text, 'application/json')
  const da = 'Die Sicherung liegt bei deinen Downloads. Sie ist lesbar, nicht verschlüsselt.'
  if (!probe.ok) melde(`Die Datei liegt bei deinen Downloads, ließe sich hier aber nicht wieder einlesen. ${probe.fehler[0]}.`, { ernst: true })
  else if (lage.s.unlesbar.length) melde([da, `Sie lässt sich wieder einlesen. ${lage.s.unlesbar.length === 1 ? 'Ein unlesbarer Eintrag steht' : `${lage.s.unlesbar.length} unlesbare Einträge stehen`} nur als Rohtext darin.`, ...hinweise].join(' '), { ernst: true })
  else melde(da)
})

const NAMEN = { person: ['Person', 'Personen'], aufnahme: ['Aufnahme', 'Aufnahmen'], ton: ['Tonnotiz', 'Tonnotizen'], baustein: ['Baustein', 'Bausteine'], verbindung: ['Verbindung', 'Verbindungen'], karte: ['Karte', 'Karten'], runde: ['Runde', 'Runden'] }
async function liesEin(datei) {
  if (!datei) return
  if (datei.size > 300e6) return melde('Die Datei ist größer als 300 MB und wurde nicht gelesen.', { ernst: true })
  await tue(async () => {
    const r = lies(await datei.text())
    zeigeDialog(() => (r.ok
      ? h('div', h('h2', 'Diese Sicherung einlesen?'),
          h('p', `„${datei.name}“ enthält:`), h('ul', SAMMLUNGEN.filter((s) => r.zahlen[s]).map((s) => h('li', zahl(r.zahlen[s], ...NAMEN[s])))),
          r.hinweise.map((t) => h('p.hinweis', t)),
          h('p', imBeispiel() ? 'Sie ersetzt den Beispielbereich. Dein eigener Bestand bleibt unberührt.' : daten().person.size ? 'Sie ersetzt alles, was hier steht. Speichere vorher, was du behalten willst.' : 'Hier steht noch nichts, es geht also nichts verloren.'),
          h('div.dialogfuss', daten().person.size > 0 && h('button.neben', { type: 'button', onclick: sichere }, zeichen('download'), 'Bisherigen Stand sichern'), h('button.haupt', { type: 'button', onclick: async () => { if (await tue(() => lage.s.ersetze(r.daten))) { schliesseDialog(); melde('Eingelesen.'); geh('#/wissen') } } }, 'Ersetzen'), h('button.neben', { type: 'button', onclick: schliesseDialog }, 'Abbrechen')))
      : h('div', h('h2', 'Das ließ sich nicht einlesen'), h('ul', r.fehler.map((t) => h('li', t))), h('p', 'Dein Bestand ist unverändert.'), h('div.dialogfuss', h('button.neben', { type: 'button', onclick: schliesseDialog }, 'Schließen')))))
  })
}

export function einstellungen() {
  zaehleToene()
  if (modellDa === null) { modellDa = false; verfuegbar().then((da) => { modellDa = da; zeichne() }) }
  const ton = toene?.anzahl ? `mit ${zahl(toene.anzahl, 'Tonnotiz', 'Tonnotizen')}, ${groesse(toene.bytes)}` : 'ohne Tonnotizen'
  return h('main#inhalt.schmal', kopfseite('Einstellungen', null),
    h('section.teil', h('h2', 'Darstellung'), h('fieldset', h('legend.nurton', 'Hell oder dunkel'), h('div.wahl', [['system', 'Wie das Gerät'], ['light', 'Hell'], ['dark', 'Dunkel']].map(([w, t]) => h('label', h('input', { type: 'radio', name: 'darstellung', checked: wahl.darstellung === w, onchange: () => merkeWahl({ darstellung: w }) }), h('span', t)))))),
    h('section.teil', h('h2', 'Sicherung'),
      h('p', 'Alles liegt nur in diesem Browser. Eine Sicherung ist eine einzelne Datei mit dem ganzen Bestand, auch mit dem, was „Nur für mich“ ist. Sie ist lesbar, nicht verschlüsselt.'),
      h('div.wege', h('button.haupt', { type: 'button', onclick: sichere }, zeichen('download'), `Sicherung speichern, ${ton}`)),
      h('label.feld', { for: 'datei' }, 'Sicherung einlesen', h('small', 'Erst siehst du, was drinsteht. Ersetzt wird nur, wenn du zustimmst.'), h('input#datei', { type: 'file', accept: '.json,application/json', onchange: (e) => { const [d] = e.target.files; liesEin(d).then(() => (e.target.value = '')) } }))),
    h('section.teil', h('h2', 'Sprachmodell auf diesem Gerät'),
      modellDa
        ? h('label.haken', h('input', { type: 'checkbox', checked: wahl.modell, onchange: (e) => merkeWahl({ modell: e.target.checked }) }), h('span', h('b', 'Fragen freundlicher formulieren lassen'), h('small', 'Gilt ab der nächsten Runde. Am Inhalt ändert sich nichts, der ursprüngliche Text bleibt abrufbar.')))
        : h('p.leise', 'Dieser Browser bringt kein fertig geladenes Modell für Deutsch mit. Es fehlt dir nichts, die Fragen entstehen ohnehin nach festen Regeln.')),
    h('section.teil', h('h2', 'Beispielbereich'),
      imBeispiel()
        ? [h('p', 'Du bist im Beispiel. Alles darin ist erfunden und liegt getrennt von deinem Bestand.'), h('div.wege', h('button.neben', { type: 'button', onclick: setzeBeispielZurueck }, 'Auf Anfang setzen'), !wahl.faden && h('button.neben', { type: 'button', onclick: () => merkeWahl({ faden: true }) }, 'Faden wieder zeigen'), h('button.haupt', { type: 'button', onclick: () => wechsle('eigen').then(() => geh('#/')) }, 'Zum eigenen Bereich'))]
        : [h('p', 'Eine erfundene Woche mit sechs Leuten, zum Ausprobieren. Dein Bestand bleibt davon unberührt.'), h('div.wege', h('button.neben', { type: 'button', onclick: () => wechsle('beispiel').then(() => geh('#/freitag')) }, 'Beispielwoche öffnen'))]),
  )
}

let probe = null
async function pruefeBrowser() {
  const liste = []
  const wert = String(Math.random())
  const gemerkt = lage.s && !lage.s.ersatz && (await lage.s.merke('neu/probe', wert)) && lage.s.eingabe('neu/probe') === wert
  lage.s?.merke('neu/probe', undefined)
  liste.push(['Dauerhaft speichern', gemerkt, 'Ohne das ist nach dem Schließen alles weg. Sichere vorher als Datei.'])
  liste.push(['Tonnotizen aufnehmen', !!navigator.mediaDevices?.getUserMedia && 'MediaRecorder' in window, 'Tippen und das Diktat der Tastatur gehen trotzdem.'])
  liste.push(['Mehrere Fenster sofort abgleichen', 'BroadcastChannel' in window, 'Der Abgleich dauert dann bis zu zwei Sekunden.'])
  liste.push(['Text in die Zwischenablage legen', !!navigator.clipboard?.writeText, 'Dann bitte markieren und von Hand kopieren.'])
  liste.push(['Sprachmodell für Deutsch', await verfuegbar(), 'Wird nicht gebraucht. Die Fragen kommen aus festen Regeln.'])
  probe = liste
  zeichne()
}

const klapp = (titel, ...inhalt) => h('details', h('summary', titel), inhalt)
export function hilfe() {
  return h('main#inhalt.schmal.hilfe', kopfseite('Hilfe', 'Von der Notiz zum geprüften Wissen, in einer Woche.'),
    h('ol.ablauf',
      h('li', h('b', 'Montag bis Donnerstag festhalten.'), ' Ein Tipp auf eine Taste merkt Zeit und Ort. Stichworte oder eine kurze Tonnotiz helfen, müssen aber nicht sein.'),
      h('li', h('b', 'Entscheiden.'), ' „Für Freitag“ geht in die Runde, „Nur für mich“ nie. Ohne Entscheidung bleibt die Aufnahme liegen.'),
      h('li', h('b', 'Freitags mit dem Azubi reden.'), ' Er fasst deine Notizen zusammen, fragt nach und legt daneben, was am selben Anker schon steht. Je Thema sind das bis zu drei Rückfragen, dazu eine Seite zu Werkzeug, Aufpassen und Verletzungsgefahr und eine zum Vergleichen. Die Runde lässt sich an jedem Tag starten.'),
      h('li', h('b', 'Jemand anderes sieht drauf.'), ' In der App, als Datei oder als Nachricht. Wer die Datei bekommt, braucht die App nicht.'),
      h('li', h('b', 'Freigeben.'), ' Erst wenn alle drei Kriterien erfüllt sind, und nie durch die Person, die es festgehalten hat.')),
    klapp('Wie der Azubi rechnet',
      h('p', 'Der Azubi ist keine künstliche Intelligenz, sondern ein Satz fester Regeln. Er erfindet nichts: Jeder Satz im Baustein stammt aus einer Aufnahme, einer Antwort oder von Hand, und die Herkunft lässt sich einblenden.'),
      h('p', h('b', 'Bündeln: '), 'Aufnahmen einer Person kommen zusammen, wenn der erste Anker derselbe ist und dazu der Inhalt ähnelt oder die Zeit passt: eine halbe Stunde, oder erst die Störung und bis zu vier Stunden später die Lösung. Notizen verschiedener Leute bleiben getrennt, solange sie nicht Wort für Wort gleich sind.'),
      h('p', h('b', 'Vergleichen: '), 'Was am selben Anker schon steht, legt der Azubi neben deine Notiz, immer mit dem ganzen Text. Ob es dasselbe sagt, dazu passt oder widerspricht, sagst du. Er markiert, worin sich ähnliche Sätze unterscheiden, und stellt nach oben, was ihm verdächtig vorkommt: ein anderer Wert, „öffnen“ gegen „schließen“, ein anderer erster Schritt beim selben Fehlerbild oder verschiedener Rat zum selben Ding. Danach kommt, was deiner Notiz am ähnlichsten ist. Das ist nur ein Hinweis. Er übersieht Gegensätze, deshalb zählt sein Schweigen nicht als Antwort. Deine Antwort gilt den beiden Texten, die du dabei gesehen hast. Ändert sich einer, wird neu verglichen.'),
      h('p', h('b', 'Fragen: '), 'Zuerst Widersprüche, dann Sicherheit, dann woran man etwas erkennt, dann Bedingungen und typische Fehler. Gerechnet wird mit 40 Sekunden je Rückfrage, 20 für die gemeinsame Seite, 8 für jeden Eintrag zum Vergleichen, 6 für jeden, der in dieser Runde schon dran war, und 5 für jeden Tipp. Zu jedem Verdacht zählt eine Frage dazu, denn ein Widerspruch braucht noch einen Satz, außer der Azubi hat im Gespräch schon danach gefragt. Was über zehn Minuten hinausginge, bleibt für das nächste Mal.'),
      h('p', h('b', 'Hinweis auf Persönliches: '), 'Das ist eine Mustersuche nach Nummern, Mailadressen, Anreden und einigen Stichworten. Sie findet nicht alles und meldet manchmal Harmloses.')),
    klapp('Wann etwas als Wissen gilt',
      h('p', h('b', 'Vollständig: '), 'Anker, Erkennungsmerkmal, mindestens ein Schritt, Hilfsmittel, Sicherheit und Einstufung stehen da, und jemand anderes hat bestätigt, dass man es ohne Rückfrage versteht. „Keine nötig“ muss ausdrücklich gewählt sein.'),
      h('p', h('b', 'Widerspruchsfrei: '), 'Jemand hat jeden anderen Eintrag am selben Anker daneben gelesen und gesagt, ob er passt. Wo sich zwei Wege widersprechen, steht dabei, wann welcher gilt. Am Baustein steht, wer womit verglichen hat.'),
      h('p', h('b', 'Richtig: '), 'Jemand, der es selbst schon gemacht hat, hat es bestätigt.'),
      h('p', 'Sobald sich am Inhalt etwas ändert, zählen die alten Antworten und die Freigabe nicht mehr. Ein Nein sperrt, bis der Text geändert ist, dieselbe Person auf eine neue Karte mit Ja antwortet oder die Fachverantwortung den Einwand mit Begründung klärt. „Unsicher“ hilft nicht und schadet nicht. Sicherheitskritisches gibt nur jemand mit Fachverantwortung frei.')),
    klapp('Deine Daten',
      h('p', 'Alles liegt in diesem Browser auf diesem Gerät. Die Seite ruft nichts aus dem Netz ab und schickt nichts hinaus. Was hinausgeht, verschickst du selbst, und vorher siehst du genau, was es ist.'),
      h('p', 'Es gibt keine Anmeldung und kein Kennwort. Wer das Gerät in der Hand hat, kann alles lesen und jede Person auswählen. Namen sind selbst angegeben, auch in den Antworten.'),
      h('p', 'Auswertungen je Person gibt es nicht, weder Ranglisten noch Zähler noch Antwortzeiten.'),
      h('p', 'Browser löschen Daten manchmal von sich aus, etwa beim Aufräumen oder nach langer Pause. Speichere deshalb ab und zu eine Sicherung.')),
    klapp('Grenzen',
      h('ul', h('li', 'Tonnotizen werden nicht in Text umgewandelt. Der Azubi fragt dann, worum es ging. Wer spricht statt tippt, nimmt das Mikrofon der Tastatur, das schreibt gleich mit.'), h('li', 'Die Bestände mehrerer Geräte lassen sich nicht zusammenführen. Eine Sicherung ersetzt, sie mischt nicht.'), h('li', 'Per Doppelklick und über eine Website geöffnet hat die App zwei getrennte Bestände. In Firefox gehört der Bestand außerdem zum Ort der Datei: Nach dem Verschieben sieht er leer aus.'), h('li', 'Mailprogramme zeigen Kartendateien in der Vorschau nur als Text. Zum Antworten muss sie im Browser geöffnet werden.'), h('li', 'Verglichen wird am selben Anker. Wer denselben Kessel anders benennt, bekommt keinen Vergleich.'), h('li', 'Vorschriften, Normen und Betriebsanweisungen kennt die App nicht. Verglichen wird nur mit den eigenen Bausteinen.'), h('li', 'Frühere Fassungen eines Bausteins hebt die App nicht auf.'))),
    klapp('Was dieser Browser kann',
      probe ? h('ul.probe', probe.map(([was, da, sonst]) => h('li', { class: da ? 'ok' : 'offen' }, zeichen(da ? 'check' : 'x'), h('span', h('b', was), da ? ' geht.' : ` geht nicht. ${sonst}`)))) : h('p', 'Die Probe schreibt einen Wert, liest ihn und löscht ihn wieder.'),
      h('button.neben', { type: 'button', onclick: pruefeBrowser }, probe ? 'Noch einmal prüfen' : 'Browser prüfen')),
    klapp(`Fassung ${FASSUNG} und Lizenzen`, h('p', 'Die Freitagsrunde selbst steht unter keiner öffentlichen Lizenz. Fremd sind nur einzelne Symbole:'), h('pre.lizenz', { tabindex: 0, 'aria-label': 'Lizenztext' }, LIZENZEN)),
  )
}
