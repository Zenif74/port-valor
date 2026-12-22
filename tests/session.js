'use strict';
// P0 of the classroom pass: one-tap resume, checkpoints, instant retry, autosave and the teacher screen.
// Usage (repo root, server up):  node tests/session.js
const { suite, free, CLEAN } = require('./lib');
const T = suite('session');
const seed = o => `if (!sessionStorage.__clean) { localStorage.clear(); sessionStorage.__clean = 1; const s = ${JSON.stringify(o)}; for (const k in s) localStorage.setItem(k, JSON.stringify(s[k])); }`;
const get = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), k);
const wait = (p, ms) => p.waitForTimeout(ms);
const pick = r => Object.fromEntries(Object.entries(r).slice(0, 12));

(async () => {
  const groups = [
    () => T.page('resume', {}, async p => {
      T.ok('first run shows the mode menu, no Continue', await p.evaluate(() => !document.querySelector('[data-k="continue"]') && !!document.querySelector('[data-k="free"]')));
      await free(p);
      const at = await p.evaluate(() => { money = 1234; player.owned[1] = true; player.ammo[1] = { mag: 10, res: 20 }; player.x = XS[7] + PO; player.y = YS[3] + 200; return [player.x, player.y]; });
      await wait(p, 200); await p.reload(); await p.waitForSelector('#nav button');
      const nav = await p.evaluate(() => [...document.querySelectorAll('#nav button')].map(b => b.dataset.k));
      T.ok('with a save the first screen is Continue plus New game', nav.join() === 'continue,newgame', nav);
      const r = await p.evaluate(() => new Promise(res => { const t0 = performance.now(); document.querySelector('[data-k="continue"]').click(); const f0 = frameNo; const chk = () => started && !paused && frameNo >= f0 + 2 ? res({ ms: Math.round(performance.now() - t0), mode: gameMode, x: player.x, y: player.y, money, own: player.owned[1], res: player.ammo[1].res }) : requestAnimationFrame(chk); chk(); }));
      T.ok('Continue is playable within 2 s of the tap', r.ms < 2000, r.ms);
      T.ok('Continue restores free roam, place, cash and guns', r.mode === 'free' && Math.hypot(r.x - at[0], r.y - at[1]) < 40 && r.money === 1234 && r.own && r.res === 20, r);
    }),
    () => T.page('resume in car, bad spots', {}, async p => {
      await free(p);
      const a = await p.evaluate(() => { const c = makeCar('muscle', XS[6], YS[4] + 200, 1.57, { col: '#123456' }); c.player = true; player.inCar = c; player.hidden = true; flushSave(); return { x: c.x, y: c.y }; });
      await p.reload(); await p.waitForSelector('[data-k="continue"]'); await p.click('[data-k="continue"]'); await wait(p, 300);
      const r = await p.evaluate(() => ({ type: player.inCar && player.inCar.type, col: player.inCar && player.inCar.col, x: player.x, y: player.y }));
      T.ok('a player who left in a car resumes in that car', r.type === 'muscle' && r.col === '#123456' && Math.hypot(r.x - a.x, r.y - a.y) < 60, r);
      const bad = await p.evaluate(() => { const out = []; const b = buildings[40]; for (const pos of [{ x: b.x + b.w / 2, y: b.y + b.h / 2 }, { x: -99999, y: 5 }, { x: 'q', y: null }, 7]) { const s = STORE.get('pv.free'); s.pos = pos; STORE.set('pv.free', s); startGame('free', undefined, true); out.push(!inBuilding(player.x, player.y, 0) && !isWater(player.x, player.y) && isFinite(player.x)); } return out; });
      T.ok('a damaged or blocked saved place falls back to open ground', bad.every(Boolean), bad);
    }),
    () => T.page('new game', { init: seed({ 'pv.free': { money: 900, owned: [true, false, false, false], ammo: [[5, 5]] } }) }, async p => {
      await p.click('[data-k="newgame"]'); await wait(p, 150);
      const k = await p.evaluate(() => [...document.querySelectorAll('#nav button')].map(b => b.dataset.k));
      T.ok('New game opens the mode menu', k.includes('story') && k.includes('free') && k.includes('settings'), k);
      await p.click('#nav [data-k="free"]'); await wait(p, 150);
      T.ok('free roam asks before dropping a saved wallet', await p.evaluate(() => !started && !!document.querySelector('#panel [data-k="freefresh"]') && !!document.querySelector('#panel [data-k="freekeep"]')));
      await p.click('#panel [data-k="freefresh"]'); await wait(p, 300);
      T.ok('starting over gives a fresh wallet', await p.evaluate(() => started && money === 250 && !player.owned[0]));
    }),
    () => T.page('schema', { init: seed({ 'pv.free': { money: 640, owned: [true, false, false, false], ammo: [[5, 9], [0, 0], [0, 0], [0, 0]] }, 'pv.story': { done: [true, true], money: 1500, ammo: null, owned: [true, false, false, false] } }) }, async p => {
      await p.click('[data-k="continue"]'); await wait(p, 200);
      const r = await p.evaluate(() => ({ money, own: player.owned[0], res: player.ammo[0].res })); await p.evaluate(() => flushSave());
      const f = await get(p, 'pv.free');
      T.ok('a version 1 save loads and is written back as the current version', r.money === 640 && r.own && r.res === 9 && f.v >= 2 && !!f.pos, { r, v: f.v });
      const st = await p.evaluate(() => { STORY.load(); return { done: STORY.save.done, money: STORY.save.money, v: STORY.save.v, cur: SAVE_V }; });
      T.ok('version 1 story progress survives the migration', st.done[1] === true && st.money === 1500 && st.v === st.cur, st);
    }),
    () => T.page('autosave', {}, async p => {
      await free(p); await wait(p, 300);
      const t = async (name, act, chk) => { await p.evaluate(act); await wait(p, 900); const s = await get(p, 'pv.free'); T.ok('saved within a second of: ' + name, s && chk(s), s && { money: s.money, owned: s.owned, cur: s.pos && s.pos.cur }); };
      await t('money change', () => { money += 111; }, s => s.money === 361);
      await t('purchase', () => { money = 5000; buyGun(0); }, s => s.owned[0] === true && s.money === 4600);
      await t('weapon change', () => selectWeapon(-1), s => s.pos.cur === -1);
      await p.evaluate(() => { money = 777; window.dispatchEvent(new Event('pagehide')); });
      T.ok('pagehide saves at once', (await get(p, 'pv.free')).money === 777);
      T.ok('persistent storage was asked for exactly once', await p.evaluate(() => STORE.get('pv.persist', 0) === 1));
    }),
    () => T.page('storage blocked', { init: "Storage.prototype.setItem = function () { throw new Error('blocked'); }; Storage.prototype.getItem = function () { throw new Error('blocked'); };" }, async p => {
      await free(p);
      const r = await p.evaluate(async () => { const seen = []; const on = window.notify; money = 4321; flushSave(); money = 4322; flushSave(); await new Promise(r => setTimeout(r, 200)); const w = notices.filter(n => /save/i.test(n.t)).length; quitToTitle(); startGame('free'); return { warns: w, money, ok: STORE.ok }; });
      T.ok('with storage blocked the session keeps its progress in memory and warns once', r.money === 4322 && r.warns === 1 && r.ok === false, r);
    }),
    () => T.page('checkpoints', {}, async p => {
      await free(p);
      const r = await p.evaluate(async () => {
        const w = ms => new Promise(r => setTimeout(r, ms)); notices.length = 0; money += 340; await w(120); CHECK.t = CHECK.every - 0.1; const g = gameTime; await w(500);
        return { every: CHECK.every, toast: notices.map(n => n.t), t: CHECK.t, playing: started && !paused && gameTime > g, saved: STORE.get('pv.free').money };
      });
      T.ok('checkpoint interval is 2 to 3 minutes', r.every >= 120 && r.every <= 180, r.every);
      T.ok('checkpoint shows the toast, saves, and does not stop play', r.toast.includes('Checkpoint — $340 earned.') && r.t < 1 && r.playing && r.saved >= 590, r); // a bonus may add to it
      const q = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); CHECK.t = 50; openPause(); await w(400); const a = CHECK.t; closePause(); return a; });
      T.ok('paused time does not count', q === 50, q);
    }),
    () => T.page('retry, free roam', {}, async p => {
      await free(p); await p.evaluate(() => { money = 100; player.armor = 0; playerDamage(500); }); await wait(p, 120);
      const b = await p.evaluate(() => { const r = document.getElementById('again').getBoundingClientRect(); return { w: r.width, h: r.height, dead: player.dead }; });
      T.ok('a large Retry button shows on death', b.dead && b.w >= 140 && b.h >= 56, b);
      const ms = await p.evaluate(() => new Promise(res => { const t0 = performance.now(); document.getElementById('again').click(); const c = () => !player.dead && !paused ? res(performance.now() - t0) : requestAnimationFrame(c); c(); }));
      T.ok('tapping Retry restarts in under 1 s with no menu', ms < 1000 && await p.evaluate(() => !document.getElementById('ui').classList.contains('on') && !document.getElementById('prompt').classList.contains('on') && player.hp === 100), Math.round(ms));
      await wait(p, 100); T.ok('the button goes away', await p.evaluate(() => getComputedStyle(document.getElementById('again')).display === 'none'));
      await p.evaluate(() => { player.armor = 0; playerDamage(500); }); await wait(p, 120); await p.keyboard.press('KeyR'); await wait(p, 200);
      T.ok('R does the same', await p.evaluate(() => !player.dead && player.hp > 90));
    }),
    () => T.page('retry, mission', {}, async p => {
      await p.evaluate(() => { STORE.set('pv.story', { done: [true, true, true, true], money: 2000, owned: [true, true, false, true], ammo: [[17, 80], [30, 90], [0, 0], [8, 24]] }); startGame('story'); }); await wait(p, 200);
      await p.evaluate(() => { STORY.startMission(4, false); player.x = LOC.vanStart.x; player.y = LOC.vanStart.y + 100; }); await wait(p, 1100);
      const a = await p.evaluate(() => ({ i: STORY.M && STORY.M.i, cur: STORE.get('pv.story').cur }));
      T.ok('reaching a mission step saves it', a.i === 1 && a.cur && a.cur.idx === 4 && a.cur.step === 1, a);
      await p.evaluate(() => STORY.fail('The van made it to the docks.')); await wait(p, 100);
      const t = await p.evaluate(() => new Promise(res => { const t0 = performance.now(); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', key: 'r' })); const c = () => STORY.M ? res({ ms: Math.round(performance.now() - t0), idx: STORY.M.idx, i: STORY.M.i, step: STORY.M.s.t, menu: paused }) : performance.now() - t0 > 3000 ? res({ ms: 9999 }) : requestAnimationFrame(c); c(); }));
      T.ok('after a failed mission R restarts the same step in under 1 s', t.ms < 1000 && t.idx === 4 && t.i === 1 && t.step === 'chase' && !t.menu, t);
      await p.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyR' })); flushSave(); }); await p.reload(); await p.waitForSelector('[data-k="continue"]'); await p.click('[data-k="continue"]'); await wait(p, 400);
      const c = await p.evaluate(() => ({ mode: gameMode, idx: STORY.M && STORY.M.idx, i: STORY.M && STORY.M.i, cut: !!STORY.cut }));
      T.ok('Continue after leaving mid-mission is back on the same step', c.mode === 'story' && c.idx === 4 && c.i === 1 && !c.cut, c);
      await p.evaluate(() => STORY.fail('x')); await wait(p, 4200);
      T.ok('ignoring the button still brings up the old retry prompt', await p.evaluate(() => document.getElementById('prompt').classList.contains('on')));
    }),
    () => T.page('mission checkpoints', {}, async p => {
      await p.evaluate(() => { STORE.set('pv.story', { done: [], money: 2000, owned: [true, true, true, true], ammo: [[17, 80], [30, 90], [30, 30], [8, 24]] }); startGame('story'); }); await wait(p, 100);
      // every step of every mission must be resumable without an exception, with the things that step needs in place
      const bad = await p.evaluate(async () => {
        const out = []; const f2 = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        for (let m = 0; m < MISSIONS.length; m++) for (let k = 0; k < MISSIONS[m].steps.length; k++) {
          const s = MISSIONS[m].steps[k]; if (STEP[s.t].instant || s.t === 'cut') continue;
          try {
            player.hp = 1e5; STORY.retry(m, { idx: m, step: k, x: SPAWN.x, y: SPAWN.y, a: 0, car: null, drop: { x: SPAWN.x + 300, y: SPAWN.y }, stars: s.t === 'lose' ? 2 : 0 }); await f2();
            const M = STORY.M; if (!M || M.i !== k) { out.push([MISSIONS[m].id, k, s.t, M ? M.i : 'gone', wanted]); continue; }
            if (s.car && s.car !== 'any' && !M.cars[s.car] && s.t !== 'chase') out.push([MISSIONS[m].id, k, 'no car ' + s.car]);
            if (s.t === 'chase' && !(s.c && 0) && !M.s.c.driver) out.push([MISSIONS[m].id, k, 'no driver']);
          } catch (e) { out.push([MISSIONS[m].id, k, String(e)]); }
          STORY.cleanup(); STORY.M = null; STORY.cut = null; clearWanted();
        }
        return out;
      });
      T.ok('every mission step can be resumed', bad.length === 0, bad);
    }),
    () => T.page('teacher screen', {}, async p => {
      await free(p);
      const snap = () => p.evaluate(() => ({ g: gameTime, x: player.x, y: player.y, hp: player.hp, money, wanted, shop: shop.open, map: fmap.open, paused, ui: document.getElementById('ui').classList.contains('on'), cars: cars.map(c => c.x + c.y).reduce((a, b) => a + b, 0), peds: peds.map(c => c.x + c.y).reduce((a, b) => a + b, 0) }));
      const covered = () => p.evaluate(() => { const d = document.getElementById('desk'), r = d.getBoundingClientRect(), top = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return getComputedStyle(d).display !== 'none' && r.width >= innerWidth && r.height >= innerHeight && d.contains(top) && !/valor|wanted|mission|\$/i.test(d.innerText) && !/valor/i.test(document.title); });
      for (const [name, prep, un] of [['playing', () => {}, () => {}], ['pause menu', () => openPause(), () => closePause()], ['gun store', () => openShop(GUNSTORES[0]), () => closeShop()], ['full map', () => openMap(), () => closeMap()]]) {
        await p.evaluate(prep); await wait(p, 150);
        await p.keyboard.press('Shift+Backquote'); const a = await snap(); const c = await covered(); await wait(p, 400); const b = await snap();
        T.ok(`~ hides everything and freezes the world (${name})`, c && JSON.stringify(a) === JSON.stringify(b), c);
        const back = await p.evaluate(() => { document.getElementById('deskX').click(); return { g: gameTime, shop: shop.open, map: fmap.open, paused, ui: document.getElementById('ui').classList.contains('on'), hid: getComputedStyle(document.getElementById('desk')).display, title: document.title }; });
        T.ok(`closing it returns to the exact prior state (${name})`, back.g === a.g && back.shop === a.shop && back.map === a.map && back.paused === a.paused && back.ui === a.ui && back.hid === 'none' && /Valor/.test(back.title), back);
        await p.evaluate(un); await wait(p, 80);
      }
      await p.keyboard.press('Escape'); await wait(p, 60); T.ok('Esc during play shows the notes, not the pause menu', await covered() && await p.evaluate(() => !paused));
      await p.keyboard.press('Escape'); await wait(p, 200); T.ok('Esc again returns to play', !(await covered()) && await p.evaluate(() => !paused));
      await p.keyboard.press('Backquote'); await wait(p, 100); T.ok('plain backquote still picks fists', !(await covered()));
      await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); const g = await snap(); await wait(p, 300); const h = await snap();
      T.ok('hiding the tab shows the notes, not the pause menu', await covered() && !g.paused && g.g === h.g);
      await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => false, configurable: true }); document.getElementById('deskX').click(); });
      const btn = await p.evaluate(() => { const r = deskRect(); return [r.x + r.w / 2, r.y + r.h / 2, r.w, r.h]; });
      await p.mouse.click(btn[0], btn[1]); await wait(p, 150); T.ok('the on-screen page button opens it too', btn[2] >= 40 && await covered(), btn);
    }),
    () => T.page('discreet', {}, async p => {
      await p.evaluate(() => { SET.discreet = true; }); await free(p);
      const r = await p.evaluate(async () => {
        const seen = []; const o = window.outlined; const f = ctx.fillText; ctx.fillText = function (t) { seen.push(String(t)); return f.apply(this, arguments); }; money = 98765; moneyShown = 98765; notify('Hello'); wanted = 3; heat = 9; spotted();
        await new Promise(r => setTimeout(r, 300)); ctx.fillText = f; const px = sat(); SET.discreet = false; await new Promise(r => setTimeout(r, 100)); const px2 = sat(); SET.discreet = true;
        function sat() { render(); let s = 0; const d = ctx.getImageData(0, 0, cv.width, cv.height).data; for (let i = 0; i < d.length; i += 400) s += Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]); return s / (d.length / 400); }
        return { hud: seen.filter(t => /98,765|98765|Hello/.test(t)), px, px2 };
      });
      T.ok('discreet mode hides the HUD', r.hud.length === 0, r.hud);
      T.ok('discreet mode mutes the colours', r.px < r.px2 * 0.75, [r.px, r.px2]);
      T.ok('Discreet is in Settings', await p.evaluate(() => { openPause(); setPanel('settings'); return !!document.querySelector('.seg[data-set="discreet"]'); }));
    }),
  ];
  const only = process.argv[2]; // optional group filter: node tests/session.js teacher
  for (let i = 0; i < groups.length; i += 5) await Promise.all(groups.slice(i, i + 5).filter(g => !only || g.toString().includes(only)).map(g => g()));
  T.done();
})();
