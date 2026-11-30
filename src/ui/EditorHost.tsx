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
