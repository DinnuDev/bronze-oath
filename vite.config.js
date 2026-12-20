import { defineConfig } from 'vite';
import { readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';

// After the build, write the full list of emitted files into the service worker
// so the whole game (all levels, code, icons) is precached for offline play.
// Later chapters' music is fetched with the chapter and kept from then on.
function precacheManifest() {
  return {
    name: 'bronze-oath-precache',
    apply: 'build',
    closeBundle() {
      const dist = 'dist';
      const files = [];
      const walk = (dir) => {
        for (const f of readdirSync(dir)) {
          const p = join(dir, f);
          if (statSync(p).isDirectory()) walk(p);
          else files.push(relative(dist, p).split('\\').join('/'));
        }
      };
      walk(dist);
      const sha = (f) => createHash('sha1').update(readFileSync(join(dist, f))).digest('hex').slice(0, 12);
      const now = {}, lazy = {};
      for (const f of files.sort()) if (f !== 'sw.js') ((f.startsWith('music/') && !f.startsWith('music/shores')) || (f.startsWith('models/titan_') && !f.startsWith('models/titan_oreios')) ? lazy : now)['./' + f] = sha(f);
      now['./'] = now['./index.html'];
      const swPath = join(dist, 'sw.js'), hash = createHash('sha1').update(JSON.stringify([now, lazy])).update(readFileSync(swPath)).digest('hex').slice(0, 10);
      const sw = readFileSync(swPath, 'utf8').replace('const FILES = {}; const LAZY = {};', `const FILES = ${JSON.stringify(now)}; const LAZY = ${JSON.stringify(lazy)};`).replace('__BUILD_HASH__', hash);
      writeFileSync(swPath, sw);
      console.log(`[precache] ${Object.keys(now).length} files listed in sw.js`);
    },
  };
}

export default defineConfig({
  define: { __VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version) },
  base: './',
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
  },
  plugins: [precacheManifest()],
});
