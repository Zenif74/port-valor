'use strict';
// Criminal profile: what raises it, what does not, what the tiers change, and that the last one stays. Simulated time, seeded.
// Usage: node tests/profile.js
const { suite, gfx, CLEAN, SEEDED, MANUAL } = require('./lib'), T = suite('profile'), O = { init: CLEAN + SEEDED + gfx('low'), offline: true };
const start = async p => { await MANUAL(p); await p.evaluate(() => { startGame('free'); __pvAdvance(200);
  window.calm = () => { peds.length = 0; clearWanted(); player.hp = 100; player.armor = 100; };
  window.man = (dx, dy, cop) => { const q = makePed(cop ? copLook(false) : randomLook(1), player.x + dx, player.y + dy, !!cop); q.state = 'idle'; q.timer = 99; peds.push(q); return q; };
  window.street = () => { player.inCar = null; player.hidden = false; player.seq = null; player.x = XS[5] + PO; player.y = YS[6] + 250; cam.x = player.x; cam.y = player.y; }; }); };
Promise.all([
  T.page('clean robbery', O, async p => {
    await start(p); const r = await p.evaluate(() => { calm(); street(); // take an occupied car, drive off, lose the police, hurt nobody
      const c = makeCar('sedan', player.x + 40, player.y, PI / 2); c.driver = { look: randomLook(1), isCop: false }; c.ai = { mode: 'hold' }; for (let i = cars.length - 1; i >= 0; i--) if (cars[i] !== c && hyp(cars[i].x - c.x, cars[i].y - c.y) < 200) cars.splice(i, 1);
      const cop = man(200, 0, true); activeCars = cars; startEnter(c); for (let i = 0; i < 60 && (player.seq || !player.inCar); i++) __pvAdvance(100); const inCar = player.inCar === c, w = wanted || (crime('hijack'), wanted);
      PROG.jobs = 0; for (let i = 0; i < 60 && wanted; i++) { peds.length = 0; for (let k = cars.length - 1; k >= 0; k--) if (cars[k] !== c && cars[k].isCop) cars.splice(k, 1); __pvAdvance(1000); } return { inCar, w, end: wanted, q: __pvProbe().profile }; });
    T.ok('a car taken and a chase lost without hurting anyone stays Professional', r.inCar && r.w >= 1 && r.end === 0 && r.q.tier === 0 && r.q.score === 0, r);
  }),
  T.page('spree', O, async p => {
    await start(p); const r = await p.evaluate(() => { const tiers = []; for (let i = 0; i < 16; i++) { calm(); street(); const q = man(0, 60); hurtPed(q, 200, 0, 1, player); tiers.push(__pvProbe().profile.tier); } __pvAdvance(50); return { tiers: tiers.join(''), q: __pvProbe().profile }; });
    T.ok('two bystanders knocked out move the profile up one tier', r.tiers[0] === '0' && r.tiers[1] === '1', r.tiers);
    T.ok('a long spree climbs through all five tiers in order', /^0+1+2+3+4+$/.test(r.tiers) && r.q.name === 'Irredeemable' && r.q.locked, r);
    const k = await p.evaluate(() => { calm(); for (let i = 0; i < 40; i++) jobDone(null, 1); for (let i = 0; i < 400; i++) profTick(60); flushSave(); return __pvProbe().profile; });
    T.ok('jobs and time do not undo the last tier', k.tier === 4 && k.score === 85, k);
    await p.reload(); await p.waitForFunction(() => window.__tMenu > 0); await MANUAL(p); const s = await p.evaluate(() => { startGame('free', undefined, true); __pvAdvance(100); return __pvProbe().profile; });
    T.ok('it is still there after a reload', s.tier === 4 && s.civilians === 16, s);
    const d = await p.evaluate(() => { startGame('daily'); const a = __pvProbe().profile.tier; startGame('free'); return [a, __pvProbe().profile.tier]; }); T.ok('the daily run starts everyone as a Professional and leaves free roam alone', d[0] === 0 && d[1] === 4, d);
  }),
  T.page('weights', O, async p => {
    await start(p); const r = await p.evaluate(() => { const one = f => { repLoad(null); calm(); street(); f(); return PRO.score; };
      return { stranger: one(() => hurtPed(man(0, 60), 200, 0, 1, player)), gaveUp: one(() => { const q = man(0, 60); q.state = 'cower'; hurtPed(q, 200, 0, 1, player); }), cop: one(() => hurtPed(man(0, 60, true), 300, 0, 1, player)), gang: one(() => { const g = spawnGang(player.x, player.y + 60, 0, true); hurtPed(g, 300, 0, 1, player); }),
        clipped: one(() => { const c = makeCar('sedan', player.x + 80, player.y, 0); c.player = true; c.vx = 120; hitPedByCar(man(120, 0), c, 120); }), others: one(() => { const c = makeCar('sedan', player.x + 80, player.y, 0); c.vx = 400; hitPedByCar(man(120, 0), c, 400); }) }; });
    T.ok('someone who had given up counts for more than a stranger, an officer for less, a gang member not at all', r.gaveUp > r.stranger && r.stranger > r.cop && r.cop > 0 && r.gang === 0, r); T.ok('clipping someone with a car counts, other drivers do not', r.clipped > 0 && r.clipped < r.stranger && r.others === 0);
    const c = await p.evaluate(() => { repLoad({ score: 30 }); const a = PRO.score; jobDone(null, 1); const b = PRO.score; for (let i = 0; i < 5; i++) profTick(60); return [a, b, PRO.score, profTier()]; }); T.ok('below the last tier, jobs and quiet time bring it down', c[1] === 27 && c[2] === 22 && c[3] === 1, c);
  }),
  T.page('effects', O, async p => {
    await start(p); const ran = await p.evaluate(() => [0, 1, 2, 3, 4].map(t => { let ran = 0, n = 0; for (let k = 0; k < 5; k++) { repLoad({ score: PROF.at[t] }); calm(); street(); player.cur = -1; const L = []; for (let i = 0; i < 6; i++) L.push(man(-25 + i * 10, 60 + (i % 2) * 40)); __pvAdvance(1500, 33); for (const q of L) { n++; if (q.state === 'flee' || q.state === 'cower') ran++; } } return Math.round(ran / n * 100); }));
    T.ok('people stand their ground for the first two tiers and run from the later ones', ran[0] === 0 && ran[1] === 0 && ran[2] > 5 && ran[4] > ran[2] && ran[4] > 45, ran);
    const cars = await p.evaluate(() => [0, 4].map(t => { calm(); street(); repLoad({ score: PROF.at[t] }); for (let i = cars.length - 1; i >= 0; i--) if (cars[i].isCop) cars.splice(i, 1); wanted = 2; heat = 5; seenT = 0; let m = 0; for (let i = 0; i < 24; i++) { spotted(); player.hp = 100; __pvAdvance(500, 33); m = Math.max(m, cars.filter(c => c.isCop && c.ai && c.ai.mode === 'pursuit' && c.driver).length); } clearWanted(); return m; }));
    T.ok('the police send more cars after the last tier than after the first', cars[1] > cars[0], cars);
    const say = await p.evaluate(() => [0, 1, 2, 3, 4].map(t => { repLoad({ score: PROF.at[t] }); return [profGreet('dez').length, profGreet('marta').length, profEnding(MISSIONS[7].ending)[2][1]]; })); T.ok('contacts comment on every tier but the first', say.map(s => s[0] + s[1]).join('') === '02222'); T.ok('each tier closes the story with its own line', new Set(say.map(s => s[2])).size === 5 && say.every(s => s[2]));
  }),
  T.page('story', O, async p => {
    await MANUAL(p); const r = await p.evaluate(() => { startGame('story'); repLoad({ score: 60 }); __pvAdvance(100); const m = MISSIONS[0]; player.x = m.at.x - 200; __pvAdvance(200); player.x = m.at.x; player.y = m.at.y; __pvAdvance(100); const first = STORY.cut && STORY.cut.lines[0]; STORY.persist(); return { first, saved: STORE.get('pv.story').rep.score, line: GREET.dez[3] }; });
    T.ok('Dez says so before the chapter, and the story save keeps the profile', r.first && r.first[1] === r.line && r.saved === 60, r);
  }),
]).then(() => T.done());
