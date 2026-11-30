/**
 * Adapter-Schicht zur DOCX-Engine (SuperDoc).
 * Nur diese Datei kennt die SuperDoc-Konfiguration; der Rest der App nutzt die
 * Funktionen hier bzw. die React-Hooks aus `superdoc/ui/react`.
 */
import { SuperDoc } from 'superdoc';
import 'superdoc/style.css';
import { superdocFonts } from '@superdoc/fonts';
import type { CommandId } from 'superdoc/ui';

export type Engine = SuperDoc;

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export interface MountOptions {
  /** Container-Element-ID (ohne #). */
  containerId: string;
  /** DOCX-Datei; `null` für ein leeres Dokument. */
  document: Blob | null;
  onReady: (engine: Engine) => void;
  onError: (error: unknown) => void;
  onUpdate?: () => void;
  onPageCount?: (pages: number) => void;
}

export function mountEditor(o: MountOptions): Engine {
  const doc = o.document && !(o.document instanceof File)
    ? new File([o.document], 'dokument.docx', { type: DOCX_MIME })
    : o.document;
  return new SuperDoc({
    selector: `#${o.containerId}`,
    document: doc ?? undefined,
    documentMode: 'editing',
    user: { name: 'Ich', email: 'lokal@word-dark' },
    telemetry: { enabled: false },
    fonts: superdocFonts,
    onReady: ({ superdoc }: { superdoc: Engine }) => o.onReady(superdoc),
    onException: ({ error }: { error: unknown }) => o.onError(error),
    onContentError: ({ error }: { error: unknown }) => o.onError(error),
    onEditorUpdate: () => o.onUpdate?.(),
    onPaginationUpdate: (e: { totalPages?: number; pageCount?: number }) => {
      const n = e?.totalPages ?? e?.pageCount;
      if (typeof n === 'number') o.onPageCount?.(n);
    },
  } as ConstructorParameters<typeof SuperDoc>[0]);
}

/** Exportiert das aktuelle Dokument als DOCX. */
export async function exportDocx(engine: Engine): Promise<Blob> {
  const out = await (engine as any).export({ triggerDownload: false });
  if (!(out instanceof Blob)) throw new Error('Export lieferte keine Datei.');
  return out.type ? out : new Blob([out], { type: DOCX_MIME });
}

/** Führt einen Befehl des UI-Controllers aus (z. B. für Tastenkürzel). Liefert false bei Ablehnung. */
export function runCommand(engine: Engine, id: CommandId, payload?: unknown): boolean {
  const r = (engine as any).ui?.commands.get(id)?.execute(payload);
  return !(r === false || (r && typeof r === 'object' && (r.ok === false || r.success === false)));
}

export function getZoom(engine: Engine | null): number {
  return (engine as any)?.ui?.zoom?.getSnapshot?.().value ?? 100;
}

export function destroyEditor(engine: Engine | null) {
  try { (engine as any)?.destroy?.(); } catch { /* bereits zerstört */ }
}
