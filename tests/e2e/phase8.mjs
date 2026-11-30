// Ausbaustufe 8: Statusleiste, Hoch-/Tiefstellen, Groß-/Kleinschreibung, Fußnote, Kommentar,
// Änderungsverfolgung, Suchen & Ersetzen, Absatzwerte, Schriftname Helvetica Neue.
// Aufruf: node tests/e2e/phase8.mjs  (vorher npm run build)
import JSZip from 'jszip';
import path from 'node:path';
import { start, openFixture, clickText, selectText, saveAndReadXml, shots } from './helpers.mjs';

const { page, check, close } = await start({ port: 5260 });
await page.addInitScript(() => { window.confirm = () => true; });
await page.evaluate(() => { window.confirm = () => true; });
const ev = (f, a) => page.evaluate(f, a);
const tab = (name) => page.click(`.tabs .tab:has-text("${name}")`);
const visible = () => ev(() => [...document.querySelectorAll('.sd-host p')].filter((p) => !p.closest('[aria-hidden="true"]')).map((p) => p.textContent).join('\n'));
const part = async (zip, re) => (await Promise.all(Object.keys(zip.files).filter((n) => re.test(n)).map((n) => zip.file(n).async('string')))).join('');
const para = (xml, text) => xml.split('</w:p>').find((p) => p.replace(/<[^>]+>/g, '').includes(text)) ?? '';

try {
  // 1) Statusleiste: Seite X von Y, Wörter
  await openFixture(page, '05-struktur.docx');
  await page.waitForTimeout(1500);
  const sb1 = await page.textContent('.statusbar');
  check('Statusleiste „Seite 1 von 5“', sb1.includes('Seite 1 von 5'), sb1.slice(0, 60));
  await ev(() => document.querySelectorAll('.sd-host .superdoc-page')[2].scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(800);
  check('Aktuelle Seite beim Scrollen', (await page.textContent('.statusbar')).includes('Seite 3 von 5'));
  check('Wortanzahl', /\d+ Wörter/.test(await page.textContent('.statusbar')), (await page.textContent('.statusbar .sb-btn')) ?? '');
  await page.click('.statusbar .sb-btn');
  check('Statistik-Dialog', (await page.textContent('.modal')).includes('Zeichen (ohne Leerzeichen)'));
  await page.keyboard.press('Escape');

  // 2) Suchen & Ersetzen
  await page.keyboard.press('Control+h');
  await page.fill('.nav-search input[type="search"]', 'Mehr Text');
  await page.waitForTimeout(900);
  await page.fill('.nav-search input[aria-label="Ersetzen durch"]', 'Anderer Text');
  await page.click('.navpane button:has-text("Alle")');
  await page.waitForTimeout(1200);
  const txt = await visible();
  check('Alle ersetzen', txt.includes('Anderer Text') && !txt.includes('Mehr Text'), await page.textContent('.navpane'));
  await page.click('.navpane header button');

  // 3) Absatzwerte vorbelegt, Hochstellen, Groß-/Kleinschreibung, Helvetica Neue
  await openFixture(page, '01-textformat.docx');
  await clickText(page, 'Einzug links');
  await tab('Layout');
  await page.waitForTimeout(800);
  const left = await page.inputValue('.para-spin input[aria-label="Links (cm)"]');
  check('Einzug wird angezeigt (1,27 cm)', left === '1,27', left);
  await selectText(page, 'normal');
  await page.keyboard.press('Control++');
  await page.waitForTimeout(500);
  await selectText(page, 'Zentriert');
  await tab('Start');
  await page.click('.ribbon button[aria-label="Groß-/Kleinschreibung (Umschalt+F3)"]');
  await page.click('.popover .menu button:has-text("GROSSBUCHSTABEN")');
  await page.waitForTimeout(600);
  check('GROSSBUCHSTABEN', (await visible()).includes('ZENTRIERT'));
  await selectText(page, 'Rechtsbündig');
  await page.selectOption('select[aria-label="Schriftart"]', 'Helvetica Neue');
  await page.waitForTimeout(600);

  // 4) Fußnote und Kommentar
  await clickText(page, 'Linksbündig', 'end');
  await tab('Verweise');
  await page.click('.ribbon button[aria-label="Fußnote einfügen"]');
  await page.fill('.modal textarea', 'Meine Fußnote');
  await page.click('.modal button[type="submit"]');
  await page.waitForTimeout(800);
  await selectText(page, 'Gelb markiert');
  await tab('Überprüfen');
  await page.click('.ribbon button[aria-label="Neuer Kommentar"]');
  await page.fill('.modal textarea', 'Mein Kommentar');
  await page.click('.modal button[type="submit"]');
  await page.waitForTimeout(800);

  // 5) Änderungen nachverfolgen
  await page.click('.ribbon button[aria-label="Änderungen nachverfolgen"]');
  await page.waitForTimeout(300);
  check('Nachverfolgung an', (await page.getAttribute('.ribbon button[aria-label="Änderungen nachverfolgen"]', 'aria-pressed')) === 'true');
  await clickText(page, 'Umlaute');
  await page.keyboard.type('NEU ');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(shots, 'phase8-ueberpruefen.png') });

  const { xml, zip } = await saveAndReadXml(page, JSZip, 'phase8.docx');
  check('XML: hochgestellt', /<w:vertAlign w:val="superscript"\/>[^]*?normal/.test(para(xml, 'normal')) || /superscript/.test(para(xml, 'normal')));
  check('XML: Schriftname Helvetica Neue erhalten', /w:ascii="Helvetica Neue"/.test(para(xml, 'Rechtsbündig')), para(xml, 'Rechtsbündig').match(/<w:rFonts[^>]*>/)?.[0]);
  check('XML: Fußnote', (await part(zip, /footnotes\.xml$/)).includes('Meine Fußnote'));
  check('XML: Kommentar', (await part(zip, /comments\.xml$/)).includes('Mein Kommentar'));
  check('XML: nachverfolgte Einfügung', /<w:ins [^>]*>(?:(?!<\/w:ins>).)*NEU/s.test(xml));

  // Alle Änderungen annehmen
  await page.click('.ribbon button[aria-label="Alle annehmen"]');
  await page.waitForTimeout(600);
  const { xml: xml2 } = await saveAndReadXml(page, JSZip, 'phase8b.docx');
  check('Alle annehmen', !/<w:ins [^>]*>(?:(?!<\/w:ins>).)*NEU/s.test(xml2) && para(xml2, 'Umlaute').includes('NEU'));
} catch (e) {
  check('Ablauf', false, String(e).slice(0, 500));
  await page.screenshot({ path: path.join(shots, 'phase8-fehler.png') }).catch(() => {});
}
process.exit(await close());
