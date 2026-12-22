'use strict';
// Offline after the first load: service worker cache, reload with the server gone, audio ranges, and file://.
// Usage (repo root):  node tests/offline.js           runs its own server
//                     node tests/offline.js --stamp   writes the current content hash into sw.js (do this before a deploy)
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const { chromium, suite } = require('./lib');
const ROOT = path.join(__dirname, '..'), SW = path.join(ROOT, 'sw.js');
const shell = () => ['index.html', ...[...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1])];
const hash = () => { const h = crypto.createHash('sha256'); for (const f of shell()) h.update(fs.readFileSync(path.join(ROOT, f))); return h.digest('hex').slice(0, 10); };
if (process.argv[2] === '--stamp') { fs.writeFileSync(SW, fs.readFileSync(SW, 'utf8').replace(/const CACHE_V = '[^']*'/, `const CACHE_V = 'pv-${hash()}'`)); console.log('sw.js stamped pv-' + hash()); process.exit(0); }
const T = suite('offline'), MIME = { html: 'text/html', js: 'text/javascript', m4a: 'audio/mp4' };
(async () => {
  const src = fs.existsSync(SW) ? fs.readFileSync(SW, 'utf8') : '';
  T.ok('the cache version matches the files (else: node tests/offline.js --stamp)', src.includes(`'pv-${hash()}'`)); T.ok('all 11 scripts are in the page', shell().length === 12);
  // like the real host, /index.html redirects to /
  const socks = new Set(), srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; if (u === '/index.html') { r.writeHead(308, { location: '/' }); r.end(); return; } const f = path.join(ROOT, u === '/' ? 'index.html' : u); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': MIME[f.split('.').pop()] || 'text/plain' }); r.end(d); } }); });
  srv.on('connection', s => { socks.add(s); s.on('close', () => socks.delete(s)); }); await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/?sw=1`;
  const b = await chromium.launch(), ctx = await b.newContext(), p = await ctx.newPage(), errs = []; p.setDefaultTimeout(15000); p.on('pageerror', e => errs.push(String(e)));
  try {
    await p.goto(url); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller);
    const keys = await p.evaluate(async () => { const o = []; for (const n of await caches.keys()) for (const k of await (await caches.open(n)).keys()) o.push(new URL(k.url).pathname + (/google|gstatic/.test(k.url) ? ' FONT' : '')); return o; });
    T.ok('the page and all 11 scripts are cached after one visit, no fonts, no music for a silent player', keys.length === 12 && keys.includes('/') && !keys.some(k => /FONT|m4a/.test(k)), keys);
    await p.evaluate(() => { startGame('free'); soundOn(true); }); await p.waitForFunction(async () => { let n = 0; for (const c of await caches.keys()) n += (await (await caches.open(c)).keys()).filter(k => /m4a/.test(k.url)).length; return n === 9; }, null, { timeout: 30000 });
    T.ok('turning sound on stores the nine music tracks', true); await p.evaluate(() => { money = 432; flushSave(); });
    srv.close(); for (const s of socks) s.destroy(); await ctx.setOffline(true);
    await p.reload(); await p.waitForSelector('[data-k="continue"]'); await p.click('[data-k="continue"]'); await p.waitForTimeout(500);
    T.ok('with the server gone the game reloads and continues', await p.evaluate(() => started && !paused && money === 432 && frameNo > 5 && buildings.length > 100));
    const r = await p.evaluate(async () => { const f = await fetch('assets/audio/menu.m4a', { headers: { Range: 'bytes=100-199' } }), a = await f.arrayBuffer(), g = await fetch('assets/audio/menu.m4a', { headers: { Range: 'bytes=1000000-' } }), full = await fetch('assets/audio/menu.m4a'); return { st: f.status, n: a.byteLength, cr: f.headers.get('content-range'), open: g.status, on: (await g.arrayBuffer()).byteLength, full: full.status }; });
    T.ok('cached music answers byte ranges (Safari needs this)', r.st === 206 && r.n === 100 && /^bytes 100-199\/\d+$/.test(r.cr) && r.open === 206 && r.on > 0 && r.full === 200, r);
  } catch (e) { T.ok('service worker run (threw)', false, String(e).slice(0, 300)); }
  T.ok('no page errors', errs.length === 0, errs.slice(0, 3)); await b.close(); srv.close();
  const b2 = await chromium.launch(), p2 = await b2.newPage(), e2 = []; p2.on('pageerror', e => e2.push(String(e))); await p2.goto('file://' + path.join(ROOT, 'index.html')); await p2.waitForSelector('#nav button', { timeout: 15000 }); await p2.evaluate(() => startGame('free')); await p2.waitForTimeout(500);
  T.ok('the game still runs from file:// without a service worker', await p2.evaluate(() => started && frameNo > 5) && e2.length === 0, e2); await b2.close(); T.done();
})();
