// Prüft die veröffentlichte App (GitHub Pages): Installierbarkeit, Offline-Cache, Start und Öffnen ohne Internet.
// Aufruf: node tests/e2e/live.mjs [url]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { root, shots, editorReady, openFixture } from './helpers.mjs';

const URL_ = process.argv[2] ?? 'https://devhansl.github.io/word-dark/';
const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'word-dark-live-'));
const ctx = await chromium.launchPersistentContext(profile, {
  channel: 'chrome', headless: true, viewport: { width: 1480, height: 925 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 16; SM-X930) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
});
const page = ctx.pages()[0] ?? await ctx.newPage();
page.setDefaultTimeout(60000);
await page.addInitScript(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
const external = new Set();
page.on('request', (r) => { const h = new URL(r.url()).hostname; if (h !== new URL(URL_).hostname) external.add(h); });

try {
  await page.goto(URL_);
  await editorReady(page);
  check('Online-Start', true, URL_);
  check('Aktuelle Version (ViceWord)', (await page.title()) === 'ViceWord', await page.title());
  // Warten, bis der Service Worker aktiv ist (async-Funktionen gehen in waitForFunction nicht: Promise gilt sofort als wahr)
  await page.evaluate(() => navigator.serviceWorker.ready);
  const cached = await page.evaluate(async () => { const k = (await caches.keys()).find((x) => x.startsWith('word-dark-')); return k ? (await (await caches.open(k)).keys()).length : 0; });
  // Erwartung: alle Einträge der Liste im ausgelieferten Service Worker
  const expected = await page.evaluate(async () => (await (await fetch('./sw.js')).text()).match(/const ASSETS = (\[.*?\]);/s)[1].split('",').length);
  check('Offline-Cache vollständig', cached >= expected, `${cached} von ${expected} Dateien`);
  const cdp = await ctx.newCDPSession(page);
  const inst = await cdp.send('Page.getInstallabilityErrors');
  check('Installierbar (Chrome)', inst.installabilityErrors.length === 0, inst.installabilityErrors.map((e) => e.errorId).join(', '));

  await ctx.setOffline(true);
  await page.reload();
  await editorReady(page);
  check('Start ohne Internet', await page.isVisible('.ribbon'));
  await openFixture(page, '05-struktur.docx');
  check('DOCX offline öffnen', (await page.textContent('.sd-host')).includes('Kapitel 3'));
  await page.screenshot({ path: path.join(shots, 'live-offline.png') });
} catch (e) {
  check('Ablauf', false, String(e).slice(0, 400));
}
check('Keine externen Anfragen', external.size === 0, [...external].join(', '));
check('Keine Konsolenfehler', errors.length === 0, errors.slice(0, 3).join(' | '));
await ctx.close();
fs.rmSync(profile, { recursive: true, force: true });
process.exit(results.every(Boolean) ? 0 : 1);
