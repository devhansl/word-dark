/** Word-ähnliches Ribbon mit Registerkarten. */
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Baseline, Bold, ClipboardPaste, Copy, Eraser, Highlighter,
  Image, IndentDecrease, IndentIncrease, Italic, Link, List, ListOrdered, ListTree, Paintbrush, Pilcrow, Redo2, Ruler,
  Scissors, Search, Strikethrough, Table, Underline, Undo2, ZoomIn, ZoomOut, Hash, FileText, AArrowUp, AArrowDown,
  ArrowUpDown, Columns2, ScanLine,
} from 'lucide-react';
import {
  useSuperDocCommand, useSuperDocFontOptions, useSuperDocFontSizeOptions, useSuperDocSlice, useSuperDocZoom,
} from 'superdoc/ui/react';
import type { StylesSlice } from 'superdoc/ui';
import { Btn, Caret, Cmd, ColorCmd, Dropdown, Group, keepFocus } from './controls';
import { clipboardAction } from '../lib/clipboard';

export type TabId = 'start' | 'insert' | 'layout' | 'view';
const TABS: [TabId, string][] = [['start', 'Start'], ['insert', 'Einfügen'], ['layout', 'Layout'], ['view', 'Ansicht']];

interface RibbonProps {
  tab: TabId;
  onTab: (t: TabId) => void;
  onFile: () => void;
  onInsertImage: () => void;
  onNotify: (msg: string) => void;
}

export function Ribbon({ tab, onTab, onFile, onInsertImage, onNotify }: RibbonProps) {
  return (
    <>
      <div className="tabs" role="tablist">
        <button className="tab file" onClick={onFile}>Datei</button>
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={`tab${tab === id ? ' active' : ''}`}
            onClick={() => onTab(id)} {...keepFocus}>{label}</button>
        ))}
      </div>
      <div className="ribbon" role="toolbar" aria-label="Menüband">
        {tab === 'start' && <StartTab onNotify={onNotify} />}
        {tab === 'insert' && <InsertTab onInsertImage={onInsertImage} />}
        {tab === 'layout' && <LayoutTab />}
        {tab === 'view' && <ViewTab />}
      </div>
    </>
  );
}

function StartTab({ onNotify }: { onNotify: (m: string) => void }) {
  return (
    <>
      <Group label="Zwischenablage">
        <Btn icon={ClipboardPaste} label="Einfügen" large onClick={() => clipboardAction('paste', onNotify)} />
        <div className="stack">
          <Btn icon={Scissors} label="Ausschneiden" title="Ausschneiden (Strg+X)" onClick={() => clipboardAction('cut', onNotify)} />
          <Btn icon={Copy} label="Kopieren" title="Kopieren (Strg+C)" onClick={() => clipboardAction('copy', onNotify)} />
        </div>
        <div className="stack">
          <Cmd id="copy-format" icon={Paintbrush} label="Format übertragen" />
        </div>
      </Group>
      <Group label="Schriftart">
        <div className="stack">
          <div className="row">
            <FontFamilySelect />
            <FontSizeSelect />
            <Cmd id="grow-font" icon={AArrowUp} label="Schrift vergrößern" />
            <Cmd id="shrink-font" icon={AArrowDown} label="Schrift verkleinern" />
            <Cmd id="clear-formatting" icon={Eraser} label="Formatierung löschen" />
          </div>
          <div className="row">
            <Cmd id="bold" icon={Bold} label="Fett" title="Fett (Strg+B)" />
            <Cmd id="italic" icon={Italic} label="Kursiv" title="Kursiv (Strg+I)" />
            <Cmd id="underline" icon={Underline} label="Unterstrichen" title="Unterstrichen (Strg+U)" />
            <Cmd id="strikethrough" icon={Strikethrough} label="Durchgestrichen" />
            <span className="sep" />
            <ColorCmd id="highlight-color" icon={Highlighter} label="Texthervorhebungsfarbe" kind="highlight" />
            <ColorCmd id="text-color" icon={Baseline} label="Schriftfarbe" kind="text" />
          </div>
        </div>
      </Group>
      <Group label="Absatz">
        <div className="stack">
          <div className="row">
            <Cmd id="bullet-list" icon={List} label="Aufzählungszeichen" />
            <Cmd id="numbered-list" icon={ListOrdered} label="Nummerierung" />
            <span className="sep" />
            <Cmd id="indent-decrease" icon={IndentDecrease} label="Einzug verkleinern" />
            <Cmd id="indent-increase" icon={IndentIncrease} label="Einzug vergrößern" />
            <span className="sep" />
            <Cmd id="formatting-marks" icon={Pilcrow} label="Alle anzeigen (Formatierungszeichen)" />
          </div>
          <div className="row">
            <AlignBtn value="left" icon={AlignLeft} label="Linksbündig" title="Linksbündig (Strg+L)" />
            <AlignBtn value="center" icon={AlignCenter} label="Zentriert" title="Zentriert (Strg+E)" />
            <AlignBtn value="right" icon={AlignRight} label="Rechtsbündig" title="Rechtsbündig (Strg+R)" />
            <AlignBtn value="justify" icon={AlignJustify} label="Blocksatz" title="Blocksatz (Strg+J)" />
            <span className="sep" />
            <LineHeight />
          </div>
        </div>
      </Group>
      <Group label="Formatvorlagen">
        <StyleSelect />
      </Group>
      <Group label="Bearbeiten">
        <div className="stack">
          <Cmd id="undo" icon={Undo2} label="Rückgängig" title="Rückgängig (Strg+Z)" showLabel />
          <Cmd id="redo" icon={Redo2} label="Wiederholen" title="Wiederholen (Strg+Y)" showLabel />
        </div>
      </Group>
    </>
  );
}

function AlignBtn({ value, ...p }: { value: string; icon: typeof AlignLeft; label: string; title: string }) {
  const cmd = useSuperDocCommand('text-align');
  return <Btn {...p} on={cmd.value === value} disabled={!cmd.enabled} onClick={() => cmd.execute(value)} />;
}

function LineHeight() {
  const cmd = useSuperDocCommand('line-height');
  return (
    <Dropdown title="Zeilenabstand" trigger={(t) => (
      <Btn label="Zeilen- und Absatzabstand" disabled={!cmd.enabled} onClick={t}><ArrowUpDown /><Caret /></Btn>
    )}>
      {(close) => (
        <div className="menu">
          {[1, 1.15, 1.5, 2, 2.5, 3].map((v) => (
            <button key={v} onClick={() => { cmd.execute(v); close(); }}>
              {Number(cmd.value) === v ? '✓ ' : ' '}{v.toLocaleString('de-DE', { minimumFractionDigits: 1 })}
            </button>
          ))}
        </div>
      )}
    </Dropdown>
  );
}

function FontFamilySelect() {
  const cmd = useSuperDocCommand('font-family');
  const options = useSuperDocFontOptions();
  const current = typeof cmd.value === 'string' ? cmd.value : '';
  const list = current && !options.some((o) => o.value === current || o.label === current)
    ? [{ value: current, label: current }, ...options] : options;
  return (
    <select className="sel font" aria-label="Schriftart" disabled={!cmd.enabled} value={current}
      onChange={(e) => cmd.execute(e.target.value)}>
      {!current && <option value="">&nbsp;</option>}
      {list.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

function FontSizeSelect() {
  const cmd = useSuperDocCommand('font-size');
  const options = useSuperDocFontSizeOptions();
  const current = cmd.value == null ? '' : String(cmd.value).replace(/pt$/, '');
  const list = current && !options.some((o) => o.value.replace(/pt$/, '') === current)
    ? [{ value: current, label: current }, ...options] : options;
  return (
    <select className="sel size" aria-label="Schriftgrad" disabled={!cmd.enabled} value={current}
      onChange={(e) => cmd.execute(Number(e.target.value))}>
      {!current && <option value="">&nbsp;</option>}
      {list.map((o) => { const v = o.value.replace(/pt$/, ''); return <option key={v} value={v}>{o.label.replace(/pt$/, '')}</option>; })}
    </select>
  );
}

const EMPTY_STYLES = { quickGallery: [], activeParagraphStyleId: null } as unknown as StylesSlice;

function StyleSelect() {
  const cmd = useSuperDocCommand('linked-style');
  const styles = useSuperDocSlice((ui) => ui.styles, EMPTY_STYLES);
  const gallery = styles.quickGallery ?? [];
  const active = styles.activeParagraphStyleId ?? '';
  return (
    <select className="sel style" aria-label="Formatvorlage" disabled={!cmd.enabled || !gallery.length} value={active}
      onChange={(e) => cmd.execute(e.target.value)}>
      {!gallery.some((s) => s.id === active) && <option value={active}>{active || '–'}</option>}
      {gallery.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </select>
  );
}

function InsertTab({ onInsertImage }: { onInsertImage: () => void }) {
  return (
    <>
      <Group label="Tabellen">
        <TableInsert />
      </Group>
      <Group label="Illustrationen">
        <Btn icon={Image} label="Bilder" large onClick={onInsertImage} />
      </Group>
      <Group label="Links">
        <Cmd id="link" icon={Link} label="Link" large />
      </Group>
      <Group label="Kopf- und Fußzeile">
        <Cmd id="page-number-insert" icon={Hash} label="Seitenzahl" large />
      </Group>
      <Group label="Verzeichnisse">
        <Cmd id="table-of-contents-insert" icon={ListTree} label="Inhaltsverzeichnis" large />
      </Group>
    </>
  );
}

function TableInsert() {
  const cmd = useSuperDocCommand('table-insert');
  const sizes = Array.from({ length: 8 }, (_, r) => Array.from({ length: 10 }, (_, c) => [r + 1, c + 1] as const));
  return (
    <Dropdown title="Tabelle einfügen" trigger={(t) => (
      <Btn icon={Table} label="Tabelle" large disabled={!cmd.enabled} onClick={t} />
    )}>
      {(close) => (
        <div className="swatches" style={{ gridTemplateColumns: 'repeat(10, 20px)' }}>
          {sizes.flat().map(([r, c]) => (
            <button key={`${r}x${c}`} className="swatch" title={`${c} × ${r} Tabelle`} style={{ width: 20, height: 20, background: '#1f2023' }}
              onClick={() => { cmd.execute({ rows: r, columns: c }); close(); }} />
          ))}
        </div>
      )}
    </Dropdown>
  );
}

function LayoutTab() {
  return (
    <>
      <Group label="Seite einrichten">
        <Btn icon={ScanLine} label="Seitenränder" large disabled title="Folgt in Phase 4" />
        <Btn icon={FileText} label="Ausrichtung" large disabled title="Folgt in Phase 4" />
        <Btn icon={Columns2} label="Spalten" large disabled title="Folgt in Phase 4" />
      </Group>
      <Group label="Absatz">
        <Cmd id="indent-decrease" icon={IndentDecrease} label="Einzug verkleinern" showLabel />
        <Cmd id="indent-increase" icon={IndentIncrease} label="Einzug vergrößern" showLabel />
      </Group>
    </>
  );
}

function ViewTab() {
  const zoom = useSuperDocZoom();
  const cmd = useSuperDocCommand('zoom');
  const fit = useSuperDocCommand('zoom-fit-width');
  const set = (v: number) => cmd.execute(Math.max(zoom.min || 25, Math.min(zoom.max || 400, Math.round(v))));
  return (
    <>
      <Group label="Anzeigen">
        <Cmd id="ruler" icon={Ruler} label="Lineal" large />
        <Cmd id="formatting-marks" icon={Pilcrow} label="Formatierungszeichen" large />
      </Group>
      <Group label="Zoom">
        <Btn icon={ZoomOut} label="Verkleinern" large onClick={() => set((zoom.value || 100) - 10)} />
        <Btn icon={Search} label="100 %" large onClick={() => set(100)} />
        <Btn icon={ZoomIn} label="Vergrößern" large onClick={() => set((zoom.value || 100) + 10)} />
        <Btn icon={Columns2} label="Seitenbreite" large on={zoom.mode === 'fit-width'} disabled={!fit.enabled} onClick={() => fit.execute()} />
      </Group>
    </>
  );
}
