import { defineConfig } from 'vite';
import { readdirSync, statSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';

// Smaller copies of every texture for phones (models/v512, models/v1024), made at build time so the game never
// has to shrink a picture on the device (that needs canvas memory, which iOS Safari runs out of: textures go missing).
async function textureVariants(dist) {
  let sharp; try { sharp = (await import('sharp')).default; } catch { console.warn('[textures] sharp missing: phones will shrink textures themselves'); return; }
  const src = join(dist, 'models'), files = readdirSync(src).filter((f) => f.endsWith('.webp'));
  for (const size of [512, 1024]) {
    const out = join(src, 'v' + size); mkdirSync(out, { recursive: true });
    await Promise.all(files.map(async (f) => {
      const img = sharp(join(src, f)), m = await img.metadata();
      if (Math.max(m.width, m.height) <= size) return copyFileSync(join(src, f), join(out, f));
      await img.resize({ width: m.width >= m.height ? size : null, height: m.height > m.width ? size : null, kernel: 'lanczos3' }).webp({ quality: 88, effort: 4 }).toFile(join(out, f));
    }));
  }
  console.log(`[textures] ${files.length} textures × 2 phone sizes`);
}

// After the build, write the full list of emitted files into the service worker
// so the whole game (all levels, code, icons) is precached for offline play.
// Later chapters' music is fetched with the chapter and kept from then on.
function precacheManifest() {
  return {
    name: 'bronze-oath-precache',
    apply: 'build',
    async closeBundle() {
      const dist = 'dist';
      await textureVariants(dist);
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
      for (const f of files.sort()) if (f !== 'sw.js') ((f.startsWith('music/') && !f.startsWith('music/shores')) || f.startsWith('models/v512/') || f.startsWith('models/v1024/') || (f.startsWith('models/titan_') && !f.startsWith('models/titan_oreios')) ? lazy : now)['./' + f] = sha(f);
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
