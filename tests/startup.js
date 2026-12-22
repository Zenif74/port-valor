'use strict';
// Startup timing, medians of several fresh loads with the font blocked: menu ready, Continue tap to first playable frame, their sum,
// and (with sound on) first tap to sound bank ready. Prints the load average, because other programs skew these numbers.
// Usage (repo root, server up, nothing else running):  node tests/startup.js [runs]
const os = require('os'); const { open, median } = require('./lib'); const N = +process.argv[2] || 7;
const seed = sound => `localStorage.setItem('pv.settings', JSON.stringify({ gfx: '${process.env.PV_GFX || 'school'}', sound: ${sound}, soundAsked: true })); localStorage.setItem('pv.last', '"free"'); localStorage.setItem('pv.free', JSON.stringify({ v: 2, money: 500, owned: [true], ammo: [[17, 30]], pos: { x: 4187, y: 2794, a: 0, hp: 100, armor: 0, cur: -1, car: null } }));`;
(async () => {
  const menu = [], tap = [], bank = [], load0 = os.loadavg()[0];
  for (let i = 0; i < N * 2; i++) {
    const sound = i >= N, { b, p } = await open({ init: seed(sound), offline: true, wait: 400 });
    const r = await p.evaluate(sound => new Promise(res => { const m = window.__tMenu, t0 = performance.now(), f0 = frameNo; let play = 0; document.querySelector('[data-k="continue"]').click(); const c = () => { if (!play && started && !paused && frameNo >= f0 + 2) play = performance.now() - t0; if (play && (!sound || AUD.ready)) res({ m, play, bank: performance.now() - t0 }); else requestAnimationFrame(c); }; c(); }), sound);
    if (sound) bank.push(r.bank); else { menu.push(r.m); tap.push(r.play); } await b.close();
  }
  const f = a => `${Math.round(median(a))} ms (${Math.round(Math.min(...a))} to ${Math.round(Math.max(...a))})`;
  console.log(`runs ${N}, load ${load0.toFixed(1)} -> ${os.loadavg()[0].toFixed(1)}\nmenu ready         ${f(menu)}\nContinue to play   ${f(tap)}\nstartup to playable ${Math.round(median(menu) + median(tap))} ms\nsound bank ready   ${f(bank)} after the tap`);
  process.exit(median(tap) < 2000 ? 0 : 1);
})();
