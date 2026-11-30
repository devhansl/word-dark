// Update-Ablauf: neue Version wird erkannt (Vordergrund), Hinweis in der Titelleiste, Neuladen nach Bestätigung.
import fs from 'node:fs';
import { start } from './helpers.mjs';
const { page, check, close } = await start({ port: 5329 });
await page.evaluate(async () => { await navigator.serviceWorker.ready; });
await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30000 }).catch(() => {});
if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) { await page.reload(); await page.waitForSelector('.tab.file'); }
const sw = 'dist/sw.js', orig = fs.readFileSync(sw, 'utf8');
fs.writeFileSync(sw, orig + '\n// update-test ' + Date.now());
try {
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForSelector('.update-pill', { timeout: 30000 });
  check('Update-Hinweis in der Titelleiste', true);
  await page.click('.tab.file'); await page.click('.backstage nav button:has-text("Info")');
  check('Version mit Uhrzeit in Info', /Version .*\d{2}:\d{2}/.test(await page.textContent('.backstage')));
  await page.click('.backstage nav button.back');
  page.on('dialog', (d) => { console.log('Dialog:', d.message().slice(0, 60)); d.accept(); });
  const before = await page.evaluate(() => performance.timeOrigin);
  await page.click('.update-pill');
  await page.waitForFunction((t) => performance.timeOrigin !== t, before, { timeout: 30000 }).catch(() => {});
  console.log('neu geladen:', (await page.evaluate(() => performance.timeOrigin)) !== before, 'controller:', await page.evaluate(() => navigator.serviceWorker.controller?.state));
  await page.waitForSelector('.tab.file');
  check('Neu geladen, Hinweis weg', !(await page.isVisible('.update-pill')));
} catch (e) { check('Ablauf', false, String(e).slice(0, 300)); }
finally { fs.writeFileSync(sw, orig); }
process.exit(await close());
