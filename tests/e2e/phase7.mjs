// Ausbaustufe 7: Metrisch/A4, Vorlagen, Anführungszeichen, Datum, „Seite X von Y“, Dialoge, Bildwerkzeuge, Cursor, Protokoll.
// Aufruf: node tests/e2e/phase7.mjs  (vorher npm run build)
import JSZip from 'jszip';
import path from 'node:path';
import { start, openFixture, clickText, saveAndReadXml, shots, textRect, root } from './helpers.mjs';

const { page, check, close } = await start({ port: 5240 });
await page.addInitScript(() => { window.confirm = () => true; });
await page.reload();
await page.waitForSelector('.canvas .loading', { state: 'detached' });
await page.waitForTimeout(1500);
const ev = (f, a) => page.evaluate(f, a);
const api = (f, a) => page.evaluate(f, a);
const para = (xml, text) => xml.split('</w:p>').find((p) => p.replace(/<[^>]+>/g, '').includes(text)) ?? '';
const tab = (name) => page.click(`.tabs .tab:has-text("${name}")`);
const visible = () => ev(() => [...document.querySelectorAll('.sd-host p')].filter((p) => !p.closest('[aria-hidden="true"]')).map((p) => p.textContent).join('\n'));

try {
  // 1) Neues Dokument: DIN A4, Lineal in cm
  const sec = await api(async () => (await window.__engine.activeEditor.doc.sections.list({})).items[0]);
  check('Neues Dokument DIN A4', Math.abs(sec.pageSetup.width * 2.54 - 21) < 0.1 && Math.abs(sec.pageSetup.height * 2.54 - 29.7) < 0.1,
    `${(sec.pageSetup.width * 2.54).toFixed(1)} × ${(sec.pageSetup.height * 2.54).toFixed(1)} cm, oben ${(sec.margins.top * 2.54).toFixed(2)} cm`);
  check('Maßeinheit cm', (await api(() => window.__engine.ui.commands.get('measurement-unit').getState().value)) === 'cm');

  // 2) Deutsche Anführungszeichen + Datum
  const pg = await ev(() => { const p = document.querySelector('.sd-host .superdoc-page').getBoundingClientRect(); return { x: p.x + 120, y: p.y + 110 }; });
  await page.mouse.click(pg.x, pg.y);
  await page.keyboard.type('Er sagte "Hallo" heute. ');
  await page.waitForTimeout(800);
  check('Anführungszeichen „…“', (await visible()).includes('Er sagte „Hallo“ heute.'), (await visible()).slice(0, 60));
  await tab('Einfügen');
  await page.click('.ribbon button[aria-label="Datum"]');
  await page.click('.popover .menu button >> nth=0');
  await page.waitForTimeout(500);
  check('Datum TT.MM.JJJJ', /\d{2}\.\d{2}\.\d{4}/.test(await visible()));

  // 3) Absatz-Dialog (cm/pt)
  await clickText(page, 'Er sagte');
  await tab('Layout');
  await page.click('.ribbon button[aria-label="Absatz …"]');
  await page.waitForSelector('.modal h3:has-text("Absatz")');
  await page.fill('.modal label:has-text("Links") input', '1');
  await page.fill('.modal label:has-text("Vor") input', '6');
  await page.click('.modal button[type="submit"]');
  await page.waitForTimeout(600);

  // 4) Seite einrichten: DIN A5, Ränder 2 cm
  await page.click('.ribbon button[aria-label="Seite einrichten"]');
  await page.waitForSelector('.modal h3:has-text("Seite einrichten")');
  await page.selectOption('.modal select', 'DIN A5');
  for (const k of ['Oben', 'Unten', 'Links', 'Rechts']) await page.fill(`.modal .grid2 label:has-text("${k}") input`, '2');
  await page.click('.modal button[type="submit"]');
  await page.waitForTimeout(800);
  const pgW = await ev(() => document.querySelector('.sd-host .superdoc-page').offsetWidth);
  check('Seite einrichten: DIN A5', Math.abs(pgW - 14.8 / 2.54 * 96) < 3, `${pgW}px`);

  // 5) „Seite X von Y“ in der Fußzeile
  await tab('Einfügen');
  await page.click('.ribbon button[aria-label="Seitenzahl"]');
  await page.click('.pn-pos button:has-text("Unten rechts")');
  await page.click('.popover .menu button:has-text("Seite 1 von 3")');
  await page.waitForTimeout(1200);
  const foot = await ev(() => [...document.querySelectorAll('.sd-host .superdoc-page-footer')].map((f) => f.textContent.trim()).join('|'));
  check('Seitenzahl „Seite 1 von 1“', /Seite 1 von 1/.test(foot), foot);
  let { xml, zip } = await saveAndReadXml(page, JSZip, 'phase7-seite.docx');
  const p = para(xml, 'Er sagte');
  check('XML: Einzug 1 cm, Abstand vor 6 pt', /w:left="567"/.test(p) && /w:before="120"/.test(p), (p.match(/<w:ind[^>]*>|<w:spacing[^>]*>/g) || []).join(' '));
  check('XML: DIN A5, Ränder 2 cm', /<w:pgSz[^>]*w:w="839\d"/.test(xml) && /<w:pgMar[^>]*w:top="113\d"/.test(xml), xml.match(/<w:pgSz[^>]*>/)?.[0]);
  const footers = (await Promise.all(Object.keys(zip.files).filter((n) => /footer\d*\.xml$/.test(n)).map((n) => zip.file(n).async('string')))).join('');
  check('XML: Felder PAGE und NUMPAGES', /PAGE/.test(footers) && /NUMPAGES/.test(footers));

  // 6) Bilder: einfügen (frei, oben und unten), Werkzeugleiste, Ziehen, Entf-Taste
  await openFixture(page, '01-textformat.docx');
  await clickText(page, 'Linksbündig');
  await tab('Einfügen');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.ribbon button[aria-label="Bilder"]')]);
  await chooser.setFiles(path.join(root, 'tests/fixtures/testbild.png'));
  await page.waitForTimeout(2500);
  const imgs = await api(async () => (await window.__engine.activeEditor.doc.images.list({})).items.map((i) => ({ id: i.sdImageId, inline: i.properties.inline })));
  check('Bild eingefügt, frei positioniert', imgs.length === 1 && imgs[0].inline === false, JSON.stringify(imgs));
  const box = await ev(() => { const i = document.querySelector('.sd-host [data-sd-image-id]'); i.scrollIntoView({ block: 'center' }); const r = i.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.click(box.x, box.y);
  await page.waitForSelector('.img-toolbar', { timeout: 5000 });
  check('Werkzeugleiste am Bild', true);
  const off0 = await api(async (id) => (await window.__engine.activeEditor.doc.images.get({ imageId: id })).properties.marginOffset, imgs[0].id);
  await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x + 60, box.y + 40, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(800);
  const off1 = await api(async (id) => (await window.__engine.activeEditor.doc.images.get({ imageId: id })).properties.marginOffset, imgs[0].id);
  check('Bild ziehen', off1 && Math.round((off1.horizontal ?? 0) - (off0?.horizontal ?? 0)) === 60 && Math.round((off1.top ?? 0) - (off0?.top ?? 0)) === 40, `${JSON.stringify(off0)} → ${JSON.stringify(off1)}`);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(500);
  const off2 = await api(async (id) => (await window.__engine.activeEditor.doc.images.get({ imageId: id })).properties.marginOffset, imgs[0].id);
  check('Pfeiltaste verschiebt', Math.round(off2.horizontal - off1.horizontal) === 10);
  await page.screenshot({ path: path.join(shots, 'phase7-bild.png') });
  await page.click('.img-toolbar button[aria-label="Bild löschen"]');
  await page.waitForTimeout(800);
  check('Löschen über Werkzeugleiste', (await api(async () => (await window.__engine.activeEditor.doc.images.list({})).total)) === 0);

  // 7) Cursor neben Inline-Bild nicht bildhoch
  await openFixture(page, '04-bilder.docx');
  const d = await ev(() => { const i = document.querySelector('.sd-host img.ts-drawing-img'); i.scrollIntoView({ block: 'center' }); const r = i.getBoundingClientRect(); return { x: r.right + 4, y: r.bottom - 6, h: r.height }; });
  await page.mouse.click(d.x, d.y);
  await page.waitForTimeout(500);
  const caretH = await ev(() => document.querySelector('.ts-caret')?.getBoundingClientRect().height ?? -1);
  check('Cursor neben Bild in Schrifthöhe', caretH > 0 && caretH < 40, `Bild ${Math.round(d.h)} px, Cursor ${Math.round(caretH)} px`);
  // Entf-Taste löscht ausgewähltes Bild
  const box2 = await ev(() => { const i = document.querySelector('.sd-host img.ts-drawing-img'); const r = i.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.click(box2.x, box2.y);
  await page.waitForSelector('.img-toolbar');
  await page.keyboard.press('Delete');
  await page.waitForTimeout(800);
  check('Entf löscht ausgewähltes Bild', (await api(async () => (await window.__engine.activeEditor.doc.images.list({})).total)) === 1);

  // 8) Vorlage „Brief“ und Fehlerprotokoll
  await page.click('.tab.file');
  await page.click('.tile:has-text("Brief")');
  await page.waitForFunction(() => document.querySelector('.docname')?.textContent === 'Brief.docx');
  await page.waitForSelector('.canvas .loading', { state: 'detached' });
  await page.waitForTimeout(1500);
  check('Vorlage Brief (DIN 5008)', (await visible()).includes('Mit freundlichen Grüßen'));
  await page.screenshot({ path: path.join(shots, 'phase7-brief.png') });
  await page.click('.tab.file');
  await page.click('.backstage nav button:has-text("Info")');
  check('Fehlerprotokoll sichtbar', (await page.textContent('.log')).includes('Bild'));
  await page.click('.backstage nav button.back');
} catch (e) {
  check('Ablauf', false, String(e).slice(0, 500));
  await page.screenshot({ path: path.join(shots, 'phase7-fehler.png') }).catch(() => {});
}
process.exit(await close());
