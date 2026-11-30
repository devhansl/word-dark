/** Dialoge: Seite einrichten (cm) und Absatz (Einzüge cm, Abstände pt). */
import { useEffect, useState, type ReactNode } from 'react';
import { useSuperDocHost } from 'superdoc/ui/react';
import type { Engine } from '../engine/engine';
import {
  applyPageSetup, PAPER_CM, paperName, readPageSetup, readParagraphFormat, setParagraphFormat, type PageSetupCm,
} from '../engine/docops2';
import { useOp } from './AppContext';
import { readFlowOptions, setFlowOptions, type FlowOptions } from '../engine/docops5';

const num = (v: string) => Number(String(v).replace(',', '.'));
const de = (v: number | undefined, digits = 2) => (v == null || Number.isNaN(v) ? '' : String(Math.round(v * 10 ** digits) / 10 ** digits).replace('.', ','));

export function Modal({ title, children, onClose, onSubmit, wide }: { title: string; children: ReactNode; onClose: () => void; onSubmit: () => void; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form className={`modal${wide ? ' wide' : ''}`} onMouseDown={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
        <h3>{title}</h3>
        {children}
        <div className="actions">
          <button type="submit" className="btn primary">OK</button>
          <button type="button" className="btn" onClick={onClose}>Abbrechen</button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, value, onChange, unit, step = '0.1' }: { label: string; value: string; onChange: (v: string) => void; unit: string; step?: string }) {
  return (
    <label>{label}
      <span className="unit-input">
        <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} data-step={step} />
        <em>{unit}</em>
      </span>
    </label>
  );
}

// ---------- Seite einrichten ----------
export function PageSetupDialog({ onClose }: { onClose: () => void }) {
  const host = useSuperDocHost() as unknown as Engine | null;
  const op = useOp();
  const [v, setV] = useState<Record<keyof PageSetupCm, string> | null>(null);
  const [all, setAll] = useState(true);
  useEffect(() => {
    if (!host) return;
    void readPageSetup(host).then((p) => setV({
      width: de(p.width), height: de(p.height), orientation: p.orientation, top: de(p.top), bottom: de(p.bottom),
      left: de(p.left), right: de(p.right), header: de(p.header), footer: de(p.footer),
    }));
  }, [host]);
  if (!v) return null;
  const set = (k: keyof PageSetupCm) => (x: string) => setV({ ...v, [k]: x });
  const paper = paperName(num(v.width), num(v.height));
  const choosePaper = (name: string) => {
    const p = PAPER_CM.find(([n]) => n === name);
    if (!p) return;
    const [, w, h] = p;
    const land = v.orientation === 'landscape';
    setV({ ...v, width: de(land ? h : w), height: de(land ? w : h) });
  };
  const orient = (o: 'portrait' | 'landscape') => {
    if (o === v.orientation) return;
    setV({ ...v, orientation: o, width: v.height, height: v.width });
  };
  return (
    <Modal title="Seite einrichten" wide onClose={onClose} onSubmit={() => {
      const p = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'orientation' ? x : num(x)])) as unknown as PageSetupCm;
      if (Object.entries(p).some(([k, x]) => k !== 'orientation' && (Number.isNaN(x) || (x as number) < 0))) return;
      onClose();
      void op((e) => applyPageSetup(e, p, all), 'Seite eingerichtet.');
    }}>
      <h4>Papierformat</h4>
      <div className="grid3">
        <label>Format
          <select value={paper} onChange={(e) => choosePaper(e.target.value)}>
            {PAPER_CM.map(([n, w, h]) => <option key={n} value={n}>{n} ({de(w, 1)} × {de(h, 1)} cm)</option>)}
            {paper === 'Benutzerdefiniert' && <option value="Benutzerdefiniert">Benutzerdefiniert</option>}
          </select>
        </label>
        <Field label="Breite" value={v.width} onChange={set('width')} unit="cm" />
        <Field label="Höhe" value={v.height} onChange={set('height')} unit="cm" />
      </div>
      <div className="seg">
        <button type="button" className={v.orientation === 'portrait' ? 'on' : ''} onClick={() => orient('portrait')}>Hochformat</button>
        <button type="button" className={v.orientation === 'landscape' ? 'on' : ''} onClick={() => orient('landscape')}>Querformat</button>
      </div>
      <h4>Seitenränder</h4>
      <div className="grid2">
        <Field label="Oben" value={v.top} onChange={set('top')} unit="cm" />
        <Field label="Unten" value={v.bottom} onChange={set('bottom')} unit="cm" />
        <Field label="Links" value={v.left} onChange={set('left')} unit="cm" />
        <Field label="Rechts" value={v.right} onChange={set('right')} unit="cm" />
      </div>
      <h4>Abstand vom Seitenrand</h4>
      <div className="grid2">
        <Field label="Kopfzeile" value={v.header} onChange={set('header')} unit="cm" />
        <Field label="Fußzeile" value={v.footer} onChange={set('footer')} unit="cm" />
      </div>
      <label className="check"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Auf das ganze Dokument anwenden</label>
    </Modal>
  );
}

// ---------- Absatz ----------
type LineMode = 'single' | '1.15' | '1.5' | 'double' | 'multiple' | 'exact' | 'atLeast';
const LINE_MODES: [LineMode, string][] = [
  ['single', 'Einfach'], ['1.15', '1,15'], ['1.5', '1,5 Zeilen'], ['double', 'Doppelt'], ['multiple', 'Mehrfach'], ['exact', 'Genau'], ['atLeast', 'Mindestens'],
];

export function ParagraphDialog({ onClose }: { onClose: () => void }) {
  const host = useSuperDocHost() as unknown as Engine | null;
  const op = useOp();
  const [f, setF] = useState({ left: '', right: '', special: 'none', specialBy: '', before: '', after: '', mode: 'single' as LineMode, at: '' });
  const [initial, setInitial] = useState<typeof f | null>(null);
  const [page, setPage] = useState<'indent' | 'flow'>('indent');
  const [flow, setFlow] = useState<FlowOptions>({});
  const [flow0, setFlow0] = useState<FlowOptions>({});
  useEffect(() => { if (host) void readFlowOptions(host).then((x) => { setFlow(x); setFlow0(x); }); }, [host]);
  useEffect(() => {
    if (!host) return;
    void readParagraphFormat(host).then((p) => {
      const special = p.firstLine ? 'first' : p.hanging ? 'hanging' : 'none';
      let mode: LineMode = 'single', at = '';
      if (p.lineRule === 'exact' || p.lineRule === 'atLeast') { mode = p.lineRule; at = de(p.line, 1); }
      else if (p.line) {
        const l = Math.round(p.line * 100) / 100;
        mode = l === 1 ? 'single' : l === 1.15 ? '1.15' : l === 1.5 ? '1.5' : l === 2 ? 'double' : 'multiple';
        if (mode === 'multiple') at = de(l);
      }
      const v = { left: de(p.left ?? 0), right: de(p.right ?? 0), special, specialBy: de(p.firstLine || p.hanging || 0), before: de(p.before ?? 0, 1), after: de(p.after ?? 0, 1), mode, at };
      setF(v); setInitial(v);
    });
  }, [host]);
  const set = (k: keyof typeof f) => (x: string) => setF({ ...f, [k]: x });
  return (
    <Modal title="Absatz" wide onClose={onClose} onSubmit={() => {
      const line: Record<LineMode, [number, 'auto' | 'exact' | 'atLeast']> = {
        single: [1, 'auto'], '1.15': [1.15, 'auto'], '1.5': [1.5, 'auto'], double: [2, 'auto'],
        multiple: [num(f.at) || 1, 'auto'], exact: [num(f.at) || 12, 'exact'], atLeast: [num(f.at) || 12, 'atLeast'],
      };
      const by = num(f.specialBy) || 0;
      // Nur geänderte Werte anwenden – sonst würden Vorlagenwerte als direkte Formatierung festgeschrieben.
      const ch = (k: keyof typeof f) => !initial || f[k] !== initial[k];
      const out: Parameters<typeof setParagraphFormat>[1] = {};
      if (ch('left')) out.left = num(f.left) || 0;
      if (ch('right')) out.right = num(f.right) || 0;
      if (ch('special') || ch('specialBy')) { out.firstLine = f.special === 'first' ? by : 0; out.hanging = f.special === 'hanging' ? by : 0; }
      if (ch('before')) out.before = num(f.before) || 0;
      if (ch('after')) out.after = num(f.after) || 0;
      if (ch('mode') || ch('at')) { out.line = line[f.mode][0]; out.lineRule = line[f.mode][1]; }
      const fl: FlowOptions = {};
      for (const k of ['keepNext', 'keepLines', 'widowControl', 'pageBreakBefore'] as const) if (flow[k] !== flow0[k]) fl[k] = !!flow[k];
      onClose();
      if (Object.keys(out).length || Object.keys(fl).length) void op(async (e) => {
        if (Object.keys(out).length) await setParagraphFormat(e, out);
        if (Object.keys(fl).length) await setFlowOptions(e, fl);
      });
    }}>
      <div className="seg modal-tabs" role="tablist">
        <button type="button" role="tab" className={page === 'indent' ? 'on' : ''} onClick={() => setPage('indent')}>Einzüge und Abstände</button>
        <button type="button" role="tab" className={page === 'flow' ? 'on' : ''} onClick={() => setPage('flow')}>Zeilen- und Seitenumbruch</button>
      </div>
      {page === 'flow' ? (
        <div className="flow-opts">
          {([['widowControl', 'Absatzkontrolle (keine einzelnen Zeilen am Seitenrand)'], ['keepNext', 'Nicht vom nächsten Absatz trennen'],
            ['keepLines', 'Diesen Absatz zusammenhalten'], ['pageBreakBefore', 'Seitenumbruch oberhalb']] as const).map(([k, l]) => (
            <label key={k} className="check"><input type="checkbox" checked={!!flow[k]} onChange={(e) => setFlow({ ...flow, [k]: e.target.checked })} /> {l}</label>
          ))}
        </div>
      ) : (<>
      <h4>Einzug</h4>
      <div className="grid2">
        <Field label="Links" value={f.left} onChange={set('left')} unit="cm" />
        <Field label="Rechts" value={f.right} onChange={set('right')} unit="cm" />
        <label>Sondereinzug
          <select value={f.special} onChange={(e) => set('special')(e.target.value)}>
            <option value="none">(ohne)</option><option value="first">Erste Zeile</option><option value="hanging">Hängend</option>
          </select>
        </label>
        <Field label="Um" value={f.specialBy} onChange={set('specialBy')} unit="cm" />
      </div>
      <h4>Abstand</h4>
      <div className="grid2">
        <Field label="Vor" value={f.before} onChange={set('before')} unit="pt" />
        <Field label="Nach" value={f.after} onChange={set('after')} unit="pt" />
        <label>Zeilenabstand
          <select value={f.mode} onChange={(e) => set('mode')(e.target.value)}>
            {LINE_MODES.map(([m, l]) => <option key={m} value={m}>{l}</option>)}
          </select>
        </label>
        {['multiple', 'exact', 'atLeast'].includes(f.mode)
          ? <Field label="Maß" value={f.at} onChange={set('at')} unit={f.mode === 'multiple' ? '×' : 'pt'} />
          : <span />}
      </div>
      </>)}
    </Modal>
  );
}

/** Einfache Texteingabe (Kommentar, Fußnote). */
export function TextPrompt({ title, label, multiline, onOk, onClose }: { title: string; label: string; multiline?: boolean; onOk: (v: string) => void; onClose: () => void }) {
  const [v, setV] = useState('');
  return (
    <Modal title={title} onClose={onClose} onSubmit={() => { onClose(); onOk(v.trim()); }}>
      <label className="field-full">{label}
        {multiline
          ? <textarea autoFocus rows={4} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { onClose(); onOk(v.trim()); } }} />
          : <input autoFocus value={v} onChange={(e) => setV(e.target.value)} />}
      </label>
    </Modal>
  );
}
