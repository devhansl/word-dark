/** Word-ähnliches Ribbon mit Registerkarten (inkl. kontextabhängiger Tabellen- und Bildwerkzeuge). */
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Baseline, Bold, ClipboardPaste, Copy, Eraser, Highlighter,
  IndentDecrease, IndentIncrease, Italic, Paintbrush, Pilcrow, Redo2,
  Scissors, Search as SearchIcon, Strikethrough, Underline, Undo2, AArrowUp, AArrowDown, ArrowUpDown, SlidersHorizontal, Superscript, Subscript, CaseSensitive,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { FONT_MENU } from '../engine/fonts';
import { useSuperDocCommand, useSuperDocFontOptions, useSuperDocHost, useSuperDocSelection } from 'superdoc/ui/react';
import { StyleGallery } from './StyleGallery';
import { Btn, Caret, Cmd, ColorCmd, Dropdown, Group, keepFocus } from './controls';
import { ImageTab, InsertTab, LayoutTab, ReferencesTab, ReviewTab, TableTab, ViewTab } from './tabs';
import { useApp, useOp } from './AppContext';
import type { Engine } from '../engine/engine';
import { changeCase, readVertAlign, toggleVertAlign, type CaseMode } from '../engine/docops3';
import { ParagraphDialog } from './dialogs';
import { BorderShadingButtons, ListButtons } from './features';
import { StyleManageMenu } from './features2';
import { clipboardAction } from '../lib/clipboard';

export type TabId = 'start' | 'insert' | 'layout' | 'refs' | 'review' | 'view' | 'table' | 'image';
const TABS: [TabId, string][] = [['start', 'Start'], ['insert', 'Einfügen'], ['layout', 'Layout'], ['refs', 'Verweise'], ['review', 'Überprüfen'], ['view', 'Ansicht']];

interface RibbonProps {
  tab: TabId;
  onTab: (t: TabId) => void;
  onFile: () => void;
  onSearch: () => void;
}

export function Ribbon({ tab, onTab, onFile, onSearch }: RibbonProps) {
  const { notify, image } = useApp();
  const inTable = useSuperDocCommand('table-add-row-after').enabled;
  // Kontext-Registerkarte verschwindet, wenn der Kontext endet.
  const active: TabId = (tab === 'table' && !inTable) || (tab === 'image' && !image) ? 'start' : tab;
  return (
    <>
      <div className="tabs" role="tablist">
        <button className="tab file" onClick={onFile}>Datei</button>
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={active === id} className={`tab${active === id ? ' active' : ''}`}
            onClick={() => onTab(id)} {...keepFocus}>{label}</button>
        ))}
        {inTable && (
          <button role="tab" aria-selected={active === 'table'} className={`tab context${active === 'table' ? ' active' : ''}`}
            onClick={() => onTab('table')} {...keepFocus}>Tabellenlayout</button>
        )}
        <span className="tabs-spacer" />
        <button className="cmd-search" onClick={onSearch} title="Befehle suchen (Alt+Q)" {...keepFocus}>
          <SearchIcon /> Befehle suchen <kbd>Alt+Q</kbd>
        </button>
        {image && (
          <button role="tab" aria-selected={active === 'image'} className={`tab context${active === 'image' ? ' active' : ''}`}
            onClick={() => onTab('image')} {...keepFocus}>Bildformat</button>
        )}
      </div>
      <div className="ribbon" role="toolbar" aria-label="Menüband">
        {active === 'start' && <StartTab onNotify={(m) => notify(m)} />}
        {active === 'insert' && <InsertTab />}
        {active === 'layout' && <LayoutTab />}
        {active === 'refs' && <ReferencesTab />}
        {active === 'review' && <ReviewTab />}
        {active === 'view' && <ViewTab />}
        {active === 'table' && <TableTab />}
        {active === 'image' && <ImageTab />}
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
            <VertAlignButtons />
            <CaseMenu />
            <span className="sep" />
            <ColorCmd id="highlight-color" icon={Highlighter} label="Texthervorhebungsfarbe" kind="highlight" />
            <ColorCmd id="text-color" icon={Baseline} label="Schriftfarbe" kind="text" />
          </div>
        </div>
      </Group>
      <Group label="Absatz">
        <div className="stack">
          <div className="row">
            <ListButtons />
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
            <ParagraphDialogButton />
            <span className="sep" />
            <BorderShadingButtons />
          </div>
        </div>
      </Group>
      <Group label="Formatvorlagen">
        <StyleGallery />
        <StyleManageMenu />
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

/** Hoch-/Tiefgestellt: leuchten wie Fett/Kursiv, solange die Auswahl so formatiert ist. */
function VertAlignButtons() {
  const host = useSuperDocHost() as unknown as Engine | null;
  const selection = useSuperDocSelection();
  const op = useOp();
  const [va, setVa] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const key = JSON.stringify((selection.selectionTarget as any) ?? null);
  useEffect(() => {
    if (!host) return;
    let alive = true;
    const t = setTimeout(() => { void readVertAlign(host).then((v) => { if (alive) setVa(v); }); }, 60);
    return () => { alive = false; clearTimeout(t); };
  }, [host, key, tick]);
  const toggle = (mode: 'superscript' | 'subscript') => void op(async (e) => {
    await toggleVertAlign(e, mode);
    setVa((v) => (v === mode ? null : mode));
    setTick((n) => n + 1);
  });
  return (
    <>
      <Btn icon={Superscript} label="Hochgestellt (Strg++)" on={va === 'superscript'} onClick={() => toggle('superscript')} />
      <Btn icon={Subscript} label="Tiefgestellt (Strg+#)" on={va === 'subscript'} onClick={() => toggle('subscript')} />
    </>
  );
}

function CaseMenu() {
  const op = useOp();
  const items: [CaseMode, string][] = [['sentence', 'Ersten Buchstaben des Satzes großschreiben.'], ['lower', 'kleinbuchstaben'],
    ['upper', 'GROSSBUCHSTABEN'], ['title', 'Ersten Buchstaben Im Wort Großschreiben'], ['toggle', 'gROSS-/kLEINSCHREIBUNG umkehren']];
  return (
    <Dropdown title="Groß-/Kleinschreibung" trigger={(t) => <Btn label="Groß-/Kleinschreibung (Umschalt+F3)" onClick={t}><CaseSensitive /><Caret /></Btn>}>
      {(close) => (
        <div className="menu">
          {items.map(([m, l]) => <button key={m} onClick={() => { close(); void op((e) => changeCase(e, m)); }}>{l}</button>)}
        </div>
      )}
    </Dropdown>
  );
}

function ParagraphDialogButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Btn icon={SlidersHorizontal} label="Absatzeinstellungen (Einzüge und Abstände)" onClick={() => setOpen(true)} />
      {open && <ParagraphDialog onClose={() => setOpen(false)} />}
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
              {v.toLocaleString('de-DE', { minimumFractionDigits: 1 })}
            </button>
          ))}
        </div>
      )}
    </Dropdown>
  );
}

const FONTS = FONT_MENU;
const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];

function FontFamilySelect() {
  const cmd = useSuperDocCommand('font-family');
  const docFonts = useSuperDocFontOptions();
  const current = typeof cmd.value === 'string' ? cmd.value : '';
  const list = [...new Set([...(current ? [current] : []), ...docFonts.map((o) => o.label), ...FONTS])]
    .sort((a, b) => a.localeCompare(b, 'de'));
  return (
    <select className="sel font" aria-label="Schriftart" disabled={!cmd.enabled} value={current}
      onChange={(e) => cmd.execute(e.target.value)} style={current ? { fontFamily: `"${current}", var(--font-ui)` } : undefined}>
      {!current && <option value="">&nbsp;</option>}
      {list.map((f) => <option key={f} value={f} style={{ fontFamily: `"${f}", var(--font-ui)` }}>{f}</option>)}
    </select>
  );
}

/** Schriftgrad: Liste wie in Word, eigene Werte per Eingabe (Enter). */
function FontSizeSelect() {
  const cmd = useSuperDocCommand('font-size');
  const current = cmd.value == null ? '' : String(cmd.value).replace(/pt$/, '');
  const [text, setText] = useState(current);
  useEffect(() => setText(current), [current]);
  const apply = (v: string) => {
    const n = Number(v.replace(',', '.'));
    if (n >= 1 && n <= 1638) cmd.execute(Math.round(n * 2) / 2);
    else setText(current);
  };
  return (
    <span className="combo size">
      <input className="sel size" aria-label="Schriftgrad" inputMode="decimal" disabled={!cmd.enabled}
        value={text.replace('.', ',')} onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(text); } else if (e.key === 'Escape') setText(current); }}
        onBlur={() => text !== current && apply(text)} onFocus={(e) => e.target.select()} />
      <Dropdown title="Schriftgrad" trigger={(t) => (
        <button type="button" className="combo-btn" aria-label="Schriftgrad wählen" disabled={!cmd.enabled} onClick={t} {...keepFocus}><Caret /></button>
      )}>
        {(close) => (
          <div className="menu" style={{ minWidth: 70, maxHeight: 320, overflowY: 'auto' }}>
            {SIZES.map((v) => (
              <button key={v} onClick={() => { cmd.execute(v); close(); }}>
                {String(v).replace('.', ',')}
              </button>
            ))}
          </div>
        )}
      </Dropdown>
    </span>
  );
}
