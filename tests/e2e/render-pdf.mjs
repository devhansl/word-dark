// Rendert Seiten eines PDFs mit pdf.js zu PNG-Bildern (visuelle Prüfung des PDF-Exports).
// Aufruf: node tests/e2e/render-pdf.mjs <datei.pdf> [maxSeiten]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '../..');
const [file, max = '3'] = process.argv.slice(2);
const pdfjs = path.join(root, 'node_modules/pdfjs-dist/build');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
await page.route('http://pdf.local/**', (r) => {
  const name = new URL(r.request().url()).pathname.slice(1);
  if (name === 'doc.pdf') return r.fulfill({ body: fs.readFileSync(file), contentType: 'application/pdf' });
  if (name === 'index.html') return r.fulfill({ body: '<!doctype html><body style="margin:0;background:#888"></body>', contentType: 'text/html' });
  return r.fulfill({ body: fs.readFileSync(path.join(pdfjs, name)), contentType: 'text/javascript' });
});
await page.goto('http://pdf.local/index.html');
const n = await page.evaluate(async (max) => {
  const lib = await import('http://pdf.local/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = 'http://pdf.local/pdf.worker.min.mjs';
  const doc = await lib.getDocument('http://pdf.local/doc.pdf').promise;
  for (let i = 1; i <= Math.min(doc.numPages, max); i++) {
    const p = await doc.getPage(i);
    const vp = p.getViewport({ scale: 1 });
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; c.style.display = 'block'; c.style.margin = '6px';
    document.body.appendChild(c);
    await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    const t = await p.getTextContent(); c.dataset.text = t.items.map((x) => x.str).join(' ').slice(0, 80);
  }
  return doc.numPages;
}, Number(max));
const texts = await page.evaluate(() => [...document.querySelectorAll('canvas')].map((c) => c.dataset.text));
texts.forEach((t, i) => console.log(`Seite ${i + 1}: ${t || '(kein Text)'}`));
const out = file.replace(/\.pdf$/i, '-seiten.png');
await page.screenshot({ path: out, fullPage: true });
console.log(`${n} Seiten, Bild: ${out}`);
await browser.close();
