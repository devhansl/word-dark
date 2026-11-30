# Word Dark – Projektregeln

## Projekt
Offlinefähiger DOCX-Editor als PWA für Samsung Galaxy Tab S11 Ultra.

## Grundregeln
- Arbeite selbstständig und lösungsorientiert.
- Beachte MASTER_PROMPT.md als verbindliche Projektspezifikation.
- Halte den Code sauber und wartbar.
- Bevorzuge einfache, zuverlässige Lösungen.
- Vermeide unnötige Abhängigkeiten und Bibliotheken.
- Optimiere für Android Chrome, Tablet und Samsung DeX.
- Offlinefähigkeit hat höchste Priorität.
- Schütze bestehende DOCX-Formatierungen.
- Teste Änderungen und behebe Fehler selbstständig.

## Kommunikation
- Antworte auf Deutsch.
- Kurze Statusmeldungen.
- Keine unnötigen Erklärungen.
- Frage nur bei wichtigen Entscheidungen.
- Keine unbestätigten Erfolgsmeldungen.

## Arbeitsweise
- Prüfe vor Änderungen den bestehenden Projektzustand.
- Verwende Git für sinnvolle Sicherungspunkte.
- Aktualisiere diese Regeln nur bei tatsächlichem Bedarf.
- Keine unnötigen parallelen Agenten.
- Halte Dokumentation kompakt.
## Technik
- React + TypeScript + Vite, DOCX-Engine: SuperDoc (gepinnt, nur über `src/engine/engine.ts`). Begründung: `docs/ENTSCHEIDUNG-ENGINE.md`.
- Eigener Service Worker (`src/pwa/sw-template.js`, Liste wird beim Build erzeugt). Keine externen Anfragen erlaubt.
- PDF: unsichtbare zweite Engine-Instanz ohne Virtualisierung (`src/engine/print.ts`) → `window.print()`.
- Lokale Ablage (Autosicherung, zuletzt verwendet): IndexedDB (`src/lib/storage.ts`).
- Befehle: `npm run build`, `npm run test:e2e` (nach Build, alle Oberflächentests), `npm run test:roundtrip`, `npm run fixtures` (benötigt Word).
