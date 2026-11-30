/** Titelleiste und Statusleiste. */
import { Redo2, Save, Undo2 } from 'lucide-react';
import { useSuperDocCommand, useSuperDocZoom } from 'superdoc/ui/react';
import { Btn } from './controls';
import { clampZoom, ZOOM_MAX, ZOOM_MIN } from '../lib/zoom';

const hhmm = (t: number) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

export function TitleBar({ name, dirty, autoSavedAt, onSave }: { name: string; dirty: boolean; autoSavedAt: number | null; onSave: () => void }) {
  const undo = useSuperDocCommand('undo');
  const redo = useSuperDocCommand('redo');
  return (
    <header className="titlebar">
      <img className="logo" src="./icons/icon-192.png" alt="" />
      <div className="qa">
        <Btn icon={Save} label="Speichern (Strg+S)" onClick={onSave} />
        <Btn icon={Undo2} label="Rückgängig (Strg+Z)" disabled={!undo.enabled} onClick={() => undo.execute()} />
        <Btn icon={Redo2} label="Wiederholen (Strg+Y)" disabled={!redo.enabled} onClick={() => redo.execute()} />
      </div>
      <span className="docname" title={name}>{name}</span>
      <span className={`state${dirty ? ' dirty' : ''}`}
        title={dirty ? 'Änderungen sind noch nicht als Datei gespeichert. Eine automatische Sicherung liegt lokal auf dem Gerät.' : undefined}>
        {dirty ? `• Nicht gespeichert${autoSavedAt ? ` · gesichert ${hhmm(autoSavedAt)}` : ''}` : 'Gespeichert'}
      </span>
      <span className="spacer" />
    </header>
  );
}

export function StatusBar({ pages }: { pages: number }) {
  const zoom = useSuperDocZoom();
  const cmd = useSuperDocCommand('zoom');
  const value = Math.round(zoom.value || 100);
  const set = (v: number) => cmd.execute(clampZoom(v));
  return (
    <footer className="statusbar">
      <span>{pages > 0 ? `${pages} ${pages === 1 ? 'Seite' : 'Seiten'}` : ''}</span>
      <span>Deutsch (Deutschland)</span>
      <span className="spacer" />
      <div className="zoom">
        <button aria-label="Verkleinern" onClick={() => set(value - 10)}>−</button>
        <input type="range" min={ZOOM_MIN} max={ZOOM_MAX} step={5} value={value}
          aria-label="Zoom" onChange={(e) => set(Number(e.target.value))} />
        <button aria-label="Vergrößern" onClick={() => set(value + 10)}>+</button>
        <span style={{ width: 40, textAlign: 'right' }}>{value} %</span>
      </div>
    </footer>
  );
}
