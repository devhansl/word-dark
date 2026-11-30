/**
 * Dokumentoperationen über die Document-API der Engine (Seite einrichten, Kopf-/Fußzeilen,
 * Umbrüche, Navigation, Bilder, Tabellen, Verzeichnisse). Maße der API: Zoll.
 */
import type { Engine } from './engine';

type Doc = any;
export const doc = (e: Engine): Doc => (e as any).activeEditor?.doc;
export const ui = (e: Engine): any => (e as any).ui;
export const CM_PER_INCH = 2.54;

export interface SectionInfo {
  id: string;
  margins: { top: number; right: number; bottom: number; left: number };
  width: number; height: number; orientation: 'portrait' | 'landscape';
  columns: number;
  range?: { startParagraphIndex: number; endParagraphIndex: number };
}

export async function listSections(e: Engine): Promise<SectionInfo[]> {
  const r = await doc(e).sections.list({});
  return (r.items ?? []).map((s: any) => ({
    id: s.address.sectionId,
    margins: { top: 1, right: 1, bottom: 1, left: 1, ...s.margins },
    width: s.pageSetup?.width ?? 8.27, height: s.pageSetup?.height ?? 11.69,
    orientation: s.pageSetup?.orientation ?? 'portrait',
    columns: s.columns?.count ?? 1,
    range: s.range,
  }));
}

/** Abschnitt an der Cursorposition (Fallback: alle Abschnitte). */
export async function currentSections(e: Engine): Promise<SectionInfo[]> {
  const all = await listSections(e);
  if (all.length <= 1) return all;
  try {
    const blockId = ui(e).selection.getSnapshot().selectionTarget?.start?.blockId;
    if (blockId) {
      const b = await doc(e).blocks.list({ nodeIds: [blockId] });
      const ord = b.blocks?.[0]?.ordinal;
      const hit = all.find((s) => s.range && ord >= s.range.startParagraphIndex && ord <= s.range.endParagraphIndex);
      if (hit) return [hit];
    }
  } catch { /* Fallback unten */ }
  return all;
}

export const target = (id: string) => ({ kind: 'section', sectionId: id });
export const ok = (r: any) => { if (r && r.success === false) throw new Error(r.failure?.message ?? 'Vorgang abgelehnt'); return r; };

export async function setMargins(e: Engine, m: Partial<SectionInfo['margins']>) {
  for (const s of await currentSections(e)) ok(await doc(e).sections.setPageMargins({ target: target(s.id), ...m }));
}

export async function setOrientation(e: Engine, orientation: 'portrait' | 'landscape') {
  for (const s of await currentSections(e)) {
    if (s.orientation === orientation) continue;
    const long = Math.max(s.width, s.height), short = Math.min(s.width, s.height);
    const [width, height] = orientation === 'landscape' ? [long, short] : [short, long];
    ok(await doc(e).sections.setPageSetup({ target: target(s.id), orientation, width, height }));
  }
}

export const PAPER = {
  A4: [8.268, 11.693], A5: [5.827, 8.268], A3: [11.693, 16.535], Letter: [8.5, 11], Legal: [8.5, 14],
} as const;
export type PaperName = keyof typeof PAPER;

export async function setPaper(e: Engine, name: PaperName) {
  const [w, h] = PAPER[name];
  for (const s of await currentSections(e)) {
    const land = s.orientation === 'landscape';
    ok(await doc(e).sections.setPageSetup({ target: target(s.id), width: land ? h : w, height: land ? w : h }));
  }
}

export async function setColumns(e: Engine, count: number) {
  for (const s of await currentSections(e)) ok(await doc(e).sections.setColumns({ target: target(s.id), count, gap: 0.5, equalWidth: true }));
}

/** Seitenumbruch an der Cursorposition (wie Strg+Enter). */
export function insertPageBreak() {
  const t = document.querySelector<HTMLTextAreaElement>('.sd-host textarea');
  if (!t) return;
  t.focus();
  t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }));
}

export async function insertSectionBreak(e: Engine) {
  const blockId = ui(e).selection.getSnapshot().selectionTarget?.start?.blockId;
  const at = blockId ? { kind: 'after', target: { kind: 'block', nodeType: 'paragraph', nodeId: blockId } } : { kind: 'documentEnd' };
  ok(await doc(e).create.sectionBreak({ at, breakType: 'nextPage' }));
}

/** Öffnet Kopf- bzw. Fußzeile des aktuellen Abschnitts zum Bearbeiten (legt sie bei Bedarf an). */
export async function editHeaderFooter(e: Engine, kind: 'header' | 'footer') {
  const [s] = await currentSections(e);
  const slot = { kind: 'story', storyType: 'headerFooterSlot', section: target(s.id), headerFooterKind: kind, variant: 'default' };
  const blocks = await doc(e).blocks.list({ in: slot, includeText: true });
  let para = (blocks.blocks ?? []).filter((b: any) => !String(b.nodeId).startsWith('slot:')).pop();
  let story;
  if (!para) {
    const r = ok(await doc(e).create.paragraph({ in: slot, text: '', at: { kind: 'documentEnd' } }));
    para = { nodeId: r.paragraph.nodeId, text: '' };
    story = r.paragraph.story;
  } else {
    story = para.story ?? (await doc(e).blocks.list({ in: slot })).blocks?.[0]?.story ?? slot;
  }
  const pt = { kind: 'text', blockId: para.nodeId, offset: (para.text ?? '').length, story };
  await ui(e).selection.applyAndWait({ kind: 'selection', start: pt, end: pt, story });
  document.querySelector<HTMLTextAreaElement>('.sd-host textarea')?.focus();
}

export async function setPageNumbers(e: Engine, kind: 'header' | 'footer', alignment: 'left' | 'center' | 'right') {
  for (const s of await listSections(e)) ok(await doc(e).headerFooters.pageNumbers.set({ section: target(s.id), kind, alignment }));
}

export async function removePageNumbers(e: Engine) {
  for (const s of await listSections(e)) await doc(e).headerFooters.pageNumbers.remove({ section: target(s.id) });
}

// ---------- Navigation ----------
export interface Heading { id: string; text: string; level: number; }

export async function listHeadings(e: Engine): Promise<Heading[]> {
  const r = await doc(e).blocks.list({ nodeTypes: ['heading'], includeText: true });
  return (r.blocks ?? []).filter((b: any) => (b.text ?? '').trim())
    .map((b: any) => ({ id: b.nodeId, text: b.text.trim(), level: b.headingLevel ?? 1 }));
}

export async function goToBlock(e: Engine, blockId: string) {
  const story = { kind: 'story', storyType: 'body' };
  const pt = { kind: 'text', blockId, offset: 0, story };
  await ui(e).viewport.scrollIntoView({ target: { kind: 'text', blockId, range: { start: 0, end: 0 } }, block: 'start', behavior: 'auto' });
  await ui(e).selection.applyAndWait({ kind: 'selection', start: pt, end: pt, story });
  document.querySelector<HTMLTextAreaElement>('.sd-host textarea')?.focus({ preventScroll: true });
}

// ---------- Verzeichnisse ----------
export async function updateTocs(e: Engine): Promise<number> {
  const list = await doc(e).toc.list({});
  for (const t of list.items ?? []) ok(await doc(e).toc.update({ target: t.address, mode: 'all' }));
  return (list.items ?? []).length;
}

// ---------- Bilder ----------
/** Ermittelt die API-Bild-ID zu einem angeklickten Bild-Element. */
export async function imageIdFromElement(e: Engine, el: Element): Promise<string | null> {
  const host = el.closest<HTMLElement>('[data-sd-image-id]');
  const domId = host?.dataset.sdImageId;
  if (!domId) return null;
  const list = await doc(e).images.list({});
  const hit = (list.items ?? []).find((i: any) => i.sdImageId === domId || String(i.sdImageId).startsWith(`img:${domId}:`));
  return hit?.sdImageId ?? hit?.imageId ?? null;
}

export type WrapType = 'Inline' | 'Square' | 'Tight' | 'TopAndBottom' | 'None';
export async function setImageWrap(e: Engine, imageId: string, type: WrapType) {
  const d = doc(e);
  if (type === 'Inline') ok(await d.images.convertToInline({ imageId }));
  else {
    const info = await d.images.get({ imageId });
    if (info?.properties?.inline !== false) ok(await d.images.convertToFloating({ imageId }));
    ok(await d.images.setWrapType({ imageId, type }));
  }
}
export async function scaleImage(e: Engine, imageId: string, factor: number) { ok(await doc(e).images.scale({ imageId, factor })); }
export async function deleteImage(e: Engine, imageId: string) { ok(await doc(e).images.delete({ imageId })); }

// ---------- Tabellen ----------
export async function setCellShading(e: Engine, color: string | null) {
  const ctx = ui(e).tables.getContext();
  const cells: string[] = ctx.tableSelection?.cells?.map((c: any) => c.nodeId) ?? (ctx.cellNodeId ? [ctx.cellNodeId] : []);
  for (const nodeId of cells) ok(await doc(e).tables.setShading({ nodeId, color: color?.replace('#', '') ?? null }));
}
export async function setTableBorders(e: Engine, preset: 'all' | 'box' | 'none') {
  const ctx = ui(e).tables.getContext();
  if (ctx.tableNodeId) ok(await doc(e).tables.applyBorderPreset({ nodeId: ctx.tableNodeId, preset }));
}
