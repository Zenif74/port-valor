'use strict';
// Phase 1 handling acceptance numbers. Runs carPhys and steerInput (the player's real code path) at a fixed 1/60 s
// with no world collisions, plus a live 60 s traffic sample for the AI checks.
// Usage: node tests/handling.js            prints one JSON object
const { open, free } = require('./lib');
(async () => {
  const { b, p, errs } = await open({ wait: 500 });
  await free(p);
  const r = await p.evaluate(() => {
    const dt = 1 / 60, out = {};
    if (typeof steerInput !== 'function') window.steerInput = (c, ts, dt) => { c.steer = lerp(c.steer, ts, Math.min(1, dt * (ts ? 6 : 10))); }; // Phase 0 build
    const mk = (type, v) => { const c = makeCar(type, 0, 0, 0); c.parked = false; c.player = true; c.vx = v || 0; c.vy = 0; c.speed = v || 0; c.thr = 0; c.brk = 0; c.hb = false; c.steer = 0; c.av = 0; c.spin = 0; return c; };
    const run = (c, n, f) => { for (let i = 0; i < n; i++) { if (f) f(c, i * dt); carPhys(c, dt); } };
    const fin = c => [c.x, c.y, c.a, c.vx, c.vy, c.av, c.steer].every(Number.isFinite);
    // A. full throttle from rest: top speed (terminal), time to 90%, largest frame-to-frame change in acceleration
    for (const t of ['sedan', 'sport', 'van']) {
      const c = mk(t); let top = 0, prevV = 0, prevA = null, jerk = 0; const vs = [];
      run(c, 60 * 20, () => { c.thr = 1; });
      top = c.speed; const c2 = mk(t); let t90 = null;
      run(c2, 60 * 20, (k, tm) => { k.thr = 1; const a = (k.speed - prevV) / dt; if (prevA !== null && tm > 0.05) jerk = Math.max(jerk, Math.abs(a - prevA)); prevA = a; prevV = k.speed; if (t90 === null && k.speed >= 0.9 * top) t90 = tm; });
      // coast and brake from top speed
      const c3 = mk(t, top); let tCoast = null; run(c3, 60 * 10, (k, tm) => { if (tCoast === null && k.speed < top / 2) tCoast = tm; });
      const c4 = mk(t, top); let tBrake = null; run(c4, 60 * 5, (k, tm) => { k.brk = 1; if (tBrake === null && k.speed < 1) tBrake = tm; });
      out['accel_' + t] = { top: Math.round(top), typeMax: CT[t].max, t90: +(t90 || -1).toFixed(2), maxAccelStep: Math.round(jerk), halfSpeedCoastS: tCoast && +tCoast.toFixed(2), stopFromTopS: tBrake && +tBrake.toFixed(2) };
    }
    const top = out.accel_sedan.top;
    // B. at 60% speed, 1 s of full steer through the real input smoothing
    { const c = mk('sedan', 0.6 * top); const a0 = c.a; let slip = 0;
      run(c, 60, k => { k.thr = 0.55; steerInput(k, 1, dt); slip = Math.max(slip, Math.abs(k.lat) / Math.max(1, Math.abs(k.speed))); });
      out.sweep60 = { turnedDeg: Math.round((c.a - a0) * 180 / PI), maxSlipFrac: +slip.toFixed(2), speedAfter: Math.round(c.speed) }; }
    // low-speed turn: radius at 150 units/s
    { const c = mk('sedan', 150); run(c, 30, k => { k.thr = 0.3; steerInput(k, 1, dt); }); out.turn150 = { yawRate: +c.av.toFixed(2), radius: Math.round(Math.abs(c.speed / c.av)) }; }
    // C. recentre: hold full steer 1 s at 200, release, time until |steer| < 0.05
    { const c = mk('sedan', 200); run(c, 60, k => { k.thr = 0.5; steerInput(k, 1, dt); }); let t = null;
      run(c, 60, (k, tm) => { k.thr = 0.5; steerInput(k, 0, dt); if (t === null && Math.abs(k.steer) < 0.05) t = tm + dt; });
      out.recentre = { s: t && +t.toFixed(3), steerHeld: 1 }; }
    // D. handbrake drift at 70% speed, then countersteer; time from release until yaw < 0.6 rad/s and slip < 60 (and stays)
    { const c = mk('sedan', 0.7 * top); let peakSlipDeg = 0, peakYaw = 0;
      run(c, 36, k => { k.thr = 1; k.hb = true; steerInput(k, 1, dt); peakSlipDeg = Math.max(peakSlipDeg, Math.abs(Math.atan2(k.lat, Math.abs(k.speed))) * 180 / PI); peakYaw = Math.max(peakYaw, Math.abs(k.av)); });
      const yawAtRelease = c.av, latAtRelease = c.lat; let tRec = null;
      run(c, 60 * 3, (k, tm) => { k.hb = false; k.thr = 0.6; steerInput(k, tm < 0.35 ? -1 : 0, dt);
        peakSlipDeg = Math.max(peakSlipDeg, Math.abs(Math.atan2(k.lat, Math.abs(k.speed))) * 180 / PI);
        const okNow = Math.abs(k.av) < 0.6 && Math.abs(k.lat) < 60; if (okNow && tRec === null) tRec = tm; if (!okNow) tRec = null; });
      out.drift70 = { peakSlipDeg: Math.round(peakSlipDeg), peakYaw: +peakYaw.toFixed(2), yawAtRelease: +yawAtRelease.toFixed(2), latAtRelease: Math.round(latAtRelease), recoverS: tRec === null ? null : +tRec.toFixed(2), speedAfter: Math.round(c.speed) }; }
    // E. 60 s of random input: finite, moves when driven, no runaway
    { const c = mk('sedan'); let maxV = 0, moved = 0, lx = 0, ly = 0, s = 1;
      const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      run(c, 3600, (k, tm) => { if (Math.floor(tm * 60) % 30 === 0) { k.thr = rnd() < 0.7 ? 1 : rnd() < 0.5 ? -1 : 0; k.hb = rnd() < 0.15; k.brk = rnd() < 0.1 ? 1 : 0; k.ts = rnd() * 2 - 1; } steerInput(k, k.ts || 0, dt); maxV = Math.max(maxV, Math.hypot(k.vx, k.vy)); moved += Math.hypot(k.x - lx, k.y - ly); lx = k.x; ly = k.y; });
      out.random60 = { finite: fin(c), maxSpeed: Math.round(maxV), distance: Math.round(moved) }; }
    // F. head-on: player sedan at 70% into an AI sedan at 70%, both through carCar's impulse
    { const a = mk('sedan', 0.7 * top), q = mk('sedan', -0.7 * top); q.player = false; q.x = 60; a.x = 0; a.sleep = q.sleep = false;
      const keep = activeCars.slice(); activeCars.length = 0; activeCars.push(a, q); let maxAfter = 0, hit = false;
      for (let i = 0; i < 120; i++) { a.thr = 0; q.thr = 0; carPhys(a, dt); carPhys(q, dt); const v0 = a.vx; carCar(); if (Math.sign(a.vx) !== Math.sign(v0) || a.vx < 0) hit = true; if (hit) maxAfter = Math.max(maxAfter, Math.abs(a.vx), Math.abs(q.vx)); }
      activeCars.length = 0; for (const k of keep) activeCars.push(k);
      out.headOn = { approach: Math.round(0.7 * top), maxSpeedAfter: Math.round(maxAfter), finite: fin(a) && fin(q) }; }
    return out;
  });
  // G. AI traffic, live, 60 s around downtown: longest stall outside a red light, steering sign flips per s at cruise
  await p.evaluate(() => { const x = XS[5] + PO, y = YS[6] + 20; player.x = x; player.y = y; cam.x = x; cam.y = y; populate(x, y);
    const S = window.__ai = { stall: {}, worst: 0, flips: 0, cruiseT: 0, prev: new Map() };
    S.iv = setInterval(() => { const dt = 0.05;
      for (const c of activeCars) { if (!c.ai || !c.driver || c.parked || c.wreck || c.player) continue;
        const red = c.ai.lights.length && lightFor(c.ai.lights[0].vert) !== 'g';
        if (Math.abs(c.speed) < 5 && !red) { S.stall[c.id] = (S.stall[c.id] || 0) + dt; S.worst = Math.max(S.worst, S.stall[c.id]); } else S.stall[c.id] = 0;
        if (c.speed > 150) { const pv = S.prev.get(c); if (pv !== undefined && Math.sign(pv) !== Math.sign(c.steer) && Math.abs(c.steer) > 0.05 && Math.abs(pv) > 0.05) S.flips++; S.prev.set(c, c.steer); S.cruiseT += dt; } else S.prev.delete(c);
      } }, 50); });
  await p.waitForTimeout(+(process.env.AI_S || 60) * 1000);
  r.ai60 = await p.evaluate(() => { const S = window.__ai; clearInterval(S.iv); return { worstStallS: +S.worst.toFixed(1), flipsPerCruiseS: +(S.flips / Math.max(1, S.cruiseT)).toFixed(2), cruiseCarSeconds: Math.round(S.cruiseT) }; });
  r.errors = errs;
  console.log(JSON.stringify(r, null, 1));
  await b.close();
})();
