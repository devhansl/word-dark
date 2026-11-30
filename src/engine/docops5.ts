/**
 * Ausbaustufe 11: Bilder bearbeiten, Tabellenwerkzeuge, Umbruchsteuerung, Kopf-/Fußzeilen- und Seitenoptionen,
 * Formatvorlagen verwalten, Links/Textmarken, Stichwort- und Literaturverzeichnis, Formularfelder,
 * Kommentare, Dokumentschutz, Fußnotenoptionen.
 */
import type { Engine } from './engine';
import { currentSections, doc, listSections, ok, target as secTarget, ui } from './docops';
import { selectedParagraphs, selectionTarget, PT_PER_CM } from './docops2';

const body = { kind: 'story', storyType: 'body' };
/** Einfügepunkt (Cursor bzw. Ende der Markierung) als TextTarget. */
function caretAt(e: Engine) {
  const sel = selectionTarget(e);
  const pt = sel?.end ?? sel?.start;
  if (!pt?.blockId) throw new Error('Bitte zuerst den Cursor in das Dokument setzen.');
  return { kind: 'text', segments: [{ blockId: pt.blockId, range: { start: pt.offset ?? 0, end: pt.offset ?? 0 } }] };
}
function markedText(e: Engine) {
  const s = ui(e).selection.getSnapshot();
  return { text: (s.quotedText ?? '').trim(), target: s.selectionTarget, empty: s.empty };
}

// ---------- Bilder ----------
export const rotateImage = async (e: Engine, imageId: string, deg: number) => {
  const p = (await doc(e).images.get({ imageId }))?.properties ?? {};
  const cur = p.transform?.rotation ?? 0;
  ok(await doc(e).images.rotate({ imageId, angle: ((cur + deg) % 360 + 360) % 360 }));
};
export const flipImage = async (e: Engine, imageId: string, axis: 'h' | 'v') => {
  const p = (await doc(e).images.get({ imageId }))?.properties ?? {};
  const t = p.transform ?? {};
  ok(await doc(e).images.flip({ imageId, ...(axis === 'h' ? { horizontal: !t.flipH } : { vertical: !t.flipV }) }));
};
/** Zuschneiden in Prozent je Seite (0–45). */
export const cropImage = async (e: Engine, imageId: string, pct: { left: number; top: number; right: number; bottom: number }) => {
  if (!pct.left && !pct.top && !pct.right && !pct.bottom) { ok(await doc(e).images.resetCrop({ imageId })); return; }
  ok(await doc(e).images.crop({ imageId, crop: pct }));
};
export const setImageAlt = async (e: Engine, imageId: string, text: string) => ok(await doc(e).images.setAltText({ imageId, description: text }));
export const getImageProps = async (e: Engine, imageId: string) => (await doc(e).images.get({ imageId }))?.properties ?? {};

// ---------- Tabellen ----------
const tctx = (e: Engine) => {
  const c = ui(e).tables.getContext();
  if (!c?.tableNodeId) throw new Error('Cursor steht nicht in einer Tabelle.');
  return c;
};
export async function sortTable(e: Engine, desc: boolean, type: 'text' | 'number' | 'date', skipHeader: boolean) {
  const c = tctx(e);
  const cells = (await doc(e).tables.getCells({ nodeId: c.tableNodeId }).catch(() => null))?.cells ?? [];
  if (cells.some((x: any) => (x.rowspan ?? 1) > 1)) throw new Error('Tabellen mit vertikal verbundenen Zellen können nicht sortiert werden.');
  ok(await doc(e).tables.sort({ nodeId: c.tableNodeId, keys: [{ columnIndex: c.columnIndex ?? 0, direction: desc ? 'descending' : 'ascending', type }], ...(skipHeader ? { skipHeaderRows: 1 } : {}) }));
}
export async function textToTable(e: Engine, delimiter: 'tab' | 'comma' | ';') {
  const sel = selectionTarget(e);
  if (!sel || ui(e).selection.getSnapshot().empty) throw new Error('Bitte zuerst die Zeilen markieren, die zur Tabelle werden sollen.');
  ok(await doc(e).tables.convertFromText({ target: sel, delimiter: delimiter === ';' ? { custom: ';' } : delimiter, inferColumns: true }));
}
export async function tableToText(e: Engine) { const c = tctx(e); ok(await doc(e).tables.convertToText({ nodeId: c.tableNodeId, delimiter: 'tab' })); }
export async function splitTable(e: Engine) { const c = tctx(e); ok(await doc(e).tables.split({ nodeId: c.tableNodeId, rowIndex: c.rowIndex ?? 0 })); }
export async function repeatHeaderRow(e: Engine, on: boolean) { const c = tctx(e); ok(await doc(e).tables.setRowOptions({ nodeId: c.tableNodeId, rowIndex: 0, repeatHeader: on })); }
export async function setRowHeightCm(e: Engine, cm: number | null) {
  const c = tctx(e);
  ok(await doc(e).tables.setRowHeight({ nodeId: c.tableNodeId, rowIndex: c.rowIndex ?? 0, heightPt: (cm ?? 0) * PT_PER_CM, rule: cm ? 'atLeast' : 'auto' }));
}
export async function setCellVAlign(e: Engine, v: 'top' | 'center' | 'bottom') {
  const c = tctx(e);
  const cells: string[] = c.tableSelection?.cells?.map((x: any) => x.nodeId) ?? (c.cellNodeId ? [c.cellNodeId] : []);
  for (const nodeId of cells) ok(await doc(e).tables.setCellProperties({ nodeId, verticalAlign: v }));
}

// ---------- Absatz: Zeilen- und Seitenumbruch ----------
export interface FlowOptions { keepNext?: boolean; keepLines?: boolean; widowControl?: boolean; pageBreakBefore?: boolean; }
export async function setFlowOptions(e: Engine, o: FlowOptions) {
  for (const p of await selectedParagraphs(e)) {
    const t = { kind: 'block', nodeType: 'paragraph', nodeId: p.id, ...(p.story ? { story: p.story } : {}) };
    const keep = { keepNext: o.keepNext, keepLines: o.keepLines, widowControl: o.widowControl };
    if (Object.values(keep).some((v) => v !== undefined)) {
      let r = await doc(e).format.paragraph.setKeepOptions({ target: t, ...keep });
      if (r?.success === false) r = await doc(e).format.paragraph.setKeepOptions({ target: { ...t, nodeType: 'heading' }, ...keep });
      ok(r);
    }
    if (o.pageBreakBefore !== undefined) {
      let r = await doc(e).format.paragraph.setFlowOptions({ target: t, pageBreakBefore: o.pageBreakBefore });
      if (r?.success === false) r = await doc(e).format.paragraph.setFlowOptions({ target: { ...t, nodeType: 'heading' }, pageBreakBefore: o.pageBreakBefore });
      ok(r);
    }
  }
}
export async function readFlowOptions(e: Engine): Promise<FlowOptions> {
  const id = selectionTarget(e)?.start?.blockId;
  if (!id) return {};
  const r = await doc(e).getNode({ kind: 'block', nodeType: 'paragraph', nodeId: id }).catch(() => null);
  const p = r?.node?.paragraph?.props ?? {};
  return { keepNext: !!(p.keepWithNext ?? p.keepNext), keepLines: !!p.keepLines, widowControl: p.widowControl !== false, pageBreakBefore: !!p.pageBreakBefore };
}

// ---------- Kopf-/Fußzeilen- und Seitenoptionen ----------
export interface SectionOptions {
  titlePage: boolean; oddEven: boolean; numberFormat: string; numberStart: number | null;
  vAlign: 'top' | 'center' | 'bottom' | 'both'; lineNumbers: boolean; lineCountBy: number; lineRestart: 'continuous' | 'newPage' | 'newSection';
  pageBorder: 'none' | 'single' | 'double' | 'thick';
}
export async function readSectionOptions(e: Engine): Promise<SectionOptions> {
  const [s] = await currentSections(e);
  const raw = ((await doc(e).sections.list({})).items ?? []).find((x: any) => x.address.sectionId === s.id) ?? {};
  const b = raw.pageBorders?.top;
  return {
    titlePage: !!raw.titlePage, oddEven: !!raw.oddEvenHeadersFooters,
    numberFormat: raw.pageNumbering?.format ?? 'decimal', numberStart: raw.pageNumbering?.start ?? null,
    vAlign: raw.verticalAlign ?? 'top', lineNumbers: !!raw.lineNumbering?.enabled, lineCountBy: raw.lineNumbering?.countBy ?? 1,
    lineRestart: raw.lineNumbering?.restart ?? 'newPage',
    pageBorder: !b ? 'none' : b.style === 'double' ? 'double' : (b.size ?? 4) >= 18 ? 'thick' : 'single',
  };
}
export async function applySectionOptions(e: Engine, o: SectionOptions, all = true) {
  const secs = all ? await listSections(e) : await currentSections(e);
  ok(await doc(e).sections.setOddEvenHeadersFooters({ enabled: o.oddEven }));
  for (const s of secs) {
    const t = secTarget(s.id);
    ok(await doc(e).sections.setTitlePage({ target: t, enabled: o.titlePage }));
    ok(await doc(e).sections.setPageNumbering({ target: t, format: o.numberFormat, start: o.numberStart }));
    ok(await doc(e).sections.setVerticalAlign({ target: t, value: o.vAlign }));
    ok(await doc(e).sections.setLineNumbering({ target: t, enabled: o.lineNumbers, countBy: o.lineCountBy, restart: o.lineRestart, distance: 0.6 * 567 }));
    if (o.pageBorder === 'none') { try { await doc(e).sections.clearPageBorders({ target: t }); } catch { /* keiner */ } }
    else {
      const spec = { style: o.pageBorder === 'double' ? 'double' : 'single', size: o.pageBorder === 'thick' ? 24 : 6, space: 24, color: '000000' };
      ok(await doc(e).sections.setPageBorders({ target: t, borders: { display: 'allPages', offsetFrom: 'page', top: spec, bottom: spec, left: spec, right: spec } }));
    }
  }
}

// ---------- Formatvorlagen ----------
export async function createStyleFromSelection(e: Engine, name: string) {
  const id = name.replace(/[^\p{L}\p{N}]/gu, '') || `Vorlage${Date.now()}`;
  const sel = selectionTarget(e);
  const r = await doc(e).format.readSelection({ target: sel });
  const p = r?.properties ?? {};
  const val = (k: string) => p[k]?.state === 'uniform' ? p[k].value : undefined;
  const run: Record<string, unknown> = {};
  if (val('bold') === true) run.bold = true;
  if (val('italic') === true) run.italic = true;
  if (val('underline')) run.underline = { val: 'single' };
  const color = val('color');
  if (typeof color === 'string' && color && color !== 'auto') run.color = { val: color.replace('#', '').toUpperCase() };
  const size = parseFloat(String(val('fontSize') ?? ''));
  if (size > 0) run.fontSize = size * 2; // Halbpunkte wie in OOXML
  const font = val('fontFamily');
  if (typeof font === 'string' && font) run.fontFamily = { ascii: font, hAnsi: font, cs: font };
  const pid = sel?.start?.blockId;
  const node = pid ? await doc(e).getNode({ kind: 'block', nodeType: 'paragraph', nodeId: pid }).catch(() => null) : null;
  const pp = node?.node?.paragraph?.props ?? {};
  const paragraph: Record<string, unknown> = {};
  const jc: Record<string, string> = { left: 'left', center: 'center', right: 'right', justify: 'both', both: 'both' };
  if (pp.alignment && jc[pp.alignment]) paragraph.justification = jc[pp.alignment];
  // Standardvorlage des Dokuments (z. B. „Standard“ in deutschen Dokumenten)
  const base = (await doc(e).styles.getCatalog({ view: 'all' }).catch(() => null))?.defaults?.paragraphStyleId ?? 'Normal';
  ok(await doc(e).styles.create({
    type: 'paragraph', id, name, basedOn: base, next: base,
    ...(Object.keys(run).length ? { run } : {}), ...(Object.keys(paragraph).length ? { paragraph } : {}),
  }));
  for (const p of await selectedParagraphs(e)) {
    const t = { kind: 'block', nodeType: 'paragraph', nodeId: p.id, ...(p.story ? { story: p.story } : {}) };
    const r = await doc(e).styles.paragraph.setStyle({ target: t, styleId: id });
    if (r?.success === false && r.failure?.code !== 'NO_OP') ok(r);
  }
  return id;
}
export async function updateStyleToSelection(e: Engine) {
  const r = ui(e).styles.updateToMatchSelection();
  if (r && (r.ok === false || r.success === false)) throw new Error(r.reason ?? r.failure?.message ?? 'Vorlage konnte nicht angepasst werden.');
}

// ---------- Links und Textmarken ----------
export interface LinkInfo { text: string; url: string; isBookmark: boolean; }
export async function insertLink(e: Engine, text: string, url: string, bookmark?: string) {
  const m = markedText(e);
  const destination = bookmark ? { anchor: bookmark } : { href: /^[a-z]+:/i.test(url) ? url : `https://${url}` };
  if (!m.empty && m.text) {
    ok(await doc(e).hyperlinks.wrap({ target: m.target, link: { destination } }));
  } else {
    const sel = selectionTarget(e);
    const pt = sel?.start;
    ok(await doc(e).hyperlinks.insert({ target: { kind: 'text', blockId: pt.blockId, range: { start: pt.offset ?? 0, end: pt.offset ?? 0 } }, text: text || url || bookmark, link: { destination } }));
  }
}
/** Link an der Cursorposition (oder in der Markierung). */
export async function linkAtCursor(e: Engine): Promise<{ address: any; text: string; href: string; anchor: string } | null> {
  const pt = selectionTarget(e)?.start;
  if (!pt?.blockId) return null;
  const list = (await doc(e).hyperlinks.list({}).catch(() => null))?.items ?? [];
  const hit = list.find((h: any) => {
    const a = h.address?.anchor;
    return a?.start?.blockId === pt.blockId && a.start.offset <= (pt.offset ?? 0) && (pt.offset ?? 0) <= a.end.offset;
  });
  return hit ? { address: hit.address, text: hit.text ?? '', href: hit.properties?.href ?? '', anchor: hit.properties?.anchor ?? '' } : null;
}
export async function editLinkAtCursor(e: Engine, url: string, bookmark?: string) {
  const l = await linkAtCursor(e);
  if (!l) throw new Error('Kein Link an der Cursorposition.');
  const patch = bookmark ? { anchor: bookmark, href: null } : { href: /^[a-z]+:/i.test(url) ? url : `https://${url}`, anchor: null };
  ok(await doc(e).hyperlinks.patch({ target: l.address, patch }));
}
export async function removeLinkAtCursor(e: Engine) {
  const l = await linkAtCursor(e);
  if (!l) throw new Error('Kein Link an der Cursorposition.');
  ok(await doc(e).hyperlinks.remove({ target: l.address, mode: 'unwrap' }));
}
export async function listBookmarks(e: Engine): Promise<string[]> {
  return ((await doc(e).bookmarks.list({}).catch(() => null))?.items ?? []).map((b: any) => b.name).filter((n: string) => n && !n.startsWith('_'));
}
export async function insertBookmark(e: Engine, name: string) {
  const clean = name.replace(/[^\p{L}\p{N}_]/gu, '_').replace(/^(\d)/, '_$1').slice(0, 40);
  if (!clean) throw new Error('Ungültiger Name.');
  ok(await doc(e).bookmarks.insert({ name: clean, at: caretAt(e) }));
  return clean;
}
export async function goToBookmark(e: Engine, name: string) {
  const r = await ui(e).bookmarks?.navigateTo?.(name);
  if (r && r.success === false) throw new Error('Textmarke nicht gefunden.');
}
export async function removeBookmark(e: Engine, name: string) {
  const b = ((await doc(e).bookmarks.list({})).items ?? []).find((x: any) => x.name === name);
  if (b) ok(await doc(e).bookmarks.remove({ target: b.address }));
}

// ---------- Stichwortverzeichnis ----------
export async function markIndexEntry(e: Engine, text?: string, sub?: string) {
  const t = text || markedText(e).text;
  if (!t) throw new Error('Bitte Begriff markieren oder eingeben.');
  ok(await doc(e).index.entries.insert({ at: caretAt(e), entry: { text: t, ...(sub ? { subEntry: sub } : {}) } }));
}
export async function insertIndex(e: Engine) {
  const id = selectionTarget(e)?.start?.blockId;
  const at = id ? { kind: 'after', target: { kind: 'block', nodeType: 'paragraph', nodeId: id } } : { kind: 'documentEnd' };
  ok(await doc(e).index.insert({ at, config: { columns: 2 } }));
}
export async function rebuildIndexes(e: Engine) {
  for (const i of (await doc(e).index.list({})).items ?? []) ok(await doc(e).index.rebuild({ target: i.address }));
}

// ---------- Literaturverzeichnis ----------
export interface SourceInput { type: string; title: string; authors: string; year: string; publisher?: string; city?: string; url?: string; }
export async function listSources(e: Engine) {
  return ((await doc(e).citations.sources.list({}).catch(() => null))?.items ?? []).map((s: any) => ({
    id: s.sourceId, tag: s.tag, title: s.fields?.title ?? s.title ?? s.tag,
    authors: (s.fields?.authors ?? []).map((a: any) => a.last).join(', '), year: s.fields?.year ?? '',
  }));
}
export async function addSource(e: Engine, s: SourceInput) {
  const authors = s.authors.split(/;|\bund\b/).map((a) => a.trim()).filter(Boolean).map((a) => {
    const [last, first] = a.includes(',') ? a.split(',').map((x) => x.trim()) : [a.split(' ').pop()!, a.split(' ').slice(0, -1).join(' ')];
    return { last, ...(first ? { first } : {}) };
  });
  const r = ok(await doc(e).citations.sources.insert({ type: s.type, fields: { title: s.title, authors, year: s.year, publisher: s.publisher, city: s.city, url: s.url } }));
  return r.source?.sourceId ?? r.sourceId;
}
export async function insertCitation(e: Engine, sourceIds: string[]) { ok(await doc(e).citations.insert({ at: caretAt(e), sourceIds })); }
export async function insertBibliography(e: Engine) {
  const id = selectionTarget(e)?.start?.blockId;
  const at = id ? { kind: 'after', target: { kind: 'block', nodeType: 'paragraph', nodeId: id } } : { kind: 'documentEnd' };
  ok(await doc(e).citations.bibliography.insert({ at }));
}

// ---------- Formularfelder ----------
export type FieldKind = 'checkbox' | 'dropDownList' | 'date' | 'text';
export async function insertFormField(e: Engine, kind: FieldKind, opts: { items?: string[]; placeholder?: string } = {}) {
  const at = selectionTarget(e);
  const content = kind === 'checkbox' ? '☐' : kind === 'date' ? 'Datum wählen' : kind === 'dropDownList' ? (opts.items?.[0] ?? 'Auswahl') : (opts.placeholder || 'Text eingeben');
  const r = ok(await doc(e).create.contentControl({ controlType: kind, kind: 'inline', content, at, alias: { checkbox: 'Kontrollkästchen', dropDownList: 'Auswahlliste', date: 'Datum', text: 'Textfeld' }[kind] }));
  const target = r.contentControl ?? r.target ?? r.control;
  if (kind === 'dropDownList' && opts.items?.length && target) {
    await doc(e).contentControls.choiceList.setItems({ target, items: opts.items.map((v) => ({ displayText: v, value: v })) }).catch((x: unknown) => console.warn('Auswahlliste', x));
  }
  if (kind === 'date' && target) {
    await doc(e).contentControls.date.setDisplayFormat({ target, format: 'dd.MM.yyyy' }).catch(() => {});
    await doc(e).contentControls.date.setDisplayLocale({ target, locale: 'de-DE' }).catch(() => {});
  }
}

// ---------- Kommentare ----------
export interface CommentItem { id: string; text: string; author: string; date: string; resolved: boolean; parentId: string | null; quote: string; }
export async function listComments(e: Engine): Promise<CommentItem[]> {
  const r = await doc(e).comments.list({ includeResolved: true }).catch(() => doc(e).comments.list({}));
  return (r?.items ?? []).map((c: any) => ({
    id: c.commentId ?? c.id, text: c.text ?? '', author: c.author?.name ?? c.creatorName ?? c.author ?? '',
    date: c.createdTime ?? c.date ?? '', resolved: c.status === 'resolved' || !!c.resolved,
    parentId: c.parentCommentId ?? c.parentId ?? null, quote: c.anchoredText ?? c.quotedText ?? '',
  }));
}
export const replyComment = async (e: Engine, parentId: string, text: string) => ok(await doc(e).comments.create({ text, parentCommentId: parentId }));
export const resolveComment = async (e: Engine, id: string, resolved: boolean) => ok(await doc(e).comments.patch({ commentId: id, status: resolved ? 'resolved' : 'active' }));
export const deleteComment = async (e: Engine, id: string) => ok(await doc(e).comments.delete({ commentId: id }));

// ---------- Dokumentschutz ----------
export type Protection = 'none' | 'readOnly' | 'comments' | 'trackedChanges' | 'forms';
export async function getProtection(e: Engine): Promise<Protection> {
  const r = await doc(e).protection.get().catch(() => null);
  return (r?.editingRestriction?.mode ?? r?.mode ?? 'none') as Protection;
}
export async function setProtection(e: Engine, mode: Protection) {
  if (mode === 'none') ok(await doc(e).protection.clearEditingRestriction());
  else ok(await doc(e).protection.setEditingRestriction({ mode }));
}

// ---------- Fußnoten-Optionen ----------
export interface NoteOptions { format: string; start: number; restart: 'continuous' | 'eachSection' | 'eachPage'; }
export async function configureNotes(e: Engine, type: 'footnote' | 'endnote', o: NoteOptions) {
  const numbering = type === 'footnote' ? { format: o.format, start: o.start, restartPolicy: o.restart } : { format: o.format, start: o.start };
  ok(await doc(e).footnotes.configure({ type, scope: { kind: 'document' }, numbering }));
}

export { body as BODY_STORY };
