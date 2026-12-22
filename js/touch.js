'use strict';
// ================= TOUCH: virtual sticks and buttons for tablets =================
// Left half: floating move stick (on foot it walks, sprints when pushed fully; in a car the car drives toward
// the direction you point). Right half: floating aim stick (aims, fires past the ring). Buttons sit above it.
const TC = { used: false, mouseT: 0, move: stk(), aim: stk(), held: {}, list: [], fire: false, aimA: 0, lock: null };
function stk() { return { id: null, bx: 0, by: 0, x: 0, y: 0, dx: 0, dy: 0, mag: 0, a: 0, on: false }; }
function touchOn() {
  if (SET.touch === 'on') return true; if (SET.touch === 'off') return false;
  return TC.used || IS_TOUCH;
}
function stickR() { return clamp(Math.min(VW, VH) * 0.1, 48, 72); }
function mmR() { return Math.min(VW, VH) < 700 ? 74 : 98; }
function deskRect() { const r = pauseRect(); return { x: r.x, y: r.y + r.h + 10, w: r.w, h: r.h }; } // the notes button, under II
function pauseRect() { const R = mmR(); return { x: 22 + R * 2 + 26, y: 22, w: 46, h: 46 }; }
function touchButtons() {
  const L = [], R = stickR(), bx = VW - 70, by = VH - R * 2 - 130;
  if (!started || player.dead || (typeof STORY !== 'undefined' && STORY.cut)) return L;
  if (player.inCar) {
    L.push({ id: 'exit', x: bx, y: by, r: 38, label: 'EXIT', key: 'KeyF' });
    L.push({ id: 'horn', x: bx - 96, y: by + 34, r: 30, label: 'HORN', key: 'KeyH' });
    L.push({ id: 'radio', x: bx - 170, y: by + 96, r: 27, label: 'RADIO', key: 'KeyQ' });
    L.push({ id: 'hb', x: VW - R * 2 - 150, y: VH - 66, r: 40, label: 'DRIFT', hold: 'Space' });
    L.push({ id: 'brake', x: VW - R * 2 - 250, y: VH - 66, r: 40, label: 'BRAKE', hold: 'KeyS' });
    if (player.inCar.isCop) L.push({ id: 'siren', x: bx - 96, y: by - 56, r: 26, label: 'SIREN', key: 'KeyG' });
  } else if (!player.seq) {
    const c = nearStore() ? null : nearestEnterable();
    if (nearStore()) L.push({ id: 'shop', x: bx, y: by, r: 42, label: 'SHOP', key: 'KeyF', hot: true });
    if (c) L.push({ id: 'enter', x: bx, y: by, r: 42, label: c.driver ? 'HIJACK' : 'ENTER', key: 'KeyF', hot: true });
    L.push({ id: 'reload', x: bx - 96, y: by + 34, r: 30, label: 'RELOAD', key: 'KeyR' });
    L.push({ id: 'sprint', x: bx - 170, y: by + 96, r: 27, label: 'RUN', hold: 'ShiftLeft' });
  }
  return L;
}
function startStick(s, id, x, y) { s.id = id; s.on = true; s.bx = x; s.by = y; moveStick(s, x, y); }
function moveStick(s, x, y) {
  const R = stickR(); let dx = x - s.bx, dy = y - s.by, d = hyp(dx, dy);
  if (d > R * 1.3) { const k = (d - R * 1.3) / d; s.bx += dx * k; s.by += dy * k; dx = x - s.bx; dy = y - s.by; d = hyp(dx, dy); }
  s.x = x; s.y = y; s.mag = Math.min(1, d / R); s.a = Math.atan2(dy, dx); s.dx = d > 0 ? dx / d : 0; s.dy = d > 0 ? dy / d : 0;
}
function endStick(s) { s.on = false; s.id = null; s.mag = 0; }
function touchStart(e) {
  e.preventDefault(); initAudio(); TC.used = true;
  for (const t of e.changedTouches) {
    const x = t.clientX, y = t.clientY; mouse.x = x; mouse.y = y;
    if (!started || paused) continue;
    if (STORY.cut) { STORY.tap(x, y); continue; }
    if (fmap.open) { mapPointerDown(t.identifier, x, y); continue; }
    if (wheel.open || shop.open) { onHudClick(); continue; }
    if (onMinimap(x, y)) { openMap(); continue; }
    const sp = shopPromptRect; if (sp && x > sp.x && x < sp.x + sp.w && y > sp.y && y < sp.y + sp.h) { const s = nearStore(); if (s) { openShop(s); continue; } }
    const pr = pauseRect(); if (x > pr.x - 8 && x < pr.x + pr.w + 8 && y > pr.y - 8 && y < pr.y + pr.h + 8) { openPause(); continue; }
    const dr = deskRect(); if (x > dr.x - 5 && x < dr.x + dr.w + 8 && y > dr.y - 2 && y < dr.y + dr.h + 8) { deskOn(); continue; }
    const r = hudWeapRect; if (!player.dead && x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) { openWheel(false); continue; }
    const b = TC.list.find(q => hyp(x - q.x, y - q.y) < q.r + 12);
    if (b) { TC.held[t.identifier] = b; if (b.key) keysPressed[b.key] = true; if (b.hold) keys[b.hold] = true; b.down = true; continue; }
    if (x < VW * 0.5) { if (!TC.move.on && y > mmR() * 2 + 40) startStick(TC.move, t.identifier, x, y); }
    else if (!TC.aim.on && y > VH * 0.25) startStick(TC.aim, t.identifier, x, y);
  }
}
function touchMoveEv(e) {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (TC.move.id === t.identifier) moveStick(TC.move, t.clientX, t.clientY);
    else if (TC.aim.id === t.identifier) moveStick(TC.aim, t.clientX, t.clientY);
    else if (fmap.open) mapPointerMove(t.identifier, t.clientX, t.clientY);
    else if (wheel.open) { mouse.x = t.clientX; mouse.y = t.clientY; }
  }
}
function touchEnd(e) {
  e.preventDefault();
  for (const t of e.changedTouches) {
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
function touchReset() { endStick(TC.move); endStick(TC.aim); for (const id in TC.held) { const b = TC.held[id]; if (b.hold) keys[b.hold] = false; } TC.held = {}; TC.fire = false; TC.lock = null; }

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
  // buttons
  for (const b of TC.list) {
    const down = Object.values(TC.held).some(h => h.id === b.id);
    ring(b.x, b.y, b.r, down ? 'rgba(255,255,255,.55)' : b.hot ? 'rgba(242,168,58,.85)' : 'rgba(0,0,0,.42)', b.hot ? '#ffd28a' : 'rgba(255,255,255,.4)');
    ctx.fillStyle = down || b.hot ? '#111' : '#fff'; ctx.font = `${b.r > 34 ? 17 : 14}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x, b.y + 1);
  }
  ctx.restore(); ctx.textBaseline = 'alphabetic';
}
