/** Kleine Benutzereinstellungen (lokal im Browser). */
const KEY = 'word-dark:einstellungen';
type Settings = { spellcheck: boolean; rulers: boolean };
const DEFAULTS: Settings = { spellcheck: true, rulers: false };

export function getSettings(): Settings {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return DEFAULTS; }
}
export function saveSettings(s: Partial<Settings>) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...getSettings(), ...s })); } catch { /* optional */ }
}
