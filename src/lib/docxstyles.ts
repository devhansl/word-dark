/**
 * Liest Absatz-Formatvorlagen direkt aus der DOCX-Datei (word/styles.xml), weil die Engine
 * Vorlagenwerte nicht bereitstellt. Liefert die wirksamen Einzüge/Abstände einer Vorlage
 * (Vererbungskette basedOn + Dokument-Standardwerte), Einheiten: Twips (1/20 pt).
 */
export interface StyleSpacing { before?: number; after?: number; line?: number; lineRule?: string; left?: number; right?: number; firstLine?: number; hanging?: number; }

let parsed: { styles: Map<string, Element>; defaults: StyleSpacing } | null = null;

/** Minimaler ZIP-Leser: liest eine Datei per zentralem Verzeichnis, entpackt mit DecompressionStream. */
async function readZipEntry(blob: Blob, name: string): Promise<string | null> {
  const buf = new DataView(await blob.arrayBuffer());
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (buf.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return null;
  let p = buf.getUint32(eocd + 16, true);
  const count = buf.getUint16(eocd + 10, true);
  const dec = new TextDecoder();
  for (let k = 0; k < count; k++) {
    const method = buf.getUint16(p + 10, true), size = buf.getUint32(p + 20, true);
    const nLen = buf.getUint16(p + 28, true), xLen = buf.getUint16(p + 30, true), cLen = buf.getUint16(p + 32, true);
    const local = buf.getUint32(p + 42, true);
    const fname = dec.decode(new Uint8Array(buf.buffer, p + 46, nLen));
    if (fname === name) {
      const lnLen = buf.getUint16(local + 26, true), lxLen = buf.getUint16(local + 28, true);
      const data = new Uint8Array(buf.buffer, local + 30 + lnLen + lxLen, size);
      if (method === 0) return dec.decode(data);
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return await new Response(stream).text();
    }
    p += 46 + nLen + xLen + cLen;
  }
  return null;
}

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const attr = (el: Element | null | undefined, n: string) => { const v = el?.getAttributeNS(W, n) ?? el?.getAttribute(`w:${n}`); return v == null || v === '' ? undefined : v; };
const num = (v: string | undefined) => (v == null ? undefined : Number(v));

function readPPr(pPr: Element | null | undefined): StyleSpacing {
  if (!pPr) return {};
  const sp = pPr.getElementsByTagNameNS(W, 'spacing')[0], ind = pPr.getElementsByTagNameNS(W, 'ind')[0];
  return {
    before: num(attr(sp, 'before')), after: num(attr(sp, 'after')), line: num(attr(sp, 'line')), lineRule: attr(sp, 'lineRule'),
    left: num(attr(ind, 'left') ?? attr(ind, 'start')), right: num(attr(ind, 'right') ?? attr(ind, 'end')),
    firstLine: num(attr(ind, 'firstLine')), hanging: num(attr(ind, 'hanging')),
  };
}

/** Quelle setzen (die beim Öffnen geladene DOCX-Datei). */
export async function setStyleSource(blob: Blob | null) {
  parsed = null;
  if (!blob) return;
  try {
    const xml = await readZipEntry(blob, 'word/styles.xml');
    if (!xml) return;
    const d = new DOMParser().parseFromString(xml, 'application/xml');
    const styles = new Map<string, Element>();
    for (const s of Array.from(d.getElementsByTagNameNS(W, 'style'))) if (attr(s, 'type') === 'paragraph') styles.set(attr(s, 'styleId')!, s);
    const def = d.getElementsByTagNameNS(W, 'pPrDefault')[0];
    parsed = { styles, defaults: readPPr(def?.getElementsByTagNameNS(W, 'pPr')[0]) };
  } catch (e) { console.warn('Formatvorlagen nicht lesbar', e); }
}

/** Wirksame Absatzwerte einer Vorlage (inkl. Vererbung und Standardwerte). */
export function styleSpacing(styleId: string | undefined): StyleSpacing {
  if (!parsed) return {};
  const chain: StyleSpacing[] = [];
  const defaultStyle = [...parsed.styles.values()].find((s) => attr(s, 'default') === '1');
  let id: string | undefined = styleId ?? attr(defaultStyle, 'styleId');
  for (let guard = 0; id && guard < 20; guard++) {
    const s = parsed.styles.get(id);
    if (!s) break;
    chain.push(readPPr(s.getElementsByTagNameNS(W, 'pPr')[0]));
    id = attr(s.getElementsByTagNameNS(W, 'basedOn')[0], 'val');
  }
  const out: StyleSpacing = { ...parsed.defaults };
  for (const c of chain.reverse()) for (const [k, v] of Object.entries(c)) if (v !== undefined) (out as any)[k] = v;
  return out;
}
