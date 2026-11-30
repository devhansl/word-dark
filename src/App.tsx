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
import { compareWith, exportAs, type ExportFormat } from './engine/docops4';
import { readDocProps, writeDocProps, EMPTY_PROPS, type DocProps } from './lib/docprops';
import { CommandPalette, DocTabs, VerticalRuler, type DocTab, type PaletteCommand } from './ui/workspace';
import { ThesaurusPane } from './ui/features';
import { CommentsPane } from './ui/features2';
import { insertPageBreak, setMargins } from './engine/docops';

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
  const [thesaurusOpen, setThesaurusOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [rulers, setRulersState] = useState(() => getSettings().rulers);
  const [focusMode, setFocusMode] = useState(false);
  const [readMode, setReadModeState] = useState(false);
  const [palette, setPalette] = useState(false);
  const [props, setProps] = useState<DocProps>({ ...EMPTY_PROPS });
  // Mehrere Dokumente: Registerkarten; inaktive Dokumente liegen als DOCX im Speicher
  const [tabs, setTabs] = useState<DocTab[]>([{ key: 1, name: 'Dokument1.docx', dirty: false }]);
  const [activeKey, setActiveKey] = useState(1);
  const stash = useRef(new Map<number, { blob: Blob | null; handle: FileSystemFileHandle | null; props: DocProps }>());
  const tabSeq = useRef(1);
  const pristine = useRef(true); // unverändertes leeres Startdokument darf ersetzt werden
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

  const [update, setUpdate] = useState<null | (() => void)>(null);
  useEffect(() => registerServiceWorker((activate) => {
    setUpdate(() => activate);
    notify('Eine neue Version ist verfügbar.', false, { label: 'Aktualisieren', run: activate });
  }), [notify]);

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
    void readDocProps(blob).then(setProps);
    setBackstage(false);
  }, []);

  /** Aktuelles Dokument in seiner Registerkarte ablegen (vor dem Wechsel). */
  const stashCurrent = useCallback(async () => {
    if (!engine.current) return;
    const blob = await exportDocx(engine.current);
    stash.current.set(activeKey, { blob, handle: fileHandle.current, props });
    setTabs((t) => t.map((x) => (x.key === activeKey ? { ...x, name: nameRef.current, dirty: dirtyRef.current } : x)));
  }, [activeKey, props]);

  /** Dokument in neuer Registerkarte öffnen (unverändertes leeres Startdokument wird ersetzt). */
  const addDoc = useCallback(async (blob: Blob | null, name: string, handle: FileSystemFileHandle | null = null) => {
    if (pristine.current && !dirtyRef.current && tabs.length === 1) {
      setTabs([{ key: activeKey, name, dirty: false }]);
    } else {
      await stashCurrent();
      const key = ++tabSeq.current;
      setTabs((t) => [...t, { key, name, dirty: false }]);
      setActiveKey(key);
    }
    pristine.current = false;
    load(blob, name, false, handle);
  }, [activeKey, tabs.length, stashCurrent, load]);

  const switchDoc = useCallback(async (key: number) => {
    if (key === activeKey) return;
    await stashCurrent();
    const s = stash.current.get(key);
    const t = tabs.find((x) => x.key === key);
    setActiveKey(key);
    load(s?.blob ?? null, t?.name ?? 'Dokument.docx', !!t?.dirty, s?.handle ?? null);
  }, [activeKey, tabs, stashCurrent, load]);

  const closeDoc = useCallback(async (key: number) => {
    const t = tabs.find((x) => x.key === key);
    const isDirty = key === activeKey ? dirtyRef.current : t?.dirty;
    if (isDirty && !confirm(`„${t?.name}“ enthält ungespeicherte Änderungen. Trotzdem schließen?`)) return;
    const rest = tabs.filter((x) => x.key !== key);
    stash.current.delete(key);
    if (!rest.length) { pristine.current = true; setTabs([{ key, name: 'Dokument1.docx', dirty: false }]); load(await fetchTemplate('leer.docx'), 'Dokument1.docx'); return; }
    setTabs(rest);
    if (key === activeKey) {
      const next = rest[Math.max(0, tabs.findIndex((x) => x.key === key) - 1)];
      const s = stash.current.get(next.key);
      setActiveKey(next.key);
      load(s?.blob ?? null, next.name, next.dirty, s?.handle ?? null);
    }
  }, [tabs, activeKey, load]);

  // Name/Änderungsstatus der aktiven Registerkarte nachführen
  useEffect(() => { setTabs((t) => t.map((x) => (x.key === activeKey ? { ...x, name: doc.name, dirty } : x))); }, [doc.name, dirty, activeKey]);
  useEffect(() => { if (dirty) pristine.current = false; }, [dirty]);

  const openFile = useCallback((f: File | Blob, name: string, handle: FileSystemFileHandle | null = null) => {
    void addDoc(f, name, handle);
    void addRecent(name, f, handle).catch(() => {});
  }, [addDoc]);

  const open = useCallback(async () => {
    const picked = await pickDocx();
    if (picked) openFile(picked.file, picked.file.name, picked.handle);
  }, [openFile]);

  /** Neues Dokument aus einer Vorlage (Standard: leeres DIN-A4-Dokument) in neuer Registerkarte. */
  const newDoc = async (template = 'leer.docx', name = 'Dokument1.docx') => {
    const n = name === 'Dokument1.docx' ? `Dokument${tabSeq.current + (pristine.current ? 0 : 1)}.docx` : name;
    await addDoc(await fetchTemplate(template), n);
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
      const blob = await writeDocProps(await exportDocx(engine.current), props).catch(() => exportDocx(engine.current!));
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
  }, [doc.name, notify, props]);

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
      if (e.key === 'Escape' && (focusMode || readMode)) { setFocusMode(false); setReadMode(false); return; }
      // Befehlssuche: Alt+Q (wie Word) oder Strg+Q
      if ((e.altKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'q') { e.preventDefault(); setPalette(true); return; }
      if (e.key === 'F7' && e.shiftKey) { e.preventDefault(); setThesaurusOpen(true); return; }
      // Strg+K: eigener Link-Dialog (deutsch, mit Textmarken)
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k' && en) {
        e.preventDefault(); e.stopPropagation(); setTab('insert');
        setTimeout(() => document.querySelector<HTMLButtonElement>('.ribbon button[aria-label="Link"]')?.click(), 80);
        return;
      }
      if (e.ctrlKey && e.key === 'Tab' && tabs.length > 1) {
        e.preventDefault();
        const i = tabs.findIndex((x) => x.key === activeKey);
        void switchDoc(tabs[(i + (e.shiftKey ? tabs.length - 1 : 1)) % tabs.length].key);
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

  const setRulers = useCallback((on: boolean) => {
    setRulersState(on); saveSettings({ rulers: on });
    const e = engine.current as any;
    if (e && !!e.ui?.commands.get('ruler')?.getState?.().active !== on) runCommand(e, 'ruler');
  }, []);
  // Waagerechtes Lineal der Engine beim Laden an die Einstellung angleichen
  useEffect(() => {
    const t = setTimeout(() => { const e = engine.current as any; if (e && !!e.ui?.commands.get('ruler')?.getState?.().active !== rulers) runCommand(e, 'ruler'); }, 700);
    return () => clearTimeout(t);
  }, [doc.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const setReadMode = useCallback((on: boolean) => {
    setReadModeState(on);
    if (engine.current) runCommand(engine.current, 'document-mode', on ? 'viewing' : 'editing');
  }, []);

  const compareDocs = useCallback(async () => {
    const picked = await pickDocx();
    if (!picked || !engine.current) return;
    setToast({ text: 'Dokumente werden verglichen …', sticky: true });
    try {
      await compareWith(engine.current, picked.file);
      notify(`Verglichen mit „${picked.file.name}“: Unterschiede sind als Änderungen markiert (Überprüfen → Annehmen/Ablehnen).`);
      setTab('review');
    } catch (err) { console.error(err); notify(`Vergleich nicht möglich: ${(err as Error).message}`, true); }
  }, [notify]);

  const exportFile = useCallback(async (fmt: ExportFormat) => {
    if (!engine.current) return;
    const blob = await exportAs(engine.current, fmt);
    const name = doc.name.replace(/\.docx$/i, '') + { txt: '.txt', html: '.html', md: '.md' }[fmt];
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setBackstage(false);
    notify(`Exportiert: ${name} (Ordner Downloads)`);
  }, [doc.name, notify]);

  // ---------- Befehlssuche ----------
  const commands: PaletteCommand[] = (() => {
    const run = (id: string, payload?: unknown) => () => { if (engine.current) runCommand(engine.current, id as never, payload); };
    const ribbon = (t: TabId, aria: string) => () => {
      setTab(t);
      setTimeout(() => document.querySelector<HTMLButtonElement>(`.ribbon button[aria-label^="${aria}"]`)?.click(), 80);
    };
    const C = (group: string, label: string, run: () => void, keywords = ''): PaletteCommand => ({ group, label, run, keywords });
    return [
      C('Datei', 'Neues Dokument', () => void newDoc(), 'leer erstellen'), C('Datei', 'Öffnen', () => void open(), 'laden'),
      C('Datei', 'Speichern', () => void save(), 'sichern'), C('Datei', 'Speichern unter', () => setBackstage(true), 'kopie'),
      C('Datei', 'Als PDF exportieren', () => void print(), 'drucken'), C('Datei', 'Als Text exportieren', () => void exportFile('txt'), 'txt'),
      C('Datei', 'Als HTML exportieren', () => void exportFile('html'), 'webseite'), C('Datei', 'Als Markdown exportieren', () => void exportFile('md'), 'md'),
      C('Datei', 'Dokumenteigenschaften', () => setBackstage(true), 'titel autor stichwörter info'),
      C('Start', 'Fett', run('bold')), C('Start', 'Kursiv', run('italic')), C('Start', 'Unterstrichen', run('underline')),
      C('Start', 'Durchgestrichen', run('strikethrough')), C('Start', 'Formatierung löschen', run('clear-formatting')),
      C('Start', 'Aufzählungszeichen', run('bullet-list'), 'liste'), C('Start', 'Nummerierung', run('numbered-list'), 'liste'),
      C('Start', 'Zentrieren', run('text-align', 'center'), 'ausrichtung'), C('Start', 'Linksbündig', run('text-align', 'left')),
      C('Start', 'Rechtsbündig', run('text-align', 'right')), C('Start', 'Blocksatz', run('text-align', 'justify')),
      C('Start', 'Einzug vergrößern', run('indent-increase')), C('Start', 'Einzug verkleinern', run('indent-decrease')),
      C('Start', 'Überschrift 1', run('linked-style', 'Heading1'), 'formatvorlage'), C('Start', 'Überschrift 2', run('linked-style', 'Heading2'), 'formatvorlage'),
      C('Start', 'Überschrift 3', run('linked-style', 'Heading3'), 'formatvorlage'), C('Start', 'Standard', run('linked-style', 'Normal'), 'formatvorlage'),
      C('Start', 'Rückgängig', run('undo')), C('Start', 'Wiederholen', run('redo')),
      C('Start', 'Absatzrahmen', ribbon('start', 'Rahmenlinien'), 'rahmen linie'), C('Start', 'Absatzschattierung', ribbon('start', 'Schattierung'), 'hintergrund farbe'),
      C('Start', 'Nummerierungsformat', ribbon('start', 'Nummerierung wählen'), 'liste römisch buchstaben gliederung'),
      C('Einfügen', 'Seitenumbruch', insertPageBreak), C('Einfügen', 'Tabelle einfügen', ribbon('insert', 'Tabelle')),
      C('Einfügen', 'Bild einfügen', () => insertImage(), 'foto grafik'), C('Einfügen', 'Kopfzeile', ribbon('insert', 'Kopfzeile')),
      C('Einfügen', 'Fußzeile', ribbon('insert', 'Fußzeile')), C('Einfügen', 'Seitenzahl', ribbon('insert', 'Seitenzahl'), 'seite von'),
      C('Einfügen', 'Datum', ribbon('insert', 'Datum')), C('Einfügen', 'Symbol', ribbon('insert', 'Symbol'), 'sonderzeichen euro'),
      C('Layout', 'Seite einrichten', ribbon('layout', 'Seite einrichten'), 'papier format ränder'), C('Layout', 'Seitenränder', ribbon('layout', 'Seitenränder')),
      C('Layout', 'Hoch-/Querformat', ribbon('layout', 'Ausrichtung'), 'querformat hochformat'), C('Layout', 'Papierformat', ribbon('layout', 'Format'), 'a4 a5 a3'),
      C('Layout', 'Spalten', ribbon('layout', 'Spalten')), C('Layout', 'Absatz …', ribbon('layout', 'Absatz …'), 'abstand einzug zeilenabstand'),
      C('Layout', 'Tabstopps', ribbon('layout', 'Tabstopps'), 'tabulator'), C('Layout', 'Wasserzeichen', ribbon('layout', 'Wasserzeichen'), 'entwurf vertraulich'),
      C('Verweise', 'Inhaltsverzeichnis', ribbon('refs', 'Inhaltsverzeichnis')), C('Verweise', 'Fußnote einfügen', ribbon('refs', 'Fußnote')),
      C('Verweise', 'Beschriftung einfügen', ribbon('refs', 'Beschriftung'), 'abbildung tabelle'),
      C('Verweise', 'Abbildungsverzeichnis', ribbon('refs', 'Abbildungs')), C('Verweise', 'Querverweis', ribbon('refs', 'Querverweis'), 'verweis'),
      C('Verweise', 'Zitat einfügen', ribbon('refs', 'Zitat einfügen'), 'quelle literatur'), C('Verweise', 'Literaturverzeichnis', ribbon('refs', 'Literatur'), 'bibliographie quellen'),
      C('Verweise', 'Indexeintrag festlegen', ribbon('refs', 'Eintrag festlegen'), 'stichwort'), C('Verweise', 'Stichwortverzeichnis einfügen', ribbon('refs', 'Index einfügen'), 'index'),
      C('Verweise', 'Fußnoten-Optionen', ribbon('refs', 'Optionen'), 'endnote format'),
      C('Einfügen', 'Link', ribbon('insert', 'Link'), 'hyperlink url verknüpfung'), C('Einfügen', 'Textmarke', ribbon('insert', 'Textmarke'), 'lesezeichen anker'),
      C('Einfügen', 'Formularfeld', ribbon('insert', 'Formular'), 'kontrollkästchen auswahlliste datum textfeld'),
      C('Einfügen', 'Text in Tabelle umwandeln', ribbon('insert', 'Text in Tabelle'), 'konvertieren'),
      C('Layout', 'Seitenoptionen', ribbon('layout', 'Seiten'), 'erste seite anders gerade ungerade seitenzahlformat römisch'),
      C('Layout', 'Zeilennummern', ribbon('layout', 'Zeilen'), 'zeilennummerierung'), C('Layout', 'Seitenrahmen', ribbon('layout', 'Seiten­rahmen'), 'rahmen'),
      C('Überprüfen', 'Kommentare anzeigen', () => setCommentsOpen(true), 'antworten erledigt'), C('Überprüfen', 'Bearbeitung einschränken', ribbon('review', 'Bearbeitung einschränken'), 'schützen schreibschutz'),
      C('Start', 'Neue Formatvorlage', ribbon('start', 'Formatvorlagen verwalten'), 'stil'),
      C('Überprüfen', 'Thesaurus', () => setThesaurusOpen(true), 'synonym'), C('Überprüfen', 'Rechtschreibung ein/aus', () => void setSpellcheck(!spellcheck)),
      C('Überprüfen', 'Neuer Kommentar', ribbon('review', 'Neuer Kommentar')), C('Überprüfen', 'Änderungen nachverfolgen', ribbon('review', 'Änderungen nachverfolgen')),
      C('Überprüfen', 'Dokumente vergleichen', () => void compareDocs(), 'unterschiede'), C('Überprüfen', 'Wörter zählen', () => setShowCounts(true), 'statistik'),
      C('Ansicht', 'Suchen', () => { setNavOpen(true); setFocusSearch((n) => n + 1); }), C('Ansicht', 'Ersetzen', () => { setNavOpen(true); setReplaceMode(true); setFocusSearch((n) => n + 1); }),
      C('Ansicht', 'Navigationsbereich', () => setNavOpen(true), 'gliederung'), C('Ansicht', 'Lineal ein/aus', () => setRulers(!rulers)),
      C('Ansicht', 'Lesemodus', () => setReadMode(true)), C('Ansicht', 'Fokusmodus', () => setFocusMode(true), 'ablenkungsfrei'),
    ];
  })();

  const restore = () => {
    if (!recovery) return;
    const d = recovery;
    setRecovery(null);
    load(d.blob, d.name, true);
  };
  const discardRecovery = () => { setRecovery(null); void clearDraft(); };

  return (
    <SuperDocUIProvider>
     <AppContext.Provider value={{ notify, image, setImage, navOpen, setNavOpen, insertImage, spellcheck, setSpellcheck, thesaurusOpen, setThesaurusOpen, commentsOpen, setCommentsOpen, rulers, setRulers, setFocusMode, readMode, setReadMode, compareDocs: () => void compareDocs() }}>
      <div className={`app${focusMode ? ' focus-mode' : ''}${readMode ? ' read-mode' : ''}`}>
        <TitleBar name={doc.name} linked={hasHandle} dirty={dirty} autoSavedAt={autoSavedAt} onSave={() => void save()}
          onUpdate={update ? () => { if (!dirtyRef.current || window.confirm('Blatt wird neu geladen. Nicht gespeicherte Änderungen werden danach zur Wiederherstellung angeboten. Jetzt aktualisieren?')) update(); } : undefined} />
        <Ribbon tab={tab} onTab={setTab} onFile={() => setBackstage(true)} onSearch={() => setPalette(true)} />
        {readMode && <div className="mode-bar">Lesemodus <button className="btn small" onClick={() => setReadMode(false)}>Bearbeiten</button></div>}
        <DocTabs tabs={tabs} active={activeKey} onSelect={(k) => void switchDoc(k)} onClose={(k) => void closeDoc(k)} onNew={() => void newDoc()} />
        {recovery && (
          <div className="infobar" role="alert">
            <strong>Wiederherstellung:</strong>
            <span>Nicht gespeicherte Änderungen an „{recovery.name}“ vom {new Date(recovery.savedAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}.</span>
            <button className="btn primary" onClick={restore}>Wiederherstellen</button>
            <button className="btn" onClick={discardRecovery}>Verwerfen</button>
          </div>
        )}
        <div className="workspace">
        {rulers && <VerticalRuler engine={() => engine.current} revision={revision}
          onMargins={(top, bottom) => { if (engine.current) void setMargins(engine.current, { top: top / 2.54, bottom: bottom / 2.54 }).then(() => setRevision((r) => r + 1)).catch((err) => notify((err as Error).message, true)); }} />}
        {navOpen && <NavPane onClose={() => { setNavOpen(false); setReplaceMode(false); }} revision={revision} focusSearch={focusSearch} replace={replaceMode} onReplaceToggle={setReplaceMode} />}
        {doc.id > 0 && <EditorHost
          key={doc.id}
          document={doc.blob}
          spellcheck={spellcheck}
          onReady={(e) => { engine.current = e; (window as any).__engine = e; setTimeout(() => { ready.current = true; }, 300); }}
          onUpdate={() => { if (ready.current) { setDirty(true); dirtyRef.current = true; scheduleDraft(); setRevision((r) => r + 1); } }}
          onPageCount={setPages}
        />}
        {thesaurusOpen && <ThesaurusPane onClose={() => setThesaurusOpen(false)} />}
        {commentsOpen && <CommentsPane onClose={() => setCommentsOpen(false)} />}
        </div>
        {focusMode && <button className="focus-exit" onClick={() => setFocusMode(false)}>Fokusmodus beenden (Esc)</button>}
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
            // Mit gespeichertem Handle die aktuelle Fassung vom Gerät laden (Strg+S überschreibt dann wieder)
            if (r.handle && await ensureWritePermission(r.handle).catch(() => false)) {
              try { const f = await r.handle.getFile(); openFile(f, f.name, r.handle); return; } catch { /* Datei verschoben/gelöscht */ }
            }
            openFile(r.blob, r.name);
          }}
          onSave={(n) => void save(n, 'saveAs')} onShare={(n) => void save(n, 'share')} onPrint={() => void print()}
          props={props} onProps={(p) => { setProps(p); setDirty(true); }} onExport={(f) => void exportFile(f)} onCompare={() => { setBackstage(false); void compareDocs(); }} />
      )}
      {palette && <CommandPalette commands={commands} onClose={() => setPalette(false)} />}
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
