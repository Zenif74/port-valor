'use strict';
// Measurements recorded in DECISIONS.md at every phase:
//   startup: navigation -> title menu interactive (median of 5 loads); first gesture -> sound bank ready
//   frame time: JS ms per frame, mean/p95, Low preset, 1024x768, 6 spots per district
//   counts: cars, peds, particles; voices per pool, idle and under a stress test (explosion + gunfight + siren)
// Usage: node tests/measure.js [low|high] [label]   (prints one JSON line)
const { open, gfx, free, tp, districtFrames, median } = require('./lib');
const preset = process.argv[2] || 'low', label = process.argv[3] || 'run';

async function startup() {
  const menu = [], bank = [];
  for (let k = 0; k < 5; k++) {
    const { b, p } = await open({ init: gfx(preset), wait: 300, offline: !process.env.PV_NET });
    menu.push(await p.evaluate(() => window.__tMenu));
    bank.push(await p.evaluate(async () => { const t = performance.now(); initAudio(); while (!AUD.ready) await new Promise(r => setTimeout(r, 5)); return performance.now() - t; }));
    await b.close();
  }
  return { menuMs: Math.round(median(menu)), bankMs: Math.round(median(bank)), menuAll: menu.map(Math.round), bankAll: bank.map(Math.round) };
}

// voices: the SFX pool is AUD.voices; music voices are counted from what the sequencer schedules (start, duration)
const VOICE_PROBE = () => {
  const P = window.__vp = { max: { sfx: 0, music: 0, ui: 0, total: 0 }, sched: [] };
  if (window.AUD && AUD.pools) return; // phase 5+: real per-pool counters exist
  for (const fn of ['mVoice', 'mHit']) {
    const of = window[fn]; if (!of) continue;
    window[fn] = function () { const t = arguments[fn === 'mVoice' ? 2 : 1], d = fn === 'mVoice' ? arguments[3] + 0.05 : (AUD.bank[arguments[0]] ? AUD.bank[arguments[0]].duration : 0.3); P.sched.push([t, t + d]); return of.apply(this, arguments); };
  }
};
async function sampleVoices(p, ms) {
  await p.evaluate(() => { const P = window.__vp; P.max = { sfx: 0, music: 0, ui: 0, total: 0 }; P.on = true;
    const tick = () => { if (!P.on) return; const now = AC ? AC.currentTime : 0;
      let m, s, u;
      if (AUD.pools) { s = AUD.pools.sfx.n; m = AUD.pools.music.n; u = AUD.pools.ui ? AUD.pools.ui.n : 0; }
      else { P.sched = P.sched.filter(v => v[1] > now); m = P.sched.filter(v => v[0] <= now).length; s = AUD.voices; u = 0; }
      P.max.sfx = Math.max(P.max.sfx, s); P.max.music = Math.max(P.max.music, m); P.max.ui = Math.max(P.max.ui, u); P.max.total = Math.max(P.max.total, s + m + u);
      requestAnimationFrame(tick); };
    tick(); });
  await p.waitForTimeout(ms);
  return p.evaluate(() => { window.__vp.on = false; return Object.assign({ dropped: AUD.dropped || 0 }, window.__vp.max); });
}

(async () => {
  const out = { label, preset, at: new Date().toISOString() };
  out.startup = await startup();
  const { b, p, errs } = await open({ init: gfx(preset), wait: 800 });
  await p.evaluate(() => { initAudio(); }); await p.waitForFunction(() => AUD.ready);
  await p.evaluate(VOICE_PROBE);
  await free(p);
  out.frames = await districtFrames(p);
  out.counts = await p.evaluate(() => ({ parked: cars.filter(c => c.parked).length, cars: cars.length, active: activeCars.length, peds: peds.length, parts: parts.length, chunks: chunkCache.size, preset: Q.name, voicesCap: Q.voices }));
  // idle voices downtown, on foot
  await tp(p, await p.evaluate(() => XS[5] + PO), await p.evaluate(() => YS[6] + 20));
  out.voicesIdle = await sampleVoices(p, 2000);
  // radio on in a car (music pool), then the stress test: 3 stars (sirens), an explosion and a gunfight nearby
  await p.evaluate(() => { const c = makeCar('sedan', player.x + 40, player.y, 0); player.inCar = c; c.player = true; player.hidden = true; AUD.station = 0; });
  await p.waitForTimeout(1500);
  out.voicesRadio = await sampleVoices(p, 2000);
  await p.evaluate(() => { heat = 9; wanted = 3; dispatchT = 0; for (let k = 0; k < 3; k++) spawnTraffic(player.x, player.y, 'police', true, true); });
  await p.waitForTimeout(800);
  await p.evaluate(() => {
    const x = player.x, y = player.y; let n = 0;
    explode(x + 120, y + 60, null);
    const iv = setInterval(() => { n++; SND.shot(n % 4, x + 60, y - 40); SND.copShot(x - 90, y + 30); SND.gangShot(1, x + 150, y + 90); SND.impact(n % 3 ? 'wall' : 'car', x + 80, y); if (n % 5 === 0) SND.crash(320, x + 40, y + 40); if (n > 30) clearInterval(iv); }, 70);
  });
  out.voicesStress = await sampleVoices(p, 2600);
  out.errors = errs;
  console.log(JSON.stringify(out));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
