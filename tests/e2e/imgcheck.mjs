// Hilfsfunktionen: Pixelmaße eingebetteter Bilder (JPEG/PNG) und EXIF-Ausrichtung lesen.
export function imageInfo(buf) {
  if (buf[0] === 0x89 && buf[1] === 0x50) return { type: 'png', w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), orientation: 1 };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2, orientation = 1, w = 0, h = 0;
    while (i < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1], len = buf.readUInt16BE(i + 2);
      if (m === 0xe1 && buf.toString('binary', i + 4, i + 8) === 'Exif') {
        const t = i + 10, le = buf.toString('binary', t, t + 2) === 'II';
        const r16 = (o) => (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o)), r32 = (o) => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
        const ifd = t + r32(t + 4);
        for (let k = 0; k < r16(ifd); k++) { const e = ifd + 2 + k * 12; if (r16(e) === 0x0112) orientation = r16(e + 8); }
      }
      if (m >= 0xc0 && m <= 0xc3) { h = buf.readUInt16BE(i + 5); w = buf.readUInt16BE(i + 7); break; }
      i += 2 + len;
    }
    return { type: 'jpeg', w, h, orientation };
  }
  return null;
}
