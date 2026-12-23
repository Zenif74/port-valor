'use strict';
// HUD density: what each level draws (from the game's own list and from the picture), the key, the touch button, and that it is kept.
// Usage: node tests/huddensity.js
const { suite, CLEAN, SEEDED, MANUAL } = require('./lib'), T = suite('huddensity'), O = { init: CLEAN + SEEDED, offline: true };
const start = async p => { await MANUAL(p); await p.evaluate(() => { startGame('free'); __pvAdvance(300); player.tools[0] = true;
  // the picture itself: the share of pixels in a box that changes when the HUD is not drawn
  window.painted = (x, y, w, h) => { const grab = () => ctx.getImageData(x * DPR, y * DPR, w * DPR, h * DPR).data; render(); const a = grab(), f = drawHUD; drawHUD = () => {}; render(); const b = grab(); drawHUD = f; render(); let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return n / (a.length / 4); };
  window.look = () => { __pvAdvance(17); const R = mmR(), q = __pvProbe().hud; return { d: q.density, drawn: q.drawn, map: painted(22 + R * 0.4, 22 + R * 0.4, R * 1.2, R * 1.2), ring: painted(22 - 8, 22 + R + 6, 10, R * 0.5), weapon: painted(VW - 200, 60, 180, 38), money: painted(VW - 110, 112, 90, 26), place: painted(VW - 200, VH - 80, 180, 60), info: painted(VW - 180, 230, 160, 48), stars: painted(VW - 180, 28, 160, 24) }; }; }); };
Promise.all([
  T.page('levels', O, async p => {
    await start(p); const r = {}; r.std = await p.evaluate(() => look()); await p.keyboard.press('KeyV'); r.full = await p.evaluate(() => look()); await p.keyboard.press('KeyV'); r.min = await p.evaluate(() => { player.hp = 80; return look(); });
    r.chase = await p.evaluate(() => { crime('kill'); __pvAdvance(1500); spotted(); return look(); }); await p.keyboard.press('KeyV'); r.back = await p.evaluate(() => look());
    T.ok('V goes from standard to full to minimal and round again', [r.std.d, r.full.d, r.min.d, r.back.d].join() === 'standard,full,minimal,standard');
    T.ok('minimal draws only the edge of the minimap with health on it', r.min.drawn.join() === 'buttons,mapedge,health', r.min.drawn); T.ok('and the stars once there are any', r.chase.drawn.join() === 'buttons,mapedge,health,stars' && r.chase.stars > 0.15 && r.min.stars < 0.02, r.chase.drawn);
    T.ok('the picture agrees: in minimal the street shows where map, weapon, money and place were', r.min.ring > 0.3 && [r.min.map, r.min.weapon, r.min.money, r.min.place, r.min.info].every(v => v < 0.02), r.min); T.ok('in standard they are all there', r.std.map > 0.6 && r.std.weapon > 0.1 && r.std.money > 0.1 && r.std.place > 0.05 && r.std.info < 0.02, r.std);
    T.ok('full draws everything standard does, and more', r.std.drawn.every(k => r.full.drawn.includes(k)) && r.full.drawn.includes('info') && r.full.info > 0.1, r.full.drawn);
    await p.evaluate(() => { SET.hud = 'minimal'; saveSettings(); }); await p.reload(); await p.waitForFunction(() => window.__tMenu > 0); await start(p); T.ok('the choice is kept on the device', await p.evaluate(() => __pvProbe().hud.density) === 'minimal');
    const click = await p.evaluate(() => { const r = hudRect(); return [r.x + r.w / 2, r.y + r.h / 2, hudWeapRect.w]; }); await p.mouse.click(click[0], click[1]); T.ok('a click on the button switches too, and the hidden weapon box takes no clicks', await p.evaluate(() => SET.hud) === 'standard' && click[2] === 0);
  }),
  ...[['tablet', 1024, 768], ['phone', 375, 667], ['phone on its side', 667, 375]].map(([name, w, h]) => T.page(name, Object.assign({ touch: true, ctx: { viewport: { width: w, height: h }, isMobile: true } }, O), async p => {
    await start(p); const a = await p.evaluate(() => { __pvAdvance(17); const r = hudRect(), d = deskRect(); return { x: r.x + r.w / 2, y: r.y + r.h / 2, dx: d.x + d.w / 2, dy: d.y + d.h / 2, bottom: r.y + r.h, touch: touchOn(), clash: TC.list.filter(b => Math.abs(b.x - r.x - r.w / 2) < b.r + r.w / 2 && Math.abs(b.y - r.y - r.h / 2) < b.r + r.h / 2).map(b => b.id) }; });
    await p.touchscreen.tap(a.x, a.y); const b = await p.evaluate(() => [SET.hud, DESK.on, paused]); await p.touchscreen.tap(a.x, a.y); await p.evaluate(() => { __pvAdvance(17); }); const c = await p.evaluate(() => [__pvProbe().hud, TC.list.length]); T.ok(`${name}: a tap on the button cycles the HUD and nothing else`, a.touch && b.join() === 'full,false,false' && c[0].density === 'minimal', { b, c });
    T.ok(`${name}: the touch controls stay in minimal, and the button overlaps none of them`, c[1] > 0 && a.clash.length === 0, a.clash); await p.touchscreen.tap(a.dx, a.dy); T.ok(`${name}: the notes page button still works`, await p.evaluate(() => DESK.on));
  })),
  T.page('discreet', O, async p => { await start(p); await p.evaluate(() => { SET.discreet = true; }); await p.keyboard.press('KeyV'); const r = await p.evaluate(() => { __pvAdvance(17); return [SET.hud, __pvProbe().hud]; }); T.ok('Discreet stays in charge: V does nothing there', r[0] === 'standard' && r[1].density === 'discreet' && !r[1].drawn.length, r); }),
]).then(() => T.done());
