/** Dokumenteigenschaften (Titel, Thema, Autor, Stichwörter) in docProps/core.xml lesen und schreiben. */
import JSZip from 'jszip';

export interface DocProps { title: string; subject: string; creator: string; keywords: string; description: string; }
export const EMPTY_PROPS: DocProps = { title: '', subject: '', creator: '', keywords: '', description: '' };

const TAGS: Record<keyof DocProps, string> = { title: 'dc:title', subject: 'dc:subject', creator: 'dc:creator', keywords: 'cp:keywords', description: 'dc:description' };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

export async function readDocProps(blob: Blob | null): Promise<DocProps> {
  if (!blob) return { ...EMPTY_PROPS };
  try {
    const zip = await JSZip.loadAsync(blob);
    const xml = (await zip.file('docProps/core.xml')?.async('string')) ?? '';
    const out = { ...EMPTY_PROPS };
    for (const [k, tag] of Object.entries(TAGS) as [keyof DocProps, string][]) {
      const m = new RegExp(`<${tag}(?:\s[^>]*)?>([^<]*)</${tag}>`).exec(xml);
      out[k] = m ? unesc(m[1]) : '';
    }
    return out;
  } catch { return { ...EMPTY_PROPS }; }
}

/** Schreibt Eigenschaften in die DOCX-Datei (übrige Inhalte bleiben unverändert). */
export async function writeDocProps(blob: Blob, props: DocProps): Promise<Blob> {
  const zip = await JSZip.loadAsync(blob);
  const NS = 'xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"';
  let xml = (await zip.file('docProps/core.xml')?.async('string')) ?? `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties ${NS}></cp:coreProperties>`;
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const set = (tag: string, value: string, attrs = '') => {
    const re = new RegExp(`<${tag}(?:\s[^>]*)?(?:/>|>[^<]*</${tag}>)`);
    const el = `<${tag}${attrs}>${esc(value)}</${tag}>`;
    xml = re.test(xml) ? xml.replace(re, el) : xml.replace('</cp:coreProperties>', `${el}</cp:coreProperties>`);
  };
  for (const [k, tag] of Object.entries(TAGS) as [keyof DocProps, string][]) if (props[k] || new RegExp(`<${tag}[\s>/]`).test(xml)) set(tag, props[k]);
  set('dcterms:modified', now, ' xsi:type="dcterms:W3CDTF"');
  zip.file('docProps/core.xml', xml);
  if (!zip.file('docProps/core.xml')) return blob;
  return zip.generateAsync({ type: 'blob', mimeType: blob.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE' });
}
