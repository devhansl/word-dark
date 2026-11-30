/** Arbeitsbereich: senkrechtes Lineal, Befehlssuche, Dokument-Registerkarten. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { FilePlus2, Search, X } from 'lucide-react';
import type { Engine } from '../engine/engine';
import { getZoom } from '../engine/engine';
import { listSections } from '../engine/docops';

// ---------- Senkrechtes Lineal ----------
/**
 * Senkrechtes Lineal im Stil des waagerechten Lineals der Engine: Zentimeter ab Seitenoberkante,
 * Teilstriche je halben Zentimeter, ziehbare Randmarken für oberen und unteren Seitenrand.
 */
export function VerticalRuler({ engine, revision, onMargins }: {
  engine: () => Engine | null; revision: number; onMargins: (top: number, bottom: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const sec = useRef({ top: 2.5, bottom: 2, height: 29.7 });
  const [geo, setGeo] = useState<{ top: number; height: number } | null>(null);
  const [drag, setDrag] = useState<null | { which: 'top' | 'bottom'; cm: number }>(null);
  const [, setLoaded] = useState(0);

  useEffect(() => {
    const e = engine();
    if (!e) return;
    void listSections(e).then((s) => {
      const x = s[0];
      if (x) { sec.current = { top: x.margins.top * 2.54, bottom: x.margins.bottom * 2.54, height: x.height * 2.54 }; setLoaded((n) => n + 1); }
    }).catch(() => {});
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
      const g = { top: Math.round(pr.top - box.top), height: Math.round(pr.height) };
      const k = `${g.top}|${g.height}`;
      if (k !== last) { last = k; setGeo(g); }
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, []);

  if (!geo) return <div className="vruler" ref={ref} aria-hidden="true" />;
  const hCm = sec.current.height || 29.7;
  const px = geo.height / hCm; // Pixel je Zentimeter (inkl. Zoom)
  const topCm = drag?.which === 'top' ? drag.cm : sec.current.top;
  const botCm = drag?.which === 'bottom' ? drag.cm : sec.current.bottom;
  const els: React.ReactElement[] = [];
  for (let h = 0; h <= Math.floor(hCm * 4); h++) {
    const y = geo.top + (h / 4) * px;
    if (h % 4 === 0) {
      if (h > 0 && h / 4 < hCm) els.push(<span key={`n${h}`} className="vr-num" style={{ top: y }}>{h / 4}</span>);
    } else els.push(<i key={`t${h}`} className={h % 2 === 0 ? 'vr-tick half' : 'vr-tick quarter'} style={{ top: y }} />);
  }
  const startDrag = (which: 'top' | 'bottom') => (ev: React.PointerEvent) => {
    ev.preventDefault();
    const el = ev.currentTarget as HTMLElement;
    el.setPointerCapture?.(ev.pointerId);
    const box = ref.current!.getBoundingClientRect();
    const toCm = (clientY: number) => {
      const fromTop = (clientY - box.top - geo.top) / px;
      const v = which === 'top' ? fromTop : hCm - fromTop;
      return Math.max(0, Math.min(hCm / 2 - 1, Math.round(v * 20) / 20)); // 0,5-mm-Schritte
    };
    let cur = which === 'top' ? sec.current.top : sec.current.bottom;
    setDrag({ which, cm: cur });
    const move = (m: PointerEvent) => { cur = toCm(m.clientY); setDrag({ which, cm: cur }); };
    const up = () => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      setDrag(null);
      if (which === 'top') { sec.current.top = cur; onMargins(cur, sec.current.bottom); } else { sec.current.bottom = cur; onMargins(sec.current.top, cur); }
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };
  const fmt = (v: number) => v.toFixed(2).replace('.', ',') + ' cm';
  return (
    <div className="vruler" ref={ref} title="Senkrechtes Lineal (cm) – Randmarken ziehen ändert den Seitenrand">
      <div className="vr-page" style={{ top: geo.top, height: geo.height }} />
      <div className="vr-body" style={{ top: geo.top + topCm * px, height: Math.max(0, geo.height - (topCm + botCm) * px) }} />
      {els}
      <div className="vr-handle" role="slider" aria-label="Oberer Seitenrand" aria-valuenow={topCm} title={`Oberer Rand: ${fmt(topCm)}`}
        style={{ top: geo.top + topCm * px }} onPointerDown={startDrag('top')} />
      <div className="vr-handle" role="slider" aria-label="Unterer Seitenrand" aria-valuenow={botCm} title={`Unterer Rand: ${fmt(botCm)}`}
        style={{ top: geo.top + geo.height - botCm * px }} onPointerDown={startDrag('bottom')} />
      {drag && ref.current && <div className="vr-tip" style={{ left: ref.current.getBoundingClientRect().right + 4, top: ref.current.getBoundingClientRect().top + (drag.which === 'top' ? geo.top + topCm * px : geo.top + geo.height - botCm * px) }}>{fmt(drag.cm)}</div>}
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
