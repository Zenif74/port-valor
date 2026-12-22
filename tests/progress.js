'use strict';
// Progress and retention: rank, control, collection, unlocks, checkpoint bonuses, mystery call, daily run, dynamic difficulty,
// the "Next" line and the loss limits.  Usage (repo root, server up):  node tests/progress.js [group]
const { suite, free, CLEAN } = require('./lib');
const T = suite('progress');
const wait = (p, ms) => p.waitForTimeout(ms);
const only = process.argv[2];
const groups = {
  meters: () => T.page('meters', {}, async p => {
    await free(p);
    const r = await p.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)); const text = []; const f = ctx.fillText; ctx.fillText = function (t) { text.push(String(t)); return f.apply(this, arguments); };
      PROG.jobs = 2; await w(100); ctx.fillText = f; const hud = text.filter(t => /more job/i.test(t))[0];
      openPause(); const q = s => document.querySelectorAll('#panel ' + s);
      return { hud, rank: q('.meter[data-m="rank"]').length, control: q('.meter[data-m^="ctl-"]').length, cars: q('.cars button').length, types: Object.keys(CT).length, next: (document.querySelector('#nextup') || {}).innerText || '', bar: q('.meter i').length, txt: document.querySelector('#panel').innerText };
    });
    T.ok('the HUD says how close the next unlock is', r.hud === '2 more jobs to unlock the muscle car', r.hud);
    T.ok('pause shows the rank bar, four district control bars and the car grid', r.rank === 1 && r.control === 4 && r.cars === r.types, r);
    T.ok('the rank bar counts down to the next rank', /\d+ XP to rank 2/.test(r.txt));
    T.ok('pause shows one Next line', /^Next: /.test(r.next.trim()), r.next);
  }),
  unlock: () => T.page('unlock', {}, async p => {
    await free(p);
    const r = await p.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)); PROG.jobs = 3; const x0 = PROG.xp, c0 = PROG.control[0]; notices.length = 0; jobDone('Test job'); const msg = notices.map(n => n.t); await w(700);
      const saved = STORE.get('pv.prog'); const n = cars.length; const ok = deliverCar('muscle'); const c = cars[cars.length - 1]; const locked = deliverCar('swat');
      const d = hyp(c.x - player.x, c.y - player.y); player.seq = null; startEnter(c); player.x = l2w(c, doorLocal(c).x, doorLocal(c).y).x; player.y = l2w(c, doorLocal(c).x, doorLocal(c).y).y; for (let k = 0; k < 80 && player.inCar !== c || player.seq; k++) await w(100);
      return { msg, xp: PROG.xp > x0, ctl: PROG.control[0] > c0, saved: saved && saved.jobs, ok, type: c.type, d, grew: cars.length > n, locked, got: !!PROG.cars.muscle, blocked: inBuilding(c.x, c.y, 0) };
    });
    T.ok('the job that reaches a threshold announces the car', r.msg.some(m => /unlocked.*muscle car/i.test(m)), r.msg);
    T.ok('a job gives XP and control in its district, and is saved', r.xp && r.ctl && r.saved === 4, r);
    T.ok('an unlocked car can be called in nearby; a locked one cannot', r.ok === true && r.type === 'muscle' && r.d < 260 && !r.blocked && r.locked === false, r);
    T.ok('driving a car type adds it to the collection', r.got);
  }),
  jobs: () => T.page('jobs', {}, async p => {
    await free(p);
    const r = await p.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)); const out = {}; let j = PROG.jobs; const alone = () => { for (let i = peds.length - 1; i >= 0; i--) if (peds[i].isCop) peds.splice(i, 1); for (const c of cars) if (c.isCop) c.x = -9000; }; alone(); // an officer in sight rightly keeps the chase going
      wanted = 2; heat = 4; POL.peak = 2; seenT = 999; await w(150); out.escape = PROG.jobs - j; j = PROG.jobs; alone();
      wanted = 1; heat = 1; POL.peak = 1; seenT = 999; await w(150); out.one = PROG.jobs - j; j = PROG.jobs;
      const H = HANGOUTS[0]; const g = spawnGang(player.x + 60, player.y, 0, false); g.hangout = H; g.mission = false; g.free = true; H.members = [g]; g.dead = true; g.state = 'dead'; hangoutTick(0.016); out.crew = PROG.jobs - j; return out;
    });
    T.ok('losing a 2-star chase and clearing a crew are jobs, one star is not', r.escape === 1 && r.one === 0 && r.crew === 1, r);
  }),
  reward: () => T.page('reward', {}, async p => {
    await free(p);
    const r = await p.evaluate(() => {
      const run = seed => { const o = []; for (let k = 1; k <= 4000; k++) o.push(rollBonus(seed, k)); return o; };
      const a = run(12345), b = run(12345), c = run(999); const hit = a.filter(Boolean), by = {}; for (const h of hit) by[h.kind] = (by[h.kind] || 0) + 1;
      money = 0; player.owned = [false, false, false, false]; const cash0 = money; giveBonus({ kind: 'cash', n: 250 }); const cash = money - cash0;
      const n0 = notices.length; giveBonus({ kind: 'ammo', n: 2 }); const noGun = money; player.owned[1] = true; const r0 = player.ammo[1].res; giveBonus({ kind: 'ammo', n: 2 }); const ammo = player.ammo[1].res - r0;
      const nc = cars.length; giveBonus({ kind: 'car', type: 'sport' }); const car = cars.length - nc; giveBonus({ kind: 'mystery' }); const myst = PROG.mystery; const rolls = PROG.rolls; checkpoint();
      return { same: JSON.stringify(a) === JSON.stringify(b), differ: JSON.stringify(a) !== JSON.stringify(c), rate: hit.length / a.length, by, cash, noGun, ammo, car, myst, rolled: PROG.rolls - rolls, seeded: PROG.seed > 0 };
    });
    T.ok('bonus rolls repeat for the same save and differ between saves', r.same && r.differ && r.seeded, r);
    T.ok('about one checkpoint in four pays a bonus, in all four kinds', Math.abs(r.rate - 0.25) < 0.03 && ['cash', 'ammo', 'car', 'mystery'].every(k => r.by[k] > 20), r);
    T.ok('each bonus is delivered', r.cash === 250 && r.noGun > 250 && r.ammo > 0 && r.car === 1 && r.myst === true && r.rolled === 1, r);
  }),
  mystery: () => T.page('mystery', {}, async p => {
    await free(p); await p.evaluate(() => { PROG.mystery = true; progStore(); flushSave(); }); await p.reload(); await p.waitForSelector('[data-k="continue"]'); await p.click('[data-k="continue"]'); await wait(p, 200);
    const r = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); EVENT.wait = 0.01; await w(200); const on = !!EVENT.p, at = EVENT.p && { x: EVENT.p.x, y: EVENT.p.y }, ok = at && !inBuilding(at.x, at.y, 0) && !isWater(at.x, at.y), wp = !!WAYPOINT, m = money, j = PROG.jobs; player.x = at.x; player.y = at.y; await w(300); return { on, ok, wp, paid: money - m, job: PROG.jobs - j, off: !EVENT.p, flag: PROG.mystery, late: 0 }; });
    T.ok('a mystery call starts a small event in the next session and pays out', r.on && r.ok && r.wp && r.paid >= 300 && r.job === 1 && r.off && r.flag === false, r);
  }),
  daily: () => T.page('daily', {}, async p => {
    await p.evaluate(() => { STORE.set('pv.free', { v: 2, money: 5000, owned: [], ammo: [], pos: null }); showUI('title'); });
    T.ok('Daily run is on the mode menu', await p.evaluate(() => !!document.querySelector('#nav [data-k="daily"]')));
    const sum = await p.evaluate(() => JSON.stringify(WORLD_SUM));
    const setup = () => p.evaluate(() => { startGame('daily'); paused = true; const s = [player.x, player.y, cars.map(c => [c.type, c.col, Math.round(c.x), Math.round(c.y)].join()).join(';'), peds.map(q => Math.round(q.x) + ',' + Math.round(q.y)).join(';'), gameMode, money].join('|'); paused = false; return { s, n: cars.length, rnd: Math.random() }; });
    const a = await setup(), b = await setup(); T.ok('the same day starts the same way every time', a.s === b.s && a.n > 50 && a.rnd !== b.rnd, a.s.slice(0, 40));
    const c = await p.evaluate(() => { const k = dayKey; window.__k = '2031-01-02'; DAILY.force = '2031-01-02'; startGame('daily'); const s = [player.x, player.y, cars.map(c => c.type + c.col).join()].join('|'); DAILY.force = null; startGame('daily'); return s; });
    T.ok('another day starts differently, on the same city map', !a.s.startsWith(c.slice(0, 200)) && sum === await p.evaluate(() => JSON.stringify(WORLD_SUM)));
    await p.evaluate(() => { startGame('daily'); }); await wait(p, 300);
    await p.evaluate(() => { money += 900; wanted = 4; heat = 17; spotted(); }); await wait(p, 400); await p.evaluate(() => { clearWanted(); DAILY.t = 63; player.armor = 0; playerDamage(900); });
    await p.waitForFunction(() => UI.ctx === 'daily', null, { timeout: 8000 });
    const r = await p.evaluate(() => ({ panel: document.getElementById('panel').innerText, best: STORE.get('pv.daily'), text: dailyText(), wallet: STORE.get('pv.free').money, day: dayKey() }));
    T.ok('the run ends with a score panel', /4 stars|4\s*\n?\s*stars/i.test(r.panel) && /900/.test(r.panel) && !!r.best && r.best.day === r.day && r.best.best.stars === 4 && r.best.best.cash === 900, r);
    T.ok('the share text is ready to copy', r.text.includes('I reached 4 stars in Port Valor — beat it') && await p.evaluate(() => !!document.querySelector('#panel [data-k="copy"]')), r.text);
    await p.evaluate(() => { window.__clip = null; Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => { window.__clip = t; return Promise.resolve(); } }, configurable: true }); }); await p.click('#panel [data-k="copy"]');
    T.ok('Copy puts it on the clipboard', await p.evaluate(() => window.__clip === dailyText()));
    T.ok('a daily run never touches the free-roam wallet', r.wallet === 5000);
    await p.evaluate(() => { const b = STORE.get('pv.daily').best.score; startGame('daily'); DAILY.t = 5; dailyEnd(); window.__keep = STORE.get('pv.daily').best.score === b; }); T.ok('a worse run keeps the best', await p.evaluate(() => window.__keep));
    await p.click('#nav [data-k="quit"]'); await wait(p, 100); T.ok('leaving goes back to the first screen', await p.evaluate(() => !started && UI.ctx === 'resume'));
  }),
  dda: () => T.page('dda', {}, async p => {
    await free(p);
    const r = await p.evaluate(() => {
      const D = PROG.dda, snap = () => [+ddaAggr().toFixed(3), +ddaRegen().toFixed(3)], out = { start: snap() }; notices.length = 0;
      const ko = () => { player.dead = false; player.armor = 0; player.hp = 10; playerDamage(50); player.dead = false; };
      ko(); ko(); out.two = snap(); ko(); out.three = snap(); const said = notices.map(n => n.t).join(); for (let k = 0; k < 40; k++) ko(); out.floor = snap();
      player.hp = 100; wanted = 3; for (let k = 0; k < 299; k++) ddaTick(1); out.before5 = snap(); ddaTick(1.5); out.after5 = snap(); for (let k = 0; k < 9000; k++) ddaTick(1); out.cap = snap(); wanted = 0; ddaTick(1);
      out.log = D.log.length; out.said = said; D.deaths = 2; checkpoint(); out.reset = D.deaths; gameMode = 'daily'; out.daily = snap(); gameMode = 'free'; return out;
    });
    T.ok('difficulty starts neutral and two losses change nothing', r.start.join() === '1,1' && r.two.join() === '1,1', r);
    T.ok('the third loss in a row lowers aggression and raises regen by 10 to 15%', r.three[0] <= 0.9 && r.three[0] >= 0.85 && r.three[1] >= 1.1 && r.three[1] <= 1.15, r.three);
    T.ok('five minutes at 3+ stars raises aggression by 10%', r.before5[0] === r.floor[0] && Math.abs(r.after5[0] - r.floor[0] - 0.1) < 0.011, [r.floor, r.after5]);
    T.ok('both directions are capped', r.floor[0] >= 0.7 && r.floor[1] <= 1.3 && r.cap[0] <= 1.3, r);
    T.ok('changes are logged and never announced; a checkpoint ends a losing streak; the daily run is neutral', r.log > 0 && r.log <= 40 && !/easier|harder|difficult|aggress/i.test(r.said) && r.reset === 0 && r.daily.join() === '1,1', r);
  }),
  next: () => T.page('next', {}, async p => {
    await p.evaluate(() => { STORE.set('pv.story', { done: [true, true], money: 100, owned: [true] }); startGame('story'); }); await wait(p, 200);
    const n = () => p.evaluate(() => { const e = document.getElementById('nextup'), i = e.querySelector('i'); return { t: e.innerText.trim().split('\n')[0], w: parseFloat(i.style.width), vis: e.getBoundingClientRect().height > 0 }; });
    await p.evaluate(() => { STORY.startMission(2, false); }); await wait(p, 200); await p.evaluate(() => openPause()); const a = await n();
    T.ok('in a mission the line is the current objective', a.t === 'Next: Collect the first envelope.' && a.w >= 0 && a.vis, a);
    await p.click('#nav [data-k="quit"]'); await wait(p, 150); const b = await n();
    T.ok('after quitting, the first screen carries the same hook', /^Next: /.test(b.t) && b.vis, b);
    await p.reload(); await p.waitForSelector('[data-k="continue"]'); const c = await n(); T.ok('and so does the next visit', c.t === b.t && c.vis, c);
  }),
  limits: () => T.page('limits', {}, async p => {
    await free(p);
    const r = await p.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)); const fee = m => { money = m; player.dead = true; player.state = 'dead'; respawn(); return m - money; };
      const out = { f: [0, 100, 777, 1e6].map(fee) }; money = 1000; STORE.set('pv.free', { v: 2, money: 1, owned: [], ammo: [] }); await w(700); money = 1005; crime('assault'); wanted = Math.max(wanted, 1); await w(60); out.chase = STORE.get('pv.free').money; clearWanted();
      out.every = SAVE.every; const x = player.x; SAVE.posT = SAVE.every - 0.05; player.x += 30; await w(900); out.pos = Math.abs(STORE.get('pv.free').pos.x - player.x) < 5; return out;
    });
    T.ok('the hospital fee is never more than 10% of the cash', r.f[0] === 0 && r.f[1] <= 10 && r.f[2] <= 77.7 && r.f[3] <= 1e5, r.f);
    T.ok('the game saves the moment a police chase starts', r.chase === 1005, r.chase);
    T.ok('the place is saved at least every 2 minutes', r.every <= 120 && r.pos, r);
    const m = await p.evaluate(async () => { STORE.set('pv.story', { done: [true, true], money: 3000, owned: [true, true, false, false], ammo: [[17, 50], [30, 60]] }); startGame('story'); STORY.retry(2, { idx: 2, step: 3, x: LOC.env2.x - 200, y: LOC.env2.y, a: 0, car: null, stars: 0 }); const now = STORE.get('pv.story').cur; const c = money; STORY.fail('x'); return { now, lost: c - money }; });
    T.ok('a gang fight is saved before it can be lost, and a failed mission costs nothing', m.now && m.now.step === 3 && m.lost === 0, m);
  }),
};
(async () => { const L = Object.keys(groups).filter(k => !only || k === only); for (let i = 0; i < L.length; i += 5) await Promise.all(L.slice(i, i + 5).map(k => groups[k]())); T.done(); })();
