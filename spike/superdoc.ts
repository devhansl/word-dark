// Spike: SuperDoc – Laden/Speichern für automatisierte Round-Trip-Tests.
import { SuperDoc } from 'superdoc';
import 'superdoc/style.css';
import { b64ToBuf, bufToB64 } from './util';

let sd: any = null;
const w = window as any;

w.__load = async (b64: string) => {
  const t0 = performance.now();
  if (sd) { sd.destroy?.(); document.getElementById('editor')!.innerHTML = ''; document.getElementById('toolbar')!.innerHTML = ''; }
  const file = new File([b64ToBuf(b64)], 'test.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), 20000);
    sd = new SuperDoc({
      selector: '#editor',
      document: file,
      documentMode: 'editing',
      user: { name: 'Test', email: 'test@local' },
      ui: { toolbar: { container: '#toolbar' } },
      telemetry: { enabled: false },
      onReady: () => { clearTimeout(timer); resolve(); },
      onException: (e: any) => { clearTimeout(timer); reject(new Error(String(e?.error ?? e))); },
    } as any);
  });
  await new Promise((r) => setTimeout(r, 800));
  return { ms: Math.round(performance.now() - t0), pages: document.querySelectorAll('.superdoc-page, [data-page-number]').length };
};
w.__save = async () => {
  const blob = await sd.export({ triggerDownload: false });
  return blob ? bufToB64(blob) : null;
};
