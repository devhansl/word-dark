/** Bindet die DOCX-Engine in React ein. Ein neues Dokument erzwingt über `key` einen Neuaufbau. */
import { useEffect, useRef, useState } from 'react';
import { useSetSuperDoc } from 'superdoc/ui/react';
import type { SuperDocHost } from 'superdoc/ui/react';
import { destroyEditor, getZoom, mountEditor, runCommand, type Engine } from '../engine/engine';
import { installZoomGestures } from '../lib/zoom';

interface Props {
  document: Blob | null;
  onReady: (engine: Engine) => void;
  onUpdate: () => void;
  onPageCount: (n: number) => void;
  spellcheck: boolean;
}

let counter = 0;

export function EditorHost({ document, onReady, onUpdate, onPageCount, spellcheck }: Props) {
  const bind = useSetSuperDoc();
  const [id] = useState(() => `sd-editor-${++counter}`);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const canvas = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const cbs = useRef({ onReady, onUpdate, onPageCount });
  cbs.current = { onReady, onUpdate, onPageCount };

  useEffect(() => {
    let alive = true;
    const engine = mountEditor({
      containerId: id,
      document,
      spellcheck,
      onReady: (e) => {
        if (!alive) return;
        engineRef.current = e;
        bind(e as unknown as SuperDocHost);
        runCommand(e, 'measurement-unit', 'cm'); // Lineal und Maße metrisch
        setState('ready');
        cbs.current.onReady(e);
      },
      onError: (err) => {
        console.error('Engine-Fehler', err);
        if (alive && state !== 'ready') { setError(String((err as Error)?.message ?? err)); setState('error'); }
      },
      onUpdate: () => alive && cbs.current.onUpdate(),
      onPageCount: (n) => alive && cbs.current.onPageCount(n),
    });
    return () => { alive = false; engineRef.current = null; destroyEditor(engine); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document, id]);

  // Cursor neben hohen Bildern: nicht über die ganze Zeilenhöhe, sondern Schrifthöhe (an der Grundlinie).
  useEffect(() => {
    const host = canvas.current!;
    const fix = () => {
      const c = host.querySelector<HTMLElement>('.ts-caret');
      const e = engineRef.current as any;
      if (!c || !e) return;
      if (c.dataset.fixH && c.style.height === c.dataset.fixH) return; // eigener, bereits korrigierter Zustand
      const h = c.offsetHeight;
      const size = parseFloat(String(e.ui?.commands.get('font-size')?.getState?.().value ?? '11')) || 11;
      const want = Math.round(size * (96 / 72) * (getZoom(e) / 100) * 1.3);
      if (h > want * 1.6) {
        const top = parseFloat(c.style.top || '0');
        c.dataset.fixH = `${want}px`;
        c.style.top = `${top + h - want}px`;
        c.style.height = `${want}px`;
      } else delete c.dataset.fixH;
    };
    const mo = new MutationObserver(fix);
    mo.observe(host, { subtree: true, attributes: true, attributeFilter: ['style'], childList: true });
    return () => mo.disconnect();
  }, []);

  useEffect(() => installZoomGestures(canvas.current!, () => getZoom(engineRef.current),
    (v) => { if (engineRef.current) runCommand(engineRef.current, 'zoom', v); }), []);

  return (
    <div className="canvas" ref={canvas}>
      <div id={id} className="sd-host" />
      {state === 'loading' && <div className="loading">Dokument wird geladen …</div>}
      {state === 'error' && <div className="error">Das Dokument konnte nicht geöffnet werden.<br />{error}</div>}
    </div>
  );
}
