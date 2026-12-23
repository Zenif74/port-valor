'use strict';
// ================= MAIN: player, hijack sequence, game loop, rendering =================
let money = 250, moneyShown = 250, frameNo = 0, timeScale = 1, started = false, paused = false, gameMode = null, wastedT = 0;
const cam = { x: 0, y: 0, zoom: 1, shake: 0 };
const SPAWN = { x: XS[5] + PO, y: YS[5] + PO };

// the player's clothes: a palette from the safehouse, kept in the save
const OUTFITS = [['Road jacket', '#4a3022', '#2f3e5c'], ['Night shift', '#1f2228', '#17181b'], ['Coast', '#2b8a8a', '#d8cdb0'], ['Red line', '#8a1c1c', '#22252b'], ['Olive', '#4f5a2e', '#3a3328'], ['Grey day', '#8b9098', '#2f3e5c']];

const player = makePed(finishLook({ fem: false, skin: '#c99a72', hairC: '#1a1410', hair: 'short', top: 'jacket', topC: OUTFITS[0][1], pantC: OUTFITS[0][2], shoeC: '#151515', build: 1.06, sh: 1.06, acc: null, speed: 40 }), SPAWN.x, SPAWN.y, false);
Object.assign(player, { isPlayer: true, hp: 100, armor: 50, cur: 0, ammo: WEAP.map(w => ({ mag: w.mag, res: w.res })), fireCool: 0, reloadT: 0, inCar: null, seq: null, sinceHurt: 99, hurtFlash: 0, under: false, hidden: false, state: 'player', owned: [false, false, false, false], stepN: 0, punchT: 0 });
player.cur = -1; player.ammo = WEAP.map(() => ({ mag: 0, res: 0 })); player.tools = [false, false, false]; // Slim Jim, Key Cloner, Scanner

function onScreen(x, y, m) { return Math.abs(x - cam.x) < VW / 2 / cam.zoom + m && Math.abs(y - cam.y) < VH / 2 / cam.zoom + m; }
function playerDamage(d) {
  if (player.dead || d <= 0) return;
  player.sinceHurt = 0; player.hurtFlash = Math.min(1, player.hurtFlash + d / 30);
  const a = Math.min(player.armor, d * 0.7); player.armor -= a; player.hp -= d - a;
  if (player.hp <= 0) { player.hp = 0; die(); }
}
function die() {
  player.dead = true; wastedT = 0; wheel.open = false; SND.wasted(); touchReset(); STORY.onDeath(); ddaKO();
  if (player.seq) { const c = player.seq.c; if (c.ai) c.ai.mode = 'traffic'; player.seq = null; }
  if (!player.inCar) { player.state = 'dead'; player.vx = player.vy = 0; }
}
function respawn() {
  if (player.inCar) { player.inCar.player = false; player.inCar = null; }
  const sp = SAFE.at && openGround(SAFE.at.x, SAFE.at.y) || (gameMode === 'story' ? LOC.home : SPAWN); // back to the last calm place, so little travel is lost
  Object.assign(player, { x: sp.x, y: sp.y, hp: 100, armor: 0, dead: false, state: 'player', hidden: false, under: false, seq: null, vx: 0, vy: 0, reloadT: 0, spin: 0, roll: 0 });
  const fee = Math.min(500, Math.floor(money * 0.1)); money -= fee; // never more than 10% of the cash
  if (fee) notify(`Hospital bill: -$${fee}`);
  clearWanted(); if (heli) heli.leave = true;
  for (let i = peds.length - 1; i >= 0; i--) if (peds[i].isCop && peds[i].state === 'cop') peds.splice(i, 1);
  player.ammo.forEach((w, i) => { if (player.owned[i]) w.mag = Math.max(w.mag, 1); });
}

// ---------- instant retry ----------
// R or the large Retry button: a failed mission restarts at the step it failed on, a death in the open city respawns. No menu.
function retryReady() { return started && !paused && !DESK.on && !STORY.cut && (player.dead || !!STORY.failInfo); }
function retryNow() {
  if (!started || (!player.dead && !STORY.failInfo)) return;
  if (gameMode === 'daily') { dailyCommit(); startGame('daily'); return; }
  const f = STORY.failInfo; $('prompt').classList.remove('on'); if (paused) { paused = false; audioPause(false); }
  if (f) { STORY.failInfo = null; STORY.banner = null; wastedT = 0; STORY.retry(f.idx, f.cp); } else respawn();
  timeScale = 1; player.hurtFlash = 0; last = performance.now(); SND.ui();
}

// ---------- entering / hijacking ----------
function nearestEnterable() {
  let best = null, bd = 64, shut = null, sd = 64;
  for (const c of activeCars) {
    if (c.wreck || c.player) continue;
    const dp = doorLocal(c), dw = l2w(c, dp.x, dp.y + 6);
    const d = Math.min(hyp(dw.x - player.x, dw.y - player.y), hyp(c.x - player.x, c.y - player.y) - c.l * 0.3);
    if (d < 64 && Math.abs(c.speed) < 140) { if (carLocked(c)) { if (d < sd) { sd = d; shut = c; } } else if (d < bd) { bd = d; best = c; } }
  }
  return best || shut; // a locked car only when nothing else is in reach
}
function startEnter(c) {
  if (carLocked(c)) { notify(`Keyless lock: needs a ${SEC.names[1]}`); SND.click(); return; }
  player.seq = { c, type: c.driver ? 'hijack' : 'enter', phase: 'approach', t: 0, total: 0, punches: 0 };
  if (c.ai) c.ai.mode = 'hold';
}
// where the player can stand after leaving a car: driver door first, then passenger door, then behind and in front.
// A spot is blocked by a building, a solid, water or another car, or when a wall lies between it and the car.
function exitBlocked(c, lx, ly) {
  const p = l2w(c, lx, ly), w = worldPush(p.x, p.y, 7);
  if (hyp(w[0], w[1]) > 0.5 || !los(c.x, c.y, p.x, p.y)) return true;
  for (const o of cars) if (o !== c && Math.abs(o.x - p.x) < 60 && Math.abs(o.y - p.y) < 60) { const q = w2l(o, p.x, p.y); if (Math.abs(q.x) < o.l / 2 + 5 && Math.abs(q.y) < o.w / 2 + 5) return true; }
  return false;
}
function exitSpot(c) {
  const d = doorLocal(c), e = c.l / 2 + 12;
  for (const s of [d, { x: d.x, y: -d.y }, { x: -e, y: 0 }, { x: e, y: 0 }]) if (!exitBlocked(c, s.x, s.y)) return s;
  // boxed in on all four sides: search outward for the nearest free ground
  for (let r = 40; r <= 160; r += 15) for (let k = 0; k < 12; k++) { const s = { x: Math.cos(k * TAU / 12) * r, y: Math.sin(k * TAU / 12) * r }; if (!exitBlocked(c, s.x, s.y)) return s; }
  return d;
}
function startExit() {
  const c = player.inCar; if (!c) return;
  if (Math.abs(c.speed) > 40) { startBail(c); return; } // bail out: the car keeps rolling, no brake
  player.seq = { c, type: 'exit', phase: 'eopen', t: 0, total: 0 };
}
// ---------- bailing out of a moving car ----------
function startBail(c) {
  const sp = hyp(c.vx, c.vy), st = seatLocal(c), seat = l2w(c, st.x, st.y);
  const dl = doorLocal(c), side = exitBlocked(c, dl.x, dl.y) && !exitBlocked(c, dl.x, -dl.y) ? -1 : 1; // jump out on the free side
  const sx = Math.sin(c.a) * side, sy = -Math.cos(c.a) * side; // driver-side normal (the car's local -y), flipped when that side is blocked
  const imp = 150 + Math.min(120, sp * 0.15);
  c.player = false; c.door = 0.6; c.thr = 0; c.brk = 0; c.hb = false; c.coast = true; c.braking = false;
  player.inCar = null; player.hidden = false; player.under = false;
  player.x = (side > 0 ? seat.x : c.x) + sx * (c.w / 2 + 6); player.y = (side > 0 ? seat.y : c.y) + sy * (c.w / 2 + 6);
  player.vx = c.vx * 0.4 + sx * imp; player.vy = c.vy * 0.4 + sy * imp;
  player.a = c.a - PI / 2 * side; player.roll = 0; player.rollV = (Math.random() < 0.5 ? -1 : 1) * (9 + sp / 60);
  player.seq = { c, type: 'bail', phase: 'tumble', t: 0, total: 0, speed: sp, dur: clamp(0.6 + sp / 700, 0.6, 1.2) };
  SND.door(c.x, c.y); SND.thud(player.x, player.y); camKick(Math.min(10, 3 + sp / 80));
  carLabel.t = 0; touchReset();
}
function runBail(dt) {
  const S = player.seq, P = player; S.t += dt; S.total += dt;
  if (S.c.door > 0) S.c.door = Math.max(0, S.c.door - dt * 1.5);
  if (S.phase === 'tumble') {
    const f = Math.max(0, 1 - 2.6 * dt); P.vx *= f; P.vy *= f;
    P.x += P.vx * dt; P.y += P.vy * dt;
    const pu = pushObj(P, 7, false); if (pu[0] || pu[1]) { P.vx *= 0.4; P.vy *= 0.4; }
    P.roll += P.rollV * dt; P.rollV *= Math.max(0, 1 - 1.4 * dt);
    P.pose = 'flail'; P.animT += dt; P.moveAmt = 0; P.running = false;
    if (Math.random() < 0.35 && hyp(P.vx, P.vy) > 60) addP('dust', P.x, P.y, -P.vx * 0.1, -P.vy * 0.1, 0.5, 0.5, 3);
    if (S.t >= S.dur) {
      S.phase = 'recover'; S.t = 0; S.roll0 = wrapA(P.roll); SND.thud(P.x, P.y);
      if (S.speed > 120) playerDamage(lerp(5, 15, clamp((S.speed - 120) / 400, 0, 1))); // landing hurts at speed
    }
  } else { // recover: roll back upright, short lockout
    const k = clamp(S.t / 0.3, 0, 1); P.roll = S.roll0 * (1 - ease(k)); P.pose = 'cower'; P.moveAmt = 0;
    P.vx *= Math.max(0, 1 - 10 * dt); P.vy *= Math.max(0, 1 - 10 * dt); P.x += P.vx * dt; P.y += P.vy * dt; pushObj(P, 7, false);
    if (S.t >= 0.3) { P.roll = 0; P.pose = null; P.vx = P.vy = 0; player.seq = null; }
  }
}
function setPlayerAt(c, lx, ly) { const p = l2w(c, lx, ly); player.x = p.x; player.y = p.y; }
function runSeq(dt) {
  if (player.seq.type === 'bail') { runBail(dt); return; }
  const S = player.seq, c = S.c; S.t += dt; S.total += dt;
  player.pose = null; player.running = false;
  const dl = doorLocal(c), st = seatLocal(c);
  c.thr = 0; c.brk = 1; c.steer *= 0.9;
  const next = ph => { S.phase = ph; S.t = 0; };
  switch (S.phase) {
    case 'approach': {
      const lp = w2l(c, player.x, player.y), hl = c.l / 2 + 13, hw = c.w / 2 + 12, sx = lp.x >= dl.x ? 1 : -1;
      let tl;
      if (lp.y < -c.w / 2 - 4) tl = { x: dl.x, y: dl.y };
      else if (Math.abs(lp.x) >= hl - 4) tl = { x: sx * hl, y: -hw };
      else tl = { x: sx * hl, y: hw };
      const tw = l2w(c, tl.x, tl.y), dx = tw.x - player.x, dy = tw.y - player.y, d = hyp(dx, dy);
      const spd = 150;
      if (d > 2) { player.vx = dx / d * Math.min(spd, d / dt); player.vy = dy / d * Math.min(spd, d / dt); player.x += player.vx * dt; player.y += player.vy * dt; player.running = true; }
      animPed(player, dt, true);
      const dd = l2w(c, dl.x, dl.y);
      if (hyp(dd.x - player.x, dd.y - player.y) < 4 && Math.abs(c.speed) < 18) { player.vx = player.vy = 0; next('open'); SND.door(c.x, c.y); }
      if (S.total > 5 || hyp(c.x - player.x, c.y - player.y) > 220) { if (c.ai) c.ai.mode = 'traffic'; player.seq = null; }
      break;
    }
    case 'open': {
      setPlayerAt(c, dl.x, dl.y); player.a = lerp(player.a, c.a + PI / 2, 0.3); player.moveAmt = 0;
      player.pose = 'reach'; player.poseT = clamp(S.t / 0.2, 0, 1);
      if (S.need === undefined) S.need = openTime(c); // the door opens at the end, after any work on the lock
      c.door = ease((S.t - S.need + 0.3 * Math.min(1, S.need / 0.42)) / (0.3 * Math.min(1, S.need / 0.42)));
      if (S.t >= S.need) {
        if (S.type === 'hijack' && c.driver) {
          const d = makePed(c.driver.look, 0, 0, c.driver.isCop); d.state = 'dragged'; d.pose = 'flail'; S.drv = d; peds.push(d);
          const wasCop = c.isCop;
          if (copsWitness(player.x, player.y, 600) || wasCop) crime(wasCop ? 'copcar' : 'hijack');
          c.driver = null; alertPeds(c.x, c.y, 200, false, 'hijack', true); distAdd(c.x, c.y, 'hijack');
          next('grab');
        } else next(wantsScan(c) ? 'scan' : 'enter');
      }
      break;
    }
    case 'grab': {
      setPlayerAt(c, dl.x, dl.y); player.a = c.a + PI / 2; player.pose = 'pull'; player.poseT = clamp(S.t / 0.35, 0, 1);
      const k = ease(S.t / 0.35), d = S.drv, p0 = l2w(c, st.x, st.y), p1 = l2w(c, dl.x + 5, -(c.w / 2 + 4));
      d.x = lerp(p0.x, p1.x, k); d.y = lerp(p0.y, p1.y, k); d.a = c.a - PI / 2 + Math.sin(S.t * 30) * 0.15; d.pose = 'flail';
      if (S.t >= 0.35) next('punch');
      break;
    }
    case 'punch': {
      setPlayerAt(c, dl.x, dl.y - 1.5); player.a = c.a + PI / 2;
      const d = S.drv, base = l2w(c, dl.x + 5, -(c.w / 2 + 4));
      const hits = [0.18, 0.5], dur = 0.78;
      let pk = 0; for (const h of hits) { const u = (S.t - h + 0.12) / 0.2; if (u > 0 && u < 1) pk = Math.sin(u * PI); }
      player.pose = 'punch'; player.punch = pk;
      for (let i = 0; i < hits.length; i++) if (S.punches === i && S.t >= hits[i]) {
        S.punches++; SND.punch(d.x, d.y); camKick(4); d.snap = 0.12;
        addP('impact', d.x, d.y, 0, 0, 0.2, 0.2, 9);
        if (Math.random() < 0.6) puff(d.x, d.y, Math.cos(c.a - PI / 2), Math.sin(c.a - PI / 2), 3);
        d.hp -= 8;
      }
      if (d.snap > 0) d.snap -= dt;
      const jx = (d.snap > 0 ? -Math.cos(c.a + PI / 2) * 3 : 0), jy = (d.snap > 0 ? -Math.sin(c.a + PI / 2) * 3 : 0);
      d.x = base.x + jx; d.y = base.y + jy; d.a = c.a - PI / 2 + (d.snap > 0 ? 0.5 : Math.sin(S.t * 25) * 0.12); d.pose = 'flail';
      if (S.t >= dur) {
        next('throw');
        const dir = l2w(c, -0.45, -1); const vx = dir.x - c.x, vy = dir.y - c.y, m = hyp(vx, vy);
        d.state = 'ragdoll'; d.vx = vx / m * 250; d.vy = vy / m * 250; d.spinV = rand(-9, 9); d.timer = 1.5; d.pose = null; d.a = c.a + PI / 2;
        SND.thud(d.x, d.y);
      }
      break;
    }
    case 'throw': {
      setPlayerAt(c, dl.x, dl.y); player.pose = 'throw'; player.poseT = clamp(S.t / 0.3, 0, 1);
      player.a = c.a + PI / 2 - ease(S.t / 0.35) * 0.9;
      if (S.t >= 0.4) next(wantsScan(c) ? 'scan' : 'enter');
      break;
    }
    case 'scan': { // tracked car and a Scanner in the pocket: find the tracker before getting in
      setPlayerAt(c, dl.x, dl.y); player.a = c.a + PI / 2; player.pose = 'reach'; player.poseT = 0.8 + Math.sin(S.t * 9) * 0.2; player.moveAmt = 0; c.door = 1;
      if (S.t >= SEC.scan) { c.trackT = 0; notify('Tracker found and pulled out'); next('enter'); }
      break;
    }
    case 'enter': {
      const k = ease(S.t / 0.42), p0 = l2w(c, dl.x, dl.y), p1 = l2w(c, st.x, st.y);
      player.x = lerp(p0.x, p1.x, k); player.y = lerp(p0.y, p1.y, k); player.a = lerp(c.a + PI / 2 - 0.4, c.a, k);
      player.under = true; player.moveAmt = 0.6; player.ph += dt * 10;
      if (S.t >= 0.42) { next('close'); player.hidden = true; player.inCar = c; c.player = true; }
      break;
    }
    case 'close': {
      c.door = 1 - ease(S.t / 0.25);
      if (S.t >= 0.25) {
        c.door = 0; SND.slam(c.x, c.y); camKick(2);
        c.ai = null; c.parked = false; c.sleep = false; c.temp = false; c.siren = false; c.deployed = true;
        player.seq = null; player.under = false; player.hidden = true;
        carLabel.text = c.T.name; carLabel.t = 3; gotCar(c.type);
        if (S.type === 'hijack') notify('Hijacked a ' + c.T.name);
        if (c.T.sec === 'tracked' && !c.mine && !c.mission && c.trackT === null) { c.trackT = SEC.trackT; notify(`Tracked car: it reports in ${SEC.trackT} seconds`); }
        c.mine = true;
      }
      break;
    }
    case 'stop': { player.hidden = true; if (Math.abs(c.speed) < 30) next('eopen'); break; }
    case 'eopen': {
      if (!S.out) S.out = exitSpot(c);
      S.own = S.out.x === dl.x && S.out.y === dl.y; if (S.own) c.door = ease(S.t / 0.28); player.hidden = true; // the drawn door is the driver's
      if (S.t >= 0.3) { S.out = exitSpot(c); next('eout'); player.hidden = false; player.under = true; c.player = false; player.inCar = null; SND.door(c.x, c.y); }
      break;
    }
    case 'eout': {
      const k = ease(S.t / 0.38), p0 = l2w(c, st.x, st.y), p1 = l2w(c, S.out.x, S.out.y);
      player.x = lerp(p0.x, p1.x, k); player.y = lerp(p0.y, p1.y, k); player.a = lerp(c.a, c.a + Math.atan2(S.out.y, S.own ? 0 : S.out.x), k);
      player.moveAmt = 0.6; player.ph += dt * 10; if (k > 0.6) player.under = false;
      if (S.t >= 0.38) next('eclose');
      break;
    }
    case 'eclose': {
      if (S.own) c.door = 1 - ease(S.t / 0.22); player.pose = 'reach'; player.poseT = 1 - S.t / 0.22;
      if (S.t >= 0.22) { c.door = 0; SND.slam(c.x, c.y); player.seq = null; player.under = false; c.thr = 0; c.brk = 0.3; }
      break;
    }
  }
}

// ---------- player update ----------
function startReload() { if (player.cur < 0) return; const w = WEAP[player.cur], am = player.ammo[player.cur]; if (am.res <= 0 || am.mag >= w.mag || player.reloadT > 0) return; player.reloadT = w.reload; SND.reload(player.cur); }
function finishReload() { if (player.cur < 0) return; const w = WEAP[player.cur], am = player.ammo[player.cur], n = Math.min(w.mag - am.mag, am.res); am.mag += n; am.res -= n; }
function handleShooting(dt) {
  if (wheel.open || player.seq) return;
  if (player.cur < 0) { // fists: melee swing on foot, nothing from inside a car
    const want = (touchOn() && TC.fire) || mouse.down || mouse.clicked;
    if (player.inCar || !want || player.fireCool > 0) return;
    player.fireCool = FISTS.rate; player.punchT = 0.25; player.aimT = HANDLING.foot.aimHold; if (!touchOn() && !player.inCar) player.a = Math.atan2(mouse.wy - player.y, mouse.wx - player.x); meleeHit(player);
    return;
  }
  const w = WEAP[player.cur], am = player.ammo[player.cur];
  if (keysPressed.KeyR) startReload();
  const tf = touchOn() && TC.fire, want = tf || (w.auto ? mouse.down : mouse.clicked);
  if (!want || player.fireCool > 0 || player.reloadT > 0 || !player.owned[player.cur]) return;
  if (am.mag <= 0) { if (am.res > 0) startReload(); else if (mouse.clicked || tf) { SND.click(); player.fireCool = 0.4; } return; }
  am.mag--; player.fireCool = w.rate + (tf && !w.auto ? 0.16 : 0);
  player.aimT = HANDLING.foot.aimHold; if (!touchOn() && !player.inCar) player.a = Math.atan2(mouse.wy - player.y, mouse.wx - player.x);
  let ox, oy, ang;
  if (player.inCar) { const c = player.inCar; ang = Math.atan2(mouse.wy - c.y, mouse.wx - c.x); ox = c.x + Math.cos(ang) * (c.w / 2 + 8); oy = c.y + Math.sin(ang) * (c.w / 2 + 8); }
  else { ang = player.a; ox = player.x + Math.cos(ang) * w.len - Math.sin(ang) * 1; oy = player.y + Math.sin(ang) * w.len + Math.cos(ang) * 1; }
  const moving = hyp(player.vx, player.vy) > 60 || player.inCar;
  for (let k = 0; k < w.pellets; k++) fireRay(ox, oy, ang + (Math.random() - 0.5) * 2 * w.spread * (moving ? 1.4 : 1), w.range * (w.pellets > 1 ? rand(0.75, 1) : 1), w.dmg, player);
  addP('flash', ox, oy, 0, 0, 0.05, 0.05, player.cur === 3 ? 16 : player.cur === 2 ? 13 : 9, 0, 0, ang);
  addP('smoke', ox, oy, Math.cos(ang) * 30, Math.sin(ang) * 30, 0.6, 0.6, 3, 10, 170);
  if (!player.inCar) { SND.shell(player.x, player.y); } if (!player.inCar) addP('shell', player.x + Math.cos(ang) * 8, player.y + Math.sin(ang) * 8, -Math.sin(ang) * rand(60, 110) + rand(-20, 20), Math.cos(ang) * rand(60, 110) + rand(-20, 20), 2.5, 2.5, 0, 0, 0, 0, rand(0, TAU));
  SND.shot(player.cur, ox, oy); camKick(w.recoil);
  alertPeds(ox, oy, 480); distAdd(ox, oy, 'shot');
  if (wanted === 0 && copsWitness(ox, oy, 520)) crime('shots');
  if (wanted > 0) POL.fired = true; // D2: from now on every cop may shoot
  if (am.mag === 0 && am.res > 0) startReload();
}
// "aim held" (pass 2): desktop = right mouse button held, or the left button while firing, or just after a shot;
// touch = the aim stick past its 0.18 dead zone. Peds react to a gun aimed at them only while this is true.
function aimHeld() {
  if (touchOn()) return !!(TC.aim.on && TC.aim.mag > 0.18) || TC.tapUntil > performance.now();
  return !!(mouse.aim || mouse.down || player.aimT > 0);
}
function updatePlayer(dt) {
  const P = player; if (P.aimT > 0) P.aimT -= dt;
  if (P.dead) { wastedT += dt; if (gameMode === 'daily') { if (wastedT > 1) dailyEnd(); } else if (wastedT > 4.5) respawn(); if (!P.inCar && P.state === 'dead') { /* lie */ } return; }
  P.sinceHurt += dt; if (P.hurtFlash > 0) P.hurtFlash = Math.max(0, P.hurtFlash - dt * 1.5);
  if (P.sinceHurt > 5 && P.hp < 50) P.hp = Math.min(50, P.hp + 6 * ddaRegen() * dt);
  P.fireCool -= dt; if (P.reloadT > 0) { P.reloadT -= dt; if (P.reloadT <= 0) { P.reloadT = 0; finishReload(); } }
  for (let k = 1; k <= 4; k++) if (keysPressed['Digit' + k]) selectWeapon(k - 1);
  if (keysPressed.Digit0 || (keysPressed.Backquote && !keys.ShiftLeft && !keys.ShiftRight)) selectWeapon(-1); // Shift+` is ~, the teacher screen
  if (keysPressed.KeyM) soundOn(!SET.sound || muted);
  if (keysPressed.KeyQ) cycleStation();
  if (keysPressed.KeyV && !SET.discreet) cycleHud();
  if (STORY.cut) { P.vx = P.vy = 0; P.running = false; if (P.inCar) { const c = P.inCar; c.thr = 0; c.brk = 1; c.steer *= 0.9; c.hb = false; P.x = c.x; P.y = c.y; } else { P.pose = null; animPed(P, dt, false); } return; }
  if (P.seq) { runSeq(dt); return; }
  const T = touchOn(), TM = TC.move;
  if (P.inCar) {
    const c = P.inCar;
    if (c.wreck && !c.burning) { /* stuck in wreck: allow exit */ }
    const up = keys.KeyW || keys.ArrowUp, dn = keys.KeyS || keys.ArrowDown, lf = keys.KeyA || keys.ArrowLeft, rt = keys.KeyD || keys.ArrowRight;
    c.thr = (up ? 1 : 0) - (dn ? 1 : 0); c.brk = 0; c.hb = !!keys.Space;
    let ts = (rt ? 1 : 0) - (lf ? 1 : 0);
    if (T && TC.one.on && oneHand()) { // one-hand: hold a side to drive that way, pull the thumb down to brake and reverse
      const O = oneSteer(); ts = O.st; if (O.brake) c.thr = -1; else c.thr = 1;
    } else if (T && TM.on && TM.mag > 0.15 && !dn) { // point-to-drive: the car turns toward the stick direction
      const da = wrapA(TM.a - c.a);
      if (c.tRev) { if (Math.abs(da) < 1.5 || c.speed > 80) c.tRev = false; } else if (Math.abs(da) > 2.25 && c.speed < 60) c.tRev = true;
      if (c.tRev) { c.thr = -Math.min(1, TM.mag * 1.2); ts = clamp(-wrapA(TM.a - c.a - PI) * 2.2, -1, 1); }
      else { c.thr = Math.abs(da) > 2 && c.speed > 60 ? -1 : Math.min(1, TM.mag * 1.15); ts = clamp(da * 2.2, -1, 1); }
    }
    steerInput(c, ts, dt);
    if (T) { const a = touchAim(c.x, c.y); if (a !== null) { mouse.wx = c.x + Math.cos(a) * 300; mouse.wy = c.y + Math.sin(a) * 300; } }
    c.braking = ((dn || (T && c.thr < 0)) && c.speed > 20) || c.hb;
    P.x = c.x; P.y = c.y;
    if (keysPressed.KeyH) { SND.horn(c.x, c.y, c); alertPeds(c.x + Math.cos(c.a) * 80, c.y + Math.sin(c.a) * 80, 120, false, 'horn'); }
    if (c.isCop && keysPressed.KeyG) { c.siren = !c.siren; SND.ui(); }
    handleShooting(dt);
    if (keysPressed.KeyF || keysPressed.KeyE) startExit();
    return;
  }
  // on foot
  let mx = 0, my = 0;
  if (keys.KeyW || keys.ArrowUp) my -= 1; if (keys.KeyS || keys.ArrowDown) my += 1; if (keys.KeyA || keys.ArrowLeft) mx -= 1; if (keys.KeyD || keys.ArrowRight) mx += 1;
  const len = hyp(mx, my); if (len) { mx /= len; my /= len; }
  const F = HANDLING.foot, aim = aimHeld(), sprint = (keys.ShiftLeft || keys.ShiftRight) && !aim;
  let spd = aim ? F.aimWalk : sprint ? F.sprint : F.walk;
  if (T && TM.on && TM.mag > 0.12) { mx = TM.dx; my = TM.dy; spd = (TM.mag > 0.93 || keys.ShiftLeft) && !aim ? F.sprint : (aim ? F.aimWalk : F.walk) * Math.min(1, TM.mag / 0.8 + 0.15); }
  const tvx = mx * spd, tvy = my * spd, speeding = tvx * tvx + tvy * tvy > P.vx * P.vx + P.vy * P.vy;
  const fk = Math.min(1, dt * (speeding ? F.accel : F.decel));
  P.vx = lerp(P.vx, tvx, fk); P.vy = lerp(P.vy, tvy, fk);
  P.x += P.vx * dt; P.y += P.vy * dt; pushObj(P, 7, false);
  P.running = hyp(P.vx, P.vy) > 120;
  if (T) {
    const a = touchAim(P.x, P.y);
    if (a !== null) P.a = a; else if (hyp(P.vx, P.vy) > 20) P.a += wrapA(Math.atan2(P.vy, P.vx) - P.a) * Math.min(1, dt * F.turn);
    mouse.wx = P.x + Math.cos(P.a) * (a !== null ? 160 : 40); mouse.wy = P.y + Math.sin(P.a) * (a !== null ? 160 : 40);
  } else if (aim) P.a = Math.atan2(mouse.wy - P.y, mouse.wx - P.x); // desktop: face the mouse only while aiming (right button) or firing
  else if (hyp(P.vx, P.vy) > 20) P.a += wrapA(Math.atan2(P.vy, P.vx) - P.a) * Math.min(1, dt * F.turn);
  P.wpn = P.cur;
  if (P.cur < 0) { // fists: normal walking arms, the punch pose only while a swing is out
    if (P.punchT > 0) { P.punchT -= dt; P.pose = 'punch'; P.punch = Math.sin(clamp(1 - P.punchT / 0.25, 0, 1) * PI); } else { P.pose = null; P.punch = 0; }
  } else P.pose = P.reloadT > 0 ? null : 'gun';
  animPed(P, dt, false);
  const sn = Math.floor(P.ph / PI); if (sn !== P.stepN) { P.stepN = sn; if (P.moveAmt > 0.3) SND.step(P.x, P.y, P.running); }
  handleShooting(dt);
  if (keysPressed.KeyF || keysPressed.KeyE) { const k = TC.pick || {}, gs = k.store || (k.car ? null : nearStore()); if (gs) openShop(gs); else { const c = k.car || nearestEnterable(); if (c) startEnter(c); } }
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i]; if (hyp(p.x - P.x, p.y - P.y) > 22) continue;
    if (collect(p) !== false) pickups.splice(i, 1);
  }
}
function collect(p) {
  if (p.type === 'cash') { money += p.amt; floatText(p.x, p.y - 10, '+$' + p.amt); SND.cash(); }
  else if (p.type === 'pkg') { p.got = true; floatText(p.x, p.y - 10, p.label.toUpperCase(), '#9ef09e'); SND.pkg(); }
  else { // ammo goes to the gun in hand, or the first gun owned; with no gun it stays on the ground
    const k = player.cur >= 0 ? player.cur : player.owned.indexOf(true); if (k < 0) return false;
    player.ammo[k].res += WEAP[k].mag * 2; floatText(p.x, p.y - 10, '+AMMO', '#f2c14e'); SND.ammo();
  }
}

const sepList = [];
// ---------- world management ----------
let spawnT = 0, zoomMul = 1;
function manage(dt) {
  spawnT -= dt; if (spawnT > 0) return; spawnT = 0.12;
  const f = player.inCar || player, d = distAt(f.x, f.y);
  const pedTarget = Math.round([64, 44, 22][d] * Q.ped), hot = DIST[areaIdx(f.x, f.y)] / 100, carTarget = Math.round([30, 24, 15][d] * Q.car * (1 - DISTM.traffic * hot));
  let np = 0; for (const p of peds) if (!p.dead && !p.isCop) np++;
  for (let k = 0; k < 6 && np < pedTarget; k++) if (spawnPed(f.x, f.y)) np++;
  if (hot > 0) { const want = Math.round(DISTM.cops * hot); let n = 0; for (const p of peds) if (p.isCop && !p.dead) n++; if (n < want) spawnPed(f.x, f.y, false, true); } // extra foot patrols, one at a time
  let nc = 0; for (const c of cars) if (c.temp && c.driver && c.ai && c.ai.mode === 'traffic') nc++;
  for (let k = 0; k < 4 && nc < carTarget; k++) if (spawnTraffic(f.x, f.y)) nc++;
  for (let i = peds.length - 1; i >= 0; i--) {
    const p = peds[i], dd = hyp(p.x - f.x, p.y - f.y);
    if (p.mission) continue;
    if (dd > 2500 || (p.dead && dd > 1900 && !onScreen(p.x, p.y, 50))) peds.splice(i, 1);
  }
  let dead = 0; for (const p of peds) if (p.dead) dead++;
  if (dead > 45) { let far = -1, fd = 0; peds.forEach((p, i) => { if (p.dead) { const dd = hyp(p.x - f.x, p.y - f.y); if (dd > fd && !onScreen(p.x, p.y, 20)) { fd = dd; far = i; } } }); if (far >= 0) peds.splice(far, 1); }
  for (let i = cars.length - 1; i >= 0; i--) {
    const c = cars[i]; if (!c.temp || c.player || (player.seq && player.seq.c === c)) continue;
    const dd = hyp(c.x - f.x, c.y - f.y); if (dd > 2600 && !onScreen(c.x, c.y, 100)) cars.splice(i, 1);
  }
  for (let i = pickups.length - 1; i >= 0; i--) if (!pickups[i].mission && hyp(pickups[i].x - f.x, pickups[i].y - f.y) > 3000) pickups.splice(i, 1);
}

// ---------- update ----------
function update(dt) {
  faceCashiers();
  if (WAYPOINT) { const f = player.inCar || player; if (hyp(f.x - WAYPOINT.x, f.y - WAYPOINT.y) < 60) { WAYPOINT = null; SND.ui(); notify('Waypoint reached'); } }
  gameTime += dt; lightT += dt;
  const f = player.inCar || player;
  activeCars = cars.filter(c => Math.abs(c.x - f.x) < 1900 && Math.abs(c.y - f.y) < 1500);
  pedsAll = (player.inCar || player.hidden || player.dead) ? peds : peds.concat([player]);
  manage(dt);
  mouse.wx = cam.x + (mouse.x - VW / 2) / cam.zoom; mouse.wy = cam.y + (mouse.y - VH / 2) / cam.zoom;
  updatePlayer(dt);
  STORY.update(dt); trackTick(dt); hangoutTick(dt); sirenYield();
  for (const c of activeCars) {
    if (c.ai && !c.player) carAI(c, dt);
    if (c.sleep) { if (hyp(c.vx, c.vy) > 1) c.sleep = false; else continue; }
    carPhys(c, dt); carWorld(c); updateCarFx(c, dt);
    if (c.parked && !c.player && !c.driver && hyp(c.vx, c.vy) < 2 && !c.burning) { c.vx = c.vy = 0; c.sleep = !c.wreck; }
    if (!c.driver && !c.player && !c.ai) { // driverless: a bailed-out car rolls on with no brake until it slows down
      if (c.coast && hyp(c.vx, c.vy) < 25) c.coast = false;
      c.brk = c.coast ? 0 : 0.5; c.thr = 0; if (c.coast) c.steer *= Math.max(0, 1 - 2 * dt);
    }
  }
  carCar(); carPeds();
  pedThreats(dt); profTick(dt); distTick(dt);
  for (const p of peds) updatePed(p, dt);
  // ped separation: sort-and-sweep on x (O(n log n) plus close pairs) instead of testing every pair
  const SP = sepList; SP.length = 0;
  for (const a of peds) if (!(a.dead || a.state === 'dragged' || a.state === 'ragdoll')) SP.push(a);
  SP.sort((a, b) => a.x - b.x);
  for (let i = 0; i < SP.length; i++) {
    const a = SP[i];
    for (let j = i + 1; j < SP.length; j++) {
      const b = SP[j], dx = a.x - b.x; if (dx < -12) break;
      const dy = a.y - b.y; if (Math.abs(dy) > 12) continue;
      const d = hyp(dx, dy); if (d < 11 && d > 0.01) { const p = (11 - d) / 2; a.x += dx / d * p; a.y += dy / d * p; b.x -= dx / d * p; b.y -= dy / d * p; }
    }
    if (!player.inCar && !player.hidden) { const dx = a.x - player.x, dy = a.y - player.y, d = hyp(dx, dy); if (d < 12 && d > 0.01) { a.x += dx / d * (12 - d); a.y += dy / d * (12 - d); } }
  }
  // pickups by car
  if (player.inCar) for (let i = pickups.length - 1; i >= 0; i--) { const p = pickups[i]; if (hyp(p.x - player.inCar.x, p.y - player.inCar.y) < 34 && collect(p) !== false) pickups.splice(i, 1); }
  updateWanted(dt); updateHeli(dt); updateFx(dt);
  // camera
  const CM = CAMERA; let tx = f.x, ty = f.y, tz = 1.45, lx = 0, ly = 0;
  if (player.inCar) { const c = player.inCar, v = hyp(c.vx, c.vy), m = v * CM.lead > CM.leadMax ? CM.leadMax / (v * CM.lead) : 1; lx = c.vx * CM.lead * m; ly = c.vy * CM.lead * m; cam.spd = lerp(cam.spd || 0, Math.abs(c.speed), Math.min(1, dt * CM.speedFollow)); tz = CM.carZoom - Math.min(CM.zoomOut, cam.spd / CM.zoomSpeed); }
  else { cam.spd = 0; if (!player.dead) { lx = clamp(mouse.wx - player.x, -300, 300) * 0.18; ly = clamp(mouse.wy - player.y, -300, 300) * 0.18; } }
  // the look-ahead has its own, slower smoothing, so a turn swings the view round instead of snapping it
  const lk = Math.min(1, dt * (player.inCar ? CM.leadFollow : CM.footLeadFollow)); cam.lx = lerp(cam.lx || 0, lx, lk); cam.ly = lerp(cam.ly || 0, ly, lk);
  tx += cam.lx; ty += cam.ly;
  if (player.seq && player.seq.type === 'hijack' && player.seq.phase !== 'approach') tz = 1.8;
  if (STORY.cut && STORY.cut.focus) { tx = STORY.cut.focus.x; ty = STORY.cut.focus.y + 20; tz = 1.9; }
  if (touchOn() && !player.inCar) tz *= 0.92;
  const k = Math.min(1, dt * CM.follow); cam.x = lerp(cam.x, tx, k); cam.y = lerp(cam.y, ty, k); if (keys.Equal || keys.NumpadAdd) zoomMul = Math.min(1.8, zoomMul + dt); if (keys.Minus || keys.NumpadSubtract) zoomMul = Math.max(0.45, zoomMul - dt);
  const zt = tz * zoomMul * SET.zoom * Math.min(1, Math.max(0.72, Math.min(VW / 1400, VH / 800)));
  cam.zoom = lerp(cam.zoom, zt, Math.min(1, dt * (zt < cam.zoom ? CM.zoomOutRate : CM.zoomInRate)));
  // shake: amplitude decays exponentially; the offset itself is smooth low-frequency noise (see render)
  cam.shake = cam.shake > 0.05 ? cam.shake * Math.exp(-dt * CM.shakeDecay) : 0; cam.shT = (cam.shT || 0) + dt;
  listener.x = cam.x; listener.y = cam.y;
}
// camera tuning (pass 2, Phase 2). Times in s, rates per s, distances in world units.
const CAMERA = {
  follow: 5,            // camera position follows its target this fast
  lead: 0.42,           // in a car, look ahead by velocity x this many seconds ...
  leadMax: 230,         // ... up to this far
  leadFollow: 1.8,      // the look-ahead itself eases this slowly (swings round in turns)
  footLeadFollow: 4,    // on foot the mouse/aim look-ahead eases faster
  carZoom: 1.1, zoomOut: 0.38, zoomSpeed: 1300, // zoom = carZoom - min(zoomOut, speed / zoomSpeed)
  speedFollow: 1.5,     // the speed used for zoom is smoothed, so braking does not jerk the zoom
  zoomOutRate: 1.4, zoomInRate: 0.8, // zooming out (speeding up) is quicker than zooming back in
  shakeDecay: 9,        // shake amplitude halves in ~0.08 s
  shakeHz: 11,          // shake noise frequency
};
// camera kick: shake amplitude in screen units (takes the larger of the current and the new one)
function camKick(a) { cam.shake = Math.max(cam.shake, a); }
// smooth shake offset: two incommensurate sines per axis, so it wobbles instead of jittering every frame
function shakeXY() {
  if (!cam.shake) return [0, 0];
  const t = (cam.shT || 0) * CAMERA.shakeHz * TAU, a = cam.shake * 0.5;
  return [a * (Math.sin(t) * 0.6 + Math.sin(t * 1.73 + 1.1) * 0.4), a * (Math.sin(t * 1.21 + 2.3) * 0.6 + Math.sin(t * 2.07 + 0.4) * 0.4)];
}
// ---------- render ----------
const tmpVis = [];
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.fillStyle = '#1c3c52'; ctx.fillRect(0, 0, VW, VH);
  const z = cam.zoom, sh = shakeXY(), sx = sh[0], sy = sh[1];
  const cx = cam.x + sx / z, cy = cam.y + sy / z;
  ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * (VW / 2 - cx * z), DPR * (VH / 2 - cy * z));
  const hw = VW / 2 / z, hh = VH / 2 / z, vx0 = cx - hw, vy0 = cy - hh, vx1 = cx + hw, vy1 = cy + hh;
  if (!touchOn() || !started) { mouse.wx = cam.x + (mouse.x - VW / 2) / z; mouse.wy = cam.y + (mouse.y - VH / 2) / z; }
  drawGroundChunks(vx0, vy0, vx1, vy1);
  drawDecals(vx0, vy0, vx1, vy1);
  drawMarkersGround(); drawHomeMark();
  drawPickups();
  const inView = (o, m) => o.x > vx0 - m && o.x < vx1 + m && o.y > vy0 - m && o.y < vy1 + m;
  for (const p of peds) if (p.dead && inView(p, 30)) drawPed(p);
  if (player.dead && !player.inCar) drawPed(player);
  if (player.under && !player.hidden) drawPed(player);
  for (const p of peds) if (!p.dead && p.state !== 'dragged' && inView(p, 30)) drawPed(p);
  for (const c of activeCars) if (inView(c, 60)) drawCar(c);
  for (const p of peds) if (p.state === 'dragged') drawPed(p);
  for (const s of GUNSTORES) if (s.ped && inView(s.ped, 30)) drawPed(s.ped);
  if (!player.under && !player.hidden && !player.dead) drawPed(player);
  // buildings
  gridQ(BG, vx0 - 460, vy0 - 460, vx1 + 400, vy1 + 400, tmpVis); // tall towers throw shadows ~0.42 H to the south-east
  drawShadows(tmpVis);
  drawHeliShadow();
  drawLamps(vx0, vy0, vx1, vy1, cx, cy);
  drawTrees(vx0, vy0, vx1, vy1, cx, cy);
  const vis = tmpVis.filter(b => b.x + b.w > vx0 - 250 && b.x < vx1 + 250 && b.y + b.h > vy0 - 250 && b.y < vy1 + 250);
  drawBuildings(vis, cx, cy);
  drawParts();
  drawHeli(cx, cy);
  drawMarkersOver(cx, cy);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (player.dead && started) { // desaturate the world while knocked out (canvas blend; CSS filters are slow on iPad Safari)
    ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = `rgba(128,128,128,${clamp(wastedT * 1.5, 0, 1)})`; ctx.fillRect(0, 0, VW, VH); ctx.globalCompositeOperation = 'source-over';
  }
  if (SET.discreet) { ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = 'rgba(128,128,128,.6)'; ctx.fillRect(0, 0, VW, VH); ctx.globalCompositeOperation = 'source-over'; } // muted colours
  if (started) drawHUD();
}

// ---------- world reset / population ----------
// about 72% of parking spaces hold a car (was every space; ~238 cars, 63% of the original 375): a fixed hash per space keeps the same cars on every reset
const PARK_FILL = 0.72;
function spawnParked() { parkSpots.forEach((s, i) => { if (((i * 2654435761) >>> 0) % 1000 < PARK_FILL * 1000) makeCar(pick(['sedan', 'sedan', 'hatch', 'suv', 'suv', 'pickup', 'muscle', 'sport', 'van']), s.x, s.y, s.a, { parked: true }); }); }
function resetWorld() {
  EVENT.p = null; EVENT.wait = 0; POL.peak = 0; SAFE.at = null; shop.open = false; shop.store = null; fmap.open = false; fmap.cv = null; WAYPOINT = null;
  for (const A of [peds, pickups, parts, tracers, floats, skids, scorch, notices]) A.length = 0;
  cars.length = 0; spawnParked(); activeCars = [];
  wanted = 0; heat = 0; seenT = 0; starPulse = 0; dispatchT = 0; heli = null; heliT = 0;
  WIT.caller = null; WIT.cool = 0; POL.fired = false; POL.blockT = 0; for (const H of HANGOUTS) { H.members = []; H.cool = 0; }
  Object.assign(player, { x: SPAWN.x, y: SPAWN.y, hp: 100, armor: 50, dead: false, state: 'player', hidden: false, under: false, seq: null, inCar: null, vx: 0, vy: 0, reloadT: 0, fireCool: 0, cur: -1, wpn: 0, owned: [false, false, false, false], hurtFlash: 0, sinceHurt: 99, punchT: 0, roll: 0 });
  player.ammo = WEAP.map(() => ({ mag: 0, res: 0 }));
  wheel.open = false; wastedT = 0; timeScale = 1; carLabel.t = 0;
}
function populate(x, y) {
  const np = Math.round(50 * Q.ped), nc = Math.round(26 * Q.car);
  for (let k = 0; k < 400 && peds.filter(p => !p.isCop).length < np; k++) spawnPed(x, y, true);
  for (let k = 0; k < 200 && cars.filter(c => c.temp).length < nc; k++) spawnTraffic(x, y, null, false, true);
}
// living city behind the title screen
const MENU_Y = YS[5] - 200;
function menuTick(dt) {
  gameTime += dt; lightT += dt;
  cam.x += 36 * dt; if (cam.x > XS[NX - 2]) { cam.x = XS[1]; peds.length = 0; populate(cam.x, MENU_Y); }
  cam.y = lerp(cam.y, MENU_Y, Math.min(1, dt)); cam.zoom = lerp(cam.zoom, 0.95, Math.min(1, dt));
  player.x = cam.x; player.y = cam.y; player.hidden = true;
  activeCars = cars.filter(c => Math.abs(c.x - cam.x) < 1600 && Math.abs(c.y - cam.y) < 1200); pedsAll = peds;
  manage(dt);
  for (const c of activeCars) { if (c.ai) carAI(c, dt); if (c.sleep) continue; carPhys(c, dt); carWorld(c); }
  carCar();
  for (const p of peds) updatePed(p, dt);
  updateFx(dt);
  listener.x = cam.x; listener.y = cam.y;
}

const DESK = { on: false }; // the teacher screen (menu.js); declared here because the first frame can run before menu.js has loaded

// ---------- autosave ----------
// Money, guns, reserve ammo, the weapon in hand, mission steps and unlocks are written SAVE.wait s after they change, the place
// every SAVE.every s, and everything at once when the page is hidden or closed.
const SAVE = { t: 0, last: null, wait: 0.5, every: 20, posT: 0 };
// last place that was calm (on open ground, no stars, not under fire): where a death puts the player back
const SAFE = { at: null, t: 0 };
function saveSoon() { if (SAVE.t <= 0) SAVE.t = SAVE.wait; }
function saveSig() {
  let s = money + '|' + player.cur + '|'; for (let i = 0; i < player.ammo.length; i++) s += (player.owned[i] ? 1 : 0) + ':' + player.ammo[i].res + ','; return s + player.tools + HOME.stash + ':' + HOME.outfit;
}
function saveTick(dt) {
  if (!started) return;
  if (STORE.warn) { STORE.warn = false; notify('This device will not save. Progress lasts until you close the page.'); }
  if (player.dead) return;
  const sig = saveSig();
  if (SAVE.last === null) SAVE.last = sig;
  if (sig !== SAVE.last) { SAVE.last = sig; saveSoon(); }
  if (!paused && !DESK.on) { SAVE.posT += dt; if (SAVE.posT >= SAVE.every) saveSoon(); }
  if (SAVE.t > 0) { SAVE.t -= dt; if (SAVE.t <= 0) flushSave(); }
}
// nearest standable ground to a point, or null when the point is not a usable place
function openGround(x, y) {
  if (typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y) || x < WX0 || x > WW || y < 0 || y > WH) return null;
  const o = { x, y }; for (let i = 0; i < 8; i++) { const p = pushObj(o, 8); if (Math.abs(p[0]) + Math.abs(p[1]) < 0.01) break; }
  const w = worldPush(o.x, o.y, 7); return hyp(w[0], w[1]) < 0.5 && !inBuilding(o.x, o.y, 0) && !isWater(o.x, o.y) ? o : null;
}
// where the player is, what they drive and how they are: enough to put them back
function posSnap() {
  const c = !player.dead && !player.seq ? player.inCar : null, at = player.dead ? SAFE.at || SPAWN : c || player;
  return { x: Math.round(at.x), y: Math.round(at.y), a: +(c || player).a.toFixed(2), hp: Math.max(30, Math.round(player.hp)), armor: Math.round(player.armor), cur: player.cur,
    car: c && !c.wreck && !c.burning ? { type: c.type, col: c.col, hp: Math.round(c.hp) } : null };
}
function placeAt(pos) { // puts the player at a posSnap(); false when the place is not usable
  const g = pos && openGround(pos.x, pos.y); if (!g) return false;
  player.x = g.x; player.y = g.y; player.a = +pos.a || 0; cam.x = g.x; cam.y = g.y;
  if (pos.hp > 0) player.hp = clamp(+pos.hp, 30, 100); if (pos.armor >= 0) player.armor = clamp(+pos.armor, 0, 100);
  if (pos.cur >= 0 && player.owned[pos.cur]) player.cur = pos.cur;
  if (pos.car && CT[pos.car.type]) seatIn(makeCar(pos.car.type, pos.x, pos.y, player.a, { col: String(pos.car.col) }), +pos.car.hp);
  return true;
}
function seatIn(c, hp) { // the player at the wheel of c, with room around it
  for (let i = cars.length - 1; i >= 0; i--) if (cars[i] !== c && !cars[i].mission && hyp(cars[i].x - c.x, cars[i].y - c.y) < 70) cars.splice(i, 1);
  c.temp = false; c.parked = false; c.sleep = false; c.deployed = true; c.ai = null; c.driver = null; c.player = true; c.mine = true; if (hp > 0) c.hp = Math.min(c.hp, hp);
  player.inCar = c; player.hidden = true; player.seq = null; carLabel.text = c.T.name; carLabel.t = 3;
}
function flushSave() {
  SAVE.t = 0; SAVE.posT = 0; if (!started) return;
  if (gameMode === 'story' && STORY.save) { STORY.save.pos = posSnap(); STORY.persist(); }
  else if (gameMode === 'free') { // pv.free: the free-roam wallet, the guns bought with it, and the place
    const f = STORE.save('pv.free') || { v: SAVE_V }; f.money = money; f.owned = player.owned.slice(); f.ammo = player.ammo.map(a => [a.mag, a.res]); f.pos = posSnap(); f.rep = repSnap(); f.tools = player.tools.slice(); saveHome(f); STORE.set('pv.free', f);
  } else return;
  STORE.set('pv.last', gameMode); askPersist();
}
// once per device, on the first save: ask the browser not to evict the save when space runs low
function askPersist() {
  if (STORE.get('pv.persist', 0)) return; STORE.set('pv.persist', 1);
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* not supported */ }
}
// which mode Continue resumes: the last one played that has a save, or null
function savedMode() {
  const f = STORE.save('pv.free'), st = STORE.save('pv.story'), has = { free: !!f && typeof f.money === 'number', story: !!st && (Array.isArray(st.done) && st.done.some(Boolean) || !!st.pos) };
  const l = STORE.get('pv.last', 'free'); return has[l] ? l : has.free ? 'free' : has.story ? 'story' : null;
}

// ---------- session checkpoints ----------
// every CHECK.every s of active play, and when a mission is passed: save and say so, without stopping the game
const CHECK = { every: 150, t: 0, earned: 0, last: 0, chase: false };
function checkReset() { CHECK.chase = false; CHECK.t = 0; CHECK.earned = 0; CHECK.last = money; }
function checkTick(dt) {
  if (money > CHECK.last) CHECK.earned += money - CHECK.last; CHECK.last = money;
  if (SAFE.t > 0) SAFE.t -= dt; else if (wanted === 0 && !player.dead && !player.seq && player.sinceHurt > 5) { SAFE.t = 5; const f = player.inCar || player; SAFE.at = { x: f.x, y: f.y }; }
  ddaTick(dt); eventTick(dt);
  if (wanted > 0 && !CHECK.chase) flushSave(); // a police chase can be lost: save as it starts
  CHECK.chase = wanted > 0; POL.peak = wanted > 0 ? Math.max(POL.peak || 0, wanted) : 0;
  if (gameMode === 'daily') { dailyTick(dt); return; }
  if (player.dead || STORY.cut) return;
  CHECK.t += dt; if (CHECK.t >= CHECK.every) checkpoint();
}
function checkpoint() {
  if (money > CHECK.last) CHECK.earned += money - CHECK.last;
  notify(`Checkpoint \u2014 $${CHECK.earned.toLocaleString('en-US')} earned.`);
  PROG.dda.deaths = 0; award(30, 3); PROG.rolls++; const b = rollBonus(PROG.seed, PROG.rolls); if (b) giveBonus(b);
  progStore(); flushSave(); checkReset();
}

// ---------- progress: rank, district control, car collection, unlocks ----------
// pv.prog. A job is a passed mission, a cleared crew, a lost chase of 2+ stars, or a finished mystery call.
const PROG = (() => {
  const d = { v: SAVE_V, xp: 0, jobs: 0, control: [0, 0, 0, 0], cars: {}, seed: 0, rolls: 0, mystery: false, dda: { deaths: 0, aggr: 1, regen: 1, t3: 0, log: [] } };
  const s = STORE.save('pv.prog') || {}, p = Object.assign({}, d, s); p.dda = Object.assign({}, d.dda, s.dda); if (!Array.isArray(p.control) || p.control.length !== 4) p.control = d.control;
  if (!p.seed) p.seed = ((Date.now() ^ (performance.now() * 1000)) >>> 0) || 1; // one per save: rolls repeat for this save and nobody can guess them
  return p;
})();
function progStore() { STORE.set('pv.prog', PROG); }
const UNLOCKS = [[0, 'sedan'], [1, 'hatch'], [2, 'pickup'], [4, 'muscle'], [6, 'suv'], [9, 'sport'], [12, 'taxi'], [16, 'van'], [20, 'police'], [26, 'swat']]; // jobs needed, car
const AREAS = ['Downtown', 'Uptown', 'Suburbs', 'Coast'];
function areaIdx(x, y) { return coastal(x) ? 3 : distAt(x, y); }
function carName(t) { const n = CT[t].name; return /^(SUV|SWAT)/.test(n) ? n : n.toLowerCase(); }
function rankOf(xp) { let r = 1, need = 150, base = 0; while (xp >= base + need) { base += need; r++; need += 100; } return { r, left: base + need - xp, k: (xp - base) / need }; }
function isUnlocked(t) { const u = UNLOCKS.find(q => q[1] === t); return !!u && PROG.jobs >= u[0]; }
function nextUnlock() { const u = UNLOCKS.find(q => q[0] > PROG.jobs); if (!u) return null; const n = u[0] - PROG.jobs; return { text: `${n} more job${n > 1 ? 's' : ''} to unlock the ${carName(u[1])}`, k: PROG.jobs / u[0] }; }
function award(xp, ctl) {
  const a = rankOf(PROG.xp).r; PROG.xp += xp; const b = rankOf(PROG.xp).r, f = player.inCar || player, d = areaIdx(f.x, f.y);
  PROG.control[d] = Math.min(100, PROG.control[d] + ctl);
  if (b > a) { money += 50 * b; notify(`Rank ${b} \u00b7 +$${50 * b}`); }
}
function jobDone(name, xp) {
  if (name) notify(name); profAdd(-PROF.job); PROG.jobs++; award(xp || 100, 10);
  for (const u of UNLOCKS) if (u[0] === PROG.jobs) notify(`Unlocked: ${CT[u[1]].name} \u00b7 call it from the pause menu`);
  progStore(); saveSoon();
}
function gotCar(t) { if (PROG.cars[t]) return; PROG.cars[t] = 1; award(40, 4); notify(`New car: ${CT[t].name} (${Object.keys(PROG.cars).length}/${Object.keys(CT).length})`); progStore(); saveSoon(); }
// parks a car of this type on clear ground close to the player
function parkNear(type) {
  const f = player.inCar || player;
  for (let r = 80; r <= 240; r += 20) for (let k = 0; k < 16; k++) {
    const x = f.x + Math.cos(k * TAU / 16) * r, y = f.y + Math.sin(k * TAU / 16) * r, w = worldPush(x, y, 30);
    if (hyp(w[0], w[1]) > 0.5 || !los(f.x, f.y, x, y) || cars.some(c => hyp(c.x - x, c.y - y) < 66)) continue;
    const c = makeCar(type, x, y, Math.abs(x - XS[nearIdx(XS, x)]) < Math.abs(y - YS[nearIdx(YS, y)]) ? PI / 2 : 0, { parked: true }); c.temp = false; c.mine = true; return c;
  }
  return null;
}
function deliverCar(type) { // from the collection grid
  if (!isUnlocked(type) || wanted > 0 || player.seq || player.dead) return false;
  if (!parkNear(type)) return false; notify(`Your ${carName(type)} is parked nearby`); return true;
}
// the one thing to aim for next, and how close it is: a mission objective, a chapter, or an unlock
function nextGoal() {
  if (started && gameMode === 'daily') return dailyGoal();
  const story = started ? gameMode === 'story' : savedMode() === 'story';
  if (story) {
    const sv = started ? STORY.save : STORE.save('pv.story') || {}, done = MISSIONS.filter((m, i) => sv.done && sv.done[i]).length;
    const at = started ? STORY.M && { idx: STORY.M.idx, step: Math.max(0, STORY.M.i) } : sv.cur, m = at && MISSIONS[at.idx];
    if (m && m.steps[at.step]) return { text: started && STORY.objective() || m.steps[at.step].text || m.title, k: at.step / m.steps.length };
    const n = MISSIONS.findIndex((q, i) => !(sv.done && sv.done[i])); if (n >= 0) return { text: `Chapter ${n + 1}, ${MISSIONS[n].title}`, k: done / MISSIONS.length };
  }
  const u = nextUnlock(); if (u) return u;
  const r = rankOf(PROG.xp); return { text: `${r.left} XP to rank ${r.r + 1}`, k: r.k };
}

// ---------- checkpoint bonus ----------
// One checkpoint in four pays a bonus. The roll depends only on the save's seed and the checkpoint's number.
const BONUS = { chance: 0.25, table: [[0.45, 'cash'], [0.25, 'ammo'], [0.15, 'car'], [0.15, 'mystery']], cash: [100, 150, 200, 250, 300, 400], cars: ['sport', 'muscle', 'suv'] };
function rollBonus(seed, n) {
  const r = mulberry32((seed ^ Math.imul(n, 0x9E3779B1)) >>> 0); if (r() >= BONUS.chance) return null;
  let q = r(), kind = 'cash'; for (const [w, k] of BONUS.table) { if (q < w) { kind = k; break; } q -= w; }
  const of = a => a[Math.floor(r() * a.length)];
  return kind === 'cash' ? { kind, n: of(BONUS.cash) } : kind === 'ammo' ? { kind, n: 2 } : kind === 'car' ? { kind, type: of(BONUS.cars) } : { kind };
}
function giveBonus(b) {
  const cash = n => { money += n; notify(`Bonus: $${n}`); };
  if (b.kind === 'cash') cash(b.n);
  else if (b.kind === 'ammo') { const k = player.cur >= 0 ? player.cur : player.owned.indexOf(true); if (k < 0) { cash(150); return; } const a = player.ammo[k], w = WEAP[k]; a.res = Math.min(Math.max(a.res, w.res), a.res + w.mag * b.n); notify(`Bonus: ammo for the ${w.name}`); }
  else if (b.kind === 'car') { if (parkNear(b.type)) notify(`Bonus: a ${carName(b.type)} is parked nearby`); else cash(200); }
  else { PROG.mystery = true; notify('Bonus: someone will call you next time you play'); }
}
// the mystery call: a short, timed pick-up at the start of the next session. Missing it costs nothing.
const EVENT = { wait: 0, p: null, t: 0 };
function eventTick(dt) {
  if (STORY.M || STORY.cut || player.dead || gameMode === 'daily') return;
  if (EVENT.wait > 0) { if (wanted > 0) return; EVENT.wait -= dt; if (EVENT.wait <= 0) startEvent(); return; }
  const p = EVENT.p; if (!p) return;
  if (p.got) { EVENT.p = null; WAYPOINT = null; money += p.pay; notify(`Mystery call: +$${p.pay}`); jobDone(null, 120); return; }
  EVENT.t -= dt; if (EVENT.t <= 0) { const i = pickups.indexOf(p); if (i >= 0) pickups.splice(i, 1); EVENT.p = null; WAYPOINT = null; notify('The caller hung up. Maybe next time.'); }
}
function startEvent() {
  const r = mulberry32((PROG.seed ^ Math.imul(PROG.rolls + 7, 0x85EBCA6B)) >>> 0), f = player.inCar || player; PROG.mystery = false; progStore();
  for (let k = 0; k < 40; k++) {
    const a = r() * TAU, d = 600 + r() * 600, g = openGround(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d); if (!g) continue;
    EVENT.p = { x: g.x, y: g.y, type: 'pkg', label: 'package', t: 0, pay: 300 + 50 * Math.floor(r() * 5) }; EVENT.t = 150; pickups.push(EVENT.p); WAYPOINT = { x: g.x, y: g.y };
    notify('Mystery call: grab the package before the line goes dead'); return;
  }
}

// ---------- dynamic difficulty ----------
// Three knock-outs in a row (no checkpoint between them) ease the police and speed up healing; five minutes at 3+ stars
// makes the police a little sharper. Capped both ways, kept in the save, logged to the console, never shown to the player.
const DDA = { deaths: 3, down: 0.12, up: 0.1, min: 0.76, max: 1.3, regenMax: 1.24, hold: 300 };
function ddaAggr() { return gameMode === 'daily' ? 1 : PROG.dda.aggr; } // the daily run is the same for everyone
function ddaRegen() { return gameMode === 'daily' ? 1 : PROG.dda.regen; }
function ddaSet(why, aggr, regen) {
  const D = PROG.dda; D.aggr = Math.round(clamp(aggr, DDA.min, DDA.max) * 100) / 100; D.regen = Math.round(clamp(regen, 1, DDA.regenMax) * 100) / 100;
  D.log.push([new Date().toISOString().slice(0, 16), why, D.aggr, D.regen]); if (D.log.length > 40) D.log.shift();
  console.log(`[dda] ${why}: aggression ${D.aggr}, regen ${D.regen}`); progStore();
}
function ddaKO() { const D = PROG.dda; if (gameMode === 'daily') return; D.t3 = 0; if (++D.deaths >= DDA.deaths) { D.deaths = 0; ddaSet('3 knock-outs', D.aggr - DDA.down, D.regen + DDA.down); } }
function ddaTick(dt) { const D = PROG.dda; if (gameMode === 'daily' || player.dead || wanted < 3) { D.t3 = 0; return; } D.t3 += dt; if (D.t3 >= DDA.hold) { D.t3 = 0; ddaSet('5 min at 3+ stars', D.aggr + DDA.up, D.regen); } }

// ---------- daily run ----------
// One run a day that starts the same for everybody: the date seeds the start point, the parked cars, the traffic and the people.
// The city itself never changes. Five minutes or one knock-out; the best run of the day stays on this device.
const DAILY = { force: null, len: 300, t: 0, stars: 0, cash: 0, last: 0, over: true, day: '' };
function dayKey() { if (DAILY.force) return DAILY.force; const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; }
function daySeed(k) { let h = 2166136261; for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619); return h >>> 0; }
function withSeed(seed, fn) { const r = Math.random; Math.random = mulberry32(seed); try { return fn(); } finally { Math.random = r; } }
function dailyStart() {
  let g = null; for (let k = 0; k < 20 && !g; k++) g = openGround(XS[ri(1, NX - 2)] + PO, YS[ri(1, NY - 2)] + PO);
  g = g || SPAWN; player.x = g.x; player.y = g.y; player.a = 0; cam.x = g.x; cam.y = g.y; cam.zoom = 1.3;
  money = 0; moneyShown = 0; player.owned[0] = true; player.ammo[0] = { mag: WEAP[0].mag, res: WEAP[0].mag * 2 }; STORY.end();
  Object.assign(DAILY, { t: 0, stars: 0, cash: 0, last: 0, over: false, day: dayKey() });
}
function dailyScore() { return DAILY.stars * 1000 + DAILY.cash + Math.floor(DAILY.t) * 5; }
function dailyBest() { const d = STORE.get('pv.daily', null); return d && d.day === dayKey() && d.best ? d.best : null; }
function dailyTick(dt) {
  if (DAILY.over) return; DAILY.stars = Math.max(DAILY.stars, wanted); if (money > DAILY.last) DAILY.cash += money - DAILY.last; DAILY.last = money;
  if (!player.dead) { DAILY.t += dt; if (DAILY.t >= DAILY.len) dailyEnd(); }
}
function dailyCommit() {
  if (DAILY.over) return; DAILY.over = true; const b = dailyBest(), s = dailyScore(); DAILY.isBest = !b || s > b.score;
  if (DAILY.isBest) STORE.set('pv.daily', { v: SAVE_V, day: DAILY.day, best: { score: s, stars: DAILY.stars, cash: DAILY.cash, time: Math.floor(DAILY.t) } });
}
function dailyEnd() { if (gameMode !== 'daily' || DAILY.over) return; dailyCommit(); paused = true; audioPause(true); touchReset(); mouse.down = false; showUI('daily', 'daily'); }
function mmss(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function dailyText() { return `I reached ${DAILY.stars} star${DAILY.stars === 1 ? '' : 's'} in Port Valor \u2014 beat it. Daily run ${DAILY.day}: ${dailyScore().toLocaleString('en-US')} points, $${DAILY.cash.toLocaleString('en-US')} earned, ${mmss(DAILY.t)} survived.`; }
function dailyGoal() { const b = dailyBest(), s = dailyScore(); return b && !DAILY.over && s < b.score ? { text: `${(b.score - s).toLocaleString('en-US')} points to beat today's best`, k: s / b.score } : { text: `${mmss(DAILY.len - DAILY.t)} left on the daily run`, k: DAILY.t / DAILY.len }; }
// read a saved free-roam loadout; anything missing or malformed falls back to unarmed
function loadFreeLoadout(fr) {
  player.owned = WEAP.map((w, i) => !!(fr && Array.isArray(fr.owned) && fr.owned[i] === true));
  player.ammo = WEAP.map((w, i) => {
    const a = fr && Array.isArray(fr.ammo) && Array.isArray(fr.ammo[i]) ? fr.ammo[i] : null;
    if (!player.owned[i]) return { mag: 0, res: 0 };
    if (!a) return { mag: w.mag, res: w.mag };
    return { mag: clamp(Math.floor(+a[0] || 0), 0, w.mag), res: clamp(Math.floor(+a[1] || 0), 0, w.res) };
  });
}

// ---------- gun stores ----------
// Q5 prices. D4: free roam sells all four guns; story mode only sells ammo for guns a chapter has given you.
const GUN_PRICE = [400, 900, 1500, 1200], MAG_PRICE = [50, 80, 120, 100];
const shop = { open: false, store: null, btns: [], flash: 0, msg: '' };
function initCashiers() {
  const look = finishLook({ fem: false, skin: '#8d5a3c', hairC: '#151010', hair: 'buzz', top: 'shirt', topC: '#2d2d30', pantC: '#3a3328', shoeC: '#151515', build: 1.12, sh: 1.04, acc: null, speed: 40 });
  for (const s of GUNSTORES) { s.ped = makePed(look, s.cx, s.cy, false); s.ped.a = Math.atan2(s.ny, s.nx); s.ped.state = 'idle'; s.ped.npc = true; }
}
function nearStore() {
  const P = player; if (P.inCar || P.seq || P.dead || !started) return null;
  for (const s of GUNSTORES) if (hyp(P.x - s.x, P.y - s.y) < 35) return s;
  const h = homeSpot(); return h && hyp(P.x - h.x, P.y - h.y) < 35 && !(wanted > 0 && nearestEnterable()) ? h : null; // it is shut in a chase, so it must not stand between the player and a car
}
function faceCashiers() { // cashiers face the street, and turn to the player when they come close
  for (const s of GUNSTORES) {
    const p = s.ped; if (!p) continue; const d = hyp(player.x - p.x, player.y - p.y);
    const want = d < 90 && !player.inCar ? Math.atan2(player.y - p.y, player.x - p.x) : Math.atan2(s.ny, s.nx);
    p.a += wrapA(want - p.a) * 0.15; p.pose = null; p.moveAmt = 0;
  }
}
function storeLocked(k) { return gameMode === 'story' && !player.owned[k]; }
function openShop(s) {
  if (shop.open) return; if (s.home && wanted > 0) { notify('Lose the cops before going home'); return; }
  shop.open = true; shop.store = s; shop.msg = ''; shop.flash = 0; touchReset(); mouse.down = false; wheel.open = false; SND.ui(); }
function closeShop() { if (!shop.open) return; shop.open = false; shop.store = null; last = performance.now(); SND.uiBack(); }
// ---------- safehouse ----------
// A door near the free-roam spawn, and Cal's home in the story: heal, change clothes, put cash away, see where you stand.
// It opens in the gun store's window (shop.store.home), so it pauses the world and closes the same way. None in the daily run.
const HOME = { stash: 0, outfit: 0, free: { home: true, x: SPAWN.x + 120, y: SPAWN.y }, story: null };
function homeSpot() { if (gameMode === 'free') return HOME.free; if (gameMode !== 'story') return null; return HOME.story || (HOME.story = { home: true, x: LOC.home.x, y: LOC.home.y }); }
function wear(i) { HOME.outfit = OUTFITS[i] ? i : 0; player.look = finishLook(Object.assign({}, player.look, { topC: OUTFITS[HOME.outfit][1], pantC: OUTFITS[HOME.outfit][2] })); } // from the look already there, so it draws no random numbers and the daily run stays the same for everyone
function loadHome(s) { s = s || {}; HOME.stash = Math.floor(clamp(+s.stash || 0, 0, 1e9)); wear(+s.outfit || 0); } // from a save; anything malformed falls back to nothing stashed and the first outfit
function saveHome(s) { s.stash = HOME.stash; s.outfit = HOME.outfit; }
function homeHeal() { if (player.hp >= 100) return; player.hp = 100; SND.ui(); shopMsg('Rested. Health is full'); }
function homeWear() { wear((HOME.outfit + 1) % OUTFITS.length); saveSoon(); SND.ui(); shopMsg(OUTFITS[HOME.outfit][0]); }
function homeCash(put) { // the hospital takes its share of the cash in hand, never of the stash
  const n = put ? money : HOME.stash; if (n <= 0) return; money += put ? -n : n; HOME.stash += put ? n : -n; saveSoon(); SND.cash(); shopMsg(`$${n.toLocaleString('en-US')} ${put ? 'put away' : 'taken out'}`);
}

function toolLocked(k) { return gameMode === 'story' && !player.tools[k]; } // story: tools come from chapters, like the guns
function buyTool(k) {
  if (player.tools[k]) return;
  if (toolLocked(k)) { shopMsg(`Comes with chapter ${SEC.chapter[k] + 1}`); SND.click(); return; }
  if (money < SEC.price[k]) { shopMsg('Not enough cash'); SND.click(); return; }
  money -= SEC.price[k]; player.tools[k] = true; saveSoon(); SND.cash(); shopMsg('Bought the ' + SEC.names[k]); notify(`${SEC.names[k]} bought \u00b7 -$${SEC.price[k]}`);
}
function loadTools(a) { player.tools = SEC.names.map((n, i) => !!(Array.isArray(a) && a[i] === true)); }
function shopMsg(t) { shop.msg = t; shop.flash = 1.6; }
function buyGun(k) {
  if (player.owned[k]) return;
  if (storeLocked(k)) { shopMsg('Locked: not available yet'); SND.click(); return; }
  if (money < GUN_PRICE[k]) { shopMsg('Not enough cash'); SND.click(); return; }
  money -= GUN_PRICE[k]; player.owned[k] = true; const w = WEAP[k]; player.ammo[k] = { mag: w.mag, res: w.mag };
  selectWeapon(k); saveSoon(); SND.cash(); shopMsg('Bought the ' + w.name); notify(`${w.name} bought · -$${GUN_PRICE[k]}`);
  if (gameMode === 'story') STORY.persist();
}
function buyAmmo(k) {
  if (!player.owned[k]) return;
  const w = WEAP[k], am = player.ammo[k];
  if (am.res >= w.res) { shopMsg('Ammo is full'); SND.click(); return; }
  if (money < MAG_PRICE[k]) { shopMsg('Not enough cash'); SND.click(); return; }
  money -= MAG_PRICE[k]; am.res = Math.min(w.res, am.res + w.mag); SND.cash(); shopMsg(`+${w.mag} rounds for the ${w.name}`);
  if (gameMode === 'story') STORY.persist();
}
addEventListener('pagehide', flushSave);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });

// ---------- loop ----------
let last = performance.now(), renderedPaused = false, playT = 0;
const againBtn = document.getElementById('again'); let againOn = false;
function frame(now) {
  if (SET.cap30 && now - last < 30) { requestAnimationFrame(frame); return; } // 30 fps cap: skip every other display frame
  const rdt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!STEPPER.on) tick(rdt, now);
  requestAnimationFrame(frame);
}
// one step of the whole game: input, simulation, drawing, sound, autosave
function tick(rdt, now) {
  frameNo++; hudDt = rdt;
  if (DESK.on) return; // the teacher screen: nothing moves, draws or sounds
  if (keysPressed.KeyR && retryReady()) { delete keysPressed.KeyR; retryNow(); }
  const ag = retryReady(); if (ag !== againOn) { againOn = ag; againBtn.classList.toggle('on', ag); }
  perfTick(rdt);
  if (!started) { menuTick(rdt); render(); renderedPaused = false; }
  else if (!paused && (shop.open || fmap.open)) { faceCashiers(); render(); renderedPaused = false; } // the store menu and the full map pause the world
  else if (!paused) {
    timeScale = lerp(timeScale, wheel.open ? 0.15 : (player.dead ? 0.4 : 1), 0.2);
    update(rdt * timeScale); checkTick(rdt); render(); renderedPaused = false;
    if (!playT) { playT = now; console.log(`[start] playable ${Math.round(performance.now())} ms after page start`); }
  } else if (!renderedPaused) { render(); renderedPaused = true; }
  audioUpdate(rdt); saveTick(rdt);
  mouse.clicked = false; TC.pick = null; for (const k in keysPressed) delete keysPressed[k];
}
addEventListener('keydown', e => { if (e.code === 'Tab' && started && !paused && !e.repeat && !STORY.cut) openWheel(true); });

// ---------- test hooks ----------
// For the scripts in tests/ only: nothing in the game calls these two. The shape of the probe is in DECISIONS.md.
const STEPPER = { on: false };
// plain JSON copy of the game state. Reads only: calling it never changes the game.
window.__pvProbe = function () {
  const r2 = v => Math.round(v * 100) / 100, c = player.inCar, M = STORY.M, frozen = paused || DESK.on || shop.open || fmap.open;
  let cops = 0, down = 0; for (const p of peds) { if (p.dead) down++; else if (p.isCop) cops++; }
  return {
    v: 1, state: !started ? 'menu' : frozen ? 'paused' : gameMode, mode: gameMode,
    overlay: DESK.on ? 'notes' : shop.open ? (shop.store && shop.store.home ? 'safehouse' : 'shop') : fmap.open ? 'map' : paused ? 'pause' : STORY.cut ? 'cutscene' : wheel.open ? 'wheel' : null,
    time: r2(gameTime), frame: frameNo,
    x: r2(player.x), y: r2(player.y), angle: r2(player.a), health: r2(player.hp), armour: r2(player.armor), dead: !!player.dead, action: player.seq ? player.seq.type + ':' + player.seq.phase : null,
    weapon: player.cur, ammo: player.ammo.map(a => [a.mag, a.res]), owned: player.owned.slice(), money, wanted, heat: r2(heat),
    inCar: !!c, car: c ? { type: c.type, x: r2(c.x), y: r2(c.y), angle: r2(c.a), speed: r2(c.speed), hp: r2(c.hp), security: c.T.sec, tracker: c.trackT === null ? null : r2(c.trackT) } : null, tools: player.tools.slice(), stash: HOME.stash, outfit: HOME.outfit,
    mission: M ? { id: M.def.id, index: M.idx, step: M.i, steps: M.def.steps.length, type: M.s ? M.s.t : null, objective: STORY.objective() } : null, offer: STORY.offer, failed: STORY.failInfo ? STORY.failInfo.reason : null,
    profile: { tier: profTier(), name: PROF.tiers[profTier()], score: r2(PRO.score), civilians: PRO.civ, police: PRO.cop, alreadyDown: PRO.down, reckless: PRO.reckless, locked: PRO.lock },
    peds: peds.length, cops, down, cars: cars.length, particles: parts.length, district: AREAS[areaIdx((c || player).x, (c || player).y)],
    hud: { density: SET.discreet ? 'discreet' : hudDensity(), drawn: HUDL.drawn.slice() },
    districts: { Downtown: r2(DIST[0]), Uptown: r2(DIST[1]), Suburbs: r2(DIST[2]), Coast: r2(DIST[3]) },
    renderScale: RS, dpr: r2(DPR), quality: Q.name,
  };
};
// runs the update and render loop for ms of simulated time in fixed steps, at once and without requestAnimationFrame.
// From the first call the live loop stands still, so only these steps move the game; __pvAdvance(false) starts it again.
window.__pvAdvance = function (ms, stepMs = 1000 / 60) {
  if (ms === false) { STEPPER.on = false; last = performance.now(); return 0; }
  STEPPER.on = true; const n = Math.max(0, Math.round(ms / stepMs)); for (let i = 0; i < n; i++) tick(stepMs / 1000, performance.now());
  return n * stepMs;
};

// ---------- init ----------
genWorld();
initCashiers();
renderMinimap();
// world checksum: identical on every load now that generation only uses the seeded stream
const WORLD_SUM = (() => {
  let bs = 0, ts = 0, ps = 0; for (const b of buildings) bs += b.x * 3 + b.y * 7 + b.w + b.h + b.H; for (const t of trees) ts += t.x + t.y; for (const q of props) ps += q.x + q.y;
  return { buildings: buildings.length, trees: trees.length, props: props.length, spots: parkSpots.length, bsum: Math.round(bs), tsum: Math.round(ts), psum: Math.round(ps) };
})();
console.log('[world] ' + JSON.stringify(WORLD_SUM));
spawnParked();
cam.x = SPAWN.x - 300; cam.y = MENU_Y; cam.zoom = 0.95;
populate(cam.x, cam.y);
document.getElementById('load').textContent = `${buildings.length} buildings · ${trees.length} trees · ${cars.length} parked cars`;
if (document.fonts && document.fonts.load) document.fonts.load('40px Anton').catch(() => {});
requestAnimationFrame(frame);
