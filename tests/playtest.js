'use strict';
// Automated playtest: eight scripted scenarios driven through real key and mouse input, on simulated time (__pvAdvance), so a run
// repeats and does not depend on how busy the machine is. Each scenario writes tests/playtest-results/<id>.json (state before and
// after, checks, HUD picture check, console errors) and a screenshot.
// Usage (repo root, server up):  node tests/playtest.js [S1,S4,...] [--out folder]
// Exit code 1 on any failed check, console error, page error or unhandled rejection.
const fs = require('fs'), path = require('path');
const { open, SEEDED, CLEAN, MANUAL } = require('./lib');
const args = process.argv.slice(2), oi = args.indexOf('--out');
const OUT = path.resolve(__dirname, 'playtest-results', oi >= 0 ? args[oi + 1] : ''), only = args.find((a, i) => /^S\d/.test(a) && (oi < 0 || i !== oi + 1));
fs.mkdirSync(OUT, { recursive: true });
const probe = p => p.evaluate(() => __pvProbe()), adv = (p, ms) => p.evaluate(ms => { __pvAdvance(ms); return __pvProbe(); }, ms);
// setup shared by the scenarios, run inside the page
const HELP = `{ const H = window.PT = {};
  H.clearPeople = () => { peds.length = 0; }; H.noCops = () => { for (let i = peds.length - 1; i >= 0; i--) if (peds[i].isCop) peds.splice(i, 1); for (let i = cars.length - 1; i >= 0; i--) if (cars[i].isCop && !cars[i].player) cars.splice(i, 1); };
  H.at = (x, y) => { const f = player.inCar || player; f.x = x; f.y = y; player.x = x; player.y = y; cam.x = x; cam.y = y; };
  H.ped = (x, y, cop) => { const q = makePed(cop ? copLook(false) : randomLook(0), x, y, !!cop); q.state = 'idle'; q.timer = 99; peds.push(q); return q; };
  H.screen = o => [VW / 2 + (o.x - cam.x) * cam.zoom, VH / 2 + (o.y - cam.y) * cam.zoom];
  // is something really drawn there? compares pixels of the picture with a colour test; returns the share of matching pixels
  H.share = (x, y, w, h, f) => { const d = ctx.getImageData(Math.round(x * DPR), Math.round(y * DPR), Math.max(1, Math.round(w * DPR)), Math.max(1, Math.round(h * DPR))).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (f(d[i], d[i + 1], d[i + 2])) n++; return n / (d.length / 4); };
  // a lit star is flat white, or flat #7d7d7d on the dark beat of the flashing, inside a black outline; an unlit one lets the street show through
  H.stars = () => { const x0 = VW - 39, y = 22 + 78 + 70; let n = 0; for (let k = 0; k < 5; k++) { const x = x0 - k * 32, flat = v => H.share(x - 2, y - 2, 5, 5, (r, g, b) => Math.abs(r - v) < 4 && Math.abs(g - v) < 4 && Math.abs(b - v) < 4) > 0.9;
    if ((flat(255) || flat(125)) && H.share(x - 17, y - 17, 34, 34, (r, g, b) => r + g + b < 90) > 0.04) n++; } return n; };
  // the parts of the HUD, read from the picture itself
  H.hud = () => { const R = mmR(), c = 22 + R; return {
    minimap: H.share(c - R * 0.6, c - R * 0.6, R * 1.2, R * 1.2, (r, g, b) => r + g + b > 90) > 0.6,
    health: H.share(c - R - 9, c + 4, 14, R * 0.5, (r, g, b) => g > 110 && g > r + 40 && g > b + 40) > 0.05,
    money: H.share(VW - 130, 22 + 78 + 8, 110, 34, (r, g, b) => g > 170 && g > r + 40 && g > b + 40) > 0.08,
    weapon: H.share(VW - 210, 30, 180, 60, (r, g, b) => r > 215 && g > 215 && b > 215) > 0.02,
    stars: H.stars(), notices: notices.length ? H.share(VW / 2 - 60, 28, 120, 20, (r, g, b) => r > 200 && g > 200 && b > 200) > 0.02 : null }; };
}`;
// from one page's canvas to the checks: what the probe says and what the picture shows must agree
async function hudCheck(S) {
  const h = await S.p.evaluate(() => PT.hud()), q = await probe(S.p);
  S.ok('the minimap, health arc, money and weapon box are in the picture', h.minimap && (q.health < 25 || h.health) && h.money && h.weapon, h);
  S.ok('the picture shows as many stars as the probe says', h.stars === q.wanted, { drawn: h.stars, probe: q.wanted });
  if (h.notices !== null) S.ok('the notice on screen is drawn', h.notices);
}
async function key(p, code, ms) { await p.keyboard.down(code); await adv(p, ms); await p.keyboard.up(code); }
async function press(p, code) { await p.keyboard.press(code); await adv(p, 20); }
async function aimAt(p, js) { const s = await p.evaluate(js); await p.mouse.move(s[0], s[1]); }

const SC = {
  S1: ['Boot to free roam', async S => {
    const p = S.p, menu = await p.evaluate(() => Math.round(window.__tMenu)); // live loop: this one measures real time
    const t = await p.evaluate(() => new Promise(done => { const t0 = performance.now(), chk = () => playT ? requestAnimationFrame(() => done(performance.now() - t0)) : requestAnimationFrame(chk); document.querySelector('#nav [data-k="free"]').click(); chk(); }));
    await p.evaluate(() => { __pvAdvance(500); }); const q = await probe(p);
    S.data.timing = { menuReadyMs: menu, tapToPlayableMs: Math.round(t), toPlayableMs: Math.round(menu + t) };
    S.ok('the game reaches free roam', q.state === 'free' && q.health === 100 && !q.dead, { state: q.state });
    S.ok('playable within 3 s of machine time', menu + t < 3000, S.data.timing);
    S.ok('the city is populated', q.peds > 10 && q.cars > 50, { peds: q.peds, cars: q.cars });
  }],
  S2: ['Movement', async S => {
    const p = S.p; await S.free(); const a = await probe(p);
    let inside = 0, last = a; const dirs = {}, wall = {}, STEP = { KeyD: [1, 0], KeyS: [0, 1], KeyA: [-1, 0], KeyW: [0, -1] };
    for (const k of ['KeyD', 'KeyS', 'KeyA', 'KeyW']) {
      await p.keyboard.down(k); const s0 = await probe(p);
      for (let i = 0; i < 20; i++) { const q = await adv(p, 100); last = q; if (await p.evaluate(() => inBuilding(player.x, player.y, 0) || isWater(player.x, player.y))) inside++; }
      await p.keyboard.up(k); dirs[k] = Math.round(Math.hypot(last.x - s0.x, last.y - s0.y)); wall[k] = await p.evaluate(([x, y]) => { for (let d = 8; d <= 24; d += 2) if (inBuilding(player.x + x * d, player.y + y * d, 0)) return true; return false; }, STEP[k]);
    }
    const fast = Object.values(dirs); S.data.dirs = dirs; S.data.wall = wall;
    S.ok('two seconds of walking covers a plausible distance (96 units/s), or ends at the wall of a building', fast.every(d => d <= 200) && fast.filter(d => d > 120).length >= 3 && Object.keys(dirs).every(k => dirs[k] > 120 || wall[k]), { dirs, wall });
    S.ok('the player is never inside a building or in water', inside === 0, { samples: 80, inside });
    await adv(p, 400); const still = await probe(p), st2 = await adv(p, 500); S.ok('letting go stops the player', Math.hypot(st2.x - still.x, st2.y - still.y) < 3);
    await hudCheck(S);
  }],
  S3: ['Driving', async S => {
    const p = S.p; await S.free();
    await p.evaluate(() => { PT.clearPeople(); const x = XS[4] + 200, y = YS[5] + LANE; for (let i = cars.length - 1; i >= 0; i--) if (Math.abs(cars[i].y - y) < 70 && cars[i].x > x - 200 && cars[i].x < x + 1800) cars.splice(i, 1); const c = makeCar('hatch', x, y, 0, { parked: true }); c.temp = false; window.__c = c; PT.at(x - 10, y - 40); });
    await adv(p, 100); await press(p, 'KeyF'); let q; for (let i = 0; i < 40; i++) { q = await adv(p, 100); if (q.inCar && !q.action) break; }
    S.ok('F gets the player into the car', q.inCar && q.car.type === 'hatch', { action: q.action });
    const a = q; if (!q.inCar) return; await p.keyboard.down('KeyW'); let stuck = 0, top = 0, last = a;
    for (let i = 0; i < 30; i++) { q = await adv(p, 100); if (!q.inCar) break; if (i > 5 && Math.hypot(q.x - last.x, q.y - last.y) < 1) stuck++; top = Math.max(top, q.car.speed); last = q; }
    await p.keyboard.up('KeyW'); const d = Math.hypot(q.x - a.x, q.y - a.y);
    S.ok('three seconds of throttle moves the car', d > 300 && d < 2200, { distance: Math.round(d), top: Math.round(top) });
    S.ok('it never sticks to anything', stuck === 0 && !(await p.evaluate(() => inBuilding(player.x, player.y, 0))), { stuckSamples: stuck });
    // into a wall and out again
    const wall = await p.evaluate(() => { const c = player.inCar, b = buildings.find(b => b.w > 150 && b.h > 150 && !inBuilding(b.x + b.w / 2, b.y - 60, 20) && !isWater(b.x + b.w / 2, b.y - 60)); c.x = b.x + b.w / 2; c.y = b.y - 60; c.a = PI / 2; c.vx = c.vy = c.av = c.spin = 0; PT.at(c.x, c.y); return { x: c.x, y: c.y }; });
    await key(p, 'KeyW', 1200); const hit = await probe(p); await key(p, 'KeyS', 1500); q = await probe(p);
    S.ok('after driving into a wall the car can back out', q.inCar && Math.hypot(q.x - hit.x, q.y - hit.y) > 40, { wall, moved: Math.round(Math.hypot(q.x - hit.x, q.y - hit.y)) });
    await adv(p, 300); await hudCheck(S);
  }],
  S4: ['Combat', async S => {
    const p = S.p; await S.free(); S.data.weapons = {};
    for (let w = 0; w < 4; w++) {
      await p.evaluate(w => { PT.clearPeople(); clearWanted(); const x = XS[5] + PO, y = YS[6] + 200; PT.at(x, y); player.owned = [true, true, true, true]; player.ammo = WEAP.map(W => ({ mag: W.mag, res: W.mag })); player.cur = w; player.fireCool = 0; player.reloadT = 0; player.hp = 100; notices.length = 0; window.__q = PT.ped(x, y + 70); __q.hp = 100; }, w);
      const a = await adv(p, 30); await aimAt(p, () => PT.screen(__q)); await adv(p, 30); await aimAt(p, () => PT.screen(__q));
      await p.mouse.down(); await adv(p, 34); await p.mouse.up(); await adv(p, 60);
      const b = await probe(p), hp = await p.evaluate(() => __q.hp), used = a.ammo[w][0] - b.ammo[w][0]; S.data.weapons[w] = { used, hp: Math.round(hp) };
      S.ok(`gun ${w + 1}: a shot uses ammo and hurts the target`, used >= 1 && hp < 100, S.data.weapons[w]);
      // run it dry: the magazine refills from the reserve
      await p.evaluate(w => { PT.clearPeople(); player.ammo[w] = { mag: 1, res: WEAP[w].mag }; player.fireCool = 0; }, w); await p.mouse.down(); await adv(p, 50); await p.mouse.up(); const r = await adv(p, WEAPT[w]);
      S.ok(`gun ${w + 1}: an empty magazine reloads by itself`, r.ammo[w][0] > 1 && r.ammo[w][0] + r.ammo[w][1] <= (await p.evaluate(w => WEAP[w].mag, w)), r.ammo[w]);
    }
    await p.evaluate(() => { PT.clearPeople(); clearWanted(); player.cur = -1; const x = player.x, y = player.y; window.__q = PT.ped(x, y + 18); }); await adv(p, 30); await aimAt(p, () => PT.screen(__q)); await p.mouse.down(); await adv(p, 80); await p.mouse.up();
    S.ok('fists hurt the target too', await p.evaluate(() => __q.hp < 100)); await hudCheck(S);
  }],
  S5: ['Wanted level', async S => {
    const p = S.p; await S.free();
    await p.evaluate(() => { PT.clearPeople(); const x = XS[5] + PO, y = YS[6] + 200; PT.at(x, y); player.owned[0] = true; player.ammo[0] = { mag: 17, res: 34 }; player.cur = 0; PT.ped(x, y + 160, true); });
    await adv(p, 50); await p.mouse.move(512, 150); await adv(p, 20); await p.mouse.down(); await adv(p, 34); await p.mouse.up(); let q = await adv(p, 60); const first = q.wanted;
    S.ok('firing near a cop raises the wanted level', first >= 1, { wanted: first }); await adv(p, 200); await hudCheck(S); await S.shot('stars');
    q = await adv(p, 3000); S.ok('it does not drop at once', q.wanted >= 1, { after3s: q.wanted });
    // out of sight, doing nothing: it must not climb, and it must end
    await p.evaluate(() => { const g = openGround(XS[1] + PO, YS[11] + 200); PT.at(g.x, g.y); PT.noCops(); }); const seen = []; let end = null;
    for (let i = 0; i < 90 && end === null; i++) { q = await p.evaluate(() => { PT.noCops(); __pvAdvance(1000); return __pvProbe(); }); seen.push(q.wanted); if (q.wanted === 0) end = i + 1; }
    S.data.trace = seen.join(''); S.ok('out of sight it never rises and it ends', Math.max(...seen) <= first && end !== null, { secondsToClear: end });
    S.ok('ending it takes seconds, not an instant', end > 3, { end });
    // five stars at most, whatever the player does
    q = await p.evaluate(() => { for (let i = 0; i < 60; i++) crime('copkill'); __pvAdvance(100); return __pvProbe(); }); S.ok('the wanted level stops at five stars', q.wanted === 5, { wanted: q.wanted }); await hudCheck(S);
  }],
  S6: ['Story mission', async S => {
    const p = S.p; await MANUAL(p); await p.click('#nav [data-k="story"]'); await p.click('#panel [data-k="begin"]'); let q = await adv(p, 300);
    S.ok('Begin enters the story city with chapter 1 on offer', q.state === 'story' && q.offer === 0 && !q.mission, { offer: q.offer });
    await p.keyboard.down('KeyD'); for (let i = 0; i < 60; i++) { q = await adv(p, 100); if (q.overlay === 'cutscene') break; } await p.keyboard.up('KeyD');
    S.ok('walking into the marker starts the intro', q.overlay === 'cutscene'); await S.shot('intro');
    for (let i = 0; i < 40 && q.overlay === 'cutscene'; i++) { await p.keyboard.press('Space'); q = await adv(p, 100); }
    S.ok('the mission starts at its first playable step', q.mission && q.mission.index === 0 && q.mission.type === 'enterCar', q.mission); const s0 = q.mission ? q.mission.step : -1; await adv(p, 3800); await hudCheck(S); await S.shot('objective');
    await p.evaluate(() => { const g = openGround(LOC.garageMark.x - 700, LOC.garageMark.y); PT.at(g.x, g.y); const c = makeCar('hatch', player.x + 30, player.y - 40, 0, { parked: true }); c.temp = false; for (let i = cars.length - 1; i >= 0; i--) if (cars[i] !== c && hyp(cars[i].x - c.x, cars[i].y - c.y) < 90) cars.splice(i, 1); peds.splice(0, peds.length, ...peds.filter(p => p.npc)); });
    await adv(p, 60); await press(p, 'KeyF'); for (let i = 0; i < 50; i++) { q = await adv(p, 100); if (q.mission && q.mission.step > s0) break; }
    S.ok('getting a car advances the step', q.mission && q.mission.step === s0 + 1 && q.mission.type === 'goto', q.mission); const s1 = q.mission && q.mission.step;
    await p.evaluate(() => { player.armor = 0; playerDamage(900); }); q = await adv(p, 400); S.ok('being knocked out fails the mission', q.dead && !q.mission && !!q.failed, { failed: q.failed });
    await press(p, 'KeyR'); q = await adv(p, 300); S.ok('R retries at the step that was lost', q.mission && q.mission.step === s1 && !q.dead && q.health === 100, q.mission);
    q = await p.evaluate(() => { const f = player.inCar || player; if (!player.inCar) { const c = makeCar('hatch', f.x, f.y, 0); seatIn(c); } const c = player.inCar; c.x = LOC.garageMark.x; c.y = LOC.garageMark.y; c.vx = c.vy = 0; cam.x = c.x; cam.y = c.y; __pvAdvance(600); return __pvProbe(); });
    S.ok('delivering the car passes the chapter', !q.mission && await p.evaluate(() => !!STORY.save.done[0]), { money: q.money }); q = await adv(p, 5000); S.ok('the next chapter is offered', q.offer === 1, { offer: q.offer });
  }],
  S7: ['Pause and notes page', async S => {
    const p = S.p; await S.free(); await p.evaluate(() => { const c = makeCar('sedan', XS[4] + 200, YS[5] + LANE, 0); seatIn(c); PT.at(c.x, c.y); c.vx = 200; wanted = 2; heat = 4; spotted(); money = 432; });
    await adv(p, 700); const strip = q => { const o = Object.assign({}, q); delete o.state; delete o.overlay; delete o.frame; return JSON.stringify(o); };
    for (const [k, name] of [['Escape', 'notes'], ['KeyP', 'pause']]) {
      const a = await probe(p); await p.keyboard.press(k); const b = await adv(p, 3000);
      S.ok(`${name}: the simulation stops and nothing changes`, b.state === 'paused' && b.overlay === name && strip(a) === strip(b), { state: b.state, overlay: b.overlay });
      if (k === 'Escape') { S.ok('the notes page covers the game', await p.evaluate(() => { const e = document.elementFromPoint(500, 300); return !!e && !!e.closest('#desk') && document.title === 'Notes'; })); } await S.shot(name);
      await p.keyboard.press(k); const c = await probe(p); S.ok(`${name}: closing it gives back exactly the same state`, c.state === a.state && c.overlay === a.overlay && strip(a) === strip(c)); const d = await adv(p, 500); S.ok(`${name}: the game runs again`, d.time > c.time);
    }
    await hudCheck(S);
  }],
  S8: ['Save and load', async S => {
    const p = S.p; await S.free(); await p.evaluate(() => { money = 4321; player.owned[1] = true; player.ammo[1] = { mag: 11, res: 60 }; }); const a = await adv(p, 1500);
    await p.reload(); await p.waitForFunction(() => window.__tMenu > 0); await p.evaluate(HELP); await p.evaluate(() => { __pvAdvance(0); }); await p.click('#nav [data-k="continue"]'); const b = await adv(p, 300);
    S.ok('money survives a reload', a.money === 4321 && b.money === 4321, { before: a.money, after: b.money });
    S.ok('guns, ammo and place survive too', b.owned[1] && b.ammo[1][0] === 11 && b.ammo[1][1] === 60 && Math.hypot(a.x - b.x, a.y - b.y) < 40, { ammo: b.ammo[1] }); await hudCheck(S);
    await p.evaluate(() => { flushSave(); started = false; localStorage.setItem('pv.free', '{"money":"lots","owned":7'); }); await p.reload(); await p.waitForFunction(() => window.__tMenu > 0); const c = await p.evaluate(() => { __pvAdvance(0); startGame('free'); __pvAdvance(300); return __pvProbe(); });
    S.ok('a broken save falls back to a fresh start', c.state === 'free' && c.money === 250, { money: c.money });
  }],
};
const WEAPT = [1700, 2100, 2700, 2900]; // ms to finish a reload, a little over each gun's own time

async function run(id) {
  const [name, fn] = SC[id], checks = [], t0 = Date.now(), S = { data: {} };
  S.ok = (claim, pass, info) => { checks.push({ claim, pass: !!pass, info }); };
  const h = await open({ init: CLEAN + SEEDED + "addEventListener('unhandledrejection', e => console.error('unhandled rejection: ' + (e.reason && e.reason.stack || e.reason)));", wait: 200, offline: true }); S.p = h.p; let before = null, after = null;
  S.free = async () => { await MANUAL(h.p); await h.p.click('#nav [data-k="free"]'); before = await adv(h.p, 400); };
  S.shot = tag => h.p.screenshot({ path: path.join(OUT, `${id}${tag ? '-' + tag : ''}.jpg`), type: 'jpeg', quality: 60 });
  try { await h.p.evaluate(HELP); before = await probe(h.p); await fn(S); after = await probe(h.p); await S.shot(); } catch (e) { S.ok('the scenario runs to its end', false, String(e.stack || e).slice(0, 600)); try { after = await probe(h.p); await S.shot('error'); } catch (e2) { /* the page is gone */ } }
  const errors = h.errs.filter(e => !/net::ERR_FAILED/.test(e)); // the web font is blocked on purpose
  S.ok('no console error, page error or unhandled rejection', errors.length === 0, errors.length ? errors.slice(0, 5) : undefined); await h.b.close();
  const res = { id, name, pass: checks.every(c => c.pass), checks, data: S.data, before, after, errors, wallMs: Date.now() - t0 };
  fs.writeFileSync(path.join(OUT, id + '.json'), JSON.stringify(res, null, 1) + '\n'); return res;
}
(async () => {
  const ids = Object.keys(SC).filter(k => !only || only.split(',').includes(k)), res = [];
  if (ids.includes('S1')) res.push(await run('S1')); // alone: it measures real time
  const q = ids.filter(k => k !== 'S1'); await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) res.push(await run(q.shift())); }));
  res.sort((a, b) => a.id < b.id ? -1 : 1); let n = 0, bad = 0;
  for (const r of res) { console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.id} ${r.name}  (${r.wallMs} ms)`); for (const c of r.checks) { n++; if (!c.pass) { bad++; console.log(`      FAIL  ${c.claim}  ${JSON.stringify(c.info)}`); } } }
  console.log(`playtest: ${n - bad}/${n} checks passed, ${res.filter(r => r.pass).length}/${res.length} scenarios`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
