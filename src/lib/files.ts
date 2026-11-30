/** Lokale Dateioperationen: Öffnen, Speichern (Download/Dateiauswahl) und Teilen. */
import { DOCX_MIME } from '../engine/engine';

export function pickDocx(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = `.docx,${DOCX_MIME}`;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export function ensureDocxName(name: string) {
  const base = name.trim().replace(/[\\/:*?"<>|]+/g, '_') || 'Dokument';
  return /\.docx$/i.test(base) ? base : `${base}.docx`;
}

/** Speichert über die native Dateiauswahl (Desktop-Chrome) oder als Download (Android). */
export async function saveBlob(blob: Blob, name: string): Promise<'picker' | 'download' | 'cancel'> {
  const w = window as any;
  if (typeof w.showSaveFilePicker === 'function') {
    try {
      const handle = await w.showSaveFilePicker({
        suggestedName: name,
        types: [{ description: 'Word-Dokument', accept: { [DOCX_MIME]: ['.docx'] } }],
      });
      const s = await handle.createWritable();
      await s.write(blob);
      await s.close();
      return 'picker';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancel';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'download';
}

export function canShareFiles() {
  try {
    return !!navigator.canShare?.({ files: [new File([''], 'a.docx', { type: DOCX_MIME })] });
  } catch { return false; }
}

export async function shareBlob(blob: Blob, name: string) {
  const file = new File([blob], name, { type: DOCX_MIME });
  await navigator.share({ files: [file], title: name });
}
