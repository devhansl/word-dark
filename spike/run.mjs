// Engine-Vergleich: lädt jede Testdatei in jede Engine, speichert (ohne und mit Bearbeitung)
// und vergleicht die OOXML-Struktur mit dem Original.
// Aufruf: node spike/run.mjs [engine]
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import JSZip from 'jszip';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const fixDir = path.join(root, 'tests/fixtures');
const outDir = path.join(root, 'spike/out');
fs.mkdirSync(outDir, { recursive: true });
const engines = process.argv[2] ? [process.argv[2]] : ['superdoc'];
const fixtures = fs.readdirSync(fixDir).filter((f) => f.endsWith('.docx'));

const TAGS = ['w:p', 'w:r', 'w:tbl', 'w:tc', 'w:gridSpan', 'w:vMerge', 'w:shd', 'w:tblStyle', 'w:drawing', 'wp:anchor', 'wp:inline',
  'w:hyperlink', 'w:fldChar', 'w:fldSimple', 'w:instrText', 'w:ins', 'w:del', 'm:oMath', 'w:sectPr', 'w:pgSz', 'w:pgMar',
  'w:headerReference', 'w:footerReference', 'w:footnoteReference', 'w:commentRangeStart', 'w:commentReference', 'wps:txbx', 'mc:AlternateContent',
  'w:sdt', 'w:bookmarkStart', 'w:br', 'w:b', 'w:i', 'w:u', 'w:strike', 'w:color', 'w:sz', 'w:rFonts', 'w:highlight', 'w:vertAlign',
  'w:jc', 'w:ind', 'w:spacing', 'w:numPr', 'w:pStyle', 'w:tab'];
const PARTS = /^word\/(document|header\d*|footer\d*|footnotes|comments|numbering|styles)\.xml$/;

async function analyse(buf) {
  const zip = await JSZip.loadAsync(buf);
  const parts = Object.keys(zip.files).filter((f) => !zip.files[f].dir).sort();
  const counts = {}; let text = '';
  for (const p of parts.filter((p) => PARTS.test(p))) {
    const xml = await zip.file(p).async('string');
    for (const t of TAGS) {
      const n = (xml.match(new RegExp(`<${t}[\\s/>]`, 'g')) || []).length;
      if (n) counts[`${p.replace('word/', '').replace('.xml', '')}:${t}`] = n;
    }
    if (p === 'word/document.xml') text = [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('');
  }
  return { parts, counts, text };
}

function diff(a, b) {
  const lost = [], changed = [];
  for (const [k, v] of Object.entries(a.counts)) {
    const n = b.counts[k] || 0;
    if (n === 0) lost.push(`${k}(${v})`);
    else if (n < v) changed.push(`${k} ${v}→${n}`);
  }
  const missingParts = a.parts.filter((p) => !b.parts.includes(p) && !p.startsWith('docProps/'));
  return { lost, changed, missingParts, textEqual: a.text === b.text };
}

const server = await createServer({ root, logLevel: 'error', server: { port: 5199 } });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const report = {};

for (const engine of engines) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const external = new Set(); const errors = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (!['localhost', '127.0.0.1'].includes(u.hostname) && u.protocol.startsWith('http')) external.add(u.origin + u.pathname); });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 200)));
  await page.goto(`http://localhost:5199/spike/${engine}.html`);
  report[engine] = {};
  for (const f of fixtures) {
    const orig = fs.readFileSync(path.join(fixDir, f));
    const a = await analyse(orig);
    const r = { };
    try {
      const b64 = orig.toString('base64');
      const load = await page.evaluate((b) => window.__load(b), b64);
      r.loadMs = load.ms; r.pages = load.pages;
      const out1 = Buffer.from(await page.evaluate(() => window.__save()), 'base64');
      fs.writeFileSync(path.join(outDir, `${engine}-unchanged-${f}`), out1);
      r.unchanged = diff(a, await analyse(out1));
      // Bearbeiten: Text am Dokumentanfang einfügen
      await page.evaluate((b) => window.__load(b), b64);
      const pt = await page.evaluate(() => {
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
        while ((n = w.nextNode())) {
          if (n.textContent.trim().length < 3 || n.parentElement.closest('#toolbar, [role=toolbar], header, nav, button, select')) continue;
          const r = n.parentElement.getBoundingClientRect();
          if (r.x > 50 && r.y > 120 && r.width > 0) return { x: r.x + 3, y: r.y + r.height / 2 };
        }
      });
      await page.mouse.click(pt.x, pt.y);
      await page.keyboard.press('Control+Home');
      await page.keyboard.type('EDIT ');
      await page.waitForTimeout(400);
      const out2 = Buffer.from(await page.evaluate(() => window.__save()), 'base64');
      fs.writeFileSync(path.join(outDir, `${engine}-edited-${f}`), out2);
      const b = await analyse(out2);
      r.edited = diff(a, b); r.edited.textEqual = undefined; r.editApplied = b.text.includes('EDIT');
    } catch (e) { r.error = String(e).slice(0, 300); }
    report[engine][f] = r;
    console.log(engine, f, JSON.stringify(r));
  }
  report[engine].external = [...external]; report[engine].consoleErrors = errors.slice(0, 15);
  console.log(engine, 'extern:', [...external], 'fehler:', errors.length);
  await page.close();
}
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
await browser.close(); await server.close();
