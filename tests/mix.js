'use strict';
// Phase 7 mix check: loudness after the master compressor, per situation. RMS and peak in dBFS over a window,
// and the compressor's gain reduction. Usage: node tests/mix.js
const { open, free } = require('./lib');
const wait = (p, ms) => p.waitForTimeout(ms);
(async () => {
  const { b, p, errs } = await open({ wait: 500, init: "if (!sessionStorage.__c) { localStorage.clear(); sessionStorage.__c = 1; }" });
  await p.mouse.click(5, 5); await p.evaluate(() => initAudio()); await p.waitForFunction(() => AUD.ready); await wait(p, 400);
  // tap the compressor output, and each bus before the master, with analysers
  await p.evaluate(() => {
    const tap = n => { const a = AC.createAnalyser(); a.fftSize = 2048; n.connect(a); return a; };
    window.__T = { out: tap(AUD.bus.comp), sfx: tap(AUD.bus.sfx), amb: tap(AUD.bus.amb), music: tap(AUD.bus.mLP) };
    window.__meter = async ms => { const r = {}; for (const k in __T) r[k] = { s: 0, n: 0, pk: 0 }; let red = 0; const buf = new Float32Array(2048);
      const t0 = performance.now(); while (performance.now() - t0 < ms) { for (const k in __T) { __T[k].getFloatTimeDomainData(buf); const q = r[k]; for (let i = 0; i < buf.length; i++) { const v = buf[i]; q.s += v * v; if (Math.abs(v) > q.pk) q.pk = Math.abs(v); } q.n += buf.length; } red = Math.min(red, AUD.bus.comp.reduction); await new Promise(z => setTimeout(z, 40)); }
      const db = v => v > 0 ? +(20 * Math.log10(v)).toFixed(1) : -120; const o = {}; for (const k in r) o[k] = { rms: db(Math.sqrt(r[k].s / Math.max(1, r[k].n))), peak: db(r[k].pk) }; o.compDb = +red.toFixed(1); return o; };
  });
  const out = {};
  out.menu = await p.evaluate(() => __meter(2500));
  await free(p); await wait(p, 1500);
  await p.evaluate(() => { player.x = XS[4] + HR + 10; player.y = YS[3] + 150; });
  out.onFootDowntown = await p.evaluate(() => __meter(2500));
  await p.evaluate(() => { const y = 400; player.x = shoreX(y) + 60; player.y = y; });
  await wait(p, 2500); out.onFootBeach = await p.evaluate(() => __meter(2500));
  await p.evaluate(() => { const c = makeCar('sedan', XS[3], YS[2] + 120, Math.PI / 2); c.parked = false; c.sleep = false; player.inCar = c; c.player = true; player.hidden = true; player.x = c.x; player.y = c.y; AUD.station = 1; });
  await wait(p, 2500); out.carIdleRadio = await p.evaluate(() => __meter(2500));
  await p.keyboard.down('w'); await wait(p, 1200); out.carDrivingRadio = await p.evaluate(() => __meter(1500)); await p.keyboard.up('w');
  await p.evaluate(() => { AUD.station = RADIO_OFF; }); await wait(p, 1500); out.carIdleRadioOff = await p.evaluate(() => __meter(2000));
  out.pistolShot = await p.evaluate(async () => { const m = __meter(900); SND.shot(0, player.x + 40, player.y); return m; });
  out.shotgunShot = await p.evaluate(async () => { const m = __meter(900); SND.shot(3, player.x + 40, player.y); return m; });
  out.explosion = await p.evaluate(async () => { const m = __meter(1500); SND.boom(player.x + 120, player.y); return m; });
  out.firefight = await p.evaluate(async () => { const m = __meter(2000); for (let k = 0; k < 16; k++) setTimeout(() => { SND.shot(k % 4, player.x + 30, player.y); SND.copShot(player.x + 200, player.y + 50); }, k * 110); return m; });
  out.pursuit = await p.evaluate(async () => { AUD.station = 1; heat = 9; wanted = 3; spotted(); await new Promise(z => setTimeout(z, 2500)); return __meter(2500); });
  out.errors = errs; console.log(JSON.stringify(out)); await b.close();
})();
