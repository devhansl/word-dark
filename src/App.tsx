import { useCallback, useEffect, useRef, useState } from 'react';
import { SuperDocUIProvider } from 'superdoc/ui/react';
import { exportDocx, runCommand, type Engine } from './engine/engine';
import { printDocument } from './engine/print';
import { handleEditorShortcut } from './lib/shortcuts';
import { ensureDocxName, ensureWritePermission, pickDocx, saveBlob, shareBlob, writeToHandle } from './lib/files';
import {
  addRecent, getDraft, listRecent, markDraftClean, clearDraft, requestPersistence, saveDraft, type Draft, type RecentDoc,
} from './lib/storage';
import { registerServiceWorker } from './pwa/register';
import { Backstage } from './ui/Backstage';
import { StatusBar, TitleBar } from './ui/Chrome';
import { EditorHost } from './ui/EditorHost';
import { Ribbon, type TabId } from './ui/Ribbon';
import { AppContext, type SelectedImage } from './ui/AppContext';
import { NavPane } from './ui/NavPane';
import { insertImageFree } from './engine/docops2';
import { changeCase, countText, toggleVertAlign, type CaseMode, type Counts } from './engine/docops3';
import { Modal } from './ui/dialogs';
import { ImageTools } from './ui/ImageTools';
import { log } from './lib/diaglog';
import { setStyleSource } from './lib/docxstyles';
import { installAutoformat } from './lib/autoformat';
import { getSettings, saveSettings } from './lib/settings';

async function fetchTemplate(file: string): Promise<Blob | null> {
  try { const r = await fetch(`./vorlagen/${file}`); return r.ok ? await r.blob() : null; } catch { return null; }
}

interface DocState { id: number; blob: Blob | null; name: string; restored?: boolean; }
interface Toast { text: string; error?: boolean; sticky?: boolean; action?: { label: string; run: () => void } }

/** Automatische Sicherung: nach 4 s Pause, spätestens alle 30 s während des Schreibens. */
const AUTOSAVE_IDLE_MS = 4000;
const AUTOSAVE_MAX_MS = 30000;

export function App() {
  const [doc, setDoc] = useState<DocState>({ id: 0, blob: null, name: 'Dokument1.docx' });
  const [tab, setTab] = useState<TabId>('start');
  const [backstage, setBackstage] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [autoSavedAt, setAutoSavedAt] = useState<number | null>(null);
  const [pages, setPages] = useState(0);
  const [toast, setToast] = useState<Toast | null>(null);
  const [recovery, setRecovery] = useState<Draft | null>(null);
  const [recent, setRecent] = useState<RecentDoc[]>([]);
  const [image, setImageState] = useState<SelectedImage | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [focusSearch, setFocusSearch] = useState(0);
  const [replaceMode, setReplaceMode] = useState(false);
  const caseStep = useRef(-1);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [showCounts, setShowCounts] = useState(false);
  const [spellcheck, setSpellcheckState] = useState(() => getSettings().spellcheck);
  const engine = useRef<Engine | null>(null);
  const ready = useRef(false);
  const dirtyRef = useRef(false);
  const nameRef = useRef(doc.name);
  const recoveryRef = useRef<Draft | null>(null);
  dirtyRef.current = dirty;
  nameRef.current = doc.name;
  recoveryRef.current = recovery;

  const notify = useCallback((text: string, error = false, action?: Toast['action']) => setToast({ text, error, action }), []);
  useEffect(() => {
    if (!toast || toast.action || toast.sticky) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => registerServiceWorker((activate) =>
    notify('Eine neue Version ist verfügbar.', false, { label: 'Aktualisieren', run: activate })), [notify]);

  // Start: Speicher dauerhaft anfordern, nicht gesicherte Änderungen zur Wiederherstellung anbieten.
  useEffect(() => {
    void requestPersistence();
    getDraft().then((d) => { if (d && !d.clean) setRecovery(d); }).catch((e) => console.warn('Sicherung nicht lesbar', e));
  }, []);

  // ---------- Automatische Sicherung ----------
  const timer = useRef<number | undefined>(undefined);
  const firstChange = useRef(0);
  const flushDraft = useCallback(async () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    firstChange.current = 0;
    if (!engine.current || !dirtyRef.current || recoveryRef.current) return;
    try {
      const blob = await exportDocx(engine.current);
      await saveDraft({ name: nameRef.current, blob, savedAt: Date.now(), clean: false });
      setAutoSavedAt(Date.now());
    } catch (e) {
      console.warn('Automatische Sicherung fehlgeschlagen', e);
    }
  }, []);
  const scheduleDraft = useCallback(() => {
    const now = Date.now();
    if (!firstChange.current) firstChange.current = now;
    clearTimeout(timer.current);
    const wait = Math.max(0, Math.min(AUTOSAVE_IDLE_MS, AUTOSAVE_MAX_MS - (now - firstChange.current)));
    timer.current = window.setTimeout(() => void flushDraft(), wait);
  }, [flushDraft]);
  // Android beendet Apps im Hintergrund – beim Verlassen sofort sichern.
  useEffect(() => {
    const h = () => { if (document.visibilityState === 'hidden') void flushDraft(); };
    document.addEventListener('visibilitychange', h);
    window.addEventListener('pagehide', h);
    return () => { document.removeEventListener('visibilitychange', h); window.removeEventListener('pagehide', h); };
  }, [flushDraft]);

  const confirmDiscard = () => !dirty || confirm('Ungespeicherte Änderungen verwerfen?\n(Eine automatische Sicherung bleibt bis zum nächsten Bearbeiten erhalten.)');

  /** Geöffnete Datei auf dem Gerät (nur mit File System Access API) – Strg+S überschreibt sie. */
  const fileHandle = useRef<FileSystemFileHandle | null>(null);
  const [hasHandle, setHasHandle] = useState(false);
  const setHandle = (h: FileSystemFileHandle | null) => { fileHandle.current = h; setHasHandle(!!h); };

  const load = useCallback((blob: Blob | null, name: string, restored = false, handle: FileSystemFileHandle | null = null) => {
    clearTimeout(timer.current);
    fileHandle.current = handle; setHasHandle(!!handle);
    ready.current = false;
    engine.current = null;
    setDirty(restored);
    setAutoSavedAt(null);
    setPages(0);
    setImageState(null);
    setDoc((d) => ({ id: d.id + 1, blob, name, restored }));
    void setStyleSource(blob);
    setBackstage(false);
  }, []);

  const openFile = useCallback((f: File | Blob, name: string, handle: FileSystemFileHandle | null = null) => {
    load(f, name, false, handle);
    void addRecent(name, f, handle).catch(() => {});
  }, [load]);

  const open = useCallback(async () => {
    if (!confirmDiscard()) return;
    const picked = await pickDocx();
    if (picked) openFile(picked.file, picked.file.name, picked.handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, openFile]);

  /** Neues Dokument aus einer Vorlage (Standard: leeres DIN-A4-Dokument). */
  const newDoc = async (template = 'leer.docx', name = 'Dokument1.docx') => {
    if (!confirmDiscard()) return;
    load(await fetchTemplate(template), name);
  };
  // Beim Start leeres A4-Dokument laden (statt des US-Letter-Standards der Engine)
  useEffect(() => { void fetchTemplate('leer.docx').then((b) => { void setStyleSource(b); setDoc((d) => (d.id === 0 ? { ...d, id: 1, blob: b } : d)); }); }, []);

  /**
   * Speichern. mode 'save' (Strg+S): geöffnete Datei überschreiben, sonst wie „Speichern unter“.
   * mode 'saveAs': neue Datei (Dateiauswahl oder Download). mode 'share': Teilen-Menü.
   */
  const save = useCallback(async (name = doc.name, mode: 'save' | 'saveAs' | 'share' = 'save') => {
    if (!engine.current) return;
    const share = mode === 'share';
    try {
      let file = ensureDocxName(name);
      const blob = await exportDocx(engine.current);
      let where = '';
      if (share) await shareBlob(blob, file);
      else if (mode === 'save' && fileHandle.current) {
        await writeToHandle(fileHandle.current, blob);
        file = fileHandle.current.name;
        where = ' (Datei überschrieben)';
        log('info', 'Datei überschrieben', file);
      } else {
        const r = await saveBlob(blob, file);
        if (r.result === 'cancel') return;
        if (r.handle) { setHandle(r.handle); file = r.name ?? file; where = ' (auf dem Gerät)'; }
        else where = ' (Ordner Downloads)';
      }
      setDoc((d) => ({ ...d, name: file }));
      setDirty(false);
      setBackstage(false);
      clearTimeout(timer.current);
      await markDraftClean().catch(() => {});
      await addRecent(file, blob, fileHandle.current).catch(() => {});
      notify(share ? 'Dokument geteilt.' : `Gespeichert: ${file}${where}`);
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      console.error(e);
      notify(`Speichern fehlgeschlagen: ${(e as Error).message}`, true);
    }
  }, [doc.name, notify]);

  const print = useCallback(async () => {
    if (!engine.current) return;
    setBackstage(false);
    setToast({ text: 'PDF wird vorbereitet …', sticky: true });
    try {
      await printDocument(engine.current, doc.name);
      setToast(null);
    } catch (e) {
      console.error(e);
      notify(`PDF-Export fehlgeschlagen: ${(e as Error).message}`, true);
    }
  }, [doc.name, notify]);

  // Globale Tastenkürzel (Formatierung übernimmt größtenteils der Editor selbst).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (backstage && e.key === 'Escape') { setBackstage(false); return; }
      if (engine.current && handleEditorShortcut(e, (id, payload) => runCommand(engine.current!, id, payload))) return;
      const en = engine.current;
      // Umschalt+F3: Groß-/Kleinschreibung reihum (wie Word)
      if (en && e.key === 'F3' && e.shiftKey && !e.ctrlKey) {
        e.preventDefault();
        const seq: CaseMode[] = ['upper', 'lower', 'sentence'];
        caseStep.current = (caseStep.current + 1) % seq.length;
        void changeCase(en, seq[caseStep.current]).catch((err) => notify((err as Error).message, true));
        return;
      }
      // Strg++ hochgestellt, Strg+# tiefgestellt (deutsche Word-Kürzel)
      if (en && (e.ctrlKey || e.metaKey) && !e.altKey && (e.key === '+' || e.key === '#') && (e.target as HTMLElement)?.closest?.('.sd-host')) {
        e.preventDefault(); e.stopPropagation();
        void toggleVertAlign(en, e.key === '+' ? 'superscript' : 'subscript').catch((err) => notify((err as Error).message, true));
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'h' && !e.altKey) { e.preventDefault(); setNavOpen(true); setFocusSearch((n) => n + 1); setReplaceMode(true); return; }
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 's') { e.preventDefault(); if (e.shiftKey) { setBackstage(true); } else void save(); }
      else if (k === 'o') { e.preventDefault(); void open(); }
      else if (k === 'n' && !e.shiftKey) { e.preventDefault(); void newDoc(); }
      else if (k === 'p') { e.preventDefault(); void print(); }
      else if (k === 'f') { e.preventDefault(); setNavOpen(true); setFocusSearch((n) => n + 1); }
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
      if (h) { const f = await h.getFile(); openFile(f, f.name, h); }
    });
  }, [openFile]);

  useEffect(() => { if (backstage) listRecent().then(setRecent).catch(() => setRecent([])); }, [backstage]);

  const setImage = useCallback((i: SelectedImage | null) => setImageState(i), []);
  useEffect(() => {
    const t = setTimeout(() => { if (engine.current) void countText(engine.current).then(setCounts).catch(() => {}); }, revision ? 1200 : 600);
    return () => clearTimeout(t);
  }, [revision, doc.id, pages]);
  useEffect(() => installAutoformat(() => engine.current), []);

  const insertImage = () => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/png,image/jpeg,image/gif' });
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f || !engine.current) return;
      try {
        await insertImageFree(engine.current, f);
        log('info', 'Bild eingefügt', f.name, f.size);
      } catch (e) { console.error(e); notify((e as Error).message, true); }
    };
    input.click();
  };

  // Rechtschreibprüfung umschalten: Engine mit aktuellem Inhalt neu aufbauen (kein Laufzeit-Schalter vorhanden).
  const setSpellcheck = useCallback(async (on: boolean) => {
    saveSettings({ spellcheck: on });
    const e = engine.current;
    if (e) {
      const blob = await exportDocx(e);
      const wasDirty = dirtyRef.current;
      setSpellcheckState(on);
      load(blob, nameRef.current, wasDirty, fileHandle.current);
    } else setSpellcheckState(on);
  }, [load]);

  const restore = () => {
    if (!recovery) return;
    const d = recovery;
    setRecovery(null);
    load(d.blob, d.name, true);
  };
  const discardRecovery = () => { setRecovery(null); void clearDraft(); };

  return (
    <SuperDocUIProvider>
     <AppContext.Provider value={{ notify, image, setImage, navOpen, setNavOpen, insertImage, spellcheck, setSpellcheck }}>
      <div className="app">
        <TitleBar name={doc.name} linked={hasHandle} dirty={dirty} autoSavedAt={autoSavedAt} onSave={() => void save()} />
        <Ribbon tab={tab} onTab={setTab} onFile={() => setBackstage(true)} />
        {recovery && (
          <div className="infobar" role="alert">
            <strong>Wiederherstellung:</strong>
            <span>Nicht gespeicherte Änderungen an „{recovery.name}“ vom {new Date(recovery.savedAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}.</span>
            <button className="btn primary" onClick={restore}>Wiederherstellen</button>
            <button className="btn" onClick={discardRecovery}>Verwerfen</button>
          </div>
        )}
        <div className="workspace">
        {navOpen && <NavPane onClose={() => { setNavOpen(false); setReplaceMode(false); }} revision={revision} focusSearch={focusSearch} replace={replaceMode} onReplaceToggle={setReplaceMode} />}
        {doc.id > 0 && <EditorHost
          key={doc.id}
          document={doc.blob}
          spellcheck={spellcheck}
          onReady={(e) => { engine.current = e; (window as any).__engine = e; setTimeout(() => { ready.current = true; }, 300); }}
          onUpdate={() => { if (ready.current) { setDirty(true); dirtyRef.current = true; scheduleDraft(); setRevision((r) => r + 1); } }}
          onPageCount={setPages}
        />}
        </div>
        <ImageTools engine={() => engine.current} />
        <StatusBar pages={pages} counts={counts} onCounts={() => setShowCounts(true)} />
      </div>
      {showCounts && counts && (
        <Modal title="Wörter zählen" onClose={() => setShowCounts(false)} onSubmit={() => setShowCounts(false)}>
          <table className="stats"><tbody>
            <tr><td>Seiten</td><td>{pages}</td></tr>
            <tr><td>Wörter</td><td>{counts.words.toLocaleString('de-DE')}</td></tr>
            <tr><td>Zeichen (ohne Leerzeichen)</td><td>{counts.charsNoSpaces.toLocaleString('de-DE')}</td></tr>
            <tr><td>Zeichen (mit Leerzeichen)</td><td>{counts.chars.toLocaleString('de-DE')}</td></tr>
            <tr><td>Absätze</td><td>{counts.paragraphs.toLocaleString('de-DE')}</td></tr>
          </tbody></table>
        </Modal>
      )}
      {backstage && (
        <Backstage name={doc.name} recent={recent} onClose={() => setBackstage(false)} onNew={(t, n) => void newDoc(t, n)} onOpen={() => void open()}
          onOpenRecent={async (r) => {
            if (!confirmDiscard()) return;
            // Mit gespeichertem Handle die aktuelle Fassung vom Gerät laden (Strg+S überschreibt dann wieder)
            if (r.handle && await ensureWritePermission(r.handle).catch(() => false)) {
              try { const f = await r.handle.getFile(); openFile(f, f.name, r.handle); return; } catch { /* Datei verschoben/gelöscht */ }
            }
            openFile(r.blob, r.name);
          }}
          onSave={(n) => void save(n, 'saveAs')} onShare={(n) => void save(n, 'share')} onPrint={() => void print()} />
      )}
      {toast && (
        <div className={`toast${toast.error ? ' error' : ''}`} role="status">
          {toast.text}
          {toast.action && <button onClick={() => { toast.action!.run(); setToast(null); }}>{toast.action.label}</button>}
          {toast.action && <button onClick={() => setToast(null)}>Später</button>}
        </div>
      )}
     </AppContext.Provider>
    </SuperDocUIProvider>
  );
}
