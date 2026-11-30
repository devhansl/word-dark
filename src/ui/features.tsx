/** Ribbon-Bausteine der Ausbaustufe 10 (Listenformate, Rahmen, Tabstopps, Wasserzeichen, Verweise, Tabellenvorlagen, Thesaurus). */
import { useEffect, useState } from 'react';
import {
  List, ListOrdered, ListTree, RotateCcw, SquareDashed, PaintBucket, Stamp, Captions, Link2, ImagePlus, Paintbrush,
  BookOpenText, X,
} from 'lucide-react';
import { useSuperDocCommand, useSuperDocHost, useSuperDocSelection } from 'superdoc/ui/react';
import type { Engine } from '../engine/engine';
import { Btn, Caret, Dropdown } from './controls';
import { useOp } from './AppContext';
import { Modal } from './dialogs';
import {
  addTabStop, applyListPreset, applyOutlineList, applyTablePreset, clearTabStops, insertCaption, insertCrossRef,
  insertTableOfFigures, listRefTargets, listTablePresets, readTabStops, restartNumbering, setParagraphBorders,
  setParagraphShading, setWatermark, type BorderMode, type ListPreset, type RefTarget, type TabAlign, type TabLeader, type TablePreset,
} from '../engine/docops4';
import { synonyms } from '../lib/thesaurus';
import { doc } from '../engine/docops';
import { selectionTarget } from '../engine/docops2';

// ---------- Aufzählung / Nummerierung mit Formatbibliothek ----------
const BULLETS: [ListPreset, string][] = [['disc', '●'], ['circle', '○'], ['square', '■'], ['dash', '–']];
const NUMBERS: [ListPreset, string][] = [
  ['decimal', '1.'], ['decimalParenthesis', '1)'], ['upperRoman', 'I.'], ['lowerRoman', 'i.'],
  ['upperLetter', 'A.'], ['upperLetterParenthesis', 'A)'], ['lowerLetter', 'a.'], ['lowerLetterParenthesis', 'a)'],
];

export function ListButtons() {
  const op = useOp();
  const bullet = useSuperDocCommand('bullet-list');
  const num = useSuperDocCommand('numbered-list');
  return (
    <>
      <span className="row" style={{ gap: 0 }}>
        <Btn icon={List} label="Aufzählungszeichen" on={bullet.active} disabled={!bullet.enabled} onClick={() => bullet.execute()} />
        <Dropdown title="Aufzählungszeichen" trigger={(t) => <Btn label="Aufzählungszeichen wählen" onClick={t}><Caret /></Btn>}>
          {(close) => (
            <div className="lib-grid">
              {BULLETS.map(([p, sym]) => <button key={p} className="lib-tile" title={p} onClick={() => { close(); void op((e) => applyListPreset(e, p)); }}><span>{sym}</span><i /><i /></button>)}
            </div>
          )}
        </Dropdown>
      </span>
      <span className="row" style={{ gap: 0 }}>
        <Btn icon={ListOrdered} label="Nummerierung" on={num.active} disabled={!num.enabled} onClick={() => num.execute()} />
        <Dropdown title="Nummerierungsbibliothek" trigger={(t) => <Btn label="Nummerierung wählen" onClick={t}><Caret /></Btn>}>
          {(close) => (
            <>
              <div className="lib-grid">
                {NUMBERS.map(([p, sym]) => <button key={p} className="lib-tile" title={p} onClick={() => { close(); void op((e) => applyListPreset(e, p)); }}><span>{sym}</span><i /><i /></button>)}
              </div>
              <div className="menu" style={{ marginTop: 8 }}>
                <button onClick={() => { close(); void op(applyOutlineList, 'Gliederung angewendet (Ebenen mit Tab / Umschalt+Tab).'); }}><ListTree size={16} /> Gliederung 1. / a) / i.</button>
                <button onClick={() => { close(); void op((e) => restartNumbering(e, 1), 'Nummerierung beginnt neu bei 1.'); }}><RotateCcw size={16} /> Neu beginnen mit 1</button>
              </div>
            </>
          )}
        </Dropdown>
      </span>
    </>
  );
}

// ---------- Rahmen und Schattierung (Absatz) ----------
const BORDERS: [BorderMode, string][] = [['bottom', 'Rahmenlinie unten'], ['top', 'Rahmenlinie oben'], ['topBottom', 'Oben und unten'], ['left', 'Linie links'], ['box', 'Rahmen außen'], ['none', 'Kein Rahmen']];
const SHADES = ['#F2F2F2', '#D9D9D9', '#DEEAF6', '#BDD7EE', '#E2EFD9', '#C5E0B3', '#FFF2CC', '#FEE599', '#FBE5D5', '#F7CBAC', '#FFFFFF'];

export function BorderShadingButtons() {
  const op = useOp();
  return (
    <>
      <Dropdown title="Rahmen" trigger={(t) => <Btn label="Rahmenlinien" onClick={t}><SquareDashed /><Caret /></Btn>}>
        {(close) => (
          <div className="menu">
            {BORDERS.map(([m, l]) => <button key={m} onClick={() => { close(); void op((e) => setParagraphBorders(e, m, '000000', 6)); }}>{l}</button>)}
          </div>
        )}
      </Dropdown>
      <Dropdown title="Schattierung" trigger={(t) => <Btn label="Schattierung" onClick={t}><PaintBucket /><Caret /></Btn>}>
        {(close) => (
          <>
            <div className="swatches" style={{ gridTemplateColumns: 'repeat(6, 22px)' }}>
              {SHADES.map((c) => <button key={c} className="swatch" title={c} style={{ background: c }} onClick={() => { close(); void op((e) => setParagraphShading(e, c)); }} />)}
            </div>
            <div className="menu" style={{ marginTop: 8 }}><button onClick={() => { close(); void op((e) => setParagraphShading(e, null)); }}>Keine Farbe</button></div>
          </>
        )}
      </Dropdown>
    </>
  );
}

// ---------- Tabstopps ----------
export function TabStopsDialog({ onClose }: { onClose: () => void }) {
  const host = useSuperDocHost() as unknown as Engine | null;
  const op = useOp();
  const [tabs, setTabs] = useState<{ cm: number; alignment: string; leader?: string }[]>([]);
  const [pos, setPos] = useState('');
  const [align, setAlign] = useState<TabAlign>('left');
  const [leader, setLeader] = useState<TabLeader>('none');
  const refresh = () => { if (host) void readTabStops(host).then(setTabs); };
  useEffect(refresh, [host]); // eslint-disable-line react-hooks/exhaustive-deps
  const add = async () => {
    const cm = Number(pos.replace(',', '.'));
    if (!(cm > 0)) return;
    await op((e) => addTabStop(e, cm, align, leader));
    setPos(''); refresh();
  };
  const AL: Record<string, string> = { left: 'Links', center: 'Zentriert', right: 'Rechts', decimal: 'Dezimal' };
  return (
    <Modal title="Tabstopps" wide onClose={onClose} onSubmit={() => { if (pos) void add(); else onClose(); }}>
      <div className="grid3">
        <label>Position<span className="unit-input"><input autoFocus inputMode="decimal" value={pos} onChange={(e) => setPos(e.target.value)} /><em>cm</em></span></label>
        <label>Ausrichtung<select value={align} onChange={(e) => setAlign(e.target.value as TabAlign)}>{Object.entries(AL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Füllzeichen<select value={leader} onChange={(e) => setLeader(e.target.value as TabLeader)}>
          <option value="none">(ohne)</option><option value="dot">……</option><option value="hyphen">------</option><option value="underscore">____</option>
        </select></label>
      </div>
      <div className="actions"><button type="button" className="btn" onClick={() => void add()}>Festlegen</button>
        <button type="button" className="btn" onClick={async () => { await op(clearTabStops); refresh(); }}>Alle löschen</button></div>
      <h4>Vorhandene Tabstopps</h4>
      <p className="hint">{tabs.length ? tabs.map((t) => `${String(t.cm).replace('.', ',')} cm (${AL[t.alignment] ?? t.alignment}${t.leader && t.leader !== 'none' ? ', Füllzeichen' : ''})`).join(' · ') : 'Keine – es gelten die Standard-Tabstopps (1,25 cm).'}</p>
    </Modal>
  );
}

// ---------- Wasserzeichen ----------
export function WatermarkMenu() {
  const op = useOp();
  const [custom, setCustom] = useState(false);
  const [text, setText] = useState('');
  return (
    <>
      <Dropdown title="Wasserzeichen" trigger={(t) => <Btn icon={Stamp} label="Wasserzeichen" large onClick={t} />}>
        {(close) => (
          <div className="menu">
            {['ENTWURF', 'VERTRAULICH', 'MUSTER', 'KOPIE', 'NICHT KOPIEREN'].map((w) => (
              <button key={w} onClick={() => { close(); void op((e) => setWatermark(e, w), 'Wasserzeichen gesetzt.'); }}><strong style={{ color: '#9aa3b2', letterSpacing: '.08em' }}>{w}</strong></button>
            ))}
            <hr />
            <button onClick={() => { close(); setCustom(true); }}>Benutzerdefiniertes Wasserzeichen …</button>
            <button onClick={() => { close(); void op((e) => setWatermark(e, null), 'Wasserzeichen entfernt.'); }}>Wasserzeichen entfernen</button>
          </div>
        )}
      </Dropdown>
      {custom && (
        <Modal title="Wasserzeichen" onClose={() => setCustom(false)} onSubmit={() => { setCustom(false); if (text.trim()) void op((e) => setWatermark(e, text.trim()), 'Wasserzeichen gesetzt.'); }}>
          <label className="field-full">Text<input autoFocus value={text} onChange={(e) => setText(e.target.value)} /></label>
        </Modal>
      )}
    </>
  );
}

// ---------- Beschriftung, Querverweis, Abbildungsverzeichnis ----------
export function CaptionRefButtons() {
  const op = useOp();
  const host = useSuperDocHost() as unknown as Engine | null;
  const [dlg, setDlg] = useState<'caption' | 'ref' | null>(null);
  const [label, setLabel] = useState<'Abbildung' | 'Tabelle' | 'Gleichung'>('Abbildung');
  const [text, setText] = useState('');
  const [targets, setTargets] = useState<RefTarget[]>([]);
  const [sel, setSel] = useState(0);
  const [display, setDisplay] = useState<'content' | 'pageNumber' | 'labelAndNumber' | 'aboveBelow'>('content');
  useEffect(() => { if (dlg === 'ref' && host) void listRefTargets(host).then((t) => { setTargets(t); setSel(0); }); }, [dlg, host]);
  return (
    <>
      <Btn icon={Captions} label="Beschriftung einfügen" large onClick={() => { setText(''); setDlg('caption'); }} />
      <Btn icon={ImagePlus} label="Abbildungs­verzeichnis" large onClick={() => op((e) => insertTableOfFigures(e), 'Abbildungsverzeichnis eingefügt.')} />
      <Btn icon={Link2} label="Querverweis" large onClick={() => setDlg('ref')} />
      {dlg === 'caption' && (
        <Modal title="Beschriftung" onClose={() => setDlg(null)} onSubmit={() => { setDlg(null); void op((e) => insertCaption(e, label, text), 'Beschriftung eingefügt.'); }}>
          <div className="grid2">
            <label>Bezeichnung<select value={label} onChange={(e) => setLabel(e.target.value as typeof label)}><option>Abbildung</option><option>Tabelle</option><option>Gleichung</option></select></label>
            <label>Text (optional)<input autoFocus value={text} onChange={(e) => setText(e.target.value)} /></label>
          </div>
          <p className="hint">Wird unter dem Absatz am Cursor eingefügt (bei Tabellen darüber) und automatisch nummeriert.</p>
        </Modal>
      )}
      {dlg === 'ref' && (
        <Modal title="Querverweis" wide onClose={() => setDlg(null)} onSubmit={() => { const t = targets[sel]; setDlg(null); if (t) void op((e) => insertCrossRef(e, t, display), 'Querverweis eingefügt.'); }}>
          <label className="field-full">Verweisen auf
            <select size={8} value={sel} onChange={(e) => setSel(Number(e.target.value))} style={{ height: 'auto' }}>
              {targets.map((t, i) => <option key={t.id + i} value={i}>{t.kind === 'heading' ? 'Überschrift: ' : ''}{t.text}</option>)}
            </select>
          </label>
          <label className="field-full" style={{ marginTop: 10 }}>Einfügen als
            <select value={display} onChange={(e) => setDisplay(e.target.value as typeof display)}>
              <option value="content">Text</option><option value="pageNumber">Seitenzahl</option>
              <option value="labelAndNumber">Kategorie und Nummer</option><option value="aboveBelow">„oben“/„unten“</option>
            </select>
          </label>
          {!targets.length && <p className="hint">Keine Überschriften oder Beschriftungen im Dokument.</p>}
        </Modal>
      )}
    </>
  );
}

// ---------- Tabellenvorlagen ----------
const PRESET_DE: Record<string, string> = {
  'Table Grid': 'Tabellenraster', 'Plain Table 1': 'Einfache Tabelle 1', 'Plain Table 2': 'Einfache Tabelle 2', 'Plain Table 3': 'Einfache Tabelle 3',
  'Plain Table 4': 'Einfache Tabelle 4', 'Plain Table 5': 'Einfache Tabelle 5',
};
const presetLabel = (n: string) => PRESET_DE[n] ?? n.replace(/^Grid Table/, 'Gitternetztabelle').replace(/^List Table/, 'Listentabelle').replace(/ Light$/, ' hell').replace(/Accent/, 'Akzent');

export function TableStyleControls() {
  const host = useSuperDocHost() as unknown as Engine | null;
  const op = useOp();
  const [presets, setPresets] = useState<TablePreset[]>([]);
  useEffect(() => { if (host) void listTablePresets(host).then(setPresets).catch(() => setPresets([])); }, [host]);
  return (
    <>
      <Dropdown title="Tabellenformatvorlagen" trigger={(t) => <Btn icon={Paintbrush} label="Tabellen­vorlagen" large onClick={t} />}>
        {(close) => (
          <div className="menu" style={{ maxHeight: 380, overflowY: 'auto', minWidth: 240 }}>
            {presets.map((p) => <button key={p.id} onClick={() => { close(); void op((e) => applyTablePreset(e, p.id)); }}>{presetLabel(p.name)}</button>)}
          </div>
        )}
      </Dropdown>
    </>
  );
}

// ---------- Thesaurus ----------
/** Wort an der Cursorposition bzw. Markierung ermitteln. */
async function currentWord(e: Engine): Promise<{ word: string; target: any } | null> {
  const snap = (e as any).ui.selection.getSnapshot();
  if (!snap.empty && snap.quotedText?.trim()) return { word: snap.quotedText.trim(), target: snap.selectionTarget };
  const t = selectionTarget(e);
  const id = t?.start?.blockId, off = t?.start?.offset ?? 0;
  if (!id) return null;
  const text: string = (await doc(e).blocks.list({ nodeIds: [id], includeText: true })).blocks?.[0]?.text ?? '';
  const re = /[\p{L}\p{M}-]+/gu; let m;
  while ((m = re.exec(text))) {
    if (m.index <= off && off <= m.index + m[0].length) {
      const story = t.story ?? { kind: 'story', storyType: 'body' };
      const pt = (o: number) => ({ kind: 'text', blockId: id, offset: o, story });
      return { word: m[0], target: { kind: 'selection', start: pt(m.index), end: pt(m.index + m[0].length), story } };
    }
  }
  return null;
}

export function ThesaurusPane({ onClose }: { onClose: () => void }) {
  const host = useSuperDocHost() as unknown as Engine | null;
  const selection = useSuperDocSelection();
  const op = useOp();
  const [word, setWord] = useState('');
  const [query, setQuery] = useState('');
  const [groups, setGroups] = useState<string[][] | null>(null);
  const [target, setTarget] = useState<any>(null);
  const key = JSON.stringify((selection.selectionTarget as any)?.start ?? null) + selection.quotedText;
  useEffect(() => {
    if (!host) return;
    const t = setTimeout(() => {
      void currentWord(host).then((w) => { if (w && w.word !== word) { setWord(w.word); setQuery(w.word); setTarget(w.target); } });
    }, 250);
    return () => clearTimeout(t);
  }, [host, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (query.trim()) { setGroups(null); void synonyms(query).then(setGroups); } else setGroups([]); }, [query]);
  const replace = (s: string) => op(async (e) => {
    const w = target ?? (await currentWord(e))?.target;
    if (!w) throw new Error('Kein Wort ausgewählt.');
    const clean = s.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    const res = await doc(e).replace({ target: w, text: clean });
    if (res?.success === false) throw new Error(res.failure?.message ?? 'Ersetzen nicht möglich');
    setWord(clean); setTarget(null);
  }, 'Wort ersetzt.');
  return (
    <aside className="navpane thesaurus" aria-label="Thesaurus">
      <header><span>Thesaurus</span><button className="rb" aria-label="Thesaurus schließen" onClick={onClose}><X /></button></header>
      <div className="nav-search"><input type="search" value={query} placeholder="Wort nachschlagen" aria-label="Wort" onChange={(e) => setQuery(e.target.value)} /></div>
      <div className="nav-list">
        {groups === null && <p className="hint">Wörterbuch wird geladen …</p>}
        {groups && !groups.length && query && <p className="hint">Keine Synonyme für „{query}“.</p>}
        {groups?.slice(0, 12).map((g, i) => (
          <div key={i} className="syn-group">
            {g.slice(0, 14).map((s) => <button key={s} className="syn" title="Antippen ersetzt das Wort im Dokument" onClick={() => void replace(s)}>{s}</button>)}
          </div>
        ))}
        <p className="hint" style={{ marginTop: 12 }}><BookOpenText size={14} style={{ verticalAlign: '-2px' }} /> OpenThesaurus (LGPL), offline</p>
      </div>
    </aside>
  );
}
