'use strict';
// School mode preset, the 30 fps cap and font fallback.  Usage (repo root, server up):  node tests/school.js
const { suite, free, CLEAN } = require('./lib');
const T = suite('school');
const wait = (p, ms) => p.waitForTimeout(ms);
const CROS = 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const mem = n => `Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => ${n}, configurable: true });`;
const q = p => p.evaluate(() => ({ n: qName, parts: Q.parts, verb: Q.verb, res: [Q.dpr, Q.chunkS, Q.ped], low: [PRESETS.low.dpr, PRESETS.low.chunkS, PRESETS.low.ped] }));
(async () => {
  const isSchool = r => r.n === 'school' && r.parts === 100 && !r.verb && r.res.join() === r.low.join();
  await Promise.all([
    T.page('touch', { ctx: { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true }, init: CLEAN + mem(8) }, async p => { const r = await q(p); T.ok('touch devices pick School mode', isSchool(r), r); }),
    T.page('chromebook', { ctx: { userAgent: CROS }, init: CLEAN + mem(8) }, async p => { const r = await q(p); T.ok('a Chromebook picks School mode', isSchool(r), r); }),
    T.page('4 GB', { init: CLEAN + mem(4) }, async p => { const r = await q(p); T.ok('4 GB of memory or less picks School mode', isSchool(r), r); }),
    T.page('desktop', { init: CLEAN + mem(8) }, async p => {
      const r = await q(p); T.ok('a normal computer does not', r.n === 'high', r); await free(p);
      const s = await p.evaluate(async () => { openPause(); setPanel('settings'); const b = document.querySelector('.seg[data-set="gfx"] [data-v="school"]'), cap = !!document.querySelector('.seg[data-set="cap30"]'); b.click(); closePause(); parts.length = 0; for (let i = 0; i < 400; i++) addP('spark', 0, 0, 0, 0, 9, 9); const n = parts.length; initAudio(); const w = ms => new Promise(r => setTimeout(r, ms)); for (let k = 0; k < 100 && !AUD.bus; k++) await w(50); const off = !AUD.bus.verb; setQuality('high'); const on = !!AUD.bus.verb; setQuality('school'); return { btn: !!b, n, off, on, off2: !AUD.bus.verb, cap }; });
      T.ok('it can be picked in Settings, caps particles at 100 and has no reverb', s.btn && s.n === 100 && s.off && s.on && s.off2, s); T.ok('Settings offers the 30 fps cap', s.cap);
      const f = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); const run = async () => { const a = frameNo, g = gameTime, t = performance.now(); await w(1500); const s = (performance.now() - t) / 1000; return { fps: (frameNo - a) / s, sim: (gameTime - g) / s }; }; SET.gfx = 'auto'; setQuality('high'); SET.cap30 = false; const a = await run(); SET.cap30 = true; const b = await run(); paused = true; const feed = (cap, fps) => { SET.cap30 = cap; setQuality('high'); Object.assign(PERF, { acc: 0, n: 0, t: 0, slowT: 0, fastT: 0 }); paused = false; for (let i = 0; i < fps * 4; i++) perfTick(1 / fps); paused = true; return RS; }; const k = [feed(true, 30), feed(true, 17), feed(false, 30)]; SET.cap30 = false; paused = false; return { a, b, k }; });
      T.ok('the cap holds about 30 fps with the game at normal speed', f.b.fps < 33 && f.b.fps > Math.min(22, f.a.fps * 0.6) && f.b.sim > Math.min(0.9, f.a.sim) * 0.8 && f.b.sim < 1.1, f); // judged against the uncapped run, so a busy machine does not fail it
      T.ok('30 fps under the cap is not taken for a slow device; a really slow one still steps down', f.k[0] === 1 && f.k[1] < 1 && f.k[2] < 1, f.k);
    }),
    T.page('font', { init: CLEAN + "Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false, configurable: true }); window.__f = [];" }, async (p, H) => {
      const hits = []; p.on('request', r => { if (/fonts\.g/.test(r.url())) hits.push(r.url()); }); await p.reload(); await p.waitForSelector('#nav button'); await wait(p, 300);
      T.ok('offline, the font is not requested', hits.length === 0, hits);
      const s = await p.evaluate(() => ({ canvas: FONT, blocking: document.querySelectorAll('head link[rel="stylesheet"]').length, css: getComputedStyle(document.querySelector('#nav button')).fontFamily }));
      T.ok('both font stacks end in system-ui, Arial, sans-serif', /system-ui, Arial, sans-serif$/.test(s.canvas) && /system-ui, Arial, sans-serif$/.test(s.css), s);
      await free(p); T.ok('without the font the HUD text still draws and fits', await p.evaluate(() => { ctx.font = `36px ${FONT}`; const w = ctx.measureText('$1,234,567').width; return w > 80 && w < 260; }));
    }),
    T.page('font hangs', {}, async (p, H) => {
      await H.ctx.route(/fonts\.g/, () => { /* never answers, like a filtered network */ }); const t = Date.now(); await p.reload({ waitUntil: 'commit' }); await p.waitForFunction(() => document.querySelector('#nav button') && frameNo > 2, null, { timeout: 8000 }); const ms = Date.now() - t;
      const swap = await p.evaluate(() => [...document.querySelectorAll('link[rel="stylesheet"]')].map(l => l.href)); T.ok('a hanging font server does not hold up the game, and the font asks for display=swap', ms < 6000 && swap.every(h => /display=swap/.test(h)) && swap.length === 1, { ms, swap });
    }),
  ]);
  T.done();
})();
