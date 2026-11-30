/** Titelleiste und Statusleiste. */
import { Redo2, Save, Undo2 } from 'lucide-react';
import { useSuperDocCommand, useSuperDocZoom } from 'superdoc/ui/react';
import { useEffect, useState } from 'react';
import { Btn } from './controls';
import type { Counts } from '../engine/docops3';
import { clampZoom, ZOOM_MAX, ZOOM_MIN } from '../lib/zoom';

const hhmm = (t: number) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

export function TitleBar({ name, linked, dirty, autoSavedAt, onSave, onUpdate }: { name: string; linked: boolean; dirty: boolean; autoSavedAt: number | null; onSave: () => void; onUpdate?: () => void }) {
  const undo = useSuperDocCommand('undo');
  const redo = useSuperDocCommand('redo');
  return (
    <header className="titlebar">
      <img className="logo" src="./icons/icon-192.png" alt="" />
      <span className="appname">Blatt</span>
      <div className="qa">
        <Btn icon={Save} label="Speichern (Strg+S)" onClick={onSave} />
        <Btn icon={Undo2} label="Rückgängig (Strg+Z)" disabled={!undo.enabled} onClick={() => undo.execute()} />
        <Btn icon={Redo2} label="Wiederholen (Strg+Y)" disabled={!redo.enabled} onClick={() => redo.execute()} />
      </div>
      <span className="docname" title={linked ? `${name} – Strg+S speichert direkt in diese Datei` : name}>{name}</span>
      {linked && <span className="linked" title="Mit Datei auf dem Gerät verbunden: Strg+S überschreibt sie">● Datei</span>}
      <span className={`state${dirty ? ' dirty' : ''}`}
        title={dirty ? 'Änderungen sind noch nicht als Datei gespeichert. Eine automatische Sicherung liegt lokal auf dem Gerät.' : undefined}>
        {dirty ? `• Nicht gespeichert${autoSavedAt ? ` · gesichert ${hhmm(autoSavedAt)}` : ''}` : 'Gespeichert'}
      </span>
      <span className="spacer" />
      {onUpdate && <button className="update-pill" onClick={onUpdate} title="Neue Version von Blatt laden">Update verfügbar – neu laden</button>}
    </header>
  );
}

/** Aktuelle Seite: die Seite in der Mitte des sichtbaren Bereichs. */
function useCurrentPage() {
  const [page, setPage] = useState(1);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const canvas = document.querySelector<HTMLElement>('.canvas');
      if (!canvas) return;
      const mid = canvas.getBoundingClientRect().top + canvas.clientHeight / 2;
      let best = 1, dist = Infinity;
      canvas.querySelectorAll<HTMLElement>('.sd-host .superdoc-page').forEach((p) => {
        const r = p.getBoundingClientRect();
        const d = mid < r.top ? r.top - mid : mid > r.bottom ? mid - r.bottom : 0;
        if (d < dist) { dist = d; best = Number(p.dataset.pageNumber) || best; }
      });
      setPage((old) => (old === best ? old : best));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    // Scrollen aller Elemente erfassen (Arbeitsfläche wird bei neuem Dokument ersetzt)
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    const t = setInterval(onScroll, 1500);
    onScroll();
    return () => { document.removeEventListener('scroll', onScroll, { capture: true }); clearInterval(t); cancelAnimationFrame(raf); };
  }, []);
  return page;
}

export function StatusBar({ pages, counts, onCounts }: { pages: number; counts: Counts | null; onCounts: () => void }) {
  const current = useCurrentPage();
  const zoom = useSuperDocZoom();
  const cmd = useSuperDocCommand('zoom');
  const value = Math.round(zoom.value || 100);
  const set = (v: number) => cmd.execute(clampZoom(v));
  return (
    <footer className="statusbar">
      <span>{pages > 0 ? `Seite ${Math.min(current, pages)} von ${pages}` : ''}</span>
      {counts && <button className="sb-btn" onClick={onCounts} title="Wortanzahl">{counts.words.toLocaleString('de-DE')} {counts.words === 1 ? 'Wort' : 'Wörter'}</button>}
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
