/** Datei-Ansicht (wie „Datei“ in Word): Neu, Öffnen, Zuletzt verwendet, Speichern, PDF, Info. */
import { useState } from 'react';
import { ArrowLeft, FileDown, FilePlus2, FileText, FolderOpen, Info, Save, Share2 } from 'lucide-react';
import { canShareFiles } from '../lib/files';
import type { RecentDoc } from '../lib/storage';

type View = 'home' | 'save' | 'info';

interface Props {
  name: string;
  recent: RecentDoc[];
  onClose: () => void;
  onNew: () => void;
  onOpen: () => void;
  onOpenRecent: (r: RecentDoc) => void;
  onSave: (name: string) => void;
  onShare: (name: string) => void;
  onPrint: () => void;
}

const when = (t: number) => new Date(t).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
const kb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);

export function Backstage({ name, recent, onClose, onNew, onOpen, onOpenRecent, onSave, onShare, onPrint }: Props) {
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
        <button onClick={onPrint}><FileDown /> Als PDF exportieren</button>
        <button className={view === 'info' ? 'on' : ''} onClick={() => setView('info')}><Info /> Info</button>
      </nav>
      <main>
        {view === 'home' && (
          <>
            <h1>Start</h1>
            <div className="tiles">
              <button className="tile" onClick={onNew}><div className="thumb" />Leeres Dokument</button>
              <button className="tile" onClick={onOpen}><FolderOpen size={48} strokeWidth={1.2} style={{ margin: '41px 0' }} />Öffnen …</button>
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
        {view === 'info' && (
          <>
            <h1>Info</h1>
            <p className="hint">Word Dark – Offline-Editor für DOCX-Dateien. Alle Dokumente bleiben auf diesem Gerät.</p>
            <p className="hint">Version {__APP_VERSION__}</p>
          </>
        )}
      </main>
    </div>
  );
}
