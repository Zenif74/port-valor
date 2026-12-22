'use strict';
// Reliability prerequisites: pooled particles/tracers, blocked car exits, canvas context loss, fists by default, full map.
// Usage (repo root, server up):  node tests/reliability.js
const { suite, free } = require('./lib');
const T = suite('reliability');
// put the player in a stopped sedan at x, y, angle a, clear the area, press F and wait until on foot again
const EXIT = `window.exitAt = async (x, y, a, extra) => {
  for (const q of cars) if (hyp(q.x - x, q.y - y) < 260) { q.x = -9000; q.y = -9000; }
  let c = window.__c; if (!c) { c = window.__c = nearestCarAny(); }
  c.x = x; c.y = y; c.a = a; c.vx = c.vy = c.speed = 0; c.ai = null; c.driver = null; c.parked = false; c.sleep = false; c.wreck = false; c.player = true; c.door = 0;
  player.inCar = c; player.hidden = true; player.seq = null; player.x = x; player.y = y; cam.x = x; cam.y = y;
  const used = new Set(); if (extra) for (const e of extra) { const o = cars.find(k => k !== c && !k.driver && !used.has(k)); used.add(o); o.x = e[0]; o.y = e[1]; o.a = a; o.vx = o.vy = 0; o.ai = null; o.sleep = false; o.parked = true; }
  await new Promise(r => setTimeout(r, 120)); startExit();
  const t0 = performance.now(); while ((player.seq || player.inCar) && performance.now() - t0 < 4000) await new Promise(r => setTimeout(r, 30));
  const w = worldPush(player.x, player.y, 6), lp = w2l(c, player.x, player.y);
  return { out: !player.inCar && !player.seq, wall: inBuilding(player.x, player.y, 0), water: isWater(player.x, player.y), push: +hyp(w[0], w[1]).toFixed(1), side: lp.y < 0 ? 'driver' : 'other', lx: Math.round(lp.x), ly: Math.round(lp.y),
    inCar: cars.some(k => { const q = w2l(k, player.x, player.y); return Math.abs(q.x) < k.l / 2 && Math.abs(q.y) < k.w / 2; }) };
};
window.nearestCarAny = () => cars.filter(c => !c.isCop && c.type === 'sedan' && !c.wreck)[0] || cars.filter(c => !c.isCop && !c.wreck)[0];`;

(async () => {
  await T.page('pool', {}, async p => {
    await free(p);
    const r = await p.evaluate(() => {
      paused = true; parts.length = 0; tracers.length = 0;
      const ids = new Set(), tids = new Set(); let peak = 0;
      const born = () => { for (let i = 0; i < 40; i++) addP('spark', player.x, player.y, 10, 0, 0.1, 0.1); for (let i = 0; i < 6; i++) fireRay(player.x, player.y, i, 200, 0, player); };
      for (let f = 0; f < 60; f++) { born(); for (const q of parts) ids.add(q); for (const q of tracers) tids.add(q); peak = Math.max(peak, parts.length); updateFx(0.05); }
      for (let f = 0; f < 90; f++) updateFx(0.05);
      const splice = /splice/.test(updateFx.toString().split('floats')[0]);
      return { made: ids.size, tracersMade: tids.size, peak, left: parts.length, tleft: tracers.length, splice };
    });
    T.ok('particle objects are reused, not reallocated', r.made <= r.peak + 60 && r.made < 400, r);
    T.ok('tracer objects are reused', r.tracersMade <= 24, r.tracersMade);
    T.ok('expired particles and tracers leave the live lists', r.left === 0 && r.tleft === 0, [r.left, r.tleft]);
    const s = await p.evaluate(() => {
      parts.length = 0; addP('smoke', 1, 2, 3, 4, 0.01, 1, 9, 30, 99, 2, 1); updateFx(0.05); addP('spark', 5, 6, 0, 0, 1, 1); const q = parts[parts.length - 1];
      return { t: q.t, x: q.x, s: q.s, g: q.g, c: q.c, a: q.a, r: q.r };
    });
    T.ok('a reused particle keeps nothing from its last life', s.t === 'spark' && s.x === 5 && !s.s && !s.g && !s.c && !s.a && !s.r, s);
    const cap = await p.evaluate(() => { parts.length = 0; for (let i = 0; i < Q.parts + 200; i++) addP('spark', 0, 0, 0, 0, 1, 1); const n = parts.length; resetWorld(); return { n, cap: Q.parts, after: parts.length }; });
    T.ok('the live list still obeys the quality cap and resets empty', cap.n === cap.cap && cap.after === 0, cap);
  });

  await T.page('exits', {}, async p => {
    await free(p); await p.evaluate(EXIT); await p.evaluate(() => { player.hp = 1e6; });
    // a wide building with clear ground: car parallel to its south wall, driver side (local -y = north) against the wall
    const wall = await p.evaluate(async () => {
      const b = buildings.find(b => b.w > 120 && [0, 1, 2, 3].every(k => !inBuilding(b.x + b.w / 2 - 45 + k * 30, b.y + b.h + 40, 14)) && hyp(...worldPush(b.x + b.w / 2, b.y + b.h + 40, 14)) < 0.1);
      window.__b = b; return exitAt(b.x + b.w / 2, b.y + b.h + window.nearestCarAny().w / 2 + 3, 0);
    });
    T.ok('driver door against a wall: gets out on a free side', wall.out && !wall.wall && wall.push < 0.5 && !(wall.side === 'driver' && Math.abs(wall.lx) < 25), wall);
    const open = await p.evaluate(async () => exitAt(XS[4], YS[5] + 200, 0));
    T.ok('nothing in the way: still uses the driver door', open.out && open.side === 'driver', open);
    const sea = await p.evaluate(async () => { let y = YS[6]; for (; y < YS[12]; y += 40) if (!onPier(shoreX(y) - 20, y) && !inHarbor(shoreX(y) + 20, y) && hyp(...worldPush(shoreX(y) + 60, y, 12)) < 0.1) break; return exitAt(shoreX(y) + window.__c.w / 2 + 3, y, -Math.PI / 2); });
    T.ok('water beside the door: does not step into the sea', sea.out && !sea.water && sea.push < 0.5, sea);
    const boxed = await p.evaluate(async () => { const w = window.__c.w, x = XS[4], y = YS[5] + 200; return exitAt(x, y, 0, [[x, y - w - 6], [x, y + w + 6]]); });
    T.ok('cars on both sides: ends outside every car', boxed.out && !boxed.inCar, boxed);
    const bail = await p.evaluate(async () => {
      const b = window.__b, c = window.__c; for (const q of cars) if (q !== c && hyp(q.x - b.x, q.y - b.y) < 600) q.x = -9000;
      c.x = b.x + b.w / 2 - 20; c.y = b.y + b.h + c.w / 2 + 3; c.a = 0; c.vx = 200; c.vy = 0; c.speed = 200; c.player = true; player.inCar = c; player.hidden = true; player.seq = null; player.dead = false; startExit();
      return { type: player.seq.type, wall: inBuilding(player.x, player.y, 0), side: w2l(c, player.x, player.y).y < 0 ? 'driver' : 'other' };
    });
    T.ok('bailing out beside a wall jumps away from it', bail.type === 'bail' && !bail.wall && bail.side === 'other', bail);
  });

  await T.page('context loss', {}, async p => {
    await free(p);
    const r = await p.evaluate(async () => {
      const frames = () => frameNo, w = ms => new Promise(r => setTimeout(r, ms));
      cv.dispatchEvent(new Event('contextlost', { cancelable: true })); await w(200); const lost = GFX.lost;
      cv.dispatchEvent(new Event('contextrestored')); const f0 = frames(); await w(500);
      const d = ctx.getImageData(cv.width >> 1, cv.height >> 1, 1, 1).data;
      return { lost: !!lost, back: !GFX.lost, moved: frames() > f0, lit: d[3] === 255 };
    });
    T.ok('canvas context loss is noticed and the game draws again after it', r.lost && r.back && r.moved && r.lit, r);
  });

  await T.page('fists and map', {}, async p => {
    await free(p);
    T.ok('a new free roam starts unarmed', await p.evaluate(() => player.cur === -1));
    await p.keyboard.press('KeyN'); await p.waitForTimeout(200);
    const m = await p.evaluate(() => { if (!fmap.open) openMap(); const g = gameTime; return new Promise(r => setTimeout(() => r({ open: !!fmap.open, still: gameTime === g }), 300)); });
    T.ok('the full map opens and holds the game', m.open && m.still, m);
  });
  T.done();
})();
