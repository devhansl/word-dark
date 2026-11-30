/** Datei-Ansicht (wie „Datei“ in Word): Neu, Öffnen, Speichern, Teilen. */
import { useState } from 'react';
import { ArrowLeft, FilePlus2, FolderOpen, Save, Share2, Info } from 'lucide-react';
import { canShareFiles } from '../lib/files';

export type BackstageView = 'home' | 'save' | 'info';

interface Props {
  name: string;
  onClose: () => void;
  onNew: () => void;
  onOpen: () => void;
  onSave: (name: string) => void;
  onShare: (name: string) => void;
}

export function Backstage({ name, onClose, onNew, onOpen, onSave, onShare }: Props) {
  const [view, setView] = useState<BackstageView>('home');
  const [fileName, setFileName] = useState(name);
  const share = canShareFiles();
  return (
    <div className="backstage" role="dialog" aria-label="Datei">
      <nav>
        <button className="back" onClick={onClose}><ArrowLeft /> Zurück</button>
        <button onClick={() => setView('home')}><FilePlus2 /> Start</button>
        <button onClick={onOpen}><FolderOpen /> Öffnen</button>
        <button onClick={() => setView('save')}><Save /> Speichern unter</button>
        <button onClick={() => setView('info')}><Info /> Info</button>
      </nav>
      <main>
        {view === 'home' && (
          <>
            <h1>Start</h1>
            <div className="tiles">
              <button className="tile" onClick={onNew}><div className="thumb" />Leeres Dokument</button>
              <button className="tile" onClick={onOpen}><FolderOpen size={48} strokeWidth={1.2} style={{ margin: '41px 0' }} />Öffnen …</button>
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
            </div>
            <p className="hint">
              Auf dem Tablet landet die Datei im Ordner „Downloads“. Über „Teilen“ kannst du sie direkt in
              „Eigene Dateien“, OneDrive oder eine E-Mail übergeben.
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
