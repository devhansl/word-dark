/**
 * Bilder vor dem Einfügen aufbereiten:
 * - EXIF-Drehung (Kamerafotos) fest in die Pixel übernehmen – Word ignoriert die EXIF-Ausrichtung,
 *   sonst erscheint das Bild dort gedreht und verzerrt.
 * - sehr große Fotos auf max. 2400 px Kantenlänge verkleinern (kleinere Dokumente, schnelleres Arbeiten).
 */
const MAX_EDGE = 2400;

/** EXIF-Ausrichtung eines JPEG (1 = normal). */
async function exifOrientation(file: Blob): Promise<number> {
  const b = new DataView(await file.slice(0, 128 * 1024).arrayBuffer());
  if (b.byteLength < 4 || b.getUint16(0) !== 0xffd8) return 1;
  let i = 2;
  while (i + 4 < b.byteLength) {
    if (b.getUint8(i) !== 0xff) return 1;
    const marker = b.getUint8(i + 1), len = b.getUint16(i + 2);
    if (marker === 0xe1 && b.getUint32(i + 4) === 0x45786966) { // "Exif"
      const t = i + 10, le = b.getUint16(t) === 0x4949;
      const ifd = t + b.getUint32(t + 4, le);
      for (let k = 0, n = b.getUint16(ifd, le); k < n; k++) {
        const e = ifd + 2 + k * 12;
        if (b.getUint16(e, le) === 0x0112) return b.getUint16(e + 8, le);
      }
      return 1;
    }
    if (marker === 0xda) return 1;
    i += 2 + len;
  }
  return 1;
}

export async function prepareImage(file: File): Promise<File> {
  const isJpeg = /jpe?g$/i.test(file.type) || /\.jpe?g$/i.test(file.name);
  const orientation = isJpeg ? await exifOrientation(file).catch(() => 1) : 1;
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { return file; }
  const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
  if (orientation === 1 && scale === 1) { bmp.close(); return file; }
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, type, 0.9));
  if (!blob) return file;
  const name = file.name.replace(/\.(jpe?g|png|gif)$/i, '') + (type === 'image/png' ? '.png' : '.jpg');
  return new File([blob], name, { type });
}
