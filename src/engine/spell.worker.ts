/// <reference lib="webworker" />
/**
 * Rechtschreibprüfung im Hintergrund-Thread (nspell + deutsches Hunspell-Wörterbuch, offline).
 * Nachrichten: { type: 'init', aff, dic } | { type: 'check', id, segments } | { type: 'suggest', id, word } | { type: 'add', word }
 */
import nspell from 'nspell';
import { createChecker } from './spellcore';

let checker: ReturnType<typeof createChecker> | null = null;

self.onmessage = (ev: MessageEvent) => {
  const m = ev.data;
  if (m.type === 'init') {
    const t0 = performance.now();
    checker = createChecker(nspell(m.aff, m.dic));
    self.postMessage({ type: 'ready', ms: Math.round(performance.now() - t0) });
  } else if (m.type === 'check') {
    self.postMessage({ type: 'result', id: m.id, issues: checker ? checker.check(m.segments) : [] });
  } else if (m.type === 'suggest') {
    self.postMessage({ type: 'result', id: m.id, replacements: checker ? checker.suggest(m.word) : [] });
  } else if (m.type === 'add') {
    checker?.add(m.word);
  }
};
