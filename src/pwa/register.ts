/** Registriert den Service Worker und meldet verfügbare Updates. */
export function registerServiceWorker(onUpdate: (activate: () => void) => void) {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  const run = async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      // Neu laden nur, wenn der Nutzer das Update bestätigt hat (nicht bei der Erstinstallation).
      let confirmed = false;
      const offer = (w: ServiceWorker) => onUpdate(() => { confirmed = true; w.postMessage('skipWaiting'); });
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
        });
      });
      // Installierte App bleibt oft tagelang offen: beim Zurückholen in den Vordergrund und alle 30 min nach Updates sehen.
      const check = () => { if (navigator.onLine) void reg.update().catch(() => {}); };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      window.addEventListener('online', check);
      setInterval(check, 30 * 60 * 1000);
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (confirmed) { confirmed = false; location.reload(); }
      });
    } catch (e) {
      console.warn('Service Worker konnte nicht registriert werden', e);
    }
  };
  // Erst nach dem Laden registrieren, damit der App-Start nicht mit dem Offline-Download konkurriert.
  if (document.readyState === 'complete') setTimeout(run, 1000);
  else window.addEventListener('load', () => setTimeout(run, 1000), { once: true });
}
