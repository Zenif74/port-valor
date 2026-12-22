'use strict';
// Phase 5 checks: what plays where (menu, stations, off, heat, night), switching log, resume position, siren duck,
// D11 pools (music cap, SFX cap with stealing), track loading or synth fallback. Usage: node tests/music.js
const { open, free } = require('./lib');
const wait = (p, ms) => p.waitForTimeout(ms);
(async () => {
  const { b, p, errs } = await open({ wait: 500, init: "if (!sessionStorage.__c) { localStorage.clear(); sessionStorage.__c = 1; }" });
  await p.mouse.click(5, 5); await p.evaluate(() => initAudio()); await p.waitForFunction(() => AUD.ready); await wait(p, 600);
  const out = { menu: await p.evaluate(() => radioNow()), canTrack: await p.evaluate(() => (trackPossible('wave1'), MUS.canTrack)) };
  await free(p); await wait(p, 500);
  out.onFoot = await p.evaluate(() => radioNow());
  await p.evaluate(() => { const c = makeCar('sedan', player.x + 30, player.y, 0); c.parked = false; c.sleep = false; player.inCar = c; c.player = true; player.hidden = true; AUD.station = 0; });
  await wait(p, 700); const seq = [await p.evaluate(() => radioNow())];
  for (let k = 0; k < 4; k++) { await p.evaluate(() => cycleStation()); await wait(p, 700); seq.push(await p.evaluate(() => radioNow())); }
  out.cycle = seq;
  // play a station for 4 s, pursue, clear, check it resumes from where it was
  await p.evaluate(() => { AUD.station = 1; }); await wait(p, 4000);
  const before = await p.evaluate(() => ({ key: radioNow(), step: MUS.synth ? MUS.synth.step : null, t: MUS.decks && MUS.decks[MUS.cur] && MUS.decks[MUS.cur].live ? MUS.decks[MUS.cur].el.currentTime : null }));
  await p.evaluate(() => { heat = 9; wanted = 3; spotted(); }); await wait(p, 1500);
  out.heat = await p.evaluate(() => ({ key: radioNow(), lp: Math.round(AUD.bus.mLP.frequency.value) }));
  await p.evaluate(() => { wanted = 1; }); await wait(p, 800); out.heatOneStarLP = await p.evaluate(() => Math.round(AUD.bus.mLP.frequency.value));
  await p.evaluate(() => clearWanted()); await wait(p, 300);
  out.resume = { before, after: await p.evaluate(() => ({ key: radioNow(), saved: MUS.pos[radioNow()], step: MUS.synth ? MUS.synth.step : null })) };
  // siren duck
  out.duck = await p.evaluate(async () => { const c = player.inCar, s = makeCar('police', c.x + 120, c.y + 60, 0); s.siren = true; s.driver = { look: copLook(false), isCop: true }; activeCars.push(s);
    await new Promise(r => setTimeout(r, 300)); const d1 = MUS.duck; s.x += 2000; await new Promise(r => setTimeout(r, 300)); return { near: d1, far: MUS.duck }; });
  // pause (P; Esc is the teacher screen since the classroom pass) -> night theme
  await p.keyboard.press('KeyP'); await wait(p, 500); out.paused = await p.evaluate(() => radioNow()); await p.keyboard.press('KeyP'); await wait(p, 600); out.unpaused = await p.evaluate(() => radioNow());
  // stress: 60 gunshots + explosions at once, plus forced UI sounds
  out.stress = await p.evaluate(async () => { let pk = 0; const iv = setInterval(() => { pk = Math.max(pk, AUD.voices); }, 5); MUS.peak = 0; MUS.sfxPeak = 0; AUD.stolen = 0; const x = player.x, y = player.y;
    for (let k = 0; k < 40; k++) SND.shot(k % 4, x + k * 3, y); for (let k = 0; k < 4; k++) SND.boom(x + 50, y); for (let k = 0; k < 6; k++) SND.ui(); pk = Math.max(pk, AUD.voices);
    await new Promise(r => setTimeout(r, 600)); clearInterval(iv); return { pools: AUD.pools, sfxMaxSeen: pk, sfxPeak: MUS.sfxPeak, musicPeak: MUS.peak, stolen: AUD.stolen }; });
  out.musicPeakOverall = await p.evaluate(async () => { MUS.peak = 0; AUD.station = 0; await new Promise(r => setTimeout(r, 4000)); return MUS.peak; });
  // the synthesized fallback alone: each song for 6 s (heat at 5 stars), music pool peak and notes held back by the cap
  out.synthOnly = await p.evaluate(async () => { MUS.canTrack = false; MUS.ok = {}; const r = {};
    for (const [st, w] of [[0, 0], [1, 0], [2, 0], [0, 5]]) { AUD.station = st; wanted = w; heat = w ? 26 : 0; if (w) spotted(); MUS.key = 'x'; MUS.peak = 0; MUS.dropped = 0; await new Promise(r => setTimeout(r, 6000)); r[radioNow()] = { peak: MUS.peak, held: MUS.dropped }; }
    clearWanted(); return r; });
  out.log = await p.evaluate(() => MUS.log.map(l => l.join(' ')));
  out.errors = errs; console.log(JSON.stringify(out, null, 1)); await b.close();
})();
