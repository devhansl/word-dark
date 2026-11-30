/**
 * Adapter-Schicht zur DOCX-Engine (SuperDoc).
 * Nur diese Datei kennt die SuperDoc-Konfiguration; der Rest der App nutzt die
 * Funktionen hier bzw. die React-Hooks aus `superdoc/ui/react`.
 */
import { SuperDoc } from 'superdoc';
import 'superdoc/style.css';
import { superdocFonts } from '@superdoc/fonts';
import type { CommandId } from 'superdoc/ui';
import { germanSpellProvider, userWords } from './spell';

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
  /** Deutsche Rechtschreibprüfung (lokal). */
  spellcheck?: boolean;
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
    proofing: o.spellcheck ? {
      enabled: true,
      provider: germanSpellProvider,
      defaultLanguage: 'de-DE',
      debounceMs: 800,
      visibleFirst: true,
      ignoredWords: userWords(),
      onProofingError: (err: unknown) => console.warn('Rechtschreibprüfung', err),
    } : { enabled: false },
    ui: { contextMenu: { menuProvider: (_ctx: unknown, sections: readonly MenuSection[]) => translateMenu(sections) } },
    onReady: ({ superdoc }: { superdoc: Engine }) => o.onReady(superdoc),
    onException: ({ error }: { error: unknown }) => o.onError(error),
    onContentError: ({ error }: { error: unknown }) => o.onError(error),
    onEditorUpdate: () => o.onUpdate?.(),
    onPaginationUpdate: (e: { totalPages?: number; pageCount?: number }) => {
      const n = e?.totalPages ?? e?.pageCount;
      if (typeof n === 'number') o.onPageCount?.(n);
    },
  } as unknown as ConstructorParameters<typeof SuperDoc>[0]);
}

// ---------- Kontextmenü auf Deutsch ----------
interface MenuItem { id: string; label: string; shortcut?: string; [k: string]: unknown }
interface MenuSection { id: string; items: readonly MenuItem[] }
const DE_MENU: Record<string, string> = {
  Cut: 'Ausschneiden', Copy: 'Kopieren', Paste: 'Einfügen', 'Keep Source Formatting': 'Einfügen (Ursprungsformat beibehalten)',
  'Match Destination Formatting': 'Einfügen (Zielformat übernehmen)', 'Keep Text Only': 'Einfügen (nur Text)',
  Undo: 'Rückgängig', Redo: 'Wiederholen', Ignore: 'Ignorieren', 'Ignore All': 'Alle ignorieren', 'Add to Dictionary': 'Zum Wörterbuch hinzufügen',
  'Create bookmark': 'Textmarke erstellen', 'Insert cross-reference': 'Querverweis einfügen', 'Insert link': 'Link einfügen', 'Edit link': 'Link bearbeiten',
  'Remove link': 'Link entfernen', 'Open link': 'Link öffnen', 'Copy link': 'Link kopieren', 'Insert table': 'Tabelle einfügen', 'Insert image': 'Bild einfügen',
  'Insert row above': 'Zeile oberhalb einfügen', 'Insert row below': 'Zeile unterhalb einfügen', 'Insert column left': 'Spalte links einfügen',
  'Insert column right': 'Spalte rechts einfügen', 'Delete row': 'Zeile löschen', 'Delete column': 'Spalte löschen', 'Delete table': 'Tabelle löschen',
  'Merge cells': 'Zellen verbinden', 'Split cell': 'Zelle teilen', 'Table properties': 'Tabelleneigenschaften', 'Image properties': 'Bildeigenschaften',
  Delete: 'Löschen', Edit: 'Bearbeiten', 'Add comment': 'Kommentar einfügen', 'Accept change': 'Änderung annehmen', 'Reject change': 'Änderung ablehnen',
  'Select all': 'Alles auswählen', 'Clear formatting': 'Formatierung löschen', 'Paragraph': 'Absatz', 'Font': 'Schriftart',
  'Insert footnote': 'Fußnote einfügen', 'Insert text': 'Text einfügen', 'Edit table': 'Tabelle bearbeiten',
  'Table Properties…': 'Tabelleneigenschaften …', 'Table Properties': 'Tabelleneigenschaften', 'Cell background': 'Zellhintergrund',
  'Update field': 'Feld aktualisieren', 'Update table of contents': 'Inhaltsverzeichnis aktualisieren', 'Edit header': 'Kopfzeile bearbeiten', 'Edit footer': 'Fußzeile bearbeiten',
};
DE_MENU['Loading suggestions…'] = 'Vorschläge werden geladen …';
function translateMenu(sections: readonly MenuSection[]): MenuSection[] {
  return sections.map((s) => {
    // Rechtschreibvorschläge sind Wörter und bleiben unverändert; nur Aktionen (Ignorieren …) übersetzen.
    const proofing = /proof|spell|suggest/i.test(s.id);
    return {
      ...s,
      items: s.items.map((i) => (proofing && !/ignore|dictionary|loading/i.test(i.id) ? i : {
        ...i,
        label: DE_MENU[i.label] ?? i.label,
        shortcut: i.shortcut?.replace(/\b(Mod|Ctrl|Control)\b/g, 'Strg').replace(/\bShift\b/g, 'Umschalt'),
      })),
    };
  });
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
