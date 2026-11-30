# Entscheidung DOCX-Engine (Phase 0, 30.11.2026)

**Gewählt: SuperDoc 2.36.0 (AGPL-3.0), Version fest gepinnt.**

## Test
6 mit echtem Word erzeugte Testdokumente (`npm run fixtures`): Textformat, Listen, Tabellen,
Bilder (inline + umflossen), Struktur (Überschriften, Inhaltsverzeichnis, Kopf-/Fußzeile, Seitenzahlen,
Querformat-Abschnitt), Komplex (Fußnote, Kommentar, Link, Feld, Textfeld, Änderungsverfolgung, Formel).
Jede Datei: laden → speichern, sowie laden → Text eingeben → speichern.
Prüfung: OOXML-Elementzählung (`spike/run.mjs`) und Öffnen in Word (`scripts/word-check.ps1`).

| Kriterium | SuperDoc | eigenpal docx-editor 1.9.0 |
|---|---|---|
| Speichern ohne Änderung | verlustfrei | verlustfrei (1 Stil im Kommentar fehlt) |
| Speichern nach Bearbeitung | verlustfrei | Textfeld → Fallback, Tabellenschattierung 12→1 |
| Word öffnet Ergebnis | 12/12 fehlerfrei | 12/12 fehlerfrei |
| Externe Anfragen | keine (Telemetrie abgeschaltet) | Google Fonts |
| Dokument laden (4x CPU-Drosselung) | 5,3 s | 2,6 s |
| Download / JS-Heap | ~20 MB (≈8,5 MB gzip) / 42 MB | 1,7 MB / 12 MB |
| Pflege | tägliche Releases | letztes Release 06/2026 |

## Begründung
Erhalt der Formatierung hat Vorrang. SuperDoc ist größer und langsamer beim Start, wird aber
einmalig vom Service Worker gespeichert; für das Tab S11 Ultra vertretbar.

## Auflagen
- Immer `telemetry: { enabled: false }` setzen.
- AGPL: Bei privater Nutzung keine Pflichten. Wird die App öffentlich gehostet, Quellcode öffentlich halten.
- Engine nur über eine Adapter-Schicht ansprechen; Updates erst nach Round-Trip-Test übernehmen.
