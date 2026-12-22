'use strict';
// End-to-end regression sweep: the eight flows of the feel/city/audio pass (Phase 7.5), runnable after any change.
// Usage (repo root, server up):  node tests/regression.js [label]
// Prints PASS/FAIL per flow with the values checked; screenshots go to shots/pass2/reg-<label>-<n>.png.
// Each flow opens a fresh page with clean storage, so flows do not depend on each other.
const { open, free, tp, shot } = require('./lib');
const label = process.argv[2] || 'run';
const CLEAN = "if (!sessionStorage.__clean) { localStorage.clear(); sessionStorage.__clean = 1; }";
const results = [];
const ok = (n, name, pass, info) => { results.push({ n, name, pass: !!pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${n}. ${name}  ${JSON.stringify(info)}`); };
const wait = (p, ms) => p.waitForTimeout(ms);
async function clickNav(p, k) { await p.click(`#nav button[data-k="${k}"]`); await wait(p, 300); }
// what the radio is playing: the phase-5 system exposes radioNow(); the baseline sequencer exposes SEQ.name
const NOW = () => (typeof radioNow === 'function' ? radioNow() : (SEQ.song ? SEQ.name : 'off'));

async function flow(n, name, fn) {
  const { b, p, errs } = await open({ init: CLEAN, wait: 600 });
  try { await p.evaluate(() => initAudio()); await p.waitForFunction(() => AUD.ready, null, { timeout: 10000 }); await fn(p); }
  catch (e) { ok(n, name, false, { error: String(e).slice(0, 300) }); }
  if (errs.length) ok(n, name + ' (page errors)', false, errs.slice(0, 3));
  await shot(p, `reg-${label}-${n}`).catch(() => {});
  await b.close();
}

(async () => {
  // 1. Title -> Story -> progress panel -> Begin -> walk to contact -> intro cutscene starts
  await flow(1, 'story: panel, Begin, walk to contact, intro cutscene', async p => {
    await clickNav(p, 'story');
    const panel = await p.evaluate(() => document.querySelectorAll('#panel ol.ch li').length);
    await p.click('#panel button[data-k="begin"]'); await wait(p, 1200);
    const st = await p.evaluate(() => ({ started, offer: STORY.offer }));
    await p.keyboard.down('KeyD'); let cut = false;
    for (let k = 0; k < 30 && !cut; k++) { await wait(p, 200); cut = await p.evaluate(() => !!STORY.cut); }
    await p.keyboard.up('KeyD');
    ok(1, 'story: panel, Begin, walk to contact, intro cutscene', panel === 8 && st.started && st.offer === 0 && cut, { chapters: panel, offer: st.offer, cutscene: cut });
  });

  // 2. Free roam -> hijack a car -> drive -> bail out above 40 -> car keeps rolling -> recover
  await flow(2, 'hijack, drive, bail out, car rolls on, recover', async p => {
    await clickNav(p, 'free'); await wait(p, 800);
    const setup = await p.evaluate(() => {
      const x = XS[5] + 300, y = YS[5] + LANE; player.x = x; player.y = y - 60; cam.x = x; cam.y = y;
      const c = makeCar('sedan', x, y, 0); c.driver = { look: randomLook(0), isCop: false }; c.ai = { ni: 5, nj: 5, dir: 0, wp: [], lights: [], cruise: 0, mode: 'hold', panic: 0 };
      for (let k = cars.length - 1; k >= 0; k--) { const o = cars[k]; if (o !== c && o.x > x - 40 && o.x < x + 1400 && Math.abs(o.y - y) < 60) { cars.splice(k, 1); const ai = activeCars.indexOf(o); if (ai >= 0) activeCars.splice(ai, 1); } } // clear the lane ahead
      const d = l2w(c, doorLocal(c).x, doorLocal(c).y); player.x = d.x; player.y = d.y - 4; window.__c = c; return c.id;
    });
    await wait(p, 200); await p.keyboard.press('KeyF');
    let inCar = false; for (let k = 0; k < 30 && !inCar; k++) { await wait(p, 200); inCar = await p.evaluate(() => player.inCar === window.__c); }
    const hijacked = await p.evaluate(() => !window.__c.driver);
    await p.keyboard.down('KeyW'); await wait(p, 2200);
    const sp = await p.evaluate(() => Math.abs(window.__c.speed));
    await p.keyboard.up('KeyW'); await p.keyboard.press('KeyF'); await wait(p, 120);
    const bail = await p.evaluate(() => !!(player.seq && player.seq.type === 'bail'));
    await wait(p, 400); const rolling = await p.evaluate(() => Math.abs(window.__c.speed));
    let recovered = false; for (let k = 0; k < 20 && !recovered; k++) { await wait(p, 150); recovered = await p.evaluate(() => !player.seq && !player.inCar && !player.dead); }
    ok(2, 'hijack, drive, bail out, car rolls on, recover', setup && inCar && hijacked && sp > 40 && bail && rolling > 25 && recovered, { inCar, hijacked, speedBeforeBail: Math.round(sp), bail, carSpeed04s: Math.round(rolling), recovered });
  });

  // 3. Free roam -> punch a ped -> cash pickup -> gun store prompt -> buy a gun -> equip it
  await flow(3, 'punch a ped, pick up cash, buy and equip a gun', async p => {
    await clickNav(p, 'free'); await wait(p, 800);
    await p.evaluate(() => { const x = XS[5] + PO, y = YS[6] + 40; player.x = x; player.y = y; cam.x = x; cam.y = y; peds.length = 0;
      const q = makePed(randomLook(0), x + 18, y, false); q.hp = 26; q.state = 'idle'; q.timer = 99; peds.push(q); window.__q = q; });
    await wait(p, 300);
    let dead = false; const m0 = await p.evaluate(() => money);
    for (let k = 0; k < 12 && !dead; k++) {
      const s = await p.evaluate(() => { const q = window.__q; return [VW / 2 + (q.x - cam.x) * cam.zoom, VH / 2 + (q.y - cam.y) * cam.zoom]; });
      await p.mouse.move(s[0], s[1]); await p.mouse.down(); await wait(p, 60); await p.mouse.up(); await wait(p, 380);
      dead = await p.evaluate(() => window.__q.dead || window.__q.hp <= 0);
      await p.evaluate(() => { const q = window.__q; if (!q.dead && hyp(q.x - player.x, q.y - player.y) > 20) { q.x = player.x + 18; q.y = player.y; q.state = 'idle'; q.timer = 99; } });
    }
    await p.evaluate(() => { const c = pickups.find(k => k.type === 'cash'); if (c) { player.x = c.x; player.y = c.y; } }); // may already be collected
    await wait(p, 400); const m1 = await p.evaluate(() => money), cash = m1 - m0;
    await p.evaluate(() => { money = 1000; const s = GUNSTORES[0]; player.x = s.x + s.nx * 10; player.y = s.y + s.ny * 10; cam.x = player.x; cam.y = player.y; });
    await wait(p, 400); const prompt = await p.evaluate(() => !!nearStore() && !!shopPromptRect);
    await p.keyboard.press('KeyF'); await wait(p, 300);
    const open1 = await p.evaluate(() => shop.open);
    const bt = await p.evaluate(() => shop.btns.find(q => q.act === 'gun' && q.k === 0));
    if (bt) await p.mouse.click(bt.x + bt.w / 2, bt.y + bt.h / 2); await wait(p, 300);
    const bought = await p.evaluate(() => ({ owned: player.owned[0], cur: player.cur, money }));
    await p.keyboard.press('Escape'); await wait(p, 200);
    ok(3, 'punch a ped, pick up cash, buy and equip a gun', dead && cash > 0 && prompt && open1 && bought.owned && bought.cur === 0 && bought.money === 600, { pedDown: dead, cashPickedUp: cash, prompt, shopOpen: open1, bought });
  });

  // 4. Tap minimap -> full map (paused, centred on player) -> set waypoint -> close -> waypoint on minimap and arrow
  await flow(4, 'full map: pause, centre, waypoint, close', async p => {
    await clickNav(p, 'free'); await wait(p, 800);
    const mm = await p.evaluate(() => { const R = mmR(); return [22 + R, 22 + R]; });
    await p.mouse.click(mm[0], mm[1]); await wait(p, 400);
    const st = await p.evaluate(() => ({ open: fmap.open, gt: gameTime, dx: Math.round(fmap.vx - player.x), dy: Math.round(fmap.vy - player.y) }));
    await wait(p, 400); const paused = await p.evaluate(g => gameTime === g, st.gt);
    await p.mouse.click(700, 300); await wait(p, 300);
    const wp = await p.evaluate(() => WAYPOINT && { x: Math.round(WAYPOINT.x), y: Math.round(WAYPOINT.y) });
    await p.keyboard.press('Escape'); await wait(p, 400);
    const after = await p.evaluate(() => ({ open: fmap.open, wp: !!WAYPOINT }));
    ok(4, 'full map: pause, centre, waypoint, close', st.open && paused && Math.abs(st.dx) < 400 && Math.abs(st.dy) < 400 && wp && !after.open && after.wp, { open: st.open, paused, offsetFromPlayer: [st.dx, st.dy], waypoint: wp, closedKeepsWaypoint: after });
  });

  // 5. Weapon wheel fists <-> gun, reload, drive-by fire from a car
  await flow(5, 'weapon wheel, reload, drive-by', async p => {
    await clickNav(p, 'free'); await wait(p, 800);
    await p.evaluate(() => { player.owned[0] = true; player.ammo[0] = { mag: 17, res: 34 }; });
    await p.keyboard.press('Digit1'); await wait(p, 150); const c1 = await p.evaluate(() => player.cur);
    await p.keyboard.press('Backquote'); await wait(p, 150); const c2 = await p.evaluate(() => player.cur);
    await p.keyboard.down('Tab'); await wait(p, 250); const wheelOpen = await p.evaluate(() => wheel.open); await p.keyboard.up('Tab'); await wait(p, 150);
    await p.keyboard.press('Digit1'); await wait(p, 400); // selectWeapon adds a 0.25 s draw delay
    for (let k = 0; k < 3; k++) { await p.mouse.click(700, 300); await wait(p, 200); }
    const mag = await p.evaluate(() => player.ammo[0].mag);
    await p.keyboard.press('KeyR'); await wait(p, 150); const rl = await p.evaluate(() => player.reloadT > 0);
    await wait(p, 1500); const full = await p.evaluate(() => player.ammo[0].mag);
    await p.evaluate(() => { const c = makeCar('sedan', player.x + 30, player.y, 0); c.parked = false; c.sleep = false; player.inCar = c; c.player = true; player.hidden = true; });
    await wait(p, 400); const m0 = await p.evaluate(() => player.ammo[0].mag);
    await p.mouse.click(800, 200); await wait(p, 250); const m1 = await p.evaluate(() => player.ammo[0].mag);
    ok(5, 'weapon wheel, reload, drive-by', c1 === 0 && c2 === -1 && wheelOpen && mag === 14 && rl && full === 17 && m1 === m0 - 1, { glock: c1, fists: c2, wheelOpen, magAfter3: mag, reloading: rl, magAfterReload: full, driveBy: [m0, m1] });
  });

  // 6. Radio OFF -> station 1 -> 2 -> 3 -> OFF; stars in a car switch to the pursuit track; clearing them resumes
  await flow(6, 'radio stations, pursuit track and resume', async p => {
    await clickNav(p, 'free'); await wait(p, 800);
    await p.evaluate(() => { const c = makeCar('sedan', player.x + 30, player.y, 0); c.parked = false; c.sleep = false; player.inCar = c; c.player = true; player.hidden = true; });
    await wait(p, 800);
    const seq = [await p.evaluate(NOW)];
    const nSt = await p.evaluate(() => (typeof STATIONS !== 'undefined' ? STATIONS.length : 0));
    for (let k = 0; k <= nSt; k++) { await p.keyboard.press('KeyQ'); await wait(p, 900); seq.push(await p.evaluate(NOW)); }
    // leave it on station 1 for the pursuit test
    while ((await p.evaluate(() => AUD.station)) !== 0) { await p.keyboard.press('KeyQ'); await wait(p, 300); }
    await wait(p, 900); const before = await p.evaluate(NOW);
    await p.evaluate(() => { heat = 1; wanted = 1; spotted(); }); await wait(p, 1800); const chase = await p.evaluate(NOW);
    await p.evaluate(() => clearWanted()); await wait(p, 2000); const resumed = await p.evaluate(NOW);
    const offs = seq.filter(s => s === 'off').length, distinct = new Set(seq.filter(s => s !== 'off')).size;
    ok(6, 'radio stations, pursuit track and resume', nSt >= 3 && distinct >= 3 && offs >= 1 && /heat/i.test(chase) && resumed === before, { stations: nSt, sequence: seq, before, chase, resumed });
  });

  // 7. Pause -> Settings -> volume sliders change every bus
  await flow(7, 'settings volume sliders drive the buses', async p => {
    await clickNav(p, 'free'); await wait(p, 800);
    await p.keyboard.press('KeyP'); await wait(p, 300); await clickNav(p, 'settings'); // P pauses; Esc became the teacher screen in the classroom pass
    const set = async (k, v) => p.evaluate(([k, v]) => { const el = document.getElementById('s-' + k); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, [k, v]);
    await set('master', 0.5); await set('sfx', 0.3); await set('music', 0.2); await set('amb', 0.4);
    await p.click('#nav button[data-k="resume"]'); await wait(p, 900);
    const g = await p.evaluate(() => { const B = AUD.bus; const r = x => Math.round(x * 100) / 100; return { master: r(B.master.gain.value), sfx: r(B.sfx.gain.value), music: r(B.music.gain.value), amb: r(B.amb.gain.value), saved: JSON.parse(localStorage.getItem('pv.settings')) }; });
    const near = (a, b) => Math.abs(a - b) < 0.06;
    ok(7, 'settings volume sliders drive the buses', near(g.master, 0.5) && near(g.sfx, 0.3) && g.music <= 0.2 + 0.01 && near(g.amb, 0.4) && g.saved.master === 0.5, g);
  });

  // 8. Reload the page -> pv.settings, pv.story and pv.free survive
  await flow(8, 'saves survive a reload', async p => {
    await p.evaluate(() => { SET.music = 0.33; saveSettings(); const s = STORY.load(); s.done[0] = true; STORY.store(); });
    await clickNav(p, 'free'); await wait(p, 800);
    await p.evaluate(() => { money = 777; player.owned[1] = true; player.ammo[1] = { mag: 12, res: 30 }; });
    await wait(p, 3300);
    await p.reload(); await p.waitForFunction(() => window.__tMenu > 0); await wait(p, 500);
    const r = await p.evaluate(() => { const set = SET.music, story = STORY.load().done[0]; startGame('free'); return { music: set, storyDone0: story, money, owned1: player.owned[1], ammo1: player.ammo[1] }; });
    ok(8, 'saves survive a reload', r.music === 0.33 && r.storyDone0 === true && r.money === 777 && r.owned1 && r.ammo1.mag === 12 && r.ammo1.res === 30, r);
  });

  const fails = results.filter(r => !r.pass);
  console.log(`\n${results.length - fails.length}/${results.length} checks passed (${label})`);
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
