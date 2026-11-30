/**
 * AutoKorrektur beim Tippen: gerade Anführungszeichen " werden zu deutschen „…“.
 * Das Zeichen wird normal getippt und danach im aktuellen Absatz ersetzt – unabhängig von der
 * Tippgeschwindigkeit, mit Hardware-Tastatur (keydown) und Bildschirmtastatur (beforeinput).
 */
import type { Engine } from '../engine/engine';
import { doc } from '../engine/docops';
import { selectionTarget } from '../engine/docops2';

const OPENING_BEFORE = /[\s([{\-–—/„‚]/;

async function fixQuotes(e: Engine, blockId: string, story: unknown) {
  const res = await doc(e).blocks.list({ nodeIds: [blockId], includeText: true, ...(story ? { in: story } : {}) });
  const text: string = res.blocks?.[0]?.text ?? '';
  const hits: [number, string][] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '"') continue;
    const prev = i === 0 ? ' ' : text[i - 1];
    hits.push([i, OPENING_BEFORE.test(prev) ? '„' : '“']);
  }
  // von hinten nach vorne ersetzen, damit die Positionen gültig bleiben
  for (const [i, q] of hits.reverse()) {
    const st = story ?? { kind: 'story', storyType: 'body' };
    const pt = (o: number) => ({ kind: 'text', blockId, offset: o, story: st });
    await doc(e).replace({ target: { kind: 'selection', start: pt(i), end: pt(i + 1), story: st }, text: q });
  }
}

export function installAutoformat(getEngine: () => Engine | null) {
  let timer: number | undefined;
  const schedule = () => {
    const e = getEngine();
    if (!e) return;
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      const sel = selectionTarget(e);
      const blockId = sel?.start?.blockId;
      const story = sel?.story?.storyType && sel.story.storyType !== 'body' ? sel.story : undefined;
      if (blockId) void fixQuotes(e, blockId, story).catch((err) => console.warn('Anführungszeichen', err));
    }, 120);
  };
  const inEditor = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.('.sd-host');
  const key = (ev: KeyboardEvent) => { if (ev.key === '"' && !ev.ctrlKey && !ev.metaKey && inEditor(ev.target)) schedule(); };
  const before = (ev: InputEvent) => { if (ev.data?.includes('"') && inEditor(ev.target)) schedule(); };
  window.addEventListener('keydown', key, true);
  document.addEventListener('beforeinput', before as EventListener, true);
  return () => { window.removeEventListener('keydown', key, true); document.removeEventListener('beforeinput', before as EventListener, true); };
}
