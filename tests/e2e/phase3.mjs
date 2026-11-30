// Phase-3-Test: automatische Sicherung, Wiederherstellung, zuletzt verwendet, Seitenumbruch, PDF.
// Aufruf: node tests/e2e/phase3.mjs  (vorher npm run build)
import fs from 'node:fs';
import path from 'node:path';
import { start, openFixture, clickText, editorReady, shots } from './helpers.mjs';

const { ctx, page, check, close } = await start({ port: 5196 });
// window.print() im Test abfangen (kein Dialog), Aufruf protokollieren.
await ctx.addInitScript(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
const visibleText = (p) => p.evaluate(() => [...document.querySelectorAll('.sd-host p')]
  .filter((x) => !x.closest('[aria-hidden="true"]')).map((x) => x.textContent).join(' '));

try {
  await page.reload();
  await editorReady(page);
  await openFixture(page, '05-struktur.docx');

  // 1) Automatische Sicherung
  await clickText(page, 'Absatztext Kapitel 2');
  await page.keyboard.type('WIEDERHERSTELLEN ');
  await page.waitForFunction(() => /gesichert \d\d:\d\d/.test(document.querySelector('.titlebar .state')?.textContent ?? ''), null, { timeout: 15000 });
  check('Automatische Sicherung', true, await page.textContent('.titlebar .state'));

  // 2) Wiederherstellung nach „Absturz“: neuer Tab, alter Tab wird ohne Speichern geschlossen
  const page2 = await ctx.newPage();
  await page2.goto(page.url());
  await editorReady(page2);
  await page2.waitForSelector('.infobar', { timeout: 10000 });
  check('Wiederherstellung angeboten', (await page2.textContent('.infobar')).includes('05-struktur.docx'));
  await page.close({ runBeforeUnload: false });
  await page2.click('.infobar button:has-text("Wiederherstellen")');
  await page2.waitForFunction(() => document.querySelector('.docname')?.textContent === '05-struktur.docx');
  await editorReady(page2);
  await page2.waitForTimeout(1500);
  check('Wiederhergestellter Inhalt', (await visibleText(page2)).includes('WIEDERHERSTELLEN'));
  check('Als ungespeichert markiert', (await page2.textContent('.titlebar .state')).includes('Nicht gespeichert'));

  // 3) Zuletzt verwendet
  await page2.click('.tab.file');
  await page2.waitForSelector('.recent-row');
  check('Zuletzt verwendet', (await page2.textContent('.recent')).includes('05-struktur.docx'));
  await page2.click('.backstage nav button.back');

  // 4) Seitenumbruch mit Strg+Enter
  const before = Number((await page2.textContent('.statusbar span')).match(/von (\d+)/)?.[1]);
  await clickText(page2, 'Abschnitt 3.1', 'start', 1); // 1. Vorkommen steht im Inhaltsverzeichnis
  await page2.keyboard.press('Control+Enter');
  await page2.waitForTimeout(1500);
  const after = Number((await page2.textContent('.statusbar span')).match(/von (\d+)/)?.[1]);
  check('Seitenumbruch (Strg+Enter)', after === before + 1, `${before} → ${after} Seiten`);

  // 5) PDF-Export: Druckbereich aufbauen und echtes PDF erzeugen
  await page2.keyboard.press('Control+p');
  await page2.waitForFunction(() => window.__printed === 1, null, { timeout: 60000 });
  const printPages = await page2.locator('.print-root .print-page').count();
  const withHeader = await page2.evaluate(() => [...document.querySelectorAll('.print-root .print-page')].filter((p) => p.textContent.includes('Kopfzeile Word Dark')).length);
  // Abschnitt 2 (Querformat) erbt die Kopfzeile von Abschnitt 1 – wie in Word.
  check('Kopfzeile auf allen Seiten', withHeader === printPages, `${withHeader} von ${printPages}`);
  check('Druckbereich vollständig', printPages === after, `${printPages} von ${after} Seiten`);
  const pdf = await page2.pdf({ preferCSSPageSize: true, printBackground: true });
  const pdfFile = path.join(shots, 'phase3.pdf');
  fs.writeFileSync(pdfFile, pdf);
  const txt = pdf.toString('latin1');
  const pdfPages = (txt.match(/\/Type\s*\/Page[^s]/g) || []).length;
  const boxes = [...txt.matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/g)].map((m) => [Math.round(+m[1]), Math.round(+m[2])]);
  const landscape = boxes.filter(([w, h]) => w > h).length;
  check('PDF-Seitenzahl', pdfPages === after, `${pdfPages} Seiten, ${(pdf.length / 1024).toFixed(0)} KB`);
  check('PDF A4 + Querformat-Seite', boxes.some(([w, h]) => Math.abs(w - 595) <= 2 && Math.abs(h - 842) <= 2) && landscape === 1, JSON.stringify([...new Set(boxes.map(String))]));
  console.log('PDF:', pdfFile);
} catch (e) {
  check('Ablauf', false, String(e).slice(0, 400));
  for (const p of ctx.pages()) await p.screenshot({ path: path.join(shots, `phase3-fehler-${ctx.pages().indexOf(p)}.png`) }).catch(() => {});
}
process.exit(await close());
