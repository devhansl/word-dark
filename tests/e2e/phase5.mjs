// Phase-5-Test: Rechtschreibprüfung (offline, Deutsch), Vorschläge, Ein/Aus.
// Aufruf: node tests/e2e/phase5.mjs  (vorher npm run build)
import path from 'node:path';
import { start, openFixture, clickText, shots, textRect, offlineReady } from './helpers.mjs';

const { page, ctx, check, close } = await start({ port: 5215 });
const ev = (f, a) => page.evaluate(f, a);
/** Markierte Wörter: die Engine zeichnet über die CSS Highlight API (keine DOM-Elemente). */
const marked = () => ev(() => {
  const words = [];
  for (const [name, hl] of CSS.highlights ?? []) if (/spelling/.test(name)) for (const r of hl) words.push(r.toString());
  return [...new Set(words)].join('|');
});
const waitMarked = async (word, ms = 20000) => {
  for (let t = 0; t < ms; t += 500) { if ((await marked()).split('|').includes(word)) return true; await page.waitForTimeout(500); }
  return false;
};

try {
  await openFixture(page, '01-textformat.docx');
  // offline prüfen: Netz trennen, Wörterbuch muss aus dem Cache kommen
  await offlineReady(page);
  await ctx.setOffline(true);
  await clickText(page, 'Umlaute');
  await page.keyboard.type('Die Straßenbahn fährt. Das ist ein Fehlr im Dokumnt. ');
  check('Fehler markiert (offline)', await waitMarked('Fehlr') && (await marked()).includes('Dokumnt'), await marked().then((m) => m.slice(0, 120)));
  const m = await marked();
  check('Korrekte Wörter/Komposita nicht markiert', !/Straßenbahn|fährt|Fett|Kursiv|Rechtsbündig|Zentriert/.test(m));
  await page.screenshot({ path: path.join(shots, 'phase5-rechtschreibung.png'), clip: { x: 0, y: 150, width: 1480, height: 650 } });

  // Vorschläge per Rechtsklick
  const r = await textRect(page, 'Fehlr');
  await page.mouse.click(r.cx, r.cy, { button: 'right' });
  await page.waitForTimeout(1200);
  const menuText = await ev(() => document.body.innerText);
  check('Vorschlag „Fehler“ im Kontextmenü', /\bFehler\b/.test(menuText));
  await page.screenshot({ path: path.join(shots, 'phase5-kontextmenue.png') });
  await page.keyboard.press('Escape');
  await ctx.setOffline(false);

  // Ausschalten über „Überprüfen“
  await page.click('.tabs .tab:has-text("Überprüfen")');
  await page.click('.ribbon button[aria-label="Rechtschreibung"]');
  await page.waitForSelector('.canvas .loading', { state: 'detached', timeout: 30000 });
  await page.waitForTimeout(2500);
  check('Ausgeschaltet: keine Markierungen', (await marked()) === '');
  check('Inhalt bleibt erhalten', (await ev(() => document.querySelector('.sd-host').textContent)).includes('Dokumnt'));
  check('Ungespeicherter Zustand bleibt', (await page.textContent('.titlebar .state')).includes('Nicht gespeichert'));
  await page.click('.ribbon button[aria-label="Rechtschreibung"]');
  await page.waitForSelector('.canvas .loading', { state: 'detached', timeout: 30000 });
  check('Wieder eingeschaltet', await waitMarked('Fehlr'));
} catch (e) {
  check('Ablauf', false, String(e).slice(0, 400));
  await page.screenshot({ path: path.join(shots, 'phase5-fehler.png') }).catch(() => {});
}
process.exit(await close());
