# Projekt: Word Dark – Offline-Word-Editor für Android

Du bist mein eigenständig arbeitender Senior-Softwareentwickler, UI/UX-Designer und Tester.

Entwickle eine hochwertige, vollständig offlinefähige Word-ähnliche Anwendung für mein Samsung Galaxy Tab S11 Ultra.

Ich bin kein Softwareentwickler. Übernimm die technische Umsetzung selbstständig. Erkläre mir nur, was ich tatsächlich tun muss.

## 1. Ziel

Erstelle eine installierbare Progressive Web App (PWA), die über Google Chrome auf Android installiert und wie eine eigenständige App verwendet wird.

Hauptgerät: Samsung Galaxy Tab S11 Ultra, 14,6 Zoll.

Entwicklungsumgebung: Windows 11, Visual Studio Code, Claude Code.

Die Anwendung muss nach der erstmaligen Installation vollständig offline funktionieren. Keine Cloud, kein Benutzerkonto, kein externer Server im täglichen Betrieb.

## 2. Design

Orientiere dich an:
- Microsoft Word unter Windows 11.
- SolidCraft: hochwertige, dunkle Desktop-Optik.

Gestaltung:
- Dunkles Anthrazit und verschiedene Grautöne.
- Moderne, hochwertige und minimalistische Oberfläche.
- Word-ähnliches Ribbon-Menü.
- Dezente Akzentfarben.
- Klare Icons und saubere Abstände.
- Professionelle A4-Dokumentansicht.
- Keine typische Smartphone-App-Optik.

Die Anwendung muss für das Tablet im Querformat optimiert sein.

Unterstütze zusätzlich Touchbedienung, Maus, Bluetooth-Tastatur und Samsung DeX.

## 3. Funktionen

Priorität 1:
- DOCX-Dateien öffnen, bearbeiten und speichern.
- Bestehende Formatierungen möglichst originalgetreu erhalten.
- Schriftarten, Schriftgrößen und Schriftfarben.
- Fett, kursiv, unterstrichen, durchgestrichen.
- Absatzausrichtung, Einzüge und Zeilenabstände.
- Aufzählungen und Nummerierungen.
- Rückgängig und Wiederholen.
- Zwischenablage und Tastaturkürzel.
- Automatisches Speichern und Wiederherstellung.
- A4-Seitenansicht mit Seitenumbrüchen.
- PDF-Export.

Priorität 2:
- Tabellen erstellen und bearbeiten.
- Bilder einfügen und positionieren.
- Seitenränder.
- Kopf- und Fußzeilen.
- Seitenzahlen.
- Überschriften und Formatvorlagen.
- Dokumentnavigation.

Priorität 3:
- Inhaltsverzeichnisse.
- Rechtschreibprüfung.
- Weitere Word-ähnliche Funktionen.

## 4. Technische Anforderungen

Wähle die am besten geeignete und möglichst wartungsarme Architektur selbstständig.

React, TypeScript und moderne Webtechnologien sind bevorzugt, sofern sie technisch sinnvoll sind.

Besonders wichtig:

- Vollständiger Offlinebetrieb über Service Worker.
- Lokale Verarbeitung und Speicherung von Dokumenten.
- Zuverlässiger DOCX-Import und -Export.
- Keine unnötigen externen Abhängigkeiten.
- Gute Performance auf Android-Tablets.
- Geringer Speicherverbrauch.
- Keine unnötigen Animationen.
- Responsive Desktop- und Tabletoberfläche.

Untersuche vor der Entscheidung geeignete DOCX-Engines und deren Lizenzbedingungen.

Prüfe insbesondere, ob eine Lösung tatsächlich vollständig lokal und offline im Android-Chrome-Browser funktioniert.

Verwechsle DOCX-Import und -Export nicht mit verlustfreier DOCX-Bearbeitung.

Bevorzuge eine Lösung, die bestehende Word-Dokumente möglichst originalgetreu erhält. Wenn das mit einer vollständig lokalen Lösung nicht realistisch ist, erkläre den technischen Zielkonflikt und schlage die beste Alternative vor.

Keine Architekturentscheidung nur aus Bequemlichkeit treffen.

## 5. Arbeitsweise

Arbeite möglichst selbstständig.

- Untersuche zuerst die vorhandene Entwicklungsumgebung.
- Erstelle einen konkreten technischen Umsetzungsplan.
- Vergleiche nur tatsächlich relevante technische Alternativen.
- Vermeide unnötige Pakete und Abhängigkeiten.
- Erstelle eine übersichtliche Projektstruktur.
- Implementiere in überschaubaren Etappen.
- Teste nach jeder wichtigen Etappe.
- Behebe gefundene Fehler selbstständig.
- Prüfe auch die Offlinefähigkeit und Android-Kompatibilität.
- Verwende Git für sinnvolle Sicherungspunkte.
- Erstelle eine kurze, gepflegte CLAUDE.md mit den dauerhaft wichtigen Projektregeln.

Keine unnötigen Subagents oder parallelen Arbeitsprozesse verwenden. Nutze sie nur, wenn ein klarer Effizienz- oder Qualitätsgewinn entsteht.

Verwende kurze Terminalausgaben und vermeide unnötige Wiederholungen.

## 6. Qualitätskontrolle

Die Anwendung ist erst fertig, wenn folgende Punkte geprüft wurden:

1. PWA lässt sich in Chrome installieren.
2. Anwendung startet ohne Internetverbindung.
3. DOCX-Dateien lassen sich lokal öffnen.
4. Dokumente lassen sich bearbeiten und erneut speichern.
5. Formatierungen bleiben möglichst erhalten.
6. Tabellen und Bilder funktionieren.
7. Maus und Tastatur funktionieren.
8. Die Oberfläche funktioniert im Querformat.
9. Keine kritischen Fehler in der Browserkonsole.
10. Produktionsbuild läuft fehlerfrei.

Teste mit unterschiedlichen DOCX-Beispieldokumenten, einschließlich Tabellen, Bildern, Überschriften und Seitenumbrüchen.

Erfinde keine erfolgreichen Tests. Dokumentiere Einschränkungen ehrlich.

## 7. Benutzerfreundlichkeit

Ich bin kein Entwickler.

- Triff technische Entscheidungen selbst.
- Frage nur bei wirklich notwendigen Entscheidungen nach.
- Keine langen Erklärungen.
- Kurze Statusmeldungen.
- Keine unnötigen Rückfragen.
- Gib mir konkrete Anweisungen, wenn ich etwas am PC oder Tablet erledigen muss.
- Behaupte niemals, dass etwas funktioniert, ohne es geprüft zu haben.

## 8. Ergebnis

Am Ende benötige ich:

- Eine vollständig funktionsfähige Anwendung.
- Eine installierbare PWA.
- Eine Anleitung zur Installation auf meinem Samsung-Tablet.
- Eine kurze Bedienungsanleitung.
- Eine Übersicht über bekannte Einschränkungen.
- Eine einfache Möglichkeit, die Anwendung später weiterzuentwickeln.

## 9. Erste Aufgabe

WICHTIG: Noch keinen Code schreiben und keine Pakete installieren.

Untersuche zunächst die technischen Anforderungen und entwickle einen konkreten Umsetzungsplan.

Bewerte insbesondere die DOCX-Kompatibilität und den echten Offlinebetrieb unter Android Chrome.

Zeige mir anschließend:
1. Deine empfohlene Architektur.
2. Die wichtigsten technischen Entscheidungen mit kurzer Begründung.
3. Mögliche Einschränkungen.
4. Die geplanten Entwicklungsphasen.

Halte deine Antwort kurz und verständlich.

Warte anschließend auf meine Freigabe, bevor du mit der Implementierung beginnst.