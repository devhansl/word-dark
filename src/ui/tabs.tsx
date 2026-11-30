/** Ribbon-Registerkarten: Einfügen, Layout, Verweise, Ansicht sowie Tabellen- und Bildwerkzeuge. */
import { useEffect, useRef, useState } from 'react';
import type { Engine } from '../engine/engine';
import {
  insertTextAtCursor,
  alignImage, applyPageSetup, imageIdFromDomId, imageWidthCm, PAPER_CM, readPageSetup, readParagraphFormat, setImageWidthCm, setParagraphFormat,
} from '../engine/docops2';
import {
  AlignCenter, AlignLeft, AlignRight, ArrowDownToLine, ArrowLeftToLine, ArrowRightToLine, ArrowUpToLine, Columns2, Columns3, Eraser, FileText, Grid3x3,
  Hash, Image, ListTree, Maximize2, Minimize2, Minus, PaintBucket, PanelLeft, PanelTop, PanelBottom, Pilcrow,
  RectangleHorizontal, RectangleVertical, RefreshCw, SpellCheck, Settings2, SlidersHorizontal, Ruler, ScanLine, Search, SeparatorHorizontal, Square, SquareSplitHorizontal,
  Table, TableCellsMerge, Trash2, WrapText, ZoomIn, ZoomOut, FileStack, CalendarDays, Omega, BookA, BookOpen, Focus, GitCompareArrows, Superscript, MessageSquarePlus, FilePen, Check, CheckCheck, X, Ban, MessagesSquare,
} from 'lucide-react';
import { useSuperDocCommand, useSuperDocHost, useSuperDocSelection, useSuperDocZoom } from 'superdoc/ui/react';
import { PageSetupDialog, ParagraphDialog, TextPrompt } from './dialogs';
import { addComment, insertNote } from '../engine/docops3';
import { CaptionRefButtons, TableStyleControls, TabStopsDialog, WatermarkMenu } from './features';
import {
  CitationButtons, FormFieldMenu, ImageEditControls, IndexButtons, LineNumberMenu, LinkButtons, NoteOptionsButton, PageBorderMenu,
  ProtectMenu, SectionOptionsButton, TableCellControls, TableDataControls, TextToTableButton,
} from './features2';
import { openHeaderFooter, placePageNumber, removeAllPageNumbers, type PageNumberStyle } from '../engine/headerzones';
import { Btn, Cmd, Dropdown, Group } from './controls';
import { useApp, useOp } from './AppContext';
import {
  CM_PER_INCH, deleteImage, insertPageBreak, insertSectionBreak,
  scaleImage, setCellShading, setColumns, setImageWrap, setMargins, setOrientation, setTableBorders,
  updateTocs, type WrapType,
} from '../engine/docops';
import { clampZoom } from '../lib/zoom';

// ---------- Einfügen ----------
export function InsertTab() {
  const { insertImage } = useApp();
  const op = useOp();
  return (
    <>
      <Group label="Seiten">
        <Btn icon={SeparatorHorizontal} label="Seitenumbruch" large title="Seitenumbruch (Strg+Enter)" onClick={insertPageBreak} />
      </Group>
      <Group label="Tabellen"><TableInsert /><TextToTableButton /></Group>
      <Group label="Illustrationen"><Btn icon={Image} label="Bilder" large onClick={insertImage} /></Group>
      <Group label="Links"><LinkButtons /></Group>
      <Group label="Kopf- und Fußzeile">
        <Btn icon={PanelTop} label="Kopfzeile" large onClick={() => op((e) => openHeaderFooter(e, 'header'))} />
        <Btn icon={PanelBottom} label="Fußzeile" large onClick={() => op((e) => openHeaderFooter(e, 'footer'))} />
        <PageNumberMenu />
        <SectionOptionsButton label="Optionen" />
      </Group>
      <Group label="Text">
        <DateMenu />
        <SymbolMenu />
      </Group>
      <Group label="Formulare"><FormFieldMenu /></Group>
    </>
  );
}

function TableInsert() {
  const cmd = useSuperDocCommand('table-insert');
  const [hover, setHover] = useState<[number, number]>([0, 0]);
  return (
    <Dropdown title={hover[0] ? `Tabelle ${hover[1]} × ${hover[0]}` : 'Tabelle einfügen'} trigger={(t) => (
      <Btn icon={Table} label="Tabelle" large disabled={!cmd.enabled} onClick={t} />
    )}>
      {(close) => (
        <div className="table-grid" onMouseLeave={() => setHover([0, 0])}>
          {Array.from({ length: 8 * 10 }, (_, i) => {
            const r = Math.floor(i / 10) + 1, c = (i % 10) + 1;
            return (
              <button key={i} className={`cell${r <= hover[0] && c <= hover[1] ? ' on' : ''}`} aria-label={`${c} × ${r} Tabelle`}
                onMouseEnter={() => setHover([r, c])} onClick={() => { cmd.execute({ rows: r, columns: c }); close(); }} />
            );
          })}
        </div>
      )}
    </Dropdown>
  );
}

const PN_STYLES: [PageNumberStyle, string][] = [
  ['x', '1'], ['seite-x', 'Seite 1'], ['seite-x-von-y', 'Seite 1 von 3'], ['x-von-y', '1 von 3'], ['x/y', '1 / 3'],
];

function PageNumberMenu() {
  const op = useOp();
  const [kind, setKind] = useState<'header' | 'footer'>('footer');
  const [align, setAlign] = useState<'left' | 'center' | 'right'>('center');
  const pos = (k: 'header' | 'footer', a: 'left' | 'center' | 'right', label: string) => (
    <button type="button" className={kind === k && align === a ? 'on' : ''} onClick={() => { setKind(k); setAlign(a); }}>{label}</button>
  );
  return (
    <Dropdown title="Seitenzahlen" trigger={(t) => <Btn icon={Hash} label="Seitenzahl" large onClick={t} />}>
      {(close) => (
        <div className="pn-panel">
          <div className="pop-title">Position</div>
          <div className="pn-pos">
            {pos('header', 'left', 'Oben links')}{pos('header', 'center', 'Oben Mitte')}{pos('header', 'right', 'Oben rechts')}
            {pos('footer', 'left', 'Unten links')}{pos('footer', 'center', 'Unten Mitte')}{pos('footer', 'right', 'Unten rechts')}
          </div>
          <div className="pop-title" style={{ marginTop: 10 }}>Format</div>
          <div className="menu">
            {PN_STYLES.map(([st, label]) => (
              <button key={st} onClick={() => { close(); void op((e) => placePageNumber(e, kind, align, st), 'Seitenzahl gesetzt.'); }}>{label}</button>
            ))}
            <hr />
            <button onClick={() => { close(); void op(removeAllPageNumbers, 'Seitenzahlen entfernt.'); }}>Seitenzahlen entfernen</button>
          </div>
        </div>
      )}
    </Dropdown>
  );
}

/** Datum im deutschen Format einfügen. */
function DateMenu() {
  const op = useOp();
  const d = new Date();
  const formats = [
    d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }),
    d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }),
    d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    d.toISOString().slice(0, 10),
  ];
  return (
    <Dropdown title="Datum einfügen" trigger={(t) => <Btn icon={CalendarDays} label="Datum" large onClick={t} />}>
      {(close) => (
        <div className="menu">
          {formats.map((f) => <button key={f} onClick={() => { close(); void op((e) => insertTextAtCursor(e, f)); }}>{f}</button>)}
        </div>
      )}
    </Dropdown>
  );
}

// ---------- Layout ----------
const MARGIN_PRESETS: [string, number, number, number, number][] = [
  // Name, oben, unten, links, rechts (cm) – wie Word (Deutschland)
  ['Normal', 2.5, 2, 2.5, 2.5], ['Schmal', 1.27, 1.27, 1.27, 1.27], ['Mittel', 2.54, 2.54, 1.91, 1.91], ['Breit', 2.54, 2.54, 5.08, 5.08],
  ['DIN 5008 Brief', 2.7, 2, 2.5, 2],
];
const cm = (v: number) => v / CM_PER_INCH;
const fmtCm = (v: number) => String(v).replace('.', ',');

export function LayoutTab() {
  const op = useOp();
  const [dialog, setDialog] = useState<'page' | 'para' | 'tabs' | null>(null);
  const paper = (w: number, h: number) => op(async (e) => {
    const p = await readPageSetup(e);
    const land = p.orientation === 'landscape';
    await applyPageSetup(e, { ...p, width: land ? h : w, height: land ? w : h }, true);
  });
  return (
    <>
      <Group label="Seite einrichten">
        <Dropdown title="Seitenränder" trigger={(t) => <Btn icon={ScanLine} label="Seitenränder" large onClick={t} />}>
          {(close) => (
            <div className="menu">
              {MARGIN_PRESETS.map(([n, t, b, l, r]) => (
                <button key={n} onClick={() => { close(); void op((e) => setMargins(e, { top: cm(t), bottom: cm(b), left: cm(l), right: cm(r) })); }}>
                  <strong>{n}</strong><span className="menu-sub">Oben {fmtCm(t)} · Unten {fmtCm(b)} · Links {fmtCm(l)} · Rechts {fmtCm(r)} cm</span>
                </button>
              ))}
              <hr />
              <button onClick={() => { close(); setDialog('page'); }}>Benutzerdefinierte Seitenränder …</button>
            </div>
          )}
        </Dropdown>
        <Dropdown title="Ausrichtung" trigger={(t) => <Btn icon={RectangleVertical} label="Ausrichtung" large onClick={t} />}>
          {(close) => (
            <div className="menu">
              <button onClick={() => { close(); void op((e) => setOrientation(e, 'portrait')); }}><RectangleVertical size={16} /> Hochformat</button>
              <button onClick={() => { close(); void op((e) => setOrientation(e, 'landscape')); }}><RectangleHorizontal size={16} /> Querformat</button>
            </div>
          )}
        </Dropdown>
        <Dropdown title="Format" trigger={(t) => <Btn icon={FileText} label="Format" large onClick={t} />}>
          {(close) => (
            <div className="menu">
              {PAPER_CM.map(([n, w, h]) => (
                <button key={n} onClick={() => { close(); void paper(w, h); }}>
                  <strong>{n}</strong><span className="menu-sub">{fmtCm(w)} × {fmtCm(h)} cm</span>
                </button>
              ))}
              <hr />
              <button onClick={() => { close(); setDialog('page'); }}>Weitere Papierformate …</button>
            </div>
          )}
        </Dropdown>
        <Dropdown title="Spalten" trigger={(t) => <Btn icon={Columns2} label="Spalten" large onClick={t} />}>
          {(close) => (
            <div className="menu">
              {[1, 2, 3].map((n) => (
                <button key={n} onClick={() => { close(); void op((e) => setColumns(e, n)); }}>{n === 1 ? 'Eine' : n === 2 ? 'Zwei' : 'Drei'}</button>
              ))}
            </div>
          )}
        </Dropdown>
        <Dropdown title="Umbrüche" trigger={(t) => <Btn icon={FileStack} label="Umbrüche" large onClick={t} />}>
          {(close) => (
            <div className="menu">
              <button onClick={() => { close(); insertPageBreak(); }}><strong>Seitenumbruch</strong><span className="menu-sub">Strg+Enter</span></button>
              <button onClick={() => { close(); void op(insertSectionBreak); }}><strong>Abschnittsumbruch – nächste Seite</strong><span className="menu-sub">Neuer Abschnitt mit eigenem Seitenformat</span></button>
            </div>
          )}
        </Dropdown>
        <LineNumberMenu />
        <SectionOptionsButton />
        <Btn icon={Settings2} label="Seite einrichten" large onClick={() => setDialog('page')} />
      </Group>
      <Group label="Absatz">
        <ParagraphSpinners />
        <Btn icon={SlidersHorizontal} label="Absatz …" large onClick={() => setDialog('para')} />
        <Btn icon={ArrowRightToLine} label="Tabstopps" large onClick={() => setDialog('tabs')} />
      </Group>
      <Group label="Seitenhintergrund">
        <WatermarkMenu />
        <PageBorderMenu />
      </Group>
      {dialog === 'page' && <PageSetupDialog onClose={() => setDialog(null)} />}
      {dialog === 'para' && <ParagraphDialog onClose={() => setDialog(null)} />}
      {dialog === 'tabs' && <TabStopsDialog onClose={() => setDialog(null)} />}
    </>
  );
}

/** Einzug (cm) und Abstand (pt) direkt im Menüband – wie in Word unter Layout. */
function ParagraphSpinners() {
  const host = useSuperDocHost() as unknown as Engine | null;
  const sel = useSuperDocSelection();
  const op = useOp();
  const [v, setV] = useState({ left: '', right: '', before: '', after: '' });
  const loaded = useRef(v);
  const blockId = (sel.selectionTarget as any)?.start?.blockId;
  useEffect(() => {
    if (!host || !blockId) return;
    void readParagraphFormat(host).then((p) => {
      const nv = {
        left: fmtCm(Math.round((p.left ?? 0) * 100) / 100), right: fmtCm(Math.round((p.right ?? 0) * 100) / 100),
        before: fmtCm(p.before ?? 0), after: fmtCm(p.after ?? 0),
      };
      loaded.current = nv; setV(nv);
    });
  }, [host, blockId]);
  const apply = (k: keyof typeof v) => {
    if (v[k] === loaded.current[k]) return; // unverändert: nichts festschreiben
    loaded.current = { ...loaded.current, [k]: v[k] };
    const n = Number(v[k].replace(',', '.'));
    if (Number.isNaN(n)) return;
    void op((e) => setParagraphFormat(e, { [k]: n }));
  };
  const field = (k: keyof typeof v, label: string, unit: string) => (
    <>
      <span>{label}</span>
      <span className="unit-input">
        <input inputMode="decimal" aria-label={`${label} (${unit})`} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(k); } }} onBlur={() => apply(k)} />
        <em>{unit}</em>
      </span>
    </>
  );
  return (
    <>
      <div className="para-spin">
        <span className="ps-title">Einzug</span>
        {field('left', 'Links', 'cm')}{field('right', 'Rechts', 'cm')}
      </div>
      <div className="para-spin">
        <span className="ps-title">Abstand</span>
        {field('before', 'Vor', 'pt')}{field('after', 'Nach', 'pt')}
      </div>
    </>
  );
}

// ---------- Verweise ----------
export function ReferencesTab() {
  const op = useOp();
  const [note, setNote] = useState<'footnote' | 'endnote' | null>(null);
  return (
    <>
      <Group label="Inhaltsverzeichnis">
        <Cmd id="table-of-contents-insert" icon={ListTree} label="Inhaltsverzeichnis" large />
        <Btn icon={RefreshCw} label="Aktualisieren" large title="Inhaltsverzeichnis aktualisieren"
          onClick={() => op(async (e) => { const n = await updateTocs(e); if (!n) throw new Error('Kein Inhaltsverzeichnis vorhanden.'); }, 'Inhaltsverzeichnis aktualisiert.')} />
      </Group>
      <Group label="Beschriftungen">
        <CaptionRefButtons />
      </Group>
      <Group label="Fußnoten">
        <Btn icon={Superscript} label="Fußnote einfügen" large title="Fußnote einfügen (Strg+Alt+F)" onClick={() => setNote('footnote')} />
        <Btn icon={ArrowDownToLine} label="Endnote einfügen" large onClick={() => setNote('endnote')} />
        <NoteOptionsButton />
      </Group>
      <Group label="Zitate und Literaturverzeichnis"><CitationButtons /></Group>
      <Group label="Index"><IndexButtons /></Group>
      {note && <TextPrompt title={note === 'footnote' ? 'Fußnote einfügen' : 'Endnote einfügen'} label="Text der Anmerkung" multiline
        onClose={() => setNote(null)} onOk={(v) => void op((e) => insertNote(e, note, v), note === 'footnote' ? 'Fußnote eingefügt.' : 'Endnote eingefügt.')} />}
    </>
  );
}

// ---------- Überprüfen ----------
export function ReviewTab() {
  const { spellcheck, setSpellcheck, thesaurusOpen, setThesaurusOpen, compareDocs, commentsOpen, setCommentsOpen } = useApp();
  const op = useOp();
  const mode = useSuperDocCommand('document-mode');
  const tracking = mode.value === 'suggesting';
  const [comment, setComment] = useState(false);
  return (
    <>
      <Group label="Rechtschreibung">
        <Btn icon={SpellCheck} label="Rechtschreibung" large on={spellcheck} onClick={() => setSpellcheck(!spellcheck)}
          title={spellcheck ? 'Rechtschreibprüfung ausschalten' : 'Rechtschreibprüfung einschalten (Deutsch, offline)'} />
      </Group>
      <Group label="Dokumentprüfung">
        <Btn icon={BookA} label="Thesaurus" large on={thesaurusOpen} title="Synonyme (Umschalt+F7)" onClick={() => setThesaurusOpen(!thesaurusOpen)} />
      </Group>
      <Group label="Vergleichen">
        <Btn icon={GitCompareArrows} label="Vergleichen" large title="Mit einer anderen Fassung vergleichen – Unterschiede werden als Änderungen markiert" onClick={compareDocs} />
      </Group>
      <Group label="Kommentare">
        <Btn icon={MessageSquarePlus} label="Neuer Kommentar" large title="Kommentar zur Markierung (Strg+Alt+M)" onClick={() => setComment(true)} />
        <Btn icon={MessagesSquare} label="Kommentare anzeigen" large on={commentsOpen} title="Kommentarbereich: antworten, erledigen, löschen" onClick={() => setCommentsOpen(!commentsOpen)} />
      </Group>
      <Group label="Nachverfolgung">
        <Btn icon={FilePen} label="Änderungen nachverfolgen" large on={tracking} disabled={!mode.enabled}
          title="Änderungen werden markiert statt direkt übernommen" onClick={() => mode.execute(tracking ? 'editing' : 'suggesting')} />
      </Group>
      <Group label="Änderungen">
        <div className="stack">
          <Cmd id="track-changes-accept-selection" icon={Check} label="Annehmen" showLabel />
          <Cmd id="track-changes-reject-selection" icon={X} label="Ablehnen" showLabel />
        </div>
        <div className="stack">
          <Cmd id="acceptAllChanges" icon={CheckCheck} label="Alle annehmen" showLabel />
          <Cmd id="rejectAllChanges" icon={Ban} label="Alle ablehnen" showLabel />
        </div>
      </Group>
      {comment && <TextPrompt title="Neuer Kommentar" label="Kommentar zur markierten Stelle" multiline
        onClose={() => setComment(false)} onOk={(v) => { if (v) void op((e) => addComment(e, v), 'Kommentar eingefügt.'); }} />}
      <Group label="Schützen"><ProtectMenu /></Group>
    </>
  );
}

// ---------- Ansicht ----------
export function ViewTab() {
  const { navOpen, setNavOpen, rulers, setRulers, setFocusMode, readMode, setReadMode } = useApp();
  const zoom = useSuperDocZoom();
  const cmd = useSuperDocCommand('zoom');
  const fit = useSuperDocCommand('zoom-fit-width');
  const set = (v: number) => cmd.execute(clampZoom(v));
  return (
    <>
      <Group label="Anzeigen">
        <Btn icon={PanelLeft} label="Navigationsbereich" large on={navOpen} onClick={() => setNavOpen(!navOpen)} />
        <Btn icon={Ruler} label="Lineal" large on={rulers} title="Lineal waagerecht und senkrecht" onClick={() => setRulers(!rulers)} />
        <Cmd id="formatting-marks" icon={Pilcrow} label="Formatierungszeichen" large />
      </Group>
      <Group label="Modus">
        <Btn icon={BookOpen} label="Lesemodus" large on={readMode} title="Nur lesen, Menüband ausgeblendet (Esc beendet)" onClick={() => setReadMode(!readMode)} />
        <Btn icon={Focus} label="Fokusmodus" large title="Nur das Dokument anzeigen (Esc beendet)" onClick={() => setFocusMode(true)} />
      </Group>
      <Group label="Zoom">
        <Btn icon={ZoomOut} label="Verkleinern" large onClick={() => set((zoom.value || 100) - 10)} />
        <Btn icon={Search} label="100 %" large onClick={() => set(100)} />
        <Btn icon={ZoomIn} label="Vergrößern" large onClick={() => set((zoom.value || 100) + 10)} />
        <Btn icon={Columns3} label="Seitenbreite" large on={zoom.mode === 'fit-width'} disabled={!fit.enabled} onClick={() => fit.execute()} />
      </Group>
    </>
  );
}

// ---------- Tabellenlayout (kontextabhängig) ----------
const SHADES = ['#FFFFFF', '#F2F2F2', '#D9D9D9', '#BFBFBF', '#DEEBF6', '#BDD7EE', '#E2EFD9', '#C5E0B3', '#FFF2CC', '#FEE599', '#FBE5D5', '#F7CBAC', '#4472C4', '#ED7D31', '#70AD47', '#FFC000'];

export function TableTab() {
  const op = useOp();
  return (
    <>
      <Group label="Zeilen und Spalten">
        <div className="stack">
          <Cmd id="table-add-row-before" icon={ArrowUpToLine} label="Oberhalb einfügen" showLabel />
          <Cmd id="table-add-row-after" icon={ArrowDownToLine} label="Unterhalb einfügen" showLabel />
        </div>
        <div className="stack">
          <Cmd id="table-add-column-before" icon={ArrowLeftToLine} label="Links einfügen" showLabel />
          <Cmd id="table-add-column-after" icon={ArrowRightToLine} label="Rechts einfügen" showLabel />
        </div>
      </Group>
      <Group label="Löschen">
        <div className="stack">
          <Cmd id="table-delete-row" icon={Minus} label="Zeile löschen" showLabel />
          <Cmd id="table-delete-column" icon={Minus} label="Spalte löschen" showLabel />
        </div>
        <Cmd id="table-delete" icon={Trash2} label="Tabelle löschen" large />
      </Group>
      <Group label="Zusammenführen">
        <Cmd id="table-merge-cells" icon={TableCellsMerge} label="Zellen verbinden" large />
        <Cmd id="table-split-cell" icon={SquareSplitHorizontal} label="Zellen teilen" large />
      </Group>
      <Group label="Zellengröße und Ausrichtung"><TableCellControls /></Group>
      <Group label="Daten"><TableDataControls /></Group>
      <Group label="Formatvorlagen">
        <TableStyleControls />
      </Group>
      <Group label="Entwurf">
        <Dropdown title="Schattierung" trigger={(t) => <Btn icon={PaintBucket} label="Schattierung" large onClick={t} />}>
          {(close) => (
            <>
              <div className="swatches" style={{ gridTemplateColumns: 'repeat(8, 22px)' }}>
                {SHADES.map((c) => <button key={c} className="swatch" title={c} style={{ background: c }}
                  onClick={() => { close(); void op((e) => setCellShading(e, c)); }} />)}
              </div>
              <div className="menu" style={{ marginTop: 8 }}>
                <button onClick={() => { close(); void op((e) => setCellShading(e, null)); }}>Keine Farbe</button>
              </div>
            </>
          )}
        </Dropdown>
        <Dropdown title="Rahmen" trigger={(t) => <Btn icon={Grid3x3} label="Rahmen" large onClick={t} />}>
          {(close) => (
            <div className="menu">
              <button onClick={() => { close(); void op((e) => setTableBorders(e, 'all')); }}><Grid3x3 size={16} /> Alle Rahmenlinien</button>
              <button onClick={() => { close(); void op((e) => setTableBorders(e, 'box')); }}><Square size={16} /> Rahmenlinien außen</button>
              <button onClick={() => { close(); void op((e) => setTableBorders(e, 'none')); }}><Eraser size={16} /> Kein Rahmen</button>
            </div>
          )}
        </Dropdown>
      </Group>
    </>
  );
}

// ---------- Bildformat (kontextabhängig) ----------
const WRAPS: [WrapType, string][] = [
  ['Inline', 'Mit Text in Zeile'], ['Square', 'Quadrat'], ['Tight', 'Passend'], ['TopAndBottom', 'Oben und unten'], ['None', 'Vor/hinter den Text'],
];

export function ImageTab() {
  const { image, setImage } = useApp();
  const op = useOp();
  const [width, setWidth] = useState('');
  const withId = (fn: (e: Engine, id: string) => Promise<unknown>) => op(async (e) => {
    const id = image ? (await imageIdFromDomId(e, image.domId)) ?? image.imageId : null;
    if (!id) throw new Error('Kein Bild ausgewählt.');
    await fn(e, id);
    setWidth(String(await imageWidthCm(e, id)).replace('.', ','));
  });
  useEffect(() => { if (image) void withId(async () => {}); /* Breite anzeigen */ }, [image?.domId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!image) return null;
  return (
    <>
      <Group label="Anordnen">
        <Dropdown title="Textumbruch" trigger={(t) => <Btn icon={WrapText} label="Textumbruch" large onClick={t} />}>
          {(close) => (
            <div className="menu">
              {WRAPS.map(([w, label]) => <button key={w} onClick={() => { close(); void withId((e, id) => setImageWrap(e, id, w)); }}>{label}</button>)}
            </div>
          )}
        </Dropdown>
        <div className="stack">
          <Btn icon={AlignLeft} label="Links" showLabel onClick={() => withId((e, id) => alignImage(e, id, 'left'))} />
          <Btn icon={AlignCenter} label="Zentriert" showLabel onClick={() => withId((e, id) => alignImage(e, id, 'center'))} />
        </div>
        <div className="stack">
          <Btn icon={AlignRight} label="Rechts" showLabel onClick={() => withId((e, id) => alignImage(e, id, 'right'))} />
        </div>
      </Group>
      <Group label="Größe">
        <label className="num-field">Breite
          <input inputMode="decimal" value={width} onChange={(ev) => setWidth(ev.target.value)} aria-label="Bildbreite in cm"
            onKeyDown={(ev) => { if (ev.key === 'Enter') { const v = Number(width.replace(',', '.')); if (v > 0) void withId((e, id) => setImageWidthCm(e, id, v)); } }} />
          <span>cm</span>
        </label>
        <div className="stack">
          <Btn icon={Maximize2} label="Vergrößern" showLabel onClick={() => withId((e, id) => scaleImage(e, id, 1.1))} />
          <Btn icon={Minimize2} label="Verkleinern" showLabel onClick={() => withId((e, id) => scaleImage(e, id, 1 / 1.1))} />
        </div>
      </Group>
      <Group label="Bearbeiten">
        <ImageEditControls withId={withId} />
        <Btn icon={Trash2} label="Bild löschen" large onClick={() => withId(async (e, id) => { await deleteImage(e, id); setImage(null); })} />
      </Group>
    </>
  );
}


// ---------- Symbole ----------
const SYMBOLS: [string, string[]][] = [
  ['Häufig', ['„', '“', '‚', '‘', '»', '«', '–', '—', '…', '€', '§', '©', '®', '™', '°', '±', '×', '÷', '·', '•', '¶', '†']],
  ['Mathematik', ['≈', '≠', '≤', '≥', '∞', '√', '∑', '∏', '∫', '∆', 'π', 'µ', 'Ω', '½', '¼', '¾', '²', '³', '‰', '∅', '∈', '∩']],
  ['Pfeile', ['→', '←', '↑', '↓', '↔', '⇒', '⇐', '⇔', '↗', '↘', '➔', '✓', '✗', '★', '☆', '♦', '■', '□', '●', '○', '▶', '◀']],
  ['Griechisch', ['α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'λ', 'ξ', 'ρ', 'σ', 'τ', 'φ', 'χ', 'ψ', 'ω', 'Γ', 'Θ', 'Λ', 'Σ', 'Φ']],
];

function SymbolMenu() {
  const op = useOp();
  return (
    <Dropdown title="Symbol einfügen" trigger={(t) => <Btn icon={Omega} label="Symbol" large onClick={t} />}>
      {() => (
        <div className="sym-panel">
          {SYMBOLS.map(([group, list]) => (
            <div key={group}>
              <div className="pop-title">{group}</div>
              <div className="sym-grid">
                {list.map((c) => <button key={c} type="button" title={`U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`}
                  onClick={() => void op((e) => insertTextAtCursor(e, c))}>{c}</button>)}
              </div>
            </div>
          ))}
        </div>
      )}
    </Dropdown>
  );
}
