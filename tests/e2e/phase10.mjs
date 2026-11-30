// Ausbaustufe 10: Befehlssuche, Listenformate, Absatzrahmen/-schattierung, Tabstopps, Wasserzeichen, Tabellenvorlagen,
// Spaltenbreite, Beschriftung/Querverweis/Abbildungsverzeichnis, Export, Vergleich, Eigenschaften, Thesaurus,
// mehrere Dokumente, senkrechtes Lineal, Lese-/Fokusmodus.
// Aufruf: node tests/e2e/phase10.mjs  (vorher npm run build)
import JSZip from 'jszip';
import fs from 'node:fs';
import path from 'node:path';
import { start, openFixture, clickText, selectText, saveAndReadXml, shots, root } from './helpers.mjs';

const { page, check, close } = await start({ port: 5310 });
await page.evaluate(() => { window.confirm = () => true; });
await page.addInitScript(() => { window.confirm = () => true; });
const ev = (f, a) => page.evaluate(f, a);
const tab = (name) => page.click(`.tabs .tab:has-text("${name}")`);
const part = async (zip, re) => (await Promise.all(Object.keys(zip.files).filter((n) => re.test(n)).map((n) => zip.file(n).async('string')))).join('');
const para = (xml, text) => xml.split('</w:p>').find((p) => p.replace(/<[^>]+>/g, '').includes(text)) ?? '';
const docText = () => ev(() => [...document.querySelectorAll('.sd-host p')].filter((p) => !p.closest('[aria-hidden="true"]')).map((p) => p.textContent).join('\n'));

try {
  // 1) Listenformat, Neu beginnen
  await openFixture(page, '02-listen.docx');
  await clickText(page, 'Zwei a');
  await page.click('.ribbon button[aria-label="Nummerierung wählen"]');
  await page.click('.popover .lib-tile[title="upperRoman"]');
  await page.waitForTimeout(600);
  // 2) Absatzrahmen + Schattierung + Tabstopp
  await clickText(page, 'Ende.');
  await page.click('.ribbon button[aria-label="Rahmenlinien"]');
  await page.click('.popover .menu button:has-text("Rahmenlinie unten")');
  await page.waitForTimeout(400);
  await page.click('.ribbon button[aria-label="Schattierung"]');
  await page.click('.popover .swatch[title="#DEEAF6"]');
  await page.waitForTimeout(400);
  await tab('Layout');
  await page.click('.ribbon button[aria-label="Tabstopps"]');
  await page.fill('.modal .grid3 label:has-text("Position") input', '5');
  await page.selectOption('.modal .grid3 label:has-text("Ausrichtung") select', 'right');
  await page.selectOption('.modal .grid3 label:has-text("Füllzeichen") select', 'dot');
  await page.click('.modal button:has-text("Festlegen")');
  await page.waitForTimeout(600);
  check('Tabstopp-Dialog zeigt Tabstopp', (await page.textContent('.modal')).includes('5 cm (Rechts, Füllzeichen)'));
  await page.keyboard.press('Escape');
  // 3) Befehlssuche → Wasserzeichen
  await page.keyboard.press('Alt+q');
  await page.fill('.palette input', 'wasserzeichen');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.popover .menu button:has-text("ENTWURF")', { timeout: 5000 });
  check('Befehlssuche öffnet Wasserzeichen', true);
  await page.click('.popover .menu button:has-text("ENTWURF")');
  await page.waitForTimeout(800);
  // 4) Eigenschaften
  await page.click('.tab.file');
  await page.click('.backstage nav button:has-text("Info")');
  await page.fill('.props-grid input[aria-label="Titel"]', 'Testtitel Blatt');
  await page.fill('.props-grid input[aria-label="Autor"]', 'Test Autor');
  await page.click('.backstage nav button.back');
  let { xml, zip } = await saveAndReadXml(page, JSZip, 'phase10-a.docx');
  check('XML: Nummerierung römisch', /w:numFmt w:val="upperRoman"/.test(await part(zip, /numbering\.xml$/)));
  const pe = para(xml, 'Ende.');
  check('XML: Rahmen unten + Schattierung', /<w:pBdr>[^]*<w:bottom /.test(pe) && /w:fill="DEEAF6"/i.test(pe), (pe.match(/<w:pBdr>.*?<\/w:pBdr>|<w:shd[^>]*>/g) || []).join(' '));
  check('XML: Tabstopp 5 cm rechts mit Punkten', /<w:tab w:val="right"[^>]*w:leader="dot"[^>]*w:pos="283\d"|<w:tab w:val="right"[^>]*w:pos="283\d"[^>]*w:leader="dot"/.test(pe), (pe.match(/<w:tab [^>]*>/g) || []).join(' '));
  check('XML: Wasserzeichen ENTWURF', (await part(zip, /header\d*\.xml$/)).includes('ENTWURF'));
  const core = await zip.file('docProps/core.xml').async('string');
  check('XML: Eigenschaften (Titel, Autor)', core.includes('<dc:title>Testtitel Blatt</dc:title>') && core.includes('Test Autor'));

  // 5) Tabellenvorlage, Spaltenbreite
  await openFixture(page, '03-tabellen.docx');
  check('Zweites Dokument als Registerkarte', (await page.locator('.doctab').count()) === 2);
  await clickText(page, 'Z2 S2');
  await tab('Tabellenlayout');
  await page.click('.ribbon button[aria-label^="Tabellen"]');
  await page.click('.popover .menu button >> nth=3');
  await page.waitForTimeout(600);
  ({ xml } = await saveAndReadXml(page, JSZip, 'phase10-b.docx'));
  check('XML: Tabellenvorlage gesetzt', /<w:tblStyle w:val="[^"]+"/.test(xml), xml.match(/<w:tblStyle [^>]*>/)?.[0]);

  // 6) Registerkarten wechseln: erstes Dokument kommt mit Inhalt zurück
  await page.click('.doctab >> nth=0');
  await page.waitForSelector('.canvas .loading', { state: 'detached' });
  await page.waitForTimeout(1500);
  check('Wechsel zurück zum ersten Dokument', (await docText()).includes('Aufzählung') && (await page.textContent('.docname')) === '02-listen.docx');

  // 7) Beschriftung, Querverweis, Abbildungsverzeichnis
  await openFixture(page, '05-struktur.docx');
  await clickText(page, 'Mehr Text', 'start', 0);
  await tab('Verweise');
  await page.click('.ribbon button[aria-label="Beschriftung einfügen"]');
  await page.fill('.modal label:has-text("Text") input', 'Testbild');
  await page.click('.modal button[type="submit"]');
  await page.waitForTimeout(800);
  await clickText(page, 'Absatztext Kapitel 2');
  await page.click('.ribbon button[aria-label="Querverweis"]');
  await page.waitForTimeout(600);
  await page.selectOption('.modal select[size]', { label: 'Überschrift: Kapitel 3' });
  await page.click('.modal button[type="submit"]');
  await page.waitForTimeout(800);
  await clickText(page, 'Kapitel 1', 'start', 1);
  await page.click('.ribbon button[aria-label^="Abbildungs"]');
  await page.waitForTimeout(1000);
  ({ xml } = await saveAndReadXml(page, JSZip, 'phase10-c.docx'));
  check('XML: Beschriftung (SEQ Abbildung)', /SEQ\s+Abbildung/.test(xml));
  check('XML: Querverweis (REF)', /REF\s+_/.test(xml) || /<w:fldSimple w:instr="\s*REF/.test(xml));
  check('XML: Abbildungsverzeichnis (TOC \\c)', /TOC[^<"]*\\c\s*(&quot;|")Abbildung/.test(xml));

  // 8) Thesaurus
  await openFixture(page, '01-textformat.docx');
  await selectText(page, 'normal');
  await tab('Überprüfen');
  await page.click('.ribbon button[aria-label="Thesaurus"]');
  await page.waitForSelector('.syn', { timeout: 20000 });
  const syn = (await page.textContent('.syn')).trim();
  await page.click('.syn');
  await page.waitForTimeout(800);
  check('Thesaurus ersetzt Wort', (await docText()).includes(syn.replace(/\s*\([^)]*\)/g, '').trim()), `normal → ${syn}`);
  await page.click('.thesaurus header button');

  // 9) Export Text/HTML/Markdown
  for (const [fmt, ext] of [['Nur Text', '.txt'], ['Webseite', '.html'], ['Markdown', '.md']]) {
    await page.click('.tab.file');
    await page.click('.backstage nav button:has-text("Exportieren")');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click(`.tile:has-text("${fmt}")`)]);
    const f = path.join(shots, 'export' + ext); await dl.saveAs(f);
    const body = fs.readFileSync(f, 'utf8');
    check(`Export ${ext}`, dl.suggestedFilename().endsWith(ext) && body.includes('Times New Roman'), `${dl.suggestedFilename()}, ${body.length} Zeichen`);
  }

  // 10) Dokumentvergleich: geänderte Fassung als nachverfolgte Änderungen
  await clickText(page, 'Linksbündig');
  await page.keyboard.type('GEÄNDERT ');
  const { out: changed } = await saveAndReadXml(page, JSZip, 'phase10-geaendert.docx');
  await openFixture(page, '01-textformat.docx');
  await ev(() => { delete window.showOpenFilePicker; });
  await tab('Überprüfen');
  const [ch] = await Promise.all([page.waitForEvent('filechooser'), page.click('.ribbon button[aria-label="Vergleichen"]')]);
  await ch.setFiles(changed);
  await page.waitForTimeout(3000);
  ({ xml } = await saveAndReadXml(page, JSZip, 'phase10-vergleich.docx'));
  check('Vergleich markiert Unterschiede', /<w:ins [^>]*>(?:(?!<\/w:ins>).)*GEÄNDERT/s.test(xml), (xml.match(/<w:(ins|del) /g) || []).length + ' Änderungen');

  // 11) Lineal (waagerecht + senkrecht), Lese- und Fokusmodus
  await tab('Ansicht');
  await page.click('.ribbon button[aria-label="Lineal"]');
  await page.waitForTimeout(800);
  const vr = await ev(() => ({ vis: !!document.querySelector('.vruler .vr-handle'), nums: document.querySelectorAll('.vruler .vr-num').length, h: window.__engine.ui.commands.get('ruler').getState().active }));
  check('Senkrechtes und waagerechtes Lineal', vr.vis && vr.nums > 10 && vr.h === true, JSON.stringify(vr));
  await page.screenshot({ path: path.join(shots, 'phase10-lineal.png') });
  await page.click('.ribbon button[aria-label="Lesemodus"]');
  await page.waitForTimeout(500);
  check('Lesemodus (Menüband aus, nur lesen)', !(await page.isVisible('.ribbon')) && (await ev(() => window.__engine.ui.commands.get('document-mode').getState().value)) === 'viewing');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check('Esc beendet Lesemodus', await page.isVisible('.ribbon'));
  await tab('Ansicht');
  await page.click('.ribbon button[aria-label="Fokusmodus"]');
  await page.waitForTimeout(300);
  check('Fokusmodus', !(await page.isVisible('.titlebar')) && await page.isVisible('.focus-exit'));
  await page.keyboard.press('Escape');
  check('App-Name Blatt', (await page.title()) === 'Blatt');
} catch (e) {
  check('Ablauf', false, String(e).slice(0, 600));
  await page.screenshot({ path: path.join(shots, 'phase10-fehler.png') }).catch(() => {});
}
process.exit(await close());
