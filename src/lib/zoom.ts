/** Zoom-Grenzen (die Engine meldet ein irreführendes Maximum von 100 %). */
export const ZOOM_MIN = 25;
export const ZOOM_MAX = 300;
export const clampZoom = (v: number) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(v)));

/**
 * Zoom per Zwei-Finger-Geste (Tablet) und Strg+Mausrad / Touchpad (DeX).
 * Verhindert dabei den Browser-Zoom der gesamten Oberfläche.
 */
export function installZoomGestures(el: HTMLElement, get: () => number, set: (v: number) => void) {
  const onWheel = (e: WheelEvent) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    // Mausrad-Raste ≈ 10 %, Touchpad-Pinch (kleine Deltas) stufenlos.
    const d = Math.max(-50, Math.min(50, e.deltaY));
    set(clampZoom(get() * Math.exp(-d / 500)));
  };
  const pts = new Map<number, { x: number; y: number }>();
  let startDist = 0, startZoom = 100, lastApplied = 0;
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const down = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { startDist = dist(); startZoom = get(); }
  };
  const move = (e: PointerEvent) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size !== 2 || startDist < 20) return;
    const now = performance.now();
    if (now - lastApplied < 50) return; // höchstens 20 Updates/s – schont das Tablet
    lastApplied = now;
    set(clampZoom(startZoom * (dist() / startDist)));
  };
  const up = (e: PointerEvent) => { pts.delete(e.pointerId); if (pts.size < 2) startDist = 0; };
  // Zwei-Finger-Browserzoom unterbinden, Ein-Finger-Scrollen erlauben.
  const touchmove = (e: TouchEvent) => { if (e.touches.length > 1) e.preventDefault(); };
  el.addEventListener('wheel', onWheel, { passive: false });
  el.addEventListener('pointerdown', down, true);
  el.addEventListener('pointermove', move, true);
  el.addEventListener('pointerup', up, true);
  el.addEventListener('pointercancel', up, true);
  el.addEventListener('touchmove', touchmove, { passive: false });
  return () => {
    el.removeEventListener('wheel', onWheel);
    el.removeEventListener('pointerdown', down, true);
    el.removeEventListener('pointermove', move, true);
    el.removeEventListener('pointerup', up, true);
    el.removeEventListener('pointercancel', up, true);
    el.removeEventListener('touchmove', touchmove);
  };
}
