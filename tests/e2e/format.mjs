// Phase-2-Test: Formatierung über Ribbon und Tastenkürzel, Prüfung im gespeicherten DOCX.
// Aufruf: node tests/e2e/format.mjs  (vorher npm run build)
import JSZip from 'jszip';
import path from 'node:path';
import { start, openFixture, selectText, clickText, saveAndReadXml, cmdState, shots, textRect } from './helpers.mjs';

const { page, check, close } = await start({ port: 5190 });
/** XML des Absatzes, der den Text enthält. */
const para = (xml, text) => xml.split('</w:p>').find((p) => p.replace(/<[^>]+>/g, '').includes(text)) ?? '';
// Text liegt doppelt im DOM (sichtbare Ebene aria-hidden + Zugriffsebene) – nur die Zugriffsebene zählen.
const count = (t) => page.evaluate((t) => [...document.querySelectorAll('.sd-host p')]
  .filter((p) => !p.closest('[aria-hidden="true"]')).map((p) => p.textContent).join(' ').split(t).length - 1, t);

try {
  await openFixture(page, '01-textformat.docx');

  // 1) Ausrichtung per Tastenkürzel
  await selectText(page, 'Linksbündig');
  await page.keyboard.press('Control+e');
  await page.waitForTimeout(250);
  check('Strg+E zentriert', (await cmdState(page, 'text-align'))?.value === 'center');

  // 2) Schriftart und -größe über das Ribbon
  await selectText(page, 'Zentriert');
  await page.selectOption('select[aria-label="Schriftart"]', 'Arial');
  await page.waitForTimeout(250);
  await page.fill('input[aria-label="Schriftgrad"]', '20');
  await page.press('input[aria-label="Schriftgrad"]', 'Enter');
  await page.waitForTimeout(250);
  const ff = await cmdState(page, 'font-family'), fs_ = await cmdState(page, 'font-size');
  check('Schriftart/-größe (Ribbon)', String(ff?.value).includes('Arial') && String(fs_?.value).startsWith('20'), `${ff?.value} / ${fs_?.value}`);

  // 3) Schriftfarbe aus der Palette
  await page.click('button[aria-label="Schriftfarbe wählen"]');
  await page.click('.popover .swatch[title="#FF0000"]');
  await page.waitForTimeout(250);
  check('Schriftfarbe', String((await cmdState(page, 'text-color'))?.value ?? '').toUpperCase().includes('FF0000'), JSON.stringify((await cmdState(page, 'text-color'))?.value));

  // 4) Zeilenabstand 1,5
  await clickText(page, 'Rechtsbündig');
  await page.click('button[aria-label="Zeilen- und Absatzabstand"]');
  await page.click('.popover .menu button:has-text("1,5")');
  await page.waitForTimeout(250);

  // 5) Aufzählung
  await page.click('button[aria-label="Aufzählungszeichen"]');
  await page.waitForTimeout(250);
  check('Aufzählung', (await cmdState(page, 'bullet-list'))?.active === true);

  // 6) Formatvorlage über die Galerie
  await clickText(page, 'Umlaute');
  await page.click('.style-tile[title="Überschrift 1"]');
  await page.waitForTimeout(400);
  check('Galerie: Überschrift 1', await page.isVisible('.style-tile.on[title="Überschrift 1"]'));

  // 7) Strg+Alt+2 = Überschrift 2
  await clickText(page, 'Arial 9 pt blau');
  await page.keyboard.press('Control+Alt+2');
  await page.waitForTimeout(400);
  check('Strg+Alt+2: Überschrift 2', await page.isVisible('.style-tile.on[title="Überschrift 2"]'));

  // 8) Kopieren/Einfügen über die Ribbon-Schaltflächen
  await selectText(page, 'Gelb markiert');
  await page.click('button[aria-label="Kopieren"]');
  await clickText(page, 'normal', 'end');
  await page.click('button[aria-label="Einfügen"]');
  await page.waitForTimeout(500);
  check('Kopieren + Einfügen (Ribbon)', (await count('Gelb markiert')) === 2, `${await count('Gelb markiert')}x`);

  // 9) Rückgängig nimmt das Einfügen zurück
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  check('Rückgängig', (await count('Gelb markiert')) === 1);

  // 10) Ausschneiden per Tastatur und wieder einfügen
  await selectText(page, 'Durchgestrichen');
  await page.keyboard.press('Control+x');
  await page.waitForTimeout(300);
  const afterCut = await count('Durchgestrichen');
  await clickText(page, 'Fett');
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(400);
  check('Strg+X / Strg+V', afterCut === 0 && (await count('Durchgestrichen')) === 1, `nach Ausschneiden ${afterCut}`);

  // 11) Zoom (Statusleiste und Strg+Mausrad)
  await page.click('.statusbar button[aria-label="Vergrößern"]');
  await page.waitForTimeout(200);
  const z1 = await page.textContent('.statusbar .zoom span');
  const r = await textRect(page, 'Times New Roman');
  await page.mouse.move(r.cx, r.cy);
  await page.keyboard.down('Control'); await page.mouse.wheel(0, -300); await page.keyboard.up('Control');
  await page.waitForTimeout(300);
  const z2 = await page.textContent('.statusbar .zoom span');
  check('Zoom', z1 === '110 %' && parseInt(z2) > 110 && parseInt(z2) < 200, `${z1} → ${z2}`);
  await page.screenshot({ path: path.join(shots, 'phase2-format.png') });

  // 12) Gespeichertes DOCX prüfen
  const { xml, out } = await saveAndReadXml(page, JSZip, 'phase2-format.docx');
  check('XML: zentriert', /<w:jc w:val="center"\/>/.test(para(xml, 'Linksbündig')));
  const pz = para(xml, 'Zentriert');
  check('XML: Arial 20 pt rot', /w:ascii="Arial"/.test(pz) && /<w:sz w:val="40"\/>/.test(pz) && /<w:color w:val="FF0000"/i.test(pz));
  const pr = para(xml, 'Rechtsbündig');
  check('XML: Aufzählung + 1,5 Zeilen', /<w:numPr>/.test(pr) && /w:line="360"/.test(pr), pr.match(/<w:spacing[^>]*>/)?.[0]);
  check('XML: Überschriften', /<w:pStyle w:val="(Heading1|berschrift1)" ?\/>/.test(para(xml, 'Umlaute')) && /<w:pStyle w:val="(Heading2|berschrift2)" ?\/>/.test(para(xml, 'Arial 9 pt blau')));
  console.log('Datei:', out);
} catch (e) {
  check('Ablauf', false, String(e).slice(0, 400));
  await page.screenshot({ path: path.join(shots, 'phase2-fehler.png') }).catch(() => {});
}
process.exit(await close());
