/** Arbeitsbereich: senkrechtes Lineal, Befehlssuche, Dokument-Registerkarten. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { FilePlus2, Search, X } from 'lucide-react';
import type { Engine } from '../engine/engine';
import { getZoom } from '../engine/engine';
import { listSections } from '../engine/docops';

// ---------- Senkrechtes Lineal ----------
/**
 * Zeigt für die Seite in der Bildschirmmitte ein Zentimeter-Lineal mit grau hinterlegten Rändern (wie Word).
 * Zahlen zählen ab dem oberen Seitenrand nach oben und unten.
 */
export function VerticalRuler({ engine, revision }: { engine: () => Engine | null; revision: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const margins = useRef<{ top: number; bottom: number; height: number }[]>([]);
  const [geo, setGeo] = useState<{ top: number; height: number; mTop: number; mBottom: number; hCm: number } | null>(null);

  useEffect(() => {
    const e = engine();
    if (!e) return;
    void listSections(e).then((s) => { margins.current = s.map((x) => ({ top: x.margins.top * 2.54, bottom: x.margins.bottom * 2.54, height: x.height * 2.54 })); }).catch(() => {});
  }, [engine, revision]);

  useEffect(() => {
    let raf = 0, last = '';
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const box = ref.current?.getBoundingClientRect();
      const canvas = document.querySelector<HTMLElement>('.canvas');
      if (!box || !canvas) return;
      const mid = canvas.getBoundingClientRect().top + canvas.clientHeight / 2;
      let page: DOMRect | null = null, best = Infinity;
      canvas.querySelectorAll<HTMLElement>('.sd-host .superdoc-page').forEach((p) => {
        const r = p.getBoundingClientRect();
        const d = mid < r.top ? r.top - mid : mid > r.bottom ? mid - r.bottom : 0;
        if (d < best) { best = d; page = r; }
      });
      if (!page) return;
      const pr = page as DOMRect;
      const m = margins.current[0] ?? { top: 2.5, bottom: 2, height: 29.7 };
      // Seitenhöhe in cm aus Seitenverhältnis (Hoch-/Querformat) bestimmen
      const hCm = pr.height > pr.width ? Math.max(m.height, 1) : Math.min(m.height, 21) || 21;
      const g = { top: pr.top - box.top, height: pr.height, mTop: m.top, mBottom: m.bottom, hCm };
      const k = JSON.stringify(g);
      if (k !== last) { last = k; setGeo(g); }
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, []);

  const ticks = useMemo(() => {
    if (!geo) return null;
    const pxPerCm = geo.height / geo.hCm;
    const out: React.ReactElement[] = [];
    for (let q = 0; q <= geo.hCm * 4; q++) {
      const cm = q / 4, y = geo.top + cm * pxPerCm;
      const rel = cm - geo.mTop;
      const whole = Math.abs(rel - Math.round(rel)) < 0.01;
      if (whole && Math.round(rel) !== 0) {
        out.push(<text key={`t${q}`} x="11" y={y + 3} textAnchor="middle">{Math.abs(Math.round(rel))}</text>);
      } else {
        const w = q % 2 === 0 ? 6 : 3;
        out.push(<line key={`l${q}`} x1={11 - w / 2} x2={11 + w / 2} y1={y} y2={y} />);
      }
    }
    return { pxPerCm, out };
  }, [geo]);

  return (
    <div className="vruler" ref={ref} aria-hidden="true" title="Senkrechtes Lineal (cm)">
      {geo && ticks && (
        <svg width="22" height="100%">
          <rect x="3" y={geo.top} width="16" height={geo.height} className="vr-margin" />
          <rect x="3" y={geo.top + geo.mTop * ticks.pxPerCm} width="16" height={geo.height - (geo.mTop + geo.mBottom) * ticks.pxPerCm} className="vr-body" />
          <g className="vr-ticks">{ticks.out}</g>
        </svg>
      )}
    </div>
  );
}

// ---------- Befehlssuche ----------
export interface PaletteCommand { label: string; keywords?: string; group: string; run: () => void; }

const norm = (s: string) => s.toLocaleLowerCase('de-DE').normalize('NFD').replace(/[̀-ͯ]/g, '');

export function CommandPalette({ commands, onClose }: { commands: PaletteCommand[]; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const list = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    return commands.filter((c) => { const h = norm(`${c.label} ${c.keywords ?? ''} ${c.group}`); return words.every((w) => h.includes(w)); }).slice(0, 12);
  }, [q, commands]);
  useEffect(() => setI(0), [q]);
  const run = (c?: PaletteCommand) => { if (!c) return; onClose(); setTimeout(c.run, 30); };
  return (
    <div className="palette-backdrop" onMouseDown={onClose}>
      <div className="palette" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Befehle suchen">
        <div className="palette-input"><Search />
          <input autoFocus value={q} placeholder="Was möchten Sie tun? (z. B. „Wasserzeichen“, „Querformat“)" aria-label="Befehl suchen"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(x + 1, list.length - 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(x - 1, 0)); }
              else if (e.key === 'Enter') { e.preventDefault(); run(list[i]); }
              else if (e.key === 'Escape') onClose();
            }} />
        </div>
        <div className="palette-list">
          {list.map((c, k) => (
            <button key={c.group + c.label} className={k === i ? 'on' : ''} onMouseEnter={() => setI(k)} onClick={() => run(c)}>
              <span>{c.label}</span><em>{c.group}</em>
            </button>
          ))}
          {!list.length && <p className="hint">Kein Befehl gefunden.</p>}
        </div>
      </div>
    </div>
  );
}

// ---------- Dokument-Registerkarten ----------
export interface DocTab { key: number; name: string; dirty: boolean; }

export function DocTabs({ tabs, active, onSelect, onClose, onNew }: {
  tabs: DocTab[]; active: number; onSelect: (k: number) => void; onClose: (k: number) => void; onNew: () => void;
}) {
  if (tabs.length < 2) return null;
  return (
    <div className="doctabs" role="tablist" aria-label="Geöffnete Dokumente">
      {tabs.map((t) => (
        <div key={t.key} role="tab" aria-selected={t.key === active} className={`doctab${t.key === active ? ' on' : ''}`} onClick={() => onSelect(t.key)} title={t.name}>
          <span className="dt-name">{t.dirty ? '• ' : ''}{t.name}</span>
          <button className="dt-close" aria-label={`${t.name} schließen`} onClick={(e) => { e.stopPropagation(); onClose(t.key); }}><X /></button>
        </div>
      ))}
      <button className="doctab-new" aria-label="Neues Dokument" title="Neues Dokument (Strg+N)" onClick={onNew}><FilePlus2 /></button>
    </div>
  );
}

/** Aktuelle Zoomstufe (für Lineal und Tests). */
export const currentZoom = (e: Engine | null) => getZoom(e);
