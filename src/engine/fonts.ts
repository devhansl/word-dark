/**
 * Schriften für Dokumente (alle offline, OFL/Apache-lizenziert):
 * - maßgleiche Ersatzschriften für Word-Schriften (Paket @superdoc/fonts)
 * - zusätzliche freie Schriften (Fontsource, nur lateinischer Zeichensatz, Normal/Fett/Kursiv)
 * - Zuordnung proprietärer Schriften (z. B. Helvetica Neue) zu ähnlichen freien Schriften;
 *   der Schriftname im Dokument bleibt erhalten, Word am PC zeigt das Original.
 */
import { BUNDLED_FAMILY_NAMES, superdocFonts } from '@superdoc/fonts';

const FILES = import.meta.glob('/node_modules/@fontsource/*/files/*-latin-{400,700}-{normal,italic}.woff2', {
  query: '?url', import: 'default', eager: true,
}) as Record<string, string>;

/** Paketname → Schriftname */
const EXTRA: Record<string, string> = {
  inter: 'Inter', roboto: 'Roboto', 'open-sans': 'Open Sans', lato: 'Lato', 'source-sans-3': 'Source Sans 3',
  montserrat: 'Montserrat', 'ibm-plex-sans': 'IBM Plex Sans', 'source-serif-4': 'Source Serif 4', merriweather: 'Merriweather',
  lora: 'Lora', 'eb-garamond': 'EB Garamond', 'source-code-pro': 'Source Code Pro',
};

export const EXTRA_FAMILIES = Object.values(EXTRA);

function families() {
  const byPkg = new Map<string, { source: string; weight: number; style: string }[]>();
  for (const [path, url] of Object.entries(FILES)) {
    const m = /@fontsource\/([^/]+)\/files\/.*-latin-(\d+)-(normal|italic)\.woff2$/.exec(path);
    if (!m || !EXTRA[m[1]]) continue;
    const list = byPkg.get(m[1]) ?? [];
    list.push({ source: url, weight: Number(m[2]), style: m[3] });
    byPkg.set(m[1], list);
  }
  return [...byPkg].map(([pkg, faces]) => ({ family: EXTRA[pkg], faces }));
}

/** Proprietäre Schrift → ähnlichste mitgelieferte Schrift (für Darstellung und Maße). */
export const FONT_SUBSTITUTES: Record<string, string> = {
  'Helvetica Neue': 'Liberation Sans', 'HelveticaNeue': 'Liberation Sans', 'Helvetica Neue LT Std': 'Liberation Sans',
  'Helvetica Neue Light': 'Liberation Sans', 'Neue Haas Grotesk': 'Liberation Sans', 'Nimbus Sans': 'Liberation Sans',
  'SF Pro': 'Inter', 'SF Pro Text': 'Inter', 'SF Pro Display': 'Inter', '-apple-system': 'Inter',
  'Frutiger': 'Source Sans 3', 'Myriad Pro': 'Source Sans 3', 'Futura': 'Montserrat', 'Gotham': 'Montserrat',
  'Avenir': 'Lato', 'Avenir Next': 'Lato', 'Minion Pro': 'Source Serif 4', 'Palatino': 'Source Serif 4',
  'Palatino Linotype': 'Source Serif 4', 'Book Antiqua': 'Source Serif 4', 'Menlo': 'Source Code Pro', 'Monaco': 'Source Code Pro',
};

/** Konfiguration für die Engine (`fonts`). */
export const documentFonts = {
  ...superdocFonts,
  resolveAssetUrl: superdocFonts.resolveAssetUrl,
  families: families(),
  map: FONT_SUBSTITUTES,
};

/** Auswahlliste im Menüband: Word-Schriften mit Ersatz + freie Schriften + Helvetica Neue. */
export const FONT_MENU = [...new Set([
  'Aptos', 'Helvetica Neue',
  ...BUNDLED_FAMILY_NAMES.filter((f) => !/^(Arial MT|Courier|Times|ITC Bookman)$/.test(f)),
  ...EXTRA_FAMILIES,
])].sort((a, b) => a.localeCompare(b, 'de'));
