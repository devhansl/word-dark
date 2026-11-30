/**
 * Lokale Dateioperationen: Öffnen, Speichern, Überschreiben und Teilen.
 * Mit File System Access API (Chrome Desktop, Chrome Android ab 132) werden Dateien mit „Handle“ geöffnet;
 * Strg+S überschreibt dann die geöffnete Datei. Sonst: Speichern als Download.
 */
import { DOCX_MIME } from '../engine/engine';

const TYPES = [{ description: 'Word-Dokument', accept: { [DOCX_MIME]: ['.docx'] } }];
const w = () => window as any;

export const canWriteFiles = () => typeof w().showOpenFilePicker === 'function' && typeof w().showSaveFilePicker === 'function';

export interface PickedFile { file: File; handle: FileSystemFileHandle | null; }

export async function pickDocx(): Promise<PickedFile | null> {
  if (typeof w().showOpenFilePicker === 'function') {
    try {
      const [handle] = await w().showOpenFilePicker({ types: TYPES, multiple: false });
      return { file: await handle.getFile(), handle };
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null;
      console.warn('Dateiauswahl mit Schreibzugriff nicht möglich – Fallback', e);
    }
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = `.docx,${DOCX_MIME}`;
    input.onchange = () => { const f = input.files?.[0]; resolve(f ? { file: f, handle: null } : null); };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export function ensureDocxName(name: string) {
  const base = name.trim().replace(/[\\/:*?"<>|]+/g, '_') || 'Dokument';
  return /\.docx$/i.test(base) ? base : `${base}.docx`;
}

/** Schreibrecht für eine Datei sicherstellen (fragt ggf. nach – nur nach Benutzeraktion möglich). */
export async function ensureWritePermission(handle: FileSystemFileHandle): Promise<boolean> {
  const h = handle as any;
  try {
    if ((await h.queryPermission?.({ mode: 'readwrite' })) === 'granted') return true;
    return (await h.requestPermission?.({ mode: 'readwrite' })) === 'granted';
  } catch { return false; }
}

/** Überschreibt die geöffnete Datei. */
export async function writeToHandle(handle: FileSystemFileHandle, blob: Blob) {
  if (!(await ensureWritePermission(handle))) throw new Error('Kein Schreibrecht für die Datei.');
  const s = await (handle as any).createWritable();
  await s.write(blob);
  await s.close();
}

/** „Speichern unter“: Dateiauswahl (liefert neuen Handle) oder Download. */
export async function saveBlob(blob: Blob, name: string): Promise<{ result: 'picker' | 'download' | 'cancel'; handle?: FileSystemFileHandle; name?: string }> {
  if (typeof w().showSaveFilePicker === 'function') {
    try {
      const handle: FileSystemFileHandle = await w().showSaveFilePicker({ suggestedName: name, types: TYPES });
      await writeToHandle(handle, blob);
      return { result: 'picker', handle, name: handle.name };
    } catch (e) {
      if ((e as Error).name === 'AbortError') return { result: 'cancel' };
      console.warn('Speichern-Dialog nicht möglich – Download', e);
    }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return { result: 'download' };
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
