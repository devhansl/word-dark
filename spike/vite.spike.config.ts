import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
export default defineConfig({
  root,
  plugins: [react()],
  build: {
    outDir: resolve(root, 'spike/out/build'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        superdoc: resolve(root, 'spike/superdoc.html'),
      },
    },
  },
});
