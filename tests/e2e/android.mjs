// Android-/Tablet-Prüfung: Installierbarkeit (Chrome-Kriterien), Touch-Bedienung, Startzeit bei gedrosselter CPU.
// Aufruf: node tests/e2e/android.mjs  (vorher npm run build)
import { preview } from 'vite';
import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { root, shots, editorReady } from './helpers.mjs';

const PORT = 5220;
const server = await preview({ root, preview: { port: PORT, strictPort: true }, logLevel: 'error' });
// Normales (nicht privates) Profil: Chrome prüft die Installierbarkeit nur außerhalb des Inkognito-Modus.
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'word-dark-profil-'));
const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };

// Samsung Galaxy Tab S11 Ultra quer (ca. 1480×925 CSS-Pixel, DPR 2), Touch, Android-Chrome
const ctx = await chromium.launchPersistentContext(profile, {
  channel: 'chrome', headless: true,
  viewport: { width: 1480, height: 925 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 16; SM-X930) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
});
const page = ctx.pages()[0] ?? await ctx.newPage();
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
const cdp = await ctx.newCDPSession(page);

try {
  // 1) Kaltstart mit 4-fach gedrosselter CPU (Tablet-Näherung), danach Warmstart aus dem Cache
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let t0 = Date.now();
  await page.goto(`http://localhost:${PORT}/`);
  await editorReady(page);
  const cold = Date.now() - t0;
  // Warten, bis der Service Worker aktiv ist (async-Funktionen gehen in waitForFunction nicht: Promise gilt sofort als wahr)
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(1500);
  t0 = Date.now();
  await page.reload();
  await editorReady(page);
  const warm = Date.now() - t0;
  check('Startzeit (4× gedrosselt)', warm < 8000, `kalt ${(cold / 1000).toFixed(1)} s, aus Cache ${(warm / 1000).toFixed(1)} s`);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

  // 2) Installierbarkeit nach Chrome-Kriterien
  const inst = await cdp.send('Page.getInstallabilityErrors');
  check('Installierbar (Chrome)', inst.installabilityErrors.length === 0, inst.installabilityErrors.map((e) => e.errorId).join(', '));
  const manifest = await cdp.send('Page.getAppManifest');
  check('Manifest ohne Fehler', (manifest.errors ?? []).length === 0, (manifest.errors ?? []).map((e) => e.message).join('; '));

  // 3) Touch-Bedienung: Text antippen, tippen, Fett per Antippen
  const r = await page.evaluate(() => { const p = [...document.querySelectorAll('.sd-host .superdoc-page')][0].getBoundingClientRect(); return { x: p.x + 150, y: p.y + 120 }; });
  await page.touchscreen.tap(r.x, r.y);
  await page.keyboard.type('Touch Test');
  await page.waitForTimeout(400);
  const typed = await page.evaluate(() => document.querySelector('.sd-host').textContent.includes('Touch Test'));
  check('Antippen + Tastatur', typed);
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Shift+ArrowLeft'); await page.waitForTimeout(80); }
  // warten, bis die Auswahl beim Editor angekommen ist
  await page.waitForFunction(() => window.__engine?.ui?.selection.getSnapshot().empty === false, null, { timeout: 5000 }).catch(() => {});
  const selText = await page.evaluate(() => window.__engine?.ui?.selection.getSnapshot().quotedText);
  const bold = await page.$('button[aria-label="Fett"]');
  const bb = await bold.boundingBox();
  check('Schaltflächen groß genug für Touch (≥ 38 px)', bb.height >= 38 && bb.width >= 38, `${Math.round(bb.width)}×${Math.round(bb.height)}`);
  await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  const pressed = await page.waitForFunction(() => document.querySelector('button[aria-label="Fett"]')?.getAttribute('aria-pressed') === 'true', null, { timeout: 3000 }).then(() => true, () => false);
  check('Fett per Antippen', pressed, `Auswahl „${selText}“`);
  // Registerkarte per Antippen wechseln
  const tab = await (await page.$('.tabs .tab:has-text("Einfügen")')).boundingBox();
  await page.touchscreen.tap(tab.x + tab.width / 2, tab.y + tab.height / 2);
  await page.waitForTimeout(200);
  check('Registerkarte per Antippen', await page.isVisible('.ribbon button[aria-label="Tabelle"]'));

  // 4) Kein horizontales Überlaufen der Oberfläche im Querformat; Hochformat bedienbar
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check('Querformat ohne Überlauf', overflow <= 0, `${overflow}px`);
  await page.setViewportSize({ width: 925, height: 1480 });
  await page.waitForTimeout(500);
  const portrait = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, ribbonScroll: document.querySelector('.ribbon').scrollWidth > document.querySelector('.ribbon').clientWidth }));
  check('Hochformat ohne Seitenüberlauf', portrait.over <= 0, `Ribbon scrollbar: ${portrait.ribbonScroll}`);
  await page.screenshot({ path: path.join(shots, 'android-hochformat.png') });
  await page.setViewportSize({ width: 1480, height: 925 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(shots, 'android-querformat.png') });
} catch (e) {
  check('Ablauf', false, String(e).slice(0, 400));
}
check('Keine Konsolenfehler', errors.length === 0, errors.slice(0, 3).join(' | '));
await ctx.close();
fs.rmSync(profile, { recursive: true, force: true });
server.httpServer.close();
process.exit(results.every(Boolean) ? 0 : 1);
