'use strict';
// One-hand touch scheme: every primary control under one thumb, in portrait and landscape, on phones and tablets.
// Usage (repo root, server up):  node tests/onehand.js [WxH]
const { suite, CLEAN } = require('./lib');
const T = suite('onehand');
const wait = (p, ms) => p.waitForTimeout(ms);
const REACH = 430; // px from the bottom corner of the thumb's side: a comfortable thumb arc on a phone, and a small part of a tablet
(async () => {
  const only = process.argv[2];
  await Promise.all([[390, 844], [844, 390], [768, 1024], [1024, 768]].filter(v => !only || only === v.join('x')).map(([w, h]) => {
    const phone = Math.min(w, h) < 600, tag = `${w}x${h}`;
    return T.page(tag, { touch: true, ctx: { viewport: { width: w, height: h }, hasTouch: true, isMobile: true } }, async (p, H) => {
      const cdp = await H.ctx.newCDPSession(p);
      const touch = (type, pts, at) => cdp.send('Input.dispatchTouchEvent', { type, ...(at ? { timestamp: at } : {}), touchPoints: pts.map(([x, y]) => ({ x, y, id: 1 })) });
      const tap = async (x, y) => { const t0 = Date.now() / 1000; await touch('touchStart', [[x, y]], t0); await wait(p, 40); await touch('touchEnd', [], t0 + 0.06); };
      // the finger's own times are set here (120 ms for the whole swipe), so a busy machine cannot turn it into a slow drag
      const flick = async (x, y, dy, reset) => { if (reset) { await reset(); await wait(p, 200); } const t0 = Date.now() / 1000; await touch('touchStart', [[x, y]], t0); for (let k = 1; k <= 3; k++) await touch('touchMove', [[x, y + dy * k / 3]], t0 + 0.035 * k); await touch('touchEnd', [], t0 + 0.12); };
      await p.evaluate(() => { startGame('free'); }); await wait(p, 300);
      T.ok(`${tag}: One-hand is the default only on phones`, await p.evaluate(() => oneHand()) === phone);
      await p.evaluate(() => { SET.scheme = 'one'; }); await wait(p, 100);
      const g = await p.evaluate(() => { const o = onePad(); return { pad: o, btns: touchButtons().map(b => [b.id, b.x, b.y, b.r]), vw: VW, vh: VH }; });
      const cx = g.pad.side < 0 ? 0 : w, far = (x, y) => Math.hypot(x - cx, y - h);
      T.ok(`${tag}: pad and buttons are on screen and within one thumb's reach`, g.pad.x >= 0 && g.pad.x + g.pad.w <= w && g.pad.y + g.pad.h <= h && g.pad.w <= 400 && far(g.pad.side < 0 ? g.pad.x + g.pad.w : g.pad.x, h) <= REACH && g.btns.every(b => far(b[1], b[2]) <= REACH && b[1] - b[3] >= 0 && b[1] + b[3] <= w && b[2] + b[3] <= h), g);
      T.ok(`${tag}: reload is there, and every button is at least 44 px`, g.btns.some(b => b[0] === 'reload') && g.btns.every(b => (b[3] + 6) * 2 >= 44), g.btns);
      const mx = g.pad.x + g.pad.w / 2, my = g.pad.y + g.pad.h * 0.6;
      // walk: drag right
      const x0 = await p.evaluate(() => { for (const c of cars) if (hyp(c.x - player.x, c.y - player.y) < 200) c.x = -9000; return player.x; });
      await touch('touchStart', [[mx, my]]); for (let k = 1; k < 6; k++) { await wait(p, 40); await touch('touchMove', [[mx + k * 12, my]]); } await wait(p, 400); await touch('touchEnd', []);
      T.ok(`${tag}: dragging walks`, await p.evaluate(() => player.x) > x0 + 15);
      // tap shoots with auto-aim at a threat that is off to the side
      const s = await p.evaluate(() => { player.x = XS[4]; player.y = YS[5] + 160; cam.x = player.x; cam.y = player.y; for (const q of cars) if (hyp(q.x - player.x, q.y - player.y) < 400) q.x = -9000; player.a = 0; player.vx = player.vy = 0; player.owned[0] = true; player.ammo[0] = { mag: 17, res: 34 }; player.cur = 0; player.fireCool = 0; peds.length = 0; const g = spawnGang(player.x, player.y + 110, 0, false); g.hp = 500; window.__g = g; return los(player.x, player.y, g.x, g.y); });
      await tap(mx, my); await wait(p, 200);
      const f = await p.evaluate(() => ({ mag: player.ammo[0].mag, a: player.a, hp: window.__g.hp, want: Math.atan2(__g.y - player.y, __g.x - player.x) }));
      T.ok(`${tag}: a tap fires with auto-aim`, s && f.mag < 17 && Math.abs(f.a - f.want) < 0.5 && f.hp < 500, { los: s, ...f });
      // reload button
      const rb = g.btns.find(b => b[0] === 'reload'); await wait(p, 300); await tap(rb[1], rb[2]); await wait(p, 100);
      T.ok(`${tag}: the reload button reloads`, await p.evaluate(() => player.reloadT > 0 || player.ammo[0].mag === 17));
      // swipe up enters, zones steer, swipe down brakes, swipe up leaves
      const beside = () => p.evaluate(() => { peds.length = 0; clearWanted(); const c = window.__c || makeCar('sedan', player.x, player.y + 34, 0, { parked: true }); window.__c = c; player.x = XS[4]; player.y = YS[5] + 160; c.x = player.x; c.y = player.y + 34; if (!activeCars.includes(c)) activeCars.push(c); cam.x = player.x; cam.y = player.y; for (const q of cars) if (q !== c && hyp(q.x - c.x, q.y - c.y) < 700) q.x = -9000; });
      await flick(mx, my, -90, beside); await wait(p, 1900);
      const in1 = await p.evaluate(() => ({ in: player.inCar === window.__c, seq: player.seq && player.seq.phase, d: Math.round(hyp(player.x - __c.x, player.y - __c.y)), dead: player.dead, store: !!nearStore() })); T.ok(`${tag}: swiping up gets in a car`, in1.in, in1);
      const hold = async (fx, dy = 0) => { await p.evaluate(() => { const c = window.__c; c.x = XS[4]; c.y = YS[5] + 160; c.a = Math.PI / 2; c.vx = c.vy = c.speed = c.av = 0; }); const x = g.pad.x + g.pad.w * fx; await touch('touchStart', [[x, my - 20]]); await wait(p, 60); if (dy) await touch('touchMove', [[x, my - 20 + dy]]); await wait(p, 300); const r = await p.evaluate(() => ({ thr: __c.thr, st: __c.steer, sp: __c.speed })); await touch('touchEnd', []); await wait(p, 100); return r; };
      const L = await hold(0.08), M = await hold(0.5), R = await hold(0.92), B = await hold(0.5, 70);
      T.ok(`${tag}: left and right zones steer, holding drives, pulling down brakes`, L.st < -0.15 && R.st > 0.15 && Math.abs(M.st) < 0.1 && M.thr > 0.5 && B.thr < 0, { L, M, R, B });
      await p.evaluate(() => { __c.vx = __c.vy = __c.speed = 0; }); await wait(p, 150); await flick(mx, my, -90); await wait(p, 1500);
      T.ok(`${tag}: swiping up gets out`, await p.evaluate(() => !player.inCar && !player.dead));
      // a slow device: the page is stuck for half a second in the middle of a swipe; it must still count as a swipe
      await p.evaluate(() => { keysPressed.KeyF = false; window.__sw = 0; const o = window.oneEnd; window.oneEnd = t => { o(t); if (keysPressed.KeyF) window.__sw++; }; window.oneEnd.old = o; });
      await touch('touchStart', [[mx, my]]); const stall = p.evaluate(() => { const t = performance.now(); while (performance.now() - t < 600); }); await wait(p, 30); touch('touchMove', [[mx, my - 90]]); await wait(p, 30); await touch('touchEnd', []); await stall; await wait(p, 100);
      T.ok(`${tag}: a swipe during a slow frame still counts`, await p.evaluate(() => { window.oneEnd = window.oneEnd.old; return window.__sw === 1; })); await wait(p, 1600);
      // the swipe itself walks a little: the car in reach when the thumb went down is the one that counts
      const edge = await p.evaluate(async () => { const w = t => new Promise(r => setTimeout(r, t)), c = window.__c; player.inCar = null; player.seq = null; c.player = false; c.vx = c.vy = c.speed = 0; c.a = 0; clearWanted(); player.x = XS[4]; player.y = YS[5] + 160; c.x = player.x; c.y = player.y + 40; if (!activeCars.includes(c)) activeCars.push(c); let d = 40; while (nearestEnterable() === c && d < 200) c.y = player.y + ++d; c.y = player.y + d - 2;
        const near = nearestEnterable() === c, o = onePad(), x = o.x + o.w / 2, y = o.y + o.h * 0.7, t = performance.now(); oneStart(77, x, y, t); player.y -= 30; TC.one.y = y - 90; TC.one.far = 90; const far = nearestEnterable() !== c; oneEnd(t + 330); await w(150); const got = !!player.seq && player.seq.c === c; await w(2200); return { near, far, got, in: player.inCar === c }; });
      T.ok(`${tag}: a swipe that walks out of reach still gets in the car it started at`, edge.near && edge.far && edge.got && edge.in, edge);
      await p.evaluate(() => { player.inCar = null; player.seq = null; __c.player = false; player.x = XS[4]; player.y = YS[5] + 160; });
      // two-stick scheme is still there
      await p.evaluate(() => { SET.scheme = 'two'; }); await touch('touchStart', [[w * 0.55, h * 0.9]]); await touch('touchMove', [[w * 0.55 + 30, h * 0.9]]); await wait(p, 80);
      T.ok(`${tag}: the two-stick scheme still works`, await p.evaluate(() => TC.aim.on)); await touch('touchEnd', []);
      if (phone && h > w) {
        const o = await p.evaluate(() => { SET.scheme = 'auto'; render(); const m = { x: 22, y: 22, w: mmR() * 2, h: mmR() * 2 }, L = [m, pauseRect(), deskRect(), hudWeapRect]; const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (hit(L[i], L[j])) return [i, j, L]; return null; });
        T.ok(`${tag}: minimap, pause, notes and weapon box do not overlap`, o === null, o);
      }
      await p.evaluate(() => { openPause(); setPanel('settings'); });
      T.ok(`${tag}: One-hand is in Settings`, await p.evaluate(() => !!document.querySelector('.seg[data-set="scheme"] button[data-v="one"]')));
    });
  }));
  T.done();
})();
