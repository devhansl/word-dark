// Leistungsmessung auf dem Produktionsbuild mit 4x CPU-Drosselung (Tablet-Näherung).
import { preview } from 'vite';
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const server = await preview({ root, configFile: path.join(root, 'spike/vite.spike.config.ts'), preview: { port: 5197 }, logLevel: 'error' });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const big = fs.readFileSync(path.join(root, 'tests/fixtures/05-struktur.docx')).toString('base64');
for (const engine of ['superdoc']) {
  const page = await browser.newPage({ viewport: { width: 1480, height: 920 } });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let bytes = 0;
  page.on('response', async (r) => { try { bytes += (await r.body()).length; } catch {} });
  const t0 = Date.now();
  await page.goto(`http://localhost:5197/spike/${engine}.html`, { waitUntil: 'load' });
  const boot = Date.now() - t0;
  const load = await page.evaluate((b) => window.__load(b), big);
  await page.waitForTimeout(1000);
  const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  console.log(engine, { appStartMs: boot, docLoadMs: load.ms, pages: load.pages, geladenMB: +(bytes / 1e6).toFixed(1), jsHeapMB: +(m.JSHeapUsedSize / 1e6).toFixed(0), domNodes: m.Nodes });
  await page.close();
}
await browser.close(); server.httpServer.close();
