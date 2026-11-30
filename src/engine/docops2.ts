/**
 * Erweiterte Dokumentoperationen: metrische Seiteneinrichtung, Absatzformat, Seitenzahlen mit Gesamtzahl,
 * Text an der Cursorposition, Bilder frei positionieren. Einheiten der API: Seiten = Zoll, Absätze = Twips, Bilder = Pixel.
 */
import type { Engine } from './engine';
import { prepareImage } from '../lib/image';
import { styleSpacing } from '../lib/docxstyles';
import {
  CM_PER_INCH, currentSections, doc, listSections, ok, removePageNumbers, setImageWrap, setPageNumbers, target, ui,
} from './docops';

export const TWIPS_PER_CM = 566.929;
export const PT_PER_CM = 28.3465;

/** Aktuelle Auswahl als Ziel für die Document-API. */
export function selectionTarget(e: Engine): any {
  return ui(e).selection.getSnapshot().selectionTarget ?? null;
}

/** Alle Absätze der aktuellen Auswahl. */
export async function selectedParagraphs(e: Engine): Promise<{ id: string; story?: unknown }[]> {
  const sel = selectionTarget(e);
  const a = sel?.start?.blockId, b = sel?.end?.blockId;
  if (!a) return [];
  const story = sel.story?.storyType && sel.story.storyType !== 'body' ? sel.story : undefined;
  if (!b || a === b) return [{ id: a, story }];
  const all = (await doc(e).blocks.list(story ? { in: story } : {})).blocks ?? [];
  const i = all.findIndex((x: any) => x.nodeId === a), j = all.findIndex((x: any) => x.nodeId === b);
  if (i < 0 || j < 0) return [{ id: a, story }];
  return all.slice(Math.min(i, j), Math.max(i, j) + 1)
    .filter((x: any) => ['paragraph', 'heading', 'listItem'].includes(x.nodeType))
    .map((x: any) => ({ id: x.nodeId, story }));
}

const paraTarget = (p: { id: string; story?: unknown }, nodeType = 'paragraph') =>
  ({ kind: 'block', nodeType, nodeId: p.id, ...(p.story ? { story: p.story } : {}) });

async function eachParagraph(e: Engine, fn: (t: any) => Promise<any>) {
  const paras = await selectedParagraphs(e);
  if (!paras.length) throw new Error('Kein Absatz ausgewählt.');
  for (const p of paras) {
    let r = await fn(paraTarget(p));
    if (r?.success === false) r = await fn(paraTarget(p, 'heading'));
    ok(r);
  }
}

export interface ParagraphFormat {
  /** Einzüge in cm */
  left?: number; right?: number; firstLine?: number; hanging?: number;
  /** Abstände vor/nach in pt */
  before?: number; after?: number;
  /** Zeilenabstand: Faktor (auto) oder pt (exact/atLeast) */
  line?: number; lineRule?: 'auto' | 'exact' | 'atLeast';
}

export async function setParagraphFormat(e: Engine, f: ParagraphFormat) {
  const ind: Record<string, number> = {};
  for (const k of ['left', 'right', 'firstLine', 'hanging'] as const) if (f[k] != null && !Number.isNaN(f[k])) ind[k] = Math.round(f[k]! * TWIPS_PER_CM);
  const sp: Record<string, unknown> = {};
  if (f.before != null && !Number.isNaN(f.before)) sp.before = Math.round(f.before * 20);
  if (f.after != null && !Number.isNaN(f.after)) sp.after = Math.round(f.after * 20);
  if (f.line != null && !Number.isNaN(f.line)) {
    sp.lineRule = f.lineRule ?? 'auto';
    sp.line = sp.lineRule === 'auto' ? Math.round(f.line * 240) : Math.round(f.line * 20);
  }
  if (Object.keys(ind).length) await eachParagraph(e, (t) => doc(e).format.paragraph.setIndentation({ target: t, ...ind }));
  if (Object.keys(sp).length) await eachParagraph(e, (t) => doc(e).format.paragraph.setSpacing({ target: t, ...sp }));
}

/**
 * Liest die wirksamen Einzüge/Abstände des Absatzes am Cursor:
 * direkte Werte (Engine, Punkt) haben Vorrang vor der Formatvorlage (styles.xml, Twips).
 */
export async function readParagraphFormat(e: Engine): Promise<ParagraphFormat> {
  try {
    const id = selectionTarget(e)?.start?.blockId;
    if (!id) return {};
    let r = await doc(e).getNode({ kind: 'block', nodeType: 'paragraph', nodeId: id }).catch(() => null);
    if (!r?.node) r = await doc(e).getNode({ kind: 'block', nodeType: 'heading', nodeId: id }).catch(() => null);
    const props = r?.node?.paragraph?.props ?? r?.node?.heading?.props ?? {};
    const info = (await doc(e).blocks.list({ nodeIds: [id] }).catch(() => null))?.blocks?.[0];
    const st = styleSpacing(props.styleId ?? info?.styleId);
    const ind = props.indent ?? props.indentation ?? {}, sp = props.spacing ?? {};
    const r2 = (v: number) => Math.round(v * 100) / 100;
    // direkt: Punkt; Vorlage: Twips
    const cm = (direct: unknown, twips: number | undefined) =>
      typeof direct === 'number' ? r2(direct / PT_PER_CM) : twips != null ? r2(twips / TWIPS_PER_CM) : undefined;
    const pt = (direct: unknown, twips: number | undefined) =>
      typeof direct === 'number' ? Math.round(direct * 10) / 10 : twips != null ? Math.round(twips / 2) / 10 : undefined;
    const rule = sp.lineRule ?? st.lineRule ?? 'auto';
    let line: number | undefined;
    if (typeof sp.line === 'number') line = rule === 'auto' ? (sp.line > 10 ? sp.line / 240 : sp.line) : sp.line;
    else if (st.line != null) line = rule === 'auto' ? st.line / 240 : st.line / 20;
    return {
      left: cm(ind.left, st.left), right: cm(ind.right, st.right), firstLine: cm(ind.firstLine, st.firstLine), hanging: cm(ind.hanging, st.hanging),
      before: pt(sp.before, st.before), after: pt(sp.after, st.after), lineRule: rule, line,
    };
  } catch { return {}; }
}

/** Fügt Text an der Cursorposition ein (ersetzt eine Markierung). */
export async function insertTextAtCursor(e: Engine, value: string) {
  const t = selectionTarget(e);
  ok(await doc(e).insert(t ? { value, target: t } : { value }));
}

// ---------- Seite einrichten (metrisch) ----------
export interface PageSetupCm {
  width: number; height: number; orientation: 'portrait' | 'landscape';
  top: number; bottom: number; left: number; right: number; header: number; footer: number;
}

export async function readPageSetup(e: Engine): Promise<PageSetupCm> {
  const [s] = await currentSections(e);
  const r = await doc(e).sections.list({});
  const raw = (r.items ?? []).find((x: any) => x.address.sectionId === s.id) ?? {};
  const c = (v: number | undefined, d: number) => Math.round((v ?? d) * CM_PER_INCH * 100) / 100;
  return {
    width: c(s.width, 8.268), height: c(s.height, 11.693), orientation: s.orientation,
    top: c(s.margins.top, 1), bottom: c(s.margins.bottom, 1), left: c(s.margins.left, 1), right: c(s.margins.right, 1),
    header: c(raw.headerFooterMargins?.header, 0.49), footer: c(raw.headerFooterMargins?.footer, 0.49),
  };
}

export async function applyPageSetup(e: Engine, p: PageSetupCm, allSections = false) {
  const secs = allSections ? await listSections(e) : await currentSections(e);
  const inch = (cm: number) => cm / CM_PER_INCH;
  for (const s of secs) {
    ok(await doc(e).sections.setPageSetup({ target: target(s.id), width: inch(p.width), height: inch(p.height), orientation: p.orientation }));
    ok(await doc(e).sections.setPageMargins({ target: target(s.id), top: inch(p.top), bottom: inch(p.bottom), left: inch(p.left), right: inch(p.right) }));
    ok(await doc(e).sections.setHeaderFooterMargins({ target: target(s.id), header: inch(p.header), footer: inch(p.footer) }));
  }
}

/** Papierformate in cm (Hochformat). */
export const PAPER_CM: [string, number, number][] = [
  ['DIN A4', 21, 29.7], ['DIN A5', 14.8, 21], ['DIN A3', 29.7, 42], ['DIN A6', 10.5, 14.8], ['DIN B5', 17.6, 25],
  ['DIN lang (Kuvert)', 11, 22], ['US Letter', 21.59, 27.94], ['US Legal', 21.59, 35.56],
];
export function paperName(w: number, h: number) {
  const [a, b] = [Math.min(w, h), Math.max(w, h)];
  return PAPER_CM.find(([, pw, ph]) => Math.abs(pw - a) < 0.15 && Math.abs(ph - b) < 0.15)?.[0] ?? 'Benutzerdefiniert';
}

// ---------- Seitenzahlen mit Gesamtzahl ----------
export type PageNumberStyle = 'x' | 'seite-x' | 'seite-x-von-y' | 'x-von-y' | 'x/y';
// Text mit Feldpositionen (Felder werden von hinten nach vorne eingefügt)
const PN: Record<Exclude<PageNumberStyle, 'x'>, { text: string; fields: ['PAGE' | 'NUMPAGES', number][] }> = {
  'seite-x': { text: 'Seite ', fields: [['PAGE', 6]] },
  'seite-x-von-y': { text: 'Seite  von ', fields: [['NUMPAGES', 11], ['PAGE', 6]] },
  'x-von-y': { text: ' von ', fields: [['NUMPAGES', 5], ['PAGE', 0]] },
  'x/y': { text: ' / ', fields: [['NUMPAGES', 3], ['PAGE', 0]] },
};

export async function insertPageNumbers(e: Engine, kind: 'header' | 'footer', alignment: 'left' | 'center' | 'right', style: PageNumberStyle) {
  if (style === 'x') return setPageNumbers(e, kind, alignment);
  const { text, fields } = PN[style];
  await removePageNumbers(e).catch(() => {});
  const [s] = await listSections(e);
  const slot = { kind: 'story', storyType: 'headerFooterSlot', section: target(s.id), headerFooterKind: kind, variant: 'default' };
  const p = ok(await doc(e).create.paragraph({ in: slot, text, at: { kind: 'documentEnd' } }));
  const story = p.paragraph.story, blockId = p.paragraph.nodeId;
  for (const [instruction, offset] of fields) {
    ok(await doc(e).fields.insert({ at: { kind: 'text', segments: [{ blockId, range: { start: offset, end: offset } }], story }, instruction, mode: 'raw' }));
  }
  ok(await doc(e).format.paragraph.setAlignment({ target: { kind: 'block', nodeType: 'paragraph', nodeId: blockId, story }, alignment }));
}

// ---------- Bilder ----------
const listImages = async (e: Engine) => ((await doc(e).images.list({})).items ?? []) as any[];

export async function getImage(e: Engine, imageId: string): Promise<any> {
  return (await doc(e).images.get({ imageId }))?.properties ?? {};
}

/** Fügt ein Bild ein und stellt es frei (eigene Zeile „Oben und unten“, zentriert). */
export async function insertImageFree(e: Engine, original: File): Promise<string | null> {
  const file = await prepareImage(original); // EXIF-Drehung übernehmen, große Fotos verkleinern
  const before = new Set((await listImages(e)).map((i) => i.sdImageId));
  const r = ui(e).commands.get('image').execute({ src: file });
  if (r === false || r?.ok === false) throw new Error('Bild konnte nicht eingefügt werden (nur PNG, JPEG, GIF).');
  let added: any;
  for (let i = 0; i < 50 && !added; i++) {
    await new Promise((res) => setTimeout(res, 100));
    added = (await listImages(e)).find((x) => !before.has(x.sdImageId));
  }
  if (!added) return null;
  await setImageWrap(e, added.sdImageId, 'TopAndBottom');
  // am Absatz der Einfügestelle verankern, waagerecht zentriert
  ok(await doc(e).images.setPosition({
    imageId: added.sdImageId,
    position: { hRelativeFrom: 'margin', alignH: 'center', vRelativeFrom: 'paragraph', marginOffset: { top: 0 } },
  }));
  return added.sdImageId;
}

export async function alignImage(e: Engine, imageId: string, alignH: 'left' | 'center' | 'right') {
  const p = await getImage(e, imageId);
  if (p.placement !== 'floating') await setImageWrap(e, imageId, 'TopAndBottom');
  ok(await doc(e).images.setPosition({ imageId, position: { hRelativeFrom: 'margin', alignH } }));
}

/** Verschiebt ein Bild um dx/dy Pixel (Dokumentmaßstab); Inline-Bilder werden dabei freigestellt. */
export async function moveImageBy(e: Engine, imageId: string, dx: number, dy: number) {
  let p = await getImage(e, imageId);
  if (p.placement !== 'floating') { await setImageWrap(e, imageId, 'TopAndBottom'); p = await getImage(e, imageId); }
  const off = p.marginOffset ?? {};
  const hRel = p.anchorData?.alignH ? 'margin' : (p.anchorData?.hRelativeFrom ?? 'column');
  ok(await doc(e).images.setPosition({
    imageId,
    position: {
      hRelativeFrom: hRel, vRelativeFrom: p.anchorData?.vRelativeFrom ?? 'paragraph',
      marginOffset: { horizontal: Math.round((off.horizontal ?? 0) + dx), top: Math.round((off.top ?? 0) + dy) },
    },
  }));
}

export async function imageWidthCm(e: Engine, imageId: string) {
  const p = await getImage(e, imageId);
  const w = p.size?.width ?? 0;
  const pt = p.size?.unit === 'pt' ? w : w * (72 / 96);
  return Math.round((pt / PT_PER_CM) * 10) / 10;
}

/** Setzt die Bildbreite in cm (Seitenverhältnis bleibt erhalten). */
export async function setImageWidthCm(e: Engine, imageId: string, widthCm: number) {
  const p = await getImage(e, imageId);
  const w = p.size?.width ?? 1, h = p.size?.height ?? 1;
  const pt = widthCm * PT_PER_CM;
  const v = p.size?.unit === 'pt' ? pt : pt * (96 / 72);
  ok(await doc(e).images.setSize({ imageId, size: { width: Math.round(v), height: Math.round(v * (h / w)), unit: p.size?.unit ?? 'px' } }));
}

/** API-ID eines Bildes über seine Darstellungs-ID (bleibt nach Neuzeichnen gültig). */
export async function imageIdFromDomId(e: Engine, domId: string): Promise<string | null> {
  const hit = (await listImages(e)).find((i) => i.sdImageId === domId || String(i.sdImageId).startsWith(`img:${domId}:`));
  return hit?.sdImageId ?? null;
}
