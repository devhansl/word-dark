/**
 * Proofing-Provider für die Engine: deutsche Rechtschreibprüfung, vollständig lokal.
 * Das Wörterbuch (≈1,1 MB) wird erst beim ersten Einschalten geladen und vom Service Worker gecacht.
 */
// Direkter Pfad: das Paket exportiert die Dateien nicht (Lizenz: GPL-2.0/3.0, siehe node_modules/dictionary-de/license).
import affUrl from '../../node_modules/dictionary-de/index.aff?url';
import dicUrl from '../../node_modules/dictionary-de/index.dic?url';

const USER_WORDS_KEY = 'word-dark:benutzerwoerterbuch';
let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let seq = 0;
const pending = new Map<number, (v: any) => void>();

function call<T>(msg: Record<string, unknown>): Promise<T> {
  const id = ++seq;
  return new Promise((resolve) => { pending.set(id, resolve); worker!.postMessage({ ...msg, id }); });
}

export function userWords(): string[] {
  try { return JSON.parse(localStorage.getItem(USER_WORDS_KEY) ?? '[]'); } catch { return []; }
}

export function addUserWord(word: string) {
  const list = new Set(userWords());
  list.add(word);
  try { localStorage.setItem(USER_WORDS_KEY, JSON.stringify([...list])); } catch { /* optional */ }
  worker?.postMessage({ type: 'add', word });
}

function start(): Promise<void> {
  ready ??= (async () => {
    const [aff, dic] = await Promise.all([fetch(affUrl).then((r) => r.text()), fetch(dicUrl).then((r) => r.text())]);
    worker = new Worker(new URL('./spell.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (ev) => {
      const m = ev.data;
      if (m.type === 'result') { pending.get(m.id)?.(m); pending.delete(m.id); }
    };
    await new Promise<void>((resolve) => {
      const h = (ev: MessageEvent) => { if (ev.data.type === 'ready') { worker!.removeEventListener('message', h); resolve(); } };
      worker!.addEventListener('message', h);
      worker!.postMessage({ type: 'init', aff, dic });
    });
    for (const w of userWords()) worker.postMessage({ type: 'add', word: w });
  })();
  return ready;
}

/** Provider im Format der Engine (`proofing.provider`). */
export const germanSpellProvider = {
  id: 'word-dark-de',
  getCapabilities: () => ({ issueKinds: ['spelling'], supportsSuggestions: true, supportsBatching: true, requiresNetwork: false }),
  async check(req: { segments: { id: string; text: string; language?: string | null }[] }) {
    await start();
    // Nur deutsche (oder unmarkierte) Abschnitte prüfen.
    const segments = req.segments.filter((s) => !s.language || /^de/i.test(s.language)).map(({ id, text }) => ({ id, text }));
    const r = await call<{ issues: { segmentId: string; start: number; end: number }[] }>({ type: 'check', segments });
    return { issues: r.issues.map((i) => ({ ...i, kind: 'spelling' as const, message: 'Möglicher Rechtschreibfehler' })) };
  },
  async suggest(req: { text: string }) {
    await start();
    const r = await call<{ replacements: string[] }>({ type: 'suggest', word: req.text });
    return { replacements: r.replacements };
  },
};

/** Für Tests/Diagnose: Ladezeit des Wörterbuchs. */
export const preloadSpell = () => start();
