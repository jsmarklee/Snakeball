import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { qaHtml } from './qa-html.js';

export default defineConfig({
  base: './', publicDir: false,
  build: { target: 'es2020', outDir: 'dist/web', emptyOutDir: true },
  plugins: [{
    name: 'balldozer-local-qa',
    transformIndexHtml: {
      order: 'pre',
      handler() {
        return qaHtml(readFileSync(new URL('../index.html', import.meta.url), 'utf8'));
      },
    },
  }],
});
