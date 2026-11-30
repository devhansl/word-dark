/** Ribbon-Bausteine der Ausbaustufe 11: Bild bearbeiten, Tabellenwerkzeuge, Seitenoptionen, Links/Textmarken,
 *  Formatvorlagen verwalten, Index, Literaturverzeichnis, Formularfelder, Kommentare, Dokumentschutz, Fußnotenoptionen. */
import { useCallback, useEffect, useState } from 'react';
import {
  RotateCw, RotateCcw, FlipHorizontal2, FlipVertical2, Crop, TextCursorInput, ArrowDownAZ, Rows3, Split, TableProperties,
  AlignVerticalJustifyStart, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, Bookmark, Link, Unlink, SquareCheck, ListChecks,
  Calendar, FormInput, PanelsTopLeft, Frame, ListOrdered, Tags, Library, Quote, BookMarked, Paintbrush2, FilePlus2, Lock, LockOpen,
  MessagesSquare, Reply, Trash2, CircleCheck, RotateCcwSquare, Settings2, X, RefreshCw,
} from 'lucide-react';
import { useSuperDocHost, useSuperDocSelection } from 'superdoc/ui/react';
import type { Engine } from '../engine/engine';
import { Btn, Caret, Dropdown } from './controls';
import { useApp, useOp } from './AppContext';
import { Modal } from './dialogs';
import {
  addSource, applySectionOptions, configureNotes, createStyleFromSelection, cropImage, deleteComment, editLinkAtCursor, flipImage,
  getImageProps, getProtection, goToBookmark, insertBibliography, insertBookmark, insertCitation, insertFormField, insertIndex, insertLink,
  linkAtCursor, listBookmarks, listComments, listSources, markIndexEntry, rebuildIndexes, removeBookmark, removeLinkAtCursor, repeatHeaderRow,
  replyComment, resolveComment, rotateImage, readSectionOptions, setCellVAlign, setImageAlt, setProtection, setRowHeightCm, sortTable,
  splitTable, tableToText, textToTable, updateStyleToSelection, type CommentItem, type Protection, type SectionOptions,
} from '../engine/docops5';

const num = (v: string) => Number(String(v).replace(',', '.'));
type WithId = (fn: (e: Engine, id: string) => Promise<unknown>) => unknown;

// ---------- Bild bearbeiten ----------
export function ImageEditControls({ withId }: { withId: WithId }) {
  const [dlg, setDlg] = useState<'crop' | 'alt' | null>(null);
  const [crop, setCrop] = useState({ left: '0', top: '0', right: '0', bottom: '0' });
  const [alt, setAlt] = useState('');
  const open = (which: 'crop' | 'alt') => withId(async (e, id) => {
    const p = await getImageProps(e, id);
    const c = p.crop ?? {};
    setCrop({ left: String(c.left ?? 0), top: String(c.top ?? 0), right: String(c.right ?? 0), bottom: String(c.bottom ?? 0) });
    setAlt(p.description ?? p.alt ?? '');
    setDlg(which);
  });
  const clamp = (v: string) => Math.max(0, Math.min(45, num(v) || 0));
  return (
    <>
      <Dropdown title="Drehen" trigger={(t) => <Btn icon={RotateCw} label="Drehen" large onClick={t} />}>
        {(close) => (
          <div className="menu">
            <button onClick={() => { close(); void withId((e, id) => rotateImage(e, id, 90)); }}><RotateCw size={16} /> 90° rechts drehen</button>
            <button onClick={() => { close(); void withId((e, id) => rotateImage(e, id, -90)); }}><RotateCcw size={16} /> 90° links drehen</button>
            <button onClick={() => { close(); void withId((e, id) => flipImage(e, id, 'h')); }}><FlipHorizontal2 size={16} /> Horizontal spiegeln</button>
            <button onClick={() => { close(); void withId((e, id) => flipImage(e, id, 'v')); }}><FlipVertical2 size={16} /> Vertikal spiegeln</button>
          </div>
        )}
      </Dropdown>
      <div className="stack">
        <Btn icon={Crop} label="Zuschneiden" showLabel onClick={() => open('crop')} />
        <Btn icon={TextCursorInput} label="Alternativtext" showLabel onClick={() => open('alt')} />
      </div>
      {dlg === 'crop' && (
        <Modal title="Zuschneiden" onClose={() => setDlg(null)} onSubmit={() => {
          setDlg(null);
          void withId((e, id) => cropImage(e, id, { left: clamp(crop.left), top: clamp(crop.top), right: clamp(crop.right), bottom: clamp(crop.bottom) }));
        }}>
          <div className="grid2">
            {(['top', 'bottom', 'left', 'right'] as const).map((k) => (
              <label key={k}>{{ top: 'Oben', bottom: 'Unten', left: 'Links', right: 'Rechts' }[k]}
                <span className="unit-input"><input inputMode="decimal" value={crop[k]} aria-label={`Zuschnitt ${k}`} onChange={(ev) => setCrop({ ...crop, [k]: ev.target.value })} /><em>%</em></span>
              </label>
            ))}
          </div>
          <p className="hint">Anteil, der je Seite abgeschnitten wird (0–45 %). Alle Werte 0 setzt den Zuschnitt zurück.</p>
        </Modal>
      )}
      {dlg === 'alt' && (
        <Modal title="Alternativtext" onClose={() => setDlg(null)} onSubmit={() => { setDlg(null); void withId((e, id) => setImageAlt(e, id, alt.trim())); }}>
          <label className="field-full">Beschreibung für Screenreader
            <textarea autoFocus rows={3} value={alt} onChange={(ev) => setAlt(ev.target.value)} />
          </label>
        </Modal>
      )}
    </>
  );
}

// ---------- Tabellen ----------
export function TableDataControls() {
  const op = useOp();
  const [sort, setSort] = useState(false);
  const [desc, setDesc] = useState(false);
  const [type, setType] = useState<'text' | 'number' | 'date'>('text');
  const [header, setHeader] = useState(true);
  return (
    <>
      <Btn icon={ArrowDownAZ} label="Sortieren" large title="Tabelle nach der Spalte am Cursor sortieren" onClick={() => setSort(true)} />
      <div className="stack">
        <Btn icon={Split} label="Tabelle teilen" showLabel title="Tabelle oberhalb der Cursorzeile teilen" onClick={() => op(splitTable, 'Tabelle geteilt.')} />
        <Btn icon={TableProperties} label="In Text konvertieren" showLabel onClick={() => op(tableToText, 'Tabelle in Text umgewandelt.')} />
      </div>
      {sort && (
        <Modal title="Sortieren" onClose={() => setSort(false)} onSubmit={() => { setSort(false); void op((e) => sortTable(e, desc, type, header), 'Tabelle sortiert.'); }}>
          <p className="hint">Sortiert wird nach der Spalte, in der der Cursor steht.</p>
          <div className="grid2">
            <label>Typ<select value={type} onChange={(e) => setType(e.target.value as typeof type)}><option value="text">Text</option><option value="number">Zahl</option><option value="date">Datum</option></select></label>
            <label>Reihenfolge<select value={desc ? 'd' : 'a'} onChange={(e) => setDesc(e.target.value === 'd')}><option value="a">Aufsteigend</option><option value="d">Absteigend</option></select></label>
          </div>
          <label className="check"><input type="checkbox" checked={header} onChange={(e) => setHeader(e.target.checked)} /> Erste Zeile ist Überschrift</label>
        </Modal>
      )}
    </>
  );
}

export function TableCellControls() {
  const op = useOp();
  const [h, setH] = useState('');
  const [repeat, setRepeat] = useState(false);
  return (
    <>
      <label className="num-field">Höhe
        <input inputMode="decimal" value={h} placeholder="auto" aria-label="Zeilenhöhe in cm" onChange={(ev) => setH(ev.target.value)}
          onKeyDown={(ev) => { if (ev.key === 'Enter') { const v = num(h); void op((e) => setRowHeightCm(e, v > 0 ? v : null), 'Zeilenhöhe gesetzt.'); } }} />
        <span>cm</span>
      </label>
      <div className="stack">
        <Btn icon={AlignVerticalJustifyStart} label="Oben ausrichten" onClick={() => op((e) => setCellVAlign(e, 'top'))} />
        <Btn icon={AlignVerticalJustifyCenter} label="Vertikal zentrieren" onClick={() => op((e) => setCellVAlign(e, 'center'))} />
      </div>
      <div className="stack">
        <Btn icon={AlignVerticalJustifyEnd} label="Unten ausrichten" onClick={() => op((e) => setCellVAlign(e, 'bottom'))} />
      </div>
      <Btn icon={Rows3} label="Überschriften wiederholen" large on={repeat} title="Erste Zeile auf jeder Seite wiederholen"
        onClick={() => { const v = !repeat; void op(async (e) => { await repeatHeaderRow(e, v); setRepeat(v); }); }} />
    </>
  );
}

export function TextToTableButton() {
  const op = useOp();
  const [open, setOpen] = useState(false);
  const [delim, setDelim] = useState<'tab' | 'comma' | ';'>('tab');
  return (
    <>
      <Btn icon={TableProperties} label="Text in Tabelle" large title="Markierten Text in eine Tabelle umwandeln" onClick={() => setOpen(true)} />
      {open && (
        <Modal title="Text in Tabelle umwandeln" onClose={() => setOpen(false)} onSubmit={() => { setOpen(false); void op((e) => textToTable(e, delim), 'Tabelle erstellt.'); }}>
          <label className="field-full">Text trennen bei
            <select value={delim} onChange={(e) => setDelim(e.target.value as typeof delim)}>
              <option value="tab">Tabstopps</option><option value="comma">Kommas</option><option value=";">Semikolons</option>
            </select>
          </label>
          <p className="hint">Jeder markierte Absatz wird zu einer Zeile.</p>
        </Modal>
      )}
    </>
  );
}

// ---------- Links und Textmarken ----------
export function LinkButtons() {
  const host = useSuperDocHost() as unknown as Engine | null;
  const op = useOp();
  const [dlg, setDlg] = useState<'link' | 'mark' | null>(null);
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [mark, setMark] = useState('');
  const [kind, setKind] = useState<'url' | 'mark'>('url');
  const [marks, setMarks] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [newMark, setNewMark] = useState('');
  const openLink = async () => {
    if (!host) return;
    const [l, m] = await Promise.all([linkAtCursor(host), listBookmarks(host)]);
    setMarks(m);
    const quoted = (host as any).ui.selection.getSnapshot().quotedText ?? '';
    setEditing(!!l);
    setText(l?.text ?? quoted.trim());
    setKind(l?.anchor ? 'mark' : 'url');
    setUrl(l?.href ?? '');
    setMark(l?.anchor ?? m[0] ?? '');
    setDlg('link');
  };
  const openMarks = async () => { if (host) { setMarks(await listBookmarks(host)); setNewMark(''); setDlg('mark'); } };
  return (
    <>
      <Btn icon={Link} label="Link" large title="Link einfügen oder bearbeiten (Strg+K)" onClick={() => void openLink()} />
      <Btn icon={Bookmark} label="Textmarke" large onClick={() => void openMarks()} />
      {dlg === 'link' && (
        <Modal title={editing ? 'Link bearbeiten' : 'Link einfügen'} onClose={() => setDlg(null)} onSubmit={() => {
          setDlg(null);
          const bm = kind === 'mark' ? mark : undefined;
          if (kind === 'url' && !url.trim()) return;
          void op((e) => (editing ? editLinkAtCursor(e, url.trim(), bm) : insertLink(e, text.trim(), url.trim(), bm)), editing ? 'Link geändert.' : 'Link eingefügt.');
        }}>
          {!editing && <label className="field-full">Anzuzeigender Text<input value={text} onChange={(e) => setText(e.target.value)} /></label>}
          <div className="seg" role="radiogroup" aria-label="Linkziel">
            <button type="button" className={kind === 'url' ? 'on' : ''} onClick={() => setKind('url')}>Webseite / E-Mail</button>
            <button type="button" className={kind === 'mark' ? 'on' : ''} onClick={() => setKind('mark')} disabled={!marks.length}>Textmarke im Dokument</button>
          </div>
          {kind === 'url'
            ? <label className="field-full">Adresse<input autoFocus value={url} placeholder="https://… oder mailto:…" onChange={(e) => setUrl(e.target.value)} /></label>
            : <label className="field-full">Textmarke<select value={mark} onChange={(e) => setMark(e.target.value)}>{marks.map((m) => <option key={m}>{m}</option>)}</select></label>}
          {editing && <button type="button" className="btn" style={{ marginTop: 10 }} onClick={() => { setDlg(null); void op(removeLinkAtCursor, 'Link entfernt.'); }}><Unlink size={14} /> Link entfernen</button>}
        </Modal>
      )}
      {dlg === 'mark' && (
        <Modal title="Textmarke" onClose={() => setDlg(null)} onSubmit={() => {
          if (!newMark.trim()) { setDlg(null); return; }
          setDlg(null);
          void op((e) => insertBookmark(e, newMark.trim()), 'Textmarke gesetzt.');
        }}>
          <label className="field-full">Name der neuen Textmarke (an der Cursorposition)<input autoFocus value={newMark} onChange={(e) => setNewMark(e.target.value)} /></label>
          {marks.length > 0 && (
            <div className="list-box">
              {marks.map((m) => (
                <div key={m} className="list-row">
                  <span>{m}</span>
                  <button type="button" className="btn" onClick={() => { setDlg(null); void op((e) => goToBookmark(e, m)); }}>Gehe zu</button>
                  <button type="button" className="rb" aria-label={`Textmarke ${m} löschen`} onClick={() => void op(async (e) => { await removeBookmark(e, m); setMarks(await listBookmarks(e)); })}><Trash2 /></button>
                </div>
              ))}
            </div>
          )}
          <p className="hint">Textmarken dienen als Ziel für Links und Querverweise.</p>
        </Modal>
      )}
    </>
  );
}

// ---------- Formularfelder ----------
export function FormFieldMenu() {
  const op = useOp();
  const [list, setList] = useState(false);
  const [items, setItems] = useState('Ja\nNein');
  return (
    <>
      <Dropdown title="Formularfelder" trigger={(t) => <Btn icon={FormInput} label="Formular­feld" large onClick={t} />}>
        {(close) => (
          <div className="menu">
            <button onClick={() => { close(); void op((e) => insertFormField(e, 'checkbox')); }}><SquareCheck size={16} /> Kontrollkästchen</button>
            <button onClick={() => { close(); setList(true); }}><ListChecks size={16} /> Auswahlliste …</button>
            <button onClick={() => { close(); void op((e) => insertFormField(e, 'date')); }}><Calendar size={16} /> Datumsauswahl</button>
            <button onClick={() => { close(); void op((e) => insertFormField(e, 'text')); }}><TextCursorInput size={16} /> Textfeld</button>
          </div>
        )}
      </Dropdown>
      {list && (
        <Modal title="Auswahlliste" onClose={() => setList(false)} onSubmit={() => {
          setList(false);
          const v = items.split('\n').map((x) => x.trim()).filter(Boolean);
          if (v.length) void op((e) => insertFormField(e, 'dropDownList', { items: v }));
        }}>
          <label className="field-full">Einträge (einer pro Zeile)<textarea autoFocus rows={5} value={items} onChange={(e) => setItems(e.target.value)} /></label>
        </Modal>
      )}
    </>
  );
}

// ---------- Kopf-/Fußzeilen- und Seitenoptionen ----------
const NUM_FORMATS: [string, string][] = [['decimal', '1, 2, 3 …'], ['upperRoman', 'I, II, III …'], ['lowerRoman', 'i, ii, iii …'], ['upperLetter', 'A, B, C …'], ['lowerLetter', 'a, b, c …'], ['numberInDash', '- 1 -, - 2 - …']];

export function SectionOptionsDialog({ onClose }: { onClose: () => void }) {
  const host = useSuperDocHost() as unknown as Engine | null;
  const op = useOp();
  const [o, setO] = useState<SectionOptions | null>(null);
  const [start, setStart] = useState('');
  const [all, setAll] = useState(true);
  useEffect(() => { if (host) void readSectionOptions(host).then((x) => { setO(x); setStart(x.numberStart ? String(x.numberStart) : ''); }); }, [host]);
  if (!o) return null;
  const set = <K extends keyof SectionOptions>(k: K, v: SectionOptions[K]) => setO({ ...o, [k]: v });
  return (
    <Modal title="Seitenoptionen" wide onClose={onClose} onSubmit={() => {
      onClose();
      const n = parseInt(start, 10);
      void op((e) => applySectionOptions(e, { ...o, numberStart: n > 0 ? n : null }, all), 'Seitenoptionen übernommen.');
    }}>
      <h4>Kopf- und Fußzeilen</h4>
      <label className="check"><input type="checkbox" checked={o.titlePage} onChange={(e) => set('titlePage', e.target.checked)} /> Erste Seite anders</label>
      <label className="check"><input type="checkbox" checked={o.oddEven} onChange={(e) => set('oddEven', e.target.checked)} /> Gerade und ungerade Seiten unterschiedlich</label>
      <h4>Seitenzahlen</h4>
      <div className="grid2">
        <label>Zahlenformat<select value={o.numberFormat} onChange={(e) => set('numberFormat', e.target.value)}>{NUM_FORMATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label>Beginnen bei<input inputMode="numeric" value={start} placeholder="fortlaufend" onChange={(e) => setStart(e.target.value.replace(/\D/g, ''))} /></label>
      </div>
      <h4>Seite</h4>
      <div className="grid2">
        <label>Vertikale Ausrichtung<select value={o.vAlign} onChange={(e) => set('vAlign', e.target.value as SectionOptions['vAlign'])}>
          <option value="top">Oben</option><option value="center">Zentriert</option><option value="bottom">Unten</option><option value="both">Blocksatz</option></select></label>
        <label>Seitenrand<select value={o.pageBorder} onChange={(e) => set('pageBorder', e.target.value as SectionOptions['pageBorder'])}>
          <option value="none">Ohne</option><option value="single">Einfache Linie</option><option value="double">Doppellinie</option><option value="thick">Breite Linie</option></select></label>
      </div>
      <h4>Zeilennummern</h4>
      <div className="grid2">
        <label>Zeilennummern<select value={o.lineNumbers ? o.lineRestart : 'off'} onChange={(e) => (e.target.value === 'off' ? set('lineNumbers', false) : setO({ ...o, lineNumbers: true, lineRestart: e.target.value as SectionOptions['lineRestart'] }))}>
          <option value="off">Ohne</option><option value="continuous">Fortlaufend</option><option value="newPage">Jede Seite neu</option><option value="newSection">Jeden Abschnitt neu</option></select></label>
        <label>Zählintervall<select value={o.lineCountBy} disabled={!o.lineNumbers} onChange={(e) => set('lineCountBy', Number(e.target.value))}>
          {[1, 2, 5, 10].map((n) => <option key={n} value={n}>{n === 1 ? 'Jede Zeile' : `Jede ${n}. Zeile`}</option>)}</select></label>
      </div>
      <label className="check" style={{ marginTop: 10 }}><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Für das ganze Dokument übernehmen</label>
    </Modal>
  );
}

export function SectionOptionsButton({ large = true, label = 'Seiten­optionen' }: { large?: boolean; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Btn icon={PanelsTopLeft} label={label} large={large} showLabel={!large} title="Erste Seite anders, gerade/ungerade, Seitenzahlformat, Seitenrand, Zeilennummern" onClick={() => setOpen(true)} />
      {open && <SectionOptionsDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** Schnellmenüs für Layout: Zeilennummern und Seitenrand. */
export function LineNumberMenu() {
  const op = useOp();
  const apply = (patch: Partial<SectionOptions>) => op(async (e) => { const o = await readSectionOptions(e); await applySectionOptions(e, { ...o, ...patch }); });
  return (
    <Dropdown title="Zeilennummern" trigger={(t) => <Btn icon={ListOrdered} label="Zeilen­nummern" large onClick={t} />}>
      {(close) => (
        <div className="menu">
          <button onClick={() => { close(); void apply({ lineNumbers: false }); }}>Ohne</button>
          <button onClick={() => { close(); void apply({ lineNumbers: true, lineRestart: 'continuous', lineCountBy: 1 }); }}>Fortlaufend</button>
          <button onClick={() => { close(); void apply({ lineNumbers: true, lineRestart: 'newPage', lineCountBy: 1 }); }}>Jede Seite neu beginnen</button>
          <button onClick={() => { close(); void apply({ lineNumbers: true, lineRestart: 'newSection', lineCountBy: 1 }); }}>Jeden Abschnitt neu beginnen</button>
        </div>
      )}
    </Dropdown>
  );
}
export function PageBorderMenu() {
  const op = useOp();
  const apply = (pageBorder: SectionOptions['pageBorder']) => op(async (e) => { const o = await readSectionOptions(e); await applySectionOptions(e, { ...o, pageBorder }); });
  return (
    <Dropdown title="Seitenränder (Rahmen)" trigger={(t) => <Btn icon={Frame} label="Seiten­rahmen" large onClick={t} />}>
      {(close) => (
        <div className="menu">
          <button onClick={() => { close(); void apply('none'); }}>Ohne</button>
          <button onClick={() => { close(); void apply('single'); }}>Einfache Linie</button>
          <button onClick={() => { close(); void apply('double'); }}>Doppellinie</button>
          <button onClick={() => { close(); void apply('thick'); }}>Breite Linie</button>
        </div>
      )}
    </Dropdown>
  );
}

// ---------- Formatvorlagen verwalten ----------
export function StyleManageMenu() {
  const op = useOp();
  const [name, setName] = useState<string | null>(null);
  return (
    <>
      <Dropdown title="Formatvorlagen verwalten" trigger={(t) => <Btn label="Formatvorlagen verwalten" onClick={t}><Paintbrush2 /><Caret /></Btn>}>
        {(close) => (
          <div className="menu">
            <button onClick={() => { close(); setName(''); }}><FilePlus2 size={16} /> Neue Formatvorlage aus Markierung …</button>
            <button onClick={() => { close(); void op(updateStyleToSelection, 'Formatvorlage aktualisiert.'); }}><RefreshCw size={16} /> Vorlage an Markierung anpassen</button>
          </div>
        )}
      </Dropdown>
      {name !== null && (
        <Modal title="Neue Formatvorlage" onClose={() => setName(null)} onSubmit={() => {
          const n = name.trim(); setName(null);
          if (n) void op((e) => createStyleFromSelection(e, n), `Formatvorlage „${n}“ erstellt.`);
        }}>
          <label className="field-full">Name<input autoFocus value={name} onChange={(e) => setName(e.target.value)} /></label>
          <p className="hint">Übernimmt Schrift, Größe, Farbe, Auszeichnung und Ausrichtung der Markierung und weist die Vorlage dem Absatz zu.</p>
        </Modal>
      )}
    </>
  );
}

// ---------- Fußnoten-Optionen ----------
export function NoteOptionsButton() {
  const op = useOp();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<'footnote' | 'endnote'>('footnote');
  const [format, setFormat] = useState('decimal');
  const [start, setStart] = useState('1');
  const [restart, setRestart] = useState<'continuous' | 'eachSection' | 'eachPage'>('continuous');
  return (
    <>
      <Btn icon={Settings2} label="Optionen" showLabel title="Fuß- und Endnoten: Zahlenformat, Beginn, Nummerierung" onClick={() => setOpen(true)} />
      {open && (
        <Modal title="Fuß- und Endnoten" onClose={() => setOpen(false)} onSubmit={() => {
          setOpen(false);
          void op((e) => configureNotes(e, type, { format, start: Math.max(1, parseInt(start, 10) || 1), restart }), 'Optionen übernommen.');
        }}>
          <div className="seg" role="radiogroup" aria-label="Art">
            <button type="button" className={type === 'footnote' ? 'on' : ''} onClick={() => setType('footnote')}>Fußnoten</button>
            <button type="button" className={type === 'endnote' ? 'on' : ''} onClick={() => setType('endnote')}>Endnoten</button>
          </div>
          <div className="grid2">
            <label>Zahlenformat<select value={format} onChange={(e) => setFormat(e.target.value)}>
              <option value="decimal">1, 2, 3 …</option><option value="lowerLetter">a, b, c …</option><option value="upperLetter">A, B, C …</option>
              <option value="lowerRoman">i, ii, iii …</option><option value="upperRoman">I, II, III …</option><option value="symbol">*, †, ‡ …</option></select></label>
            <label>Beginnen bei<input inputMode="numeric" value={start} onChange={(e) => setStart(e.target.value.replace(/\D/g, ''))} /></label>
            {type === 'footnote' && <label>Nummerierung<select value={restart} onChange={(e) => setRestart(e.target.value as typeof restart)}>
              <option value="continuous">Fortlaufend</option><option value="eachSection">Jeden Abschnitt neu</option><option value="eachPage">Jede Seite neu</option></select></label>}
          </div>
        </Modal>
      )}
    </>
  );
}

// ---------- Stichwortverzeichnis ----------
export function IndexButtons() {
  const host = useSuperDocHost() as unknown as Engine | null;
  const op = useOp();
  const [open, setOpen] = useState(false);
  const [main, setMain] = useState('');
  const [sub, setSub] = useState('');
  return (
    <>
      <Btn icon={Tags} label="Eintrag festlegen" large title="Markierten Begriff für das Stichwortverzeichnis festlegen"
        onClick={() => { setMain(((host as any)?.ui.selection.getSnapshot().quotedText ?? '').trim()); setSub(''); setOpen(true); }} />
      <div className="stack">
        <Btn icon={Library} label="Index einfügen" showLabel onClick={() => op(insertIndex, 'Stichwortverzeichnis eingefügt.')} />
        <Btn icon={RefreshCw} label="Index aktualisieren" showLabel onClick={() => op(rebuildIndexes, 'Stichwortverzeichnis aktualisiert.')} />
      </div>
      {open && (
        <Modal title="Indexeintrag festlegen" onClose={() => setOpen(false)} onSubmit={() => { setOpen(false); if (main.trim()) void op((e) => markIndexEntry(e, main.trim(), sub.trim() || undefined), 'Indexeintrag festgelegt.'); }}>
          <div className="grid2">
            <label>Haupteintrag<input autoFocus value={main} onChange={(e) => setMain(e.target.value)} /></label>
            <label>Untereintrag<input value={sub} onChange={(e) => setSub(e.target.value)} /></label>
          </div>
        </Modal>
      )}
    </>
  );
}

// ---------- Zitate und Literaturverzeichnis ----------
const SOURCE_TYPES: [string, string][] = [['book', 'Buch'], ['journalArticle', 'Zeitschriftenartikel'], ['website', 'Webseite'], ['report', 'Bericht'], ['thesis', 'Abschlussarbeit'], ['conferenceProceedings', 'Konferenzband'], ['misc', 'Sonstiges']];

export function CitationButtons() {
  const host = useSuperDocHost() as unknown as Engine | null;
  const op = useOp();
  const [open, setOpen] = useState(false);
  const [sources, setSources] = useState<{ id: string; title: string; authors: string; year: string }[]>([]);
  const [sel, setSel] = useState('');
  const [f, setF] = useState({ type: 'book', title: '', authors: '', year: '', publisher: '', city: '', url: '' });
  const load = useCallback(async () => { if (host) { const s = await listSources(host); setSources(s); setSel((cur) => cur || s[0]?.id || ''); } }, [host]);
  return (
    <>
      <Btn icon={Quote} label="Zitat einfügen" large onClick={() => { void load(); setOpen(true); }} />
      <Btn icon={BookMarked} label="Literatur­verzeichnis" large onClick={() => op(insertBibliography, 'Literaturverzeichnis eingefügt.')} />
      {open && (
        <Modal title="Zitat einfügen" wide onClose={() => setOpen(false)} onSubmit={() => {
          if (f.title.trim()) {
            void op(async (e) => { const id = await addSource(e, f); await insertCitation(e, [id]); }, 'Quelle angelegt und zitiert.');
          } else if (sel) void op((e) => insertCitation(e, [sel]), 'Zitat eingefügt.');
          setOpen(false);
        }}>
          {sources.length > 0 && (
            <label className="field-full">Vorhandene Quelle
              <select value={sel} onChange={(e) => setSel(e.target.value)}>
                {sources.map((s) => <option key={s.id} value={s.id}>{s.authors ? `${s.authors} (${s.year}): ` : ''}{s.title}</option>)}
              </select>
            </label>
          )}
          <h4>{sources.length ? 'Oder neue Quelle anlegen' : 'Neue Quelle'}</h4>
          <div className="grid2">
            <label>Typ<select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{SOURCE_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <label>Jahr<input inputMode="numeric" value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })} /></label>
            <label>Titel<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
            <label>Autor(en)<input value={f.authors} placeholder="Nachname, Vorname; …" onChange={(e) => setF({ ...f, authors: e.target.value })} /></label>
            <label>Verlag<input value={f.publisher} onChange={(e) => setF({ ...f, publisher: e.target.value })} /></label>
            <label>Ort<input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></label>
            {f.type === 'website' && <label>Adresse (URL)<input value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></label>}
          </div>
        </Modal>
      )}
    </>
  );
}

// ---------- Dokumentschutz ----------
const PROTECT: [Protection, string, string][] = [
  ['none', 'Keine Einschränkung', 'Dokument frei bearbeitbar'],
  ['readOnly', 'Nur lesen', 'Keine Änderungen erlaubt'],
  ['comments', 'Nur Kommentare', 'Nur Kommentare dürfen eingefügt werden'],
  ['trackedChanges', 'Nur nachverfolgte Änderungen', 'Alle Änderungen werden markiert'],
  ['forms', 'Nur Formulare ausfüllen', 'Nur Formularfelder sind bearbeitbar'],
];
export function ProtectMenu() {
  const host = useSuperDocHost() as unknown as Engine | null;
  const op = useOp();
  const [mode, setMode] = useState<Protection>('none');
  useEffect(() => { if (host) void getProtection(host).then(setMode); }, [host]);
  return (
    <Dropdown title="Bearbeitung einschränken" trigger={(t) => <Btn icon={mode === 'none' ? LockOpen : Lock} label="Bearbeitung einschränken" large on={mode !== 'none'} onClick={t} />}>
      {(close) => (
        <div className="menu">
          {PROTECT.map(([m, l, d]) => (
            <button key={m} className={m === mode ? 'on' : ''} onClick={() => { close(); void op(async (e) => { await setProtection(e, m); setMode(await getProtection(e)); }, m === 'none' ? 'Schutz aufgehoben.' : `Schutz: ${l}`); }}>
              <strong>{m === mode ? '✓ ' : ''}{l}</strong><span className="menu-sub">{d}</span>
            </button>
          ))}
          <p className="hint" style={{ padding: '6px 10px', maxWidth: 260 }}>Ohne Kennwort – wird von Word beim Öffnen beachtet.</p>
        </div>
      )}
    </Dropdown>
  );
}

// ---------- Kommentarbereich ----------
export function CommentsPane({ onClose }: { onClose: () => void }) {
  const host = useSuperDocHost() as unknown as Engine | null;
  const selection = useSuperDocSelection();
  const op = useOp();
  const { notify } = useApp();
  const [items, setItems] = useState<CommentItem[] | null>(null);
  const [reply, setReply] = useState<Record<string, string>>({});
  const [showDone, setShowDone] = useState(true);
  const reload = useCallback(async () => { if (host) setItems(await listComments(host).catch(() => [])); }, [host]);
  useEffect(() => { void reload(); }, [reload, selection.quotedText]);
  const act = (fn: (e: Engine) => Promise<unknown>, done?: string) => op(async (e) => { await fn(e); await reload(); }, done);
  const roots = (items ?? []).filter((c) => !c.parentId && (showDone || !c.resolved));
  const fmt = (d: string | number) => { const t = new Date(d); return Number.isNaN(t.getTime()) ? '' : t.toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }); };
  return (
    <aside className="navpane comments-pane" aria-label="Kommentare">
      <header>
        <span><MessagesSquare size={15} style={{ verticalAlign: '-2px' }} /> Kommentare</span>
        <button className="rb" aria-label="Kommentare schließen" onClick={onClose}><X /></button>
      </header>
      <label className="check" style={{ padding: '0 14px 6px' }}><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Erledigte anzeigen</label>
      <div className="nav-list">
        {items === null && <p className="hint">Wird geladen …</p>}
        {items && !roots.length && <p className="hint">Keine Kommentare. Text markieren und „Neuer Kommentar“ wählen.</p>}
        {roots.map((c) => (
          <div key={c.id} className={`cmt${c.resolved ? ' done' : ''}`}>
            {c.quote && <blockquote>{c.quote}</blockquote>}
            {[c, ...(items ?? []).filter((r) => r.parentId === c.id)].map((m) => (
              <div key={m.id} className={m === c ? 'cmt-main' : 'cmt-reply'}>
                <div className="cmt-head"><strong>{m.author || 'Unbekannt'}</strong><span>{fmt(m.date)}</span></div>
                <div className="cmt-text">{m.text}</div>
              </div>
            ))}
            <div className="cmt-actions">
              <input value={reply[c.id] ?? ''} placeholder="Antworten …" aria-label="Antwort" onChange={(e) => setReply({ ...reply, [c.id]: e.target.value })}
                onKeyDown={(e) => { if (e.key === 'Enter' && (reply[c.id] ?? '').trim()) { const t = reply[c.id].trim(); setReply({ ...reply, [c.id]: '' }); void act((x) => replyComment(x, c.id, t)); } }} />
              <button className="rb" aria-label="Antwort senden" disabled={!(reply[c.id] ?? '').trim()}
                onClick={() => { const t = (reply[c.id] ?? '').trim(); if (t) { setReply({ ...reply, [c.id]: '' }); void act((x) => replyComment(x, c.id, t)); } }}><Reply /></button>
              <button className="rb" aria-label={c.resolved ? 'Wieder öffnen' : 'Erledigt'} title={c.resolved ? 'Wieder öffnen' : 'Als erledigt markieren'}
                onClick={() => void act((x) => resolveComment(x, c.id, !c.resolved))}>{c.resolved ? <RotateCcwSquare /> : <CircleCheck />}</button>
              <button className="rb" aria-label="Kommentar löschen" onClick={() => {
                if (window.confirm('Kommentar samt Antworten löschen?')) void act(async (x) => { await deleteComment(x, c.id); notify('Kommentar gelöscht.'); });
              }}><Trash2 /></button>
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}

