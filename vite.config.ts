import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Erzeugt beim Build `sw.js` mit der vollständigen Liste aller Ausgabedateien.
 * Der Service Worker speichert damit bei der Installation die komplette App offline.
 */
function serviceWorker(): Plugin {
  let publicDir = '';
  return {
    name: 'word-dark-sw',
    apply: 'build',
    configResolved(c) { publicDir = c.publicDir; },
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      const walk = (dir: string, base = ''): string[] =>
        fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
          e.isDirectory() ? walk(path.join(dir, e.name), `${base}${e.name}/`) : [`${base}${e.name}`]) : [];
      const assets = ['./', ...[...files, ...walk(publicDir)].filter((f) => f !== 'index.html').map((f) => `./${f}`)];
      const hash = createHash('sha256');
      for (const f of files.sort()) { const o = bundle[f]; hash.update(f); hash.update(o.type === 'chunk' ? o.code : o.source); }
      const src = fs.readFileSync(path.resolve(import.meta.dirname, 'src/pwa/sw-template.js'), 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__ASSETS__', JSON.stringify(assets));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: src });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), serviceWorker()],
  define: {
    __APP_VERSION__: JSON.stringify(
      `${JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf8')).version} (${new Date().toLocaleString('de-AT', { timeZone: 'Europe/Vienna', dateStyle: 'medium', timeStyle: 'short' })})`,
    ),
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 25000,
    assetsInlineLimit: 0,
  },
});
