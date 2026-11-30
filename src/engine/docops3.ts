/** Zusatzfunktionen: Wortzählung, Hoch-/Tiefstellen, Groß-/Kleinschreibung, Fußnoten, Kommentare, Änderungsverfolgung. */
import type { Engine } from './engine';
import { doc, ok, ui } from './docops';
import { selectionTarget } from './docops2';

export interface Counts { words: number; chars: number; charsNoSpaces: number; paragraphs: number; }

export async function countText(e: Engine): Promise<Counts> {
  const text: string = String(await doc(e).getText({}) ?? '');
  return {
    words: (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’.,-]*/gu) ?? []).length,
    chars: text.replace(/\n/g, '').length,
    charsNoSpaces: text.replace(/\s/g, '').length,
    paragraphs: text.split(/\n+/).filter((p) => p.trim()).length,
  };
}

/** Hoch-/Tiefstellen umschalten. */
export async function toggleVertAlign(e: Engine, mode: 'superscript' | 'subscript') {
  const target = selectionTarget(e);
  if (!target) throw new Error('Nichts ausgewählt.');
  const r = await doc(e).format.readSelection({ target });
  const cur = r?.properties?.vertAlign?.value;
  ok(await doc(e).format.apply({ target, inline: { vertAlign: cur === mode ? 'baseline' : mode } }));
}

/** Hoch-/Tiefstellung der aktuellen Auswahl ('superscript' | 'subscript' | null). */
export async function readVertAlign(e: Engine): Promise<string | null> {
  const target = selectionTarget(e);
  if (!target) return null;
  const r = await doc(e).format.readSelection({ target }).catch(() => null);
  const v = r?.properties?.vertAlign;
  return v && (v.state === undefined || v.state === 'uniform') && (v.value === 'superscript' || v.value === 'subscript') ? v.value : null;
}

export type CaseMode = 'upper' | 'lower' | 'sentence' | 'title' | 'toggle';

export function changeCaseText(t: string, mode: CaseMode) {
  switch (mode) {
    case 'upper': return t.toLocaleUpperCase('de-DE');
    case 'lower': return t.toLocaleLowerCase('de-DE');
    case 'sentence': return t.toLocaleLowerCase('de-DE').replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase('de-DE'));
    case 'title': return t.toLocaleLowerCase('de-DE').replace(/(^|[\s\-–(„"])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase('de-DE'));
    case 'toggle': return [...t].map((c) => (c === c.toLocaleUpperCase('de-DE') ? c.toLocaleLowerCase('de-DE') : c.toLocaleUpperCase('de-DE'))).join('');
  }
}

/** Groß-/Kleinschreibung der Markierung ändern (Markierung bleibt erhalten). */
export async function changeCase(e: Engine, mode: CaseMode) {
  const snap = ui(e).selection.getSnapshot();
  const target = snap.selectionTarget, text: string = snap.quotedText ?? '';
  if (!target || snap.empty || !text) throw new Error('Bitte zuerst Text markieren.');
  const next = changeCaseText(text, mode);
  if (next !== text) ok(await doc(e).replace({ target, text: next }));
}

/** Fußnote bzw. Endnote an der Cursorposition. */
export async function insertNote(e: Engine, type: 'footnote' | 'endnote', content: string) {
  const t = selectionTarget(e);
  const pt = t?.end ?? t?.start;
  const at = pt?.blockId ? { kind: 'text', segments: [{ blockId: pt.blockId, range: { start: pt.offset ?? 0, end: pt.offset ?? 0 } }] } : undefined;
  ok(await doc(e).footnotes.insert({ ...(at ? { at } : {}), type, content: content || ' ' }));
}

/** Kommentar zur Markierung. */
export async function addComment(e: Engine, text: string) {
  const r = await ui(e).comments.createFromSelection({ text });
  if (r && (r.ok === false || r.success === false)) {
    throw new Error(r.failure?.code === 'NO_SELECTION' || r.reason === 'NO_SELECTION' ? 'Bitte zuerst Text markieren.' : (r.failure?.message ?? 'Kommentar nicht möglich.'));
  }
}

export function isTracking(e: Engine) {
  return ui(e).commands.get('document-mode')?.getState?.().value === 'suggesting';
}
export function setTracking(e: Engine, on: boolean) {
  ui(e).commands.get('document-mode').execute(on ? 'suggesting' : 'editing');
}
