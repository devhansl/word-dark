/**
 * Word-Tastenkürzel, die die Engine nicht selbst behandelt.
 * (Strg+B/I/U/Z/Y, Zwischenablage und Navigation übernimmt der Editor direkt.)
 */
import type { CommandId } from 'superdoc/ui';

type Run = (id: CommandId, payload?: unknown) => void;
interface Combo { key: string; ctrl?: boolean; shift?: boolean; alt?: boolean; }
const S: [Combo, CommandId, unknown?][] = [
  [{ key: 'l' }, 'text-align', 'left'],
  [{ key: 'e' }, 'text-align', 'center'],
  [{ key: 'r' }, 'text-align', 'right'],
  [{ key: 'j' }, 'text-align', 'justify'],
  [{ key: 'l', shift: true }, 'bullet-list'],
  [{ key: 'm' }, 'indent-increase'],
  [{ key: 'm', shift: true }, 'indent-decrease'],
  [{ key: '1' }, 'line-height', 1],
  [{ key: '2' }, 'line-height', 2],
  [{ key: '5' }, 'line-height', 1.5],
  [{ key: '1', alt: true }, 'linked-style', 'Heading1'],
  [{ key: '2', alt: true }, 'linked-style', 'Heading2'],
  [{ key: '3', alt: true }, 'linked-style', 'Heading3'],
  [{ key: 'n', shift: true }, 'linked-style', 'Normal'],
  [{ key: '>', shift: true }, 'grow-font'],
  [{ key: '<', shift: true }, 'shrink-font'],
  [{ key: '<' }, 'shrink-font'],
  [{ key: ']' }, 'grow-font'],
  [{ key: '[' }, 'shrink-font'],
  [{ key: ' ' }, 'clear-formatting'],
];

/** Liefert true, wenn das Ereignis ein Editor-Kürzel war und ausgeführt wurde. */
export function handleEditorShortcut(e: KeyboardEvent, run: Run): boolean {
  if (!(e.ctrlKey || e.metaKey)) return false;
  const target = e.target as HTMLElement | null;
  // Nur im Dokument, nicht in Eingabefeldern der Oberfläche.
  if (target && !target.closest('.sd-host') && target !== document.body) return false;
  // Ziffern über `code`, damit Strg+Alt+1 auch mit deutschem Layout (AltGr) erkannt wird.
  const digit = /^Digit(\d)$/.exec(e.code)?.[1];
  const key = digit ?? e.key.toLowerCase();
  for (const [c, id, payload] of S) {
    if (c.key === key && !!c.shift === e.shiftKey && !!c.alt === e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      run(id, payload);
      return true;
    }
  }
  return false;
}
