'use strict';
// ================= HUD: minimap, weapon panel + wheel, money, wanted stars =================
const FONT = 'Anton, Impact, Haettenschweiler, "Arial Narrow Bold", "Avenir Next Condensed", system-ui, Arial, sans-serif';
const wheel = { open: false, byTab: false, hover: null };
let hudWeapRect = { x: 0, y: 0, w: 0, h: 0 };
let notices = [], areaLabel = { text: '', sub: '', t: 0 }, carLabel = { text: '', t: 0 };
function notify(t) { notices.push({ t, life: 3 }); if (notices.length > 3) notices.shift(); }

// ---------- weapon icons (silhouettes, muzzle to the right, ~120x50 box) ----------
function weaponIcon(g, i, x, y, s, col) {
  g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = col; g.strokeStyle = col; g.lineJoin = 'round';
  const P = pts => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let k = 2; k < pts.length; k += 2) g.lineTo(pts[k], pts[k + 1]); g.closePath(); g.fill(); };
  if (i < 0) { // fist, knuckles to the right
    g.fillRect(-40, -9, 18, 20); rr(g, -24, -17, 42, 32, 10); g.fill(); rr(g, -18, 4, 30, 14, 7); g.fill();
    g.strokeStyle = (col === '#111' ? '#c8c8c8' : '#3a3a3a'); g.lineWidth = 2; g.lineCap = 'round';
    for (const ky of [-9, -1, 7]) { g.beginPath(); g.moveTo(6, ky); g.lineTo(16, ky); g.stroke(); }
    g.beginPath(); g.moveTo(-14, 5); g.lineTo(10, 5); g.stroke();
  } else if (i === 0) { // Glock
    P([-32, -15, 30, -15, 32, -13, 32, -4, -30, -4, -32, -6]);
    g.fillRect(-28, -4, 50, 5);
    P([-30, 0, -11, 0, -15, 24, -32, 24, -33, 21, -29, 6]);
    g.lineWidth = 3; g.beginPath(); g.moveTo(-11, 1); g.quadraticCurveTo(-7, 12, 4, 3); g.stroke();
    g.fillRect(-6, 0, 2.5, 6);
    g.fillStyle = g.strokeStyle = (col === '#111' ? '#c8c8c8' : '#3a3a3a'); g.lineWidth = 1.2; for (let k = -26; k < -14; k += 3) { g.beginPath(); g.moveTo(k, -13); g.lineTo(k, -6); g.stroke(); }
    g.fillRect(-27, 8, 9, 1.2); g.fillRect(-28, 13, 9, 1.2); g.fillRect(-29, 18, 9, 1.2);
  } else if (i === 1) { // SMG
    g.fillRect(-26, -12, 50, 12); g.fillRect(24, -9, 18, 5); g.fillRect(40, -11, 3, 8);
    g.fillRect(-22, -16, 7, 4); g.fillRect(14, -16, 4, 4);
    P([-4, 0, 5, 0, 9, 24, 1, 25]);
    P([-20, 0, -10, 0, -13, 17, -22, 17]);
    g.lineWidth = 3; g.strokeRect(-48, -10, 20, 12); g.fillRect(-50, -11, 4, 15);
    g.lineWidth = 2.5; g.beginPath(); g.moveTo(-10, 1); g.quadraticCurveTo(-6, 9, 0, 2); g.stroke();
  } else if (i === 2) { // AK-47
    P([-62, -7, -32, -10, -32, 1, -62, 11]);
    g.fillRect(-32, -11, 42, 11);
    g.fillRect(10, -10, 22, 8); g.fillRect(10, -14, 28, 3); g.fillRect(32, -8, 30, 3.5); g.fillRect(56, -14, 2.5, 6); g.fillRect(-4, -15, 3, 4);
    g.beginPath(); g.moveTo(-6, 0); g.quadraticCurveTo(-4, 16, 8, 27); g.lineTo(17, 22); g.quadraticCurveTo(6, 13, 5, 0); g.closePath(); g.fill();
    P([-26, 0, -17, 0, -21, 15, -30, 14]);
    g.lineWidth = 2.5; g.beginPath(); g.moveTo(-17, 1); g.quadraticCurveTo(-12, 9, -7, 1); g.stroke();
    g.fillStyle = g.strokeStyle = (col === '#111' ? '#c8c8c8' : '#3a3a3a'); g.fillRect(12, -8, 18, 1.4);
  } else { // Shotgun
    P([-64, -6, -32, -9, -32, 2, -64, 10]);
    g.fillRect(-32, -10, 26, 11);
    g.fillRect(-6, -9, 66, 4); g.fillRect(-6, -4, 54, 4);
    rr(g, 8, -7, 22, 9, 2.5); g.fill();
    g.lineWidth = 2.5; g.beginPath(); g.moveTo(-26, 1); g.quadraticCurveTo(-20, 11, -13, 1); g.stroke();
    g.fillRect(-23, 1, 2.5, 6);
    g.fillStyle = g.strokeStyle = (col === '#111' ? '#c8c8c8' : '#3a3a3a'); for (let k = 11; k < 29; k += 3) g.fillRect(k, -6, 1.2, 7);
  }
  g.restore();
}
function starPath(g, x, y, r) {
  g.beginPath();
  for (let k = 0; k < 10; k++) { const a = -PI / 2 + k * PI / 5, rad = k % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  g.closePath();
}
function outlined(text, x, y, size, fill, align, stroke) {
  ctx.font = `italic ${size}px ${FONT}`; ctx.textAlign = align || 'right'; ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, size * 0.16); ctx.strokeStyle = stroke || '#000'; ctx.strokeText(text, x, y);
  ctx.fillStyle = fill; ctx.fillText(text, x, y);
}

// ---------- minimap ----------
function drawMinimap() {
  if (!MM || MM._lost) renderMinimap();
  const R = mmR(), cx = 22 + R, cy = 22 + R, f = player.inCar || player;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.55)'; circ(ctx, cx, cy, R + 7); ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();
  ctx.fillStyle = '#2f5f7e'; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  const zoom = 1.25;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(zoom, zoom); ctx.drawImage(MM, -(f.x - WX0) * MMS, -f.y * MMS); ctx.restore();
  const M = (x, y) => [cx + (x - f.x) * MMS * zoom, cy + (y - f.y) * MMS * zoom];
  for (const s of GUNSTORES) { const p = M(s.x, s.y); if (hyp(p[0] - cx, p[1] - cy) < R - 8) gunBlip(ctx, p[0], p[1], 1); }
  const hm = homeSpot(); if (hm) { const p = M(hm.x, hm.y); if (hyp(p[0] - cx, p[1] - cy) < R - 8) houseIcon(ctx, p[0], p[1], 0.7, HOMECOL); }
  if (WAYPOINT) {
    if (!storyRoute()) drawRoute(M, f, WAYPOINT, '#c77dff');
    let q = M(WAYPOINT.x, WAYPOINT.y); const dx = q[0] - cx, dy = q[1] - cy, d = hyp(dx, dy); if (d > R - 8) q = [cx + dx / d * (R - 8), cy + dy / d * (R - 8)];
    wpPin(ctx, q[0], q[1], 0.8);
  }
  // search zone
  if (wanted > 0 && seenT > 1.5) {
    const p = M(lastKnown.x, lastKnown.y), bl = Math.floor(gameTime * 3) % 2;
    ctx.fillStyle = bl ? 'rgba(230,40,40,.28)' : 'rgba(40,90,240,.28)'; circ(ctx, p[0], p[1], 420 * MMS * zoom); ctx.fill();
  }
  for (const p of pickups) { const q = M(p.x, p.y); if (p.type === 'cash') { ctx.fillStyle = '#6fe06f'; circ(ctx, q[0], q[1], 2); ctx.fill(); } }
  const bl = Math.floor(gameTime * 5) % 2;
  for (const p of peds) if (p.isCop && !p.dead && (wanted > 0 || hyp(p.x - f.x, p.y - f.y) < 900)) { const q = M(p.x, p.y); ctx.fillStyle = wanted > 0 ? (bl ? '#ff3b3b' : '#3b7bff') : '#7aa0ff'; circ(ctx, q[0], q[1], 2.6); ctx.fill(); }
  for (const c of activeCars) if (c.isCop && (c.driver || c.siren) && !c.wreck) { const q = M(c.x, c.y); ctx.fillStyle = c.siren ? (bl ? '#ff3b3b' : '#3b7bff') : '#7aa0ff'; ctx.fillRect(q[0] - 3, q[1] - 3, 6, 6); ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.strokeRect(q[0] - 3, q[1] - 3, 6, 6); }
  if (heli) { const q = M(heli.x, heli.y); ctx.fillStyle = bl ? '#ff3b3b' : '#3b7bff'; circ(ctx, q[0], q[1], 4.5); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; line(ctx, q[0] - 6, q[1], q[0] + 6, q[1]); line(ctx, q[0], q[1] - 6, q[0], q[1] + 6); }
  drawStoryMinimap(M, cx, cy, R, zoom, f);
  // player arrow
  const pa = player.inCar ? player.inCar.a : player.a;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(pa);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -6.5); ctx.lineTo(-3, 0); ctx.lineTo(-6, 6.5); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  const vg = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.35)'); ctx.fillStyle = vg; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  ctx.restore();
  ctx.strokeStyle = '#0b0b0b'; ctx.lineWidth = 4; circ(ctx, cx, cy, R + 1); ctx.stroke();
  healthArcs(cx, cy, R, true);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.font = `bold 13px Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.strokeText('N', cx, cy - R + 2); ctx.fillText('N', cx, cy - R + 2);
}
function healthArcs(cx, cy, R, armour) {
  const arc = (a0, a1, frac, col, bg) => {
    ctx.lineCap = 'butt'; ctx.lineWidth = 6; ctx.strokeStyle = bg; ctx.beginPath(); ctx.arc(cx, cy, R + 5, a0, a1); ctx.stroke();
    ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(cx, cy, R + 5, a1 - (a1 - a0) * clamp(frac, 0, 1), a1); ctx.stroke();
  };
  const hcol = player.hp < 25 && Math.floor(gameTime * 4) % 2 ? '#ff4040' : '#4fbf4f';
  arc(PI * 0.55, PI * 1.0, player.hp / 100, hcol, 'rgba(40,80,40,.75)');
  if (armour) arc(PI * 0.0, PI * 0.45, player.armor / 100, '#4a9be0', 'rgba(30,60,90,.75)');
}

// ---------- HUD density ----------
// minimal: the minimap's edge with health on it, and the stars. standard: the usual HUD. full: also numbers, profile and district.
// V, the button under the notes page button, or Settings. Menus, touch controls and the crosshair are not part of it.
const DENS = ['minimal', 'standard', 'full'], HUDL = { drawn: [] }; // drawn: what the last frame really drew, for the tests
function hudDensity() { return DENS.includes(SET.hud) ? SET.hud : 'standard'; }
function cycleHud() { SET.hud = DENS[(DENS.indexOf(hudDensity()) + 1) % 3]; saveSettings(); SND.ui(); if (SET.hud !== 'minimal') notify('HUD: ' + SET.hud); }
function hudRect() { const r = deskRect(); return { x: r.x, y: r.y + r.h + 10, w: r.w, h: 30 }; }
function drew(k) { HUDL.drawn.push(k); }
function drawMapEdge() { // the ring only: the street shows through, and marks on the ring point to the goals
  const R = mmR(), cx = 22 + R, cy = 22 + R, f = player.inCar || player; ctx.strokeStyle = 'rgba(11,11,11,.7)'; ctx.lineWidth = 4; circ(ctx, cx, cy, R + 1); ctx.stroke(); healthArcs(cx, cy, R);
  const mark = (x, y, col) => { const a = Math.atan2(y - f.y, x - f.x); ctx.fillStyle = col; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; circ(ctx, cx + Math.cos(a) * (R - 7), cy + Math.sin(a) * (R - 7), 4.5); ctx.fill(); ctx.stroke(); };
  if (STORY.on) for (const t of STORY.targets()) mark(t.x, t.y, t.col); if (WAYPOINT) mark(WAYPOINT.x, WAYPOINT.y, '#c77dff');
}
function drawFullInfo() { // full: the numbers behind the bars, under the unlock line
  const f = player.inCar || player, own = SEC.names.filter((n, i) => player.tools[i]);
  const L = [`Health ${Math.ceil(player.hp)} \u00b7 armour ${Math.round(player.armor)}`, `Profile: ${PROF.tiers[profTier()]}`, `Tools: ${own.length ? own.join(', ') : 'none'}`, `District: ${distWord(DIST[areaIdx(f.x, f.y)])}`];
  ctx.font = 'bold 12px system-ui, Arial, sans-serif'; ctx.textAlign = 'right'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.fillStyle = '#fff';
  L.forEach((t, i) => { ctx.strokeText(t, VW - 24, 240 + i * 18); ctx.fillText(t, VW - 24, 240 + i * 18); });
}

// ---------- top-right panel ----------
function drawWeaponPanel() {
  const S = VW < 560, w = S ? 140 : 240, h = 78, x = VW - w - (S ? 10 : 22), y = 22; // narrow phones get a smaller box beside the pause button
  hudWeapRect = { x, y, w, h };
  const hover = mouse.x > x && mouse.x < x + w && mouse.y > y && mouse.y < y + h && !wheel.open;
  const g = ctx.createLinearGradient(x, y, x + w, y); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.25, hover ? 'rgba(30,30,30,.82)' : 'rgba(0,0,0,.62)'); g.addColorStop(1, hover ? 'rgba(30,30,30,.82)' : 'rgba(0,0,0,.62)');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  if (hover) { ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
  const cw = curW(), am = player.cur >= 0 ? player.ammo[player.cur] : null;
  weaponIcon(ctx, player.cur, x + (S ? 58 : 92), y + (S ? 32 : 34), S ? 0.62 : 0.95, '#f2f2f2');
  ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
  if (am) { outlined(String(am.mag), x + w - 52, y + 66, 26, am.mag === 0 ? '#ff5a5a' : '#fff', 'right'); outlined(String(am.res), x + w - 10, y + 66, 18, '#bdbdbd', 'right'); }
  else outlined('FISTS', x + w - 10, y + 66, 24, '#fff', 'right');
  ctx.font = 'bold 10px Arial'; ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.textAlign = 'right'; ctx.fillText(cw.short + '  ▾', x + w - 10, y + 15);
  if (player.reloadT > 0) {
    const k = 1 - player.reloadT / cw.reload; ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(x + 30, y + h - 5, w - 40, 3); ctx.fillStyle = '#f2c14e'; ctx.fillRect(x + 30, y + h - 5, (w - 40) * k, 3);
  }
  // money
  moneyShown = lerp(moneyShown, money, 0.15); if (Math.abs(moneyShown - money) < 1) moneyShown = money;
  outlined('$' + Math.round(moneyShown).toLocaleString('en-US'), VW - 24, y + h + 40, 36, '#73d873', 'right', '#0d2a0d');
  if (wanted > 0) { drawStars(y + h + 70); drew('stars'); }
}
function drawStars(sy) {
  const flash = seenT > 1.5, sx = VW - 24 - 15;
  for (let k = 0; k < 5; k++) {
    const px = sx - k * 32, on = (4 - k) < wanted, pulse = starPulse > 0 && on ? 1 + Math.sin(starPulse * 18) * 0.18 : 1;
    starPath(ctx, px, sy, 13 * pulse); ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.stroke();
    if (on) { ctx.fillStyle = flash ? (Math.floor(gameTime * 3) % 2 ? '#ffffff' : '#7d7d7d') : '#fff'; ctx.fill(); }
    else { ctx.fillStyle = 'rgba(70,70,70,.55)'; ctx.fill(); }
  }
}

// ---------- weapon wheel ----------
// five slots: slot 0 (top) is fists (player.cur -1), slots 1-4 are the guns 0-3. Returns a weapon index, or null.
const WSLOTS = 5;
function wheelHover() {
  const cx = VW / 2, cy = VH / 2, dx = mouse.x - cx, dy = mouse.y - cy;
  if (hyp(dx, dy) < 60) return null;
  const a = Math.atan2(dy, dx), s = ((Math.round((a + PI / 2) / (TAU / WSLOTS)) % WSLOTS) + WSLOTS) % WSLOTS; return s - 1;
}
function ownsW(k) { return k < 0 || !!player.owned[k]; }
function drawWheel() {
  const cx = VW / 2, cy = VH / 2, r0 = 92, r1 = 220;
  wheel.hover = wheelHover();
  ctx.fillStyle = 'rgba(0,0,0,.42)'; ctx.fillRect(0, 0, VW, VH);
  for (let sl = 0; sl < WSLOTS; sl++) {
    const k = sl - 1, half = PI / WSLOTS;
    const ca = -PI / 2 + sl * TAU / WSLOTS, a0 = ca - half + 0.03, a1 = ca + half - 0.03, hv = wheel.hover === k, cur = player.cur === k;
    ctx.beginPath(); ctx.arc(cx, cy, r1 + (hv ? 8 : 0), a0, a1); ctx.arc(cx, cy, r0, a1, a0, true); ctx.closePath();
    const own = ownsW(k);
    ctx.fillStyle = !own ? 'rgba(18,18,18,.55)' : hv ? 'rgba(245,245,245,.92)' : 'rgba(18,18,18,.82)'; ctx.fill();
    ctx.strokeStyle = cur ? '#f2a83a' : 'rgba(255,255,255,.25)'; ctx.lineWidth = cur ? 3 : 1.5; ctx.stroke();
    const ix = cx + Math.cos(ca) * 158, iy = cy + Math.sin(ca) * 158;
    weaponIcon(ctx, k, ix, iy - 6, 0.82, !own ? '#4a4a4a' : hv ? '#111' : '#eee');
    ctx.font = 'bold 12px Arial'; ctx.textAlign = 'center'; ctx.fillStyle = hv && own ? '#111' : '#cfcfcf';
    ctx.fillText(k < 0 ? 'MELEE' : own ? `${player.ammo[k].mag} / ${player.ammo[k].res}` : 'LOCKED', ix, iy + 34);
    ctx.font = 'bold 11px Arial'; ctx.fillStyle = hv ? '#333' : '#888'; ctx.fillText(k < 0 ? '0' : String(k + 1), ix, iy - 38);
  }
  ctx.fillStyle = 'rgba(10,10,10,.9)'; circ(ctx, cx, cy, r0 - 6); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.lineWidth = 1.5; ctx.stroke();
  const show = wheel.hover !== null ? wheel.hover : player.cur, w = show < 0 ? FISTS : WEAP[show];
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = `italic 22px ${FONT}`; ctx.fillText(w.name.toUpperCase(), cx, cy - 2);
  const lockMsg = gameMode === 'story' ? 'locked' : 'buy it at a gun store';
  ctx.font = 'bold 11px Arial'; ctx.fillStyle = '#aaa'; ctx.fillText(!ownsW(show) ? lockMsg : wheel.byTab ? 'release TAB to select' : touchOn() ? 'tap to select' : 'click to select', cx, cy + 20);
  ctx.fillStyle = '#777'; ctx.fillText(`DMG ${w.dmg * w.pellets}  ·  ${w.melee ? 'MELEE' : w.auto ? 'AUTO' : 'SEMI'}`, cx, cy + 36);
}
function openWheel(byTab) { if (player.dead) return; wheel.open = true; wheel.byTab = byTab; }
function selectWeapon(k) { if (k === null || k === undefined || k < -1 || k > 3 || k === player.cur || !ownsW(k)) return; player.cur = k; player.wpn = Math.max(0, k); player.punchT = 0; player.reloadT = 0; player.fireCool = 0.25; SND.click(); }
function closeWheel(select) { if (!wheel.open) return; if (select) selectWeapon(wheelHover()); wheel.open = false; }
function onTabUp() { if (wheel.open && wheel.byTab) closeWheel(true); }
function onHudClick() {
  if (!started || paused) return true;
  if (STORY.cut) { STORY.tap(mouse.x, mouse.y); return true; }
  if (wheel.open) { closeWheel(true); return true; }
  if (fmap.open) { mapPointerDown('mouse', mouse.x, mouse.y); return true; }
  if (shop.open) { shopClick(mouse.x, mouse.y); return true; }
  if (onMinimap(mouse.x, mouse.y)) { openMap(); return true; }
  const sp = shopPromptRect; if (sp && mouse.x > sp.x && mouse.x < sp.x + sp.w && mouse.y > sp.y && mouse.y < sp.y + sp.h) { const s = nearStore(); if (s) openShop(s); return true; }
  const pr = pauseRect(); if (mouse.x > pr.x && mouse.x < pr.x + pr.w && mouse.y > pr.y && mouse.y < pr.y + pr.h) { openPause(); return true; }
  if (onHudBtn(mouse.x, mouse.y)) { cycleHud(); return true; }
  const dr = deskRect(); if (mouse.x > dr.x && mouse.x < dr.x + dr.w && mouse.y > dr.y && mouse.y < dr.y + dr.h) { deskOn(); return true; }
  const r = hudWeapRect; if (mouse.x > r.x && mouse.x < r.x + r.w && mouse.y > r.y && mouse.y < r.y + r.h) { openWheel(false); return true; }
  return false;
}
function onWheelScroll(d) { if (fmap.open) { fmap.k *= d < 0 ? 1.15 : 1 / 1.15; clampMapView(); return; } if (!started || player.dead || paused) return; let k = player.cur; for (let i = 0; i < 5; i++) { k = ((k + 1 + d + 5) % 5) - 1; if (ownsW(k)) break; } selectWeapon(k); }

// ---------- gun store menu ----------
let shopPromptRect = null;
function gunBlip(g, x, y, k) {
  g.font = 'bold ' + Math.round(8 * k) + 'px Arial'; const w = 26 * k, h = 11 * k;
  g.fillStyle = '#d8402f'; rr(g, x - w / 2, y - h / 2, w, h, 2.5 * k); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 1; g.stroke();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GUNS', x, y + 0.5); g.textBaseline = 'alphabetic';
}
function shopLayout() {
  const w = Math.min(620, VW - 40), rowH = Math.min(86, (VH - 170) / 5), h = 150 + rowH * 5, x = VW / 2 - w / 2, y = VH / 2 - h / 2;
  return { x, y, w, h, rowH };
}
function drawShop() {
  const home = !!(shop.store && shop.store.home), L = shopLayout(), { x, y, w, h, rowH } = L, btns = [];
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, 0, VW, VH);
  ctx.fillStyle = 'rgba(16,16,18,.95)'; rr(ctx, x, y, w, h, 14); ctx.fill(); ctx.strokeStyle = home ? HOMECOL : '#d8402f'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#fff'; ctx.font = `30px ${FONT}`; ctx.fillText(home ? 'SAFEHOUSE' : 'PORT VALOR GUNS', x + 24, y + 48);
  ctx.font = 'bold 12px Arial'; ctx.fillStyle = '#999'; ctx.fillText(home ? 'Nobody looks for you here' : (shop.store ? shop.store.area + ' · ' : '') + (gameMode === 'story' ? 'Story: only guns you have been given are for sale' : 'Cash only, no questions'), x + 24, y + 70);
  moneyShown = lerp(moneyShown, money, 0.15); if (Math.abs(moneyShown - money) < 1) moneyShown = money;
  outlined('$' + Math.round(moneyShown).toLocaleString('en-US'), x + w - 70, y + 50, 30, '#73d873', 'right', '#0d2a0d');
  const cb = { x: x + w - 54, y: y + 16, w: 38, h: 38, act: 'close' }; btns.push(cb);
  ctx.fillStyle = 'rgba(255,255,255,.1)'; rr(ctx, cb.x, cb.y, cb.w, cb.h, 8); ctx.fill(); ctx.strokeStyle = '#ddd'; ctx.lineWidth = 2.5; line(ctx, cb.x + 12, cb.y + 12, cb.x + 26, cb.y + 26); line(ctx, cb.x + 26, cb.y + 12, cb.x + 12, cb.y + 26);
  const btn = (bx, by, bw, bh, label, sub, on, act, k) => {
    const hv = !touchOn() && on && mouse.x > bx && mouse.x < bx + bw && mouse.y > by && mouse.y < by + bh;
    ctx.fillStyle = !on ? 'rgba(255,255,255,.06)' : hv ? '#f04a38' : '#c8372d'; rr(ctx, bx, by, bw, bh, 8); ctx.fill();
    ctx.textAlign = 'center'; ctx.fillStyle = on ? '#fff' : '#777'; ctx.font = 'bold 14px Arial'; ctx.fillText(label, bx + bw / 2, by + (sub ? bh / 2 - 2 : bh / 2 + 5));
    if (sub) { ctx.font = 'bold 11px Arial'; ctx.fillStyle = on ? 'rgba(255,255,255,.8)' : '#666'; ctx.fillText(sub, bx + bw / 2, by + bh / 2 + 13); }
    btns.push({ x: bx, y: by, w: bw, h: bh, act, k, on });
  };
  if (home) drawHome(L, btn); else for (let k = 0; k < 4; k++) {
    const ry = y + 90 + k * rowH, wpn = WEAP[k], own = player.owned[k], locked = storeLocked(k);
    ctx.fillStyle = k % 2 ? 'rgba(255,255,255,.03)' : 'rgba(255,255,255,.06)'; ctx.fillRect(x + 12, ry, w - 24, rowH - 6);
    weaponIcon(ctx, k, x + 70, ry + rowH / 2 - 4, Math.min(0.75, rowH / 110), locked ? '#4a4a4a' : '#eee');
    ctx.textAlign = 'left'; ctx.fillStyle = locked ? '#777' : '#fff'; ctx.font = `${rowH < 60 ? 15 : 20}px ${FONT}`; ctx.fillText(wpn.name.toUpperCase(), x + 130, ry + rowH / 2 - (rowH < 60 ? 4 : 6));
    ctx.font = 'bold 12px Arial'; ctx.fillStyle = '#999';
    ctx.fillText(own ? `OWNED · ${player.ammo[k].mag} / ${player.ammo[k].res}` : locked ? 'LOCKED' : '$' + GUN_PRICE[k].toLocaleString('en-US'), x + 130, ry + rowH / 2 + (rowH < 60 ? 11 : 14));
    const bw = Math.min(130, (w - 300) / 2), bh = Math.min(52, rowH - 12), by = ry + (rowH - 6 - bh) / 2;
    if (own) btn(x + w - 24 - bw * 2 - 10, by, bw, bh, 'OWNED', null, false, null, k);
    else if (locked) btn(x + w - 24 - bw * 2 - 10, by, bw, bh, 'LOCKED', null, false, null, k);
    else btn(x + w - 24 - bw * 2 - 10, by, bw, bh, 'BUY', '$' + GUN_PRICE[k], money >= GUN_PRICE[k], 'gun', k);
    btn(x + w - 24 - bw, by, bw, bh, '+1 MAG', own ? '$' + MAG_PRICE[k] : 'own it first', own && money >= MAG_PRICE[k] && player.ammo[k].res < wpn.res, 'ammo', k);
  }
  const ty = y + 90 + 4 * rowH, tw = (w - 24 - 20) / 3; // car tools
  if (!home) for (let k = 0; k < 3; k++) { const own = player.tools[k], lk = toolLocked(k); btn(x + 12 + k * (tw + 10), ty, tw, Math.min(52, rowH - 8), SEC.names[k].toUpperCase(), own ? 'OWNED' : lk ? `CHAPTER ${SEC.chapter[k] + 1}` : '$' + SEC.price[k], !own && !lk && money >= SEC.price[k], 'tool', k); }
  if (shop.flash > 0) { shop.flash -= hudDt; ctx.globalAlpha = clamp(shop.flash * 2, 0, 1); ctx.textAlign = 'center'; ctx.font = 'bold 15px Arial'; ctx.fillStyle = '#ffe9a8'; ctx.fillText(shop.msg, VW / 2, y + h - 22); ctx.globalAlpha = 1; }
  else { ctx.textAlign = 'center'; ctx.font = 'bold 12px Arial'; ctx.fillStyle = '#777'; ctx.fillText(touchOn() ? 'Tap outside to close' : 'Esc or click outside to close', VW / 2, y + h - 22); }
  shop.btns = btns;
}
const HOMECOL = '#4fa3c7';
function drawHome(L, btn) { // five rows: health, clothes, cash, profile, next unlock
  const { x, y, w, rowH } = L, bw = Math.min(130, (w - 300) / 2), bh = Math.min(52, rowH - 12), g = nextGoal(), t = profTier(), O = OUTFITS[HOME.outfit];
  const rows = [['HEALTH', `${Math.ceil(player.hp)} of 100`], ['CLOTHES', O[0]], ['STASH', '$' + HOME.stash.toLocaleString('en-US') + ' put away'], ['CRIMINAL PROFILE', `${PROF.tiers[t]} \u00b7 bystanders hurt ${PRO.civ} \u00b7 police hurt ${PRO.cop}`], ['NEXT', g.text]];
  rows.forEach(([a, b], k) => {
    const ry = y + 90 + k * rowH, by = ry + (rowH - 6 - bh) / 2, rx = x + w - 24 - bw, mid = ry + rowH / 2;
    ctx.fillStyle = k % 2 ? 'rgba(255,255,255,.03)' : 'rgba(255,255,255,.06)'; ctx.fillRect(x + 12, ry, w - 24, rowH - 6);
    ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.font = `${rowH < 60 ? 15 : 20}px ${FONT}`; ctx.fillText(a, x + 30, mid - (rowH < 60 ? 4 : 6)); ctx.font = 'bold 12px Arial'; ctx.fillStyle = '#aaa'; ctx.fillText(b, x + 30, mid + (rowH < 60 ? 11 : 14));
    if (k === 0) btn(rx, by, bw, bh, 'HEAL', player.hp >= 100 ? 'full health' : 'free', player.hp < 100, 'heal', 0);
    if (k === 1) { btn(rx, by, bw, bh, 'CHANGE', `${HOME.outfit + 1} of ${OUTFITS.length}`, true, 'wear', 0); ctx.fillStyle = O[1]; ctx.fillRect(rx - 62, mid - 17, 24, 28); ctx.fillStyle = O[2]; ctx.fillRect(rx - 38, mid - 17, 24, 28); ctx.strokeStyle = '#888'; ctx.lineWidth = 1; ctx.strokeRect(rx - 62, mid - 17, 48, 28); }
    if (k === 2) { btn(rx - bw - 10, by, bw, bh, 'STASH ALL', '$' + money.toLocaleString('en-US'), money > 0, 'stash', 0); btn(rx, by, bw, bh, 'TAKE ALL', '$' + HOME.stash.toLocaleString('en-US'), HOME.stash > 0, 'take', 0); }
    if (k === 4) { const mw = 130, mx = x + w - 24 - mw; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(mx, mid - 6, mw, 8); ctx.fillStyle = '#f2a83a'; ctx.fillRect(mx + 1, mid - 5, (mw - 2) * clamp(g.k, 0, 1), 6); }
  });
}
function houseIcon(g, x, y, k, col) { g.fillStyle = col; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.beginPath(); for (const [a, b] of [[0, -7], [8, 0], [5, 0], [5, 7], [-5, 7], [-5, 0], [-8, 0]]) g.lineTo(x + a * k, y + b * k); g.closePath(); g.stroke(); g.fill(); }
function drawHomeMark() { // on the pavement in front of the door
  const h = homeSpot(); if (!h || !onScreen(h.x, h.y, 60)) return; ctx.globalAlpha = 0.85; ctx.strokeStyle = HOMECOL; ctx.lineWidth = 2.5; circ(ctx, h.x, h.y, 17); ctx.stroke(); ctx.globalAlpha = 1; houseIcon(ctx, h.x, h.y, 1.1, '#e8f4fa');
}
function shopClick(mx, my) {
  const L = shopLayout();
  if (mx < L.x || mx > L.x + L.w || my < L.y || my > L.y + L.h) { closeShop(); return; }
  const b = shop.btns.find(q => mx > q.x && mx < q.x + q.w && my > q.y && my < q.y + q.h); if (!b) return;
  if (b.act === 'close') closeShop(); else if (b.act === 'gun') buyGun(b.k); else if (b.act === 'ammo') buyAmmo(b.k); else if (b.act === 'tool') buyTool(b.k);
  else if (b.act === 'heal') homeHeal(); else if (b.act === 'wear') homeWear(); else if (b.act === 'stash') homeCash(true); else if (b.act === 'take') homeCash(false);
}

// ---------- full map, waypoint ----------
// D6: the waypoint lives in memory only. The full map pauses the world; it draws a 2x copy of the minimap
// prerender, built on open and dropped on close (and on context loss), so nothing large stays resident.
let WAYPOINT = null;
const fmap = { open: false, cv: null, k: 1, vx: 0, vy: 0, tip: null, btns: [], drag: null, t: 0 };
const FMS = MMS * 2;
function onMinimap(x, y) { const R = mmR(); return started && !player.dead && hyp(x - 22 - R, y - 22 - R) < R + 4; }
function storyRoute() { return STORY.on && !STORY.cut && STORY.targets().some(t => t.route); }
function mapRect() { const m = 18; return { x: m, y: m, w: VW - m * 2, h: VH - m * 2 }; }
function mapFitK() { const r = mapRect(); return Math.min(r.w / (WW - WX0), r.h / WH); }
function openMap() {
  if (fmap.open || !started || player.dead || STORY.cut) return;
  fmap.open = true; fmap.tip = null; fmap.drag = null; fmap.t = 0; touchReset(); mouse.down = false; wheel.open = false;
  const f = player.inCar || player; fmap.k = mapFitK() * 2.2; fmap.vx = f.x; fmap.vy = f.y; clampMapView(); SND.uiOpen();
}
function closeMap() { if (!fmap.open) return; fmap.open = false; fmap.cv = null; fmap.tip = null; last = performance.now(); SND.uiBack(); }
function clampMapView() {
  const r = mapRect(), k = fmap.k = clamp(fmap.k, mapFitK(), mapFitK() * 6), hw = r.w / 2 / k, hh = r.h / 2 / k;
  fmap.vx = WW - WX0 < hw * 2 ? (WX0 + WW) / 2 : clamp(fmap.vx, WX0 + hw, WW - hw);
  fmap.vy = WH < hh * 2 ? WH / 2 : clamp(fmap.vy, hh, WH - hh);
}
function mapToScreen(x, y) { const r = mapRect(); return [r.x + r.w / 2 + (x - fmap.vx) * fmap.k, r.y + r.h / 2 + (y - fmap.vy) * fmap.k]; }
function screenToMap(x, y) { const r = mapRect(); return [fmap.vx + (x - r.x - r.w / 2) / fmap.k, fmap.vy + (y - r.y - r.h / 2) / fmap.k]; }
function wpPin(g, x, y, s) {
  const pulse = 1 + Math.sin(performance.now() / 180) * 0.12;
  g.fillStyle = 'rgba(199,125,255,.25)'; circ(g, x, y, 12 * s * pulse); g.fill();
  g.fillStyle = '#c77dff'; g.strokeStyle = '#111'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(x, y); g.lineTo(x - 6 * s, y - 11 * s); g.arc(x, y - 14 * s, 7 * s, PI * 0.8, PI * 0.2); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#fff'; circ(g, x, y - 14 * s, 2.6 * s); g.fill();
}
// route along the road grid (same shape the story route uses)
function drawRoute(M, f, r, col) {
  const i0 = nearIdx(XS, f.x), j0 = nearIdx(YS, f.y), i1 = nearIdx(XS, r.x), j1 = nearIdx(YS, r.y);
  const pts = Math.abs(XS[i0] - f.x) < Math.abs(YS[j0] - f.y)
    ? [[f.x, f.y], [XS[i0], f.y], [XS[i0], YS[j1]], [XS[i1], YS[j1]], [r.x, r.y]]
    : [[f.x, f.y], [f.x, YS[j0]], [XS[i1], YS[j0]], [XS[i1], YS[j1]], [r.x, r.y]];
  const path = () => { ctx.beginPath(); pts.forEach((p, k) => { const q = M(p[0], p[1]); if (k) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.stroke(); };
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 6; path(); ctx.strokeStyle = col; ctx.lineWidth = 3; path();
}
function edgeArrow(wx, wy, col) {
  const f = player.inCar || player, sx = VW / 2 + (wx - cam.x) * cam.zoom, sy = VH / 2 + (wy - cam.y) * cam.zoom, pad = 60;
  if (sx > pad && sx < VW - pad && sy > pad && sy < VH - pad) { wpPin(ctx, sx, sy, 1.3); return; }
  const a = Math.atan2(sy - VH / 2, sx - VW / 2), rx = VW / 2 - pad, ry = VH / 2 - pad;
  const k = Math.min(Math.abs(rx / (Math.cos(a) || 1e-6)), Math.abs(ry / (Math.sin(a) || 1e-6))), x = VW / 2 + Math.cos(a) * k, y = VH / 2 + Math.sin(a) * k;
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = col; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -12); ctx.lineTo(-3, 0); ctx.lineTo(-8, 12); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.font = `13px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
  const t = Math.round(hyp(wx - f.x, wy - f.y) / 13) + ' m'; ctx.strokeText(t, x - Math.cos(a) * 26, y - Math.sin(a) * 26 + 4); ctx.fillText(t, x - Math.cos(a) * 26, y - Math.sin(a) * 26 + 4);
}
// story markers grouped by contact: completed (grey, replayable), available / active (yellow), locked (hidden)
function mapMissionGroups() {
  if (gameMode !== 'story' || !STORY.save) return [];
  const G = [];
  MISSIONS.forEach((m, i) => {
    const done = !!STORY.save.done[i], cur = STORY.offer === i || (STORY.M && STORY.M.idx === i);
    if (!done && !cur) return;
    let g = G.find(q => q.x === m.at.x && q.y === m.at.y); if (!g) { g = { x: m.at.x, y: m.at.y, who: m.who, list: [] }; G.push(g); }
    g.list.push({ i, done, cur, active: !!(STORY.M && STORY.M.idx === i) });
  });
  return G;
}
function drawFullMap() {
  fmap.t += hudDt;
  if (!fmap.cv || fmap.cv._lost) fmap.cv = renderMapTo(FMS);
  const r = mapRect(), k = fmap.k, btns = [];
  ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(0, 0, VW, VH);
  ctx.save(); rr(ctx, r.x, r.y, r.w, r.h, 12); ctx.clip();
  ctx.fillStyle = '#2f5f7e'; ctx.fillRect(r.x, r.y, r.w, r.h);
  const o = mapToScreen(WX0, 0), sc = k / FMS; ctx.drawImage(fmap.cv, o[0], o[1], fmap.cv.width * sc, fmap.cv.height * sc);
  // district labels
  ctx.textAlign = 'center'; ctx.font = `${Math.round(clamp(k * 260, 14, 30))}px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,.45)';
  for (const [t, x, y] of [['UPTOWN', 3800, 1200], ['DOWNTOWN', 3800, 3900], ['SUBURBS', 3800, 6500], ['VALOR BEACH', -480, 2400], ['HARBOR', -250, 6550]]) { const p = mapToScreen(x, y); ctx.fillText(t, p[0], p[1]); }
  // gun stores
  for (const s of GUNSTORES) { const p = mapToScreen(s.x, s.y); gunBlip(ctx, p[0], p[1], 1.5); }
  const hm = homeSpot(); if (hm) { const p = mapToScreen(hm.x, hm.y); houseIcon(ctx, p[0], p[1], 1.2, HOMECOL); }
  // story markers
  const pulse = 1 + Math.sin(fmap.t * 6) * 0.15;
  for (const g of mapMissionGroups()) {
    const p = mapToScreen(g.x, g.y), cur = g.list.some(q => q.cur), act = g.list.some(q => q.active);
    const rad = 11 * (act ? pulse : 1);
    if (cur) { ctx.fillStyle = 'rgba(242,193,78,.28)'; circ(ctx, p[0], p[1], rad + 7 * (cur ? pulse : 1)); ctx.fill(); }
    ctx.fillStyle = cur ? '#f2c14e' : '#8a8a8a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; circ(ctx, p[0], p[1], rad); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#111'; ctx.font = `13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(CAST[g.who].letter, p[0], p[1] + 1); ctx.textBaseline = 'alphabetic';
  }
  // live objective (story) and waypoint
  if (STORY.on && STORY.M) for (const t of STORY.targets()) { const p = mapToScreen(t.x, t.y); ctx.fillStyle = t.col; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; circ(ctx, p[0], p[1], 6); ctx.fill(); ctx.stroke(); }
  if (WAYPOINT) { const p = mapToScreen(WAYPOINT.x, WAYPOINT.y); wpPin(ctx, p[0], p[1], 1.4); }
  // player
  { const f = player.inCar || player, p = mapToScreen(f.x, f.y), a = player.inCar ? player.inCar.a : player.a;
    ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(a); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-7, -8); ctx.lineTo(-3, 0); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; rr(ctx, r.x, r.y, r.w, r.h, 12); ctx.stroke();
  // buttons: close, zoom, clear waypoint
  const T = touchOn(), bs = T ? 52 : 42, bx = r.x + r.w - bs - 12;
  const btn = (x, y, w, h, label, act) => { ctx.fillStyle = 'rgba(10,10,12,.85)'; rr(ctx, x, y, w, h, 9); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = label.length > 2 ? 'bold 13px Arial' : `bold ${Math.round(bs * 0.5)}px Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, x + w / 2, y + h / 2 + 1); ctx.textBaseline = 'alphabetic'; btns.push({ x, y, w, h, act }); };
  btn(bx, r.y + 12, bs, bs, '✕', 'close');
  btn(bx, r.y + 24 + bs, bs, bs, '+', 'zin'); btn(bx, r.y + 30 + bs * 2, bs, bs, '−', 'zout');
  if (WAYPOINT) btn(bx - 150 + bs, r.y + 36 + bs * 3, 150, 40, 'CLEAR WAYPOINT', 'clearwp');
  // title + legend
  outlined('MAP', r.x + 18, r.y + 40, 30, '#fff', 'left');
  ctx.font = 'bold 12px Arial'; ctx.textAlign = 'left'; ctx.fillStyle = '#ddd';
  ctx.fillText(T ? (VW < 560 ? 'Tap to set a waypoint · drag to pan' : 'Tap to set a waypoint · drag to pan · tap a marker for details') : 'Click to set a waypoint · drag to pan · scroll to zoom · Esc to close', r.x + 18, r.y + 62);
  // tooltip
  if (fmap.tip) drawMapTip(fmap.tip, btns);
  fmap.btns = btns;
}
function drawMapTip(tip, btns) {
  const p = mapToScreen(tip.x, tip.y), T = touchOn(), rows = tip.rows, w = 360, rowH = T ? 54 : 46, h = 46 + rows.length * rowH + (tip.msg ? 18 : 0);
  let x = clamp(p[0] - w / 2, 24, VW - w - 24), y = p[1] + 22; if (y + h > VH - 24) y = p[1] - 22 - h;
  ctx.fillStyle = 'rgba(14,14,16,.95)'; rr(ctx, x, y, w, h, 10); ctx.fill(); ctx.strokeStyle = tip.col; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'left'; ctx.fillStyle = tip.col; ctx.font = `20px ${FONT}`; ctx.fillText(tip.title, x + 14, y + 30);
  rows.forEach((q, n) => {
    const ry = y + 42 + n * rowH;
    ctx.fillStyle = '#fff'; ctx.font = 'bold 13px Arial'; ctx.fillText(q.a, x + 14, ry + 16);
    ctx.fillStyle = '#aaa'; ctx.font = '12px Arial'; const maxW = w - (q.act ? 116 : 28); let sub = q.b; while (sub.length > 4 && ctx.measureText(sub).width > maxW) sub = sub.slice(0, -2).trimEnd() + '…'; ctx.fillText(sub, x + 14, ry + 33);
    if (q.act) { const bw = 82, bh = rowH - 14, bx = x + w - bw - 12, by = ry + 2; ctx.fillStyle = q.dim ? '#555' : '#c8372d'; rr(ctx, bx, by, bw, bh, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = 'bold 13px Arial'; ctx.textAlign = 'center'; ctx.fillText(q.label, bx + bw / 2, by + bh / 2 + 5); ctx.textAlign = 'left'; btns.push({ x: bx, y: by, w: bw, h: bh, act: q.act, i: q.i }); }
  });
  if (tip.msg) { ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 12px Arial'; ctx.fillText(tip.msg, x + 14, y + h - 8); }
}
function mapHit(x, y) {
  const near = (wx, wy, rad) => { const p = mapToScreen(wx, wy); return hyp(p[0] - x, p[1] - y) < rad; };
  for (const g of mapMissionGroups()) if (near(g.x, g.y, 24)) {
    const name = CAST[g.who].name[0] + CAST[g.who].name.slice(1).toLowerCase();
    return { x: g.x, y: g.y, col: '#f2c14e', title: name, rows: g.list.map(q => {
      const m = MISSIONS[q.i];
      if (q.active) return { a: `Chapter ${q.i + 1} · ${m.title}`, b: 'In progress' };
      if (q.cur) return { a: `Chapter ${q.i + 1} · ${m.title}`, b: MDESC[m.id] + ' Walk into the yellow marker to begin.' };
      return { a: `Chapter ${q.i + 1} · ${m.title}`, b: `Done · replay pays 25% ($${Math.round(m.reward * 0.25).toLocaleString('en-US')})`, act: 'replay', label: 'REPLAY', i: q.i };
    }) };
  }
  for (const s of GUNSTORES) if (near(s.x, s.y, 22)) return { x: s.x, y: s.y, col: '#d8402f', title: 'Gun Store', rows: [{ a: s.area, b: 'Guns and ammo. Walk up to the door.', act: 'route', label: 'ROUTE', i: GUNSTORES.indexOf(s) }] };
  return null;
}
function mapTap(x, y) {
  const b = fmap.btns.find(q => x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h);
  if (b) {
    if (b.act === 'close') closeMap();
    else if (b.act === 'zin' || b.act === 'zout') { fmap.k *= b.act === 'zin' ? 1.4 : 1 / 1.4; clampMapView(); SND.click(); }
    else if (b.act === 'clearwp') { WAYPOINT = null; SND.uiBack(); }
    else if (b.act === 'route') { const s = GUNSTORES[b.i]; WAYPOINT = { x: s.x, y: s.y }; fmap.tip = null; SND.ui(); }
    else if (b.act === 'replay') { const err = STORY.replay(b.i); if (err) { fmap.tip.msg = err; SND.click(); } else { fmap.tip = null; closeMap(); } }
    return;
  }
  const r = mapRect(); if (x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) { closeMap(); return; }
  const hit = mapHit(x, y); if (hit) { fmap.tip = hit; SND.ui(); return; }
  if (fmap.tip) { fmap.tip = null; return; }
  const w = screenToMap(x, y);
  if (WAYPOINT) { const p = mapToScreen(WAYPOINT.x, WAYPOINT.y); if (hyp(p[0] - x, p[1] - y) < 18) { WAYPOINT = null; SND.uiBack(); return; } }
  WAYPOINT = { x: clamp(w[0], WX0, WW), y: clamp(w[1], 0, WH) }; SND.ui();
}
// pointer handling shared by touch and mouse: a short press without movement is a tap, otherwise a pan
function mapPointerDown(id, x, y) { if (!fmap.drag) fmap.drag = { id, x0: x, y0: y, x, y, moved: false }; }
function mapPointerMove(id, x, y) {
  const d = fmap.drag; if (!d || d.id !== id) return;
  if (!d.moved && hyp(x - d.x0, y - d.y0) > 8) d.moved = true;
  if (d.moved) { fmap.vx -= (x - d.x) / fmap.k; fmap.vy -= (y - d.y) / fmap.k; clampMapView(); }
  d.x = x; d.y = y;
}
function mapPointerUp(id, x, y) { const d = fmap.drag; if (!d || d.id !== id) return; fmap.drag = null; if (!d.moved) mapTap(x, y); }
cv.addEventListener('mousemove', e => { if (fmap.open) mapPointerMove('mouse', e.clientX, e.clientY); });
addEventListener('mouseup', e => { if (fmap.open && e.button === 0) mapPointerUp('mouse', e.clientX, e.clientY); });

// ---------- misc HUD ----------
function onHudBtn(x, y) { const r = hudRect(); return !SET.discreet && x > r.x - 5 && x < r.x + r.w + 5 && y > r.y - 2 && y < r.y + r.h + 10; }
function drawHudBtn() { // three lines, as many lit as there is on screen
  const r = hudRect(), n = DENS.indexOf(hudDensity()); ctx.fillStyle = 'rgba(0,0,0,.5)'; rr(ctx, r.x, r.y, r.w, r.h, 8); ctx.fill();
  for (let k = 0; k < 3; k++) { ctx.fillStyle = k <= n ? '#fff' : 'rgba(255,255,255,.3)'; ctx.fillRect(r.x + 13, r.y + 8 + k * 6, 20, 2.5); }
}
function drawPauseBtn() {
  const r = pauseRect(); ctx.fillStyle = 'rgba(0,0,0,.5)'; rr(ctx, r.x, r.y, r.w, r.h, 8); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillRect(r.x + 15, r.y + 13, 5, 20); ctx.fillRect(r.x + 26, r.y + 13, 5, 20);
  const d = deskRect(); ctx.fillStyle = 'rgba(0,0,0,.5)'; rr(ctx, d.x, d.y, d.w, d.h, 8); ctx.fill(); // a lined page: the teacher screen
  ctx.fillStyle = '#fff'; ctx.fillRect(d.x + 14, d.y + 10, 18, 26); ctx.fillStyle = '#555'; for (let k = 0; k < 4; k++) ctx.fillRect(d.x + 17, d.y + 15 + k * 5, k === 3 ? 7 : 12, 1.5);
}
function edgeShade(r0, r1, a) {
  const g = ctx.createRadialGradient(VW / 2, VH / 2, Math.max(VW, VH) * r0 * 0.75, VW / 2, VH / 2, Math.max(VW, VH) * r1 * 0.75);
  g.addColorStop(0, 'rgba(12,14,24,0)'); g.addColorStop(1, `rgba(12,14,24,${clamp(a, 0, 1)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
}
// what a siren sounds like, seen: a soft blue and red glow on the left and right edges, stronger on the side it comes from.
// About one swing a second and never a hard flash.
const CALM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
function drawSirenEdge() {
  const f = player.inCar || player; let l = 0, r = 0;
  for (const c of activeCars) if (c.siren && !c.wreck && c !== player.inCar) { const d = hyp(c.x - f.x, c.y - f.y), k = 1 - d / 1300; if (k > 0) { const s = clamp((c.x - f.x) / 400, -1, 1); l = Math.max(l, k * (0.65 - s * 0.35)); r = Math.max(r, k * (0.65 + s * 0.35)); } }
  if (l < 0.02 && r < 0.02) return;
  const w = Math.min(90, VW * 0.12), ph = CALM ? 0.5 : 0.5 + 0.5 * Math.sin(gameTime * 7);
  const side = (x0, x1, col, a) => { const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = g; ctx.fillRect(Math.min(x0, x1), 0, w, VH); };
  side(0, w, '60,120,255', 0.5 * l * ph); side(0, w, '210,70,90', 0.4 * l * (1 - ph)); side(VW, VW - w, '210,70,90', 0.4 * r * ph); side(VW, VW - w, '60,120,255', 0.5 * r * (1 - ph));
}
// Discreet setting: no minimap, money, stars, notices or coloured edges; only what is needed to play and get back out
function drawDiscreet(T) {
  drawPauseBtn(); shopPromptRect = null;
  for (let i = notices.length - 1; i >= 0; i--) { notices[i].life -= hudDt; if (notices[i].life <= 0) notices.splice(i, 1); }
  if (T) drawTouch();
  if (wheel.open) drawWheel();
  if (shop.open) { drawShop(); return; }
  if (fmap.open) { drawFullMap(); return; }
  if (!T && !player.dead) { ctx.fillStyle = 'rgba(255,255,255,.8)'; circ(ctx, mouse.x, mouse.y, 2); ctx.fill(); }
}
// under the money and stars: how close the next unlock (or the day's best) is
function drawNext() {
  if (STORY.M) return; const g = gameMode === 'daily' ? dailyGoal() : nextUnlock(); if (!g) return;
  const w = 150, x = VW - 24, y = 206; ctx.font = 'bold 12px system-ui, Arial, sans-serif'; ctx.textAlign = 'right'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(g.text, x, y); ctx.fillStyle = '#fff'; ctx.fillText(g.text, x, y);
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - w, y + 6, w, 7); ctx.fillStyle = '#f2a83a'; ctx.fillRect(x - w + 1, y + 7, (w - 2) * clamp(g.k, 0, 1), 5);
}
function drawHUD() {
  const T = touchOn(), dens = hudDensity(); HUDL.drawn.length = 0;
  if (STORY.cut) { drawStoryHUD(); drew('cutscene'); return; }
  if (SET.discreet) { drawDiscreet(T); return; }
  drawPauseBtn(); drawHudBtn(); drew('buttons');
  if (dens === 'minimal') {
    drawMapEdge(); drew('mapedge'); drew('health'); if (wanted > 0) { drawStars(40); drew('stars'); }
    hudWeapRect = { x: 0, y: 0, w: 0, h: 0 }; shopPromptRect = null; if (carLabel.t > 0) carLabel.t -= hudDt;
    for (let i = notices.length - 1; i >= 0; i--) { notices[i].life -= hudDt; if (notices[i].life <= 0) notices.splice(i, 1); }
    drawHudOver(T); return;
  }
  drawMinimap(); drew('minimap'); drew('health'); drawWeaponPanel(); drew('weapon'); drew('money'); drawNext(); drew('next'); if (dens === 'full') { drawFullInfo(); drew('info'); }
  // location: bottom-right on desktop, under the minimap on touch
  const f = player.inCar || player, dname = areaName(f.x, f.y);
  if (dname !== areaLabel.text) { areaLabel.text = dname; areaLabel.t = 4; }
  if (areaLabel.t > 0) areaLabel.t -= hudDt;
  const st = streetName(f.x, f.y), mR = mmR();
  const lx = T ? 22 : VW - 24, la = T ? 'left' : 'right', ly = T ? 22 + mR * 2 + 52 : VH - 26;
  if (T) { outlined(st, lx, ly + 24, 18, '#fff', la); ctx.globalAlpha = areaLabel.t > 0 ? 1 : 0.8; outlined(dname, lx, ly, areaLabel.t > 0 ? 26 : 18, areaLabel.t > 0 ? '#f2a83a' : '#ddd', la); }
  else { outlined(st, lx, ly, 22, '#fff', la); ctx.globalAlpha = areaLabel.t > 0 ? 1 : 0.75; outlined(dname, lx, VH - 54, areaLabel.t > 0 ? 34 : 20, areaLabel.t > 0 ? '#f2a83a' : '#ddd', la); }
  ctx.globalAlpha = 1; drew('location');
  if (player.inCar) {
    drew('vehicle'); const c = player.inCar, kmh = Math.round(Math.abs(c.speed) / 13 * 3.6);
    const sx = 22, sy = T ? ly + 64 : VH - 26;
    if (carLabel.t > 0) { carLabel.t -= hudDt; ctx.globalAlpha = clamp(carLabel.t, 0, 1); outlined(carLabel.text, T ? VW / 2 : VW - 24, T ? (VW < 560 ? VH * 0.4 : 110) : VH - 98, 30, '#fff', T ? 'center' : 'right'); ctx.globalAlpha = 1; }
    outlined(kmh + ' KM/H', sx, sy, 30, '#fff', 'left');
    const by = T ? sy + 14 : VH - 70;
    const hpf = clamp(c.hp / c.T.hp, 0, 1); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(22, by, 150, 8); ctx.fillStyle = hpf > 0.5 ? '#e0e0e0' : hpf > 0.25 ? '#f2c14e' : '#ff4a4a'; ctx.fillRect(23, by + 1, 148 * hpf, 6);
    ctx.font = 'bold 10px Arial'; ctx.textAlign = 'left'; ctx.fillStyle = '#bbb'; ctx.fillText('VEHICLE', 22, by - 4);
    if (c.trackT > 0) outlined('TRACKER ' + mmss(Math.ceil(c.trackT)), 22, T ? by + 34 : by - 22, 20, '#f2a83a', 'left');
  }
  // notices
  if (notices.length) drew('notices');
  let ny = VW < 560 ? 22 + mR * 2 + (player.inCar ? 186 : 116) + (dens === 'full' && !player.inCar ? 82 : 0) : 44; // on narrow phones under the numbers of the full HUD
  for (let i = notices.length - 1; i >= 0; i--) {
    const n = notices[i]; n.life -= hudDt; if (n.life <= 0) { notices.splice(i, 1); continue; }
    ctx.globalAlpha = clamp(n.life * 2, 0, 1); ctx.font = 'bold 15px system-ui, -apple-system, Arial, sans-serif'; const w = ctx.measureText(n.t).width + 28;
    ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(VW / 2 - w / 2, ny - 18, w, 28); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(n.t, VW / 2, ny + 1); ny += 34;
  }
  ctx.globalAlpha = 1;
  // gun store door prompt (tappable on touch)
  shopPromptRect = null;
  const gs = !shop.open ? nearStore() : null;
  if (gs) {
    drew('prompt'); const t = (T ? 'TAP TO ENTER ' : 'PRESS F TO ENTER ') + (gs.home ? 'SAFEHOUSE' : 'GUN STORE');
    ctx.font = `22px ${FONT}`; const w = ctx.measureText(t).width + 44, h = 46, x = VW / 2 - w / 2, y = VH - (T ? 190 : 120);
    shopPromptRect = { x, y, w, h };
    ctx.fillStyle = 'rgba(0,0,0,.78)'; rr(ctx, x, y, w, h, 10); ctx.fill(); ctx.strokeStyle = '#d8402f'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, VW / 2, y + h / 2 + 1); ctx.textBaseline = 'alphabetic';
  }
  // contextual hint (keyboard players; touch players get the HIJACK button)
  if (!T && !player.inCar && !player.seq && !player.dead && !gs) {
    const c = nearestEnterable();
    if (c) { drew('hint'); ctx.font = 'bold 14px Arial'; const t = c.driver ? 'Press F to hijack' : carLocked(c) ? `Keyless lock: needs a ${SEC.names[1]}` : 'Press F to enter'; const w = ctx.measureText(t).width + 26; ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fillRect(22, VH - 58, w, 32); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(t, 35, VH - 37); }
  }
  // damage and low health: dark edges (no red flash)
  if (player.hurtFlash > 0) edgeShade(0.3, 0.8, player.hurtFlash * 0.75);
  if (player.hp < 30 && !player.dead) edgeShade(0.4, 0.85, 0.42 + Math.sin(gameTime * 6) * 0.14);
  drawSirenEdge();
  drawObjectiveArrow();
  if (WAYPOINT && !storyRoute()) edgeArrow(WAYPOINT.x, WAYPOINT.y, '#c77dff');
  drawStoryHUD(); if (STORY.M || STORY.subs.length || STORY.banner) drew('mission');
  drawHudOver(T);
}
function drawHudOver(T) { // what is there at every density: touch controls, menus, the aim, the knocked-out screen
  if (T) drawTouch();
  if (wheel.open) drawWheel();
  if (shop.open) { drawShop(); return; }
  if (fmap.open) { drawFullMap(); return; }
  if (T && oneHand() && TC.lock && !player.dead) { const z = cam.zoom, X = VW / 2 + (TC.lock.x - cam.x) * z, Y = VH / 2 + (TC.lock.y - cam.y) * z; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; circ(ctx, X, Y, 14); ctx.stroke(); }
  // aim: crosshair for mouse, laser sight and lock ring for touch
  if (!player.dead && started) {
    if (T) {
      const src = player.inCar || player;
      if (TC.aim.on && TC.aim.mag > 0.18 && player.cur >= 0) {
        const z = cam.zoom, x0 = VW / 2 + (src.x - cam.x) * z, y0 = VH / 2 + (src.y - cam.y) * z, L = Math.min(WEAP[player.cur].range, 420) * z;
        const g = ctx.createLinearGradient(x0, y0, x0 + Math.cos(TC.aimA) * L, y0 + Math.sin(TC.aimA) * L); g.addColorStop(0, TC.fire ? 'rgba(255,70,50,.7)' : 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = g; ctx.lineWidth = 1.6; line(ctx, x0 + Math.cos(TC.aimA) * 14 * z, y0 + Math.sin(TC.aimA) * 14 * z, x0 + Math.cos(TC.aimA) * L, y0 + Math.sin(TC.aimA) * L);
        if (TC.lock) { const lx2 = VW / 2 + (TC.lock.x - cam.x) * z, ly2 = VH / 2 + (TC.lock.y - cam.y) * z; ctx.strokeStyle = '#ff5040'; ctx.lineWidth = 2; circ(ctx, lx2, ly2, 13 + Math.sin(gameTime * 10) * 1.5); ctx.stroke(); }
      }
      if (player.reloadT > 0) { const z = cam.zoom, x0 = VW / 2 + (src.x - cam.x) * z, y0 = VH / 2 + (src.y - cam.y) * z; ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x0, y0, 24, -PI / 2, -PI / 2 + TAU * (1 - player.reloadT / curW().reload)); ctx.stroke(); }
    } else {
      const x = mouse.x, y = mouse.y, sp = curW().spread * 140 + 4;
      ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 3.5; ctx.lineCap = 'butt';
      const cross = () => { line(ctx, x - sp - 7, y, x - sp, y); line(ctx, x + sp, y, x + sp + 7, y); line(ctx, x, y - sp - 7, x, y - sp); line(ctx, x, y + sp, x, y + sp + 7); };
      if (wheel.open) { ctx.fillStyle = '#fff'; circ(ctx, x, y, 3); ctx.fill(); }
      else { cross(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; cross(); ctx.fillStyle = '#fff'; circ(ctx, x, y, 1.4); ctx.fill(); }
      if (player.reloadT > 0) { ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, sp + 12, -PI / 2, -PI / 2 + TAU * (1 - player.reloadT / curW().reload)); ctx.stroke(); }
    }
  }
  if (player.dead) {
    const k = clamp(wastedT / 1.2, 0, 1);
    ctx.fillStyle = `rgba(10,12,18,${0.55 * k})`; ctx.fillRect(0, 0, VW, VH);
    ctx.globalAlpha = k; outlined('KNOCKED OUT', VW / 2, VH / 2 + 10, Math.min(84, VW / 6.2), '#ffffff', 'center'); ctx.globalAlpha = 1;
  }
  if (SET.fps) { ctx.font = 'bold 12px monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#0f0'; ctx.fillText(`${PERF.shown} fps · ${Q.name} · ${Math.round(DPR * 100) / 100}x`, 22 + mR * 2 + 84, 40); }
  if (SET.fps === 'debug') drawDebug(22 + mR * 2 + 84, 58);
}
// D8 debug overlay (Settings → Frame counter → Debug): live handling and audio numbers for tuning on the device
function debugLines() {
  const L = [], c = player.inCar, f = n => (Math.round(n * 100) / 100).toFixed(2);
  if (c) {
    const sl = Math.atan2(c.lat || 0, Math.abs(c.speed) || 1) * 180 / PI;
    L.push(`${c.T.name}  speed ${Math.round(c.speed)} / ${Math.round(c.T.max * (HANDLING.player.topMul || 1))}`);
    L.push(`slip ${Math.round(c.lat || 0)} u/s  ${Math.round(sl)}°  yaw ${f(c.av || 0)} rad/s`);
    L.push(`steer ${f(c.steer)}  thr ${f(c.thr)}  brk ${f(c.brk)}${c.hb ? '  HANDBRAKE' : ''}`);
  } else L.push(`on foot  ${Math.round(hyp(player.vx, player.vy))} u/s${aimHeld() ? '  AIM' : ''}${player.running ? '  SPRINT' : ''}`);
  if (AC && AUD.bus) {
    const P = AUD.pools;
    L.push(P ? `voices sfx ${P.sfx.n}/${P.sfx.cap}  music ${P.music.n}/${P.music.cap}  ui ${P.ui.n}` : `voices sfx ${AUD.voices}/${Q.voices}`);
  }
  L.push(`cars ${activeCars.length}/${cars.length}  peds ${peds.length}  parts ${parts.length}/${Q.parts}  stars ${wanted}`);
  return L;
}
function drawDebug(x, y) {
  const L = debugLines(); ctx.font = 'bold 12px monospace'; ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x - 6, y - 12, 330, L.length * 15 + 6);
  ctx.fillStyle = '#9f9'; L.forEach((t, i) => ctx.fillText(t, x, y + i * 15));
}
