'use strict';
// ================= TOUCH: virtual sticks and buttons for tablets =================
// Left half: floating move stick (on foot it walks, sprints when pushed fully; in a car the car drives toward
// the direction you point). Right half: floating aim stick (aims, fires past the ring). Buttons sit above it.
const TC = { used: false, mouseT: 0, move: stk(), aim: stk(), held: {}, list: [], fire: false, aimA: 0, lock: null, one: { on: false, id: null }, tapUntil: 0, pick: null, side: 1 };
function stk() { return { id: null, bx: 0, by: 0, x: 0, y: 0, dx: 0, dy: 0, mag: 0, a: 0, on: false }; }
function touchOn() {
  if (SET.touch === 'on') return true; if (SET.touch === 'off') return false;
  return TC.used || IS_TOUCH;
}
function stickR() { return clamp(Math.min(VW, VH) * 0.1, 48, 72); }
function mmR() { return VW < 560 ? 52 : Math.min(VW, VH) < 700 ? 74 : 98; }
// ---------- one-hand scheme ----------
// Everything happens on one pad at the bottom, under the thumb. On foot: drag walks, a tap attacks with auto-aim, a swipe up
// enters or leaves. In a car: holding the left, middle or right of the pad drives that way, pulling down brakes and reverses.
// On screens wider than the pad it sits in the corner of whichever hand touched last.
const ONE = { w: 380, h: 320, tapMs: 240, tapMove: 14, flick: 48, pull: 42, fireMs: 200 };
function oneHand() { return SET.scheme === 'one' || (SET.scheme !== 'two' && Math.min(VW, VH) < 600); }
function onePad() { const w = Math.min(VW, ONE.w), h = Math.min(VH * 0.62, ONE.h), side = VW <= ONE.w * 1.2 ? 1 : TC.side; return { x: side < 0 ? 0 : VW - w, y: VH - h, w, h, side }; }
function oneStart(id, x, y, t) { // t = the event's own time, so a slow frame does not turn a quick tap or swipe into a hold
  const p = onePad(); if (VW > ONE.w * 1.2 && (x < p.x || x > p.x + p.w)) TC.side = x < VW / 2 ? -1 : 1;
  TC.one = { on: true, id, x0: x, y0: y, x, y, t0: t, far: 0, px: player.x, py: player.y }; if (!player.inCar) startStick(TC.move, id, x, y);
}
// what a swipe up uses: the shop or car in reach where the thumb went down, because the swipe itself walks a few steps
function pickFrom(x, y) {
  const P = player, ox = P.x, oy = P.y; if (hyp(ox - x, oy - y) > 90) return null; // moved by something else
  P.x = x; P.y = y; const k = { store: nearStore(), car: nearestEnterable() }; P.x = ox; P.y = oy; return k;
}
function oneEnd(t) {
  const O = TC.one, held = t - O.t0, dx = O.x - O.x0, dy = O.y - O.y0; O.on = false; endStick(TC.move);
  if (held > ONE.tapMs * 1.6) return;
  if (dy < -ONE.flick && Math.abs(dx) < -dy) { keysPressed.KeyF = true; if (!player.inCar) TC.pick = pickFrom(O.px, O.py); return; }
  if (O.far < ONE.tapMove && held <= ONE.tapMs) TC.tapUntil = performance.now() + ONE.fireMs;
}
// steering from the thumb's place on the pad: a dead middle for straight on, full lock near the edges
function oneSteer() {
  const O = TC.one, p = onePad(), u = clamp((O.x - (p.x + p.w / 2)) / (p.w * 0.36), -1, 1), d = 0.22;
  return { st: Math.abs(u) < d ? 0 : (u - Math.sign(u) * d) / (1 - d), brake: O.y - O.y0 > ONE.pull };
}
// the threat to shoot: the nearest hostile in range and in sight, whatever way the player faces. Never a bystander.
function nearestThreat(ox, oy, range) {
  let best = null, bd = range;
  for (const p of peds) { if (p.dead || p.npc || p.state === 'dragged' || !(p.gang || p.target || (p.isCop && wanted > 0))) continue; const d = hyp(p.x - ox, p.y - oy); if (d < bd && los(ox, oy, p.x, p.y)) { bd = d; best = p; } }
  return best;
}
function deskRect() { const r = pauseRect(); return { x: r.x, y: r.y + r.h + 10, w: r.w, h: r.h }; } // the notes button, under II
function pauseRect() { const R = mmR(); return { x: 22 + R * 2 + 26, y: 22, w: 46, h: 46 }; }
function touchButtons() {
  const L = [], R = stickR(), bx = VW - 70, by = VH - R * 2 - 130;
  if (!started || player.dead || (typeof STORY !== 'undefined' && STORY.cut)) return L;
  if (oneHand()) { // small buttons along the top edge of the pad
    const p = onePad(), y = p.y + 4, s = p.side, x = k => s < 0 ? 34 + k * 62 : VW - 34 - k * 62;
    if (player.owned.some(Boolean)) { L.push({ id: 'reload', x: x(0), y, r: 24, label: 'RELOAD', key: 'KeyR', sm: true }); L.push({ id: 'swap', x: x(1), y, r: 24, label: 'SWAP', act: swapWeapon, sm: true }); }
    else L.push({ id: 'reload', x: x(0), y, r: 24, label: 'RELOAD', key: 'KeyR', sm: true });
    if (player.inCar) L.push({ id: 'radio', x: x(2), y, r: 24, label: 'RADIO', key: 'KeyQ', sm: true });
    return L;
  }
  if (player.inCar) {
    L.push({ id: 'exit', x: bx, y: by, r: 38, label: 'EXIT', key: 'KeyF' });
    L.push({ id: 'horn', x: bx - 96, y: by + 34, r: 30, label: 'HORN', key: 'KeyH' });
    L.push({ id: 'radio', x: bx - 170, y: by + 96, r: 27, label: 'RADIO', key: 'KeyQ' });
    L.push({ id: 'hb', x: VW - R * 2 - 150, y: VH - 66, r: 40, label: 'DRIFT', hold: 'Space' });
    L.push({ id: 'brake', x: VW - R * 2 - 250, y: VH - 66, r: 40, label: 'BRAKE', hold: 'KeyS' });
    if (player.inCar.isCop) L.push({ id: 'siren', x: bx - 96, y: by - 56, r: 26, label: 'SIREN', key: 'KeyG' });
  } else if (!player.seq) {
    const c = nearStore() ? null : nearestEnterable();
    if (nearStore()) L.push({ id: 'shop', x: bx, y: by, r: 42, label: nearStore().home ? 'HOME' : 'SHOP', key: 'KeyF', hot: true });
    if (c) L.push({ id: 'enter', x: bx, y: by, r: 42, label: c.driver ? 'HIJACK' : carLocked(c) ? 'LOCKED' : 'ENTER', key: 'KeyF', hot: true });
    L.push({ id: 'reload', x: bx - 96, y: by + 34, r: 30, label: 'RELOAD', key: 'KeyR' });
    L.push({ id: 'sprint', x: bx - 170, y: by + 96, r: 27, label: 'RUN', hold: 'ShiftLeft' });
  }
  return L;
}
function swapWeapon() { let k = player.cur; for (let i = 0; i < 5; i++) { k = k >= 3 ? -1 : k + 1; if (k < 0 || player.owned[k]) break; } selectWeapon(k); }
function startStick(s, id, x, y) { s.id = id; s.on = true; s.bx = x; s.by = y; moveStick(s, x, y); }
function moveStick(s, x, y) {
  const R = stickR(); let dx = x - s.bx, dy = y - s.by, d = hyp(dx, dy);
  if (d > R * 1.3) { const k = (d - R * 1.3) / d; s.bx += dx * k; s.by += dy * k; dx = x - s.bx; dy = y - s.by; d = hyp(dx, dy); }
  s.x = x; s.y = y; s.mag = Math.min(1, d / R); s.a = Math.atan2(dy, dx); s.dx = d > 0 ? dx / d : 0; s.dy = d > 0 ? dy / d : 0;
}
function endStick(s) { s.on = false; s.id = null; s.mag = 0; }
function touchStart(e) {
  e.preventDefault(); wantAudio(); TC.used = true;
  for (const t of e.changedTouches) {
    const x = t.clientX, y = t.clientY; mouse.x = x; mouse.y = y;
    if (!started || paused) continue;
    if (STORY.cut) { STORY.tap(x, y); continue; }
    if (fmap.open) { mapPointerDown(t.identifier, x, y); continue; }
    if (wheel.open || shop.open) { onHudClick(); continue; }
    if (onMinimap(x, y)) { openMap(); continue; }
    const sp = shopPromptRect; if (sp && x > sp.x && x < sp.x + sp.w && y > sp.y && y < sp.y + sp.h) { const s = nearStore(); if (s) { openShop(s); continue; } }
    const pr = pauseRect(); if (x > pr.x - 8 && x < pr.x + pr.w + 8 && y > pr.y - 8 && y < pr.y + pr.h + 8) { openPause(); continue; }
    if (onHudBtn(x, y)) { cycleHud(); continue; }
    const dr = deskRect(); if (x > dr.x - 5 && x < dr.x + dr.w + 8 && y > dr.y - 2 && y < dr.y + dr.h + 6) { deskOn(); continue; }
    const r = hudWeapRect; if (!player.dead && x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) { openWheel(false); continue; }
    const b = TC.list.find(q => hyp(x - q.x, y - q.y) < q.r + 12);
    if (b) { TC.held[t.identifier] = b; if (b.key) keysPressed[b.key] = true; if (b.hold) keys[b.hold] = true; if (b.act) b.act(); b.down = true; continue; }
    if (oneHand()) { if (!TC.one.on && !player.dead && y > VH * 0.3) oneStart(t.identifier, x, y, e.timeStamp); continue; }
    if (x < VW * 0.5) { if (!TC.move.on && y > mmR() * 2 + 40) startStick(TC.move, t.identifier, x, y); }
    else if (!TC.aim.on && y > VH * 0.25) startStick(TC.aim, t.identifier, x, y);
  }
}
function touchMoveEv(e) {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (TC.one.on && TC.one.id === t.identifier) { const O = TC.one; O.x = t.clientX; O.y = t.clientY; O.far = Math.max(O.far, hyp(O.x - O.x0, O.y - O.y0)); }
    if (TC.move.id === t.identifier) moveStick(TC.move, t.clientX, t.clientY);
    else if (TC.aim.id === t.identifier) moveStick(TC.aim, t.clientX, t.clientY);
    else if (fmap.open) mapPointerMove(t.identifier, t.clientX, t.clientY);
    else if (wheel.open) { mouse.x = t.clientX; mouse.y = t.clientY; }
  }
}
function touchEnd(e) {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (TC.one.on && TC.one.id === t.identifier) { if (e.type === 'touchcancel') { TC.one.on = false; endStick(TC.move); } else oneEnd(e.timeStamp); }
    if (TC.move.id === t.identifier) endStick(TC.move);
    if (TC.aim.id === t.identifier) endStick(TC.aim);
    const b = TC.held[t.identifier]; if (b) { if (b.hold) keys[b.hold] = false; delete TC.held[t.identifier]; }
    if (fmap.open) mapPointerUp(t.identifier, t.clientX, t.clientY);
  }
}
cv.addEventListener('touchstart', touchStart, { passive: false });
cv.addEventListener('touchmove', touchMoveEv, { passive: false });
cv.addEventListener('touchend', touchEnd, { passive: false });
cv.addEventListener('touchcancel', touchEnd, { passive: false });
function touchReset() { TC.one.on = false; TC.tapUntil = 0; endStick(TC.move); endStick(TC.aim); for (const id in TC.held) { const b = TC.held[id]; if (b.hold) keys[b.hold] = false; } TC.held = {}; TC.fire = false; TC.lock = null; }

// aim assist: nudge the aim toward the most threatening target inside a small cone
function assistAim(ox, oy, a, range) {
  let best = null, bs = 0.3;
  for (const p of peds) {
    if (p.dead || p.npc || p.state === 'dragged') continue;
    const dx = p.x - ox, dy = p.y - oy; if (Math.abs(dx) > range || Math.abs(dy) > range) continue;
    const d = hyp(dx, dy); if (d > range || d < 10) continue;
    const da = Math.abs(wrapA(Math.atan2(dy, dx) - a)); if (da > 0.32) continue;
    const hostile = p.gang || p.target || (p.isCop && wanted > 0);
    const sc = da * (hostile ? 0.55 : 1.3) + d / range * 0.08;
    if (sc < bs && los(ox, oy, p.x, p.y)) { bs = sc; best = p; }
  }
  return best;
}
// called from updatePlayer each frame while touch controls are active
function touchAim(ox, oy) {
  const A = TC.aim; TC.fire = false; TC.lock = null;
  if (oneHand()) {
    if (performance.now() > TC.tapUntil) return null;
    const range = player.cur < 0 ? 90 : WEAP[player.cur].range * 0.85, h = player.inCar ? player.inCar.a : player.a, t = nearestThreat(ox, oy, range) || assistAim(ox, oy, h, range);
    TC.lock = t; TC.aimA = t ? Math.atan2(t.y - oy, t.x - ox) : h; TC.fire = true; return TC.aimA;
  }
  if (!A.on || A.mag < 0.18) return null;
  let a = A.a; const tgt = assistAim(ox, oy, a, player.cur < 0 ? 90 : WEAP[player.cur].range * 0.8);
  if (tgt) { a = Math.atan2(tgt.y - oy, tgt.x - ox); TC.lock = tgt; }
  TC.aimA = a; TC.fire = A.mag > 0.62;
  return a;
}

// ---------- drawing ----------
function drawTouch() {
  TC.list = touchButtons();
  const R = stickR();
  ctx.save(); ctx.lineWidth = 2;
  const ring = (x, y, r, fill, stroke) => { circ(ctx, x, y, r); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.stroke(); };
  const one = oneHand(); if (one) drawOnePad(ring); else {
  // move stick
  const M = TC.move, mx = M.on ? M.bx : R + 54, my = M.on ? M.by : VH - R - 54;
  ring(mx, my, R, M.on ? 'rgba(0,0,0,.28)' : 'rgba(0,0,0,.14)', M.on ? 'rgba(255,255,255,.45)' : 'rgba(255,255,255,.18)');
  const kx = M.on ? mx + M.dx * M.mag * R : mx, ky = M.on ? my + M.dy * M.mag * R : my;
  ring(kx, ky, R * 0.42, M.on ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.22)', 'rgba(0,0,0,.25)');
  if (!M.on) { ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.font = `14px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(player.inCar ? 'STEER' : 'MOVE', mx, my - R - 10); }
  // aim stick
  const A = TC.aim, ax = A.on ? A.bx : VW - R - 54, ay = A.on ? A.by : VH - R - 54;
  ring(ax, ay, R, A.on ? 'rgba(0,0,0,.28)' : 'rgba(0,0,0,.14)', A.on ? 'rgba(255,255,255,.45)' : 'rgba(255,255,255,.18)');
  ctx.strokeStyle = TC.fire ? 'rgba(255,90,60,.85)' : 'rgba(255,255,255,.22)'; ctx.setLineDash([4, 5]); circ(ctx, ax, ay, R * 0.62); ctx.stroke(); ctx.setLineDash([]);
  const qx = A.on ? ax + A.dx * A.mag * R : ax, qy = A.on ? ay + A.dy * A.mag * R : ay;
  ring(qx, qy, R * 0.42, TC.fire ? 'rgba(255,110,80,.75)' : A.on ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.22)', 'rgba(0,0,0,.25)');
  if (!A.on) { ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.font = `14px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('AIM · FIRE', ax, ay - R - 10); }
  }
  // buttons
  for (const b of TC.list) {
    const down = Object.values(TC.held).some(h => h.id === b.id);
    ring(b.x, b.y, b.r, down ? 'rgba(255,255,255,.55)' : b.hot ? 'rgba(242,168,58,.85)' : 'rgba(0,0,0,.42)', b.hot ? '#ffd28a' : 'rgba(255,255,255,.4)');
    ctx.fillStyle = down || b.hot ? '#111' : '#fff'; ctx.font = `${b.r > 34 ? 17 : b.sm ? 11 : 14}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x, b.y + 1);
  }
  ctx.restore(); ctx.textBaseline = 'alphabetic';
}

function drawOnePad(ring) {
  const p = onePad(), O = TC.one, cx = p.x + p.w / 2, cy = p.y + p.h * 0.62, car = player.inCar;
  if (player.dead) return;
  if (car) { // three zones: the lit one is the way the car is being driven
    const s = O.on ? oneSteer() : null, z = !s ? -1 : s.brake ? 3 : s.st < 0 ? 0 : s.st > 0 ? 2 : 1;
    [-1, 0, 1].forEach((k, i) => {
      const x = cx + k * p.w * 0.33; ring(x, cy, 34, z === i ? 'rgba(255,255,255,.4)' : 'rgba(0,0,0,.22)', 'rgba(255,255,255,.35)');
      ctx.save(); ctx.translate(x, cy); ctx.rotate(k * PI / 2); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(11, 9); ctx.lineTo(-11, 9); ctx.fill(); ctx.restore();
    });
    ctx.fillStyle = z === 3 ? '#fff' : 'rgba(255,255,255,.55)'; ctx.font = `13px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('PULL DOWN TO BRAKE', cx, cy + 58);
  } else {
    const M = TC.move, on = M.on && M.mag > 0.12, x = on ? M.bx : cx, y = on ? M.by : cy;
    ring(x, y, 46, on ? 'rgba(0,0,0,.28)' : 'rgba(0,0,0,.16)', on ? 'rgba(255,255,255,.45)' : 'rgba(255,255,255,.25)');
    ring(on ? x + M.dx * M.mag * 46 : x, on ? y + M.dy * M.mag * 46 : y, 19, 'rgba(255,255,255,.4)', 'rgba(0,0,0,.25)');
    if (!on) { ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.font = `13px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(player.cur < 0 ? 'DRAG · TAP TO PUNCH' : 'DRAG · TAP TO SHOOT', cx, cy + 66); }
  }
  // what a swipe up does right now
  const c = car || player.seq ? null : nearestEnterable(), t = car ? 'SWIPE UP: GET OUT' : player.seq ? '' : nearStore() ? (nearStore().home ? 'SWIPE UP: SAFEHOUSE' : 'SWIPE UP: GUN STORE') : c ? (c.driver ? 'SWIPE UP: TAKE CAR' : carLocked(c) ? 'NEEDS A KEY CLONER' : 'SWIPE UP: GET IN') : '';
  if (t) { ctx.font = `15px ${FONT}`; const w = ctx.measureText(t).width + 26, y = cy - 74; ctx.fillStyle = car ? 'rgba(0,0,0,.4)' : 'rgba(242,168,58,.9)'; rr(ctx, cx - w / 2, y - 14, w, 28, 14); ctx.fill(); ctx.fillStyle = car ? '#fff' : '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, cx, y + 1); ctx.textBaseline = 'alphabetic'; }
}
