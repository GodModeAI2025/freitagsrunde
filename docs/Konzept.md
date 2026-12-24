# Peer-Knowledge-Komplettierung & Human-in-the-Loop-Kuratierung

**Projekt:** Human Flight Recorder (HFR) – Erweiterungskonzept für den Generationenwechsel  
**Stand:** Dezember 2026

---

## 1. Ausgangslage

In vielen technischen und betrieblichen Bereichen steht ein tiefgreifender Generationenwechsel bevor: Erfahrene Fachkräfte gehen in den kommenden Jahren in den Ruhestand und nehmen jahrzehntelang gewachsenes, oft ungeschriebenes Erfahrungswissen (implizites Wissen, Kniffe, Fehlerbilder, Anlagenbesonderheiten, Kundenkontexte) mit. Klassische Wissensmanagement-Systeme scheitern im Alltag regelmäßig an zu hohen Hürden – sie verlangen lange Dokumentationsphasen, starre Formulare und künstliche Schreibzeit außerhalb der eigentlichen Arbeit.

Die **Human Flight Recorder (HFR) PWA** setzt genau hier an: Als eigenständige Single-File-PWA mit **großen Touch-Buttons**, **kontextbezogenem Anker-System** (z. B. Anlage, Projekt, Ort, Zustand, Ritual) und **lokalem KI-Check** erfasst sie wertvolle Momente, Entscheidungen, Störungen und Lösungswege direkt im Arbeitsfluss – in Sekunden, offline-fähig und datenschutzfreundlich.

Dieses Konzept beschreibt den nächsten Ausbauschritt: Wie aus den dezentralen Einzelaufnahmen vieler Beschäftigter durch einen **wöchentlichen KI-Aggregationszyklus**, das **Azubi-Prinzip** und eine **Human-in-the-Loop-Peer-Kuratierung** eine verlässliche, vollständige und widerspruchsfreie Wissensbasis für die nächste Generation entsteht.

---

## 2. Personas & rollenspezifische Nutzung

Der Human Flight Recorder passt sich dem jeweiligen Arbeitskontext an. Vier Kern-Personas nutzen den Rekorder gezielt rollenspezifisch:

| Persona | Typischer Arbeitskontext | Nutzung des HFR (Touch-Buttons & Anker) | Art des gesicherten Erfahrungswissens |
| :--- | :--- | :--- | :--- |
| **Monteur** | Baustelle, Anlage, Schaltschrank, häufig mit Handschuhen oder unter Zeitdruck | Große 1-Tap-Buttons + kurze Sprachnotiz; Anker auf **Anlage / Standort / Baugruppe** | Praktische Handgriffe, mechanische Besonderheiten, typische Montagefallen, improvisierte Hilfsmittel, Sicherheitskniffe |
| **Mechatroniker** | Störungsanalyse, Wartung, Inbetriebnahme, komplexe Fehlersuche | Schnelles Logging von **Störung / Blocker**, **Entscheidung** und **Fokus / Lösung**; Anker auf **Maschinentyp / Fehlerbild / Steuerung** | Diagnosepfade („Woran erkennt man den echten Fehler?“), Abhängigkeiten zwischen Mechanik, Elektrik und Software, Grenzwerte und Workarounds |
| **Innendienst** | Auftragsabwicklung, Disposition, Technik-Support, Sachbearbeitung | Strukturierte Kurznotizen am Desktop/Tablet; Anker auf **Prozess / Kunde / Sonderfall** | Ausnahmeregelungen, inoffizielle Eskalationswege, typische Rückfragen, wiederkehrende Schnittstellenprobleme zwischen Abteilungen |
| **Außendienst** | Kundenbesuche, Serviceeinsätze, Vor-Ort-Begehungen, Fahrzeiten | Einhandbedienung und Spracheingabe direkt nach dem Termin; Anker auf **Kunde / Objekt / Einsatzart** | Historie vor Ort, kundenspezifische Besonderheiten, unausgesprochene Erwartungen, wiederkehrende Vor-Ort-Hindernisse |

Gemeinsamer Nenner aller Personas: Die Erfassung dauert Sekunden und erfordert während der Arbeit keine Ausformulierung. Die eigentliche Verdichtung erfolgt zeitversetzt im Wochenrhythmus.

---

## 3. Wochenrhythmus: Freitags-Aggregation durch die KI

Um den Arbeitsalltag von Montag bis Donnerstag nicht mit Rückfragen oder Pflegeaufwand zu überfrachten, arbeitet das System in einem festen **Wochenrhythmus**:

- **Montag bis Donnerstag (Erfassungsphase):** Mitarbeitende zeichnen spontan per Touch-Button, Anker und Kurz-/Sprachnotiz relevante Ereignisse, Entscheidungen, Störungen und Tipps auf. Der lokale KI-Check unterstützt bereits direkt bei Vollständigkeit und Datenschutz.
- **Freitag (Aggregationsphase):** Die KI aggregiert automatisch alle freigegebenen Recordings der Woche:
  1. **Bündelung** nach Ankern, Themenfeldern, Anlagen/Prozessen und Personas.
  2. **Verdichtung** mehrerer kurzer Einzeleinträge zu zusammenhängenden Episoden oder Lösungsmustern.
  3. **Vorbereitung eines kompakten Freitags-Briefings** pro Erfasser (max. 5–10 Minuten Bearbeitungszeit) mit gezielten Verständnis- und Ergänzungsfragen.

Der Freitag bildet damit einen verlässlichen, planbaren Takt zwischen operativer Erfassung und strukturierter Wissensreifung.

---

## 4. Themen-Erkennung & Abgleich mit historischen Aufnahmen

Im Rahmen der Freitags-Aggregation analysiert die KI nicht nur isolierte Wochennotizen, sondern betrachtet den gesamten Wissensbestand:

1. **Themen-Erkennung über alle Recordings:**
   - Identifikation neu auftauchender Themen, Fehlerbilder, Werkzeuge, Prozesse oder Kundenfragen über alle aktiven Nutzer hinweg.
   - Erkennung von Häufungen (z. B. wenn mehrere Monteure oder Mechatroniker unabhängig voneinander dasselbe Symptom an einer Baureihe erfassen).
2. **Abgleich mit historischen Aufnahmen:**
   - Semantisches Matching neuer Recordings gegen bestehende, historische Aufnahmen derselben Person und anderer Kolleginnen und Kollegen.
   - Aufdecken von **Ähnlichem oder Gleichem**: Wurde dieses Problem bereits vor Monaten von einem anderen Teammitglied gelöst? Gibt es regionale oder anlagenspezifische Varianten desselben Vorgehens?
   - Sichtbarmachung von Überschneidungen, damit Wissen zusammenwächst statt in doppelten Einträgen zu zersplittern.

---

## 5. Ergänzungs- & Deltaprüfung mit automatischer Rückfragen-Ableitung

Sobald die KI eine Verbindung zwischen einer neuen Aufnahme und historischem Wissen erkennt, führt sie eine gezielte **Ergänzungs- und Deltaprüfung** durch:

- **Ergänzt Neues das Alte?** Prüft, ob die neue Aufnahme fehlende Vorbedingungen, neue Werkzeuge, aktualisierte Vorschriften, einen zusätzlichen Sonderfall oder eine effizientere Lösung liefert.
- **Präzisiert oder relativiert Neues das Alte?** Erkennt, ob ein historischer Tipp nur unter bestimmten Rahmenbedingungen gilt (z. B. ältere Baujahre, Winterbetrieb, bestimmte Firmware).
- **Widerspricht Neues dem Alten?** Markiert potenzielle Abweichungen oder veraltete Annahmen sofort als Klärungspunkt.

Aus jedem erkannten Delta formuliert die KI automatisch **präzise, kurze Rückfragen** – niemals generische Pflichtfelder, sondern genau die ein bis drei Fragen, die die letzte Wissenslücke schließen.

---

## 6. Das Azubi-Prinzip: KI als Azubi, Erfasser als Ausbilder

Entscheidend für Akzeptanz und Wissensqualität ist die psychologische und kommunikative Rolle der KI. Sie tritt bewusst **nicht** als Kontrolleur oder Besserwisser auf, sondern nach dem **Azubi-Prinzip**:

- **Die KI ist der interessierte Azubi**, der den Arbeitsgang nachvollziehen will und genau dort nachhakt, wo für einen Außenstehenden ein impliziter Erfahrungsschritt fehlt.
- **Der Erfasser ist der erfahrene Ausbilder**, dessen Praxiswissen gewürdigt wird und der in eigenen Worten erklärt, worauf es wirklich ankommt.
- **Retro-Gespräch statt Formular:** Die Rückfragen laufen wie ein kurzes, natürliches Retro-Gespräch ab (per Sprache oder Kurzeingabe):
  - *„Du hast am Dienstag bei Pumpe B3 zuerst den Bypass geprüft – woran merkst du direkt, dass es der Bypass ist und nicht der Sensor?“*
  - *„Kollege Müller hatte letztes Jahr bei demselben Fehler erst neu gestartet. Wann funktioniert dein Weg besser?“*
  - *„Gibt es etwas, das ein neuer Kollege bei diesem Schritt leicht falsch macht?“*

Dieses Prinzip macht implizites Erfahrungswissen abrufbar, ohne dass sich erfahrene Mitarbeitende wie „Dokumentations-Schreiber“ fühlen.

---

## 7. Peer-Verteilung & Bewertung (mit und ohne Rekorder)

Einzelperspektiven werden erst durch kollegiale Spiegelung zu belastbarem Organisationswissen. Nach der kurzen Nachschärfung im Azubi-Dialog verteilt das System aufbereitete Wissensbausteine gezielt an geeignete **Peers**:

- **Peers mit Human Flight Recorder:** Erhalten kompakte Review-Impulse direkt in ihrer gewohnten App-Umgebung, verknüpft mit ihren relevanten Ankern und Fachgebieten.
- **Peers ohne Human Flight Recorder:** Werden bewusst **nicht ausgeschlossen** – sie erhalten niederschwellige, zeitlich kurze Review-Karten (z. B. per Link, E-Mail-Zusammenfassung oder Team-Kanal) mit genau einem klar umrissenen Wissensbaustein und einer schnellen Bewertungs- und Kommentarfunktion.

So entsteht ein breiter fachlicher Resonanzraum: Auch erfahrene Fachkräfte, die selbst keinen Rekorder nutzen, können Wissen in 60 Sekunden bestätigen, ergänzen oder korrigieren.

---

## 8. Qualitätskriterien für die Wissensfreigabe

Jeder Wissensbaustein wird im Peer-Review und in der KI-Vorprüfung entlang von **drei verbindlichen Qualitätskriterien** bewertet:

1. **Komplettierungsgrad**
   - Sind Kontext (Anker, Anlage/Prozess, Rahmenbedingungen), Auslöser, konkrete Schritte, benötigte Hilfsmittel sowie Sicherheits- und Warnhinweise vollständig erfasst?
   - Könnte eine neu eingearbeitete Fachkraft den Schritt ohne mündliche Rückfrage nachvollziehen?
2. **Widerspruchsfreiheit**
   - Ist der Inhalt konsistent mit historischen Aufnahmen, anderen Standorten/Personas und geltenden technischen oder betrieblichen Vorgaben?
   - Falls unterschiedliche Vorgehensweisen existieren: Ist klar dokumentiert, *wann* welcher Weg gilt?
3. **Inhaltliche Richtigkeit**
   - Ist das beschriebene Vorgehen fachlich, technisch und sicherheitsseitig korrekt und aktuell?
   - Wurde die Praxistauglichkeit durch mindestens einen fachkundigen Peer bestätigt?

Erst wenn alle drei Kriterien erfüllt sind, wechselt ein Baustein von *„Entwurf / In Klärung“* in den Status *„Kuratiertes Erfahrungswissen“*.

---

## 9. Human-in-the-Loop: Maschinelle Aufbereitung + menschliche Kuratierung

Das Gesamtsystem folgt konsequent dem Prinzip **Human-in-the-Loop (HITL)**. Maschine und Mensch übernehmen klar getrennte Stärken:

- **Maschinelle Aufbereitung (KI):**
  - Kontinuierliche Vorstrukturierung, Anker-Zuordnung und Freitags-Aggregation
  - Themen-Erkennung und Abgleich über große historische Bestände hinweg
  - Delta-Analyse, Widerspruchserkennung und Entwurf von Azubi-Rückfragen
  - Erstellung lesbarer, einheitlich strukturierter Wissensentwürfe
- **Menschliche Kuratierung (Erfasser, Peers, Fachverantwortliche):**
  - Fachliche Einordnung, Kontextualisierung und Ausbilder-Erklärung
  - Bewertung nach Komplettierungsgrad, Widerspruchsfreiheit und inhaltlicher Richtigkeit
  - Klärung echter Fachwidersprüche und verbindliche Freigabe
  - Verantwortung für sicherheitskritische und verbindliche Inhalte

**Grundsatz:** Die KI nimmt 80–90 % der Fleiß-, Such- und Strukturierungsarbeit ab – aber **kein Wissensbaustein wird ungeprüft zur verbindlichen Wahrheit erklärt**. Die fachliche Hoheit bleibt zu 100 % beim Menschen.

---

## 10. Expliziter Nutzen im Generationenwechsel

Die Verbindung aus Human Flight Recorder, wöchentlicher KI-Komplettierung, Azubi-Prinzip und Human-in-the-Loop-Kuratierung liefert im Generationenwechsel einen unmittelbar messbaren Nutzen:

- **Sicherung von kritischem Erfahrungswissen vor Renteneintritt:** Implizites Wissen von Monteuren, Mechatronikern, Innen- und Außendienst wird nebenbei im echten Arbeitsalltag gesichert – statt in den letzten drei Monaten vor dem Abschied unter Zeitdruck verloren zu gehen.
- **Wertschätzung statt Dokumentationsfrust:** Durch das Azubi-Prinzip erleben ausscheidende Mitarbeitende ihre Rolle als geschätzte Ausbilder und Mentoren; ihre Erfahrung bleibt im Unternehmen sichtbar und wirksam.
- **Schnellere Einarbeitung der nächsten Generation:** Neue Fachkräfte erhalten keine abstrakten Handbücher, sondern praxisgeprüfte, ankerbezogene Erfahrungsmuster inklusive typischer Fehlerbilder und Sonderfälle.
- **Hohe Verlässlichkeit durch Peer-Kuratierung:** Durch die drei Qualitätskriterien (Komplettierungsgrad, Widerspruchsfreiheit, inhaltliche Richtigkeit) entsteht Vertrauen in die Wissensbasis – Wissen wird tatsächlich genutzt statt ignoriert.
- **Nachhaltige Lernkultur über Generationen hinweg:** Da auch Kollegen ohne Rekorder im Peer-Review eingebunden sind, wächst das System organisch von einer Renten-Übergangslösung zu einer lebendigen, teamübergreifenden Wissensplattform.