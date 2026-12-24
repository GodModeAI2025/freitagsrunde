# Freitagsrunde, der Human Flight Recorder

Wer an Anlagen, im Innendienst oder beim Kunden arbeitet, hält unter der Woche mit einem Tipp fest, was sonst nur im Kopf bliebe. Freitags macht ein kurzes Gespräch mit dem „Azubi“ daraus Bausteine, die jemand anderes prüft, bevor sie als Wissen gelten.

[App öffnen](index.html) · [Handbuch](docs/Handbuch.md) · [Prüfbericht](docs/Pruefung.md) · [Konzept](docs/Konzept.md) · Quelltext unter [`src/`](src)

![Start der Freitagsrunde im Beispielbereich: Fünf Aufnahmen stehen als Ausschläge auf einem Papierstreifen, orange Linien führen rechts zu den fünf Bausteinen, die daraus werden](docs/bild.png)

## Loslegen

1. `index.html` doppelklicken. Installiert wird nichts, eine Netzverbindung braucht die Seite nicht.
2. „Beispielwoche ausprobieren“ wählen. Ein Faden am oberen Rand sagt, was als Nächstes dran ist. Der Weg einmal ganz herum ist auf zehn Minuten ausgelegt und geht an jedem Wochentag.
3. Danach „Verlassen“ und „Selbst anfangen“: ein Kürzel, eine Rolle, fertig. Das Beispiel und der eigene Bestand kommen sich nicht in die Quere.

## Was die App kann

| Bereich | Was dort geht |
| --- | --- |
| Erfassen | Ein Tipp merkt Art, Zeit und den zuletzt benutzten Ort. Notiz oder Tonnotiz bis 60 Sekunden sind freiwillig. Danach entscheiden: „Für Freitag“ oder „Nur für mich“ |
| Woche | Das Wochenband mit allen Aufnahmen, darunter die Liste. Zeigt, was noch keine Entscheidung hat und wo etwas Persönliches stehen könnte |
| Freitag | Macht aus deinen Notizen Bausteine und fragt nach, was fehlt. Was am selben Anker schon steht, legt der Azubi daneben, und du sagst, ob es dasselbe ist, dazu passt oder widerspricht. Startet an jedem Tag |
| Prüfen | Karten beantworten, einen Antwortcode einfügen, Einwände klären. Wer einen Baustein festgehalten hat, sieht hier auch, was andere daran falsch finden und was nach einer Klärung eine neue Karte braucht |
| Wissen | Suchen und filtern, zwei Wege nebeneinander sehen, die Herkunft jedes Satzes einblenden, freigeben, drucken |

Eine Karte geht auf drei Wegen zu jemand anderem: in der App, als kleine HTML-Datei zum Anhängen an eine Mail oder als Nachrichtentext. Wer die Datei bekommt, braucht die App nicht und schickt am Ende einen Antwortcode zurück.

Der Azubi ist kein Sprachmodell. Er arbeitet nach festen Regeln und schreibt nur Sätze in einen Baustein, die jemand gesagt oder getippt hat. Wie er rechnet, steht im [Handbuch](docs/Handbuch.md#wie-der-azubi-rechnet) und in der Hilfe.

## Daten

Alles liegt in der Datenbank dieses Browsers (IndexedDB), auf diesem Gerät und unverschlüsselt. Die Seite ruft nichts aus dem Netz ab, ihre Sicherheitsrichtlinie sperrt es mit `connect-src 'none'`. Hinaus geht nur, was jemand selbst verschickt oder speichert, und davor steht eine Vorschau.

- Per Doppelklick und über eine Website geöffnet hat die App zwei getrennte Bestände. In Firefox gehört der Bestand außerdem zum Ort der Datei: Nach dem Verschieben sieht er leer aus.
- Karten, Antwortcodes und Sicherungen sind lesbarer Klartext.
- Browser räumen Daten manchmal von sich aus weg. Unter „Einstellungen“ lässt sich der ganze Bestand samt Tonnotizen als eine Datei sichern und wieder einlesen.

## Grenzen

- Eine Anmeldung gibt es nicht. Wer gerade arbeitet, wird ausgewählt, Namen sind selbst angegeben, auch in den Antworten. Einen Kennwortschutz hat die App ebenso wenig.
- Tonnotizen werden nicht in Text umgewandelt. Der Azubi fragt dann, worum es ging. Wer lieber spricht, nimmt das Diktat der Tastatur.
- Die Bestände mehrerer Geräte lassen sich nicht zusammenführen. Eine Sicherung ersetzt den Bestand, sie mischt ihn nicht. Teamräume fehlen.
- Ein eigener Sprachmodell-Server lässt sich nicht anbinden. Bringt der Browser selbst ein Modell für Deutsch mit, darf es auf Wunsch Fragen umformulieren, mehr nicht.
- Verglichen wird am selben Anker. Wer denselben Kessel anders benennt, bekommt keinen Vergleich.
- Der Azubi vergleicht Wörter und versteht sie nicht. Er übersieht Gegensätze (Beispiele im [Prüfbericht](docs/Pruefung.md#was-der-azubi-übersieht)), deshalb liest ein Mensch. Freigeben lässt sich ein Baustein erst, wenn jemand jeden anderen Eintrag am selben Anker daneben gesehen und geantwortet hat. Wer dabei nur durchtippt, hebelt das aus.
- Steht viel am selben Anker, passt weniger in eine Runde: ab 13 Einträgen oft nur noch zwei Themen, ab 27 meist nur eines, und ab 57 kann schon dieses eine länger dauern als die gedachten zehn Minuten.
- Vorschriften, Normen und Betriebsanweisungen kennt die App nicht. Verglichen wird nur mit den eigenen Bausteinen.
- „Hinweis auf Persönliches“ ist eine Mustersuche. Sie übersieht manches und meldet auch Harmloses.
- Mailprogramme zeigen eine Kartendatei in der Vorschau nur als Text. Antworten geht erst, wenn sie im Browser geöffnet ist.
- Der Verlauf eines Bausteins nennt, was wann geschah. Frühere Fassungen des Textes hebt die App nicht auf.
- Als App installieren (PWA) lässt sie sich nicht.

## Entwicklung

Node 24 oder neuer, Pakete mit festen Fassungen über `npm ci --ignore-scripts`. Die Browser für die Tests holt einmalig `npx playwright install`.

| Befehl | Was er tut |
| --- | --- |
| `npm run build` | baut `index.html` und `THIRD_PARTY_NOTICES.md` aus `src/` |
| `npm run check` | vergleicht die gebauten Dateien mit den Quellen und startet die Tests ohne Browser |
| `npm run speicher` | Datenbank, mehrere Fenster, Absturz, volle Platte, Sicherung |
| `npm run karte` | die Kartendatei für sich |
| `npm run qa` | die ganze Oberfläche samt Kreislauf mit echter Kartendatei |
| `npm test` | alles nacheinander |

Die drei Browserläufe gehen durch Chromium, Firefox und WebKit, immer einen nach dem anderen. Auswählen lässt sich mit `node tests/ui.mjs firefox Druck`, also Browser und Teil des Fallnamens.

`src/kern/` enthält die Regeln als reine Funktionen ohne DOM, `src/speicher.js` ist der einzige Weg in die Datenbank, `src/ansicht/` die Oberfläche. Die Kartendatei hat in `src/kartendatei/` ihren eigenen kleinen Bau und steckt fertig in der App. Was gelten soll, steht im [Vertrag](docs/Vertrag.md).

## Quellen und Lizenzen

Die Freitagsrunde selbst steht unter keiner öffentlichen Lizenz (`UNLICENSED`). Fremd sind nur einzelne Symbole aus Lucide, ihr Lizenztext steht in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) und in der Hilfe. Alle Beispiele sind erfunden, Übereinstimmungen mit wirklichen Anlagen oder Kunden wären Zufall.
