/** Wiederverwendbare Ribbon-Bausteine. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { useSuperDocCommand } from 'superdoc/ui/react';
import type { CommandId } from 'superdoc/ui';

/** Verhindert, dass ein Klick im Ribbon dem Editor den Fokus/die Auswahl nimmt. */
export const keepFocus = { onMouseDown: (e: React.MouseEvent) => e.preventDefault() };

interface BtnProps {
  icon?: LucideIcon;
  label: string;
  title?: string;
  large?: boolean;
  showLabel?: boolean;
  on?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  children?: ReactNode;
}

export function Btn({ icon: Icon, label, title, large, showLabel, on, disabled, onClick, children }: BtnProps) {
  return (
    <button
      type="button"
      className={`rb${large ? ' large' : ''}${on ? ' on' : ''}`}
      title={title ?? label}
      aria-label={label}
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      {...keepFocus}
    >
      {children ?? (Icon && <Icon />)}
      {(large || showLabel) && <span className="lbl">{label}</span>}
    </button>
  );
}

/** Schaltfläche, die direkt an einen SuperDoc-Befehl gebunden ist. */
export function Cmd(props: Omit<BtnProps, 'on' | 'disabled' | 'onClick'> & { id: CommandId; payload?: unknown }) {
  const cmd = useSuperDocCommand(props.id);
  return (
    <Btn {...props} on={cmd.active} disabled={!cmd.enabled} onClick={() => cmd.execute(props.payload)} />
  );
}

export function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="group" role="group" aria-label={label}>
      <div className="group-body">{children}</div>
      <div className="group-label">{label}</div>
    </div>
  );
}

/** Aufklappbares Panel unterhalb eines Auslösers. */
export function Dropdown({ trigger, children, title }: {
  trigger: (open: () => void, isOpen: boolean) => ReactNode;
  children: (close: () => void) => ReactNode;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });

  useLayoutEffect(() => {
    if (!open || !wrap.current) return;
    const r = wrap.current.getBoundingClientRect();
    const w = pop.current?.offsetWidth ?? 200;
    setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - w - 8)), top: r.bottom + 4 });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== 'Escape') return;
      if (e.type === 'pointerdown' && (pop.current?.contains(e.target as Node) || wrap.current?.contains(e.target as Node))) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', close, true);
    document.addEventListener('keydown', close, true);
    return () => {
      document.removeEventListener('pointerdown', close, true);
      document.removeEventListener('keydown', close, true);
    };
  }, [open]);

  return (
    <span className="pop-wrap" ref={wrap}>
      {trigger(() => setOpen((o) => !o), open)}
      {open && (
        <div className="popover" ref={pop} style={pos} {...keepFocus} role="dialog" aria-label={title}>
          {title && <div className="pop-title">{title}</div>}
          {children(() => setOpen(false))}
        </div>
      )}
    </span>
  );
}

export const Caret = () => <ChevronDown className="caret" />;

const PALETTE = [
  '#000000', '#FFFFFF', '#E7E6E6', '#44546A', '#4472C4', '#ED7D31', '#A5A5A5', '#FFC000', '#5B9BD5', '#70AD47',
  '#7F7F7F', '#F2F2F2', '#D0CECE', '#D6DCE4', '#D9E2F3', '#FBE5D5', '#EDEDED', '#FFF2CC', '#DEEBF6', '#E2EFD9',
  '#595959', '#D8D8D8', '#AEABAB', '#ADB9CA', '#B4C6E7', '#F7CBAC', '#DBDBDB', '#FEE599', '#BDD7EE', '#C5E0B3',
  '#3F3F3F', '#BFBFBF', '#757070', '#8496B0', '#8EAADB', '#F4B183', '#C9C9C9', '#FFD965', '#9CC3E5', '#A8D08D',
  '#262626', '#A5A5A5', '#3A3838', '#323F4F', '#2F5496', '#C55A11', '#7B7B7B', '#BF9000', '#2E75B5', '#538135',
  '#C00000', '#FF0000', '#FFC000', '#FFFF00', '#92D050', '#00B050', '#00B0F0', '#0070C0', '#002060', '#7030A0',
];
const HIGHLIGHTS = ['#FFFF00', '#00FF00', '#00FFFF', '#FF00FF', '#0000FF', '#FF0000', '#000080', '#008080', '#008000', '#800080',
  '#800000', '#808000', '#808080', '#C0C0C0', '#000000'];

/** Farbschaltfläche mit Palette (Schriftfarbe / Hervorhebung). */
export function ColorCmd({ id, icon: Icon, label, kind }: { id: CommandId; icon: LucideIcon; label: string; kind: 'text' | 'highlight' }) {
  const cmd = useSuperDocCommand(id);
  const [last, setLast] = useState(kind === 'text' ? '#C00000' : '#FFFF00');
  const colors = kind === 'text' ? PALETTE : HIGHLIGHTS;
  const apply = (c: string) => { setLast(c); cmd.execute(c); };
  return (
    <Dropdown
      title={label}
      trigger={(toggle) => (
        <span className="row" style={{ gap: 0 }}>
          <Btn label={label} disabled={!cmd.enabled} onClick={() => apply(last)}>
            <span className="icon-with-bar"><Icon /><span className="color-bar" style={{ background: last }} /></span>
          </Btn>
          <Btn label={`${label} wählen`} disabled={!cmd.enabled} onClick={toggle}><Caret /></Btn>
        </span>
      )}
    >
      {(close) => (
        <>
          <div className="swatches" style={kind === 'highlight' ? { gridTemplateColumns: 'repeat(5, 22px)' } : undefined}>
            {colors.map((c) => (
              <button key={c} className="swatch" style={{ background: c }} title={c} onClick={() => { apply(c); close(); }} />
            ))}
          </div>
          <div className="menu" style={{ marginTop: 8 }}>
            <button onClick={() => { cmd.execute(kind === 'text' ? 'auto' : 'none'); close(); }}>
              {kind === 'text' ? 'Automatisch' : 'Keine Farbe'}
            </button>
          </div>
        </>
      )}
    </Dropdown>
  );
}
