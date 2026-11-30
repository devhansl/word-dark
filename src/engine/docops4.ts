/**
 * Ausbaustufe 10: Listenformate, Tabellenvorlagen, Absatzrahmen/-schattierung,
 * Tabstopps, Wasserzeichen, Beschriftungen, Querverweise, Abbildungsverzeichnis, Export (Text/HTML/Markdown),
 * Dokumentvergleich.
 */
import { SuperDoc } from 'superdoc';
import type { Engine } from './engine';
import { DOCX_MIME } from './engine';
import { doc, ok, ui } from './docops';
import { selectedParagraphs, selectionTarget, TWIPS_PER_CM, PT_PER_CM } from './docops2';
import { documentFonts } from './fonts';

// ---------- Listen ----------
export type ListPreset = 'decimal' | 'decimalParenthesis' | 'lowerLetter' | 'lowerLetterParenthesis' | 'upperLetter'
  | 'upperLetterParenthesis' | 'lowerRoman' | 'upperRoman' | 'disc' | 'circle' | 'square' | 'dash';

/** Listenpunkte der Auswahl (macht Absätze bei Bedarf zuerst zur Liste). */
async function listItems(e: Engine, bullet: boolean) {
  let paras = await selectedParagraphs(e);
  const isItem = async () => {
    const all = (await doc(e).lists.list({})).items ?? [];
    return paras.map((p) => all.find((x: any) => x.address?.nodeId === p.id)).filter(Boolean);
  };
  let items = await isItem();
  if (!items.length) {
    ui(e).commands.get(bullet ? 'bullet-list' : 'numbered-list').execute();
    await new Promise((r) => setTimeout(r, 120));
    paras = await selectedParagraphs(e);
    items = await isItem();
  }
  if (!items.length) throw new Error('Kein Listenabsatz ausgewählt.');
  return items as any[];
}

export async function applyListPreset(e: Engine, preset: ListPreset) {
  const bullet = ['disc', 'circle', 'square', 'dash'].includes(preset);
  for (const it of await listItems(e, bullet)) ok(await doc(e).lists.applyPreset({ target: it.address, preset }));
}

export async function restartNumbering(e: Engine, startAt = 1) {
  const [it] = await listItems(e, false);
  ok(await doc(e).lists.restartAt({ target: it.address, startAt }));
}

/** Gliederung (mehrstufige Liste): Ebene 1 = 1., Ebene 2 = a), Ebene 3 = i. */
export async function applyOutlineList(e: Engine) {
  for (const it of await listItems(e, false)) {
    ok(await doc(e).lists.applyPreset({ target: it.address, preset: 'decimal', levels: [0] }));
    await doc(e).lists.applyPreset({ target: it.address, preset: 'lowerLetterParenthesis', levels: [1] }).catch(() => {});
    await doc(e).lists.applyPreset({ target: it.address, preset: 'lowerRoman', levels: [2] }).catch(() => {});
  }
}

// ---------- Tabellen ----------
export interface TablePreset { id: string; name: string; group: string; }

export async function listTablePresets(e: Engine): Promise<TablePreset[]> {
  const r = await doc(e).tables.listPresets({});
  return (r?.items ?? r ?? []).map((p: any) => ({ id: p.id, name: p.name, group: p.group }));
}

const tableCtx = (e: Engine) => {
  const c = ui(e).tables.getContext();
  if (!c?.tableNodeId) throw new Error('Cursor steht nicht in einer Tabelle.');
  return c;
};

export async function applyTablePreset(e: Engine, preset: string, opts: { headerRow?: boolean; bandedRows?: boolean } = {}) {
  const c = tableCtx(e);
  ok(await doc(e).tables.applyPreset({ nodeId: c.tableNodeId, preset, styleOptions: { headerRow: opts.headerRow ?? true, bandedRows: opts.bandedRows ?? true } }));
}

// ---------- Absatz: Rahmen und Schattierung ----------
export type BorderMode = 'box' | 'top' | 'bottom' | 'topBottom' | 'left' | 'none';
const SIDES: Record<BorderMode, string[]> = {
  box: ['top', 'bottom', 'left', 'right'], top: ['top'], bottom: ['bottom'], topBottom: ['top', 'bottom'], left: ['left'], none: [],
};

async function eachPara(e: Engine, fn: (t: any) => Promise<any>) {
  const paras = await selectedParagraphs(e);
  if (!paras.length) throw new Error('Kein Absatz ausgewählt.');
  for (const p of paras) {
    const t = { kind: 'block', nodeType: 'paragraph', nodeId: p.id, ...(p.story ? { story: p.story } : {}) };
    let r = await fn(t);
    if (r?.success === false) r = await fn({ ...t, nodeType: 'heading' });
    ok(r);
  }
}

export async function setParagraphBorders(e: Engine, mode: BorderMode, color = '000000', sizeEighthPt = 6) {
  await eachPara(e, async (t) => {
    for (const side of ['top', 'bottom', 'left', 'right']) { try { await doc(e).format.paragraph.clearBorder({ target: t, side }); } catch { /* kein Rahmen */ } }
    let last: any = { success: true };
    for (const side of SIDES[mode]) last = await doc(e).format.paragraph.setBorder({ target: t, side, style: 'single', color, size: sizeEighthPt, space: 4 });
    return last;
  });
}

export async function setParagraphShading(e: Engine, fill: string | null) {
  await eachPara(e, (t) => (fill ? doc(e).format.paragraph.setShading({ target: t, fill: fill.replace('#', ''), pattern: 'clear' }) : doc(e).format.paragraph.clearShading({ target: t })));
}

// ---------- Tabstopps ----------
export type TabAlign = 'left' | 'center' | 'right' | 'decimal';
export type TabLeader = 'none' | 'dot' | 'hyphen' | 'underscore';

export async function addTabStop(e: Engine, cm: number, alignment: TabAlign, leader: TabLeader) {
  const pos = Math.round(cm * TWIPS_PER_CM);
  await eachPara(e, (t) => doc(e).format.paragraph.setTabStop({ target: t, position: pos, alignment, ...(leader !== 'none' ? { leader } : {}) }));
}

export async function clearTabStops(e: Engine) {
  await eachPara(e, (t) => doc(e).format.paragraph.clearAllTabStops({ target: t }));
}

/** Tabstopps des Absatzes am Cursor (Engine liefert Punkt-Werte). */
export async function readTabStops(e: Engine): Promise<{ cm: number; alignment: string; leader?: string }[]> {
  const id = selectionTarget(e)?.start?.blockId;
  if (!id) return [];
  const r = await doc(e).getNode({ kind: 'block', nodeType: 'paragraph', nodeId: id }).catch(() => null);
  const tabs = r?.node?.paragraph?.props?.tabs ?? r?.node?.paragraph?.props?.tabStops ?? [];
  return tabs.map((t: any) => ({ cm: Math.round(((t.position ?? t.pos ?? 0) / PT_PER_CM) * 100) / 100, alignment: t.alignment ?? t.val ?? 'left', leader: t.leader }));
}

// ---------- Wasserzeichen ----------
export async function setWatermark(e: Engine, text: string | null) {
  const list = await doc(e).watermarks.list({}).catch(() => null);
  for (const w of list?.items ?? []) await doc(e).watermarks.remove({ target: w.address ?? { kind: 'watermark', watermarkId: w.id } }).catch(() => {});
  if (text) ok(await doc(e).watermarks.apply({ target: { kind: 'document' }, action: 'insert', watermark: { kind: 'text', text, color: 'BFBFBF', opacity: 0.5 } }));
}

// ---------- Beschriftungen, Querverweise, Abbildungsverzeichnis ----------
/** Beschriftung unter dem Absatz am Cursor bzw. unter dem gewählten Bild/der Tabelle. */
export async function insertCaption(e: Engine, label: 'Abbildung' | 'Tabelle' | 'Gleichung', text: string, blockId?: string) {
  const ctx = ui(e).tables.getContext?.();
  const id = blockId ?? selectionTarget(e)?.start?.blockId;
  const adjacentTo = ctx?.inTable && label === 'Tabelle'
    ? { kind: 'block', nodeType: 'table', nodeId: String(ctx.tableNodeId).replace(/^tbl:/, '') }
    : { kind: 'block', nodeType: 'paragraph', nodeId: id };
  ok(await doc(e).captions.insert({ adjacentTo, position: label === 'Tabelle' ? 'above' : 'below', label, text: text ? `: ${text}` : '' }));
}

export interface RefTarget { kind: 'heading' | 'caption'; id: string; text: string; }

export async function listRefTargets(e: Engine): Promise<RefTarget[]> {
  const heads = ((await doc(e).blocks.list({ nodeTypes: ['heading'], includeText: true })).blocks ?? [])
    .filter((b: any) => (b.text ?? '').trim()).map((b: any) => ({ kind: 'heading' as const, id: b.nodeId, text: b.text.trim() }));
  const caps = ((await doc(e).captions.list({}).catch(() => null))?.items ?? [])
    .map((c: any) => ({ kind: 'caption' as const, id: c.address?.nodeId ?? c.id,
      text: `${c.label ?? 'Abbildung'} ${c.number ?? c.sequenceNumber ?? ''}${String(c.text ?? '').replace(/^\s*:?\s*/, ': ')}`.replace(/: $/, '') }));
  return [...heads, ...caps];
}

export async function insertCrossRef(e: Engine, t: RefTarget, display: 'content' | 'pageNumber' | 'labelAndNumber' | 'aboveBelow') {
  const sel = selectionTarget(e);
  const pt = sel?.end ?? sel?.start;
  if (!pt?.blockId) throw new Error('Bitte Cursor an die Einfügestelle setzen.');
  const at = { kind: 'text', segments: [{ blockId: pt.blockId, range: { start: pt.offset ?? 0, end: pt.offset ?? 0 } }] };
  const target = t.kind === 'heading' ? { kind: 'heading', nodeId: t.id } : { kind: 'caption', nodeId: t.id };
  ok(await doc(e).crossRefs.insert({ at, target, display }));
}

export async function insertTableOfFigures(e: Engine, label = 'Abbildung') {
  const id = selectionTarget(e)?.start?.blockId;
  const at = id ? { kind: 'before', target: { kind: 'block', nodeType: 'paragraph', nodeId: id } } : undefined;
  ok(await doc(e).create.tableOfContents({ ...(at ? { at } : {}), instruction: `TOC \\h \\z \\c "${label}"` }));
}

// ---------- Export ----------
export type ExportFormat = 'txt' | 'html' | 'md';
export async function exportAs(e: Engine, format: ExportFormat): Promise<Blob> {
  if (format === 'txt') return new Blob([String(await doc(e).getText({}))], { type: 'text/plain;charset=utf-8' });
  if (format === 'md') return new Blob([String(await doc(e).getMarkdown({}))], { type: 'text/markdown;charset=utf-8' });
  const body = String(await doc(e).getHtml({}));
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Dokument</title>
<style>body{font-family:Calibri,Carlito,Arial,sans-serif;max-width:46em;margin:2em auto;line-height:1.4;padding:0 1em}table{border-collapse:collapse}td,th{border:1px solid #999;padding:.3em .5em}</style></head><body>${body}</body></html>`;
  return new Blob([html], { type: 'text/html;charset=utf-8' });
}

// ---------- Dokumentvergleich ----------
/**
 * Vergleicht das aktuelle Dokument mit einer anderen DOCX-Fassung: Unterschiede werden als
 * nachverfolgte Änderungen eingetragen (annehmen/ablehnen unter „Überprüfen“).
 */
export async function compareWith(e: Engine, other: Blob): Promise<number> {
  const stage = document.createElement('div');
  stage.id = 'compare-stage';
  stage.className = 'print-stage';
  document.body.appendChild(stage);
  let inst: SuperDoc | null = null;
  try {
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Vergleichsdokument konnte nicht geladen werden.')), 60000);
      inst = new SuperDoc({
        selector: '#compare-stage', document: new File([other], 'vergleich.docx', { type: DOCX_MIME }),
        documentMode: 'viewing', telemetry: { enabled: false }, fonts: documentFonts,
        onReady: () => { clearTimeout(t); resolve(); }, onException: ({ error }: { error: unknown }) => { clearTimeout(t); reject(error); },
      } as unknown as ConstructorParameters<typeof SuperDoc>[0]);
    });
    const snapshot = await (inst as any).activeEditor.doc.diff.capture();
    const diff = await doc(e).diff.compare({ targetSnapshot: snapshot });
    const count = diff?.summary?.total ?? diff?.changes?.length ?? diff?.operations?.length ?? 0;
    ok(await doc(e).diff.apply({ diff }, { changeMode: 'tracked' }));
    return count;
  } finally {
    try { (inst as any)?.destroy?.(); } catch { /* egal */ }
    stage.remove();
  }
}
