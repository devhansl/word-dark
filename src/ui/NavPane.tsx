/** Navigationsbereich: Überschriften des Dokuments und Suche (Strg+F). */
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { useSuperDocHost, useSuperDocSearch } from 'superdoc/ui/react';
import type { Engine } from '../engine/engine';
import { goToBlock, listHeadings, type Heading } from '../engine/docops';

export function NavPane({ onClose, revision, focusSearch }: { onClose: () => void; revision: number; focusSearch: number }) {
  const host = useSuperDocHost() as unknown as Engine | null;
  const search = useSuperDocSearch();
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const ui = (host as any)?.ui;

  // Überschriften nach Änderungen verzögert neu einlesen (schont das Tablet beim Tippen).
  useEffect(() => {
    if (!host) return;
    const t = setTimeout(() => { listHeadings(host).then(setHeadings).catch(() => setHeadings([])); }, revision ? 800 : 0);
    return () => clearTimeout(t);
  }, [host, revision]);

  useEffect(() => { if (focusSearch) { input.current?.focus(); input.current?.select(); } }, [focusSearch]);
  useEffect(() => () => { try { ui?.search.clear(); } catch { /* bereits zerstört */ } }, [ui]);

  // Suche verzögert ausführen und zum ersten Treffer springen.
  const timer = useRef<number | undefined>(undefined);
  const run = (q: string) => {
    setQuery(q);
    clearTimeout(timer.current);
    if (!ui) return;
    if (!q.trim()) { ui.search.clear(); return; }
    timer.current = window.setTimeout(() => {
      const snap = ui.search.search(q);
      if (!snap?.total) return;
      requestAnimationFrame(() => {
        const hit = document.querySelector('.sd-host .sd-typed-search-active');
        if (hit) hit.scrollIntoView({ block: 'center' });
        else { ui.search.next(); ui.search.previous(); } // Treffer auf nicht gezeichneter Seite
      });
    }, 250);
  };
  const total = query.trim() ? search.total : 0;
  const index = total ? (search.activeIndex ?? 0) + 1 : 0;

  return (
    <aside className="navpane" aria-label="Navigation">
      <header>
        <span>Navigation</span>
        <button className="rb" aria-label="Navigationsbereich schließen" onClick={onClose}><X /></button>
      </header>
      <div className="nav-search">
        <input ref={input} type="search" placeholder="Dokument durchsuchen" value={query} aria-label="Suchen"
          onChange={(e) => run(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); if (e.shiftKey) ui?.search.previous(); else ui?.search.next(); }
            if (e.key === 'Escape') run('');
          }} />
        <button className="rb" aria-label="Vorheriger Treffer" disabled={!total} onClick={() => ui?.search.previous()}><ChevronUp /></button>
        <button className="rb" aria-label="Nächster Treffer" disabled={!total} onClick={() => ui?.search.next()}><ChevronDown /></button>
      </div>
      <div className="nav-hits">{query.trim() ? (total ? `Ergebnis ${index} von ${total}` : 'Keine Ergebnisse') : ' '}</div>
      <div className="nav-title">Überschriften</div>
      <nav className="nav-list">
        {headings.length === 0 && <p className="hint">Keine Überschriften. Formatvorlagen „Überschrift 1–3“ verwenden, damit die Gliederung hier erscheint.</p>}
        {headings.map((h) => (
          <button key={h.id} className={`nav-item lvl${Math.min(h.level, 4)}${active === h.id ? ' on' : ''}`} title={h.text}
            onClick={() => { setActive(h.id); if (host) void goToBlock(host, h.id); }}>
            {h.text}
          </button>
        ))}
      </nav>
    </aside>
  );
}
