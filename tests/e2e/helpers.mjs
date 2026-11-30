// Gemeinsame Test-Hilfen: Server, Browser, Dokument öffnen, Text markieren.
import { preview } from 'vite';
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

export const root = path.resolve(import.meta.dirname, '../..');
export const shots = path.join(root, 'test-results');
fs.mkdirSync(shots, { recursive: true });

export async function start({ port = 5185, offlineSave = true } = {}) {
  const server = await preview({ root, preview: { port, strictPort: true }, logLevel: 'error' });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1480, height: 925 }, deviceScaleFactor: 1, acceptDownloads: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://localhost:${port}` });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  // Standard: ohne File System Access API (klassischer Dateidialog/Download); fsAccess-Test simuliert sie gezielt
  if (offlineSave) await page.addInitScript(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 300)));
  const results = [];
  const check = (name, ok, info = '') => { results.push({ name, ok }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
  await page.goto(`http://localhost:${port}/`);
  await editorReady(page);
  const close = async () => {
    check('Keine Konsolenfehler', errors.length === 0, errors.slice(0, 5).join(' | '));
    await browser.close(); server.httpServer.close();
    return results.every((r) => r.ok) ? 0 : 1;
  };
  return { server, browser, ctx, page, errors, check, close };
}

/** Wartet, bis der Service Worker aktiv ist (= Offline-Cache vollständig), wie nach einer Installation. */
export async function offlineReady(page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
}

export async function editorReady(page) {
  await page.waitForSelector('.sd-host textarea', { timeout: 30000, state: 'attached' });
  await page.waitForSelector('.canvas .loading', { timeout: 30000, state: 'detached' });
  await page.waitForTimeout(800);
}

export async function openFixture(page, name) {
  await page.click('.tab.file');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.backstage nav button:has-text("Öffnen")')]);
  await chooser.setFiles(path.join(root, 'tests/fixtures', name));
  await page.waitForFunction((n) => document.querySelector('.docname')?.textContent === n, name);
  await editorReady(page);
  await page.waitForTimeout(1500);
}

/** Bildschirmkoordinaten eines Textvorkommens (scrollt es in den sichtbaren Bereich). */
export async function textRect(page, text, nth = 0) {
  return page.evaluate(({ text, nth }) => {
    const w = document.createTreeWalker(document.querySelector('.sd-host'), NodeFilter.SHOW_TEXT); let n; let k = 0;
    while ((n = w.nextNode())) {
      const i = n.textContent.indexOf(text);
      if (i < 0) continue;
      if (k++ < nth) continue;
      n.parentElement.scrollIntoView({ block: 'center' });
      const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + text.length);
      const b = r.getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 };
    }
    return null;
  }, { text, nth });
}

/** Markiert einen Text per Ziehen mit der Maus. */
export async function selectText(page, text) {
  const r = await textRect(page, text);
  if (!r) throw new Error(`Text nicht gefunden: ${text}`);
  await page.mouse.move(r.x + 1, r.cy);
  await page.mouse.down();
  await page.mouse.move(r.x + r.w - 1, r.cy, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(250);
}

export async function clickText(page, text, where = 'start', nth = 0) {
  const r = await textRect(page, text, nth);
  if (!r) throw new Error(`Text nicht gefunden: ${text}`);
  await page.mouse.click(where === 'end' ? r.x + r.w - 1 : r.x + 1, r.cy);
  await page.waitForTimeout(200);
}

/** Speichert das Dokument per Strg+S und liefert document.xml. */
export async function saveAndReadXml(page, JSZip, file = 'phase-test.docx') {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
  const out = path.join(shots, file);
  await dl.saveAs(out);
  const zip = await JSZip.loadAsync(fs.readFileSync(out));
  return { xml: await zip.file('word/document.xml').async('string'), zip, out };
}

export const cmdState = (page, id) => page.evaluate((id) => {
  const s = window.__engine?.ui?.commands.get(id)?.getState?.();
  return s ? { enabled: s.enabled, active: s.active, value: s.value, reason: s.reason } : null;
}, id);
