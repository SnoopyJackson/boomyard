// Offline support. Game code: newest from the network, saved copy when offline or slow.
// Voices and three.js never change under the same name, so those come straight from the saved copy.
const CACHE = 'boomyard-1';
const CORE = ['./', 'style.css', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'voices/manifest.json', 'vendor/three/build/three.module.js', 'vendor/three/build/three.core.js',
  ...['ai', 'audio', 'biomes', 'awards', 'campaign', 'control', 'critter', 'field', 'fx', 'game', 'lines', 'lines2', 'main', 'noise', 'post', 'props', 'props2', 'replay', 'sculpt', 'shared', 'sky', 'terrainmat', 'touch', 'ui', 'weapons', 'world'].map(f => `src/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('boomyard-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const fixed = /\.(ogg|aac)$|\/vendor\//.test(u.pathname);
  e.respondWith((async () => {
    const c = await caches.open(CACHE), key = e.request.mode === 'navigate' ? './' : u.pathname, old = await c.match(key); if (fixed && old) return old;
    const net = fetch(e.request).then(r => { if (r.ok && r.status === 200) { const k = r.clone(); e.waitUntil(c.put(key, k)); } return r; });
    if (!old) return net; net.catch(() => { });
    return Promise.race([net.then(r => r.ok ? r : old, () => old), new Promise(r => setTimeout(r, 2500, old))]);
  })());
});
