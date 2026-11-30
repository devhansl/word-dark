/** Ribbon-Registerkarten: Einfügen, Layout, Verweise, Ansicht sowie Tabellen- und Bildwerkzeuge. */
import { useState } from 'react';
import {
  ArrowDownToLine, ArrowLeftToLine, ArrowRightToLine, ArrowUpToLine, Columns2, Columns3, Eraser, FileText, Grid3x3,
  Hash, Image, Link, ListTree, Maximize2, Minimize2, Minus, PaintBucket, PanelLeft, PanelTop, PanelBottom, Pilcrow,
  RectangleHorizontal, RectangleVertical, RefreshCw, SpellCheck, Ruler, ScanLine, Search, SeparatorHorizontal, Square, SquareSplitHorizontal,
  Table, TableCellsMerge, Trash2, WrapText, ZoomIn, ZoomOut, FileStack,
} from 'lucide-react';
import { useSuperDocCommand, useSuperDocZoom } from 'superdoc/ui/react';
import { Btn, Cmd, Dropdown, Group } from './controls';
import { useApp, useOp } from './AppContext';
import {
  CM_PER_INCH, currentSections, deleteImage, editHeaderFooter, insertPageBreak, insertSectionBreak, PAPER, removePageNumbers,
  scaleImage, setCellShading, setColumns, setImageWrap, setMargins, setOrientation, setPageNumbers, setPaper, setTableBorders,
  updateTocs, type PaperName, type WrapType,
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
      <Group label="Tabellen"><TableInsert /></Group>
      <Group label="Illustrationen"><Btn icon={Image} label="Bilder" large onClick={insertImage} /></Group>
      <Group label="Links"><Cmd id="link" icon={Link} label="Link" large /></Group>
      <Group label="Kopf- und Fußzeile">
        <Btn icon={PanelTop} label="Kopfzeile" large onClick={() => op((e) => editHeaderFooter(e, 'header'))} />
        <Btn icon={PanelBottom} label="Fußzeile" large onClick={() => op((e) => editHeaderFooter(e, 'footer'))} />
        <PageNumberMenu />
      </Group>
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

function PageNumberMenu() {
  const op = useOp();
  const items: [string, 'header' | 'footer', 'left' | 'center' | 'right'][] = [
    ['Seitenanfang – links', 'header', 'left'], ['Seitenanfang – zentriert', 'header', 'center'], ['Seitenanfang – rechts', 'header', 'right'],
    ['Seitenende – links', 'footer', 'left'], ['Seitenende – zentriert', 'footer', 'center'], ['Seitenende – rechts', 'footer', 'right'],
  ];
  return (
    <Dropdown title="Seitenzahlen" trigger={(t) => <Btn icon={Hash} label="Seitenzahl" large onClick={t} />}>
      {(close) => (
        <div className="menu">
          {items.map(([label, kind, align]) => (
            <button key={label} onClick={() => { close(); void op((e) => setPageNumbers(e, kind, align), 'Seitenzahlen eingefügt.'); }}>{label}</button>
          ))}
          <hr />
          <button onClick={() => { close(); void op(removePageNumbers, 'Seitenzahlen entfernt.'); }}>Seitenzahlen entfernen</button>
        </div>
      )}
    </Dropdown>
  );
}

// ---------- Layout ----------
const MARGIN_PRESETS: [string, number, number, number, number][] = [
  // Name, oben, unten, links, rechts (cm) – wie Word (Deutschland)
  ['Normal', 2.5, 2, 2.5, 2.5], ['Schmal', 1.27, 1.27, 1.27, 1.27], ['Mittel', 2.54, 2.54, 1.91, 1.91], ['Breit', 2.54, 2.54, 5.08, 5.08],
];
const cm = (v: number) => v / CM_PER_INCH;

export function LayoutTab() {
  const op = useOp();
  const [dialog, setDialog] = useState<null | { top: number; bottom: number; left: number; right: number }>(null);
  const openCustom = () => op(async (e) => {
    const [s] = await currentSections(e);
    const r = (v: number) => Math.round(v * CM_PER_INCH * 100) / 100;
    setDialog({ top: r(s.margins.top), bottom: r(s.margins.bottom), left: r(s.margins.left), right: r(s.margins.right) });
  });
  return (
    <>
      <Group label="Seite einrichten">
        <Dropdown title="Seitenränder" trigger={(t) => <Btn icon={ScanLine} label="Seitenränder" large onClick={t} />}>
          {(close) => (
            <div className="menu">
              {MARGIN_PRESETS.map(([n, t, b, l, r]) => (
                <button key={n} onClick={() => { close(); void op((e) => setMargins(e, { top: cm(t), bottom: cm(b), left: cm(l), right: cm(r) })); }}>
                  <strong>{n}</strong><span className="menu-sub">Oben {t} · Unten {b} · Links {l} · Rechts {r} cm</span>
                </button>
              ))}
              <hr />
              <button onClick={() => { close(); void openCustom(); }}>Benutzerdefinierte Seitenränder …</button>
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
              {(Object.keys(PAPER) as PaperName[]).map((p) => (
                <button key={p} onClick={() => { close(); void op((e) => setPaper(e, p)); }}>
                  <strong>{p}</strong><span className="menu-sub">{(PAPER[p][0] * CM_PER_INCH).toFixed(1).replace('.', ',')} × {(PAPER[p][1] * CM_PER_INCH).toFixed(1).replace('.', ',')} cm</span>
                </button>
              ))}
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
      </Group>
      <Group label="Absatz">
        <div className="stack">
          <Cmd id="indent-decrease" icon={ArrowLeftToLine} label="Einzug verkleinern" showLabel />
          <Cmd id="indent-increase" icon={ArrowRightToLine} label="Einzug vergrößern" showLabel />
        </div>
      </Group>
      {dialog && (
        <div className="modal-backdrop" onMouseDown={() => setDialog(null)}>
          <form className="modal" onMouseDown={(e) => e.stopPropagation()} onSubmit={(ev) => {
            ev.preventDefault();
            const d = dialog;
            setDialog(null);
            void op((e) => setMargins(e, { top: cm(d.top), bottom: cm(d.bottom), left: cm(d.left), right: cm(d.right) }));
          }}>
            <h3>Seitenränder (cm)</h3>
            <div className="grid2">
              {(['top', 'bottom', 'left', 'right'] as const).map((k) => (
                <label key={k}>{{ top: 'Oben', bottom: 'Unten', left: 'Links', right: 'Rechts' }[k]}
                  <input type="number" step="0.1" min="0" max="20" value={dialog[k]}
                    onChange={(ev) => setDialog({ ...dialog, [k]: Number(ev.target.value) })} />
                </label>
              ))}
            </div>
            <div className="actions">
              <button type="submit" className="btn primary">OK</button>
              <button type="button" className="btn" onClick={() => setDialog(null)}>Abbrechen</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

// ---------- Verweise ----------
export function ReferencesTab() {
  const op = useOp();
  return (
    <Group label="Inhaltsverzeichnis">
      <Cmd id="table-of-contents-insert" icon={ListTree} label="Inhaltsverzeichnis" large />
      <Btn icon={RefreshCw} label="Aktualisieren" large title="Inhaltsverzeichnis aktualisieren"
        onClick={() => op(async (e) => { const n = await updateTocs(e); if (!n) throw new Error('Kein Inhaltsverzeichnis vorhanden.'); }, 'Inhaltsverzeichnis aktualisiert.')} />
    </Group>
  );
}

// ---------- Überprüfen ----------
export function ReviewTab() {
  const { spellcheck, setSpellcheck } = useApp();
  return (
    <Group label="Rechtschreibung">
      <Btn icon={SpellCheck} label="Rechtschreibung" large on={spellcheck} onClick={() => setSpellcheck(!spellcheck)}
        title={spellcheck ? 'Rechtschreibprüfung ausschalten' : 'Rechtschreibprüfung einschalten (Deutsch, offline)'} />
      <p className="group-note">Fehler werden rot unterstrichen.<br />Rechtsklick bzw. lange tippen<br />zeigt Vorschläge.</p>
    </Group>
  );
}

// ---------- Ansicht ----------
export function ViewTab() {
  const { navOpen, setNavOpen } = useApp();
  const zoom = useSuperDocZoom();
  const cmd = useSuperDocCommand('zoom');
  const fit = useSuperDocCommand('zoom-fit-width');
  const set = (v: number) => cmd.execute(clampZoom(v));
  return (
    <>
      <Group label="Anzeigen">
        <Btn icon={PanelLeft} label="Navigationsbereich" large on={navOpen} onClick={() => setNavOpen(!navOpen)} />
        <Cmd id="ruler" icon={Ruler} label="Lineal" large />
        <Cmd id="formatting-marks" icon={Pilcrow} label="Formatierungszeichen" large />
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
  if (!image) return null;
  const id = image.imageId;
  return (
    <>
      <Group label="Anordnen">
        <Dropdown title="Textumbruch" trigger={(t) => <Btn icon={WrapText} label="Textumbruch" large onClick={t} />}>
          {(close) => (
            <div className="menu">
              {WRAPS.map(([w, label]) => <button key={w} onClick={() => { close(); void op((e) => setImageWrap(e, id, w)); }}>{label}</button>)}
            </div>
          )}
        </Dropdown>
      </Group>
      <Group label="Größe">
        <Btn icon={Maximize2} label="Vergrößern" large onClick={() => op((e) => scaleImage(e, id, 1.1))} />
        <Btn icon={Minimize2} label="Verkleinern" large onClick={() => op((e) => scaleImage(e, id, 1 / 1.1))} />
      </Group>
      <Group label="Bearbeiten">
        <Btn icon={Trash2} label="Bild löschen" large onClick={() => op(async (e) => { await deleteImage(e, id); setImage(null); })} />
      </Group>
    </>
  );
}

