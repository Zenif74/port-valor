'use strict';
// Safehouse: the door is on open ground, the menu opens, each action changes the state it should, closing gives the game back, and it is all saved.
// Usage: node tests/safehouse.js
const { suite, CLEAN, SEEDED, MANUAL } = require('./lib'), T = suite('safehouse'), O = { init: CLEAN + SEEDED, offline: true };
const q = p => p.evaluate(() => __pvProbe()), adv = (p, ms) => p.evaluate(ms => { __pvAdvance(ms); return __pvProbe(); }, ms);
const start = async (p, mode) => { await MANUAL(p); await p.evaluate(m => { startGame(m); __pvAdvance(200); const h = homeSpot(); player.x = h.x; player.y = h.y; cam.x = h.x; cam.y = h.y; peds.length = 0; __pvAdvance(50); }, mode); };
const click = async (p, act, tap) => { const b = await p.evaluate(a => { const b = shop.btns.find(q => q.act === a); return b && [b.x + b.w / 2, b.y + b.h / 2]; }, act); if (tap) await p.touchscreen.tap(b[0], b[1]); else await p.mouse.click(b[0], b[1]); return adv(p, 50); };
Promise.all([
  T.page('free roam', O, async p => {
    await start(p, 'free'); const place = await p.evaluate(() => { const h = homeSpot(), g = openGround(h.x, h.y); return { d: Math.round(hyp(h.x - SPAWN.x, h.y - SPAWN.y)), off: g ? hyp(g.x - h.x, g.y - h.y) : 99, atSpawn: (() => { const x = player.x; player.x = SPAWN.x; const n = nearStore(); player.x = x; return !!n; })(), prompt: !!shopPromptRect, clear: cars.every(c => hyp(c.x - h.x, c.y - h.y) > 50) }; });
    T.ok('the door is on open ground a few steps from the spawn, with a prompt', place.off < 1 && place.d === 120 && place.prompt && !place.atSpawn && place.clear, place);
    await p.evaluate(() => { player.hp = 40; money = 800; }); await p.keyboard.press('KeyF'); let a = await adv(p, 50); T.ok('F opens it and the world stands still', a.overlay === 'safehouse' && a.state === 'paused', a.overlay); const t0 = a.time; a = await adv(p, 1000); T.ok('no time passes inside', a.time === t0);
    a = await click(p, 'heal'); T.ok('Heal fills the health', a.health === 100); const c0 = await p.evaluate(() => player.look.topC); a = await click(p, 'wear'); T.ok('Change puts on the next outfit', a.outfit === 1 && await p.evaluate(() => player.look.topC) !== c0);
    a = await click(p, 'stash'); T.ok('Stash all puts the cash away', a.money === 0 && a.stash === 800); await click(p, 'take'); a = await click(p, 'stash'); T.ok('Take all and Stash all lose nothing', a.money + a.stash === 800 && a.stash === 800, [a.money, a.stash]);
    const texts = await p.evaluate(() => { const L = [], o = ctx.fillText; ctx.fillText = function (t) { L.push(String(t)); return o.apply(ctx, arguments); }; render(); ctx.fillText = o; return L; }); T.ok('it shows the criminal profile and the next unlock', texts.some(t => /^Professional/.test(t)) && texts.some(t => /to unlock the/.test(t)));
    const b4 = await q(p); await p.keyboard.press('Escape'); a = await adv(p, 17); T.ok('Esc closes it and gives the game back as it was', a.overlay === null && a.state === 'free' && a.x === b4.x && a.y === b4.y && a.weapon === b4.weapon && a.cars > 0); a = await adv(p, 500); T.ok('and time moves again', a.time > t0);
    const fee = await p.evaluate(() => { money = 100; playerDamage(999); __pvAdvance(200); respawn(); return [money, HOME.stash]; }); T.ok('a knock-out takes 10% of the cash in hand and nothing of the stash', fee[0] === 90 && fee[1] === 800, fee);
    await p.evaluate(() => { flushSave(); }); await p.reload(); await p.waitForFunction(() => window.__tMenu > 0); await MANUAL(p); a = await p.evaluate(() => { startGame('free'); return __pvProbe(); }); T.ok('stash and outfit are saved', a.stash === 800 && a.outfit === 1 && a.money === 90);
    a = await p.evaluate(() => { startGame('daily'); const a = [HOME.stash, HOME.outfit, homeSpot()]; STORE.set('pv.free', { v: 2, money: 250, stash: 'x', outfit: 77 }); startGame('free'); return a.concat(HOME.stash, HOME.outfit); }); T.ok('there is none in the daily run, and a broken save is harmless', a.join() === '0,0,,0,0', a);
  }),
  T.page('chase', O, async p => { await start(p, 'free'); await p.evaluate(() => { crime('kill'); }); await p.keyboard.press('KeyF'); const a = await adv(p, 50); T.ok('it stays shut while the police are looking', a.overlay === null && a.wanted > 0, a.overlay);
    await p.evaluate(() => { const c = makeCar('hatch', player.x, player.y - 34, 0, { parked: true }); c.temp = false; crime('kill'); }); await p.keyboard.press('KeyF'); const b = await adv(p, 300); T.ok('and a car at the door can still be taken in a chase', b.wanted > 0 && (b.inCar || !!b.action), { action: b.action, inCar: b.inCar }); }),
  T.page('story', O, async p => {
    await start(p, 'story'); const at = await p.evaluate(() => { const g = openGround(LOC.home.x, LOC.home.y); return [player.x === LOC.home.x, g ? hyp(g.x - LOC.home.x, g.y - LOC.home.y) : 99]; }); await p.keyboard.press('KeyF'); let a = await adv(p, 50); T.ok('in the story it is Cal\'s home', at[0] && at[1] < 1 && a.overlay === 'safehouse', at);
    a = await click(p, 'stash'); await p.keyboard.press('Escape'); a = await adv(p, 1000); const s = await p.evaluate(() => STORE.get('pv.story').stash); T.ok('the story keeps its own stash', a.stash === 250 && s === 250 && !(await p.evaluate(() => STORE.get('pv.free', null))), { stash: a.stash, s });
  }),
  T.page('touch', Object.assign({ touch: true, ctx: { viewport: { width: 667, height: 375 }, isMobile: true } }, O), async p => {
    await start(p, 'free'); const r = await p.evaluate(() => { player.hp = 50; __pvAdvance(17); const r = shopPromptRect; return [r.x + r.w / 2, r.y + r.h / 2]; }); await p.touchscreen.tap(r[0], r[1]); let a = await adv(p, 50); T.ok('a tap on the prompt opens it on a phone', a.overlay === 'safehouse');
    const fit = await p.evaluate(() => shop.btns.every(b => b.x >= 0 && b.y >= 0 && b.x + b.w <= VW && b.y + b.h <= VH && b.h >= 28)); T.ok('every button is on the screen and at least 28 px high', fit); a = await click(p, 'heal', true); T.ok('tapping Heal works', a.health === 100); a = await click(p, 'close', true); T.ok('the X closes it', a.overlay === null);
  }),
]).then(() => T.done());
