/** Registriert den Service Worker und meldet verfügbare Updates. */
export function registerServiceWorker(onUpdate: (activate: () => void) => void) {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  const run = async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      const offer = (w: ServiceWorker) => onUpdate(() => w.postMessage('skipWaiting'));
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
        });
      });
      // Nur nach einem bestätigten Update neu laden, nicht bei der Erstinstallation.
      let reloaded = !navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!reloaded) { reloaded = true; location.reload(); }
      });
    } catch (e) {
      console.warn('Service Worker konnte nicht registriert werden', e);
    }
  };
  // Erst nach dem Laden registrieren, damit der App-Start nicht mit dem Offline-Download konkurriert.
  if (document.readyState === 'complete') setTimeout(run, 1000);
  else window.addEventListener('load', () => setTimeout(run, 1000), { once: true });
}
