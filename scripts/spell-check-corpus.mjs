// Prüft die Fehlalarmquote der Rechtschreibprüfung mit echtem deutschem Text (gleiche Logik wie die App).
// Aufruf: node scripts/spell-check-corpus.mjs <textdatei>
import nspell from 'nspell';
import fs from 'node:fs';
import { createChecker, WORD } from '../src/engine/spellcore.ts';

const checker = createChecker(nspell(fs.readFileSync('node_modules/dictionary-de/index.aff', 'utf8'), fs.readFileSync('node_modules/dictionary-de/index.dic', 'utf8')));
const text = fs.readFileSync(process.argv[2], 'utf8').replace(/`[^`]*`|https?:\S+|[#*_>|]/g, ' ');
let words = 0; const bad = new Map();
for (const m of text.matchAll(WORD)) {
  const w = m[0].replace(/^['’-]+|['’-]+$/g, '');
  if (checker.skip(w)) continue;
  words++;
  if (!checker.correct(w)) bad.set(w, (bad.get(w) ?? 0) + 1);
}
const n = [...bad.values()].reduce((a, b) => a + b, 0);
console.log(`${words} Wörter, ${n} markiert (${(100 * n / words).toFixed(1)} %)`);
console.log([...bad.keys()].join(', '));
