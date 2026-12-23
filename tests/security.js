'use strict';
// Vehicle security: one group per tier (old, keyless, tracked), the tool shop, the story hand-overs, and what stays open to everyone.
// Usage: node tests/security.js
const { suite, gfx, CLEAN, SEEDED, MANUAL } = require('./lib'), T = suite('security'), O = { init: CLEAN + SEEDED + gfx('low'), offline: true };
const start = async p => { await MANUAL(p); await p.evaluate(() => { startGame('free'); __pvAdvance(200);
  window.stand = (type, driver) => { player.inCar = null; player.hidden = false; player.seq = null; player.hp = 100; clearWanted(); notices.length = 0; peds.length = 0; player.x = XS[4] + 250; player.y = YS[5] - 30; const x = player.x + 10, y = player.y + 45; for (let i = cars.length - 1; i >= 0; i--) if (hyp(cars[i].x - x, cars[i].y - y) < 260) cars.splice(i, 1);
    const c = makeCar(type, x, y, 0, driver ? {} : { parked: true }); c.temp = false; if (driver) { c.driver = { look: randomLook(1), isCop: false }; c.ai = { mode: 'hold' }; } cam.x = player.x; cam.y = player.y; activeCars = cars; return c; };
  window.take = (c, max = 9000) => { for (let i = cars.length - 1; i >= 0; i--) if (cars[i] !== c && hyp(cars[i].x - c.x, cars[i].y - c.y) < 260) cars.splice(i, 1); activeCars = cars; /* passing traffic must not be the nearest car */ let t = 0, ph = {}; keysPressed.KeyF = true; __pvAdvance(17); while (player.seq && t < max) { const s = player.seq.phase; __pvAdvance(17); ph[s] = (ph[s] || 0) + 17; t += 17; for (let i = peds.length - 1; i >= 0; i--) if (peds[i].state !== 'dragged') peds.splice(i, 1); } return { got: player.inCar === c, ms: ph, notes: notices.map(n => n.t) }; }; }); };
Promise.all([
  T.page('old', O, async p => {
    await start(p); const r = await p.evaluate(() => { player.tools = [false, false, false]; const a = take(stand('hatch')), w = wanted; player.tools[0] = true; const b = take(stand('hatch')); return { a, b, w, types: Object.keys(CT).filter(t => CT[t].sec === 'old') }; });
    T.ok('an old car opens by hand', r.a.got && r.a.ms.open <= 460 && r.w === 0, r.a.ms); T.ok('a Slim Jim halves the time at the door', r.b.got && r.b.ms.open <= 250, r.b.ms); T.ok('neither starts a tracker', !(await p.evaluate(() => player.inCar.trackT))); T.ok('half of the types are old', r.types.length === 5, r.types);
  }),
  T.page('keyless', O, async p => {
    await start(p); const r = await p.evaluate(() => { player.tools = [true, false, true]; const c = stand('sport'), a = take(c); const near = stand('sport'), old = makeCar('hatch', player.x - 45, player.y + 45, 0, { parked: true }); activeCars = cars; const pickOld = nearestEnterable() === old;
      const h = take(stand('suv', true)); player.tools = [false, true, false]; const c2 = stand('sport'), b = take(c2); player.tools = [false, false, false]; startExit(); __pvAdvance(1500); const again = take(c2); return { a, b, h, pickOld, again, w: wanted }; });
    T.ok('without a Key Cloner a parked keyless car stays shut and says why', !r.a.got && /Key Cloner/.test(r.a.notes.join()), r.a); T.ok('an unlocked car in reach is used first', r.pickOld);
    T.ok('with one it opens, after about a second at the lock', r.b.got && r.b.ms.open >= 850 && r.b.ms.open <= 1000, r.b.ms); T.ok('a driven keyless car can be taken without a tool, with the whole hijack', r.h.got && r.h.ms.grab > 0 && r.h.ms.punch > 0 && r.h.ms.throw > 0, r.h.ms); T.ok('a car the player has had opens again without the tool', r.again.got, r.again);
  }),
  T.page('tracked', O, async p => {
    await start(p); const r = await p.evaluate(() => { const quiet = ms => { let t = 0; while (t < ms) { __pvAdvance(200, 33); peds.length = 0; t += 200; } };
      player.tools = [true, true, false]; const c = stand('taxi'), a = take(c), t0 = __pvProbe().car.tracker; quiet(5000); const t1 = c.trackT, w1 = wanted; startExit(); quiet(3000); const held = c.trackT; quiet(3000); const held2 = c.trackT; const got2 = take(c).got; quiet(c.trackT * 1000 - 600); const before = wanted; quiet(1200); const after = wanted, left = c.trackT, note = notices.map(n => n.t);
      clearWanted(); player.tools = [false, false, true]; const d = stand('taxi'), b = take(d); quiet(30000); return { a, t0, t1, w1, held, held2, before, after, left, got2, note, b, clean: d.trackT, w2: wanted }; });
    T.ok('taking a tracked car starts a 25 s countdown', r.a.got && r.t0 > 24 && r.t1 < 21 && r.t1 > 18 && r.w1 === 0, { t0: r.t0, t1: r.t1 }); T.ok('it waits while the player is out of the car', Math.abs(r.held - r.held2) < 0.01 && r.held > 0, [r.held, r.held2]);
    T.ok('at zero it brings a police response of two stars', r.before === 0 && r.after === 2, { before: r.before, after: r.after, left: r.left, got2: r.got2, note: r.note }); T.ok('with a Scanner the tracker comes out first: no countdown, no police', r.b.got && r.b.ms.scan >= 1150 && r.clean === 0 && r.w2 === 0, r.b);
    const u = await p.evaluate(() => { stand('taxi'); player.tools = [false, false, false]; const c = stand('taxi'); c.mission = true; const a = take(c); return { a: a.got, t: c.trackT }; }); T.ok('mission cars are left alone', u.a && u.t === null, u);
  }),
  T.page('shop', O, async p => {
    await start(p); const click = k => p.evaluate(k => { const b = shop.btns.find(q => q.act === 'tool' && q.k === k); return [b.x + b.w / 2, b.y + b.h / 2]; }, k).then(async a => { await p.mouse.click(a[0], a[1]); await p.evaluate(() => { __pvAdvance(50); }); });
    await p.evaluate(() => { money = 700; const s = GUNSTORES[0]; player.x = s.x; player.y = s.y; openShop(s); __pvAdvance(50); }); await click(1); await click(2);
    let q = await p.evaluate(() => __pvProbe()); T.ok('the gun store sells the Key Cloner for $600 and refuses what the player cannot pay', q.money === 100 && q.tools.join() === 'false,true,false', { money: q.money, tools: q.tools });
    await p.evaluate(() => { closeShop(); __pvAdvance(1000); flushSave(); }); await p.reload(); await p.waitForFunction(() => window.__tMenu > 0); await MANUAL(p); q = await p.evaluate(() => { startGame('free'); return __pvProbe(); }); T.ok('tools are saved', q.tools[1] === true && q.money === 100);
    q = await p.evaluate(() => { startGame('daily'); return __pvProbe().tools.join(); }); T.ok('the daily run starts without tools', q === 'false,false,false');
    q = await p.evaluate(() => { const out = []; for (const d of [[], [1], [1, 1, 1], [1, 1, 1, 1, 1]]) { STORE.set('pv.story', { done: d.map(Boolean), money: 5000, v: 2 }); startGame('story'); out.push(player.tools.map(Number).join('')); } buyTool(0); return out; }); T.ok('the story hands them over after chapters 1, 3 and 5', q.join() === '000,100,110,111', q);
  }),
]).then(() => T.done());
