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
      const list = files.filter((f) => f !== 'sw.js' && !(f.startsWith('music/') && !f.startsWith('music/shores'))).map((f) => './' + f);
      list.unshift('./');
      const hash = createHash('sha1');
      for (const f of files) if (f !== 'sw.js') hash.update(readFileSync(join(dist, f)));
      const swPath = join(dist, 'sw.js');
      const sw = readFileSync(swPath, 'utf8')
        .replace('self.__PRECACHE__ = [];', `self.__PRECACHE__ = ${JSON.stringify(list)};`)
        .replace('__BUILD_HASH__', hash.digest('hex').slice(0, 10));
      writeFileSync(swPath, sw);
      console.log(`[precache] ${list.length} files listed in sw.js`);
    },
  };
}

export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
  },
  plugins: [precacheManifest()],
});
