/**
 * Kopf-/Fußzeilen wie in Word: eine Zeile mit drei Bereichen (links | Mitte | rechts),
 * getrennt durch Tabulatoren mit zentriertem und rechtsbündigem Tabstopp.
 * Seitenzahlen stehen in genau einem Bereich des Dokuments; ein Positionswechsel verschiebt sie.
 */
import type { Engine } from './engine';
import { doc, listSections, ok, target, ui } from './docops';

export type Zone = 'left' | 'center' | 'right';
export type HFKind = 'header' | 'footer';
export type PageNumberStyle = 'x' | 'seite-x' | 'seite-x-von-y' | 'x-von-y' | 'x/y';
const ZONES: Zone[] = ['left', 'center', 'right'];

/** Bausteine einer Seitenzahl: Text oder Feld. */
const PN_PARTS: Record<PageNumberStyle, (string | 'PAGE' | 'NUMPAGES')[]> = {
  x: ['PAGE'],
  'seite-x': ['Seite ', 'PAGE'],
  'seite-x-von-y': ['Seite ', 'PAGE', ' von ', 'NUMPAGES'],
  'x-von-y': ['PAGE', ' von ', 'NUMPAGES'],
  'x/y': ['PAGE', ' / ', 'NUMPAGES'],
};
/** Ein Bereich, der nur aus einer Seitenzahl besteht (Feldergebnisse sind Ziffern). */
const PN_RE = /^\s*(Seite\s*)?\d*\s*((von|\/)\s*\d*)?\s*$/;
const isPnZone = (z: string) => /\S/.test(z) && /Seite|von|\/|\d/.test(z) && PN_RE.test(z);

const slotOf = (sectionId: string, kind: HFKind) =>
  ({ kind: 'story', storyType: 'headerFooterSlot', section: target(sectionId), headerFooterKind: kind, variant: 'default' });

interface Para { id: string; text: string; story: any }

async function paragraphs(e: Engine, sectionId: string, kind: HFKind): Promise<Para[]> {
  const slot = slotOf(sectionId, kind);
  const r = await doc(e).blocks.list({ in: slot, includeText: true }).catch(() => null);
  return (r?.blocks ?? [])
    .filter((b: any) => !String(b.nodeId).startsWith('slot:') && ['paragraph', 'heading'].includes(b.nodeType))
    .map((b: any) => ({ id: b.nodeId, text: b.text ?? '', story: b.story ?? slot }));
}

/** Story-Locator eines Kopf-/Fußzeilenabsatzes ermitteln (für Text- und Absatzoperationen). */
async function storyOf(e: Engine, sectionId: string, kind: HFKind, p: Para) {
  if (p.story?.storyType === 'headerFooterPart') return p.story;
  const r = await doc(e).blocks.list({ in: slotOf(sectionId, kind), nodeIds: [p.id] }).catch(() => null);
  return r?.blocks?.[0]?.story ?? p.story;
}

const textLen = async (e: Engine, id: string, story: any) =>
  ((await doc(e).blocks.list({ in: story, nodeIds: [id], includeText: true })).blocks?.[0]?.text ?? '').length;

const sel = (id: string, story: any, from: number, to = from) => ({
  kind: 'selection', start: { kind: 'text', blockId: id, offset: from, story }, end: { kind: 'text', blockId: id, offset: to, story }, story,
});

/**
 * Schreibt eine Bereichszeile neu: neuen Absatz anlegen (Text bis zum ersten Feld), Felder und Text
 * am Ende anfügen, alten Absatz löschen. Liefert die ID des neuen Absatzes.
 */
async function writeZoneLine(e: Engine, sectionId: string, kind: HFKind, oldId: string | null, zones: string[],
  pn: { zone: number; parts: (string | 'PAGE' | 'NUMPAGES')[] } | null): Promise<{ id: string; story: any }> {
  const pieces: (string | 'PAGE' | 'NUMPAGES')[] = [];
  zones.forEach((z, i) => {
    if (i > 0) pieces.push('	');
    if (pn && pn.zone === i) { if (z.trim()) pieces.push(z.trimEnd() + ' '); pieces.push(...pn.parts); } else if (z) pieces.push(z);
  });
  let first = '';
  while (pieces.length && pieces[0] !== 'PAGE' && pieces[0] !== 'NUMPAGES') first += pieces.shift();
  const created = ok(await doc(e).create.paragraph({ in: slotOf(sectionId, kind), text: first, at: { kind: 'documentEnd' } }));
  const id: string = created.paragraph.nodeId, story = created.paragraph.story;
  for (const piece of pieces) {
    const end = await textLen(e, id, story);
    if (piece === 'PAGE' || piece === 'NUMPAGES') {
      ok(await doc(e).fields.insert({ at: { kind: 'text', segments: [{ blockId: id, range: { start: end, end } }], story }, instruction: piece, mode: 'raw' }));
    } else {
      ok(await doc(e).insert({ value: piece, target: sel(id, story, end) }));
    }
  }
  if (oldId) await deleteParagraph(e, oldId, story);
  return { id, story };
}

/**
 * Löscht einen Kopf-/Fußzeilenabsatz samt Feldern: Felder einzeln entfernen (Liste jedes Mal neu lesen,
 * da sich Adressen verschieben), dann Text löschen, dann den leeren Absatz.
 */
async function deleteParagraph(e: Engine, id: string, story: any) {
  for (let guard = 0; guard < 20; guard++) {
    const r = await doc(e).fields.list({ in: story, limit: 500 }).catch(() => null);
    const f = (r?.items ?? []).find((x: any) => x.address?.blockId === id);
    if (!f) break;
    ok(await doc(e).fields.remove({ target: f.address, mode: 'raw' }));
  }
  const len = await textLen(e, id, story);
  if (len > 0) ok(await doc(e).delete({ target: sel(id, story, 0, len) }));
  ok(await doc(e).blocks.delete({ target: { kind: 'block', nodeType: 'paragraph', nodeId: id, story } }));
}

/** Tabstopps (Mitte, rechts) passend zur Satzspiegelbreite setzen. */
async function setZoneTabs(e: Engine, sectionId: string, id: string, story: any) {
  const s = (await listSections(e)).find((x) => x.id === sectionId);
  const twips = Math.round(((s?.width ?? 8.268) - (s?.margins.left ?? 1) - (s?.margins.right ?? 1)) * 1440);
  const t = { kind: 'block', nodeType: 'paragraph', nodeId: id, story };
  try { await doc(e).format.paragraph.clearAllTabStops?.({ target: t }); } catch { /* keine Tabstopps */ }
  ok(await doc(e).format.paragraph.setTabStop({ target: t, position: Math.round(twips / 2), alignment: 'center' }));
  ok(await doc(e).format.paragraph.setTabStop({ target: t, position: twips, alignment: 'right' }));
  try { await doc(e).format.paragraph.setAlignment({ target: t, alignment: 'left' }); } catch { /* egal */ }
}

/** Bereichszeile der Kopf-/Fußzeile holen oder anlegen. */
async function zoneLine(e: Engine, sectionId: string, kind: HFKind): Promise<{ id: string; story: any; zones: string[]; created: boolean }> {
  const paras = await paragraphs(e, sectionId, kind);
  // Nur echte Bereichszeilen (mit Tabulatoren) oder leere Absätze wiederverwenden – vorhandener Text bleibt unangetastet
  let p = paras.find((x) => x.text.includes('\t')) ?? paras.find((x) => !x.text.trim());
  let created = false;
  if (!p) {
    created = true;
    const r = ok(await doc(e).create.paragraph({ in: slotOf(sectionId, kind), text: '', at: { kind: 'documentEnd' } }));
    p = { id: r.paragraph.nodeId, text: '', story: r.paragraph.story };
  }
  const story = await storyOf(e, sectionId, kind, p);
  const parts = p.text.split('\t');
  const zones = parts.length >= 3 ? [parts[0], parts[1], parts.slice(2).join(' ')] : [parts.join(' '), '', ''];
  return { id: p.id, story, zones, created };
}

/** Entfernt alle Seitenzahlen (Felder in Kopf- und Fußzeilen und Seitenzahl-Absätze der Engine). */
export async function removeAllPageNumbers(e: Engine) {
  for (const s of await listSections(e)) await doc(e).headerFooters.pageNumbers.remove({ section: target(s.id) }).catch(() => {});
  for (const s of await listSections(e)) {
    for (const kind of ['header', 'footer'] as HFKind[]) {
      for (const p of await paragraphs(e, s.id, kind)) {
        const parts = p.text.split('\t');
        if (!parts.some((z) => isPnZone(z))) continue;
        const story = await storyOf(e, s.id, kind, p);
        const zones = parts.length >= 3 ? [parts[0], parts[1], parts.slice(2).join(' ')] : [parts.join(' '), '', ''];
        const cleaned = zones.map((z) => (isPnZone(z) ? '' : z));
        if (parts.length < 3 && isPnZone(p.text)) {
          // reiner Seitenzahl-Absatz (z. B. aus Word): Absatz löschen
          await deleteParagraph(e, p.id, story);
        } else {
          await writeZoneLine(e, s.id, kind, p.id, cleaned, null);
        }
      }
    }
  }
}

/** Seitenzahl in genau einen Bereich setzen (vorhandene Seitenzahlen werden verschoben, nicht kopiert). */
export async function placePageNumber(e: Engine, kind: HFKind, zone: Zone, style: PageNumberStyle) {
  await removeAllPageNumbers(e);
  const [s] = await listSections(e);
  const line = await zoneLine(e, s.id, kind);
  const zones = line.zones.map((z) => (isPnZone(z) ? '' : z));
  const nl = await writeZoneLine(e, s.id, kind, line.created ? null : line.id, zones, { zone: ZONES.indexOf(zone), parts: PN_PARTS[style] });
  if (line.created) await deleteParagraph(e, line.id, nl.story).catch(() => {});
  await setZoneTabs(e, s.id, nl.id, nl.story);
}

/** Kopf-/Fußzeile zum Bearbeiten öffnen; neue Zeilen erhalten die drei Bereiche. */
export async function openHeaderFooter(e: Engine, kind: HFKind) {
  const sections = await listSections(e);
  const sid = sections[0].id;
  const existing = await paragraphs(e, sid, kind);
  const zl = await zoneLine(e, sid, kind);
  let line: { id: string; story: any } = zl;
  if (!existing.some((p) => p.text.includes('\t'))) {
    // neue bzw. leere Zeile: drei Bereiche anlegen
    if (!zl.zones.join('').trim()) line = await writeZoneLine(e, sid, kind, zl.id, ['', '', ''], null);
    await setZoneTabs(e, sid, line.id, line.story);
  }
  const pt = { kind: 'text', blockId: line.id, offset: 0, story: line.story };
  await ui(e).selection.applyAndWait({ kind: 'selection', start: pt, end: pt, story: line.story });
  document.querySelector<HTMLTextAreaElement>('.sd-host textarea')?.focus();
}
