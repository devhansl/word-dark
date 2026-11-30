/**
 * Fehlerprotokoll: sammelt Fehler, Warnungen und wichtige Aktionen lokal (max. 300 Einträge),
 * damit Probleme auf dem Tablet ohne Kabel nachvollzogen werden können (Datei → Info → Protokoll).
 */
const KEY = 'word-dark:protokoll';
const MAX = 300;
type Level = 'fehler' | 'warnung' | 'info';
export interface LogEntry { t: number; level: Level; msg: string; }

let entries: LogEntry[] = [];
try { entries = JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { entries = []; }
let saveTimer: number | undefined;

function persist() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(entries.slice(-MAX))); } catch { /* voll */ } }, 300);
}

const fmt = (a: unknown): string => {
  if (a instanceof Error) return `${a.name}: ${a.message}${a.stack ? `\n${a.stack.split('\n').slice(1, 4).join('\n')}` : ''}`;
  if (typeof a === 'string') return a;
  try { return JSON.stringify(a)?.slice(0, 500) ?? String(a); } catch { return String(a); }
};

export function log(level: Level, ...args: unknown[]) {
  entries.push({ t: Date.now(), level, msg: args.map(fmt).join(' ').slice(0, 2000) });
  if (entries.length > MAX * 1.2) entries = entries.slice(-MAX);
  persist();
}

/** Einmal beim Start aufrufen: fängt Konsolenfehler und unbehandelte Fehler ab. */
export function installDiagnostics() {
  const origError = console.error.bind(console);
  const origWarn = console.warn.bind(console);
  console.error = (...a: unknown[]) => { log('fehler', ...a); origError(...a); };
  console.warn = (...a: unknown[]) => { log('warnung', ...a); origWarn(...a); };
  window.addEventListener('error', (e) => log('fehler', e.error ?? e.message, `${e.filename ?? ''}:${e.lineno ?? ''}`));
  window.addEventListener('unhandledrejection', (e) => log('fehler', 'Unbehandelt:', e.reason));
  log('info', `Start ${__APP_VERSION__}`);
}

export function getLog() { return entries.slice(-MAX); }
export function clearLog() { entries = []; persist(); }

/** Protokoll als Text inkl. Geräteangaben (zum Kopieren/Teilen). */
export function logReport(): string {
  const head = [
    `Word Dark ${__APP_VERSION__}`,
    `Gerät: ${navigator.userAgent}`,
    `Bildschirm: ${screen.width}×${screen.height} @${devicePixelRatio}, Fenster ${innerWidth}×${innerHeight}`,
    `Installiert: ${matchMedia('(display-mode: standalone)').matches ? 'ja' : 'nein'} · Offline-Cache: ${navigator.serviceWorker?.controller ? 'aktiv' : 'nein'}`,
    `Zeit: ${new Date().toLocaleString('de-DE')}`,
    '',
  ];
  const lines = getLog().map((e) => `${new Date(e.t).toLocaleString('de-DE')} [${e.level}] ${e.msg}`);
  return [...head, ...lines].join('\n');
}
