'use strict';
// Offline support: after one visit the game loads and plays with no network.
// The page and its scripts are cached together under one version, so an update never mixes old and new files.
// CACHE_V is a hash of index.html and the 11 scripts. Refresh it before a deploy:  node tests/offline.js --stamp
const CACHE_V = 'pv-10ddeb1091';
const AUDIO_V = 'pv-audio-1'; // the music rarely changes and is 9.7 MB, so it has its own cache; raise this when a track changes
// every path is relative to this file, so the game works from any folder (it is published at https://zenif74.github.io/port-valor/)
const SHELL = ['./', 'js/core.js', 'js/audio.js', 'js/world.js', 'js/peds.js', 'js/cars.js', 'js/combat.js', 'js/hud.js', 'js/touch.js', 'js/story.js', 'js/main.js', 'js/menu.js'];
const TRACKS = ['wave1', 'wave2', 'kport1', 'kport2', 'harbor1', 'harbor2', 'heat', 'menu', 'night'].map(n => `assets/audio/${n}.m4a`);

self.addEventListener('install', e => {
  // './' and not 'index.html': the host redirects index.html to /, and a redirected response cannot answer a page load
  e.waitUntil(caches.open(CACHE_V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('pv-') && k !== CACHE_V && k !== AUDIO_V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// the page asks for the music once sound is on; a silent player never downloads it
self.addEventListener('message', e => { if (e.data === 'audio') e.waitUntil(cacheAudio()); });
async function cacheAudio() {
  const c = await caches.open(AUDIO_V);
  for (const u of TRACKS) { try { if (!(await c.match(u))) { const r = await fetch(u); if (r.status === 200) await c.put(u, r); } } catch (err) { return; } } // offline or full: the synthesized songs play instead
}
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET' || u.origin !== self.location.origin) return; // Google Fonts go straight to the network and are never cached
  if (q.mode === 'navigate') { const home = new URL('./', self.location).pathname; if (u.pathname === home || u.pathname === home + 'index.html') e.respondWith(caches.open(CACHE_V).then(c => c.match('./')).then(r => r || fetch(q))); return; }
  if (/\.m4a$/.test(u.pathname)) { e.respondWith(audio(q, u)); return; }
  e.respondWith(caches.open(CACHE_V).then(c => c.match(q, { ignoreSearch: true })).then(r => r || fetch(q)));
});
// <audio> asks for byte ranges, and Safari refuses a plain 200 answer, so a cached track is cut to the range asked for
async function audio(q, u) {
  const hit = await (await caches.open(AUDIO_V)).match(u.pathname); if (!hit) return fetch(q);
  const m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.get('range') || ''); if (!m) return hit;
  const b = await hit.arrayBuffer(), a = +m[1], z = Math.min(m[2] ? +m[2] : b.byteLength - 1, b.byteLength - 1);
  if (a > z) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${b.byteLength}` } });
  return new Response(b.slice(a, z + 1), { status: 206, headers: { 'Content-Type': 'audio/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': String(z - a + 1), 'Content-Range': `bytes ${a}-${z}/${b.byteLength}` } });
}
