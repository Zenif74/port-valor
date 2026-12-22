'use strict';
// The game served from /port-valor/ of a bigger site: nothing may reach outside its own folder, and nothing may 404.
// Usage (repo root):  node tests/subpath.js               runs its own server
//                     node tests/subpath.js https://host/  checks a live site instead (the domain root, with a trailing slash)
const fs = require('fs'), path = require('path');
const { chromium, suite, serve } = require('./lib');
const GAME = path.join(__dirname, '..'), T = suite('subpath');
(async () => {
  const live = process.argv[2], S = live ? { url: live, close() {} } : await serve(GAME, '/port-valor/');
  // 1. source check: no root-absolute path in anything the browser loads
  const files = ['index.html', 'sw.js', ...fs.readdirSync(path.join(GAME, 'js')).map(f => 'js/' + f)];
  const bad = []; for (const f of files) for (const m of fs.readFileSync(path.join(GAME, f), 'utf8').matchAll(/(?:["'`(]|=\s*)\/(?!\/)(?:js|css|assets|port-valor|sw\.js|index\.html|manifest)[^"'`)\s]*|<base\b[^>]*>/g)) bad.push(f + ': ' + m[0]);
  T.ok('no root-absolute path and no <base> in the page, scripts or service worker', files.length === 13 && bad.length === 0, bad);
  // 2. load it
  const b = await chromium.launch(), ctx = await b.newContext(), p = await ctx.newPage(), errs = [], miss = [], out = [], js = []; p.setDefaultTimeout(20000);
  p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  ctx.on('response', r => { if (!/^http/.test(r.url())) return; const u = new URL(r.url()); if (u.origin !== new URL(S.url).origin) return; if (r.status() >= 400) miss.push(r.status() + ' ' + u.pathname); if (!u.pathname.startsWith('/port-valor/')) out.push(u.pathname); if (/\.js$/.test(u.pathname) && r.status() === 200) js.push(u.pathname); });
  try {
    await p.goto(S.url + 'port-valor/?sw=1'); await p.waitForSelector('#nav button'); await p.waitForFunction(() => frameNo > 3);
    const s = await p.evaluate(() => { const c = document.getElementById('c'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const seen = new Set(); for (let i = 0; i < d.length; i += 4004) seen.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]); return { w: c.width, h: c.height, colours: seen.size, city: buildings.length }; });
    T.ok('the canvas initialises and draws the city', s.w > 300 && s.h > 300 && s.colours > 20 && s.city > 100, s);
    T.ok('all 11 scripts load from /port-valor/js/', new Set(js.filter(u => u.startsWith('/port-valor/js/'))).size === 11, js);
    const w = await p.evaluate(async () => { const r = await navigator.serviceWorker.ready; const u = []; for (const n of await caches.keys()) for (const k of await (await caches.open(n)).keys()) u.push(k.url); return { scope: r.scope, script: r.active.scriptURL, u }; });
    T.ok('the service worker is registered for /port-valor/ only', w.scope === S.url + 'port-valor/' && w.script === S.url + 'port-valor/sw.js', w);
    T.ok('the offline cache holds the page and 11 scripts, all under /port-valor/, no fonts', w.u.length === 12 && w.u.includes(S.url + 'port-valor/') && w.u.every(u => u.startsWith(S.url + 'port-valor/')), w.u);
    const r = await p.evaluate(async () => { startGame('free'); soundOn(true); money = 777; flushSave(); return (await fetch('assets/audio/menu.m4a')).status; }); T.ok('music loads from the subfolder', r === 200, r);
    await p.goto(S.url + 'port-valor/index.html'); await p.waitForSelector('[data-k="continue"]'); await p.click('[data-k="continue"]'); T.ok('a save survives, whatever the address of the page', await p.evaluate(() => started && money === 777));
    await ctx.setOffline(true); await p.goto(S.url + 'port-valor/'); await p.waitForSelector('[data-k="continue"]'); T.ok('it reloads offline from the subfolder', await p.evaluate(() => buildings.length > 100)); await ctx.setOffline(false);
  } catch (e) { T.ok('subpath run (threw)', false, String(e).slice(0, 300)); }
  T.ok('no 404, no console error, no request outside /port-valor/', !miss.length && !errs.length && !out.length, { miss, errs, out });
  await b.close(); S.close(); T.done();
})();
