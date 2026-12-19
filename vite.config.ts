import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import preact from '@preact/preset-vite';
import { defineConfig, type Plugin } from 'vitest/config';

// GitHub Pages serves the app at /<repository name>/.
const base = '/workout-pacer-v2/';

/** Writes the list of built files into the service worker, so the app works offline. */
function offlineList(): Plugin {
  return {
    name: 'offline-list',
    apply: 'build',
    closeBundle() {
      const out = 'dist';
      const files: string[] = [];
      const walk = (d: string) => {
        for (const f of readdirSync(d)) {
          const p = join(d, f);
          if (statSync(p).isDirectory()) walk(p);
          else if (f !== 'sw.js') files.push(relative(out, p).replace(/\\/g, '/'));
        }
      };
      walk(out);
      const version = Date.now().toString(36);
      const sw = `self.FILES=${JSON.stringify(['./', ...files.filter((f) => f !== 'index.html' && f !== 'sw-files.js')])};self.VERSION=${JSON.stringify(version)};\n`;
      writeFileSync(join(out, 'sw-files.js'), sw);
    },
  };
}

export default defineConfig({
  base,
  define: { __VERSION__: JSON.stringify(new Date().toISOString().slice(0, 16).replace("T", " ")) },
  plugins: [preact(), offlineList()],
  build: { target: 'safari16', assetsInlineLimit: 0 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
