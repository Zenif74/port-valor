'use strict';
// Phase 3b checks: witness calls (D3), driver startle/panic, siren yielding, getting unstuck without ghosting,
// angry honks, free-roam gang hangouts (D4). Usage: node tests/street.js
const { open, free, shot } = require('./lib');
const wait = (p, ms) => p.waitForTimeout(ms);
(async () => {
  const { b, p, errs } = await open({ wait: 500, init: "if (!sessionStorage.__c) { localStorage.clear(); sessionStorage.__c = 1; }" });
  await p.evaluate(() => initAudio()); await p.waitForFunction(() => AUD.ready);
  await free(p); const out = {};
  await p.evaluate(() => { window.__horns = 0; const oh = SND.horn; SND.horn = function () { window.__horns++; return oh.apply(this, arguments); }; });
  // D3: punch someone in front of watchers, no cops around; a caller appears, then a star
  const wit = async (cancel) => p.evaluate(async (cancel) => {
    const x = XS[5] + PO, y = YS[6] + 300; peds.length = 0; for (let k = cars.length - 1; k >= 0; k--) if (cars[k].isCop) cars.splice(k, 1); activeCars = activeCars.filter(o => !o.isCop);
    wanted = 0; heat = 0; WIT.caller = null; WIT.cool = 0; player.x = x; player.y = y; cam.x = x; cam.y = y; player.cur = -1;
    const v = makePed(randomLook(0), x, y + 14, false); v.state = 'idle'; v.timer = 99; peds.push(v);
    for (let k = 0; k < 8; k++) { const q = makePed(randomLook(0), x + (k % 2 ? 6 : -6), y - 60 - k * 16, false); q.state = 'idle'; q.timer = 99; q.seed = 0.1; peds.push(q); }
    player.a = PI / 2; meleeHit(player); // victim south of the player, along the sidewalk
    const t0 = performance.now(); let caller = null, starAt = null;
    while (performance.now() - t0 < 7000) { await new Promise(r => setTimeout(r, 100)); if (!caller && WIT.caller) { caller = WIT.caller; if (cancel) { hurtPed(caller, 10, 1, 0, player); } } if (wanted > 0 && starAt === null) starAt = (performance.now() - t0) / 1000; }
    return { callerAppeared: !!caller, cancelled: !!cancel, starAfterS: starAt && +starAt.toFixed(1), wanted, cool: Math.round(WIT.cool) };
  }, cancel);
  out.witness = await wit(false); await shot(p, 'p3b-witness');
  out.witnessCancelled = await wit(true);
  // never above 2 stars from witnesses
  out.witnessCap = await p.evaluate(() => { wanted = 2; heat = 4; const q = makePed(randomLook(0), player.x, player.y - 50, false); peds.push(q); q.state = 'call'; WIT.caller = q; witnessReport(q); return wanted; });
  await p.evaluate(() => clearWanted());
  // drivers: gunfire next to a car stopped... startle then panic
  const drv = await p.evaluate(async () => {
    const x = XS[4] + 300, y = YS[6] + LANE; for (let k = cars.length - 1; k >= 0; k--) { const o = cars[k]; if (Math.abs(o.y - y) < 80 && Math.abs(o.x - x) < 900) cars.splice(k, 1); }
    player.x = x; player.y = y - 120; cam.x = x; cam.y = y;
    const c = makeCar('sedan', x, y, 0); c.driver = { look: randomLook(0), isCop: false }; c.ai = { ni: 4, nj: 6, dir: 0, wp: [], lights: [], cruise: 170, mode: 'traffic', panic: 0 }; c.vx = 160; c.speed = 160; cars.push(c); activeCars.push(c);
    await new Promise(r => setTimeout(r, 600)); const v0 = c.speed;
    alertPeds(x, y - 60, 480, false, 'shot', true); const s0 = c.ai.startle;
    await new Promise(r => setTimeout(r, 300)); const v1 = c.speed; await new Promise(r => setTimeout(r, 1500)); const v2 = c.speed;
    return { before: Math.round(v0), startle: +s0.toFixed(2), during: Math.round(v1), after: Math.round(v2), panic: c.ai.panic > 0 };
  });
  out.driverGunfire = drv;
  // siren behind traffic: they pull right and slow
  out.sirenYield = await p.evaluate(async () => {
    const x = XS[3] + 100, y = YS[6] + LANE; for (let k = cars.length - 1; k >= 0; k--) { const o = cars[k]; if (Math.abs(o.y - y) < 80 && Math.abs(o.x - x) < 1200) cars.splice(k, 1); }
    activeCars = activeCars.filter(o => cars.includes(o)); player.x = x + 200; player.y = y - 140; cam.x = x + 200; cam.y = y;
    const c = makeCar('sedan', x + 180, y, 0); c.driver = { look: randomLook(0), isCop: false }; c.ai = { ni: 3, nj: 6, dir: 0, wp: [], lights: [], cruise: 170, mode: 'traffic', panic: 0 }; c.vx = 160; c.speed = 160; cars.push(c); activeCars.push(c);
    const s = makeCar('police', x - 60, y, 0); s.driver = { look: copLook(false), isCop: true }; s.siren = true; s.vx = 300; s.speed = 300; s.ai = null; cars.push(s); // no driver AI: it coasts down from 300 activeCars.push(s);
    const y0 = c.y; await new Promise(r => setTimeout(r, 600)); return { yieldT: +(c.ai.yieldT || 0).toFixed(2), speed: Math.round(c.speed), movedRight: +(c.y - y0).toFixed(1) };
  });
  // a car blocked by a parked obstacle: reverses and goes round within ~6 s instead of ghosting through
  out.unstick = await p.evaluate(async () => {
    const x = XS[6] + 150, y = YS[3] + LANE; for (let k = cars.length - 1; k >= 0; k--) { const o = cars[k]; if (Math.abs(o.y - y) < 120 && Math.abs(o.x - x) < 900) cars.splice(k, 1); }
    activeCars = activeCars.filter(o => cars.includes(o)); player.x = x; player.y = y - 160; cam.x = x; cam.y = y;
    const blk = makeCar('van', x + 90, y, PI / 2); blk.parked = false; cars.push(blk); activeCars.push(blk);
    const c = makeCar('sedan', x, y, 0); c.driver = { look: randomLook(0), isCop: false }; c.ai = { ni: 6, nj: 3, dir: 0, wp: [], lights: [], cruise: 170, mode: 'traffic', panic: 0 }; cars.push(c); activeCars.push(c);
    const log = []; let ghosted = false, passed = false; const t0 = performance.now();
    while (performance.now() - t0 < 12000) { await new Promise(r => setTimeout(r, 100)); if (c.ai.ghost > 0) ghosted = true; (window.__tr = window.__tr || []).push([Math.round(c.x - x), Math.round(c.y - y), +c.a.toFixed(2), Math.round(c.speed), (c.ai.revT > 0 ? 'R' : '') + (c.ai.roundT > 0 ? 'O' : '') + (c.ai.ghost > 0 ? 'G' : ''), c.ai.blk ? (c.ai.blk === blk ? 'van' : c.ai.blk.l ? 'car' : 'ped') : '-'].join(' ')); if (c.revT > 0 || c.ai.revT > 0) log.push('rev'); else if (c.ai.roundT > 0) log.push('round'); if (c.x > blk.x + 60) { passed = true; break; } }
    window.__dbgc = [Math.round(c.x - x), Math.round(c.y - y), Math.round(c.speed), +(c.ai.stuckT || 0).toFixed(1), c.ai.tries || 0];
    return { passed, ghosted, seconds: +((performance.now() - t0) / 1000).toFixed(1), phases: [...new Set(log)], carHp: Math.round(c.hp) };
  });
  await shot(p, 'p3b-unstick');
  // angry honk on a bump from the player
  out.bumpHonk = await p.evaluate(async () => { const h0 = __horns; const x = XS[6] + 400, y = YS[3] + LANE;
    const c = makeCar('sedan', x, y, 0); c.driver = { look: randomLook(0), isCop: false }; c.ai = { ni: 6, nj: 3, dir: 0, wp: [], lights: [], cruise: 0, mode: 'hold', panic: 0 }; cars.push(c); activeCars.push(c);
    const m = makeCar('sedan', x - 60, y, 0); m.parked = false; m.sleep = false; player.inCar = m; m.player = true; player.hidden = true; m.vx = 120; m.speed = 120;
    await new Promise(r => setTimeout(r, 700)); const res = __horns - h0; player.inCar = null; player.hidden = false; m.player = false; return { honks: res };
  });
  // D4: walk toward the suburb hangout: the crew spawns, stares, and opens fire after lingering close
  out.gangs = await p.evaluate(async () => {
    const H = HANGOUTS[1]; player.x = H.x + 800; player.y = H.y; cam.x = player.x; cam.y = player.y; peds.length = 0; H.members = []; H.cool = 0; populate(player.x, player.y);
    await new Promise(r => setTimeout(r, 500)); const spawned = H.members.length, spots = H.spots.length;
    const valid = H.members.every(q => !isWater(q.x, q.y) && !inBuilding(q.x, q.y, 4));
    const m = H.members[0]; player.x = m.x + 120; player.y = m.y; cam.x = player.x; cam.y = player.y;
    await new Promise(r => setTimeout(r, 1200)); const aggroEarly = H.members.some(q => q.aggro);
    await new Promise(r => setTimeout(r, 2500)); const aggroLate = H.members.every(q => q.aggro || q.dead);
    const other = HANGOUTS[0]; return { spawned, spots, valid, aggroAfter1s: aggroEarly, aggroAfter3_7s: aggroLate, harborSpots: (other.spots || hangoutSpots(other)).length };
  });
  await shot(p, 'p3b-gang');
  out.errors = errs; console.log(JSON.stringify(out, null, 1)); await b.close();
})();
