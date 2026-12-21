'use strict';
// Deterministic CPU benchmark: same seed, game loop stopped, then N synchronous update(1/60) + render() calls at each
// district spot (the same spots as measure.js). Far less noisy than sampling the live loop; use it to compare builds.
// Usage: node tests/bench.js [low|high] [frames per spot, default 240]
const { open, SPOTS } = require('./lib');
const preset = process.argv[2] || 'low', N = +(process.argv[3] || 240);
const INIT = `localStorage.clear(); localStorage.setItem('pv.settings', JSON.stringify({ gfx: '${preset}' }));
  let s = 20261220; Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => (cb && cb.name === 'frame' ? 0 : raf(cb));`;
(async () => {
  const { b, p, errs } = await open({ init: INIT, wait: 300 });
  const res = await p.evaluate(([SP, N]) => {
    startGame('free'); const out = {};
    for (const k in SP) {
      const t = [];
      for (const [i, j] of SP[k]) {
        const x = k === 'coast' ? XS[0] - 380 : XS[i] + PO, y = YS[j] + 20; player.x = x; player.y = y; cam.x = x; cam.y = y; populate(x, y);
        for (let f = 0; f < 60; f++) { update(1 / 60); render(); } // settle
        for (let f = 0; f < N; f++) { const t0 = performance.now(); update(1 / 60); render(); t.push(performance.now() - t0); }
      }
      t.sort((a, b) => a - b); const tr = t.slice(0, Math.floor(t.length * 0.95)); // trimmed: drops the chunk-cache builds a teleport causes
      const t90 = t.slice(0, Math.floor(t.length * 0.9));
      out[k] = { trim95: +(tr.reduce((s, v) => s + v, 0) / tr.length).toFixed(3), trim90: +(t90.reduce((s, v) => s + v, 0) / t90.length).toFixed(3), median: +t[t.length >> 1].toFixed(3), p95: +t[Math.floor(t.length * 0.95)].toFixed(3), mean: +(t.reduce((s, v) => s + v, 0) / t.length).toFixed(2) };
    }
    out.counts = { cars: activeCars.length, peds: peds.length, parts: parts.length };
    return out;
  }, [SPOTS, N]);
  res.errors = errs; console.log(JSON.stringify(res)); await b.close();
})();
