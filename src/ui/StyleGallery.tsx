/** Formatvorlagen-Galerie wie in Word (Standard, Überschriften, Titel …). */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSuperDocCommand, useSuperDocHost, useSuperDocSlice } from 'superdoc/ui/react';
import type { StylesSlice } from 'superdoc/ui';
import { Caret, Dropdown, keepFocus } from './controls';

interface Item { id: string; name: string; }

/** Deutsche Anzeigenamen für die eingebauten Word-Vorlagen. */
const DE: Record<string, string> = {
  normal: 'Standard', title: 'Titel', subtitle: 'Untertitel', quote: 'Zitat', 'intense quote': 'Intensives Zitat',
  'list paragraph': 'Listenabsatz', 'no spacing': 'Kein Leerraum', caption: 'Beschriftung', 'toc heading': 'Inhaltsverzeichnisüberschrift',
};
export const styleLabel = (name: string) => {
  const n = name.toLowerCase();
  const h = /^heading (\d)$/.exec(n);
  if (h) return `Überschrift ${h[1]}`;
  const t = /^toc (\d)$/.exec(n);
  if (t) return `Verzeichnis ${t[1]}`;
  return DE[n] ?? name;
};
const PREVIEW: Record<string, React.CSSProperties> = {
  normal: {},
  'heading 1': { color: '#7fb3e3', fontSize: 15 },
  'heading 2': { color: '#7fb3e3', fontSize: 13.5 },
  'heading 3': { color: '#7fb3e3', fontSize: 12.5 },
  title: { fontSize: 17 },
  subtitle: { color: '#a2a5ab' },
  quote: { fontStyle: 'italic' },
  'intense quote': { fontStyle: 'italic', color: '#7fb3e3' },
};

/** Garantierte Einträge (fehlende werden beim Anwenden von der Engine angelegt). */
const BASE: Item[] = [
  { id: 'Normal', name: 'Normal' }, { id: 'Heading1', name: 'heading 1' }, { id: 'Heading2', name: 'heading 2' },
  { id: 'Heading3', name: 'heading 3' }, { id: 'Title', name: 'Title' }, { id: 'Subtitle', name: 'Subtitle' },
];
const EMPTY = { activeParagraphStyleId: null } as unknown as StylesSlice;

function useStyleItems() {
  const host = useSuperDocHost() as any;
  const [items, setItems] = useState<Item[]>(BASE);
  const [names, setNames] = useState<Record<string, string>>({});
  const refresh = useCallback(async () => {
    try {
      const doc = host?.activeEditor?.doc;
      if (!doc) return;
      const [r, all] = await Promise.all([
        doc.styles.getCatalog({ view: 'quickGallery', includeLatent: true, types: ['paragraph', 'linked'] }),
        doc.styles.getCatalog({ view: 'all', includeLatent: true, includeHidden: true }),
      ]);
      setNames(Object.fromEntries((all?.items ?? []).map((s: { id: string; name: string }) => [s.id, (s.name || s.id).toLowerCase()])));
      const found: Item[] = (r?.items ?? []).map((s: { id: string; name: string }) => ({ id: s.id, name: s.name || s.id }));
      // Dokumentvorlagen haben Vorrang; fehlende Standardvorlagen ergänzen (Abgleich über den englischen Namen).
      const names = new Set(found.map((f) => f.name.toLowerCase()));
      setItems([...found, ...BASE.filter((b) => !names.has(b.name.toLowerCase()))]
        .sort((a, b) => order(a.name) - order(b.name)));
    } catch (e) {
      console.warn('Formatvorlagen nicht lesbar', e);
    }
  }, [host]);
  useEffect(() => { void refresh(); }, [refresh]);
  return { items, names, refresh };
}
const ORDER = ['normal', 'heading 1', 'heading 2', 'heading 3', 'title', 'subtitle', 'quote', 'intense quote', 'list paragraph'];
const order = (n: string) => { const i = ORDER.indexOf(n.toLowerCase()); return i < 0 ? 99 : i; };

export function StyleGallery() {
  const cmd = useSuperDocCommand('linked-style');
  const slice = useSuperDocSlice((ui) => ui.styles, EMPTY);
  const { items, names, refresh } = useStyleItems();
  const active = slice.activeParagraphStyleId;
  // Aktiv auch dann, wenn das Dokument eine lokalisierte ID nutzt (z. B. „berschrift2“ statt „Heading2“).
  const isActive = (s: Item) => !!active && (s.id === active || names[active] === s.name.toLowerCase());
  // Neu angelegte Vorlagen (z. B. per Tastenkürzel) nachladen.
  const tried = useRef(new Set<string>());
  useEffect(() => {
    if (!active || items.some(isActive) || tried.current.has(active)) return;
    tried.current.add(active);
    void refresh();
  }, [active, items, refresh]);
  const apply = (id: string) => { cmd.execute(id); setTimeout(() => void refresh(), 300); };
  const quick = items.slice(0, 5);
  return (
    <div className="style-gallery">
      <div className="style-tiles">
        {quick.map((s) => (
          <button key={s.id} type="button" className={`style-tile${isActive(s) ? ' on' : ''}`} disabled={!cmd.enabled}
            title={styleLabel(s.name)} onClick={() => apply(s.id)} {...keepFocus}>
            <span className="style-sample" style={PREVIEW[s.name.toLowerCase()]}>AaBbCc</span>
            <span className="style-name">{styleLabel(s.name)}</span>
          </button>
        ))}
      </div>
      <Dropdown title="Formatvorlagen" trigger={(t) => (
        <button type="button" className="rb style-more" aria-label="Weitere Formatvorlagen" title="Weitere Formatvorlagen"
          disabled={!cmd.enabled} onClick={t} {...keepFocus}><Caret /></button>
      )}>
        {(close) => (
          <div className="menu" style={{ maxHeight: 360, overflowY: 'auto' }}>
            {items.map((s) => (
              <button key={s.id} onClick={() => { apply(s.id); close(); }} style={PREVIEW[s.name.toLowerCase()]}>
                {isActive(s) ? '✓ ' : ' '}{styleLabel(s.name)}
              </button>
            ))}
          </div>
        )}
      </Dropdown>
    </div>
  );
}
