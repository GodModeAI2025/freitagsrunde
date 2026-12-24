# Bauvertrag Freitagsrunde 0.1

Grundlage ist `docs/Konzept.md`. Dieser Vertrag legt fest, was die erste Fassung kann, welche Regeln gelten und wie die Teile zusammenpassen. Wo Konzept und Vertrag abweichen, steht der Grund dabei. Hausregeln: `../Nachweise/architektur-app-recherche/hausregeln.md`.

## 1. Was entsteht

Eine einzelne HTML-Datei, die per Doppelklick läuft. Titel „Freitagsrunde · Human Flight Recorder“. Sie enthält den Rekorder selbst, weil es noch keinen gibt, und darauf den Wochenkreislauf aus dem Konzept:

Erfassen (Mo bis Do) → Freitagsrunde (bündeln, abgleichen, nachfragen) → Karte an Peers → drei Kriterien → Freigabe → Wissen

Der ganze Kreislauf muss an einem beliebigen Wochentag von einer Person in zehn Minuten durchzuspielen sein.

**Nicht in dieser Fassung**, im README unter Grenzen nennen: Umschrift von Tonnotizen, Zusammenführen der Bestände mehrerer Geräte, eigene Sprachmodell-Server, Teamräume, Kennwortschutz, Installation als PWA.

## 2. Ehrliche Begriffe

- Der eingebaute Teil arbeitet nach festen Regeln und heißt in der App „der Azubi“ oder „Vorprüfung“, nie „KI“. In der Hilfe steht, wie er rechnet.
- Ein Sprachmodell auf dem Gerät (`LanguageModel` im Browser) darf eine fertige Frage freundlicher formulieren, sonst nichts. Es wird nur angeboten, wenn `availability` für Deutsch `available` meldet, ist ab Werk aus, hat 8 Sekunden Zeit und fällt auf den Regeltext zurück. Angenommen wird nur eine einzelne Frage bis 240 Zeichen, die den Anker noch nennt. Umformulierte Fragen sind gekennzeichnet, der Regeltext bleibt abrufbar.
- „Hinweis auf Persönliches“ ist eine Mustersuche und heißt auch so. Kein Versprechen von Datenschutz.
- Die App kennt keine Anmeldung. Wer gerade arbeitet, wird ausgewählt. Dass Namen selbst angegeben sind, steht in Hilfe, Karte und README.
- Keine Auswertung je Person: keine Ranglisten, keine Zähler je Name, keine Antwortzeiten.
- Rollen in den Beispielen, keine erfundenen Klarnamen. Keine echten Firmen, Anlagen, Hersteller. Kein Bezug zu einem Arbeitgeber.

## 3. Datenmodell

Alle Sätze tragen `id` (Zufall, 128 Bit), `rev` (Zahl, je Schreiben plus 1), `erstellt`, `geaendert` (ISO). Feldlisten stehen einmal in `kern/typen.js` und werden von Prüfung, Sicherung und Tests benutzt.

| Sammlung | Felder |
| --- | --- |
| `person` | name, rolle (`monteur`, `mechatroniker`, `innendienst`, `aussendienst`, `andere`), gebiete (Ankerwerte), rekorder (ja/nein), fachverantwortung (ja/nein), aktiv |
| `aufnahme` | person, art, anker `[{typ, wert}]`, text, ton (Verweis oder null), zeitpunkt, freigabe (`offen`, `freitag`, `privat`), baustein (Verweis oder null) |
| `ton` | blob, typ, dauer |
| `baustein` | titel, rolle, anker, ausloeser, schritte `[{id, text, woran}]`, hilfsmittel `{keine, liste}`, sicherheit `{keine, liste}`, bedingungen (wann gilt es), stolperstellen, kritisch (`null`, true, false), erfasser `[person]`, bearbeitet `[person]` (wer nur durch Ändern oder Zusammenführen unter die Erfasser kam, darf fehlen), aufnahmen `[id]`, herkunft je Feld `[aufnahme oder antwort]`, gespraech `[{id, schluessel, frage, feld, bezug, antwort, uebersprungen, zeit}]`, freigabe `{stand, person, zeit}` oder null, gesichtet `{person, zeit}` oder null (jemand hat bestätigt, dass Aufnahmen verschiedener Personen hier zusammengehören, darf fehlen), ruht `{grund, zeit, in}` oder null (abgelegt; `in` ist der ältere Baustein, in dem dieser aufgegangen ist, und fehlt bei von Hand Abgelegtem) |
| `verbindung` | neu, alt (Bausteine), vorschlag `{art, unsicher, belege}` (unsicher ist true oder fehlt, nur bei `widerspricht`), bestaetigt `{art, person, zeit, kernNeu, kernAlt}` oder null (die beiden Abdrücke dürfen in älteren Beständen fehlen), klaerung `{text, person, zeit, kernNeu, kernAlt}` oder null (der Text darf nach einem Zusammenführen die Sätze mehrerer Klärungen tragen, je Zeile einen), beide (nur nach einem Zusammenführen: true, wenn an einem anderen Anker beide Seiten eine Antwort schulden, sonst fehlt es) |
| `karte` | baustein, stand (Fingerabdruck beim Versand), person, weg (`app`, `datei`, `nachricht`), verschickt, antwort oder null |
| `runde` | woche (z. B. 2026-W51), person, begonnen, beendet, bausteine |

`antwort` = `{nachvollziehbar, passt, richtig}` je `ja`, `nein`, `unsicher`, dazu `erfahrung` (`selbst`, `kenne`, `nein`), kommentar, zeit, uebertragen (ja, wenn jemand die Antwort von Hand eingetragen hat), einwand `{person, grund, zeit}` oder null.

Abgeleitetes wird nie gespeichert: Status, Kriterien, offene Punkte, Zähler.

**Arten je Rolle** (große Knöpfe, vier bis fünf je Rolle): Monteur Handgriff, Montagefalle, Hilfsmittel, Sicherheit, Störung. Mechatroniker Störung, Entscheidung, Lösung, Grenzwert, Sicherheit. Innendienst Sonderfall, Entscheidung, Rückfrage, Schnittstelle, Lösung. Außendienst Besonderheit, Erwartung, Hindernis, Entscheidung, Lösung. **Anker je Rolle** nach Tabelle in Konzept Abschnitt 2, dazu frei „Ort“, „Zustand“, „Ritual“.

## 4. Regeln der Freitagsrunde (`src/kern`, reine Funktionen, ohne DOM)

Alles, was der Azubi behauptet, hat einen Beleg: welche Aufnahme, welcher Satz, welche gemeinsamen Wörter. Er erfindet keinen Inhalt. Ein Entwurf enthält ausschließlich Sätze aus Aufnahmen und Antworten (Test: jeder Satz im Entwurf kommt in einer Quelle vor).

1. **Wörter** (`worte.js`): Kleinschreibung, Umlaute, Stoppwörter, einfache deutsche Endungen, zusammengesetzte Wörter über Zeichendreier. `aehnlich(a, b, bestand)` liefert Wert 0 bis 1 und die gemeinsamen Begriffe. Seltene Wörter zählen mehr.
2. **Bündeln** (`runde.js`): Aufnahmen der Runde mit gleichem Hauptanker und ähnlichem Inhalt oder zeitlicher Nähe am selben Anker bilden eine Episode, aber nur innerhalb derselben Person, denn sie hat den fertigen Baustein vor sich. Notizen verschiedener Personen kommen ohne Frage nur zusammen, wenn sie Wort für Wort gleich sind (`wortgleich`: Ein großer Buchstabe am Wortanfang, Leerzeichen und Punkt am Ende zählen nicht, Reihenfolge, Komma und Einheiten wie MOhm und mOhm schon). Nur `freigabe: freitag`, noch ohne Baustein. Eine Aufnahme lässt sich aus der Episode lösen.
3. **Entwurf**: Sätze landen nach Art und Signalwörtern in Auslöser, Schritte, Hilfsmittel, Sicherheit, Bedingungen, Stolperstellen. `kritisch` wird nie gesetzt, nur vorgeschlagen (Spannung, Druck, Gas, Höhe, heiß, rotierend und so weiter). Der Titel ist ein Satz aus der Aufnahme. Gibt es ihn am selben Anker schon, kommt der nächste Schritt dazu (`titelVon`). Ändert sich der Text, kommt beim Zusammenführen etwas dazu oder wird eine Aufnahme herausgelöst, entsteht er neu. Automatisch ist jeder Titel, der sich aus einem Satz des Bausteins ergibt (`vonHand`), ohne Sätze auch die Art der Aufnahme („Presse 9: Störung“). Einen selbst geschriebenen Titel rührt niemand an.
4. **Abgleich** gegen alle Bausteine (eigene und fremde): `gleich`, `ergaenzt`, `praezisiert`, `widerspricht`, `verwandt`. Das sind Hinweise. Sie bestimmen, was der Azubi fragt und was in der Liste oben steht. Ob etwas dasselbe ist, zusammenpasst oder sich widerspricht, sagt nur ein Mensch, denn feste Regeln übersehen Gegensätze. Mit abgeschalteter Erkennung darf deshalb nichts still zusammenkommen und nichts als widerspruchsfrei gelten (`pruefstein.test.mjs`).
   - **Vergleich**: Jeder Baustein wird mit jedem anderen nicht abgelegten am selben Anker verglichen. Ein Vergleich ist eine bestätigte `verbindung` zwischen beiden, in welcher Richtung sie steht, ist egal. Was fehlt, rechnet `amAnker` aus, gespeichert wird es nicht. `zuVergleichen` liefert die Liste dazu, Verdächtiges zuerst, dann das Ähnlichste, dann das Neueste, mit frisch gerechnetem Vorschlag. `entscheide` schreibt den Sammeltipp in einer Transaktion: `verwandt` für alles, was keine eigene Antwort hat. Ein verdächtiger Eintrag braucht eine eigene. Einer, der hinter der offenen Liste neu dazukam oder sich geändert hat, auch.
   - Eine Antwort gilt den beiden Texten, die dabei zu sehen waren. Deshalb trägt `bestaetigt` wie die Klärung den `kern` beider Bausteine, und `einordnung` liefert die Antwort nur, solange beide stimmen. Auf welchem Weg sich ein Text geändert hat, spielt damit keine Rolle, auch nicht, ob ein Satz nur das Feld gewechselt hat. Gelöscht wird nichts: Kommt der alte Text zurück, zählt die alte Antwort wieder. Antworten ohne Abdruck zählen, vor der nächsten Änderung bekommen sie den von bisher (`gestempelt`).
   - Ist der Vergleich wieder offen, gehört die Frage zu dem Baustein, der sich geändert hat (`fragt`). Alle Inhaltsfelder zählen, auch Titel, Anker und Einstufung. Ein bestätigter Widerspruch bleibt einer.
   - Jede Antwort auf Texte, die nebeneinanderstehen, geht in der Oberfläche durch eine einzige Stelle, `blick` in `ansicht/verbindung.js`: Einzelantwort, Sammeltipp, Umordnen, Klären, Zusammenführen und „Gehört zusammen“. Sie merkt sich beim ersten Blick die `fassung` von allem, woran die Antwort hängt, und nicht bei jedem Neuzeichnen. Das sind die Texte, was zwischen den beiden schon geantwortet und mit welchem Satz es geklärt ist, beim Zusammenführen jeder Baustein, dessen Verlust angekündigt ist, und bei „Gehört zusammen“ die Aufnahmen. Hat sich davon etwas geändert, führt der Tipp nur dorthin und schreibt nichts. In der Transaktion wird noch einmal verglichen. In den ersten 0,6 Sekunden, nachdem eine Frage auftaucht oder ein Tipp ankam, nimmt keine Taste etwas an.
   - Will jemand seine Antwort ändern, gilt die alte, bis die neue da ist. Angekreuzt ist sie nur, solange sie noch die letzte ist. Hat inzwischen jemand anderes geantwortet, braucht der Eintrag eine eigene Antwort, und der Klärungssatz steht dabei. Auch „Zurückholen“ nach dem Umordnen (`holeZurueck`) gilt nur, solange dort niemand etwas geantwortet oder geklärt hat und keiner der beiden seither zusammengeführt wurde.
   - `widerspricht`: Am selben Anker wird jeder Satz mit jedem verglichen (`aussage.js`). Zeichen sind Gegensätze am selben Ding (anderer Wert, öffnen und schließen, vor und nach), verschiedener Rat zum selben Ding, Rat gegen Verbot, andere Reihenfolge und ein anderer erster Schritt beim selben Fehlerbild. Passen zwei Angaben nicht zusammen, gelten aber vielleicht für verschiedene Fälle, steht `unsicher: true` dabei. Für die Oberfläche ist beides nur ein Verdacht.
   - `gleich`: nur, wenn beide Bausteine Wort für Wort dasselbe sagen, in denselben Feldern und derselben Reihenfolge, und ein Schritt dabei ist. Alles andere nennt höchstens ein Mensch dasselbe.
   - `praezisiert`: neue Bedingung (nur bei, ab, Baujahr, Frost, Fassung der Steuerung). Sie erklärt beim selben Fehlerbild einen anderen Anfang, aber keinen anderen Wert und kein Gegenteil. Verbote ergeben keine Bedingung.
   - Was andere am selben Anker für Freitag freigegeben oder schon festgehalten haben und dem eigenen Thema widersprechen könnte, nennt `gegenstimmen` in der Vorschau, im Gespräch und vor der Freigabe. Es ist eine Vorsicht und kein offener Punkt. Dort steht auch, wo die Regeln heute bei einem früher bestätigten Paar oder in einem früher zusammengelegten Baustein stutzen. Wer das Paar mit `ordneEin` noch einmal bestätigt, hat nachgesehen, und der Hinweis verschwindet. Liegen in einem Baustein Aufnahmen verschiedener Personen, die nicht wortgleich sind und die niemand zusammengeführt hat, nennt `inSich` das auch dann, wenn die Regeln schweigen, bis es jemand mit `sichte` bestätigt oder eine Aufnahme herauslöst. Die Freigabe bleibt so lange stehen.
   - Notizen anderer am selben Anker, die noch auf ihre Runde warten (`wartende`), nennt die App am Baustein immer. Sie sperren nichts.
5. **Häufung**: Jemand anderes hat am selben Anker etwas Ähnliches für Freitag bereitgelegt. Das wird genannt, sonst nichts: Die Notiz bleibt liegen und kommt in der Runde der anderen Person dran. **Neu**: Am selben Anker steht noch nichts im Bestand.
6. **Fragen**: je Baustein ein bis drei, höchstens so viele Bausteine je Person, dass die Runde bei geschätzten 40 Sekunden je Frage, 20 für die gemeinsame Seite, 8 zum Lesen je vorhandenem Eintrag, 6 für einen in dieser Runde schon gelesenen und 5 je Tipp zehn Minuten nicht überschreitet. Ein Verdacht zählt einen Tipp und eine Frage, oder zwei Tipps, wenn das Gespräch schon nach dem Unterschied fragt. Ein Thema nimmt die Runde immer, auch wenn es allein länger dauert, das kommt ab 57 Einträgen am selben Anker vor. Der Rest bleibt für die nächste Woche und wird genannt. Rang: Widerspruch, Sicherheit, Auslöser oder Erkennungsmerkmal, fehlende Bedingung, typischer Anfängerfehler. Jede Frage nennt Tag, Anker und den wirklichen Schritt aus der Aufnahme. Eine Frage ohne Bezug wird nicht gestellt. Nach dem, was schon dasteht, wird nicht gefragt, und die Sicherheitsfrage richtet sich nur nach dem Text, nicht nach dem Namen des Ankers. Muster:
   - „Am Dienstag hast du bei Pumpe B3 zuerst den Bypass geprüft. Woran merkst du, dass es der Bypass ist und nicht der Sensor?“
   - „Im März hat jemand aus der Mechatronik beim selben Fehlerbild zuerst die Steuerung neu gestartet. Wann ist dein Weg der bessere?“
   - „Was macht jemand, der neu ist, bei diesem Schritt leicht falsch?“
   - Bei einem Tipp ohne Notiz: „Am Mittwoch um 10:42 Uhr hast du bei Station Nord Störung getippt. Was war da?“ Bei einer Tonnotiz steht das Abspielen daneben.
   Der Ton ist neugierig und kurz. Kein Lob nach Schema, kein „Bitte ergänzen Sie“.
7. **Antworten** gehen in das Feld, zu dem die Frage gehört, mit Herkunft. Überspringen ist immer möglich und lässt die Lücke sichtbar offen. Ändert jemand die Antwort auf „Was war da?“ oder den Anker, werden die noch offenen Fragen daraus neu gestellt, beantwortete bleiben stehen. Anker, Auslöser, Schritte, Hilfsmittel, Sicherheit und Einstufung fragt das Gespräch ab, bevor es vergleichen lässt, denn jede Änderung am Text öffnet den Vergleich wieder.
8. **Zusammenführen**, wenn ein Mensch `gleich` bestätigt hat, vorher lehnt `fuehreZusammen` ab. Leere Felder übernehmen, Neues anhängen, beides markiert zeigen, Mensch bestätigt. Erfasser und Aufnahmen beider bleiben erhalten. Fragen aus dem Gespräch stehen danach je Kennung einmal da, es gilt die jüngere Antwort. Der neuere Baustein geht im älteren auf. Welcher das ist, sagt `erstellt` und nicht die Richtung der Verbindung, denn die dreht sich mit der Frage. Der neuere ruht danach mit `in` und behält seine Verbindungen, wie sie sind. Nur die Antwort zwischen den beiden bekommt vorher den Abdruck von bisher, wenn ihr einer fehlt. Was zwischen dem gemeinsamen Baustein und einem Dritten steht, rechnet `vereinige` aus beiden Seiten, siehe die Tabelle unten. `fuehreZusammen` lehnt ab bei einem offenen Einwand, bei einem ungeklärten `widerspricht` zwischen den beiden und bei jedem Zeichen, das die Regeln melden, auch wenn die Anker verschieden sind. Ausgenommen sind „Dieselben Wörter, anders verteilt“ und „Andere Reihenfolge“: Diese Sätze kommen als `hinweise` mit, die Oberfläche zeigt beide nebeneinander und fragt noch einmal. Lehnt `fuehreZusammen` wegen zweier Sätze ab, nennt die Meldung beide und den Weg: einen angleichen oder beide stehen lassen.

### Nach dem Zusammenführen

Fünf Sätze gelten für alles, was mit Aufgegangenen zu tun hat:

- Ob jemand aufgegangen ist, steht in `ruht.in`. `ziel` folgt nur diesem Feld, auch über mehrere Stufen. Hervorholen löscht `ruht` ganz.
- Der Abgelegte behält seine Verbindungen. Er kommt mit genau den Antworten zurück, die zu seinem Text gegeben wurden.
- Je Paar gibt es eine Verbindung. Ob der Dritte gerade abgelegt oder selbst aufgegangen ist, spielt beim Rechnen keine Rolle.
- Solange einer aufgegangen ist, zählen die Verbindungen zu ihm nirgends mit: in `stand`, bei den Klärungssätzen, in den Kriterien, in den Listen und auf den Seiten der anderen. Was zu ihm gesagt wurde, steht beim gemeinsamen. Von Hand Abgelegte bleiben sichtbar.
- An einem Aufgegangenen ändert niemand mehr etwas: keine Antwort, keine Klärung, kein neuer Text, und noch einmal ablegen lässt er sich auch nicht. Ein zweites Fenster, das vom Zusammenführen noch nichts weiß, schriebe sonst an eine Stelle, die nirgends zählt. `verlangeDa` lehnt es in jeder dieser Funktionen ab, und die Oberfläche bietet den Weg zum gemeinsamen an. Nur die Antwort auf eine Karte, die schon unterwegs war, wird noch angenommen und bleibt als solche im Verlauf.

Wie der gemeinsame heute heißt, rechnet `warumAbgelegt` aus `ziel`. In `ruht.grund` steht der Titel von damals.

`vereinige(a, n, …)` bekommt die Verbindung des älteren zum Dritten (a) und die des neueren (n), eine darf fehlen. „Gilt“ heißt beantwortet, und zwar zu den heutigen Texten. Neuer Text heißt, der Kern des gemeinsamen ist nicht mehr der des älteren.

| a | n | Danach zwischen dem gemeinsamen und dem Dritten |
| --- | --- | --- |
| eine oder beide „Widerspricht sich“ | | „Widerspricht sich“ mit allen Sätzen beider Klärungen, jeder einmal. Geklärt bleibt es nur, wenn a selbst ein geklärter Widerspruch ist, jeder beteiligte geklärt ist und entweder kein Text dazukam oder n auch ein geklärter Widerspruch ist. Eine Klärung, die vorher nicht galt, gilt auch danach nicht |
| gilt | gilt, gleiche Antwort | diese Antwort, auch für den neuen Text |
| gilt | gilt, andere Antwort | keine Antwort. Der gemeinsame wird gefragt |
| gilt | unbeantwortet, neuer Text | keine Antwort. Gefragt wird, wen n fragt |
| gilt | sonst | a. Mit neuem Text ist sie überholt, wie nach jeder Änderung |
| überholt | unbeantwortet | keine Antwort. Gefragt wird, wen n fragt, der gemeinsame nur bei neuem Text. Trifft das nicht zu, bleibt a überholt |
| unbeantwortet | unbeantwortet, fragt die andere Seite als a | beide werden gefragt (`beide`), der gemeinsame wegen n nur bei neuem Text |
| gilt nicht | sonst | a, mit frisch gerechnetem Vorschlag |
| fehlt | beantwortet | wie n, gültig nur für die Texte, zu denen sie gegeben wurde. Hat jemand den Widerspruch inzwischen umgeordnet, bleibt sein ruhender Satz beim neueren |
| fehlt | unbeantwortet | Der Dritte wird weiter gefragt, der gemeinsame nur bei neuem Text |

Wer gefragt ist, zählt nur an verschiedenen Ankern. Am selben Anker fehlt beiden der Vergleich. Kommt eine Frage neu, gehört sie dem gemeinsamen, denn er hat sich geändert. Ein unbeteiligter Dritter behält so seine Freigabe. Eine Antwort, die wegen eines Textes überholt war, gilt wieder, wenn beim Zusammenführen genau der Text entsteht, zu dem sie gegeben wurde.

Verlieren Bausteine dabei die Freigabe oder zählende Antworten, nennt der Dialog jeden mit Namen, auch Dritte und den, der aufgeht. Gerechnet wird das mit `faellt` am fertigen Ergebnis, bei dem, der aufgeht, am gemeinsamen. Kommt einer dazu, während der Dialog offen ist, führt der erste Tipp nur hin. Bleibt danach am gemeinsamen oder seinetwegen an einem Dritten etwas offen, sagt es die Meldung, mit einer Taste dorthin.

Ältere Sicherungen dürfen zu einem Paar mehrere Verbindungen enthalten. Beim Einlesen macht `eineJePaar` daraus eine, mit denselben Regeln und mit neuem Text, damit eine offene Frage nicht gegen eine Antwort verliert. Trifft sie auf einen Widerspruch, gilt der, auch ein geklärter. Bei gleichem Rang entscheidet die `id`, nicht die Reihenfolge in der Datei. Wird die vereinte Klärung zu lang für den Speicher, lehnt das Einlesen die Datei ab. Ein `ruht` ohne `in` gilt als von Hand abgelegt. Eine Datei, in der ein Baustein über `in` in sich selbst zurückführt, wird abgelehnt.

## 5. Freigaberegeln (`src/kern/stand.js`)

`kern(baustein)` ist der Fingerabdruck der Inhaltsfelder. `stand(baustein, daten)` nimmt die Klärungssätze dazu (`klaerungenVon`): jede Zeile einmal, sortiert, ohne die Verbindungen zu Aufgegangenen. Blatt, Karte und Ausdruck zeigen dieselbe Liste. Beides dient dem Erkennen von Änderungen, nicht dem Schutz vor Fälschung.

| Kriterium | erfüllt, wenn | nicht erfüllt, solange |
| --- | --- | --- |
| Vollständig | Anker, Auslöser, mindestens ein Schritt, Hilfsmittel, Sicherheit und Einstufung `kritisch` angegeben sind und ein gültiges Peer-Urteil `nachvollziehbar: ja` vorliegt | etwas fehlt. „Keine nötig“ muss ausdrücklich gewählt sein, leer zählt als fehlend |
| Widerspruchsfrei | ein Anker dasteht, ein Mensch den Baustein mit jedem anderen am selben Anker verglichen hat, jede bestätigte Verbindung `widerspricht` eine Klärung hat, die sagt, wann welcher Weg gilt, und jeder Vorschlag an einem anderen Anker eingeordnet ist | ein Vergleich fehlt („Mit 2 Einträgen an Presse 9 noch nicht verglichen“), ein Peer `passt: nein` gemeldet hat und der Einwand offen ist, eine Seite seit der Klärung geändert wurde oder die Klärung aus einem Zusammenführen kommt und noch von niemandem für dieses Paar bestätigt ist |
| Richtig | mindestens ein gültiges Urteil `richtig: ja` von einer Person mit `erfahrung: selbst` vorliegt, die nicht erfasst hat | ein `richtig: nein` offen ist |

- **Gültig** ist ein Urteil nur, wenn die Karte bekannt ist, ihr `stand` dem heutigen Stand entspricht und die Person nicht zu den Erfassern gehört. `unsicher` erfüllt nichts und sperrt nichts.
- Ein **Einwand** (`nein`) sperrt, bis der Inhalt geändert ist oder eine Person mit Fachverantwortung ihn mit Begründung klärt. Je Person und Frage zählt die jüngste Antwort: Ein Ja derselben Person auf eine neuere Karte hebt ihr Nein auf, `unsicher` und das Ja anderer nicht.
- **Freigeben** kann eine Person erst, wenn alle drei Kriterien erfüllt sind. Sie darf nicht Erfasser sein. Bei `kritisch: true` braucht sie Fachverantwortung.
- Status „Kuratiertes Erfahrungswissen“ gilt genau dann, wenn alle drei Kriterien erfüllt sind und `freigabe.stand` dem heutigen Stand entspricht. Sonst „Entwurf“ (noch keine Karte verschickt) oder „In Klärung“.
- Jede Inhaltsänderung lässt Urteile und Freigabe verfallen. Vor dem Bearbeiten eines kuratierten Bausteins sagt die App das.
- **Umordnen**: Die Klärung bleibt im Satz und im Verlauf, `bewerte` beachtet sie nur bei `widerspricht`. Wer dorthin zurückstellt, hat sie wieder. Eine Ausnahme nach dem Zusammenführen steht im Prüfbericht. `wegfall` nennt vorher die Bausteine, die Freigabe oder zählende Antworten verlieren, die Oberfläche fragt dann nach und bietet „Zurückholen“ an.
- **Ablegen** und Hervorholen darf, wer den Baustein ursprünglich festgehalten hat oder Fachverantwortung trägt. Wer unter `bearbeitet` steht, darf es nicht. Fehlt das Feld in einem älteren Bestand, zählen nur die Personen, von denen eine Aufnahme in dem Baustein steckt (`nurBearbeitet`).
- Ein bloßer Vorschlag des Azubis stuft einen alten, kuratierten Baustein nie herab, ein fehlender Vergleich auch nicht: Er steht daneben und sperrt nur eine neue Freigabe. Erst eine von einem Menschen bestätigte Verbindung `widerspricht` hebt die Freigabe auf.
- `widerspruchsfrei` nennt, worauf es sich stützt: `andere` sind die übrigen Bausteine am selben Anker, `verglichen` sagt, wer womit verglichen hat. Gibt es keine anderen, steht das da. Verglichen wird nur, was denselben Anker trägt. Was die Firma sonst weiß, kennt die App nicht, und das sagt sie auch.
- Ein Regelwerk für alle Wege: Oberfläche, eingefügte Antwort, Import und Beispiel rufen dieselben Funktionen auf.

## 6. Karte für Peers

Genau ein Baustein, drei Fragen, eine Angabe zur eigenen Erfahrung, ein Kommentar. Ziel 60 Sekunden.

Ein Link in eine lokale Datei öffnet nur auf dem eigenen Rechner. Deshalb drei Wege, die ohne Server funktionieren:

1. **In der App** (`app`): Person ist im Kollegium dieses Geräts, der Baustein erscheint bei ihr unter „Prüfen“, passend zu ihren Gebieten.
2. **Kartendatei** (`datei`): Die App erzeugt eine kleine, eigenständige HTML-Datei mit genau dieser Karte. Doppelklick genügt, die App braucht dafür niemand. Am Ende steht ein Antwortcode zum Zurückschicken, der hier unter „Antwort einfügen“ landet.
3. **Nachricht** (`nachricht`): lesbarer Text mit den drei Fragen für Mail oder Teamkanal, kopieren oder `mailto`. Die Antwort trägt jemand von Hand ein, sichtbar als „übertragen“. Das geht auch noch, wenn der Baustein inzwischen aufgegangen ist. Nur „Datei noch einmal“ gibt es dann nicht mehr.

Vor dem Versand zeigt die App eine Vorschau genau dessen, was hinausgeht. Nicht enthalten: Aufnahmen, Tonnotizen, Gesprächsverlauf, Namen anderer Peers. Namen der Erfasser nur, wenn angehakt (ab Werk aus). Hinweise auf Persönliches werden vorher gezeigt, ebenso, dass noch ein Widerspruch offen ist. Die Karte selbst sagt davon nichts. Karte und Antwort sind lesbar, nicht verschlüsselt, das steht am Knopf.

Antwortcode: `FRA1.` plus base64url von JSON, höchstens 8 KB. Er ist fremde Eingabe: feste Feldliste, Längen, erlaubte Werte, keine unbekannten Felder. Bekannte Karte, noch ohne Antwort, sonst verständliche Ablehnung mit Grund. Veralteter Stand wird angenommen und als „bezieht sich auf eine ältere Fassung“ gezeigt, zählt aber nicht. Der Code muss Zeilenumbrüche und Text drumherum aus Mails vertragen.

Kartendatei: eigene CSP mit Skript-Hash, Daten in `<script type="application/json">` mit maskiertem `<`, kein Netz, kein Speicher, hell und dunkel, ab 320 px, mit Tastatur bedienbar.

## 7. Speicher (`src/speicher.js`)

IndexedDB `freitagsrunde`, Beispiel getrennt in `freitagsrunde-beispiel`. Jede Änderung läuft als `aendere(sammlung, id, (satz) => neuerSatz)` in einer Transaktion auf dem frischesten Satz, mehrere Sätze gemeinsam über `zusammen([...])`. Kein Fenster schreibt je einen ganzen alten Satz zurück. Änderungen melden sich über `BroadcastChannel`, dazu Zähler in der Datenbank, der beim Fokus und alle zwei Sekunden im sichtbaren Fenster gelesen wird. Laufende Eingaben hängen an der `id`, überstehen fremde Änderungen, Neuladen und Absturz (Sammlung `eingabe`). Eine angefangene Klärung oder Antwort zu einem Aufgegangenen steht beim gemeinsamen im Feld. Die Klärung merkt sich dazu den Satz, der beim Tippen dastand (`{text, basis}`). Ist seitdem einer dazugekommen, steht er über dem Feld und bleibt beim Speichern erhalten. Löschen einer Aufnahme löscht den Ton mit und lässt Verweise im Baustein als „Aufnahme gelöscht“ stehen. Ohne IndexedDB läuft die App im Arbeitsspeicher mit dauerhaftem Hinweis. Voller Speicher: Meldung, Eingabe bleibt stehen.

Sicherung: eine JSON-Datei mit Kennung, Fassung und Tonnotizen (Anzahl und Größe stehen am Knopf). Einlesen prüft streng nach Feldliste, Verweisen und Größe, zeigt den Inhalt und ersetzt erst nach Rückfrage, nachdem der alte Stand als Datei angeboten wurde. Gelesene Freigaben werden nach Abschnitt 5 neu berechnet, nicht geglaubt.

## 8. Oberfläche

Fünf Bereiche: **Erfassen, Woche, Freitag, Prüfen, Wissen**. Unten am Telefon, seitlich am Rechner. Dazu Kollegium, Einstellungen, Hilfe.

- **Start**: leer, mit zwei Wegen. „Selbst anfangen“ (Kürzel und Rolle) und „Beispielwoche ausprobieren“.
- **Beispielbereich**: dauerhaft beschriftet, zurücksetzbar, oben ein Umschalter der Rolle (Monteur, Mechatroniker, Innendienst, Außendienst, Kollege ohne Rekorder, Fachverantwortung). Ein kurzer Faden führt durch den Kreislauf („Als Nächstes: Runde starten“), lässt sich ausblenden.
- **Erfassen**: ein Tipp auf die Art merkt den Moment sofort mit Zeit und zuletzt benutztem Anker, Rückgängig daneben. Danach freiwillig Anker, Notiz, Tonnotiz bis 60 Sekunden, „Für Freitag“ oder „Nur für mich“. Knöpfe mindestens 88 px hoch, mit Handschuh und einer Hand am unteren Rand erreichbar. Ohne Entscheidung bleibt eine Aufnahme `offen` und kommt nicht in die Runde, die App erinnert in der Woche daran.
- **Woche**: das Wochenband von Montag bis Freitag mit den Aufnahmen als Marken, darunter die Liste. Hinweise auf Lücken und Persönliches am Eintrag.
- **Freitag**: „Runde starten“ geht an jedem Tag. Briefing (Themen, Häufungen, Einträge zum Vergleichen, geschätzte Dauer), dann das Gespräch: links der Azubi, rechts die eigene Antwort, daneben die Quelle. Je Thema folgen Rückfragen, Lücken, die gemeinsame Seite, Vergleichen, Klären, Zusammenführen (nur nach „Dasselbe“) und der fertige Baustein mit der Frage, wer ihn ansehen soll.
- **Vergleichen** ist eine Station, egal wie viele Einträge am Anker stehen, und sieht im Gespräch und am Baustein gleich aus.
   - Immer die ganzen Texte beider Seiten, nie ein Auszug. Dazu „Keine nötig“, die Einstufung und ein Titel, den jemand selbst geschrieben hat. Hervorgehoben ist, worin sich ähnliche Sätze unterscheiden, auch ohne Verdacht.
   - „Dasselbe“ (`gleich`), „Passt zusammen“ (`verwandt`) und „Widerspricht sich“ (`widerspricht`) sind gleich groß und gleich gestaltet. Nur bei Wort für Wort gleichem Text ist „Dasselbe“ Haupttaste oder angekreuzt.
   - Bei einem Eintrag genügt ein Tipp. Bei mehreren stehen alle in einer Liste, Verdächtiges oben mit „Hier stimmt vielleicht etwas nicht überein“, und ein Tipp bestätigt den Rest. Fehlt einem Verdacht die eigene Antwort, führt die App dorthin. Der Titel der eigenen Notiz bleibt beim Blättern oben stehen. Was dieselbe Person am selben Tag schon gelesen hat, steht in einer zweiten Liste darunter, ebenfalls mit dem ganzen Text. Zugeklappt ist nichts, wofür der Tipp gilt.
   - Die Wahl hängt an beiden Texten und an der bisherigen Antwort. Ändert sich etwas davon, ist sie weg, auch eine bisherige Antwort, die jemand gerade ändern wollte. Die Stelle trägt dann „Gerade geändert“, und der nächste Tipp führt nur dorthin, auch bei einem einzelnen Eintrag und beim Umordnen, Zusammenführen und Klären. Was jemand zur Klärung schon getippt hat, bleibt stehen.
   - Beim Klären stehen beide Texte offen daneben, so wie sie heute lauten.
   - Ist einer der Bausteine freigegeben, steht dabei, was „Widerspricht sich“ auslöst, und vor dem Klärungssatz, dass er eine neue Karte braucht.
   - Fehlt zur Freigabe nur noch der Vergleich, bietet ihn das Gespräch auch am älteren Baustein an.
- **Prüfen**: Karten für die gewählte Person, Antwort einfügen, offene Einwände und Klärungen für Fachverantwortung. Dazu Bausteine, denen zur Freigabe nur der Vergleich fehlt, und solche, deren Freigabe oder beantwortete Karte einen anderen `stand` trägt als heute, für alle, die sie festgehalten haben, und die Fachverantwortung. Fehlt vor der neuen Karte noch etwas, steht es in der Zeile. Zum Nachsehen stehen dort Paare, bei denen die Regeln heute stutzen, und ältere Bausteine aus Aufnahmen verschiedener Personen. Nur das Nachsehen zählt nicht als offen. Hat sich seit einem Nein eine Klärung geändert, bietet der Einwand eine neue Karte an dieselbe Person an.
- **Wissen**: Suche, Filter nach Anker, Rolle, Status. Baustein mit Dreiersiegel (drei Segmente, je Kriterium eines, mit Text), was noch fehlt und wer es klären kann, wer womit verglichen hat samt der Grenze dieses Vergleichs, Verbindungen nebeneinander („Wann welcher Weg gilt“), Herkunft jedes Satzes, Verlauf, Druck.

**Gestaltung.** Vorbild ist der echte Flugschreiber: leuchtendes Rekorder-Orange, dunkles Metall, Papierstreifen. Das Wochenband ist das Erkennungszeichen: ein Aufzeichnungsstreifen, dessen Marken am Freitag zu Knoten zusammenlaufen. Er erscheint groß auf dem Start (mit echten Daten der Beispielwoche), als Navigation in der Woche und beim Start der Runde als kurze Bewegung, in der die Marken zu Bausteinen werden. Kein Baukasten-Aussehen: keine Verlaufsflächen als Schmuck, keine gleichförmigen Kartenraster, keine Emojis. Systemschrift mit klarer Größenstaffel, Ziffern in Zeiten und Werten tabellarisch. Hell und Dunkel gleichwertig, Orange für Text auf Kontrast geprüft. Bewegungen kurz, mit `prefers-reduced-motion` aus.

**Unerwartete Fehler**: Die App hört auf `error` und `unhandledrejection`, zeigt einen ruhigen Satz mit dem Hinweis, ob die Eingabe gesichert ist, und bleibt bedienbar (Test im Browser).

Sprache der App: kurze deutsche Sätze, du-Form, nie belehrend. Keine Gedankenstriche als Bindewort, keine Floskeln. Personen neutral bezeichnen.

## 9. Beispielwoche (`src/kern/beispiel.js`)

Letzte abgeschlossene Woche Mo bis Do, vom heutigen Tag aus gerechnet. Etwa 16 Aufnahmen aus vier Rollen, etwa 9 ältere Bausteine aus dem letzten Jahr. Muss enthalten: einen Widerspruch (erster Schritt bei Pumpe B3), eine Präzisierung (nur bei Frost), eine Ergänzung (Hilfsmittel), ein bekanntes Thema in anderen Worten, eine Häufung aus zwei Rollen (zwei Bausteine, die jemand vergleicht), ein neues Thema, einen Tipp ohne Notiz, eine Aufnahme mit Hinweis auf Persönliches (Nummer aus dem reservierten Bereich), eine private, einen sicherheitskritischen Baustein, eine wartende Karte für den Kollegen ohne Rekorder, einen offenen Einwand. Alles fachlich plausibel und ungefährlich: wo Spannung, Druck oder Höhe vorkommen, steht das Sichern zuerst. Beschriftet als erfunden. Der Inhalt entsteht über dieselben Funktionen wie echte Eingaben, nicht über fertige Ergebnisse.

## 10. Technik

- `index.html` aus `src/` über `tools/build.mjs`, abgeleitet von `../gefuegeplan/tools/build.mjs` (dort nur lesen). Ohne Service Worker und ohne Paketauswahl. Platzhalter, Lizenztexte, `--check`, Symbolliste bleiben.
- CSP: `default-src 'none'; script-src 'sha256-…'; style-src 'sha256-…'; img-src data:; media-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'`. Keine `style`-Attribute im HTML.
- Abhängigkeiten nur für den Bau: esbuild 0.28.2, lucide-static 1.94.0, playwright 1.66.1, axe-core 4.14.1. Nichts Fremdes zur Laufzeit außer den Symbolen.
- Jeder Nutzertext geht als Text ins DOM (`textContent` oder ein Baustein, der maskiert).
- Tonaufnahme: `MediaRecorder`, etwa 24 kbit/s, Grenze 60 Sekunden, Mikrofon sofort freigeben. Fehlt Recht oder Gerät, bleibt der Textweg, mit klarer Meldung. Hinweis auf die Diktierfunktion der Telefontastatur.

### Modulschnitt

```
src/kern/typen.js     ROLLEN, ARTEN, ANKER, FELDER, neu(sammlung, werte), pruefe(sammlung, satz)
src/kern/worte.js     begriffe(text), aehnlich(a, b, bestand), saetze(text), wortgleich(a, b), gleicherAnker(a, b), amSelbenAnker(x, y)
src/kern/sprache.js   wann(zeitpunkt, jetzt), bei(anker), an(anker), tat(satz), gegenstand(satz), Bausteine für ganze Fragen
src/kern/hinweise.js  persoenliches(text), luecken(aufnahme), gefahren(text)
src/kern/entwurf.js   entwirf(episode), titelVon(baustein, art, vergeben), inhalt(baustein), bedingung(satz)
src/kern/aussage.js   streit(neu, alt, ankerText), abweichung(satz, satz), sagtDasselbe(satz, satz)
src/kern/vergleich.js vergleiche(baustein, bestand), streit(neu, alt), abweichung
src/kern/fragen.js    fragen(baustein, verbindungen, daten)
src/kern/runde.js     woche(datum), buendle(aufnahmen, bestand), briefing(person, daten, jetzt), beantworte(baustein, frage, antwort),
                      zuVergleichen(baustein, daten, jetzt, wieder), entscheide(daten, person, baustein, liste, antworten), ordneEin(verbindung, art, person, daten),
                      schonGelesen(id, person, daten, seit), wartende(baustein, daten), inSich(baustein, daten), sichte(baustein, person), vonHand(baustein),
                      gegenstimmen(baustein, daten), zuGross(daten, person, jetzt), fuehreZusammen(alt, neu, daten) -> {satz, zugaben, hinweise, aenderungen},
                      vereinige(a, n, {alt, neu, vorher, danach, neuerText, jetzt}) -> Verbindung oder null, eineJePaar(daten, jetzt),
                      starte(daten, person, jetzt) -> Änderungen
src/kern/stand.js     kern(baustein), stand(baustein, daten), klaerungenVon(baustein, daten), aufgegangen(baustein), ziel(baustein, daten),
                      bewerte(baustein, daten), amAnker(baustein, daten), darfFreigeben(person, baustein, daten),
                      einordnung(v, daten), fragt(v, id, daten), abdruecke(v, daten), gestempelt(v, daten), fassung(id, daten), geklaert(v, daten),
                      darfPruefen(person, baustein, daten), bestaetige(...), faellt(vorher, danach, ids), wegfall(v, art, daten), klaere(...), wendeEinwandAb(...)
src/kern/karte.js     karteAus(baustein, daten, optionen), alsNachricht(karte), liesAntwort(text), nimmAn(antwort, daten)
src/kern/sicherung.js packe(daten), lies(text)
src/kern/beispiel.js  beispiel(heute) -> daten
src/ansicht/verbindung.js  blick(ort, ids, satz) -> {neu(id), marke(id), antworte(rechne, mehr)}, gegenueber, vergleich, klaerung, zusammenlegen
src/speicher.js  src/sprachmodell.js  src/ton.js  src/app.js  src/ansicht/*.js  src/stil.css  src/seite.html
src/kartendatei/      karte.js, stil.css, seite.html (eigener Bau, im Hauptprogramm eingebettet)
```

`daten` ist ein Objekt mit je einer Map oder Liste pro Sammlung. Kernfunktionen ändern nichts selbst, sie liefern neue Sätze oder Änderungen. Ihre eigenen Meldungen tragen `fehler.eigen = true`, alles andere zeigt die Oberfläche als allgemeinen deutschen Satz. `bewerte` liefert `{status, kriterien: {vollstaendig, widerspruchsfrei, richtig}: {ok, offen: [{text, wer, wohin}]}}`, bei `widerspruchsfrei` dazu `andere` und `verglichen: [{mit, art, person, zeit}]`.

## 11. Pflichttests

Node (`tests/kern`): jede Zeile aus Abschnitt 5 mit Gegenbeispiel, darunter veraltete Antwort zählt nicht, Erfasser bestätigt sich nicht selbst, offener Widerspruch sperrt, kritisch ohne Fachverantwortung sperrt, `unsicher` ist nicht `ja`, leer ist nicht „keine nötig“, Änderung nach Freigabe hebt sie auf, Vorschlag stuft Altes nicht herab, Änderung am anderen Baustein öffnet die Klärung wieder, doppelte Antwort, manipulierte Antwort, manipulierte Sicherung. Dazu eine Tabelle von Satzpaaren (`paare.mjs`), bei denen der Azubi fragen muss, nicht widersprechen darf, Gleiches erkennt oder den Gegensatz noch übersieht, in beide Richtungen (`paare.test.mjs`). Dieselben Paare laufen mit abgeschalteter Erkennung durch den Prüfstein (`pruefstein.test.mjs`), gegen den Bestand und in derselben Woche in beiden Reihenfolgen. Danach ändert er Texte auf den Umwegen über Ablegen, Ankerwechsel, Umordnen und Zusammenführen, und keiner lässt eine alte Antwort weiter gelten. Alle Paare, bei denen er stutzen muss, laufen in beiden Richtungen nach „Dasselbe“ durchs Zusammenführen, und durch kommt nur andere Wortstellung (`sechste-pruefung.test.mjs`). Antworten zweier Leute zum selben Paar, der Titel nach dem Zusammenführen und die Zeit fürs zweite Lesen stehen in `siebte-pruefung.test.mjs`. Für das Zusammenführen gibt es ein eigenes Modell (`modell.mjs`), das nur mitschreibt, was Menschen gesagt haben, und nach jedem Schritt zufälliger Abläufe an Status, Listen, Karte, Seite und Dialog nachmisst (`modell.test.mjs`). Daneben stehen ein Gitter über jede Zeile der Tabelle aus Abschnitt 4 (`gitter.test.mjs`), die neun Funde (`neunte-pruefung.test.mjs`) und das, was das Gitter nicht erreicht (`vereinige.test.mjs`). Dazu Bündeln, Abgleich, Fragen und Satzherkunft an der Beispielwoche für jeden Wochentag und über den Jahreswechsel (ISO-Woche 53).

Browser (`tests/ui.mjs`, Chromium, Firefox, WebKit, je `file://`): der ganze Kreislauf am Beispiel samt echter Kartendatei in eigenem Kontext und Antwortcode zurück, der Vergleich mit einem und mit mehreren Einträgen, eigener leerer Bereich, zwei Fenster mit gleichzeitiger Änderung, Neuladen mitten in der Antwort, Sicherung hin und zurück, Tastatur, 320, 390, 768, 1440 px, axe hell und dunkel, keine Netzzugriffe, keine Konsolenfehler. Höchstens zwei Browser zugleich, der Rechner ist stark belegt.

## 12. Doku

`README.md` nach Hausregel 12, `docs/Handbuch.md`, `docs/Pruefung.md`, `THIRD_PARTY_NOTICES.md`. Lizenz `UNLICENSED`. Kein Git, keine Veröffentlichung.
