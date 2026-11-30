// Ausbaustufe 9 (Rückmeldungen vom Tablet): Cursor am Zeilenende, Bilddrehung (EXIF), Größe ändern bei
// gewähltem Bild, Absatzdialog mit Vorlagenwerten, Seitenzahl in genau einem Bereich, Strg+S überschreibt Datei.
// Aufruf: node tests/e2e/phase9.mjs  (vorher npm run build)
import JSZip from 'jszip';
import fs from 'node:fs';
import path from 'node:path';
import { start, openFixture, clickText, saveAndReadXml, shots, root } from './helpers.mjs';
import { imageInfo } from './imgcheck.mjs';

const { page, check, close } = await start({ port: 5290 });
await page.evaluate(() => { window.confirm = () => true; });
await page.addInitScript(() => { window.confirm = () => true; });
const ev = (f, a) => page.evaluate(f, a);
const tab = (name) => page.click(`.tabs .tab:has-text("${name}")`);

try {
  // 1) Cursor am Zeilenende = Textende (keine Verschiebung durch Oberflächen-Laufweite)
  await openFixture(page, '01-textformat.docx');
  let maxDev = 0;
  for (const word of ['Blocksatz', 'Doppelter', 'Umlaute']) {
    const line = await ev((w) => {
      const l = [...document.querySelectorAll('.sd-host .superdoc-line')].find((x) => x.textContent.includes(w));
      l.scrollIntoView({ block: 'center' });
      const rg = document.createRange(); rg.selectNodeContents(l);
      const right = Math.max(...[...rg.getClientRects()].filter((r) => r.width > 0).map((r) => r.right));
      const b = l.getBoundingClientRect();
      return { x: b.left + 20, y: b.top + b.height / 2, right };
    }, word);
    await page.mouse.click(line.x, line.y);
    await page.keyboard.press('End');
    await page.waitForTimeout(250);
    const cx = await ev(() => document.querySelector('.ts-caret').getBoundingClientRect().left);
    maxDev = Math.max(maxDev, Math.abs(cx - line.right));
  }
  check('Cursor am Zeilenende exakt', maxDev < 1, `max. Abweichung ${maxDev.toFixed(1)} px`);
  check('Dokumenttext ohne Oberflächen-Laufweite', (await ev(() => getComputedStyle(document.querySelector('.sd-host .superdoc-text-run')).letterSpacing)) === 'normal');

  // 2) Absatzdialog: Abstand nach aus der Formatvorlage, OK ohne Änderung schreibt nichts fest
  await openFixture(page, '05-struktur.docx');
  await clickText(page, 'Mehr Text', 'start', 0);
  await tab('Layout');
  await page.click('.ribbon button[aria-label="Absatz …"]');
  await page.waitForTimeout(800);
  const after = await page.inputValue('.modal label:has-text("Nach") input');
  check('Absatzdialog zeigt Abstand nach (Vorlage 8 pt)', after === '8', after);
  await page.click('.modal button[type="submit"]');
  await page.waitForTimeout(500);

  // 3) Seitenzahl: genau ein Bereich, Wechsel verschiebt statt kopiert
  const footers = () => ev(() => [...document.querySelectorAll('.sd-host .superdoc-page')].slice(0, 1).map((pg) => {
    const pr = pg.getBoundingClientRect();
    const res = {};
    for (const k of ['header', 'footer']) {
      const el = pg.querySelector(`.superdoc-page-${k}`);
      const t = el?.innerText ?? '';
      const n = (t.match(/Seite \d+ von \d+/g) ?? []).length;
      let pos = null;
      const w = document.createTreeWalker(el ?? pg, NodeFilter.SHOW_TEXT); let x;
      while (el && (x = w.nextNode())) if (/Seite/.test(x.textContent)) { const r = x.parentElement.getBoundingClientRect(); pos = (r.left + r.width / 2 - pr.left) / pr.width; }
      res[k] = { n, pos, text: t.replace(/\s+/g, ' ').trim() };
    }
    return res;
  })[0]);
  const place = async (pos) => {
    await tab('Einfügen');
    await page.click('.ribbon button[aria-label="Seitenzahl"]');
    await page.click(`.pn-pos button:has-text("${pos}")`);
    await page.click('.popover .menu button:has-text("Seite 1 von 3")');
    await page.waitForTimeout(1500);
    return footers();
  };
  let f = await place('Unten rechts');
  check('Seitenzahl unten rechts', f.footer.n === 1 && f.header.n === 0 && f.footer.pos > 0.7, JSON.stringify(f.footer));
  f = await place('Unten Mitte');
  check('Wechsel auf Mitte verschiebt (nicht kopiert)', f.footer.n === 1 && f.footer.pos > 0.4 && f.footer.pos < 0.6, JSON.stringify(f.footer));
  f = await place('Oben links');
  check('Wechsel in Kopfzeile entfernt Fußzeilen-Seitenzahl', f.header.n === 1 && f.footer.n === 0 && f.header.pos < 0.3, `${JSON.stringify(f.header)} / ${JSON.stringify(f.footer)}`);
  check('Vorhandener Kopfzeilentext bleibt erhalten', f.header.text.includes('Kopfzeile Word Dark'), f.header.text);
  const { zip } = await saveAndReadXml(page, JSZip, 'phase9-seitenzahl.docx');
  const hdr = (await Promise.all(Object.keys(zip.files).filter((n) => /header\d*\.xml$/.test(n)).map((n) => zip.file(n).async('string')))).join('');
  check('XML: Tabstopps Mitte/rechts in Kopfzeile', /<w:tab w:val="center"/.test(hdr) && /<w:tab w:val="right"/.test(hdr));

  // 4) Bild aus Kamera (EXIF gedreht) bleibt in Word richtig
  await page.click('.tab.file');
  await page.click('.tile:has-text("Leeres Dokument")');
  await page.waitForSelector('.canvas .loading', { state: 'detached' });
  await page.waitForTimeout(1500);
  const pg = await ev(() => { const p = document.querySelector('.sd-host .superdoc-page').getBoundingClientRect(); return { x: p.x + 120, y: p.y + 110 }; });
  await page.mouse.click(pg.x, pg.y);
  await tab('Einfügen');
  const [ch] = await Promise.all([page.waitForEvent('filechooser'), page.click('.ribbon button[aria-label="Bilder"]')]);
  await ch.setFiles(path.join(root, 'tests/fixtures/foto-exif6.jpg'));
  await page.waitForTimeout(3000);
  let { xml, zip: z2 } = await saveAndReadXml(page, JSZip, 'phase9-foto.docx');
  const ext = xml.match(/<wp:extent cx="(\d+)" cy="(\d+)"/);
  const media = Object.keys(z2.files).find((n) => n.startsWith('word/media/'));
  const info = imageInfo(await z2.file(media).async('nodebuffer'));
  check('Foto aufrecht gespeichert (keine EXIF-Drehung)', info.orientation === 1 && (+ext[2] > +ext[1]) === (info.h > info.w), `${JSON.stringify(info)}, Rahmen ${ext[1]}×${ext[2]}`);

  // 5) Gewähltes Bild: Eckpunkt ziehen ändert die Größe (verschiebt nicht)
  const box = await ev(() => { const i = document.querySelector('.sd-host [data-sd-image-id]'); i.scrollIntoView({ block: 'center' }); const r = i.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await page.mouse.click(box.x + box.w / 2, box.y + box.h / 2);
  await page.waitForSelector('.img-toolbar');
  const get = () => ev(async () => { const d = window.__engine.activeEditor.doc; const i = (await d.images.list({})).items[0]; const p = (await d.images.get({ imageId: i.sdImageId })).properties; return { w: p.size.width, off: p.marginOffset }; });
  const s0 = await get();
  const handle = await ev(() => { const h = [...document.querySelectorAll('.sd-host [class*="resize-handle"]')].map((e) => e.getBoundingClientRect()).sort((a, b) => (b.x + b.y) - (a.x + a.y))[0]; return h ? { x: h.x + h.width / 2, y: h.y + h.height / 2 } : null; });
  if (!handle) throw new Error('Kein Ziehpunkt gefunden');
  await page.mouse.move(handle.x, handle.y); await page.mouse.down(); await page.mouse.move(handle.x + 60, handle.y + 60, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(800);
  const s1 = await get();
  check('Größe ändern bei gewähltem Bild', s1.w > s0.w + 20 && JSON.stringify(s1.off) === JSON.stringify(s0.off), `${JSON.stringify(s0)} → ${JSON.stringify(s1)}`);

  // 6) Strg+S überschreibt die geöffnete Datei (File System Access API simuliert, wie Chrome Android)
  const b64 = fs.readFileSync(path.join(root, 'tests/fixtures/02-listen.docx')).toString('base64');
  await ev((b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    window.__written = [];
    const handle = {
      kind: 'file', name: 'Liste-auf-Tablet.docx',
      getFile: async () => new File([bytes], 'Liste-auf-Tablet.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
      queryPermission: async () => 'granted', requestPermission: async () => 'granted',
      createWritable: async () => { const parts = []; return { write: async (b) => parts.push(b), close: async () => { window.__written.push(new Blob(parts).size); } }; },
    };
    window.showOpenFilePicker = async () => [handle];
    window.showSaveFilePicker = async () => handle;
  }, b64);
  await page.click('.tab.file');
  await page.click('.backstage nav button:has-text("Öffnen")');
  await page.waitForFunction(() => document.querySelector('.docname')?.textContent === 'Liste-auf-Tablet.docx');
  await page.waitForSelector('.canvas .loading', { state: 'detached' });
  await page.waitForTimeout(1500);
  check('Datei mit Verbindung geöffnet', await page.isVisible('.titlebar .linked'));
  await clickText(page, 'Ende.');
  await page.keyboard.type('Neu ');
  let downloads = 0;
  page.on('download', () => downloads++);
  await page.keyboard.press('Control+s');
  await page.waitForTimeout(1500);
  const written = await ev(() => window.__written);
  check('Strg+S überschreibt Datei (kein Download)', written.length === 1 && written[0] > 1000 && downloads === 0, `${JSON.stringify(written)} Bytes, Downloads ${downloads}`);
  check('Meldung „Datei überschrieben“', (await page.textContent('.toast')).includes('überschrieben'));
  check('App-Name ViceWord', (await page.title()) === 'ViceWord' && (await page.textContent('.titlebar .appname')) === 'ViceWord');
  await page.screenshot({ path: path.join(shots, 'phase9.png') });
} catch (e) {
  check('Ablauf', false, String(e).slice(0, 500));
  await page.screenshot({ path: path.join(shots, 'phase9-fehler.png') }).catch(() => {});
}
process.exit(await close());
