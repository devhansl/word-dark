// Hilfsskript: DOM-Struktur einer Engine nach dem Laden untersuchen.
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const [engine, fixture = '01-textformat.docx'] = process.argv.slice(2);
const server = await createServer({ root, logLevel: 'error', server: { port: 5198 } });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
await page.goto(`http://localhost:5198/spike/${engine}.html`);
const b64 = fs.readFileSync(path.join(root, 'tests/fixtures', fixture)).toString('base64');
await page.evaluate((b) => window.__load(b), b64);
console.log(await page.evaluate(() => [...document.querySelectorAll('[contenteditable]')].map((e) => {
  const r = e.getBoundingClientRect();
  return `${e.tagName}.${e.className} ce=${e.getAttribute('contenteditable')} ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)} text=${e.textContent.slice(0, 40)}`;
})));
const t = await page.evaluate(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (n.textContent.includes('Fett') || n.textContent.includes('Aufz')) { const r = n.parentElement.getBoundingClientRect(); return `${n.parentElement.tagName}.${n.parentElement.className} ${Math.round(r.x)},${Math.round(r.y)}`; } } });
console.log('text at', t);
await page.screenshot({ path: path.join(root, `spike/out/${engine}-probe.png`) });
await browser.close(); await server.close();
