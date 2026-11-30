// Phase-4-Test: Tabellen, Bilder, Seite einrichten, Kopf-/Fußzeile, Seitenzahlen, Navigation, Suche, Verzeichnis.
// Aufruf: node tests/e2e/phase4.mjs  (vorher npm run build)
import JSZip from 'jszip';
import fs from 'node:fs';
import path from 'node:path';
import { start, openFixture, clickText, saveAndReadXml, shots, textRect } from './helpers.mjs';

const { page, check, close } = await start({ port: 5210 });
const ev = (f, a) => page.evaluate(f, a);
const tab = (name) => page.click(`.tabs .tab:has-text("${name}")`);
const menu = async (btn, item) => { await page.click(`.ribbon button[aria-label="${btn}"]`); await page.click(`.popover .menu button:has-text("${item}")`); await page.waitForTimeout(600); };
const partXml = async (zip, re) => { const f = Object.keys(zip.files).filter((n) => re.test(n)); return (await Promise.all(f.map((n) => zip.file(n).async('string')))).join('\n'); };
const files = [];

try {
  // 1) Tabellen
  await openFixture(page, '03-tabellen.docx');
  await clickText(page, 'Z2 S2');
  check('Kontext-Registerkarte Tabellenlayout', await page.isVisible('.tab.context:has-text("Tabellenlayout")'));
  await tab('Tabellenlayout');
  await page.click('.ribbon button[aria-label="Unterhalb einfügen"]');
  await page.waitForTimeout(400);
  check('Zeile einfügen', (await ev(() => window.__engine.ui.tables.getContext().rows)) === 5);
  await page.click('.ribbon button[aria-label="Schattierung"]');
  await page.click('.popover .swatch[title="#FFC000"]');
  await page.waitForTimeout(400);
  await page.click('.ribbon button[aria-label="Rechts einfügen"]');
  await page.waitForTimeout(400);
  check('Spalte einfügen', (await ev(() => window.__engine.ui.tables.getContext().columns)) === 4);
  let { xml, out } = await saveAndReadXml(page, JSZip, 'phase4-tabelle.docx'); files.push(out);
  check('XML: Tabelle 5×4 + Schattierung', (xml.match(/<w:tr[ >]/g) || []).length === 5 && /w:fill="FFC000"/i.test(xml), `${(xml.match(/<w:tr[ >]/g) || []).length} Zeilen`);
  await clickText(page, 'Text nach der Tabelle');
  await page.waitForTimeout(300);
  check('Kontext endet außerhalb der Tabelle', !(await page.isVisible('.tab.context:has-text("Tabellenlayout")')));

  // 2) Bilder
  await openFixture(page, '04-bilder.docx');
  const img = await ev(() => { const i = document.querySelector('.sd-host [data-sd-image-id] img, .sd-host img[data-sd-image-id]'); i.scrollIntoView({ block: 'center' }); const r = i.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.click(img.x, img.y);
  await page.waitForSelector('.tab.context:has-text("Bildformat")', { timeout: 5000 });
  check('Kontext-Registerkarte Bildformat', true);
  await tab('Bildformat');
  const size0 = await ev(async () => { const d = window.__engine.activeEditor.doc; const l = await d.images.list({}); return l.items.map((i) => i.properties.size.width); });
  await page.click('.ribbon button[aria-label="Vergrößern"]');
  await page.waitForTimeout(500);
  const size1 = await ev(async () => { const d = window.__engine.activeEditor.doc; const l = await d.images.list({}); return l.items.map((i) => i.properties.size.width); });
  check('Bild vergrößern', size1.some((w, i) => w > size0[i]), `${size0} → ${size1}`);
  await menu('Textumbruch', 'Oben und unten');
  ({ xml, out } = await saveAndReadXml(page, JSZip, 'phase4-bild.docx')); files.push(out);
  check('XML: Textumbruch oben/unten', /<wp:wrapTopAndBottom/.test(xml));

  // 3) Seite einrichten + Kopf-/Fußzeile
  await openFixture(page, '01-textformat.docx');
  await tab('Layout');
  await menu('Seitenränder', 'Schmal');
  await menu('Ausrichtung', 'Querformat');
  const pg = await ev(() => { const p = document.querySelector('.sd-host .superdoc-page'); return [p.offsetWidth, p.offsetHeight]; });
  check('Querformat sichtbar', pg[0] > pg[1], pg.join('×'));
  await tab('Einfügen');
  await page.click('.ribbon button[aria-label="Kopfzeile"]');
  await page.waitForTimeout(600);
  await page.keyboard.type('MEINE KOPFZEILE');
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await page.click('.ribbon button[aria-label="Seitenzahl"]');
  await page.click('.pn-pos button:has-text("Unten Mitte")');
  await page.click('.popover .menu button >> text="1"');
  await page.waitForTimeout(600);
  let zip;
  ({ xml, zip, out } = await saveAndReadXml(page, JSZip, 'phase4-seite.docx')); files.push(out);
  check('XML: Ränder schmal (720 twips)', /<w:pgMar[^>]*w:top="720"[^>]*>/.test(xml) && /w:left="720"/.test(xml), xml.match(/<w:pgMar[^>]*>/)?.[0]);
  check('XML: Querformat', /<w:pgSz[^>]*w:orient="landscape"/.test(xml));
  check('XML: Kopfzeile', (await partXml(zip, /^word\/header\d*\.xml$/)).includes('MEINE KOPFZEILE'));
  check('XML: Seitenzahl in Fußzeile', /PAGE/.test(await partXml(zip, /^word\/footer\d*\.xml$/)));

  // 4) Navigation, Suche, Inhaltsverzeichnis
  await openFixture(page, '05-struktur.docx');
  await tab('Ansicht');
  await page.click('.ribbon button[aria-label="Navigationsbereich"]');
  await page.waitForSelector('.nav-item');
  const heads = await page.locator('.nav-item').count();
  check('Navigation: Überschriften', heads === 6, `${heads}`);
  await page.click('.nav-item:has-text("Kapitel 3")');
  await page.waitForTimeout(800);
  const r = await ev(() => { const el = [...document.querySelectorAll('.sd-host .superdoc-page [data-block-id]')].find((e) => e.textContent.trim() === 'Kapitel 3'); const b = el?.getBoundingClientRect(); return b ? [Math.round(b.top), el.closest('.superdoc-page').dataset.pageNumber] : null; });
  check('Navigation: springt zu Kapitel 3', !!r && r[0] > 0 && r[0] < 925, JSON.stringify(r));
  await page.keyboard.press('Control+f');
  await page.fill('.nav-search input', 'Mehr Text');
  await page.waitForTimeout(800);
  const hits = await page.textContent('.nav-hits');
  const hitVisible = await ev(() => { const h = document.querySelector('.sd-host .sd-typed-search-active'); const b = h?.getBoundingClientRect(); return !!b && b.top > 0 && b.bottom < innerHeight; });
  check('Suche (Strg+F) springt zum Treffer', /von \d+/.test(hits) && hitVisible, hits);
  await page.screenshot({ path: path.join(shots, 'phase4-navigation.png') });
  await tab('Verweise');
  await page.click('.ribbon button[aria-label="Aktualisieren"]');
  await page.waitForSelector('.toast:has-text("Inhaltsverzeichnis aktualisiert")', { timeout: 10000 });
  check('Inhaltsverzeichnis aktualisieren', true);
  fs.writeFileSync(path.join(shots, 'phase4-dateien.txt'), files.join('\n'));
} catch (e) {
  check('Ablauf', false, String(e).slice(0, 500));
  await page.screenshot({ path: path.join(shots, 'phase4-fehler.png') }).catch(() => {});
}
process.exit(await close());
