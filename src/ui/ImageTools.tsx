/**
 * Bildwerkzeuge im Dokument: Auswahl per Antippen/Klick, schwebende Werkzeugleiste,
 * Verschieben per Ziehen (Finger/Maus) oder Pfeiltasten, Löschen per Entf/Rücktaste.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlignCenter, AlignLeft, AlignRight, Minus, Plus, Trash2, Move } from 'lucide-react';
import type { Engine } from '../engine/engine';
import { getZoom } from '../engine/engine';
import { deleteImage, scaleImage } from '../engine/docops';
import { alignImage, imageIdFromDomId, moveImageBy } from '../engine/docops2';
import { log } from '../lib/diaglog';
import { useApp } from './AppContext';

const elFor = (domId: string) => document.querySelector<HTMLElement>(`.sd-host [data-sd-image-id="${CSS.escape(domId)}"]`);

export function ImageTools({ engine }: { engine: () => Engine | null }) {
  const { image, setImage, notify } = useApp();
  const [rect, setRect] = useState<DOMRect | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null);
  const busy = useRef(false);

  /** Führt eine Bildaktion mit frisch ermittelter Bild-ID aus. */
  const act = useCallback(async (name: string, fn: (e: Engine, id: string) => Promise<unknown>) => {
    const e = engine();
    if (!e || !image || busy.current) return;
    busy.current = true;
    try {
      const id = (await imageIdFromDomId(e, image.domId)) ?? image.imageId;
      log('info', `Bild: ${name}`, { domId: image.domId, id });
      await fn(e, id);
    } catch (err) {
      log('fehler', `Bild: ${name} fehlgeschlagen`, err);
      notify(`Bild: ${name} nicht möglich – ${(err as Error).message}`, true);
    } finally { busy.current = false; }
  }, [engine, image, notify]);

  const remove = useCallback(() => act('löschen', async (e, id) => { await deleteImage(e, id); setImage(null); }), [act, setImage]);
  const move = useCallback((dx: number, dy: number) => act('verschieben', (e, id) => moveImageBy(e, id, dx, dy)), [act]);

  // Auswahl: Antippen eines Bildes wählt es aus, Antippen daneben hebt die Auswahl auf.
  useEffect(() => {
    const down = async (ev: PointerEvent) => {
      const t = ev.target as HTMLElement;
      if (t.closest?.('.img-toolbar')) return;
      // Ziehpunkte an Ecken/Kanten: Größe ändern übernimmt die Engine, nicht verschieben
      if (t.closest?.('[class*="resize-handle"]')) return;
      if (!t.closest?.('.sd-host')) return;
      const el = t.closest<HTMLElement>('[data-sd-image-id]');
      const e = engine();
      if (!el || !e) { if (image) setImage(null); return; }
      const domId = el.dataset.sdImageId!;
      // Zweites Antippen eines bereits gewählten Bildes startet das Ziehen.
      if (image?.domId === domId) {
        ev.preventDefault(); ev.stopPropagation();
        drag.current = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, dx: 0, dy: 0, moved: false };
        try { el.setPointerCapture?.(ev.pointerId); } catch { /* nicht unterstützt */ }
        return;
      }
      const imageId = await imageIdFromDomId(e, domId).catch(() => null);
      log('info', 'Bild ausgewählt', { domId, imageId, pointer: ev.pointerType });
      setImage(imageId ? { imageId, domId } : null);
    };
    const moveH = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d || ev.pointerId !== d.id || !image) return;
      ev.preventDefault(); ev.stopPropagation();
      d.dx = ev.clientX - d.x; d.dy = ev.clientY - d.y;
      if (Math.hypot(d.dx, d.dy) > 4) d.moved = true;
      const el = elFor(image.domId);
      if (el) { el.style.transform = `translate(${d.dx}px, ${d.dy}px)`; el.style.opacity = '0.75'; }
    };
    const up = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d || ev.pointerId !== d.id) return;
      drag.current = null;
      ev.preventDefault(); ev.stopPropagation();
      const el = image ? elFor(image.domId) : null;
      if (el) { el.style.transform = ''; el.style.opacity = ''; }
      if (d.moved) {
        const z = getZoom(engine()) / 100 || 1;
        void move(d.dx / z, d.dy / z);
      }
    };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointermove', moveH, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', up, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointermove', moveH, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', up, true);
    };
  }, [engine, image, setImage, move]);

  // Tastatur: Entf/Rücktaste löscht, Pfeiltasten verschieben (Umschalt = fein), Esc hebt Auswahl auf.
  useEffect(() => {
    if (!image) return;
    const key = (ev: KeyboardEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const tgt = ev.target as HTMLElement;
      if (tgt.closest?.('input, select, .modal, .navpane')) return;
      const step = ev.shiftKey ? 1 : 10;
      const map: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); ev.stopPropagation(); void remove(); }
      else if (map[ev.key]) { ev.preventDefault(); ev.stopPropagation(); void move(...map[ev.key]); }
      else if (ev.key === 'Escape') { setImage(null); }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [image, remove, move, setImage]);

  // Auswahlrahmen und Werkzeugleiste mit dem Bild mitführen (Scrollen, Zoom, Neuzeichnen).
  useLayoutEffect(() => {
    if (!image) { setRect(null); return; }
    let raf = 0, last = '';
    const tick = () => {
      const el = elFor(image.domId);
      document.querySelectorAll('.img-selected').forEach((x) => { if (x !== el) x.classList.remove('img-selected'); });
      if (el) {
        el.classList.add('img-selected');
        const r = el.getBoundingClientRect();
        const k = `${r.x}|${r.y}|${r.width}|${r.height}`;
        if (k !== last) { last = k; setRect(r); }
      } else if (last) { last = ''; setRect(null); }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(raf); document.querySelectorAll('.img-selected').forEach((x) => x.classList.remove('img-selected')); };
  }, [image]);

  if (!image || !rect) return null;
  const top = Math.max(rect.top - 52, 140);
  const left = Math.min(Math.max(rect.left + rect.width / 2, 170), innerWidth - 170);
  const btn = (label: string, icon: React.ReactNode, fn: () => void, danger = false) => (
    <button type="button" className={`rb${danger ? ' danger' : ''}`} aria-label={label} title={label}
      onPointerDown={(e) => e.preventDefault()} onClick={fn}>{icon}</button>
  );
  return (
    <div className="img-toolbar" style={{ top, left }} role="toolbar" aria-label="Bild">
      {btn('Links ausrichten', <AlignLeft />, () => act('links', (e, id) => alignImage(e, id, 'left')))}
      {btn('Zentrieren', <AlignCenter />, () => act('zentrieren', (e, id) => alignImage(e, id, 'center')))}
      {btn('Rechts ausrichten', <AlignRight />, () => act('rechts', (e, id) => alignImage(e, id, 'right')))}
      <span className="sep" />
      {btn('Verkleinern', <Minus />, () => act('verkleinern', (e, id) => scaleImage(e, id, 1 / 1.1)))}
      {btn('Vergrößern', <Plus />, () => act('vergrößern', (e, id) => scaleImage(e, id, 1.1)))}
      <span className="hint-move" title="Bild erneut antippen und ziehen oder Pfeiltasten verwenden"><Move /></span>
      <span className="sep" />
      {btn('Bild löschen', <Trash2 />, () => void remove(), true)}
    </div>
  );
}
