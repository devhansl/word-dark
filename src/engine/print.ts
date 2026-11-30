/**
 * Drucken / PDF-Export.
 * Der Editor rendert nur sichtbare Seiten (Virtualisierung). Für den Druck wird das Dokument
 * deshalb in einer unsichtbaren zweiten Instanz ohne Virtualisierung vollständig gesetzt;
 * die fertigen Seiten werden in einen reinen Druckbereich kopiert und mit Chrome gedruckt
 * („Als PDF speichern“). Papierformat und Ausrichtung kommen pro Seite aus dem Dokument.
 */
import { SuperDoc } from 'superdoc';
import { superdocFonts } from '@superdoc/fonts';
import { DOCX_MIME, exportDocx, type Engine } from './engine';

const PX_PER_MM = 96 / 25.4;
let cleanupPrev: (() => void) | null = null;

/** Baut den Druckbereich auf. Liefert die Seitenzahl und eine Aufräumfunktion. */
export async function preparePrint(engine: Engine): Promise<{ pages: number; cleanup: () => void }> {
  cleanupPrev?.();
  const blob = await exportDocx(engine);
  const stage = document.createElement('div');
  stage.id = 'print-stage';
  stage.className = 'print-stage';
  document.body.appendChild(stage);

  let instance: SuperDoc | null = null;
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Zeitüberschreitung beim Aufbereiten für den Druck.')), 60000);
      instance = new SuperDoc({
        selector: '#print-stage',
        document: new File([blob], 'druck.docx', { type: DOCX_MIME }),
        documentMode: 'viewing',
        telemetry: { enabled: false },
        fonts: superdocFonts,
        layoutEngineOptions: { virtualization: { enabled: false } },
        onReady: () => { clearTimeout(timer); resolve(); },
        onException: ({ error }: { error: unknown }) => { clearTimeout(timer); reject(error); },
      } as ConstructorParameters<typeof SuperDoc>[0]);
    });
    await waitForStablePages(stage);
    await document.fonts.ready;
    await waitForImages(stage);
    // Kopf-/Fußzeilen zeichnet die Engine erst, wenn eine Seite sichtbar ist: einmal durchblättern.
    for (const p of stage.querySelectorAll<HTMLElement>('.superdoc-page')) {
      p.scrollIntoView({ block: 'start' });
      await waitForQuiet(stage, 120, 2000);
    }
    await waitForQuiet(stage, 400, 10000);

    // Seiten in den Druckbereich kopieren (statisches DOM, unabhängig von der Engine).
    const root = document.createElement('div');
    root.className = 'print-root';
    const sizes = new Map<string, string>();
    for (const p of stage.querySelectorAll<HTMLElement>('.superdoc-page')) {
      const w = p.offsetWidth, h = p.offsetHeight;
      const key = `${Math.round(w)}x${Math.round(h)}`;
      if (!sizes.has(key)) sizes.set(key, `wd${sizes.size}`);
      const wrap = document.createElement('div');
      wrap.className = 'print-page';
      wrap.style.width = `${w}px`;
      wrap.style.height = `${h}px`;
      wrap.style.setProperty('page', sizes.get(key)!);
      const clone = p.cloneNode(true) as HTMLElement;
      clone.style.position = 'relative';
      clone.style.left = clone.style.top = '0';
      clone.style.transform = 'none';
      clone.style.margin = '0';
      clone.style.boxShadow = 'none';
      wrap.appendChild(clone);
      root.appendChild(wrap);
    }
    const style = document.createElement('style');
    style.textContent = [...sizes].map(([k, name]) => {
      const [w, h] = k.split('x').map(Number);
      return `@page ${name} { size: ${(w / PX_PER_MM).toFixed(1)}mm ${(h / PX_PER_MM).toFixed(1)}mm; margin: 0; }`;
    }).join('\n');
    document.head.appendChild(style);
    document.body.appendChild(root);
    document.body.classList.add('printing');

    const pages = root.childElementCount;
    const cleanup = () => {
      root.remove();
      style.remove();
      document.body.classList.remove('printing');
      if (cleanupPrev === cleanup) cleanupPrev = null;
    };
    cleanupPrev = cleanup;
    return { pages, cleanup };
  } finally {
    try { (instance as any)?.destroy?.(); } catch { /* ignorieren */ }
    stage.remove();
  }
}

/** Öffnet den Druckdialog (Android: „Als PDF speichern“ wählen). */
export async function printDocument(engine: Engine, title: string) {
  const { pages, cleanup } = await preparePrint(engine);
  if (!pages) { cleanup(); throw new Error('Keine Seiten zum Drucken gefunden.'); }
  const oldTitle = document.title;
  document.title = title.replace(/\.docx$/i, ''); // wird als PDF-Dateiname vorgeschlagen
  const done = () => { document.title = oldTitle; cleanup(); };
  window.addEventListener('afterprint', done, { once: true });
  window.print();
}

async function waitForStablePages(el: HTMLElement) {
  let last = -1, stable = 0;
  for (let i = 0; i < 300 && stable < 4; i++) {
    await new Promise((r) => setTimeout(r, 150));
    const n = el.querySelectorAll('.superdoc-page').length;
    stable = n > 0 && n === last ? stable + 1 : 0;
    last = n;
  }
}

function waitForQuiet(el: HTMLElement, quietMs: number, maxMs: number) {
  return new Promise<void>((resolve) => {
    let t = setTimeout(done, quietMs);
    const max = setTimeout(done, maxMs);
    const obs = new MutationObserver(() => { clearTimeout(t); t = setTimeout(done, quietMs); });
    obs.observe(el, { childList: true, subtree: true, characterData: true, attributes: true });
    function done() { obs.disconnect(); clearTimeout(t); clearTimeout(max); resolve(); }
  });
}

async function waitForImages(el: HTMLElement) {
  await Promise.all([...el.querySelectorAll('img')].map((img) =>
    img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; })));
}
