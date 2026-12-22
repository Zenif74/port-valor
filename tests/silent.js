'use strict';
// Silent-first audio: no AudioContext until the player turns sound on, and a visual sign for every sound that matters.
// Usage (repo root, server up):  node tests/silent.js [group]
const { suite, CLEAN } = require('./lib');
const T = suite('silent');
const COUNT = "window.__ac = 0; for (const k of ['AudioContext', 'webkitAudioContext', 'OfflineAudioContext', 'webkitOfflineAudioContext']) if (window[k]) window[k] = new Proxy(window[k], { construct(t, a) { window.__ac++; return new t(...a); } }); const _A = window.Audio; window.Audio = function (...a) { window.__ac++; return new _A(...a); };";
const wait = (p, ms) => p.waitForTimeout(ms);
const only = process.argv[2];
const groups = {
  muted: () => T.page('muted run', { init: CLEAN + COUNT }, async p => {
    const media = []; p.on('request', r => { if (/assets\/audio/.test(r.url())) media.push(r.url()); });
    await p.click('#nav [data-k="free"]'); await wait(p, 400);
    const r = await p.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms));
      const c = makeCar('sedan', player.x + 30, player.y + 60, 0); seatIn(c); keys.KeyW = true; await w(500); keys.KeyW = false; startExit(); await w(1500);
      player.owned[0] = true; player.ammo[0] = { mag: 17, res: 50 }; selectWeapon(0); mouse.clicked = true; await w(200); wanted = 3; heat = 9; spotted(); SND.boom(player.x, player.y); await w(500);
      openPause(); await w(100); closePause(); playerDamage(900); await w(300); retryNow(); await w(200); quitToTitle(); await w(200);
      return { ctx: window.__ac, AC: AC === null || AC === undefined, sound: SET.sound };
    });
    T.ok('a whole muted session creates no AudioContext and loads no audio', r.ctx === 0 && r.AC && r.sound === false && media.length === 0, { ...r, media: media.length });
  }),
  toggle: () => T.page('toggle', { init: CLEAN + COUNT }, async p => {
    T.ok('the first screen offers "Sound on" once', await p.evaluate(() => { const b = document.getElementById('snd'); return !!b && getComputedStyle(b).display !== 'none' && /sound on/i.test(b.textContent) && b.getBoundingClientRect().height >= 44; }));
    await p.click('#snd'); await wait(p, 300);
    T.ok('tapping it is what starts audio', await p.evaluate(() => __ac > 0 && !!AC && SET.sound === true && getComputedStyle(document.getElementById('snd')).display === 'none'));
    await p.reload(); await p.waitForSelector('#nav button'); await wait(p, 300);
    T.ok('the choice is kept, the offer does not come back, and nothing starts before a tap', await p.evaluate(() => SET.sound === true && __ac === 0 && getComputedStyle(document.getElementById('snd')).display === 'none'));
    await p.click('#nav button'); await wait(p, 300); T.ok('with sound on, the first tap starts audio', await p.evaluate(() => __ac > 0));
    await p.evaluate(() => { if (started) openPause(); setPanel('settings'); }); await p.click('.seg[data-set="sound"] button[data-v="false"]'); await wait(p, 200);
    T.ok('Settings can turn it off again', await p.evaluate(() => SET.sound === false && muted === true));
  }),
  old: () => T.page('old settings', { init: "if (!sessionStorage.__c) { localStorage.clear(); sessionStorage.__c = 1; localStorage.setItem('pv.settings', JSON.stringify({ gfx: 'auto', master: 0.5 })); }" + COUNT }, async p => {
    await p.click('#nav [data-k="free"]'); await wait(p, 300);
    T.ok('a player from before this change is not surprised by sound either', await p.evaluate(() => __ac === 0 && SET.master === 0.5));
    T.ok('the offer goes away once a game has started', await p.evaluate(() => getComputedStyle(document.getElementById('snd')).display === 'none'));
    await p.keyboard.press('KeyM'); await wait(p, 200); T.ok('M turns sound on', await p.evaluate(() => __ac > 0 && SET.sound === true && muted === false));
    await p.keyboard.press('KeyM'); await wait(p, 200); T.ok('M again turns it off', await p.evaluate(() => SET.sound === false && muted === true));
  }),
  visual: () => T.page('visual cues', {}, async p => {
    await p.evaluate(() => startGame('free')); await wait(p, 400);
    const r = await p.evaluate(() => {
      paused = true; const edge = side => { let b = 0, r = 0; const w = Math.round(cv.width * 0.03), d = ctx.getImageData(side < 0 ? 0 : cv.width - w, cv.height * 0.45 | 0, w, cv.height * 0.2 | 0).data; for (let i = 0; i < d.length; i += 4) { r += d[i]; b += d[i + 2]; } return [r, b].map(v => v / (d.length / 4)); };
      cars.length = 0; activeCars = []; peds.length = 0; notices.length = 0; const f = () => { const out = []; for (let k = 0; k < 12; k++) { gameTime += 0.11; render(); out.push([edge(-1), edge(1)]); } return out; };
      const range = (a, s, c) => Math.max(...a.map(q => q[s][c])) - Math.min(...a.map(q => q[s][c]));
      const q0 = f(); const s = makeCar('police', player.x + 800, player.y, 0); s.siren = true; activeCars = [s]; const q1 = f(); SET.discreet = true; const q2 = f(); SET.discreet = false; activeCars = [];
      const spread = q => +(range(q, 0, 0) + range(q, 1, 0) + range(q, 0, 1) + range(q, 1, 1)).toFixed(1);
      parts.length = 0; tracers.length = 0; player.owned[0] = true; player.ammo[0] = { mag: 9, res: 9 }; player.cur = 0; player.fireCool = 0; TC.used = false; mouse.clicked = true; handleShooting(0.016); mouse.clicked = false;
      const cop = makePed(copLook(false), player.x + 200, player.y, true); const n = tracers.length, fl = parts.filter(q => q.t === 'flash').length;
      return { quiet: spread(q0), siren: spread(q1), discreet: spread(q2), tracer: n, flash: fl };
    });
    T.ok('a siren pulses blue and red at the screen edge', r.siren > r.quiet + 12, r);
    T.ok('the pulse is off in Discreet', r.discreet < r.siren / 3, r.discreet);
    T.ok('a gunshot shows a muzzle flash and a tracer', r.tracer >= 1 && r.flash >= 1, [r.tracer, r.flash]);
    const v = await p.evaluate(() => { const lum = () => { render(); const d = ctx.getImageData(2, cv.height * 0.6 | 0, 20, 60).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4); }; player.hurtFlash = 0; player.hp = 100; const a = lum(); player.hurtFlash = 1; const b = lum(); player.hurtFlash = 0; pickups.length = 0; pickups.push({ x: player.x + 40, y: player.y, type: 'cash', amt: 5, t: 0 }); return { a, b }; });
    T.ok('a hit shows a vignette', Math.abs(v.a - v.b) > 25, v);
  }),
};
(async () => { await Promise.all(Object.keys(groups).filter(k => !only || k === only).map(k => groups[k]())); T.done(); })();
