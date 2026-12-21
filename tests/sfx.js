'use strict';
// Phase 6 checks: variants rendered and rotated, footsteps by ground (D7), gun buffer statistics, wall scrape,
// coast bed level by distance from the shore, gulls and police chatter, the SFX pool under a burst.
// Usage: node tests/sfx.js
const { open, free } = require('./lib');
const wait = (p, ms) => p.waitForTimeout(ms);
(async () => {
  const { b, p, errs } = await open({ wait: 500, init: "if (!sessionStorage.__c) { localStorage.clear(); sessionStorage.__c = 1; }" });
  await p.mouse.click(5, 5); await p.evaluate(() => initAudio()); await p.waitForFunction(() => AUD.ready);
  const t0 = Date.now(); await p.waitForFunction(() => AUD.varN.thud === 2, null, { timeout: 30000 });
  const out = { variantsBuiltMs: Date.now() - t0 };
  await free(p); await wait(p, 400);
  // record what sfx() plays
  await p.evaluate(() => { window.__played = []; const o = sfx; window.sfx = function (n, x, y, q) { const r = o(n, x, y, q); window.__played.push([n, r ? (r.buffer === AUD.bank[n] ? 0 : Object.keys(AUD.bank).find(k => AUD.bank[k] === r.buffer)) : null]); return r; }; });
  out.variants = await p.evaluate(() => AUD.varN);
  out.bankKeys = await p.evaluate(() => Object.keys(AUD.bank).length);
  // rotation: 12 pistol shots never repeat the same rendering twice running
  out.rotation = await p.evaluate(() => { window.__played = []; for (let k = 0; k < 12; k++) SND.shot(0, player.x, player.y); const v = window.__played.filter(e => e[0] === 'gun0').map(e => e[1]); let rep = 0; for (let k = 1; k < v.length; k++) if (v[k] === v[k - 1]) rep++; return { seq: v.map(s => s === 0 ? 0 : +String(s).split('#')[1]), repeats: rep }; });
  // surfaces
  out.ground = await p.evaluate(() => {
    const pr = PIERS[0], ys = 400, grassB = blocks.find(bb => bb.g.some(i => i.t === 'grass' || i.t === 'lawn')), gi = grassB.g.find(i => i.t === 'grass' || i.t === 'lawn');
    const pts = { wood: [pr.x + pr.w * 0.3, pr.y + pr.h / 2], sand: [shoreX(ys) + beachW(ys) / 2, ys], grass: [gi.x + gi.w / 2, gi.y + gi.h / 2], concrete: [XS[3] + HR + 6, YS[3] + 200] };
    const r = {}; for (const k in pts) { window.__played = []; SND.step(pts[k][0], pts[k][1], false); r[k] = { at: pts[k].map(Math.round), ground: groundAt(pts[k][0], pts[k][1]), sound: window.__played.length ? window.__played[0][0] : null }; }
    return r;
  });
  // gun buffer statistics, per rendering: length, peak, RMS of the first 50 ms and of the tail after 150 ms,
  // zero crossings per ms in the first 30 ms (brightness), and how alike the variants are (correlation with variant 0)
  out.guns = await p.evaluate(() => {
    const st = (bf) => { const d = bf.getChannelData(0), sr = bf.sampleRate, n50 = Math.floor(sr * 0.05), n150 = Math.floor(sr * 0.15), n30 = Math.floor(sr * 0.03); let pk = 0, a = 0, t = 0, zc = 0;
      for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > pk) pk = v; if (i < n50) a += d[i] * d[i]; else if (i > n150) t += d[i] * d[i]; if (i && i < n30 && (d[i] > 0) !== (d[i - 1] > 0)) zc++; }
      return { len: +(d.length / sr).toFixed(2), peak: +pk.toFixed(2), rms50: +Math.sqrt(a / n50).toFixed(3), tailRms: +Math.sqrt(t / Math.max(1, d.length - n150)).toFixed(4), zcPerMs: +(zc / 30).toFixed(1) }; };
    const corr = (x, y) => { const a = x.getChannelData(0), c = y.getChannelData(0), n = Math.min(a.length, c.length); let s = 0, sa = 0, sc = 0; for (let i = 0; i < n; i++) { s += a[i] * c[i]; sa += a[i] * a[i]; sc += c[i] * c[i]; } return +(s / Math.sqrt(sa * sc)).toFixed(2); };
    const r = {}; for (const g of ['gun0', 'gun1', 'gun2', 'gun3', 'cop']) { const vs = [AUD.bank[g]]; for (let v = 1; v < (AUD.varN[g] || 1); v++) vs.push(AUD.bank[g + '#' + v]); r[g] = { v0: st(vs[0]), others: vs.slice(1).map(st), corrWithV0: vs.slice(1).map(x => corr(vs[0], x)) }; }
    return r;
  });
  // wall scrape: drive along a building wall
  out.scrape = await p.evaluate(async () => {
    const bd = buildings.find(q => q.w > 120 && q.h > 120); const c = makeCar('sedan', bd.x + 40, bd.y - 20, 0); c.parked = false; c.sleep = false; player.inCar = c; c.player = true; player.hidden = true;
    window.__played = []; for (let k = 0; k < 40; k++) { c.a = 0; c.vx = 380; c.vy = 160; await new Promise(r => setTimeout(r, 16)); }
    const n = window.__played.filter(e => e[0] === 'scrape').length; player.inCar = null; c.player = false; player.hidden = false; return { scrapes: n };
  });
  // coast bed: surf level on the beach, at the boardwalk, and inland
  out.surf = await p.evaluate(async () => { const r = {}; const y = 400;
    for (const [k, x] of [['beach', shoreX(y) + 60], ['road', roadX(y)], ['inland600', shoreX(y) + 600], ['downtown', XS[5]]]) { player.x = x; player.y = y; cam.x = x; cam.y = y; await new Promise(q => setTimeout(q, 2600)); r[k] = +AUD.L.surf.g.gain.value.toFixed(3); }
    return r; });
  // gulls near the water, chatter while wanted
  out.amb = await p.evaluate(async () => { const y = 400; player.x = shoreX(y) + 80; player.y = y; window.__played = []; for (let k = 0; k < 30; k++) { AUD.amb = 0; await new Promise(q => setTimeout(q, 40)); }
    const g = window.__played.filter(e => e[0] === 'gull').length; window.__played = []; heat = 9; wanted = 2; spotted(); AUD.chatT = 0; await new Promise(q => setTimeout(q, 200)); const ch = window.__played.filter(e => e[0] === 'chatter').length; clearWanted(); return { gullsOf30: g, chatter: ch }; });
  // burst within the pool cap
  out.burst = await p.evaluate(async () => { let pk = 0; const iv = setInterval(() => { pk = Math.max(pk, AUD.voices); }, 5); const x = player.x, y = player.y;
    for (let k = 0; k < 30; k++) { SND.shot(k % 4, x, y); SND.impact(k % 3 ? 'wall' : 'car', x + 40, y); SND.step(x, y, true); } for (let k = 0; k < 3; k++) SND.boom(x, y); pk = Math.max(pk, AUD.voices);
    await new Promise(r => setTimeout(r, 500)); clearInterval(iv); return { cap: Q.voices, maxSeen: pk }; });
  out.errors = errs; console.log(JSON.stringify(out, null, 1)); await b.close();
})();
