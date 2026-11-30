import { useCallback, useEffect, useRef, useState } from 'react';
import { SuperDocUIProvider } from 'superdoc/ui/react';
import { exportDocx, runCommand, type Engine } from './engine/engine';
import { handleEditorShortcut } from './lib/shortcuts';
import { ensureDocxName, pickDocx, saveBlob, shareBlob } from './lib/files';
import { registerServiceWorker } from './pwa/register';
import { Backstage } from './ui/Backstage';
import { StatusBar, TitleBar } from './ui/Chrome';
import { EditorHost } from './ui/EditorHost';
import { Ribbon, type TabId } from './ui/Ribbon';

interface DocState { id: number; blob: Blob | null; name: string; }
interface Toast { text: string; error?: boolean; action?: { label: string; run: () => void } }

export function App() {
  const [doc, setDoc] = useState<DocState>({ id: 0, blob: null, name: 'Dokument1.docx' });
  const [tab, setTab] = useState<TabId>('start');
  const [backstage, setBackstage] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [pages, setPages] = useState(0);
  const [toast, setToast] = useState<Toast | null>(null);
  const engine = useRef<Engine | null>(null);
  const ready = useRef(false);

  const notify = useCallback((text: string, error = false, action?: Toast['action']) => setToast({ text, error, action }), []);
  useEffect(() => {
    if (!toast || toast.action) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => registerServiceWorker((activate) =>
    notify('Eine neue Version ist verfügbar.', false, { label: 'Aktualisieren', run: activate })), [notify]);

  const confirmDiscard = () => !dirty || confirm('Ungespeicherte Änderungen verwerfen?');

  const load = useCallback((blob: Blob | null, name: string) => {
    ready.current = false;
    engine.current = null;
    setDirty(false);
    setPages(0);
    setDoc((d) => ({ id: d.id + 1, blob, name }));
    setBackstage(false);
  }, []);

  const open = useCallback(async () => {
    if (!confirmDiscard()) return;
    const f = await pickDocx();
    if (f) load(f, f.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, load]);

  const newDoc = () => { if (confirmDiscard()) load(null, 'Dokument1.docx'); };

  const save = useCallback(async (name = doc.name, share = false) => {
    if (!engine.current) return;
    try {
      const file = ensureDocxName(name);
      const blob = await exportDocx(engine.current);
      if (share) await shareBlob(blob, file);
      else if ((await saveBlob(blob, file)) === 'cancel') return;
      setDoc((d) => ({ ...d, name: file }));
      setDirty(false);
      setBackstage(false);
      notify(share ? 'Dokument geteilt.' : `Gespeichert: ${file}`);
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      console.error(e);
      notify(`Speichern fehlgeschlagen: ${(e as Error).message}`, true);
    }
  }, [doc.name, notify]);

  // Globale Tastenkürzel (Formatierung übernimmt der Editor selbst).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (backstage && e.key === 'Escape') { setBackstage(false); return; }
      if (engine.current && handleEditorShortcut(e, (id, payload) => runCommand(engine.current!, id, payload))) return;
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 's') { e.preventDefault(); if (e.shiftKey) { setBackstage(true); } else void save(); }
      else if (k === 'o') { e.preventDefault(); void open(); }
      else if (k === 'n' && !e.shiftKey) { e.preventDefault(); newDoc(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  // Warnung beim Schließen mit ungespeicherten Änderungen.
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  // Öffnen über Datei-Verknüpfung (Desktop-Chrome / installierte PWA).
  useEffect(() => {
    const lq = (window as any).launchQueue;
    lq?.setConsumer(async (p: { files?: FileSystemFileHandle[] }) => {
      const h = p.files?.[0];
      if (h) { const f = await h.getFile(); load(f, f.name); }
    });
  }, [load]);

  const insertImage = () => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/png,image/jpeg,image/gif' });
    input.onchange = () => {
      const f = input.files?.[0];
      if (f && engine.current && !runCommand(engine.current, 'image', { src: f })) notify('Bild konnte nicht eingefügt werden.', true);
    };
    input.click();
  };

  return (
    <SuperDocUIProvider>
      <div className="app">
        <TitleBar name={doc.name} dirty={dirty} onSave={() => void save()} />
        <Ribbon tab={tab} onTab={setTab} onFile={() => setBackstage(true)} onInsertImage={insertImage} onNotify={(m) => notify(m)} />
        <EditorHost
          key={doc.id}
          document={doc.blob}
          onReady={(e) => { engine.current = e; (window as any).__engine = e; setTimeout(() => { ready.current = true; }, 300); }}
          onUpdate={() => { if (ready.current) setDirty(true); }}
          onPageCount={setPages}
        />
        <StatusBar pages={pages} />
      </div>
      {backstage && (
        <Backstage name={doc.name} onClose={() => setBackstage(false)} onNew={newDoc} onOpen={() => void open()}
          onSave={(n) => void save(n)} onShare={(n) => void save(n, true)} />
      )}
      {toast && (
        <div className={`toast${toast.error ? ' error' : ''}`} role="status">
          {toast.text}
          {toast.action && <button onClick={() => { toast.action!.run(); setToast(null); }}>{toast.action.label}</button>}
          {toast.action && <button onClick={() => setToast(null)}>Später</button>}
        </div>
      )}
    </SuperDocUIProvider>
  );
}
