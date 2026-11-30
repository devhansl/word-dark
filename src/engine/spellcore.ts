/**
 * Prüflogik der Rechtschreibung (ohne Worker-/Browserbezug, auch in Node testbar).
 * Ergänzt nspell um deutsche Besonderheiten: Komposita, Bindestrichwörter, Groß-/Kleinschreibung.
 */
export interface Speller { correct(word: string): boolean; suggest(word: string): string[]; add(word: string): unknown; }
export interface Issue { segmentId: string; start: number; end: number; }

export const WORD = /[\p{L}][\p{L}\p{M}'’-]*[\p{L}]|[\p{L}]/gu;

export function createChecker(spell: Speller) {
  const cache = new Map<string, boolean>();

  const known = (w: string) => spell.correct(w)
    || (w[0] === w[0].toUpperCase() && spell.correct(w[0].toLowerCase() + w.slice(1)))
    || (w[0] !== w[0].toUpperCase() && spell.correct(w[0].toUpperCase() + w.slice(1)));

  /** Zerlegt ein Wort in bis zu 4 bekannte Teile (je ≥ 3 Buchstaben), optional mit Fugen-s. */
  function isCompound(word: string, depth: number): boolean {
    if (depth > 3 || word.length < 6) return false;
    const lower = word.toLowerCase();
    for (let i = 3; i <= word.length - 3; i++) {
      const head = word.slice(0, i);
      const rest = lower.slice(i);
      const tail = rest[0].toUpperCase() + rest.slice(1);
      const headOk = known(head) || (head.endsWith('s') && head.length > 3 && known(head.slice(0, -1)));
      if (!headOk) continue;
      if (known(tail) || isCompound(tail, depth + 1)) return true;
    }
    return false;
  }

  function correct(word: string): boolean {
    let ok = cache.get(word);
    if (ok === undefined) {
      ok = known(word)
        // Bindestrich-Komposita (z. B. „PDF-Export“): Teile einzeln prüfen
        || (word.includes('-') && word.split('-').every((p) => !p || p.length < 2 || skip(p) || correct(p)))
        // Zusammengesetzte Wörter („Straßen|bahn“): nspell kennt keine deutsche Komposition
        || (!word.includes('-') && isCompound(word, 0));
      if (cache.size > 50000) cache.clear();
      cache.set(word, ok);
    }
    return ok;
  }

  /** Abkürzungen, Zahlen und Einzelbuchstaben nicht prüfen. */
  function skip(word: string) {
    return word.length < 2 || /\d/.test(word) || /^[\p{Lu}]{2,}s?$/u.test(word);
  }

  function check(segments: { id: string; text: string }[]): Issue[] {
    const issues: Issue[] = [];
    for (const seg of segments) {
      for (const w of seg.text.matchAll(WORD)) {
        const word = w[0].replace(/^['’-]+|['’-]+$/g, '');
        if (skip(word) || correct(word)) continue;
        issues.push({ segmentId: seg.id, start: w.index!, end: w.index! + w[0].length });
      }
    }
    return issues;
  }

  function add(word: string) { spell.add(word); cache.delete(word); }

  return { correct, check, skip, add, suggest: (w: string) => spell.suggest(w).slice(0, 6) };
}
