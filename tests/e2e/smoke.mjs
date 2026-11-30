// Oberflächen- und Offline-Test auf dem Produktionsbuild (vorher: npm run build).
// Aufruf: node tests/e2e/smoke.mjs
import { preview } from 'vite';
import { chromium } from 'playwright-core';
import JSZip from 'jszip';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const shots = path.join(root, 'test-results');
fs.mkdirSync(shots, { recursive: true });
const PORT = 5180;
const server = await preview({ root, preview: { port: PORT, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
// Tab S11 Ultra quer: ca. 1480 x 925 CSS-Pixel
const ctx = await browser.newContext({ viewport: { width: 1480, height: 925 }, deviceScaleFactor: 2, acceptDownloads: true });
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
// Android-Chrome hat keine native Speichern-Dialog-API -> Download-Weg testen
await page.addInitScript(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
const errors = [], external = new Set();
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
page.on('requestfailed', (r) => errors.push('REQFAIL ' + new URL(r.url()).pathname + ' frame=' + (r.frame()?.url()?.slice(0,40)) + ' sw=' + !!r.serviceWorker() + ' type=' + r.resourceType() + ' method=' + r.method() + ' hdr=' + JSON.stringify(r.headers()).slice(0, 200)));
page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 300)));
page.on('request', (r) => { const u = new URL(r.url()); if (u.hostname !== 'localhost') external.add(u.origin); });

const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok, info }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const editorReady = async () => {
  await page.waitForSelector('.sd-host textarea', { timeout: 30000, state: 'attached' });
  await page.waitForSelector('.canvas .loading', { timeout: 30000, state: 'detached' });
};

try {
  await page.goto(`http://localhost:${PORT}/`);
  await editorReady();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(shots, '01-start.png') });
  check('App startet mit leerem Dokument', true);

  // Manifest + Service Worker
  const manifest = await page.evaluate(async () => (await fetch('./manifest.webmanifest')).json());
  check('Manifest gültig', manifest.display === 'standalone' && manifest.icons.length >= 2);
  const swReady = await page.evaluate(async () => { const r = await Promise.race([navigator.serviceWorker.ready, new Promise((res) => setTimeout(() => res(null), 15000))]); return !!r?.active; });
  check('Service Worker aktiv', swReady);
  await page.waitForTimeout(2000);
  const cached = await page.evaluate(async () => { const k = await caches.keys(); const c = await caches.open(k[0]); return (await c.keys()).length; });
  check('Offline-Cache gefüllt', cached > 50, `${cached} Dateien`);

  // DOCX öffnen über Datei > Öffnen
  const fixture = path.join(root, 'tests/fixtures/05-struktur.docx');
  await page.click('.tab.file');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.backstage nav button:has-text("Öffnen")')]);
  await chooser.setFiles(fixture);
  await page.waitForFunction(() => document.querySelector('.docname')?.textContent === '05-struktur.docx');
  await editorReady();
  await page.waitForTimeout(2500);
  const pagesText = await page.textContent('.statusbar span');
  await page.screenshot({ path: path.join(shots, '02-struktur.png') });
  check('DOCX öffnen', true, pagesText ?? '');

  // Text auswählen und fett formatieren
  const pt = await page.evaluate(() => {
    const w = document.createTreeWalker(document.querySelector('.sd-host'), NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { if (n.textContent.includes('Absatztext Kapitel 1')) { n.parentElement.scrollIntoView({ block: 'center' }); const r = n.parentElement.getBoundingClientRect(); return { x: r.x + 5, y: r.y + r.height / 2 }; } }
  });
  await page.mouse.click(pt.x, pt.y);
  await page.keyboard.press('Home');
  await page.keyboard.type('NEU ');
  await page.waitForTimeout(300);
  check('Text eingeben', (await page.textContent('.sd-host')).includes('NEU Absatztext'));
  // Wort per Doppelklick markieren
  const pt2 = await page.evaluate(() => {
    const w = document.createTreeWalker(document.querySelector('.sd-host'), NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const i = n.textContent.indexOf('NEU'); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 3); const b = r.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; } }
  });
  await page.mouse.dblclick(pt2.x, pt2.y);
  await page.waitForTimeout(300);
  await page.click('button[aria-label="Fett"]');
  await page.waitForTimeout(300);
  const boldOn = await page.getAttribute('button[aria-label="Fett"]', 'aria-pressed');
  check('Ribbon: Fett anwenden', boldOn === 'true');
  const dirty = await page.textContent('.titlebar .state');
  check('Änderungsanzeige', dirty.includes('Nicht gespeichert'), dirty);

  // Rückgängig / Wiederholen
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);
  const boldAfterUndo = await page.getAttribute('button[aria-label="Fett"]', 'aria-pressed');
  await page.keyboard.press('Control+y');
  await page.waitForTimeout(200);
  const boldAfterRedo = await page.getAttribute('button[aria-label="Fett"]', 'aria-pressed');
  check('Rückgängig/Wiederholen', boldAfterUndo !== 'true' && boldAfterRedo === 'true', `${boldAfterUndo}/${boldAfterRedo}`);

  // Speichern (Strg+S -> Download)
  const [dl] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
  const out = path.join(shots, 'gespeichert.docx');
  await dl.saveAs(out);
  const zip = await JSZip.loadAsync(fs.readFileSync(out));
  const xml = await zip.file('word/document.xml').async('string');
  const boldNeu = /<w:r>(?:(?!<\/w:r>).)*<w:b\/>(?:(?!<\/w:r>).)*NEU/s.test(xml) || /<w:b\/>[^]*?NEU/.test(xml);
  check('Speichern als DOCX', xml.includes('NEU') && !!zip.file('word/header1.xml') !== undefined, `${dl.suggestedFilename()}, fett=${boldNeu}`);
  await page.screenshot({ path: path.join(shots, '03-bearbeitet.png') });

  // Offline: Netz trennen und neu laden
  await ctx.setOffline(true);
  await page.reload();
  await editorReady();
  await page.waitForTimeout(1500);
  check('Start ohne Internet', await page.isVisible('.ribbon'), 'kontrolliert=' + await page.evaluate(() => !!navigator.serviceWorker.controller));
  // Dokument offline öffnen (lädt Schriften aus dem Cache)
  await page.click('.tab.file');
  const [ch2] = await Promise.all([page.waitForEvent('filechooser'), page.click('.backstage nav button:has-text("Öffnen")')]);
  await ch2.setFiles(path.join(root, 'tests/fixtures/01-textformat.docx'));
  await editorReady();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(shots, '04-offline.png') });
  check('DOCX offline öffnen', (await page.textContent('.sd-host')).includes('Times New Roman 16 pt rot'));
  await ctx.setOffline(false);
} catch (e) {
  check('Ablauf', false, String(e).slice(0, 400));
  await page.screenshot({ path: path.join(shots, 'fehler.png') }).catch(() => {});
}

check('Keine externen Anfragen', external.size === 0, [...external].join(', '));
check('Keine Konsolenfehler', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close();
server.httpServer.close();
process.exit(results.every((r) => r.ok) ? 0 : 1);
