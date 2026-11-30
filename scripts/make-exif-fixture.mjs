// Erzeugt ein Testfoto wie von einer Tablet-Kamera: Bilddaten im Querformat (480×240) mit
// EXIF-Ausrichtung 6 („90° im Uhrzeigersinn drehen“) – angezeigt wird es dadurch hochkant (240×480).
// Aufruf: node scripts/make-exif-fixture.mjs
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const out = path.resolve(import.meta.dirname, '../tests/fixtures/foto-exif6.jpg');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
const b64 = await page.evaluate(() => {
  const c = Object.assign(document.createElement('canvas'), { width: 480, height: 240 });
  const g = c.getContext('2d');
  g.fillStyle = '#2b6cb0'; g.fillRect(0, 0, 480, 240);
  g.fillStyle = '#f6ad55'; g.fillRect(0, 0, 120, 240);           // Markierung links = nach Drehung oben
  g.fillStyle = '#fff'; g.font = 'bold 48px sans-serif'; g.fillText('OBEN →', 150, 140);
  return c.toDataURL('image/jpeg', 0.9).split(',')[1];
});
await browser.close();
const jpg = Buffer.from(b64, 'base64');

// EXIF-APP1-Segment mit Orientation = 6 (Big-Endian-TIFF)
const tiff = Buffer.from([
  0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // MM, 42, IFD bei 8
  0x00, 0x01,                                     // 1 Eintrag
  0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, 0x06, 0x00, 0x00, // Orientation SHORT 1 = 6
  0x00, 0x00, 0x00, 0x00,                         // kein weiteres IFD
]);
const payload = Buffer.concat([Buffer.from('Exif\0\0', 'binary'), tiff]);
const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 0xff]), payload]);
fs.writeFileSync(out, Buffer.concat([jpg.subarray(0, 2), app1, jpg.subarray(2)]));
console.log('erzeugt', out);
