// Ausbaustufe 11: Lineal/Ebenen, Hoch-/Tiefgestellt-Zustand, Bild bearbeiten, Tabellenwerkzeuge, Umbruchsteuerung,
// Seitenoptionen, Formatvorlagen, Links/Textmarken, Index, Literaturverzeichnis, Formularfelder, Kommentare, Schutz, Fußnotenoptionen.
// Aufruf: node tests/e2e/phase11.mjs  (vorher npm run build)
import JSZip from 'jszip';
import path from 'node:path';
import { start, openFixture, clickText, selectText, saveAndReadXml, shots } from './helpers.mjs';

const { page, check, close } = await start({ port: 5311 });
await page.addInitScript(() => { window.confirm = () => true; });
await page.evaluate(() => { window.confirm = () => true; });
const ev = (f, a) => page.evaluate(f, a);
const tab = (name) => page.click(`.tabs .tab:has-text("${name}")`);
const btn = (label) => page.click(`.ribbon button[aria-label="${label}"]`);
const ok = () => page.click('.modal button[type="submit"]');
const wait = (ms = 600) => page.waitForTimeout(ms);
const part = async (zip, re) => (await Promise.all(Object.keys(zip.files).filter((n) => re.test(n)).map((n) => zip.file(n).async('string')))).join('');
const para = (xml, text) => xml.split('</w:p>').find((p) => p.replace(/<[^>]+>/g, '').includes(text)) ?? '';

try {
  // 1) Lineal: senkrecht mit cm-Teilung und Randmarken, Engine-Marke ausgeblendet, Menüs liegen darüber
  await openFixture(page, '01-textformat.docx');
  await tab('Ansicht'); await btn('Lineal'); await wait(900);
  const vr = await ev(() => ({
    nums: document.querySelectorAll('.vruler .vr-num').length, handles: document.querySelectorAll('.vruler .vr-handle').length,
    engine: [...document.querySelectorAll('.v2-ruler__vertical-handle')].filter((e) => getComputedStyle(e).display !== 'none').length,
  }));
  check('Senkrechtes Lineal mit cm-Zahlen und 2 Randmarken', vr.nums >= 25 && vr.handles === 2 && vr.engine === 0, JSON.stringify(vr));
  await tab('Start');
  await page.click('.ribbon button[aria-label^="Groß-/Kleinschreibung"]');
  const covered = await ev(() => {
    const pop = document.querySelector('.popover').getBoundingClientRect();
    return [...document.querySelectorAll('.v2-ruler__margin-handle')].filter((el) => getComputedStyle(el).display !== 'none').some((el) => {
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      return x > pop.left && x < pop.right && y > pop.top && y < pop.bottom && !document.elementFromPoint(x, y)?.closest('.popover');
    });
  });
  check('Linealmarken liegen unter geöffneten Menüs', !covered);
  await page.keyboard.press('Escape');
  await tab('Ansicht'); await btn('Lineal'); await tab('Start');

  // 2) Hoch-/Tiefgestellt leuchtet und erlischt
  await selectText(page, 'Linksbündig');
  const sup = '.ribbon button[aria-label="Hochgestellt (Strg++)"]';
  const on = () => ev((s) => document.querySelector(s).classList.contains('on'), sup);
  await page.click(sup); await wait(500); const a = await on();
  await page.click(sup); await wait(500); const b = await on();
  check('Hochgestellt: Aktivzustand an/aus', a && !b, `${a}/${b}`);

  // 3) Absatz: Zeilen- und Seitenumbruch
  await selectText(page, 'Zentriert');
  await page.click('.ribbon button[aria-label^="Absatzeinstellungen"]');
  await page.click('.modal .modal-tabs button:has-text("Zeilen- und Seitenumbruch")');
  await page.click('.modal label:has-text("Nicht vom nächsten Absatz trennen") input');
  await page.click('.modal label:has-text("Seitenumbruch oberhalb") input');
  await ok(); await wait(700);
  // 4) Formatvorlage aus Markierung
  await selectText(page, 'Times New Roman 16 pt rot');
  await page.click('.ribbon button[aria-label="Formatvorlagen verwalten"]');
  await page.click('.popover .menu button:has-text("Neue Formatvorlage")');
  await page.fill('.modal input', 'Rot Gross');
  await ok(); await wait(800);
  // 5) Textmarke + Link auf Textmarke + Weblink, Formularfelder
  await clickText(page, 'Linksbündig', 'start');
  await tab('Einfügen'); await btn('Textmarke');
  await page.fill('.modal input', 'Ziel Eins'); await ok(); await wait(600);
  await clickText(page, 'Rechtsbündig', 'end');
  await btn('Link');
  await page.fill('.modal label:has-text("Anzuzeigender Text") input', ' Webseite');
  await page.fill('.modal label:has-text("Adresse") input', 'example.org');
  await ok(); await wait(600);
  await clickText(page, 'Zentriert', 'end');
  await btn('Link');
  await page.fill('.modal label:has-text("Anzuzeigender Text") input', ' zur Marke');
  await page.click('.modal .seg button:has-text("Textmarke")');
  await ok(); await wait(600);
  for (const item of ['Kontrollkästchen', 'Datumsauswahl', 'Textfeld']) {
    await clickText(page, 'Rechtsbündig', 'end');
    await page.click('.ribbon button[aria-label="Formular­feld"]');
    await page.click(`.popover .menu button:has-text("${item}")`); await wait(500);
  }
  await clickText(page, 'Rechtsbündig', 'end');
  await page.click('.ribbon button[aria-label="Formular­feld"]');
  await page.click('.popover .menu button:has-text("Auswahlliste")');
  await page.fill('.modal textarea', 'Rot\nGrün\nBlau'); await ok(); await wait(600);
  // 6) Seitenoptionen
  await tab('Layout');
  await page.click('.ribbon button[aria-label="Seiten­optionen"]');
  await page.click('.modal label:has-text("Erste Seite anders") input');
  await page.selectOption('.modal label:has-text("Zahlenformat") select', 'upperRoman');
  await page.fill('.modal label:has-text("Beginnen bei") input', '3');
  await page.selectOption('.modal label:has-text("Seitenrand") select', 'double');
  await page.selectOption('.modal label:has-text("Zeilennummern") select', 'continuous');
  await ok(); await wait(900);
  // 7) Fußnotenoptionen, Schutz
  await tab('Verweise');
  await page.click('.ribbon button[aria-label="Optionen"]');
  await page.selectOption('.modal label:has-text("Zahlenformat") select', 'lowerRoman');
  await ok(); await wait(600);
  await clickText(page, 'Gelb markiert', 'end');
  await btn('Fußnote einfügen'); await page.fill('.modal textarea', 'Testfußnote'); await ok(); await wait(800);
  await tab('Überprüfen');
  await btn('Bearbeitung einschränken');
  await page.click('.popover .menu button:has-text("Nur Kommentare")'); await wait(600);
  check('Schutz-Schaltfläche aktiv', await ev(() => document.querySelector('.ribbon button[aria-label="Bearbeitung einschränken"]').classList.contains('on')));
  let { xml, zip } = await saveAndReadXml(page, JSZip, 'phase11-a.docx');
  const settings = await zip.file('word/settings.xml').async('string');
  const styles = await zip.file('word/styles.xml').async('string');
  const pz = para(xml, 'Zentriert');
  check('XML: Nicht trennen + Seitenumbruch oberhalb', /<w:keepNext\/>/.test(pz) && /<w:pageBreakBefore\/>/.test(pz), (pz.match(/<w:pPr>.*?<\/w:pPr>/s) || [''])[0].slice(0, 200));
  check('XML: neue Formatvorlage (rot, 16 pt) zugewiesen', /w:styleId="RotGross"[^]*?<w:color w:val="FF0000"\/>[^]*?<w:sz w:val="32"\/>/.test(styles) && /<w:pStyle w:val="RotGross"\s*\/>/.test(para(xml, 'Times New Roman 16')));
  check('XML: Textmarke + Link auf Textmarke + Weblink', /<w:bookmarkStart [^>]*w:name="Ziel_Eins"/.test(xml) && /<w:hyperlink w:anchor="Ziel_Eins"/.test(xml) && /<w:hyperlink r:id=/.test(xml)
    && /example\.org/.test(await zip.file('word/_rels/document.xml.rels').async('string')));
  check('XML: Formularfelder (Kontrollkästchen, Datum, Text, Auswahlliste)', /<w14:checkbox/.test(xml) && /<w:date\b/.test(xml) && /<w:dropDownList>[^]*Grün/.test(xml) && (xml.match(/<w:sdt>/g) || []).length >= 4,
    `${(xml.match(/<w:sdt>/g) || []).length} Felder`);
  check('XML: erste Seite anders, römisch ab 3, Doppelrahmen, Zeilennummern',
    /<w:titlePg\/>/.test(xml) && /<w:pgNumType [^>]*w:fmt="upperRoman"[^>]*|<w:pgNumType [^>]*w:start="3"/.test(xml) && /<w:pgBorders[^]*w:val="double"/.test(xml) && /<w:lnNumType /.test(xml),
    (xml.match(/<w:pgNumType [^>]*>/) || [''])[0]);
  check('XML: Fußnotenformat römisch', /<w:footnotePr\b[^]*?lowerRoman/.test(settings + xml), (settings.match(/<w:footnotePr\b.*?<\/w:footnotePr>/s) || ['fehlt'])[0]);
  check('XML: Schutz „Nur Kommentare“', /<w:documentProtection [^>]*w:edit="comments"[^>]*w:enforcement="(1|true|on)"/.test(settings), (settings.match(/<w:documentProtection [^>]*>/) || [''])[0]);
  await btn('Bearbeitung einschränken');
  await page.click('.popover .menu button:has-text("Keine Einschränkung")'); await wait(500);

  // 8) Kommentare: anlegen, antworten, erledigen, löschen
  await selectText(page, 'Fett');
  await btn('Neuer Kommentar'); await page.fill('.modal textarea', 'Bitte prüfen'); await ok(); await wait(700);
  await btn('Kommentare anzeigen'); await page.waitForSelector('.comments-pane .cmt');
  await page.fill('.comments-pane .cmt-actions input', 'Erledige ich'); await page.keyboard.press('Enter'); await wait(700);
  check('Kommentarbereich zeigt Antwort', (await page.textContent('.comments-pane')).includes('Erledige ich'));
  await page.click('.comments-pane button[aria-label="Erledigt"]'); await wait(600);
  check('Kommentar als erledigt markiert', await page.isVisible('.comments-pane .cmt.done'));
  ({ xml, zip } = await saveAndReadXml(page, JSZip, 'phase11-b.docx'));
  const cx = await part(zip, /comments(Extended)?\.xml$/);
  check('XML: Kommentar + Antwort + erledigt', cx.includes('Bitte prüfen') && cx.includes('Erledige ich') && /w15:done="1"/.test(cx));
  await page.click('.comments-pane button[aria-label="Kommentar löschen"]'); await wait(700);
  check('Kommentar gelöscht', !(await page.isVisible('.comments-pane .cmt')));
  await page.screenshot({ path: path.join(shots, 'phase11-kommentare.png') });
  await page.click('.comments-pane button[aria-label="Kommentare schließen"]');

  // 9) Index + Literaturverzeichnis
  await selectText(page, 'Kursiv');
  await tab('Verweise'); await btn('Eintrag festlegen'); await ok(); await wait(600);
  await clickText(page, 'Blocksatz', 'start'); await btn('Index einfügen'); await wait(800);
  await clickText(page, 'Rechtsbündig', 'end');
  await btn('Zitat einfügen'); await page.waitForSelector('.modal');
  await page.fill('.modal label:has-text("Titel") input', 'Handbuch der Testkunst');
  await page.fill('.modal label:has-text("Autor") input', 'Muster, Max');
  await page.fill('.modal label:has-text("Jahr") input', '2024');
  await ok(); await wait(800);
  await btn('Literatur­verzeichnis'); await wait(900);
  ({ xml, zip } = await saveAndReadXml(page, JSZip, 'phase11-c.docx'));
  check('XML: Indexeintrag + Stichwortverzeichnis', /XE\s+(&quot;|")Kursiv/.test(xml) && /INDEX/.test(xml));
  check('XML: Zitat + Literaturverzeichnis + Quelle', /CITATION/.test(xml) && /BIBLIOGRAPHY/.test(xml) && (await part(zip, /customXml\/item\d+\.xml$/)).includes('Handbuch der Testkunst'));

  // 10) Bild bearbeiten
  await openFixture(page, '04-bilder.docx');
  await page.click('.sd-host img >> nth=0'); await wait(600);
  await tab('Bildformat');
  await btn('Drehen'); await page.click('.popover .menu button:has-text("90° rechts")'); await wait(500);
  await btn('Drehen'); await page.click('.popover .menu button:has-text("Horizontal spiegeln")'); await wait(500);
  await btn('Zuschneiden'); await page.fill('.modal input[aria-label="Zuschnitt left"]', '10'); await ok(); await wait(500);
  await btn('Alternativtext'); await page.fill('.modal textarea', 'Testbild mit Beschreibung'); await ok(); await wait(500);
  ({ xml } = await saveAndReadXml(page, JSZip, 'phase11-d.docx'));
  check('XML: Bild gedreht, gespiegelt, zugeschnitten, Alternativtext',
    /<a:xfrm[^>]*rot="5400000"/.test(xml) && /<a:xfrm[^>]*flipH="1"/.test(xml) && /<a:srcRect [^>]*l="10000"/.test(xml) && /descr="Testbild mit Beschreibung"/.test(xml),
    [(xml.match(/<a:xfrm[^>]*>/) || [''])[0], (xml.match(/<a:srcRect[^>]*>/) || [''])[0]].join(' '));

  // 11) Tabellen: Höhe, vertikal, Kopfzeile wiederholen, sortieren, teilen, Text ↔ Tabelle
  await openFixture(page, '03-tabellen.docx');
  await clickText(page, 'Z2 S2');
  await tab('Tabellenlayout');
  await page.fill('.ribbon input[aria-label="Zeilenhöhe in cm"]', '1,5'); await page.keyboard.press('Enter'); await wait(500);
  await btn('Vertikal zentrieren'); await wait(400);
  await btn('Überschriften wiederholen'); await wait(400);
  await btn('Sortieren'); await page.selectOption('.modal label:has-text("Reihenfolge") select', 'd'); await ok(); await wait(700);
  check('Sortieren verweigert bei verbundenen Zellen (wie Word)', /verbundenen Zellen/.test(await page.textContent('.toast').catch(() => '')));
  ({ xml } = await saveAndReadXml(page, JSZip, 'phase11-e.docx'));
  check('XML: Zeilenhöhe 1,5 cm, vertikal zentriert, Kopfzeile wiederholt', /<w:trHeight [^>]*w:val="85\d"/.test(xml) && /<w:vAlign w:val="center"\/>/.test(xml) && /<w:tblHeader\/>/.test(xml));
  await clickText(page, 'Z2 S2');
  await btn('Tabelle teilen'); await wait(600);
  ({ xml } = await saveAndReadXml(page, JSZip, 'phase11-f.docx'));
  const tbls = (xml.match(/<w:tbl>/g) || []).length;
  check('Tabelle geteilt', tbls >= 2, `${tbls} Tabellen`);
  await clickText(page, 'Z2 S2');
  await tab('Tabellenlayout');
  await btn('In Text konvertieren'); await wait(600);
  ({ xml } = await saveAndReadXml(page, JSZip, 'phase11-g.docx'));
  check('Tabelle in Text umgewandelt', (xml.match(/<w:tbl>/g) || []).length === tbls - 1 && /Z2 S1/.test(xml));
  await selectText(page, 'Z2 S1');
  await page.keyboard.press('Home'); await page.keyboard.down('Shift'); await page.keyboard.press('End'); await page.keyboard.up('Shift');
  await tab('Einfügen'); await btn('Text in Tabelle'); await ok(); await wait(700);
  ({ xml } = await saveAndReadXml(page, JSZip, 'phase11-h.docx'));
  check('Text wieder in Tabelle umgewandelt', (xml.match(/<w:tbl>/g) || []).length === tbls);
  // Sortieren auf einer Tabelle ohne verbundene Zellen
  await openFixture(page, '01-textformat.docx');
  await clickText(page, 'Linksbündig', 'start');
  await page.keyboard.down('Shift'); await clickText(page, 'Rechtsbündig', 'end'); await page.keyboard.up('Shift');
  await tab('Einfügen'); await btn('Text in Tabelle'); await ok(); await wait(700);
  await clickText(page, 'Zentriert');
  await tab('Tabellenlayout');
  await btn('Sortieren'); await page.click('.modal label:has-text("Erste Zeile") input');
  await page.selectOption('.modal label:has-text("Reihenfolge") select', 'd'); await ok(); await wait(700);
  ({ xml } = await saveAndReadXml(page, JSZip, 'phase11-sort.docx'));
  const tbl = (xml.match(/<w:tbl>.*?<\/w:tbl>/s) || [''])[0];
  const order = (tbl.match(/<w:tr\b.*?<\/w:tr>/gs) || []).map((r) => r.replace(/<[^>]+>/g, '').trim());
  check('Tabelle absteigend sortiert', order.join('|') === 'Zentriert|Rechtsbündig|Linksbündig', order.join(' | '));
  await page.screenshot({ path: path.join(shots, 'phase11-tabelle.png') });
} catch (e) {
  check('Ablauf', false, String(e).slice(0, 600));
  await page.screenshot({ path: path.join(shots, 'phase11-fehler.png') }).catch(() => {});
}
process.exit(await close());
