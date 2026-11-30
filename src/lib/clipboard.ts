/** Zwischenablage für Ribbon-Schaltflächen (Tastaturkürzel funktionieren direkt im Editor). */

function editorElement(): HTMLElement | null {
  // SuperDoc nimmt Eingaben über ein verstecktes Textfeld im Editor-Container entgegen.
  const active = document.activeElement as HTMLElement | null;
  if (active?.closest('.sd-host')) return active;
  return document.querySelector<HTMLElement>('.sd-host textarea, .sd-host [contenteditable="true"]');
}

export async function clipboardAction(kind: 'cut' | 'copy' | 'paste', notify: (m: string) => void) {
  const el = editorElement();
  if (!el) return;
  el.focus({ preventScroll: true });
  if (kind !== 'paste') {
    if (!document.execCommand(kind)) notify(`${kind === 'cut' ? 'Ausschneiden' : 'Kopieren'} nicht möglich – bitte Strg+${kind === 'cut' ? 'X' : 'C'} verwenden.`);
    return;
  }
  try {
    const dt = new DataTransfer();
    if (navigator.clipboard?.read) {
      for (const item of await navigator.clipboard.read()) {
        for (const type of item.types) {
          if (type === 'text/html' || type === 'text/plain') dt.setData(type, await (await item.getType(type)).text());
          else if (type.startsWith('image/')) dt.items.add(new File([await item.getType(type)], 'bild.png', { type }));
        }
      }
    } else {
      dt.setData('text/plain', await navigator.clipboard.readText());
    }
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  } catch {
    notify('Einfügen über die Schaltfläche nicht erlaubt – bitte Strg+V oder lange tippen → Einfügen.');
  }
}
