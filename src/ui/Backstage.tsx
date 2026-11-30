/** Datei-Ansicht (wie „Datei“ in Word): Neu, Öffnen, Zuletzt verwendet, Speichern, PDF, Info. */
import { useState } from 'react';
import { ArrowLeft, FileCode, FileDown, FilePlus2, FileText, FolderOpen, GitCompareArrows, Info, Save, Share2 } from 'lucide-react';
import type { DocProps } from '../lib/docprops';
import type { ExportFormat } from '../engine/docops4';
import { canShareFiles } from '../lib/files';
import type { RecentDoc } from '../lib/storage';
import { clearLog, getLog, logReport } from '../lib/diaglog';

/** Vorlagen in public/vorlagen (mit Word erzeugt, DIN A4, deutsch). */
export const TEMPLATES: [file: string, label: string, docName: string, hint: string][] = [
  ['leer.docx', 'Leeres Dokument', 'Dokument1.docx', 'DIN A4'],
  ['brief-din5008.docx', 'Brief', 'Brief.docx', 'DIN 5008, Form B'],
  ['bericht.docx', 'Bericht', 'Bericht.docx', 'Titel, Überschriften'],
  ['protokoll.docx', 'Protokoll', 'Protokoll.docx', 'Tabelle, Aufgaben'],
  ['bewerbung.docx', 'Bewerbung', 'Anschreiben.docx', 'Anschreiben, DIN 5008'],
  ['lebenslauf.docx', 'Lebenslauf', 'Lebenslauf.docx', 'Tabellarisch, ATS-tauglich'],
];

type View = 'home' | 'save' | 'export' | 'info';

interface Props {
  name: string;
  recent: RecentDoc[];
  onClose: () => void;
  onNew: (template: string, name: string) => void;
  onOpen: () => void;
  onOpenRecent: (r: RecentDoc) => void | Promise<void>;
  onSave: (name: string) => void;
  onShare: (name: string) => void;
  onPrint: () => void;
  props: DocProps;
  onProps: (p: DocProps) => void;
  onExport: (f: ExportFormat) => void;
  onCompare: () => void;
}

const when = (t: number) => new Date(t).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
const kb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);

export function Backstage({ name, recent, onClose, onNew, onOpen, onOpenRecent, onSave, onShare, onPrint, props, onProps, onExport, onCompare }: Props) {
  const [view, setView] = useState<View>('home');
  const [fileName, setFileName] = useState(name);
  const share = canShareFiles();
  return (
    <div className="backstage" role="dialog" aria-label="Datei">
      <nav>
        <button className="back" onClick={onClose}><ArrowLeft /> Zurück</button>
        <button className={view === 'home' ? 'on' : ''} onClick={() => setView('home')}><FilePlus2 /> Start</button>
        <button onClick={onOpen}><FolderOpen /> Öffnen</button>
        <button className={view === 'save' ? 'on' : ''} onClick={() => setView('save')}><Save /> Speichern unter</button>
        <button className={view === 'export' ? 'on' : ''} onClick={() => setView('export')}><FileDown /> Exportieren</button>
        <button className={view === 'info' ? 'on' : ''} onClick={() => setView('info')}><Info /> Info</button>
      </nav>
      <main>
        {view === 'home' && (
          <>
            <h1>Start</h1>
            <div className="tiles">
              {TEMPLATES.map(([file, label, docName, hint]) => (
                <button key={file} className="tile" onClick={() => onNew(file, docName)}>
                  <div className={`thumb t-${file.replace('.docx', '')}`}><i /><i /><i /><i /></div>
                  <span>{label}</span><span className="tile-hint">{hint}</span>
                </button>
              ))}
              <button className="tile" onClick={onOpen}><FolderOpen size={48} strokeWidth={1.2} style={{ margin: '41px 0' }} />Öffnen …<span className="tile-hint">DOCX vom Gerät</span></button>
            </div>
            <h2>Zuletzt verwendet</h2>
            {recent.length === 0 && <p className="hint">Noch keine Dokumente. Geöffnete und gespeicherte Dokumente erscheinen hier und bleiben offline verfügbar.</p>}
            <div className="recent">
              {recent.map((r) => (
                <button key={r.name} className="recent-row" onClick={() => onOpenRecent(r)}>
                  <FileText /><span className="r-name">{r.name}</span>
                  <span className="r-meta">{when(r.openedAt)}</span><span className="r-meta">{kb(r.size)}</span>
                </button>
              ))}
            </div>
          </>
        )}
        {view === 'save' && (
          <>
            <h1>Speichern unter</h1>
            <label className="field">
              Dateiname
              <input value={fileName} onChange={(e) => setFileName(e.target.value)} />
            </label>
            <div className="actions">
              <button className="btn primary" onClick={() => onSave(fileName)}><Save /> Als DOCX speichern</button>
              {share && <button className="btn" onClick={() => onShare(fileName)}><Share2 /> Teilen …</button>}
              <button className="btn" onClick={onPrint}><FileDown /> Als PDF exportieren</button>
            </div>
            <p className="hint">
              Auf dem Tablet landet die DOCX-Datei im Ordner „Downloads“. Über „Teilen“ kannst du sie direkt an
              „Eigene Dateien“, OneDrive oder eine E-Mail übergeben. Für PDF im Druckdialog „Als PDF speichern“ wählen.
            </p>
          </>
        )}
        {view === 'export' && (
          <>
            <h1>Exportieren</h1>
            <div className="tiles">
              <button className="tile" onClick={onPrint}><FileDown size={40} strokeWidth={1.2} style={{ margin: '20px 0' }} /><span>PDF</span><span className="tile-hint">über „Als PDF speichern“</span></button>
              <button className="tile" onClick={() => onExport('txt')}><FileText size={40} strokeWidth={1.2} style={{ margin: '20px 0' }} /><span>Nur Text</span><span className="tile-hint">.txt</span></button>
              <button className="tile" onClick={() => onExport('html')}><FileCode size={40} strokeWidth={1.2} style={{ margin: '20px 0' }} /><span>Webseite</span><span className="tile-hint">.html</span></button>
              <button className="tile" onClick={() => onExport('md')}><FileCode size={40} strokeWidth={1.2} style={{ margin: '20px 0' }} /><span>Markdown</span><span className="tile-hint">.md</span></button>
            </div>
            <h2>Vergleichen</h2>
            <p className="hint">Eine andere Fassung dieses Dokuments wählen – Unterschiede werden als nachverfolgte Änderungen markiert.</p>
            <div className="actions"><button className="btn" onClick={onCompare}><GitCompareArrows /> Mit Datei vergleichen …</button></div>
          </>
        )}
        {view === 'info' && (
          <>
            <h1>Info</h1>
            <h2>Eigenschaften</h2>
            <div className="props-grid">
              {([['title', 'Titel'], ['subject', 'Thema'], ['creator', 'Autor'], ['keywords', 'Stichwörter'], ['description', 'Kommentare']] as [keyof DocProps, string][]).map(([k, l]) => (
                <label key={k}>{l}<input value={props[k]} aria-label={l} onChange={(e) => onProps({ ...props, [k]: e.target.value })} /></label>
              ))}
            </div>
            <p className="hint">Die Eigenschaften werden beim nächsten Speichern in die Datei geschrieben (in Word unter Datei → Informationen sichtbar).</p>
            <p className="hint">Blatt – Offline-Editor für DOCX-Dateien. Alle Dokumente bleiben auf diesem Gerät.</p>
            <p className="hint">Version {__APP_VERSION__}</p>
            <LogView />
          </>
        )}
      </main>
    </div>
  );
}

/** Fehlerprotokoll anzeigen, kopieren, teilen. */
function LogView() {
  const [n, setN] = useState(0);
  const [msg, setMsg] = useState('');
  const entries = getLog().slice(-80).reverse();
  const copy = async () => {
    try { await navigator.clipboard.writeText(logReport()); setMsg('Protokoll kopiert – z. B. in eine E-Mail einfügen.'); }
    catch { setMsg('Kopieren nicht möglich – bitte „Teilen“ verwenden.'); }
  };
  const share = async () => { try { await navigator.share({ title: 'Blatt – Protokoll', text: logReport() }); } catch { /* abgebrochen */ } };
  return (
    <>
      <h2>Fehlerprotokoll</h2>
      <p className="hint">Hilft bei der Fehlersuche: Bei Problemen hier „Kopieren“ oder „Teilen“ antippen und den Text senden. Es enthält keine Dokumentinhalte.</p>
      <div className="actions">
        <button className="btn" onClick={() => void copy()}>Kopieren</button>
        {'share' in navigator && <button className="btn" onClick={() => void share()}>Teilen …</button>}
        <button className="btn" onClick={() => { clearLog(); setN(n + 1); setMsg('Protokoll geleert.'); }}>Leeren</button>
      </div>
      {msg && <p className="hint">{msg}</p>}
      <pre className="log">{entries.length ? entries.map((e) => `${new Date(e.t).toLocaleString('de-DE')}  [${e.level}]  ${e.msg}`).join(String.fromCharCode(10)) : 'Keine Einträge.'}</pre>
    </>
  );
}
