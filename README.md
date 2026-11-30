# ViceWord

**ViceWord – Leonida Office Suite**: offlinefähiger DOCX-Editor als PWA (Progressive Web App) für Android-Tablets, dunkles Design im Stil von SolidCraft. (Früherer Arbeitsname: Word Dark.)
Bedienung, Installation auf dem Tablet und Einschränkungen: **[docs/ANLEITUNG.md](docs/ANLEITUNG.md)**.

## Technik

- React 19 + TypeScript + Vite; DOCX-Engine **SuperDoc** (AGPL-3.0, Version fest) – Auswahl: [docs/ENTSCHEIDUNG-ENGINE.md](docs/ENTSCHEIDUNG-ENGINE.md)
- Eigener Service Worker (`src/pwa/sw-template.js`): speichert beim ersten Aufruf die gesamte App inkl. Schriften und Wörterbuch
- Lokale Daten: IndexedDB (automatische Sicherung, zuletzt verwendet), keine externen Anfragen
- Rechtschreibung: nspell + deutsches Hunspell-Wörterbuch (GPL) im Web Worker

```
src/
  engine/   engine.ts (einzige Stelle mit SuperDoc-Konfiguration), docops*.ts (Dokumentoperationen),
            fonts.ts (Schriften/Ersatzschriften), print.ts (PDF), spell*.ts (Rechtschreibung)
  ui/       Ribbon, Registerkarten, Galerie, Navigation, Datei-Ansicht
  lib/      Dateien, Speicher, Tastenkürzel, Zoom, Zwischenablage, Einstellungen, AutoKorrektur, Fehlerprotokoll
  pwa/      Service Worker
tests/      fixtures/ (mit Word erzeugt), e2e/ (Oberflächentests mit Chrome)
scripts/    Testdokumente/Icons erzeugen, Word-Gegenprobe
```

## Befehle (Windows, im Projektordner)

| Befehl | Zweck |
|---|---|
| `npm install` | Abhängigkeiten installieren (einmalig) |
| `npm run dev` | Entwicklungsserver (ohne Service Worker) |
| `npm run build` | Produktionsversion nach `dist/` |
| `npx vite preview --open` | Produktionsversion lokal ansehen |
| `npm run test:e2e` | alle Oberflächentests (vorher `build`; nutzt installiertes Chrome) |
| `node tests/e2e/android.mjs` | Tablet-Prüfung: Installierbarkeit, Touch, Startzeit |
| `node tests/e2e/live.mjs` | Online-Version prüfen (Installierbarkeit, Offline-Start) |
| `npm run test:roundtrip` | Formaterhalt der Engine mit den Testdokumenten |
| `npm run fixtures` | Testdokumente neu erzeugen (benötigt Microsoft Word) |
| `npm run templates` | Dokumentvorlagen (`public/vorlagen`) neu erzeugen (benötigt Microsoft Word) |
| `powershell -File scripts/word-open.ps1 <datei.docx>` | Gegenprobe: Datei in Word öffnen |

## Veröffentlichen

Online unter **https://devhansl.github.io/word-dark/** (GitHub Pages, Branch `gh-pages`).

Nach Änderungen: `powershell -ExecutionPolicy Bypass -File scripts\deploy.ps1` (baut und veröffentlicht), danach
`node tests/e2e/live.mjs` (prüft die Online-Version inkl. Offline-Betrieb). Installierte Apps aktualisieren sich beim
nächsten Online-Start („Neue Version verfügbar“ → Aktualisieren).

## Weiterentwickeln

- Neue Funktionen: Befehle des UI-Controllers (`useSuperDocCommand`) oder Document-API (`src/engine/docops.ts`).
- Engine-Updates nur nach `npm run test:roundtrip` und `npm run test:e2e` übernehmen (Version in `package.json` ist fest).
- Lizenzen: SuperDoc AGPL-3.0 (öffentlich gehostet → Quellcode öffentlich halten), Wörterbuch GPL-2.0/3.0, Schriften OFL/Apache.
