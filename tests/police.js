'use strict';
// Phase 4 checks (D2): batons, not bullets, at 1-2 stars until the player fires; guns from 3 stars; SWAT, roadblocks,
// siren states, star stinger pitch, time to lose the cops. Usage: node tests/police.js
const { open, free, shot } = require('./lib');
(async () => {
  const { b, p, errs } = await open({ wait: 500, init: "if (!sessionStorage.__c) { localStorage.clear(); sessionStorage.__c = 1; }" });
  await p.evaluate(() => initAudio()); await p.waitForFunction(() => AUD.ready);
  await free(p); const out = {};
  await p.evaluate(() => { window.__cs = 0; const o = SND.copShot; SND.copShot = function () { window.__cs++; return o.apply(this, arguments); };
    window.__rate = []; const os = SND.star; SND.star = function (n) { window.__rate.push(n); return os.apply(this, arguments); };
    window.footCops = (n) => { const x = XS[5] + PO, y = YS[6] + 300; for (let k = cars.length - 1; k >= 0; k--) if (cars[k].isCop) cars.splice(k, 1); activeCars = activeCars.filter(c => !c.isCop);
      peds.length = 0; player.x = x; player.y = y; cam.x = x; cam.y = y; player.hp = 100; player.armor = 0; player.dead = false; player.inCar = null; player.hidden = false;
      for (let k = 0; k < n; k++) { const c = makePed(copLook(false), x + (k ? -1 : 1) * 160, y + k * 20, true); c.state = 'cop'; c.cool = 0.5; peds.push(c); } };
    window.run = ms => new Promise(r => setTimeout(r, ms)); });
  // 1 star from a punch: two cops, 4 s
  out.oneStarNoFire = await p.evaluate(async () => { footCops(2); wanted = 0; heat = 0; POL.fired = false; crime('assault'); dispatchT = 99; const h0 = __cs;
    await run(4000); return { wanted, copShots: __cs - h0, playerHp: Math.round(player.hp), poses: peds.filter(q => q.isCop).map(q => q.pose) }; });
  await shot(p, 'p4-batons');
  // same, but the player fires a pistol once
  out.oneStarFired = await p.evaluate(async () => { footCops(2); wanted = 1; heat = 1; POL.fired = false; dispatchT = 99; player.owned[0] = true; player.ammo[0].mag = 12; player.cur = 0; player.fireCool = 0; player.reloadT = 0;
    mouse.clicked = true; await run(50); mouse.clicked = false; const fired = POL.fired, h0 = __cs; await run(4000); return { fired, copShots: __cs - h0, playerHp: Math.round(player.hp) }; });
  out.threeStars = await p.evaluate(async () => { footCops(2); clearWanted(); wanted = 3; heat = 9; POL.fired = false; dispatchT = 99; player.cur = -1; const h0 = __cs; await run(3000); return { copShots: __cs - h0 }; });
  // stinger pitch per star, from a clean slate
  out.stingers = await p.evaluate(async () => { clearWanted(); __rate.length = 0; for (const k of ['kill', 'kill', 'kill', 'kill', 'kill', 'kill', 'kill', 'kill', 'kill', 'copkill', 'copkill', 'copkill', 'copkill', 'copkill', 'copkill']) crime(k); return { stars: __rate.slice(), wanted }; });
  // dispatch at 4 and 5 stars
  out.dispatch = await p.evaluate(async () => { const r = {};
    for (const s of [4, 5]) { footCops(0); clearWanted(); for (let k = cars.length - 1; k >= 0; k--) if (cars[k].isCop) cars.splice(k, 1); heli = null; heliT = 0; wanted = s; heat = [0, 1, 4, 9, 16, 26][s]; dispatchT = 0; POL.blockT = 999;
      const t0 = performance.now(); while (performance.now() - t0 < 20000) { await run(250); spotted(); for (const p of peds) if (p.isCop) p.dead = true; }
      const pc = cars.filter(c => c.isCop && c.ai && c.ai.mode === 'pursuit'); r[s] = { pursuitCars: pc.length, swat: pc.filter(c => c.type === 'swat').length, heli: !!heli }; }
    return r; });
  // roadblock: 4 stars, player speeding east along a road
  out.roadblock = await p.evaluate(async () => { footCops(0); clearWanted(); heli = null; for (let k = cars.length - 1; k >= 0; k--) if (cars[k].isCop) cars.splice(k, 1);
    const y = YS[6] + LANE, x = XS[2] + 60; const c = makeCar('sport', x, y, 0); c.parked = false; c.sleep = false; activeCars.push(c);
    player.inCar = c; c.player = true; player.hidden = true; c.driver = null; c.ai = null; c.vx = 420; c.speed = 420; cam.x = x; cam.y = y;
    wanted = 4; heat = 16; POL.blockT = 0; dispatchT = 99; roadblockTick(0.016);
    const rb = cars.filter(k => k.roadblock); const cops = peds.filter(q => q.isCop).length;
    return { cars: rb.length, ahead: rb.map(k => Math.round(k.x - c.x)), acrossRoad: rb.map(k => Math.round(k.y - YS[6])), onScreen: rb.some(k => onScreen(k.x, k.y, 0)), copsOut: cops, nextIn: Math.round(POL.blockT) }; });
  // drive into it and look
  await p.evaluate(async () => { const c = player.inCar, rb = cars.find(k => k.roadblock); c.x = rb.x - 330; c.vx = 0; c.speed = 0; cam.x = c.x + 150; await run(900); });
  await shot(p, 'p4-roadblock');
  // siren modes
  out.siren = await p.evaluate(async () => { const c = player.inCar; const k = makeCar('swat', c.x - 200, c.y, 0); k.driver = { look: copLook(true), isCop: true }; k.crew = []; k.ai = { ni: 2, nj: 6, dir: 0, wp: [], lights: [], cruise: 300, mode: 'pursuit', panic: 0 }; k.siren = true; activeCars.push(k);
    await run(600); const m1 = k.sirMode; const q = makeCar('police', c.x - 1500, c.y + 600, 0); q.driver = { look: copLook(false), isCop: true }; q.crew = []; q.ai = { ni: 2, nj: 7, dir: 0, wp: [], lights: [], cruise: 300, mode: 'pursuit', panic: 0 }; q.siren = true; activeCars.push(q);
    await run(600); return { swatClose: m1, cruiserFar: q.sirMode, audioMode: AUD.sirMode, roadblockSilent: cars.filter(r => r.roadblock).every(r => r.sirMode === 'off') }; });
  // lose them: 1 star, nobody around
  out.lose = await p.evaluate(async () => { const c = player.inCar; player.inCar = null; c.player = false; player.hidden = false; footCops(0); for (let k = cars.length - 1; k >= 0; k--) if (cars[k].isCop) cars.splice(k, 1); activeCars = activeCars.filter(k => !k.isCop);
    clearWanted(); wanted = 1; heat = 1; seenT = 0; dispatchT = 999; const t0 = performance.now(); while (wanted > 0 && performance.now() - t0 < 20000) { await run(100); dispatchT = 999; for (const k of activeCars) if (k.isCop && k.ai) { k.ai.mode = 'traffic'; k.siren = false; } for (let i = peds.length - 1; i >= 0; i--) if (peds[i].isCop) peds.splice(i, 1); }
    return { seconds: +((performance.now() - t0) / 1000).toFixed(1), expected: POLICE.lose[1] }; });
  out.errors = errs; console.log(JSON.stringify(out, null, 1)); await b.close();
})();
