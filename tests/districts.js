'use strict';
// District memory: violence in one district raises its own score and its police on foot, others stay as they were, and it fades.
// Usage: node tests/districts.js
const { suite, gfx, CLEAN, SEEDED, MANUAL } = require('./lib'), T = suite('districts'), O = { init: CLEAN + SEEDED + gfx('low'), offline: true };
const start = async p => { await MANUAL(p); await p.evaluate(() => { startGame('free'); __pvAdvance(200);
  window.SPOT = { Downtown: [6, 7], Uptown: [5, 2], Suburbs: [5, 12] };
  window.go = d => { const [i, j] = SPOT[d]; player.inCar = null; player.hidden = false; player.seq = null; player.hp = 100; player.x = XS[i] + PO; player.y = YS[j] + 200; cam.x = player.x; cam.y = player.y; clearWanted(); peds.length = 0; };
  // police on foot around the player over some seconds, with the player only standing there
  window.patrols = d => { go(d); populate(player.x, player.y); let s = 0; for (let k = 0; k < 16; k++) { player.hp = 100; clearWanted(); __pvAdvance(500, 33); if (k >= 8) s += peds.filter(p => p.isCop && !p.dead).length; } return s / 8; };
  window.violence = (d, n) => { go(d); for (let i = 0; i < n; i++) { const q = makePed(randomLook(1), player.x, player.y + 60, false); peds.push(q); hurtPed(q, 200, 0, 1, player); } clearWanted(); }; }); };
Promise.all([
  ...['Downtown', 'Suburbs'].map(d => T.page(d, O, async p => {
    await start(p); const r = await p.evaluate(d => { const other = 'Uptown', a = patrols(d), o1 = patrols(other); violence(d, 12); const s = __pvProbe().districts, keep = DIST.slice(); repLoad({ dist: keep }); const b = patrols(d), mid = __pvProbe().districts[d]; const o2 = patrols(other); return { a, b, o1, o2, s, mid }; }, d);
    T.ok(`${d}: repeated violence raises its score and nobody else's`, r.s[d] === 100 && Object.values(r.s).reduce((x, y) => x + y) === 100, r.s); T.ok(`${d}: more police on foot afterwards`, r.b >= r.a + 3 && r.b >= 6, { before: r.a, after: r.b }); T.ok(`${d}: another district keeps its usual police`, Math.abs(r.o2 - r.o1) <= 2.5, { before: r.o1, after: r.o2 });
  })),
  T.page('fading', O, async p => {
    await start(p); const r = await p.evaluate(() => { violence('Downtown', 8); const a = DIST[0]; for (let i = 0; i < 240; i++) distTick(1); const b = DIST[0]; for (let i = 0; i < 3600; i++) distTick(1); return { a, b, end: DIST[0] }; }); T.ok('the score halves in four minutes of play and ends at zero', r.a === 80 && Math.abs(r.b - 40) < 0.5 && r.end === 0, r);
    const s = await p.evaluate(() => { violence('Uptown', 3); violence('Suburbs', 1); go('Downtown'); flushSave(); return DIST.slice(); }); await p.reload(); await p.waitForFunction(() => window.__tMenu > 0); await start(p); const l = await p.evaluate(() => DIST.slice()); T.ok('it is saved', s[1] === 30 && Math.abs(l[1] - 30) < 0.2 && Math.abs(l[2] - 10) < 0.2, l);
    T.ok('the daily run starts with a clean slate', await p.evaluate(() => { startGame('daily'); return DIST.every(v => v === 0); }));
  }),
  T.page('people and traffic', O, async p => {
    await start(p); const r = await p.evaluate(() => { const run = v => { let ran = 0, n = 0; for (let k = 0; k < 5; k++) { go('Downtown'); repLoad({ dist: [v, 0, 0, 0] }); player.cur = -1; const L = []; for (let i = 0; i < 6; i++) { const q = makePed(randomLook(1), player.x - 25 + i * 10, player.y + 60 + (i % 2) * 40, false); q.state = 'idle'; q.timer = 99; peds.push(q); L.push(q); } __pvAdvance(1500, 33); for (const q of L) { n++; if (q.state === 'flee' || q.state === 'cower') ran++; } } return Math.round(ran / n * 100); };
      const cars0 = v => { go('Downtown'); repLoad({ dist: [v, 0, 0, 0] }); for (let i = cars.length - 1; i >= 0; i--) if (cars[i].temp) cars.splice(i, 1); let m = 0; for (let k = 0; k < 14; k++) { DIST[0] = v; __pvAdvance(500, 33); } return cars.filter(c => c.temp && c.driver && c.ai && c.ai.mode === 'traffic').length; }; return { calm: run(0), hot: run(100), traffic: [cars0(0), cars0(100)] }; });
    T.ok('in a hot district people recognise a Professional too, in a calm one nobody does', r.calm === 0 && r.hot > 25, r); T.ok('a calm district has its normal traffic, a hot one less', r.traffic[1] < r.traffic[0], r.traffic);
  }),
]).then(() => T.done());
