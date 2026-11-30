/**
 * Deutscher Thesaurus (OpenThesaurus, LGPL 2.1 – siehe public/thesaurus/LICENSE-OpenThesaurus.txt), offline.
 * Datenformat: je Zeile eine Synonymgruppe, Wörter durch „;“ getrennt, Zusätze in Klammern.
 */
let index: Promise<Map<string, number[]>> | null = null;
let groups: string[][] = [];

const clean = (w: string) => w.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
const key = (w: string) => clean(w).toLocaleLowerCase('de-DE');

function load() {
  index ??= (async () => {
    const txt = await (await fetch('./thesaurus/de.txt')).text();
    const map = new Map<string, number[]>();
    groups = [];
    for (const line of txt.split('\n')) {
      if (!line || line.startsWith('#')) continue;
      const words = line.split(';').map((w) => w.trim()).filter(Boolean);
      const gi = groups.push(words) - 1;
      for (const w of words) { const k = key(w); if (!k) continue; const l = map.get(k); if (l) l.push(gi); else map.set(k, [gi]); }
    }
    return map;
  })();
  return index;
}

/** Synonymgruppen zu einem Wort (Grundform, sonst ohne Endung versuchen). */
export async function synonyms(word: string): Promise<string[][]> {
  const map = await load();
  const w = key(word);
  const candidates = [w, w.replace(/(en|e|n|s|es|er|em)$/u, ''), w.replace(/(ern|ten|test|te)$/u, '')];
  for (const c of candidates) {
    const hit = map.get(c);
    if (hit) return hit.map((gi) => groups[gi].filter((x) => key(x) !== c)).filter((g) => g.length);
  }
  return [];
}
