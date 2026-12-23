'use strict';
// ================= PEDESTRIANS: looks, drawing, AI =================
const SKIN = ['#f3d7bd', '#eac39f', '#d9a982', '#c38b62', '#a56c46', '#8a5534', '#6b3f25', '#4f2e1b'];
const HAIRC = ['#16110d', '#2a1c12', '#4a2f1b', '#6e4826', '#9a6b3c', '#c9a35f', '#e0c88f', '#7d7d7d', '#bdbdbd', '#8c3b1f', '#241a14', '#16110d'];
const TOPC = ['#2b2d31', '#eeeeea', '#3a5a8c', '#8c2f2f', '#3f6b46', '#d9c7a1', '#6b4f8c', '#c75b2a', '#1f3b5a', '#9aa3ad', '#e2b33c', '#5a5f66', '#b84a6a', '#2f8c8c', '#704830', '#f2f2f2', '#141414'];
const PANTC = ['#22252b', '#2f3e5c', '#3b4f7a', '#5a4a3a', '#8a8070', '#1a1a1a', '#6b6b6b', '#3d5236', '#c8b89a', '#4a5a7a'];
const SHOEC = ['#151515', '#3a2a1e', '#eeeeee', '#5a3a22', '#2a2a3a', '#8a1c1c', '#d0d0d0'];
const ACCC = ['#2b2b2b', '#8c2f2f', '#2f4a6b', '#4a6b3a', '#6b4a2b', '#c75b2a'];

function finishLook(L) {
  L.topL = shade(L.topC, 0.2); L.topD = shade(L.topC, -0.32); L.skinD = shade(L.skin, -0.22); L.skinL = shade(L.skin, 0.15);
  L.hairL = shade(L.hairC, 0.25); L.accC = L.accC || pick(ACCC); L.capC = L.capC || pick(['#1f3b5a', '#8c2f2f', '#2b2b2b', '#3f6b46', '#e2b33c', '#eeeeea']);
  const longS = ['jacket', 'hoodie', 'coat', 'suit', 'cop', 'swat'];
  L.sleeve = L.top === 'tank' ? L.skin : L.topC; L.fore = longS.includes(L.top) ? L.topD : L.skin;
  return L;
}
function randomLook(dist) {
  const fem = Math.random() < 0.5;
  const L = { fem, skin: pick(SKIN), hairC: pick(HAIRC), build: rand(0.92, 1.1), sh: fem ? rand(0.86, 0.95) : rand(0.98, 1.1) };
  L.hair = fem ? pick(['long', 'long', 'pony', 'bun', 'short', 'afro', 'long', 'pony']) : pick(['short', 'short', 'buzz', 'bald', 'cap', 'short', 'afro', 'beanie', 'buzz']);
  const r = Math.random();
  if (dist === 0 && r < 0.35) {
    L.top = 'suit'; L.topC = pick(['#1f2228', '#2b3340', '#3a3d44', '#4a4036', '#22283a', '#55575c']); L.pantC = L.topC; L.tie = pick(['#8c1c1c', '#1c3c8c', '#7a6a2a', '#2a2a2a', '#5a2a6a']);
    L.acc = Math.random() < 0.4 ? 'brief' : (Math.random() < 0.35 ? 'phone' : null);
    if (L.hair === 'cap' || L.hair === 'beanie') L.hair = 'short';
  } else {
    L.top = fem && Math.random() < 0.25 ? 'dress' : pick(['tee', 'tee', 'jacket', 'hoodie', 'coat', 'tank', 'tee', 'hoodie']);
    L.topC = pick(TOPC); L.pantC = pick(PANTC);
    L.acc = pick([null, null, null, 'backpack', 'phone', fem ? 'bag' : null, 'backpack', fem ? 'bag' : 'phone']);
  }
  // district flavour: uptown shoppers carry bags and wear coats; the suburbs have joggers
  if (dist === 1 && L.top !== 'suit' && Math.random() < 0.3) { if (Math.random() < 0.5) L.acc = 'bag'; else L.top = pick(['coat', 'jacket']); }
  L.shoeC = pick(SHOEC);
  if (L.top === 'dress') L.pantC = L.topC;
  L.speed = rand(30, 44);
  if (dist === 2 && Math.random() < 0.14) { L.jog = true; L.top = pick(['tank', 'tee', 'hoodie']); L.acc = null; L.shoeC = pick(['#eeeeee', '#d0d0d0', '#8a1c1c']); L.speed = rand(62, 78); }
  if (L.hairC === '#bdbdbd' || L.hairC === '#7d7d7d') L.speed *= 0.8;
  return finishLook(L);
}
function copLook(swat) {
  return finishLook({ fem: Math.random() < 0.2, skin: pick(SKIN), hairC: pick(HAIRC), hair: swat ? 'helmet' : 'copcap', top: swat ? 'swat' : 'cop', topC: swat ? '#22262b' : '#1d2b4a', pantC: swat ? '#22262b' : '#1a2238', shoeC: '#111', build: 1.06, sh: 1.07, acc: null, speed: 40 });
}

let UID = 0;
function makePed(look, x, y, isCop) {
  return { id: ++UID, look, x, y, a: rand(-PI, PI), vx: 0, vy: 0, hp: isCop ? 120 : 100, dead: false, state: 'walk', ph: rand(0, TAU), moveAmt: 0, running: false, pose: null, poseT: 0, punch: 0,
    animT: 0, isCop: !!isCop, swat: look.top === 'swat', timer: 0, ox: rand(-5, 5), oy: rand(-5, 5), rot: Math.random() < .5 ? 1 : -1, spd: look.speed, bi: 0, bj: 0, tc: 0, cool: rand(0.5, 1.5), wpn: 0,
    seed: Math.random(), spin: 0, spinV: 0, fx: 0, fy: 0, fa: 0, killed: false, pool: false };
}

// ---------------- drawing ----------------
function drawHead(L, hx) {
  ctx.fillStyle = L.skin; circ(ctx, hx, 0, 4.2); ctx.fill();
  ctx.fillStyle = L.skinD; circ(ctx, hx - 0.2, -4.1, 1.1); ctx.fill(); circ(ctx, hx - 0.2, 4.1, 1.1); ctx.fill();
  ctx.fillStyle = L.skinD; circ(ctx, hx + 3.9, 0, 0.95); ctx.fill();
  const hc = L.hairC;
  const crown = () => { ctx.beginPath(); ctx.arc(hx, 0, 4.5, PI * 0.33, PI * 1.67); ctx.quadraticCurveTo(hx + 1.4, 0, hx + 4.5 * Math.cos(PI * 0.33), 4.5 * Math.sin(PI * 0.33)); ctx.closePath(); ctx.fill(); };
  switch (L.hair) {
    case 'short': ctx.fillStyle = hc; crown(); break;
    case 'long': ctx.fillStyle = hc; ell(ctx, hx - 3.2, 0, 4.2, 4.9); ctx.fill(); crown(); break;
    case 'pony': ctx.fillStyle = hc; crown(); ell(ctx, hx - 5.6, 0, 2.6, 1.5); ctx.fill(); break;
    case 'bun': ctx.fillStyle = hc; crown(); circ(ctx, hx - 4.6, 0, 2.2); ctx.fill(); break;
    case 'buzz': ctx.globalAlpha = 0.7; ctx.fillStyle = hc; crown(); ctx.globalAlpha = 1; break;
    case 'bald': ctx.fillStyle = 'rgba(255,255,255,.2)'; ell(ctx, hx - 0.6, -1.4, 2, 1.2); ctx.fill(); return;
    case 'afro': ctx.fillStyle = hc; circ(ctx, hx - 0.6, 0, 5.9); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.2)'; for (let k = 0; k < 6; k++) { circ(ctx, hx - 0.6 + Math.cos(k) * 3.6, Math.sin(k) * 3.6, 1.2); ctx.fill(); } break;
    case 'cap': ctx.fillStyle = shade(L.capC, -0.3); ell(ctx, hx + 4.4, 0, 2.6, 3.9); ctx.fill(); ctx.fillStyle = L.capC; circ(ctx, hx, 0, 4.6); ctx.fill(); ctx.fillStyle = shade(L.capC, 0.3); circ(ctx, hx, 0, 0.9); ctx.fill(); break;
    case 'beanie': ctx.fillStyle = L.capC; circ(ctx, hx - 0.2, 0, 4.7); ctx.fill(); ctx.strokeStyle = shade(L.capC, -0.3); ctx.lineWidth = 1; circ(ctx, hx - 0.2, 0, 3.6); ctx.stroke(); ctx.fillStyle = shade(L.capC, 0.35); circ(ctx, hx - 0.4, 0, 1.4); ctx.fill(); return;
    case 'copcap': ctx.fillStyle = '#0c0c0c'; ell(ctx, hx + 4.3, 0, 2.4, 3.9); ctx.fill(); ctx.fillStyle = '#16213a'; circ(ctx, hx, 0, 4.7); ctx.fill(); ctx.fillStyle = '#d8b44a'; circ(ctx, hx + 2.8, 0, 1); ctx.fill(); return;
    case 'helmet': ctx.fillStyle = '#2a2d30'; circ(ctx, hx - 0.2, 0, 5.1); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.12)'; ell(ctx, hx - 1.2, -1.6, 2.6, 1.4); ctx.fill(); ctx.fillStyle = '#0d0f11'; rr(ctx, hx + 3, -3.2, 1.8, 6.4, 0.8); ctx.fill(); return;
  }
  ctx.fillStyle = 'rgba(255,255,255,.13)'; ell(ctx, hx - 1, -1.6, 2.2, 1.1); ctx.fill();
}
function drawGunLocal(w) {
  if (w === 0) { ctx.fillStyle = '#161616'; rr(ctx, 8.5, -0.4, 6.8, 2.6, 0.8); ctx.fill(); ctx.fillStyle = '#2c2c2c'; ctx.fillRect(9, -0.2, 6, 0.8); }
  else if (w === 1) { ctx.fillStyle = '#1a1a1a'; ctx.fillRect(3, -0.6, 12, 3.2); ctx.fillRect(15, 0.2, 2.6, 1.5); ctx.fillRect(8.5, 2.4, 2, 3.4); ctx.fillStyle = '#333'; ctx.fillRect(4, -0.4, 4, 1); }
  else if (w === 2) { ctx.fillStyle = '#6b3d1e'; ctx.fillRect(-1.5, 0, 5.5, 2.6); ctx.fillStyle = '#1a1a1a'; ctx.fillRect(4, -0.2, 10, 3); ctx.fillStyle = '#7a4622'; ctx.fillRect(13.5, 0.1, 5, 2.6); ctx.fillStyle = '#1a1a1a'; ctx.fillRect(18.5, 0.6, 5.5, 1.4); ctx.beginPath(); ctx.moveTo(9, 2.8); ctx.quadraticCurveTo(10, 5.5, 12.5, 6.5); ctx.lineTo(13.5, 5.5); ctx.quadraticCurveTo(11.5, 4.5, 11, 2.8); ctx.fill(); }
  else { ctx.fillStyle = '#4a2e18'; ctx.fillRect(-1.5, 0, 6.5, 2.8); ctx.fillStyle = '#1a1a1a'; ctx.fillRect(5, 0, 17, 2.2); ctx.fillStyle = '#3d3d3d'; ctx.fillRect(10, 0.1, 6.5, 3.1); }
}
function drawArm(L, sx, sy, hx, hy, side) {
  const mx = (sx + hx) / 2, my = (sy + hy) / 2 + side * 1.4;
  ctx.strokeStyle = L.sleeve; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(mx, my); ctx.stroke();
  ctx.strokeStyle = L.fore; ctx.lineWidth = 2.7; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(hx, hy); ctx.stroke();
  ctx.fillStyle = (L.top === 'swat') ? '#151515' : L.skin; circ(ctx, hx, hy, 1.75); ctx.fill();
}
function drawPed(p) {
  const L = p.look, s = L.build * (p.isPlayer ? 1.04 : 1);
  ctx.save(); ctx.translate(p.x, p.y);
  if (p.dead || p.state === 'ragdoll') { drawBody(p, s); ctx.restore(); return; }
  const cr = (p.pose === 'cower' || p.state === 'getup') ? 0.84 : p.pose === 'handsup' ? 0.95 : 1;
  ctx.fillStyle = 'rgba(0,0,0,0.26)'; ell(ctx, 2.4, 3.2, 8 * s, 6.6 * s); ctx.fill();
  ctx.rotate(p.a + (p.roll || 0)); ctx.scale(s * cr, s * cr); // roll: tumbling after a bail-out
  const sh = L.sh, m = p.moveAmt || 0, run = p.running;
  const A = (run ? 7.5 : 4.7) * m, sw = Math.sin(p.ph || 0);
  ctx.lineCap = 'round';
  // legs & shoes
  const legC = L.top === 'dress' ? L.skin : L.pantC;
  for (const side of [-1, 1]) {
    const fx = (side < 0 ? sw : -sw) * A;
    ctx.strokeStyle = legC; ctx.lineWidth = 3.7; ctx.beginPath(); ctx.moveTo(-0.6, side * 2.7 * sh); ctx.lineTo(fx, side * 3.1 * sh); ctx.stroke();
    ctx.fillStyle = L.shoeC; ell(ctx, fx + 1.4, side * 3.1 * sh, 2.8, 1.8); ctx.fill();
  }
  if (L.top === 'dress') { ctx.fillStyle = L.topD; ell(ctx, -0.4, 0, 6.2, 6.8 * sh); ctx.fill(); }
  if (L.top === 'coat') { ctx.fillStyle = L.topD; ell(ctx, -2.2, 0, 5.6, 6.6 * sh); ctx.fill(); }
  // hands
  const pose = p.pose, pt = clamp(p.poseT || 0, 0, 1);
  let lh = [-sw * A * 0.85 + 0.5, -7.4 * sh], rh = [sw * A * 0.85 + 0.5, 7.4 * sh];
  if (run) { lh = [-sw * 5.5 + 2.5, -6.4 * sh]; rh = [sw * 5.5 + 2.5, 6.4 * sh]; }
  switch (pose) {
    case 'gun': if (p.wpn === 0) { lh = [11, -0.6]; rh = [11.8, 1.6]; } else { rh = [5.5, 3.2]; lh = [12.8, 0.6]; } break;
    case 'reach': rh = [lerp(rh[0], 12.5, pt), lerp(rh[1], 3.5, pt)]; break;
    case 'pull': lh = [lerp(12, 5, pt), -3.2]; rh = [lerp(12.5, 5.5, pt), 3.2]; break;
    case 'punch': { const k = clamp(p.punch, 0, 1); rh = [lerp(5, 16, k), lerp(5.5, 1, k)]; lh = [7, -4]; break; }
    case 'flail': { const t = p.animT * 19; lh = [4 + Math.sin(t) * 5, -8 - Math.cos(t * 1.3) * 3]; rh = [4 + Math.cos(t * 1.1) * 5, 8 + Math.sin(t * 0.9) * 3]; break; }
    case 'cower': lh = [2.4, -3.4]; rh = [2.4, 3.4]; break;
    case 'phone': rh = [3.8, 4.3]; break;
    case 'handsup': lh = [2.5, -9.2]; rh = [2.5, 9.2]; break; // arms out wide, palms showing
    case 'point': rh = [13.5, 2.2]; break;
    case 'throw': rh = [lerp(11, -4, pt), lerp(3, 10, pt)]; lh = [5, -7]; break;
  }
  if (L.acc === 'backpack') {
    ctx.fillStyle = L.accC; rr(ctx, -8.4, -4.4 * sh, 5.4, 8.8 * sh, 1.8); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.25)'; rr(ctx, -8.8, -2.4 * sh, 2, 4.8 * sh, 0.8); ctx.fill();
  }
  // torso
  if (Q.fancy) { const tg = ctx.createRadialGradient(1.2, -2.2 * sh, 0.5, 0, 0, 7.8 * sh); tg.addColorStop(0, L.topL); tg.addColorStop(0.55, L.topC); tg.addColorStop(1, L.topD); ctx.fillStyle = tg; }
  else ctx.fillStyle = L.topC; ell(ctx, 0, 0, L.top === 'swat' ? 5.4 : 4.6, (L.top === 'swat' ? 7.6 : 7) * sh); ctx.fill();
  switch (L.top) {
    case 'tee': ctx.strokeStyle = L.topD; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(1.4, 0, 2.6, -1.3, 1.3); ctx.stroke(); break;
    case 'tank': ctx.fillStyle = L.skin; ell(ctx, 0.2, -5.4 * sh, 2, 1.5); ctx.fill(); ell(ctx, 0.2, 5.4 * sh, 2, 1.5); ctx.fill(); break;
    case 'jacket': ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.8; line(ctx, 4.3, 0, 2.2, 0); ctx.fillStyle = L.topD; ctx.beginPath(); ctx.moveTo(1, -2.6); ctx.lineTo(3.8, -1); ctx.lineTo(1.4, -0.8); ctx.fill(); ctx.beginPath(); ctx.moveTo(1, 2.6); ctx.lineTo(3.8, 1); ctx.lineTo(1.4, 0.8); ctx.fill(); break;
    case 'hoodie': ctx.fillStyle = L.topD; ell(ctx, -2.8, 0, 2.4, 3.4); ctx.fill(); ctx.strokeStyle = '#ddd'; ctx.lineWidth = 0.6; line(ctx, 3.2, -1, 4.4, -1.2); line(ctx, 3.2, 1, 4.4, 1.2); break;
    case 'coat': ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = 0.8; line(ctx, 4.3, -0.6, -4, -0.6); break;
    case 'suit': ctx.fillStyle = '#f2f2f2'; ctx.beginPath(); ctx.moveTo(4.4, -1.6); ctx.lineTo(1.6, 0); ctx.lineTo(4.4, 1.6); ctx.fill(); ctx.fillStyle = L.tie; ctx.fillRect(3.2, -0.6, 1.4, 1.2); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(0.5, -5.8 * sh); ctx.lineTo(0.5, 5.8 * sh); ctx.stroke(); break;
    case 'cop': ctx.fillStyle = '#2a3a5c'; rr(ctx, -1.5, -6.6 * sh, 3.4, 2, 0.6); ctx.fill(); rr(ctx, -1.5, 4.6 * sh, 3.4, 2, 0.6); ctx.fill(); ctx.fillStyle = '#d8b44a'; circ(ctx, 2.8, -3.2, 0.9); ctx.fill(); ctx.fillStyle = '#111'; ctx.fillRect(0.6, 4, 2, 1.6); break;
    case 'swat': ctx.fillStyle = '#3a3f44'; rr(ctx, -3.6, -5 * sh, 8, 10 * sh, 2); ctx.fill(); ctx.fillStyle = '#2b2f33'; ctx.fillRect(1.6, -4, 2, 2.4); ctx.fillRect(1.6, -0.9, 2, 2.4); ctx.fillRect(1.6, 2.2, 2, 2.2); break;
    case 'dress': ctx.strokeStyle = L.topD; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.arc(1.4, 0, 2.4, -1.2, 1.2); ctx.stroke(); break;
  }
  if (L.acc === 'backpack') { ctx.strokeStyle = shade(L.accC, -0.3); ctx.lineWidth = 1.1; line(ctx, -3.5, -3.6 * sh, 2, -3.6 * sh); line(ctx, -3.5, 3.6 * sh, 2, 3.6 * sh); }
  if (pose === 'gun') drawGunLocal(p.wpn);
  drawArm(L, 0.3, -6.1 * sh, lh[0], lh[1], -1); drawArm(L, 0.3, 6.1 * sh, rh[0], rh[1], 1);
  if (L.acc === 'bag' && pose !== 'gun') { ctx.fillStyle = L.accC; rr(ctx, lh[0] - 3, lh[1] - 2.5, 6, 4, 1); ctx.fill(); ctx.strokeStyle = shade(L.accC, -0.4); ctx.lineWidth = 0.6; ctx.stroke(); }
  if (L.acc === 'brief' && !pose) { ctx.fillStyle = '#3a2516'; rr(ctx, rh[0] - 4, rh[1] - 0.5, 8, 3.2, 0.8); ctx.fill(); }
  if (pose === 'phone') { ctx.fillStyle = '#111'; ctx.fillRect(rh[0] - 0.8, rh[1] - 1.8, 2.2, 3.4); ctx.fillStyle = 'rgba(140,200,255,.85)'; ctx.fillRect(rh[0] - 0.4, rh[1] - 1.4, 1.4, 2.6); }
  ctx.fillStyle = L.skinD; circ(ctx, 0.6, 0, 2.4); ctx.fill();
  drawHead(L, 0.9);
  if (p.flinch > 0) { ctx.fillStyle = `rgba(255,255,255,${p.flinch * 2})`; circ(ctx, 0, 0, 8); ctx.fill(); }
  ctx.restore();
  if (p.state === 'call') { // a pulsing ring so the player can spot the caller and stop the call
    const k = (p.animT * 1.6) % 1; ctx.strokeStyle = `rgba(255,255,255,${0.75 * (1 - k)})`; ctx.lineWidth = 2; circ(ctx, p.x, p.y, 10 + k * 14); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 10px Arial'; ctx.textAlign = 'center'; ctx.fillText('CALLING', p.x, p.y - 20);
  }
}
function drawBody(p, s) {
  const L = p.look, q = p.seed;
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ell(ctx, 3, 3.5, 15 * s, 9 * s, p.a + p.spin); ctx.fill();
  ctx.rotate(p.a + p.spin); ctx.scale(s, s); ctx.lineCap = 'round';
  const legC = L.top === 'dress' ? L.skin : L.pantC;
  const f1 = [-17, -3.5 - q * 5], f2 = [-16.5, 3.5 + (1 - q) * 5];
  ctx.strokeStyle = legC; ctx.lineWidth = 4; line(ctx, -3, -2.6, f1[0], f1[1]); line(ctx, -3, 2.6, f2[0], f2[1]);
  ctx.fillStyle = L.shoeC; ell(ctx, f1[0] - 1, f1[1], 2.2, 2.6); ctx.fill(); ell(ctx, f2[0] - 1, f2[1], 2.2, 2.6); ctx.fill();
  if (L.top === 'dress') { ctx.fillStyle = L.topD; ell(ctx, -5, 0, 7, 6.5); ctx.fill(); }
  const h1 = [10 - q * 13, -13 + q * 3], h2 = [2 + q * 10, 12.5 - q * 3];
  drawArm(L, 6.5, -5.4, h1[0], h1[1], -1); drawArm(L, 6.5, 5.4, h2[0], h2[1], 1);
  const tg = ctx.createLinearGradient(0, -6, 0, 6); tg.addColorStop(0, L.topL); tg.addColorStop(1, L.topD);
  ctx.fillStyle = tg; ell(ctx, 1.8, 0, 8.4, 5.8); ctx.fill();
  if (L.top === 'suit') { ctx.fillStyle = '#f2f2f2'; ctx.beginPath(); ctx.moveTo(9, -2); ctx.lineTo(4, 0); ctx.lineTo(9, 2); ctx.fill(); ctx.fillStyle = L.tie; ctx.fillRect(4, -0.7, 5, 1.4); }
  if (L.top === 'swat') { ctx.fillStyle = '#3a3f44'; rr(ctx, -4, -4.5, 12, 9, 2); ctx.fill(); }
  ctx.save(); ctx.translate(10.6, 0); ctx.rotate(q > 0.5 ? 0.3 : -0.3); drawHead(L, 0); ctx.restore();
}

// ---------------- civilian AI ----------------
const CROSS = { 0: [[-1, 0, 1, 1, 0, 0], [0, -1, 3, 0, 0, 0]], 1: [[1, 0, 0, 1, 1, 0], [0, -1, 2, 0, 1, 0]], 2: [[1, 0, 3, 1, 1, 1], [0, 1, 1, 0, 1, 1]], 3: [[-1, 0, 2, 1, 0, 1], [0, 1, 0, 0, 0, 1]] };
function crossOpts(bi, bj, c) {
  const out = [];
  for (const o of CROSS[c]) { const nb = bi + o[0], nj = bj + o[1]; if (nb < 0 || nj < 0 || nb >= NX - 1 || nj >= NY - 1) continue; out.push({ bi: nb, bj: nj, c: o[2], vert: o[3] === 1, ni: bi + o[4], nj: bj + o[5] }); }
  return out;
}
function atCorner(p) {
  const r = Math.random();
  if (r < 0.06) { p.state = 'idle'; p.timer = rand(2, 6); p.idlePose = Math.random() < .5 ? 'phone' : null; return; }
  if (r < 0.4) {
    const opts = crossOpts(p.bi, p.bj, p.tc);
    if (opts.length) {
      const o = pick(opts); p.nbi = o.bi; p.nbj = o.bj; p.ncorner = o.c;
      const t = cornerPt(o.bi, o.bj, o.c); p.cx = t.x + p.ox; p.cy = t.y + p.oy; p.crossVert = o.vert;
      p.state = lit(o.ni, o.nj) ? 'wait' : 'cross'; return;
    }
  }
  p.tc = (p.tc + (p.rot > 0 ? 1 : 3)) % 4; if (Math.random() < 0.12) p.rot = -p.rot;
  p.state = 'walk';
}
// ---------------- reactions (pass 2, Phase 3a) ----------------
// A threat no longer flips peds straight to flee: they notice first (stop, turn to look), then flee, cower or stand
// and watch, then recover (walk off looking back) before rejoining the sidewalk loop. Severity decides who can
// override whom: a ped watching a fist fight still runs when the shooting starts. Probabilities are for an average
// ped; p.seed < 0.2 are bolder (watch more), p.seed > 0.85 more fearful (cower more).
const REACT = {
  horn:   { sev: 1, delay: [0.08, 0.25], flee: 0.05, cower: 0, watch: 0.25, startle: true },
  punch:  { sev: 2, delay: [0.2, 0.5], flee: 0.35, cower: 0.05, watch: 0.55 },
  body:   { sev: 2, delay: [0.3, 0.7], flee: 0.35, cower: 0, watch: 0.55 },
  hijack: { sev: 2, delay: [0.15, 0.4], flee: 0.5, cower: 0.08, watch: 0.4 },
  car:    { sev: 3, delay: [0.05, 0.15], flee: 0.75, cower: 0, watch: 0.25 }, // after a dodge
  known:  { sev: 2, delay: [0.15, 0.45], flee: 0.85, cower: 0.05, watch: 0.1 }, // recognised the player from their criminal profile
  aim:    { sev: 3, delay: [0.1, 0.25], flee: 0.8, cower: 0.2, watch: 0 },   // after hands-up
  shot:   { sev: 4, delay: [0.08, 0.3], flee: 0.66, cower: 0.26, watch: 0.04 },
  boom:   { sev: 5, delay: [0.04, 0.18], flee: 0.7, cower: 0.3, watch: 0 },
};
const PEDR = {
  noticeDist: 1500,       // extra notice delay: distance / this (s)
  watchT: [2.2, 4.5],     // standing and watching a scene
  recoverT: [2, 4],       // walking off and glancing back after fleeing
  dodgeT: 0.55, dodgeSpd: 2.6, // diving out of a car's way: seconds, multiple of walking speed
  handsT: [1.4, 2.6],     // hands up while a gun is pointed at them; they bolt when it lowers
  aimRange: 320, aimCone: 0.24, // gun aimed: distance and half-angle (rad)
  bodyScan: [0.5, 0.9], bodyRange: 95, // walking peds look for bodies this often (s) and this close
  carLook: 150, carHalf: 26, // a car on the sidewalk threatens peds within this far ahead and this far either side
};
// D3 witnesses: someone who sees the player punch, hijack or kill phones it in. One call at a time; the call
// takes callT seconds in the phone pose and adds one star, never taking the player above maxStars by itself.
// Hurting, scaring or killing the caller before it finishes cancels the call.
const WITC = { callT: [3, 5], cool: 30, maxStars: 2, chance: 0.6, kinds: { punch: 1, hijack: 1, body: 1 } };
const WIT = { caller: null, cool: 0 };
const PED_SEV = { notice: 0, watch: 1, call: 1, recover: 0, dodge: 3, handsup: 3, flee: 4, cower: 4 };
function canReact(p) { return !(p.dead || p.state === 'ragdoll' || p.state === 'dragged' || p.state === 'getup' || p.isPlayer || p.gang || p.npc || p.isCop || p.mission); }
function startFlee(p, fx, fy, t) {
  if (p.dead || p.state === 'ragdoll' || p.state === 'dragged' || p.isPlayer || p.gang || p.npc) return;
  if (p.isCop && wanted > 0) return;
  if (p.state !== 'flee' && p.state !== 'cower') { p.state = Math.random() < 0.22 ? 'cower' : 'flee'; p.timer = p.state === 'cower' ? rand(1.5, 3) : (t || rand(6, 11)); p.fa = rand(-1, 1); }
  else if (p.state === 'flee') p.timer = Math.max(p.timer, 4);
  p.fx = fx; p.fy = fy; p.sev = 4;
}
// queue a staged reaction for one ped (kind from REACT)
function reactPed(p, kind, x, y, byPlayer) {
  if (!canReact(p)) return;
  const R = REACT[kind], d = hyp(p.x - x, p.y - y), cur = p.state === 'notice' ? (p.rsev || 0) : (PED_SEV[p.state] !== undefined && p.state !== 'recover' ? (p.sev || PED_SEV[p.state]) : -1);
  if (p.state === 'flee' && R.sev >= 3) { p.timer = Math.max(p.timer, 4); p.fx = x; p.fy = y; return; } // already running: keep running
  if (R.sev <= cur) return; // never downgrade (a ped running from gunfire does not stop to watch a horn)
  p.state = 'notice'; p.rk = kind; p.rsev = R.sev; p.fx = x; p.fy = y; p.byPl = !!byPlayer;
  p.timer = rand(R.delay[0], R.delay[1]) + d / PEDR.noticeDist; p.vx = p.vy = 0;
}
// what a ped does once the notice delay is over
function resolveReact(p) {
  const R = REACT[p.rk] || REACT.shot, q = p.seed, d = hyp(p.x - p.fx, p.y - p.fy);
  let fl = R.flee, cw = R.cower, wa = R.watch;
  if (q < 0.2) { wa += 0.25; fl -= 0.15; } else if (q > 0.85) { cw += 0.2; wa -= 0.2; }
  if (R.sev >= 4 && d < 140) { cw += 0.1; wa = 0; } // close to gunfire: nobody stands around
  const r = Math.random() * Math.max(0.01, fl + cw + wa + (R.startle ? 1 - fl - cw - wa : 0));
  if (r < fl) { p.state = 'flee'; p.timer = rand(6, 11); p.fa = rand(-1, 1); p.sev = R.sev; }
  else if (r < fl + cw) { p.state = 'cower'; p.timer = rand(1.5, 3.2); p.sev = R.sev; }
  else if (r < fl + cw + wa) {
    p.state = 'watch'; p.timer = rand(PEDR.watchT[0], PEDR.watchT[1]); p.sev = 1; p.point = Math.random() < 0.35;
    // D3: a watcher who saw the player do it may phone the police
    if (p.byPl && WITC.kinds[p.rk] && !WIT.caller && WIT.cool <= 0 && wanted < WITC.maxStars && Math.random() < WITC.chance && los(p.x, p.y, p.fx, p.fy)) {
      p.state = 'call'; p.timer = rand(WITC.callT[0], WITC.callT[1]); WIT.caller = p; p.point = false; notify('A witness is calling the police');
    }
  }
  else { p.state = 'walk'; p.sev = 0; } // startled, carries on
}
function alertPeds(x, y, r, fromCop, kind, byPlayer) {
  kind = kind || 'shot';
  for (const p of peds) { if (p.dead || p.isCop) continue; if (Math.abs(p.x - x) > r || Math.abs(p.y - y) > r) continue; if (hyp(p.x - x, p.y - y) < r) reactPed(p, kind, x, y, byPlayer); }
  if (kind === 'body' || kind === 'horn') return; // drivers ignore bodies and horns
  // drivers: a startle first (hard brake, maybe a horn), then they floor it (panic: fast, ignore lights, swerve round things)
  for (const c of activeCars) if (c.ai && c.driver && !c.driver.isCop && hyp(c.x - x, c.y - y) < r * 0.8) {
    if (!(c.ai.panic > 0)) { c.ai.startle = rand(0.2, 0.55); if (Math.random() < 0.5) SND.horn(c.x, c.y, c); }
    c.ai.panic = rand(6, 10);
  }
}
// the caller finished: one star (never above WITC.maxStars from witnesses)
function witnessReport(p) {
  WIT.caller = null; WIT.cool = WITC.cool;
  if (wanted >= WITC.maxStars || player.dead) return;
  const s = wanted + 1; heat = Math.max(heat, [0, 1, 4, 9][s]); wanted = s; starPulse = 1.2; SND.star(s); spotted();
  notify('A witness called the police');
}
function witnessTick(dt) {
  if (WIT.cool > 0) WIT.cool -= dt;
  const c = WIT.caller; if (!c) return;
  if (c.dead || c.state !== 'call' || peds.indexOf(c) < 0) { WIT.caller = null; WIT.cool = Math.max(WIT.cool, 6); } // cancelled
}
// per frame, once: a gun pointed at someone, and the player's car on the sidewalk
function pedThreats(dt) {
  witnessTick(dt);
  const P = player;
  if (!P.inCar && !P.dead && P.cur >= 0 && aimHeld()) {
    for (const p of peds) {
      if (!canReact(p) || p.state === 'flee' || p.state === 'cower') continue;
      const dx = p.x - P.x, dy = p.y - P.y; if (Math.abs(dx) > PEDR.aimRange || Math.abs(dy) > PEDR.aimRange) continue;
      const d = hyp(dx, dy); if (d > PEDR.aimRange || Math.abs(wrapA(Math.atan2(dy, dx) - P.a)) > PEDR.aimCone + 10 / Math.max(10, d)) continue;
      if (p.state !== 'handsup') { p.state = 'handsup'; p.sev = 3; p.vx = p.vy = 0; p.fx = P.x; p.fy = P.y; }
      p.timer = rand(PEDR.handsT[0], PEDR.handsT[1]); p.aimed = 0.2; // refreshed while the aim stays on them
    }
  }
  const c = P.inCar;
  if (c && Math.abs(c.speed) > 80 && kerbZone(c.x, c.y) === 1) {
    const fx = Math.cos(c.a) * Math.sign(c.speed), fy = Math.sin(c.a) * Math.sign(c.speed), look = PEDR.carLook + Math.abs(c.speed) * 0.25;
    for (const p of peds) {
      if (!canReact(p) || p.state === 'dodge') continue;
      const dx = p.x - c.x, dy = p.y - c.y, ahead = dx * fx + dy * fy, side = -dx * fy + dy * fx;
      if (ahead < 0 || ahead > look || Math.abs(side) > PEDR.carHalf + 12) continue;
      const s = side === 0 ? (p.seed > 0.5 ? 1 : -1) : Math.sign(side);
      p.state = 'dodge'; p.sev = 3; p.timer = PEDR.dodgeT; p.dvx = -fy * s; p.dvy = fx * s; p.fx = c.x; p.fy = c.y;
      if (Math.random() < 0.5) SND.yelp && SND.yelp(p.x, p.y);
    }
  }
}
function moveTo(p, tx, ty, spd, dt) {
  const dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy);
  if (d > 0.5) { const v = Math.min(spd, d / dt); p.vx = dx / d * v; p.vy = dy / d * v; } else { p.vx = 0; p.vy = 0; }
}
function animPed(p, dt, faceMove) {
  const sp = hyp(p.vx, p.vy);
  if (faceMove && sp > 3) { const ta = Math.atan2(p.vy, p.vx); p.a += wrapA(ta - p.a) * Math.min(1, dt * 10); }
  p.moveAmt = clamp(sp / (p.running ? 90 : 36), 0, 1); p.ph += sp * dt * (p.running ? 0.15 : 0.2);
}
// the nearest body this ped can see that is still "fresh" (seen by fewer than 6 peds, so a body does not empty the street forever)
function nearBody(p) {
  const R = PEDR.bodyRange;
  for (const q of peds) { if (!q.dead || (q.seen || 0) > 5 || q === p) continue; if (Math.abs(q.x - p.x) < R && Math.abs(q.y - p.y) < R && hyp(q.x - p.x, q.y - p.y) < R) return q; }
  return null;
}
function civAI(p, dt) {
  let tx = null, ty = null, spd = p.spd; p.running = false;
  p.pose = (p.look.acc === 'phone') ? 'phone' : null;
  switch (p.state) {
    case 'walk': { const c = cornerPt(p.bi, p.bj, p.tc); tx = c.x + p.ox; ty = c.y + p.oy; if (hyp(tx - p.x, ty - p.y) < 4) atCorner(p);
      if (p.look.jog) { p.running = true; spd = p.look.speed; }
      p.scanT = (p.scanT === undefined ? rand(0, PEDR.bodyScan[1]) : p.scanT) - dt;
      if (p.scanT <= 0) { p.scanT = rand(PEDR.bodyScan[0], PEDR.bodyScan[1]); const b = nearBody(p); if (b) { b.seen = (b.seen || 0) + 1; reactPed(p, 'body', b.x, b.y); } }
      break; }
    case 'cross': { tx = p.cx; ty = p.cy; spd *= 1.15; if (hyp(tx - p.x, ty - p.y) < 4) { p.bi = p.nbi; p.bj = p.nbj; p.tc = p.ncorner; atCorner(p); } break; }
    case 'wait': { if (pedCanCross(p.crossVert)) p.state = 'cross'; const ta = Math.atan2(p.cy - p.y, p.cx - p.x); p.a += wrapA(ta - p.a) * Math.min(1, dt * 5); break; }
    case 'idle': { p.timer -= dt; p.pose = p.idlePose || p.pose; if (p.timer <= 0) p.state = 'walk'; break; }
    case 'flee': {
      p.timer -= dt; p.running = true; spd = p.look.speed * 2.9; p.pose = null;
      const dx = p.x - p.fx, dy = p.y - p.fy, d = hyp(dx, dy) || 1; p.fa += rand(-1, 1) * dt * 1.5; p.fa = clamp(p.fa, -1.1, 1.1);
      const ca = Math.cos(p.fa), sa = Math.sin(p.fa), ux = dx / d, uy = dy / d;
      tx = p.x + (ux * ca - uy * sa) * 60; ty = p.y + (ux * sa + uy * ca) * 60;
      if (p.timer <= 0) { p.state = 'recover'; p.timer = rand(PEDR.recoverT[0], PEDR.recoverT[1]); } break;
    }
    case 'cower': { p.timer -= dt; p.pose = 'cower'; if (p.timer <= 0) { p.state = 'flee'; p.timer = rand(4, 7); } break; }
    case 'notice': { // stop and turn to the source; resolveReact picks what happens next
      p.timer -= dt; const ta = Math.atan2(p.fy - p.y, p.fx - p.x); p.a += wrapA(ta - p.a) * Math.min(1, dt * 9);
      if (p.timer <= 0) resolveReact(p); break; }
    case 'watch': { // gawk at the scene, some point; walk off when done
      p.timer -= dt; const ta = Math.atan2(p.fy - p.y, p.fx - p.x); p.a += wrapA(ta - p.a) * Math.min(1, dt * 4);
      p.pose = p.point ? 'point' : (p.look.acc === 'phone' ? 'phone' : null);
      if (p.timer <= 0) { p.state = 'recover'; p.timer = rand(PEDR.recoverT[0], PEDR.recoverT[1]) * 0.6; p.sev = 0; } break; }
    case 'call': { // D3: phone to the ear, half turned away from the scene; witnessReport when done
      p.timer -= dt; p.pose = 'phone'; const ta = Math.atan2(p.fy - p.y, p.fx - p.x) + 0.9; p.a += wrapA(ta - p.a) * Math.min(1, dt * 3);
      if (p.timer <= 0) { witnessReport(p); p.state = 'recover'; p.timer = rand(2, 3); p.sev = 0; } break; }
    case 'handsup': { // a gun is on them: freeze with hands up, bolt once it moves away
      p.timer -= dt; p.aimed -= dt; p.pose = 'handsup'; const ta = Math.atan2(p.fy - p.y, p.fx - p.x); p.a += wrapA(ta - p.a) * Math.min(1, dt * 8);
      if (p.aimed <= 0 || p.timer <= 0) { p.rk = 'aim'; resolveReact(p); if (p.state === 'watch' || p.state === 'walk') { p.state = 'flee'; p.timer = rand(6, 10); p.fa = rand(-1, 1); } } break; }
    case 'dodge': { // dive sideways out of a car's path
      p.timer -= dt; p.running = true; p.pose = null; spd = p.look.speed * PEDR.dodgeSpd;
      tx = p.x + p.dvx * 40; ty = p.y + p.dvy * 40;
      if (p.timer <= 0) { p.rk = 'car'; resolveReact(p); } break; }
    case 'recover': { // walk on, glancing back at where the trouble was
      p.timer -= dt; const dx = p.x - p.fx, dy = p.y - p.fy, d = hyp(dx, dy) || 1;
      tx = p.x + dx / d * 40; ty = p.y + dy / d * 40; spd = p.spd * 1.15;
      p.glance = (p.glance || 0) + dt; if (p.glance > 1.6) p.glance = -0.5;
      if (p.timer <= 0) { p.state = 'return'; p.sev = 0; } break; }
    case 'return': {
      const bi = bIdx(XS, p.x), bj = bIdx(YS, p.y); let best = 0, bd = 1e9;
      for (let c = 0; c < 4; c++) { const q = cornerPt(bi, bj, c), d = hyp(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = c; } }
      p.bi = bi; p.bj = bj; p.tc = best; p.state = 'walk'; break;
    }
    default: p.state = 'return';
  }
  if (tx !== null) moveTo(p, tx, ty, spd, dt); else { p.vx = 0; p.vy = 0; }
  p.x += p.vx * dt; p.y += p.vy * dt;
  if (p.vx || p.vy || p.state === 'flee') { // D9: every moving civilian collides with buildings and props, not only runners
    const pu = pushObj(p, 6, true);
    if (Math.abs(pu[0]) + Math.abs(pu[1]) > 0.3) { if (p.state === 'flee') p.fa += (p.seed > 0.5 ? 1 : -1) * dt * 4; else if (p.state === 'dodge') { p.dvx = -p.dvx; p.dvy = -p.dvy; } }
  }
  animPed(p, dt, p.state !== 'notice' && p.state !== 'watch' && p.state !== 'handsup');
  if (p.state === 'recover' && p.glance < 0) p.a += wrapA(Math.atan2(p.fy - p.y, p.fx - p.x) - p.a) * Math.min(1, dt * 6); // a look back
}
function updatePed(p, dt) {
  p.animT += dt; if (p.flinch > 0) p.flinch -= dt;
  if (p.dead) {
    if (p.vx || p.vy) {
      p.x += p.vx * dt; p.y += p.vy * dt; const f = Math.max(0, 1 - 6 * dt); p.vx *= f; p.vy *= f; pushObj(p, 6, true);
      if (hyp(p.vx, p.vy) < 4) { p.vx = 0; p.vy = 0; }
    }
    if (!p.vx && !p.pool) { p.pool = true; koStars(p.x + Math.cos(p.a) * 3, p.y + Math.sin(p.a) * 3); }
    return;
  }
  if (p.state === 'dragged') return;
  if (p.state === 'ragdoll') {
    p.x += p.vx * dt; p.y += p.vy * dt; const f = Math.max(0, 1 - 3.2 * dt); p.vx *= f; p.vy *= f; p.spin += p.spinV * dt; p.spinV *= f;
    const pu = pushObj(p, 6, true); if (pu[0] || pu[1]) { p.vx *= 0.3; p.vy *= 0.3; }
    p.timer -= dt;
    if (p.timer <= 0 && hyp(p.vx, p.vy) < 30) {
      p.a += p.spin; p.spin = 0;
      if (p.hp <= 0) { p.dead = true; p.vx = p.vy = 0; } else { p.state = 'getup'; p.timer = 0.7; }
    }
    return;
  }
  if (p.state === 'getup') { p.timer -= dt; p.moveAmt = 0; if (p.timer <= 0) { p.state = p.gang ? 'gang' : 'walk'; if (p.gang) p.aggro = true; else startFlee(p, player.x, player.y, rand(6, 10)); } return; }
  if (p.isCop) return copAI(p, dt);
  if (p.gang) return gangAI(p, dt);
  if (p.npc) return npcAI(p, dt);
  civAI(p, dt);
}

function spawnPed(fx, fy, init, patrol) { // patrol: a foot patrol, wherever it is (district memory)
  const a = rand(0, TAU), d = init ? rand(60, 1300) : rand(650, 1500), x = fx + Math.cos(a) * d, y = fy + Math.sin(a) * d;
  if (x < XS[0] || x > XS[NX - 1] || y < YS[0] || y > YS[NY - 1]) return false;
  const bi = bIdx(XS, x), bj = bIdx(YS, y), c = ri(0, 3), c2 = (c + 1) % 4;
  const p1 = cornerPt(bi, bj, c), p2 = cornerPt(bi, bj, c2), t = Math.random();
  const px = lerp(p1.x, p2.x, t), py = lerp(p1.y, p2.y, t);
  if (!init && onScreen(px, py, 60)) return false;
  if (isWater(px, py) || inBuilding(px, py, 4)) return false; // D9
  const dist = rowDist(bj);
  const cop = patrol || dist !== 2 && Math.random() < 0.05;
  const p = makePed(cop ? copLook(false) : randomLook(dist), 0, 0, cop);
  p.x = px + p.ox; p.y = py + p.oy; p.bi = bi; p.bj = bj; p.tc = c2; p.rot = 1; p.state = 'walk';
  if (cop) p.patrol = true;
  peds.push(p); return true;
}
