'use strict';
// No-gore pass: no red splatter, pools or red death screen; dust and stars instead.
// Usage (repo root, server up):  node tests/nogore.js
const { suite, free } = require('./lib');
const T = suite('nogore');
(async () => {
  await T.page('no gore', {}, async p => {
    await free(p);
    const r = await p.evaluate(() => {
      paused = true; const text = []; const ft = ctx.fillText; ctx.fillText = function (t) { text.push([String(t), ctx.fillStyle]); return ft.apply(this, arguments); };
      // strongly red pixels in the frame: hue near red, clearly darker green and blue
      const red = () => { render(); const d = ctx.getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 70 && d[i + 1] < d[i] * 0.42 && d[i + 2] < d[i] * 0.42) n++; return n; };
      const tint = () => { render(); const d = ctx.getImageData(4, cv.height * 0.5 | 0, 30, 80).data; let a = 0, b = 0; for (let i = 0; i < d.length; i += 4) { a += d[i]; b += d[i + 2]; } return (a - b) / (d.length / 4); };
      peds.length = 0; parts.length = 0; pedsAll = peds; player.hurtFlash = 0; const base = red(), t0 = tint(), kinds = new Set();
      const looks = []; for (let k = 0; k < 6; k++) { const q = makePed(copLook(false), player.x + 40 + k * 16, player.y + 30, false); q.hp = 30; peds.push(q); looks.push(q); }
      const lit = red();
      for (const q of looks) { hurtPed(q, 60, 1, 0, player); for (const a of parts) kinds.add(a.t); }
      let peak = 0; for (let f = 0; f < 40; f++) { for (const q of peds) updatePed(q, 0.05); updateFx(0.05); for (const a of parts) kinds.add(a.t); if (f % 5 === 0) peak = Math.max(peak, red() - lit); }
      const after = red() - lit; player.armor = 0; player.hp = 90; playerDamage(20); const hurt = tint() - t0, hurtRed = red() - base; player.hp = 12; player.hurtFlash = 0; const low = tint() - t0;
      text.length = 0; player.hp = 5; playerDamage(100); wastedT = 2; const dead = red() - base; ctx.fillText = ft;
      return { base, peak, after, kinds: [...kinds], hurt, hurtRed, low, dead, text: text.filter(t => /wasted|ko|knocked/i.test(t[0])), decals: typeof pools === 'undefined' ? 0 : pools.length, src: /blood|bleed/.test(updateFx + drawParts + drawDecals) };
    });
    T.ok('hits and knock-outs add no red to the picture', r.peak < 60 && r.after < 60, r);
    T.ok('hits make dust and stars', r.kinds.includes('dust') && r.kinds.includes('star') && !r.kinds.includes('blood'), r.kinds);
    T.ok('nothing is left on the ground', r.decals === 0 && !r.src);
    T.ok('damage and low health do not turn the screen red', r.hurt < 12 && r.low < 12 && r.hurtRed < 60, [r.hurt, r.low, r.hurtRed]);
    T.ok('the knock-out screen is neutral with white text', r.dead < 200 && r.text.length > 0 && r.text.every(t => /#fff/i.test(t[1]) || t[1] === '#ffffff' || t[1] === '#000000') && !r.text.some(t => /wasted/i.test(t[0])), r.text);
    const css = await p.evaluate(() => { const c = getComputedStyle(document.querySelector('#prompt .box')).borderTopColor, h = getComputedStyle(document.querySelector('#prompt h2')).color; const isRed = s => { const [r, g, b] = s.match(/\d+/g).map(Number); return r > 180 && g < 120 && b < 120; }; return { c, h, red: isRed(c) || isRed(h) }; });
    T.ok('the mission-failed prompt is not red', !css.red, css);
  });
  T.done();
})();
