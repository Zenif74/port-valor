'use strict';
// Phase 3a pedestrian checks: staged reactions per threat, hands up at gunpoint, dodging a car on the sidewalk,
// bodies, recovery, building collision (D9) and separation. Live game loop, desktop Chromium.
// Usage: node tests/peds.js
const { open, free, shot } = require('./lib');
const wait = (p, ms) => p.waitForTimeout(ms);
(async () => {
  const { b, p, errs } = await open({ wait: 500, init: "if (!sessionStorage.__c) { localStorage.clear(); sessionStorage.__c = 1; }" });
  await free(p); const out = {};
  // a clean test street: downtown sidewalk, no traffic nearby
  const ring = (kind, n) => p.evaluate(([kind, n]) => {
    const x = XS[5] + PO, y = YS[6] + 260; player.x = x - 600; player.y = y; cam.x = x; cam.y = y; peds.length = 0; wanted = 0; heat = 0;
    window.__ring = [];
    for (let k = 0; k < n; k++) { const q = makePed(randomLook(0), x + (k % 2 ? 4 : -4), y - 40 - k * 30, false); q.state = 'idle'; q.timer = 99; q.bi = bIdx(XS, q.x); q.bj = bIdx(YS, q.y); peds.push(q); __ring.push(q); }
    window.__src = { x, y }; alertPeds(x, y, 650, false, kind); return __ring.map(q => q.state);
  }, [kind, n]);
  const tally = () => p.evaluate(() => { const t = {}; for (const q of __ring) t[q.state] = (t[q.state] || 0) + 1; return t; });
  for (const kind of ['shot', 'punch', 'boom', 'horn']) {
    const s0 = await ring(kind, 14); await wait(p, 120); const early = await tally(); await wait(p, 900); const t1 = await tally();
    out[kind] = { immediately: s0.filter(s => s === 'notice').length + '/14 notice', at120ms: early, at1s: t1 };
  }
  // reaction delay grows with distance
  await ring('shot', 14);
  out.delayNearFar = await p.evaluate(() => [__ring[0].timer, __ring[13].timer].map(v => +v.toFixed(2)));
  await shot(p, 'p3a-shot');
  // recovery: everyone back on the sidewalk loop within 20 s
  let back = 0; for (let k = 0; k < 20 && back < 14; k++) { await wait(p, 1000); back = await p.evaluate(() => __ring.filter(q => q.state === 'walk' || q.state === 'cross' || q.state === 'wait' || q.state === 'idle').length); }
  out.recovered = back + '/14 walking again within 20 s';
  // hands up at gunpoint (right mouse button), bolt when the aim moves off
  const hu = await p.evaluate(() => { const x = XS[5] + PO, y = YS[6] + 260; peds.length = 0; player.x = x; player.y = y + 150; cam.x = x; cam.y = y; player.owned[0] = true; player.cur = 0; player.ammo[0] = { mag: 17, res: 0 };
    const q = makePed(randomLook(0), x, y, false); q.state = 'idle'; q.timer = 99; peds.push(q); window.__q = q;
    const sx = VW / 2 + (q.x - cam.x) * cam.zoom, sy = VH / 2 + (q.y - cam.y) * cam.zoom; return [sx, sy]; });
  const qScreen = () => p.evaluate(() => [VW / 2 + (__q.x - cam.x) * cam.zoom, VH / 2 + (__q.y - cam.y) * cam.zoom]);
  await wait(p, 800); // let the camera settle on the player first
  let sp = await qScreen(); await p.mouse.move(sp[0], sp[1]); await p.mouse.down({ button: 'right' });
  for (let k = 0; k < 6; k++) { await wait(p, 100); sp = await qScreen(); await p.mouse.move(sp[0], sp[1]); } // keep the aim on them while the camera moves
  const huState = await p.evaluate(() => [__q.state, __q.pose]); await shot(p, 'p3a-handsup');
  await p.mouse.move(sp[0] + 400, sp[1] + 300); await wait(p, 700); const after = await p.evaluate(() => __q.state);
  await p.mouse.up({ button: 'right' });
  out.gunpoint = { aimed: huState, afterAimMoves: after };
  // car on the sidewalk: drive along it at a ped
  const dodge = await p.evaluate(() => { const x = XS[5] + HR + 11, y = YS[6] + 600; peds.length = 0;
    const q = makePed(randomLook(0), x, y - 260, false); q.state = 'idle'; q.timer = 99; peds.push(q); window.__q = q;
    const c = makeCar('sedan', x, y, -PI / 2); c.parked = false; c.sleep = false; player.inCar = c; c.player = true; player.hidden = true; c.vx = 0; c.vy = -260; window.__c = c; cam.x = x; cam.y = y - 130; return kerbZone(x, y); });
  await p.keyboard.down('KeyW'); let st = []; for (let k = 0; k < 8; k++) { await wait(p, 120); st.push(await p.evaluate(() => __q.state)); if (k === 3) await shot(p, 'p3a-dodge'); }
  await p.keyboard.up('KeyW');
  out.sidewalkCar = { zone: dodge, states: [...new Set(st)], pedHp: await p.evaluate(() => __q.hp), hit: await p.evaluate(() => __q.dead || __q.state === 'ragdoll') };
  await p.evaluate(() => { const c = player.inCar; player.inCar = null; player.hidden = false; c.player = false; player.x = c.x + 40; player.y = c.y; });
  // bodies: walkers passing a fresh body notice it
  const bd = await p.evaluate(() => { const x = XS[5] + PO, y = YS[6] + 300; peds.length = 0; const d = makePed(randomLook(0), x, y, false); d.dead = true; d.killed = true; d.hp = 0; d.state = 'dead'; peds.push(d);
    window.__w = []; for (let k = 0; k < 6; k++) { const q = makePed(randomLook(0), x + (k % 2 ? 3 : -3), y - 70 - k * 14, false); q.bi = bIdx(XS, q.x); q.bj = bIdx(YS, q.y); q.tc = 3; q.state = 'walk'; q.scanT = 0.05; peds.push(q); __w.push(q); }
    return true; });
  await wait(p, 1500);
  out.body = await p.evaluate(() => { const t = {}; for (const q of __w) t[q.state] = (t[q.state] || 0) + 1; return t; });
  // D9 + separation: 25 s of normal city life downtown; no live civilian inside a building, overlap pairs counted
  await p.evaluate(() => { const x = XS[5] + PO, y = YS[6] + 20; peds.length = 0; player.x = x; player.y = y; cam.x = x; cam.y = y; populate(x, y);
    window.__d9 = { inside: 0, samples: 0, overlap: 0, maxPeds: 0 };
    window.__d9iv = setInterval(() => { const S = __d9; for (const q of peds) { if (q.dead || q.isCop || q.npc || q.state === 'ragdoll') continue; S.samples++; if (inBuilding(q.x, q.y, -2)) S.inside++; }
      const L = peds.filter(q => !q.dead); S.maxPeds = Math.max(S.maxPeds, L.length); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (hyp(L[i].x - L[j].x, L[i].y - L[j].y) < 7) S.overlap++; }, 250); });
  await wait(p, 25000);
  out.city25s = await p.evaluate(() => { clearInterval(__d9iv); return __d9; });
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
