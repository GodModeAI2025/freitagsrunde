# Prüfbericht Freitagsrunde 0.1

Stand 24. Dezember 2026. Die Tests liefen an genau dieser Datei:

```
SHA-256  586be29fa0639da7f24c0b19ce2d958dcb7df8c6076ac9e97b588b2b40041947  index.html
```

Nachrechnen geht mit `shasum -a 256 index.html`. Nach jeder Änderung an `src/` gilt dieser Bericht nicht mehr.

## Womit geprüft wurde

macOS 27.3, Node 24.19.0, Playwright 1.66.1, axe-core 4.14.1.

| Browser | Fassung |
| --- | --- |
| Chromium | 160.0.8195.19, ohne Fenster |
| Firefox | 162.0 |
| WebKit | 27.2, der Motor von Safari, nicht Safari selbst |

Die Browser waren schon auf dem Rechner und gehören nicht zu der Fassung, die Playwright 1.66.1 selbst laden würde. Ein örtlicher Schalter hat sie eingesetzt. Es lief immer nur ein Browser zur Zeit, neben den Läufen eines anderen Projekts. Die App wurde per `file://` geöffnet.

## Ergebnis

| Befehl | Ergebnis |
| --- | --- |
| `node tools/build.mjs --check` | gebaute Dateien passen zu den Quellen, `index.html` hat 362 692 Bytes |
| `node --test 'tests/**/*.test.mjs'` | 781 von 781 |
| `node tests/ui.mjs` | 77 Fälle in Chromium, 75 in Firefox, 73 in WebKit, alle gut |
| `node tests/karte.mjs` | 5 Fälle, in allen drei Browsern gut |
| `node tests/speicher.mjs` | 15 Fälle, in allen drei Browsern gut |

Jede Reihe lief an dieser Datei einmal ganz. Die Prüfsumme war am Anfang und am Ende dieselbe.

Vier Fälle laufen nicht überall: Große Schrift lässt sich in WebKit nicht einstellen und das Mikrofon dort nicht nachahmen. Erzwungene Farben und das Diktat am Telefon prüft nur Chromium.

## Was die Fälle zeigen

**Regeln, ohne Browser.** Jede Zeile der Freigaberegeln aus dem [Vertrag](Vertrag.md) mit Gegenbeispiel: veraltete Antwort, Bestätigung durch die Person, die es festgehalten hat, offener Widerspruch, Sicherheitskritisches ohne Fachverantwortung, „Unsicher“, leere Angabe, Änderung nach der Freigabe. Dazu manipulierte Antwortcodes und Sicherungen sowie die Beispielwoche für jeden Wochentag und über den Jahreswechsel. Ein Test hält fest, dass jeder Satz im Entwurf in einer Quelle vorkommt.

**Der Prüfstein.** `tests/kern/pruefstein.test.mjs` schaltet die Erkennung von Gegensätzen ganz ab und schickt dann 210 Satzpaare durch die Runde, gegen den Bestand und in derselben Woche, in beiden Reihenfolgen. Keines landet in einem gemeinsamen Baustein, gilt als dasselbe oder steht als „Widerspruchsfrei“ da, bevor jemand geantwortet hat. Danach geht es andersherum: Jemand hat geantwortet, und einer der Texte ändert sich, während der andere Baustein abgelegt ist, an einem anderen Anker hängt, umgeordnet wird oder in einem dritten aufgegangen ist. Auf jedem dieser Wege ist der Vergleich wieder offen. Vom Schweigen der Regeln hängt also nichts mehr ab.

**Satzpaare.** `tests/kern/paare.test.mjs` prüft, was der Azubi dabei selbst bemerkt. Bei 156 Paaren muss er stutzen und tut es. Bei 34 darf er keinen Widerspruch sehen, bei 13 sagen beide Texte dasselbe in anderen Worten, und er behauptet nichts. Sieben Gegensätze übersieht er, sie stehen in `paare.mjs` unter `UEBERSEHEN`. Die Paare sind zum großen Teil dieselben, an denen die Regeln entstanden sind. Wie viele Gegensätze er in echten Notizen findet, sagt die Zahl nicht.

**Vergleichen.** Ein Eintrag und mehrere, mit und ohne Verdacht. Keine der drei Tasten ist vorausgewählt oder sticht hervor. Der Sammeltipp hält an, solange ein Verdacht keine eigene Antwort hat, und führt dorthin. Jede Antwort zählt nur für das, was beim ersten Blick dastand, auch bei einem einzelnen Eintrag, beim Umordnen und beim Klären. Hat sich dahinter ein Text geändert oder jemand anderes geantwortet, führt der erste Tipp nur dorthin. Ein Doppelklick und zweimal Enter zählen als einer. Was am selben Tag schon neben einem anderen Thema gelesen wurde, steht noch einmal ganz da. Am Baustein steht, wer womit verglichen hat oder was fehlt, und die Freigabe bleibt so lange gesperrt. Dazu „Dasselbe“ mit Zusammenführen und mit Getrenntlassen, und die neue Karte nach einer Klärung.

**Zusammenführen.** Ein eigenes Modell (`tests/kern/modell.mjs`) schreibt nur mit, was Menschen gesagt haben, und misst nach jedem Schritt an Status, Freigabe, Listen, Karte, Seite und Dialog nach. Es kennt die Rechenregeln der App nicht. Bei jedem `npm run check` spielt es 400 zufällige Abläufe mit 10 000 Schritten, dazu ein Gitter mit 1728 Ausgangslagen für das, was vorher zu einem Dritten gesagt war. Seit der zehnten Prüfung holt es auch Einordnungen zurück und liest mitten im Ablauf seine eigene Sicherung ein, manchmal mit Antworten ohne Abdruck wie in älteren Beständen. In allen drei Browsern läuft der Fall, in dem ein Dritter durch das Zusammenführen seine Freigabe verliert, vorher im Dialog steht und seinen Satz danach noch einmal bestätigt bekommt. Dazu kommen fünf neue: ein zweites Fenster, das noch am Aufgegangenen schreiben will, angefangene und mitgewanderte Klärungssätze, eine Ankündigung, die erst bei offenem Dialog dazukommt, die offene Frage danach, und eine Karte, die noch unterwegs ist.

**Der ganze Kreislauf.** Erfassen, Runde, Gespräch bis zum Entwurf, Kartendatei speichern, das Browserprofil schließen, die Datei in einem fremden Browser ohne die App beantworten, das Profil wieder öffnen, den Code samt Mailtext einfügen, freigeben. Danach eine Änderung am Text: Die Freigabe ist weg.

**Mehrere Fenster und Abstürze.** 90 Änderungen aus drei Fenstern, keine ging verloren. In Chromium und Firefox sieht das andere Fenster eine Änderung nach wenigen Millisekunden, in WebKit nach etwa anderthalb Sekunden, weil es dort per Doppelklick keinen direkten Kanal zwischen den Fenstern gibt. Nach drei erzwungenen Abstürzen mitten im Tippen war jede bestätigte Eingabe noch da. Zwei Fenster, die dasselbe Feld ändern, fragen nach.

**Sicherung.** Hin und zurück mit Tonnotiz. 15 kaputte Dateien wurden abgelehnt, der Bestand blieb jedes Mal stehen.

**Barrieren und Maße.** 25 Ansichten bei 320, 390, 768 und 1440 px: nichts ragt hinaus, kein Ziel ist kleiner als 44 px. 100 Läufe von axe je Browser, bei 390 und 1440 px, hell und dunkel, ohne Befund. Mit doppelt so großer Schrift bleiben zehn Ansichten bei 320 und 390 px ohne Querscrollen, und eine lange Meldung lässt die halbe Seite frei. Dazu die wichtigsten Zustände mit erzwungenen Farben.

**Tastatur.** Vom Start über die Runde bis zur ersten Antwort, dazu Suche und ein Dialog samt Rückweg. In WebKit mit der Wahltaste, so wie Safari es ab Werk verlangt. Den Rest des Kreislaufs hat der Test mit der Maus bedient.

**Fehler.** Ein absichtlich geworfener Fehler führt zu einer ruhigen Meldung, die App bleibt bedienbar. Bei gesperrter Datenbank läuft sie im Arbeitsspeicher und sagt das dauerhaft. Kein Fall außer diesem darf etwas auf die Konsole schreiben oder ins Netz greifen, sonst scheitert er.

**Von früheren Dateien.** Die folgenden fünf Absätze gehören zu `3bc89bae…` und wurden nicht wiederholt. An `443e8d1c…`, der Datei vor der achten Prüfung, ist zweierlei nachgemessen: Ein Tipp in einer Liste mit 50 Einträgen dauert in Chromium 6 bis 9 ms, an der Datei davor 52 bis 57, zweimal im Wechsel gemessen. Und die angekündigten Minuten der Beispielwoche sind dieselben geblieben.

**Tempo.** Ein erzeugter Bestand mit 500 Aufnahmen, 440 Bausteinen und 1259 Verbindungen, je Browser einmal gemessen, während auf dem Rechner noch andere Läufe rechneten:

| | Chromium | Firefox | WebKit |
| --- | --- | --- | --- |
| Freitag öffnen | 1,8 s | 2,0 s | 1,4 s |
| Runde starten | 1,8 s | 2,4 s | 1,6 s |
| ein Tastendruck im Gespräch | 4 ms | 6 ms | 5 ms |
| eine Antwort abschicken | 203 ms | 504 ms | 300 ms |

Das ist mehr als im Bericht davor, liegt aber an der Last. Die alte und die neue Datei im Wechsel, in Chromium: 1,7 und 1,6 s gegen 1,5 s für „Freitag öffnen“, 1,7 s bei beiden für den Start. Langsamer wird es erst bei sehr vielen Verbindungen. 1000 Bausteine mit 19 500 davon zu bewerten dauert ohne Oberfläche 3,4 bis 3,7 s, vorher waren es 2,3 bis 2,5 s.

**Die Beispielwoche in Eile.** Alle vier Rollen mit Rekorder in Chromium bei 390 px, jede Frage und jede Lücke übersprungen, der Rest mit so wenig Tipps wie möglich. Zählt man Start, Tasten und den Weg zum nächsten Thema mit, sind das:

| Rolle | Themen | Tipps | angekündigt |
| --- | --- | --- | --- |
| Montage | 5 | 50 | 10 Minuten |
| Mechatronik | 3 | 30 | 6 Minuten |
| Innendienst | 2 | 14 | 4 Minuten |
| Außendienst | 3 | 20 | 5 Minuten |

Je Thema kommt höchstens eine Station zum Vergleichen. Wie lange ein Mensch dafür braucht, ist damit nicht gemessen.

**Drei Wochen am Stück.** Vier Leute, drei Freitage, in Chromium gespielt, mit denselben Notizen an der alten und der neuen Datei. Nach Bewegung, Spannung oder Druck fragt der Azubi noch in 4 von 37 Fragen statt in 12 von 39, und jedes Mal steht „Presse“ in der Notiz selbst und nicht nur im Anker. Kein Titel kommt doppelt vor, vorher gab es drei Gruppen gleicher Titel. Dieselbe Liste war beim zweiten Mal zugeklappt und deshalb kürzer. Das ist nicht mehr so, siehe Fund 1 der sechsten Prüfung.

**Wechsel der Fassung.** Mit zwei echten älteren Dateien (`684e352c…` und `9d5d3881…`) zwei Wochen gearbeitet, bis 6 Bausteine, 5 Freigaben und ein halb getippter Satz dalagen. Dann diese Datei an dieselbe Stelle gelegt und die alte Sicherung in ein frisches Profil eingelesen, beides in Chromium. Die Freigaben blieben, das Gespräch ging weiter, der Vergleich mit dem alten Bestand kam, und ein wartender Baustein ließ sich freigeben. Ein Baustein, in dem zwei Leute Gegenteiliges gesagt hatten, steht jetzt unter „Noch einmal ansehen“. Der halb getippte Satz ist nur an derselben Stelle noch da, die Sicherung nimmt ihn nicht mit.

**Bilder.** 32 Aufnahmen aus Chromium, acht Zustände, die sich geändert haben, bei 390 und 1440 px, hell und dunkel. 20 davon sind angesehen, jeder Zustand mindestens zweimal. Dabei fiel auf, dass „Trotzdem zusammenführen“ und „Gehört zusammen“ in der auffälligen Farbe standen. Beide sind jetzt so ruhig wie die Taste daneben.

## Gegenprüfung

Eine weitere unabhängige Prüfung hat sich die Behebung der zehnten an der Datei `56da4f70…` angesehen. Die 19 Funde von dort sind behoben, zwei davon nur zum Teil. Neu gefunden hat sie einen mittleren und sechs kleine. Der mittlere und zwei der kleinen waren erst durch die Behebung entstanden.

| Fund | Jetzt |
| --- | --- |
| Hatte jemand zu beiden Bausteinen eine Klärung angefangen, standen nach dem Zusammenführen beide Sätze im Feld, gespeichert wurde nur der erste, und der zweite war weg | Gespeichert wird, was im Feld steht |
| Ein Klärungssatz, der nach dem Umordnen nur noch ruht, steht nach dem Zusammenführen auch im Verlauf nicht mehr, wenn der andere Baustein mit demselben Dritten im Widerspruch steht | Nicht geändert, siehe unter „Wo die App vom Vertrag abweicht“ |
| „Noch unterwegs“ bot zu einem Aufgegangenen „Datei noch einmal“ an, obwohl die App das ablehnt, und zeigte Karten, die in der App niemand mehr beantworten kann | Die Taste fehlt dort, und nur verschickte Karten stehen noch da |
| Eine angefangene Änderung am Aufgegangenen war nach „Dorthin“ kaum wiederzufinden | Der gemeinsame Baustein nennt sie und führt hin |
| Zwei eingebaute Fehler bemerkte kein Kerntest | Zwei neue Tests, beide Fehler fallen jetzt auf |
| „Ablegen“ aus einem Fenster mit altem Bestand lehnte ohne „Dorthin“ ab | Es prüft wie die anderen Wege am frischesten Bestand |
| Hervorgeholt, danach beim gemeinsamen herausgelöst: Aus derselben Notiz wäre in der nächsten Runde ein dritter Baustein geworden | Die Aufnahme gehört dann wieder dem Hervorgeholten |

Zu jeder Änderung bis auf die beim Ablegen gibt es einen Test, der vorher scheiterte oder an einem eingebauten Fehler scheitert. Diese letzte Behebung hat niemand anderes mehr geprüft.

Ein Rest aus der zehnten Prüfung bleibt: Fehlt dem gemeinsamen Baustein außer der offenen Frage noch etwas anderes, nennt sie nach der Meldung nur noch seine eigene Seite und keine der Übersichten.

## Zehnte Prüfung

Zwei unabhängige Prüfungen haben sich den neuen Aufbau an der Datei `9922c315…` angesehen, eine den Kern und eine die Bedienung in allen drei Browsern. Sie fanden neun und zehn Schwächen, einige davon dieselben von zwei Seiten. Alle ließen sich nachstellen. Zu jedem Fehler gibt es einen Test, der an der alten Datei scheiterte, in `tests/kern/zehnte-pruefung.test.mjs` oder in `tests/ui.mjs`. Die Behebung hat danach eine dritte Stelle geprüft, siehe oben. Die Zahlen in diesem Abschnitt gehören zur Datei `56da4f70…`.

Die meisten kamen aus zwei Lücken im Aufbau. Wer in wem aufgeht, las die App an der Richtung der Verbindung ab, und die dreht sich, sobald der andere gefragt ist. Jetzt entscheidet das Alter. Und an einen Aufgegangenen konnte ein zweites Fenster weiter schreiben, die App meldete Erfolg, und nirgends zählte es. Jetzt lehnt der Kern das überall ab und nennt den Weg zum gemeinsamen Baustein.

| | Fund | Jetzt |
| --- | --- | --- |
| Kern 1 | Der ältere, freigegebene Baustein ging im jüngeren auf, und seine Freigabe war ohne Hinweis weg | Der jüngere geht im älteren auf. Ist er freigegeben, sagt es der Dialog |
| Kern 2 | Ein Klärungssatz, den ein anderes Fenster mitgebracht hatte, wurde ohne „Gerade geändert“ überschrieben | Der Satz gehört zur Fassung, der erste Tipp führt nur hin |
| Kern 3 | „Zurückholen“ nach einem Zusammenführen im anderen Fenster ließ einen offenen Widerspruch verschwinden | Es wird abgelehnt, sobald seither jemand in einem der beiden aufgegangen ist |
| Kern 4 | Eine Klärung ohne Berechtigung aus einer fremden Datei wurde durch das Zusammenführen gültig | Sie bleibt ungültig, und jemand muss sie bestätigen |
| Kern 5 | Ein ruhender Klärungssatz stand plötzlich an einem Paar, zu dem ihn niemand geschrieben hatte | Er bleibt beim neueren |
| Kern 6 | Aus einer gebauten Datei mit vielen Klärungen entstand beim Einlesen ein Satz, den der Speicher nicht annimmt | Die Datei wird abgelehnt |
| Kern 7 | „Dasselbe“ aus einem älteren Bestand galt trotz neuem Text weiter | Es bekommt vorher seinen Abdruck |
| Kern 8 | 14 von 46 absichtlich eingebauten Fehlern bemerkte kein Test | Siehe unten |
| Kern 9 | Ein Kommentar und ein Satz im Vertrag versprachen beim Einlesen mehr, als der Kern hielt | Bei gleichem Rang entscheidet die Kennung, und der Vertrag sagt, was gilt |
| Bedienung 1 | „Widerspricht sich“ aus dem zweiten Fenster landete nur am Aufgegangenen, und die App meldete Erfolg | Sie lehnt ab und bietet „Dorthin“ an. Das gilt auch für Klären, Antworten, Bearbeiten, Herauslösen und „Gehört zusammen“ |
| Bedienung 2 | Stand im Feld schon etwas Angefangenes, wurde der Satz einer anderen Person ungesehen ersetzt | Er steht über dem Feld und bleibt beim Speichern erhalten |
| Bedienung 3 | „Ablegen“ im zweiten Fenster überschrieb, wohin der Baustein aufgegangen war | Wer schon abgelegt ist, lässt sich nicht noch einmal ablegen |
| Bedienung 4 | Von einer offenen Frage nach dem Zusammenführen erfuhr niemand | Die Meldung nennt sie, und unter „Prüfen“ steht sie auch an einem anderen Anker |
| Bedienung 5 | Eine halb getippte Klärung war nach dem Zusammenführen weg | Sie steht beim gemeinsamen im Feld |
| Bedienung 6 | „Seit der Klärung hat sich ein Baustein geändert“ stand da, obwohl sich kein Text geändert hatte | Da steht jetzt, dass sie nach dem Zusammenführen noch niemand bestätigt hat |
| Bedienung 7 | Eine Ankündigung, die erst bei offenem Dialog dazukam, hielt den Tipp nicht auf | Der erste Tipp führt nur hin |
| Bedienung 8 | „Zurückholen“ wirkte nach dem Zusammenführen nur am Aufgegangenen | Abgelehnt mit Weg zum gemeinsamen |
| Bedienung 9 | Nach dem zweiten Zusammenführen stand das Gespräch doppelt da | Jede Frage steht einmal da, mit der jüngeren Antwort |
| Bedienung 10 | Sieben Kleinigkeiten: alter Titel am Abgelegten, zwei Titel in einer Meldung, gleiche Titel im Dialog, eine Karte, die unter „Noch unterwegs“ verschwand, kein Wort über offene Widersprüche beim Versand, eine verlorene Antwort im Gespräch, Umbrüche und Meldung bei doppelter Schrift | Behoben bis auf eines: Bei doppelter Schrift liegt die Meldung weiter über dem, was gerade darunter steht, bis man sie schließt. Sie nimmt jetzt höchstens die halbe Seite ein und reicht nicht mehr über den oberen Rand hinaus |

**Eingebaute Fehler.** Die Prüfung des Kerns hatte an 46 Stellen je einen Fehler eingebaut, und 14 davon bemerkte kein Test. Mit den neuen Tests fallen 45 auf. Der letzte steckte in einer Zeile, die nichts bewirkte, und die ist gelöscht. 17 weitere, eingebaut in das, was jetzt neu ist, fallen ebenfalls alle auf.

**Zufallsläufe.** 60 000 Abläufe von den Startwerten 910 000, 1 310 000 und 2 100 000 aus, mit 1 500 000 Schritten, 101 236 Zusammenführungen, 26 476 Mal „Zurückholen“ und 40 715 eingelesenen Sicherungen, dazu das Gitter mit 13 824 Lagen. Alles hielt. Der erste Anlauf war an zwei Stellen rot, und beide Male irrte das Modell: Nach „Zurückholen“ stellte es auch wieder her, was seither jemand an einem anderen Paar gesagt hatte. Die App tat das zu Recht nicht. Das Modell ist berichtigt, und dieselben zwei Abläufe sind im neuen Lauf enthalten.

**Die Skripte der beiden Prüfungen** liefen am Ende noch einmal. Die zur Bedienung alle in Chromium, die drei zu mehreren Fenstern, zu Klärungssätzen und zu Ketten auch in Firefox und WebKit. Kein Fund kam wieder. In WebKit ließ sich viermal genau in dem Augenblick tippen, in dem das andere Fenster schon zusammengeführt hatte, in Firefox einmal. Jedes Mal lehnte die App ab, und am Bestand änderte sich nichts. Die Skripte melden diese Stellen trotzdem als Abweichung, weil sie den neuen Wortlaut nicht kennen.

Die Funde 1 bis 3 zum Kern spielt ein eigenes Skript in Chromium nach, und alle drei sind weg. Der Zufallslauf dieser Prüfung lief mit 24 000 Abläufen, an zwei Stellen angepasst: Der jüngere geht im älteren auf, und wer aufgeht, zählt zu denen, die etwas verlieren. Der fremde Klärungssatz, den er an der alten Datei zwölfmal meldete, kommt nicht mehr vor. Neu ist eine Meldung, einmal in 24 000 Abläufen: Entsteht durch das Zusammenführen ein Text wieder, zu dem es schon eine Klärung gab, fragt die App noch einmal nach. Das ist Absicht, eine Klärung, die gerade nicht gilt, soll durch das Zusammenführen nie gültig werden. Was er sonst noch meldet, meldet er auch an der alten Datei, und es folgt aus der Tabelle im Vertrag.

Ein Rest fiel nebenbei auf und war schon an der alten Datei so: Holt jemand den Aufgegangenen wieder hervor, ist seine Aufnahme weiter mit dem gemeinsamen Baustein verknüpft statt mit ihm. Das ist so geblieben, erst beim Herauslösen kommt sie zu ihm zurück.

**Bilder.** 16 Aufnahmen aus Chromium zeigen den Dialog, die Meldung danach, „Prüfen“ und den Versand bei 1280 und 390 px, drei davon mit doppelter Schrift. Angesehen sind 15 ganz und von der längsten ein Ausschnitt, vier davon vor der letzten Neuaufnahme.

## Neunte Prüfung

Eine unabhängige Prüfung der Datei `2e97694b…` fand neun Schwächen, alle beim Zusammenführen und bei dem, was danach mit den Beteiligten geschieht. Zu jeder gibt es Tests, die dort scheiterten (`tests/kern/neunte-pruefung.test.mjs`). Den neuen Aufbau haben danach zwei andere nachgesehen, siehe oben. Das Modell stammt von anderer Hand als die Behebung, beide folgen demselben Entwurf. An einer Stelle ist es beim Bau berichtigt: Wer einen Widerspruch klärt, den ein Zusammenführen mitgebracht hat, bestätigt ihn damit auch für dieses Paar. Auch der Test zu Fund 7 ist berichtigt. Er suchte ein Paar ohne Antwort unter den Zusammenhängen, solche Paare stehen aber oben in der Vergleichsliste. Jetzt zählt er beide Stellen.

Bis dahin zogen Verbindungen beim Zusammenführen vom neueren zum älteren Baustein um, und acht Hilfen entschieden, welche geht, bleibt oder Platz macht. Jede Prüfung fand darin eine neue Lücke. Jetzt zieht nichts mehr um. Der Abgelegte behält seine Verbindungen. Was zwischen dem gemeinsamen Baustein und einem Dritten gilt, wird aus beiden Seiten neu gerechnet, nach einer Tabelle, die im [Vertrag](Vertrag.md) steht. Und ob jemand aufgegangen ist, steht als eigene Angabe da. Früher wurde es aus „Dasselbe“ und „Abgelegt“ erraten.

| | Fund | Jetzt |
| --- | --- | --- |
| 1 | War der Dritte beim Zusammenführen abgelegt, ging ein offener Widerspruch zu ihm still verloren, und zwei Bausteine galten wieder als freigegeben | Der Widerspruch steht danach am gemeinsamen Baustein, egal ob der Dritte gerade abgelegt ist |
| 2 | Die Seite verschwieg den Widerspruch zu einem von Hand abgelegten Baustein samt Klärungssatz, die Karte zeigte ihn | Blatt, Karte und Ausdruck nehmen die Sätze aus derselben Funktion |
| 3 | „Weiter geht es dort“ führte zum falschen Baustein, wenn der richtige später von Hand abgelegt war | Der Verweis folgt der gespeicherten Angabe |
| 4 | Eine offene Frage an einem anderen Anker fiel weg, und der gemeinsame Baustein ließ sich freigeben | Die Frage bleibt, und zwar bei allen, die sie noch schulden |
| 5 | Am zurückgeholten Baustein stand ein Klärungssatz, den jemand zu einem anderen Paar geschrieben hatte | Am Abgelegten wird nichts geändert |
| 6 | Zwei Klärungen zum selben Dritten blieben zwei Einträge, und wer einen umordnete, hatte zwei verschiedene Antworten | Ein Eintrag mit beiden Sätzen |
| 7 | Eine alte Sicherung mit doppelten Verbindungen behielt sie | Beim Einlesen wird aus ihnen eine. Ein Widerspruch geht vor, kein Satz verschwindet |
| 8 | Ein Dritter verlor seine Freigabe, und der Dialog sagte „Inhaltlich kommt nichts dazu“ | Der Dialog nennt jeden, der die Freigabe oder zählende Antworten verliert, mit Namen. Eine neue Frage gehört dem gemeinsamen Baustein, der Dritte bleibt freigegeben |
| 9 | Wer zurückgeholt wurde, war trotz „Widerspricht sich“ gleich wieder freigegeben | Der Widerspruch steht noch bei ihm |

Vor dem Bau ist die Tabelle ganz durchgerechnet, 2028 Zellen. 69 davon hätten an einem anderen Anker jemanden freigegeben, der noch eine Frage offen hatte, und drei Zeilen sind deshalb berichtigt. Der fertige Kern stimmt in allen Zellen mit der Tabelle überein, jede in vier Lagen der Verbindungen.

Ohne Oberfläche liefen mit den Quellen von `9922c315…` 24 000 zufällige Abläufe von 24 weiteren Startwerten aus, mit 600 000 Schritten und 43 121 Zusammenführungen, dazu das Gitter in allen acht Spielarten mit 13 824 Lagen. Alles hielt. Ein früherer Lauf fand einen Fehler im neuen Aufbau, bevor er fertig war: Entsteht beim Zusammenführen ein Text wieder, zu dem es schon eine Antwort gab, muss sie auch wieder gelten. Die Skripte der neunten Prüfung liefen ebenfalls noch einmal, an die neuen Aufrufe angepasst. Ihr Zufallslauf mit 30 000 Abläufen meldet zwei Antworten, die er selbst nicht mitgeschrieben hat. Beide ergeben sich richtig aus der Tabelle und dem, was vorher gesagt war.

Derselbe Lauf brachte einen Absturz im Kern zutage, den es schon vorher gab. Ein Baustein geht auf, wird hervorgeholt, geändert und geht noch einmal auf: Dann trugen zwei Schritte dieselbe Kennung, und beim nächsten Zusammenführen brach die Rechnung ab. Jetzt bekommt der zweite eine eigene, und Bestände, in denen das schon passiert ist, lassen sich weiter zusammenführen.

Zu bedenken:

- Mehrzeilige Klärungen stehen auf Blatt und Karte jetzt Zeile für Zeile nach dem Alphabet. Am Eintrag unter „Was damit zusammenhängt“ behalten sie ihre Reihenfolge.
- Bausteine mit einer mehrzeiligen Klärung oder mit demselben Satz an zwei Einträgen haben nach dem Wechsel der Fassung einen anderen Stand. Ihre Freigabe und ihre Karten müssen einmal erneuert werden.
- In älteren Beständen fehlt die neue Angabe. Früher Zusammengeführtes gilt dort als von Hand abgelegt, ohne „Weiter geht es dort“. Beim gemeinsamen Baustein fragt die App noch einmal, ob die Aufnahmen zusammengehören, auch wenn das schon jemand gesagt hatte.
- Doppelte Verbindungen räumt nur das Einlesen auf. In einem Bestand, der im Browser liegen bleibt, stehen sie weiter da. Wer eine Sicherung speichert und gleich wieder einliest, ist sie los.

Drei Tests der achten Prüfung erwarteten, dass Verbindungen umziehen oder doppelt bleiben, und sind angepasst. 16 Bilder aus Chromium zeigen den Dialog, die Seite des Abgelegten und zwei Dritte, hell und dunkel bei 1280 und 390 px. Alle sind angesehen.

## Achte Prüfung

Eine unabhängige Prüfung der Datei `443e8d1c…` fand vier Reste. Zu jedem gibt es einen Test, der dort scheiterte. Ein fünfter Fund kam beim Schreiben der Tests dazu. Die Behebung hat die neunte Prüfung nachgesehen. Fund 2 war damit nicht erledigt und ist dort neu gelöst, die Spalte „Jetzt“ beschreibt den Stand von damals.

| | Fund | Jetzt |
| --- | --- | --- |
| 1 | Wer seine Antworten ändern wollte und dabei im zweiten Fenster die eigene Notiz von 60 auf 80 Nm berichtigte, bestätigte mit zweimal „Festhalten“ die alten Antworten für den neuen Text | Angekreuzt ist nichts mehr, und jeder Eintrag braucht eine eigene Antwort |
| 2 | Nach dem Zusammenführen stand derselbe dritte Eintrag zweimal da, mit zwei Antworten, die beide galten. Neben einem offenen „Widerspricht sich“ fragte die Liste noch einmal | Je Paar bleibt eine Antwort. Ein Widerspruch geht vor, samt seinem Satz, und die Antwort daneben entfällt. Stimmen beide überein, steht die zweite weiter beim abgelegten Baustein. Zwei Widersprüche bleiben beide, wenn sonst ein Satz verschwände |
| 3 | In den 0,6 Sekunden Ruhe färbte eine Klasse für die Linien im Wochenband die ganze Seite mit | Sie gilt nur noch den Linien |
| 4 | Wer nach „Dasselbe“ über „Bearbeiten“ zwei Sätze angleichen sollte, sah dort nur noch den eigenen | Beide stehen oben auf der Seite, bis sie gleich lauten |
| 5 | „Weiter geht es dort“ am abgelegten Baustein war nur 20 px hoch | Es ist eine Taste mit 44 px |

Zu Fund 2 liefen damals 5000 zufällige Abläufe ohne Oberfläche, und keiner meldete einen Widerspruch, der zu Unrecht verschwand. Die neunte Prüfung fand trotzdem einen solchen Weg. Diese Läufe belegen also nichts mehr, es zählen die unter der neunten Prüfung.

Zwei ältere Tests erwarteten zwei Verbindungen zum selben dritten Baustein und sind angepasst. In einem davon fragte die App nach dem Zusammenführen neu, obwohl der Widerspruch noch offen war. Das tut sie nicht mehr.

## Siebte Prüfung

Eine unabhängige Prüfung der Datei `79cc54e6…` fand fünf Schwächen. Zu jeder gibt es einen Test, der dort scheiterte, ohne Browser oder in Chromium. Jeder Ablauf ist an `443e8d1c…` noch einmal gespielt, in Chromium, Firefox und WebKit. Ohne Oberfläche liefen nur Fund 5 und der Tipp ohne Notiz aus Fund 2. Zweimal Enter in Firefox zeigt der feste Fall in `tests/ui.mjs`, beim Nachspielen kam dort kein Tastendruck an, an der alten Datei auch nicht.

Die gemeinsame Ursache der Funde 1 und 4: `blick` war zwar schon die einzige Stelle, durch die jede Antwort geht, sie bekam aber nicht alles zu sehen, was auf dem Bildschirm stand. Sie kannte die beiden Texte. Was zwischen ihnen schon geantwortet war, kannte sie nicht. Die angekreuzte Wahl kam aus einem Vorrat, den niemand mehr mit dem heutigen Stand verglich, und eine einzige Handbewegung konnte zweimal hindurchgehen. Jetzt gehört die bisherige Antwort samt Klärung zu dem, was `blick` sich merkt, und nach jeder neuen Frage und jedem Tipp ruhen die Tasten 0,6 Sekunden.

| | Fund | Jetzt |
| --- | --- | --- |
| 1 | „Ändern“ und „Festhalten“ überschrieb ein „Widerspricht sich“ samt Klärung, das inzwischen jemand anderes gegeben hatte | Der Eintrag trägt „Gerade geändert“ und zeigt die fremde Antwort mit ihrem Satz. Angekreuzt ist nichts mehr. Ohne eigene Antwort wird nichts geschrieben |
| 2 | Nach dem Zusammenführen blieb der Titel stehen, oben 60 Nm, im Schritt 80. Ein Tipp ohne Notiz hieß für immer „Presse 9: Störung“. Am Rand stand der abgelegte Baustein als „Entwurf“ mit dem Hinweis, ein Text habe sich geändert | Der Titel entsteht beim Zusammenführen neu, und die App nennt ihn vorher. Die Art der Aufnahme gilt als automatischer Titel. Am Rand steht nur noch „Dasselbe“, und wer dort beide Texte ansieht, liest beim abgelegten „Abgelegt“ |
| 3 | Zwei Sätze mit demselben Sinn endeten nach „Dasselbe“ in einer Sackgasse | Gesperrt bleibt es. Die Meldung nennt beide Sätze und den Weg: angleichen oder stehen lassen. „Bearbeiten“ führt zum eigenen Baustein |
| 4 | Ein Doppelklick oder zweimal Enter galt als zwei Tipps und bestätigte, was erst der erste gezeigt hatte | Der zweite zählt nicht |
| 5 | Die Dauer rechnete für schon Gelesenes mit zwei Sekunden, als wäre es noch zugeklappt | Sechs Sekunden. Mit 16 Einträgen am Anker passen damit zwei statt drei Themen in die Runde |

Beim Durchgehen aller Wege kamen vier Löcher dazu, die niemand gemeldet hatte. Sie sind zu, gesehen in allen drei Browsern:

- „Gehört zusammen“ bestätigte auch Aufnahmen, die ein Zusammenführen im zweiten Fenster gerade erst dazugebracht hatte.
- Ein Doppelklick auf „Festhalten“ unter Hilfsmittel und Sicherheit konnte schon eine Antwort im Vergleich treffen, der darunter auftauchte.
- Standen am Baustein zwei offene Klärungen, beantworteten zwei schnelle Klicks beide.
- „Zurückholen“ nach dem Umordnen räumte eine Klärung weg, die jemand im zweiten Fenster gerade dazu geschrieben hatte.

Ohne Oberfläche liefen 1600 zufällige Abläufe mit je 60 Schritten, 650 davon mit abgeschalteter Erkennung und 300 mit einem Bestand, dem ältere Angaben fehlen. Kein Paar galt ohne eigene Antwort als verglichen, kein Widerspruch verschwand, und kein automatischer Titel nannte etwas, das nicht mehr dastand. An der Datei davor zeigte dieselbe Suche schon in 150 Abläufen solche Titel.

Ältere Tests erwarten jetzt den neuen Wortlaut der beiden Meldungen. Einer lässt der Runde für ein zweites Thema mit denselben Einträgen vier statt drei Minuten mehr, weil das zweite Lesen länger zählt.

Der Weg über „Bearbeiten“ steht auch bei echten Gegensätzen da, etwa Stufe 2 gegen Stufe 3, wenn jemand sie für dasselbe erklärt. Sicher auseinanderhalten kann der Azubi die beiden Fälle nicht. Wer dort angleicht, ändert einen Text, und verglichen wird neu.

Offen bleibt: Von 20 Satzpaaren mit demselben Sinn lassen sich 9 gleich zusammenführen, bei 11 muss erst jemand einen Satz angleichen. Trägt ein Baustein aus einer älteren Fassung schon einen überholten Titel, hält die App ihn für selbst geschrieben und lässt ihn stehen.

## Sechste Prüfung

Eine unabhängige Prüfung der Datei `3bc89bae…` fand sieben Schwächen. Zu jeder gibt es einen Test, der dort scheiterte, ohne Browser oder in Chromium. Jeder Ablauf aus dem Fund ist danach noch einmal gespielt, in Chromium, Firefox und WebKit, zuletzt an `443e8d1c…`. Der zu Fund 4 endet dort schon beim ersten Zusammenführen. Er lief deshalb zusätzlich mit einem Text, bei dem dieses erlaubt ist, und das zweite blieb gesperrt.

Die gemeinsame Ursache: Ob jemand die Texte wirklich vor sich hatte, prüfte jeder Weg anders. Die Liste merkte sich die Fassungen beim Öffnen, zählte aber auch Zugeklapptes. Umordnen, Klären und Zusammenführen merkten sie sich bei jedem Neuzeichnen neu, und nach jeder Änderung wird neu gezeichnet. „Gehört zusammen“ prüfte nichts. Jetzt geht jede dieser Antworten durch eine einzige Stelle (`blick` in `src/ansicht/verbindung.js`). Sie behält die Fassungen vom ersten Blick, und beim Schreiben wird in derselben Transaktion noch einmal verglichen.

| | Fund | Jetzt |
| --- | --- | --- |
| 1 | „Alles passt zusammen“ galt auch für zugeklappte Einträge, sogar Wochen später | Nichts ist zugeklappt, wofür der Tipp gilt. Schon Gelesenes steht darunter in einer zweiten Liste, und nur, wenn es vom selben Tag ist |
| 2 | Die Klärung fragte nach einem Satz, den es nicht mehr gab, und galt für Texte, die sich beim Tippen änderten | Beide Texte stehen so da, wie sie heute lauten. Ändert sich einer, führt der erste Tipp nur hin, und der getippte Satz bleibt stehen |
| 3 | „Schieber öffnen“ und „Schieber schließen“ ließen sich nach „Dasselbe“ zusammenführen | Gesperrt. Von den 312 Richtungen der 156 Paare, bei denen der Azubi stutzt, gehen noch 20 durch. In allen stehen nur dieselben Wörter anders oder die Schritte in anderer Reihenfolge |
| 4 | Beim Zusammenführen dreier Bausteine verschwand ein offenes „Widerspricht sich“ | Es bleibt und sperrt, bis es jemand klärt oder umordnet. Verschiedene Antworten zum selben dritten Baustein gelten nicht weiter, die Frage kommt neu |
| 5 | Oben stand 60 Nm, im Schritt darunter 80 | Der Titel geht mit dem Text mit, auch nach „Gehört nicht dazu“. Einen selbst geschriebenen rührt niemand an |
| 6 | „Braucht eine neue Karte“ fehlte in zwei Fällen und stand in zwei anderen grundlos da | Es zählt nur, ob Freigabe oder Antwort zum heutigen Stand gehören. Fehlt vorher noch etwas, steht es in der Zeile |
| 7 | Bei einem einzelnen Eintrag galt der Tipp für einen Satz, der sich außerhalb des Bildes geändert hatte | Der erste Tipp führt hin, erst der zweite gilt |

Nicht gemeldet, aber mitgeprüft, in allen drei Browsern: „Gehört zusammen“ mit einer Änderung aus dem zweiten Fenster, und eine Änderung, die genau zwischen Zeichnen und Tipp liegt, bei Einzelantwort, Klärung und Zusammenführen. Jedes Mal wurde nichts geschrieben, und die App bat, noch einmal hinzusehen.

Dazu 2000 zufällige Abläufe mit je 60 Schritten ohne Oberfläche, 1500 davon mit abgeschalteter Erkennung. Kein Paar galt als verglichen, ohne dass jemand zu genau diesen Texten geantwortet hatte. Kein Widerspruch verschwand, und nie galten zwei verschiedene Antworten zugleich. An der Datei davor kam das Letzte in 400 Abläufen 41 Mal vor.

Strenger ist damit auch das Zusammenführen: „Lager warm aufziehen“ und „Lager im Ofen anwärmen und aufziehen“ bleiben nach „Dasselbe“ zwei Bausteine, weil der Azubi zwischen ihnen einen Unterschied sieht. Wer sie vereinen will, gleicht erst einen der Texte an. Das sagt die App inzwischen selbst, siehe Fund 3 der siebten Prüfung.

## Fünfte Prüfung

Zwei Prüfungen unabhängig voneinander haben die Datei `f7c82ded…` angesehen und 22 Schwächen gefunden. Zu jeder gibt es einen Test, der vor der Änderung scheiterte. „Drei Browser“ heißt: der Ablauf aus dem Fund als fester Fall in `tests/ui.mjs`. Bei „Chromium“ wurde er einmal an der Datei `3bc89bae…` nachgespielt, die Regel dahinter hält ein Test ohne Browser fest.

| | Fund | Jetzt | Gesehen in |
| --- | --- | --- | --- |
| 1 | „Passt zusammen“ galt weiter, wenn sich ein Text auf einem Umweg änderte | Zu jeder Antwort steht, welche Fassungen dabei zu sehen waren. Passen sie nicht mehr, wird neu gefragt | drei Browser. Über eine Sicherung in ein anderes Profil und nach dem Zusammenführen: Chromium |
| 2 | Ein Satz wanderte aus „Was leicht falsch läuft“ in die Schritte, ohne dass jemand gefragt wurde | Das zählt als neuer Text | drei Browser |
| 3 | „Passt zusammen“ für zwei Anlagen galt weiter, als beide dieselbe trugen | Die Antwort gilt nur für die Anker, die dabei dastanden | drei Browser |
| 4 | „Ändern“ löschte die Antwort sofort und mit ihr einen Widerspruch | Die alte gilt, bis eine neue gegeben ist | drei Browser |
| 5 | Der Sammeltipp bestätigte auch, was sich hinter der offenen Liste geändert hatte | Geändertes bekommt eine eigene Frage | drei Browser |
| 6 | Titel, „Keine nötig“ und Einstufung fehlten beim Vergleichen, obwohl sie zählen | Sie stehen da | drei Browser |
| 7 | Eine wartende Notiz wurde nur genannt, wenn die Regeln einen Verdacht hatten | Sie wird immer genannt | drei Browser |
| 8 | Ein offener Dialog zum Umordnen galt auch für einen Text, der sich dahinter geändert hatte | Er lehnt ab und sagt, warum | drei Browser |
| 9 | „1 MOhm“ und „1 mOhm“ kamen in einen Baustein | Zwei Bausteine, Groß und klein zählt | Chromium |
| 10 | „Насос“, „Presse9“ und „Presse Nr. 9“ fanden ihren eigenen Anker nicht | Sie werden verglichen | Chromium |
| 11 | Mit der Klärung fiel die Freigabe des anderen Bausteins, ohne dass es jemand merkte | Vorher steht es da, danach liegt er unter „Prüfen“ und zählt mit | drei Browser |
| 12 | „Dasselbe“ in anderer Wortstellung ließ sich nicht zusammenführen | Es geht, wenn nur die Wörter anders stehen. Die App zeigt, wo sie stutzt | drei Browser |
| 13 | Viele Bausteine hießen gleich | Der Titel kommt aus der Notiz. Ist er schon vergeben, kommt der erste Schritt dazu | Chromium, drei Wochen am Stück |
| 14 | In langen Listen stand der Gegensatz irgendwo, und die eigene Notiz war aus dem Bild | Ähnliches zuerst, der Titel der eigenen Notiz läuft mit | drei Browser |
| 15 | Was früher ohne Frage zusammenkam, war nirgends zu finden | „Noch einmal ansehen“ unter „Prüfen“, mit „Gehört zusammen“ und „Gehört nicht dazu“ | drei Browser, dazu Chromium mit zwei alten Dateien |
| 16 | Wegen „Presse“ im Anker fragte der Azubi bei fast jeder Notiz nach der Sicherheit | Er sieht nur noch in den Text | Chromium, drei Wochen am Stück |
| 17 | Zwei Themen an einer Anlage zeigten dieselbe Liste zweimal in voller Länge | Gelesenes zählt sechs statt acht Sekunden. Zugeklappt ist es nicht mehr, siehe Fund 1 der sechsten Prüfung. Ab wann es trotzdem zu lang wird, steht im [Handbuch](Handbuch.md) | drei Browser |
| 18 | Nach einem Zusammenführen kam der zweite Doppelgänger nicht mehr dran | Die App bietet ihn als nächsten an | drei Browser |
| 19 | Der Verdacht zeigte Bruchstücke von Sätzen | Ein Wort, ein Wert oder der ganze Satz | Chromium, drei Wochen am Stück |
| 20 | Ein Verdacht war mit fünf Sekunden eingerechnet | Er zählt wie eine getippte Antwort | Chromium |
| 21 | „Ab welchem Wert wird es ernst?“ kam auch, wenn der Wert schon dastand | „Welcher Wert ist normal?“ | Chromium, drei Wochen am Stück |
| 22 | Ein Browsertest scheiterte, wenn im Pfad ein Umlaut vorkam | Er läuft | Kopie unter einem solchen Pfad |

Die Fälle für alle drei Browser scheiterten an `f7c82ded…` in Chromium, in den anderen beiden wurde das Scheitern nicht nachgeprüft.

## Vierte Prüfung

Eine unabhängige Prüfung mit neuen Gegensatzpaaren fand wieder übersehene, dazu Fehler beim Wechsel der Fassung, zusammen 20 Funde. Statt die Wortregeln noch einmal zu erweitern, liest jetzt ein Mensch beide Texte. Die Tabelle gehört zur Datei `f7c82ded…`. Die festen Tests daraus laufen weiter mit, der Rest wurde an der jetzigen nicht wiederholt. „Nachgerechnet“ heißt: die Beispiele aus dem Fund durch die Regeln geschickt, ohne Oberfläche. Den ursprünglichen Ablauf hat niemand Schritt für Schritt nachgespielt.

| | Fund | Jetzt | Gesehen in |
| --- | --- | --- | --- |
| 1 | „vorne 60 hinten 80“ und „vorne 80 hinten 60“ galten als gleich | Verdacht, zwei Bausteine | nachgerechnet |
| 2 | „wird nicht geöffnet“ zählte nicht als Verbot | Verdacht, zwei Bausteine | nachgerechnet |
| 3 | Ein Verbot zählte nur beim selben Tätigkeitswort | Verdacht, zwei Bausteine | nachgerechnet |
| 4 | „spannen“ und „entspannen“, „verdünnt“ und „unverdünnt“ galten als ein Wort | Verdacht, bei der Feder nur, wenn sie als Handgriff und nicht als Störung notiert ist. Zwei Bausteine in jedem Fall | nachgerechnet |
| 5 | Unerkannte Gegensätze zweier Leute landeten in einem Baustein | Zwei Bausteine, jemand vergleicht. „Gabel unten“ gegen „Gabel hoch“ fällt den Regeln weiter nicht auf | nachgerechnet, Prüfstein |
| 6 | „2x“ und „19er“ schalteten den Vergleich der Werte ab | Verdacht bei „2x mit 80 Nm“ gegen „1x mit 60 Nm“ | nachgerechnet |
| 7 | „kommt morgen“ hob ein Verbot auf | Verdacht | nachgerechnet |
| 8 | Aus Warnungen wurde das Gegenteil, „Wann es gilt: über 85 Grad“ | Bei sieben von neun Sätzen behoben. „Bei Nässe lieber lassen“ und „bei Frost anfahren ist schlecht“ ergeben weiter eine Bedingung ohne die Warnung | nachgerechnet |
| 9 | Kein Gefahrenhinweis bei „unter Strom“, „180°“, „Hydraulik“ | Alle drei erkannt. Falsch gemeldet werden weiter „die Spannung im Team“ und „Wasserwaage zeigt 90 Grad“ | nachgerechnet |
| 10 | Im Berichtston bleibt ein anderer Weg unbemerkt | Die Regeln schweigen bei allen sechs Beispielen weiter. Es bleiben zwei Bausteine, und jemand vergleicht | nachgerechnet, Prüfstein |
| 11 | Stand das entscheidende Wort im Anker, fiel der Unterschied weg | Verdacht bei allen drei Beispielen | nachgerechnet |
| 12 | Derselbe Rat in anderen Worten galt als sicherer Widerspruch | Nur noch ein Verdacht, drei gleiche Tasten | nachgerechnet |
| 13 | Bausteine einer älteren Fassung ließen sich nicht mehr ändern oder freigeben | Es geht | drei Browser, `tests/speicher.mjs` |
| 14 | Früher als verwandt bestätigte Gegensätze blieben unsichtbar | Die Freigabe bleibt, am Baustein und unter „Prüfen“ steht ein Hinweis | drei Browser |
| 15 | Eine alte Vermutung „gleich“ ließ sich nur ablegen | Sie zählt nicht mehr, gefragt wird mit dem, was die Regeln heute sehen | fester Test ohne Browser |
| 16 | Fremde alte Bausteine ließen sich nach einem Punkt am Titel ablegen | Nur, wer etwas dazu aufgenommen hat, oder die Fachverantwortung | fester Test ohne Browser |
| 17 | Die Folgefrage zitierte eine geänderte Antwort | Offene Fragen werden neu gestellt | fester Test ohne Browser |
| 18 | „Wüsste nicht“ stand als Hilfsmittel da | Die Lücke bleibt offen | fester Test ohne Browser |
| 19 | Wer „Gleich“ selbst wählte, konnte nicht zusammenführen | Nach „Dasselbe“ bietet die App es an, im Gespräch und am Baustein. Bei anderen Werten und erkannten Gegensätzen lehnt sie ab und nennt sie. Andere Wortstellung war damals auch gesperrt, siehe Fund 12 der fünften Prüfung | drei Browser |
| 20 | Nach einer Klärung nannte niemand den Weg über eine neue Karte | „Frag … mit einer neuen Karte“ mit Taste, im Gespräch und unter „Prüfen“ | drei Browser |

### Was der Azubi übersieht

Bei diesen Paaren fällt ihm nichts auf. Beide Texte liegen trotzdem nebeneinander, bis jemand geantwortet hat:

| Satz | Gegensatz |
| --- | --- |
| Gabel beim Fahren unten | Gabel beim Fahren hoch, sieht man besser |
| Fettbrand mit Deckel erstickt | Fettbrand mit Wasser gelöscht |
| Lager mit Abzieher gezogen | Lager mit Hammer ausgetrieben |
| Leitung an L1 angeschlossen | Leitung an L2 geklemmt |
| Regler auf Stufe 2 gestellt | Regler auf Stufe 5 gedreht |
| Pumpe läuft rechtsrum | Pumpe läuft linksrum |
| Leitung vor dem Spülen prüfen | Leistung vor dem Spülen prüfen |
| Lüfter läuft beim Schweißen immer mit | Lüfter beim Schweißen ausschalten |
| Bei Alarm sofort raus | Bei Alarm erst Maschine abstellen |
| Notausgang frei halten | Vor dem Notausgang abstellen ist ok |

Es gibt sicher weitere. An einem anderen Anker sucht er keine Gegensätze, und wer dort denselben Kessel meint, bekommt keinen Vergleich. Tippt jemand „Passt zusammen“, ohne zu lesen, merkt die App das nicht.

## Frühere Runden

Die Tests dazu laufen weiter mit und sind in den Zahlen oben enthalten. Die Gegenproben an den damaligen Ständen wurden nicht wiederholt.

| Fund | Behoben |
| --- | --- |
| „Einordnung ändern“ löschte Klärung und Freigaben ohne Rückfrage | Die App sagt vorher, was wegfällt. Der Satz bleibt im Verlauf und gilt nach dem Zurückstellen wieder |
| Zusammenführen kam, bevor nach dem eigenen Schritt gefragt war | Verglichen wird erst, wenn der eigene Text steht |
| „über 85°C fahren ist verboten“ wurde zur Bedingung „über 85°C“ | Verbotenes wird keine Bedingung |
| Wer seinen Einwand zurücknahm, bekam ihn nicht weg | Je Person zählt die jüngste Antwort, der Verlauf behält beide |
| Wer zuerst startete, erfuhr nichts von der gegenteiligen Notiz | Ein Hinweis steht in der Vorschau, im Gespräch und vor der Freigabe |
| Zusammenführen scheiterte mit einer englischen Programmmeldung | Es geht, und Programmmeldungen erreichen die Seite nicht mehr |
| Nach „Karte hinlegen“ und „Zurückholen“ lag der Fokus nirgends | Er liegt auf der neuen Zeile |
| Doppeltes Enter überschrieb die Antwort aus dem anderen Fenster | Entschieden wird nur mit der Taste |
| Der Abschluss versprach eine zu lange Notiz fürs nächste Mal | Er nennt sie und sagt, dass sie gekürzt werden muss |
| Mit doppelter Schrift ragte die Bausteinseite bei 320 px hinaus | Sie passt |
| Nach dem Neuladen arbeitete manchmal eine andere Person, weil die Reihenfolge von Zufallskennungen abhing | feste Reihenfolge |
| Ein bleibender Fehler beim Zeichnen hätte endlos neu gezeichnet | Meldung ohne neuen Auftrag |
| Der Faden im Beispiel nannte einen abgelegten Baustein geschafft | Abgelegtes fällt heraus |
| Auswahlfelder waren in WebKit nur 29 px hoch, einzelne Farben und Überschriften fielen bei axe durch | Gestaltung geändert |
| Ein Widerspruch fiel nicht auf, wenn der Inhalt erst als Antwort, in einer Lücke oder beim Bearbeiten dazukam | Jede Änderung am Inhalt öffnet den Vergleich wieder |
| Zwei Wege aus derselben Woche landeten als Schritte untereinander in einem Baustein | Sie bleiben getrennt, und jemand vergleicht sie |
| Wer etwas festgehalten hat, konnte einen Einwand mit einer Klärung wegräumen, durch Ablegen oder Zusammenführen verschwand er ganz | Ein Nein gilt, bis sich der Inhalt ändert, dieselbe Person es zurücknimmt oder die Fachverantwortung es klärt |
| Eine lange Notiz ohne Punkt sperrte die ganze Runde | Sie passt hinein. Was trotzdem nicht passt, wird genannt und hält den Rest nicht auf |
| „Zurückholen“ verlor den eben getippten Text, zwei Fenster überschrieben einander Antworten, Anker und Personenangaben | Der Text kommt mit, bei Streit wird gefragt |
| Am Telefon ragte „Für Freitag, Nur für mich“ aus der Seite | Umbruch |
| Mit einem beschädigten Eintrag ließ sich die Sicherung nicht wieder einlesen. Steckte der Baustein in einer laufenden Runde, brach außerdem jede Ansicht ab | Was an einem fehlenden Baustein hängt, fällt schon beim Öffnen heraus und reist als Rohtext in der Sicherung mit |

## Wo die App vom Vertrag abweicht

- `person.fachBis` und `karte.kern` stehen nicht in der Feldliste. In älteren Beständen und Sicherungen dürfen sie fehlen, ebenso `baustein.bearbeitet` und `vorschlag.unsicher`.
- Die Sicherung kann einen Teil `unlesbar` enthalten.
- Karten und Verbindungen eines unlesbaren Bausteins blendet die App mit aus. Dazu sagt der Vertrag nichts.
- Steht ein Schritt im Gespräch schon ganz da, nennt die nächste Frage nur noch seinen Anfang.
- Ein ruhender Klärungssatz verschwindet in einem Fall ganz, auch aus dem Verlauf: wenn jemand den Widerspruch umgeordnet hat und danach ein Baustein dazukommt, der mit demselben Dritten im Widerspruch steht. Der Dialog zum Zusammenführen sagt das nicht. Behielte der gemeinsame ihn, stünde er wieder auf dem Blatt des Dritten, und dessen Freigabe wäre weg.

## Nicht geprüft

- Ein Mensch mit Stoppuhr. Dass der Kreislauf in zehn und eine Karte in einer Minute zu schaffen ist, bleibt eine Annahme.
- Ein echtes Telefon, eine Hand im Arbeitshandschuh, Sonnenlicht. Die schmalen Breiten liefen im Rechnerbrowser.
- Safari, Chrome, Edge und das normale Firefox als fertige Programme, außerdem Windows, Linux, iOS und Android.
- Ein echtes Mikrofon. Chromium und Firefox nahmen einen künstlichen Ton auf. In WebKit lief nur der Weg ohne Mikrofon.
- Große Schrift in WebKit und auf einem echten Telefon.
- Ein Vorleseprogramm. axe findet einen Teil der Hürden, hören ersetzt es nicht.
- Echte Notizen aus einem Betrieb. Alle Satzpaare sind ausgedacht, im Alltag schreiben Leute anders.
- Ob sechs Sekunden für einen am selben Tag schon gelesenen Eintrag reichen. Gerechnet ist mit 46 Wörtern je Eintrag, das wären 460 in der Minute, also Überfliegen.
- Ob 0,6 Sekunden Ruhe jemanden stören oder für eine zittrige Hand zu kurz sind.
- Ob jemand beim Vergleichen wirklich liest oder nur durchtippt. Daran hängt das ganze Kriterium.
- Die Funde aus der vierten Prüfung in ihrem ursprünglichen Ablauf.
- Die Abläufe aus der fünften Prüfung, bei denen oben nur Chromium steht, in Firefox und WebKit und an der jetzigen Datei.
- Eiliger Durchgang, drei Wochen am Stück und Wechsel der Fassung an der jetzigen Datei, in Firefox und WebKit auch an den beiden davor nicht. Bilder gibt es von `443e8d1c…` aus den Abläufen der sechsten und siebten Prüfung, angesehen sind davon drei. Beim Wechsel waren es zwei gespielte Wochen und kein Bestand aus einem Betrieb.
- Echte Mailprogramme. Geprüft ist, dass die Kartendatei ohne Skripte lesbar bleibt und der Code Umbrüche und Text drumherum verträgt.
- Das Sprachmodell im Browser. Keiner der drei bringt eines mit, geprüft sind nur die Regeln drumherum mit einer Attrappe.
- Papier aus einem Drucker.
- Eine frische Installation mit `npm ci` und die Browser, die Playwright dafür lädt. Ohne den örtlichen Schalter fand Playwright hier keinen passenden Browser.
- Betrieb über eine Website statt per Doppelklick.
- Ein Bestand, der deutlich über die 500 Aufnahmen aus der Messung hinausgeht.
- Drei Fenster, von denen jedes gleichzeitig zusammenführt, und eine Sicherung aus dem Betrieb mit Zusammengeführtem aus älteren Fassungen. Eingelesen sind vier nachgebaute.
