/* Bronze Oath service worker: the whole game is kept on the device, and updates replace only what changed.
   FILES maps every file to a hash of its contents; LAZY files are kept once used but not fetched up front. */
const VERSION = 'bronze-oath-__BUILD_HASH__';
const FILES = {}; const LAZY = {};
const MANIFEST = './__files.json';
const abs = (u) => new URL(u, self.registration.scope).href;

async function install() {
  const cache = await caches.open(VERSION);
  // what the previous version already has on this device
  const old = [];
  for (const k of await caches.keys()) {
    if (!k.startsWith('bronze-oath-') || k === VERSION) continue;
    const c = await caches.open(k), m = await c.match(abs(MANIFEST));
    old.push({ c, files: m ? await m.json() : null });
  }
  const reuse = async (u, hash) => {
    for (const { c, files } of old) {
      // versions before hashes were recorded: only the files with a hash in their name are known to be equal
      if (files ? files[u] === hash : u.startsWith('./assets/')) { const r = await c.match(abs(u)); if (r) return r; }
    }
    return null;
  };
  const todo = Object.entries(FILES);
  const worker = async () => {
    for (let e; (e = todo.shift());) {
      const [u, hash] = e; if (await cache.match(abs(u))) continue;
      let r = await reuse(u, hash);
      if (!r) { r = await fetch(new Request(abs(u), { cache: 'reload' })); if (!r.ok) throw new Error(u + ' ' + r.status); }
      await cache.put(abs(u), r);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
  for (const [u, hash] of Object.entries(LAZY)) { const r = await reuse(u, hash); if (r) await cache.put(abs(u), r); }
  await cache.put(abs(MANIFEST), new Response(JSON.stringify({ ...FILES, ...LAZY }), { headers: { 'content-type': 'application/json' } }));
}

/** Open games say they will choose the moment themselves; games too old to know how to answer are not waited for. */
async function anyoneHolding() {
  const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (!open.length) return false;
  return new Promise((done) => {
    const t = setTimeout(() => done(false), 3000);
    for (const c of open) { const ch = new MessageChannel(); ch.port1.onmessage = () => { clearTimeout(t); done(true); }; c.postMessage({ type: 'update-ready' }, [ch.port2]); }
  });
}

self.addEventListener('install', (event) => event.waitUntil(install().then(async () => { if (!self.registration.active || !(await anyoneHolding())) self.skipWaiting(); })));
self.addEventListener('message', (event) => { if (event.data === 'apply-update') self.skipWaiting(); });
self.addEventListener('activate', (event) => event.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('bronze-oath-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));

self.addEventListener('fetch', (event) => {
  const req = event.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.endsWith('/sw.js')) return;
  event.respondWith((async () => {
    const cache = await caches.open(VERSION), hit = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.status === 200) cache.put(req, res.clone());
      return res;
    } catch { return (req.mode === 'navigate' && await cache.match(abs('./'))) || Response.error(); }
  })());
});
