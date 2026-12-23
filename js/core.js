'use strict';
// ================= CORE: settings, quality presets, canvas, math, textures, input =================
// localStorage with an in-memory fallback: on a managed or full device a write can throw, and then the session keeps
// its progress in STORE.mem until the page closes. STORE.warn is raised once and shown as a single in-game notice.
const STORE = {
  mem: {}, ok: true, warn: false,
  get(k, d) { try { const v = k in this.mem ? this.mem[k] : localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) {
    const s = JSON.stringify(v);
    try { localStorage.setItem(k, s); delete this.mem[k]; } catch (e) { this.mem[k] = s; if (this.ok) { this.ok = false; this.warn = true; } }
  },
  save(k) { return migrateSave(this.get(k, null)); }, // a versioned save, lifted to the current schema (null when there is none)
};
// Save schema. Version 1 had no v field: pv.free { money, owned, ammo }, pv.story { done, money, ammo, owned }.
// Version 2 adds pos (where the player was, and the car) to both, and cur (the mission step to resume) to pv.story.
const SAVE_V = 2;
const MIGRATE = { 1: s => Object.assign({ pos: null }, s, { v: 2 }) }; // MIGRATE[n] lifts a version n save to n + 1
function migrateSave(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
  while ((s.v || 1) < SAVE_V) s = MIGRATE[s.v || 1](s);
  return s; // a save from a newer version is read as is; unknown fields are kept when it is written back
}
const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
const IS_TOUCH = (navigator.maxTouchPoints || 0) > 0 && !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
const SET = Object.assign({ gfx: 'auto', fps: false, touch: 'auto', master: 0.85, sfx: 1, music: 0.55, amb: 0.7, zoom: 1, discreet: false, sound: false, scheme: 'auto', cap30: false, hud: 'standard' }, STORE.get('pv.settings', {}));
function saveSettings() { STORE.set('pv.settings', SET); }
// quality presets: low-end tablets get lower resolution, half-res ground tiles, fewer people and cheaper effects
const PRESETS = {
  low: { name: 'Low', dpr: 1, minRS: 0.65, chunkS: 0.5, chunkMax: 12, chunkBudget: 1, ped: 0.55, car: 0.62, parts: 420, fancy: false, windows: false, voices: 18, verb: 1.3 },
  // School mode: Low, with at most 100 particles and no reverb, for Chromebooks and tablets that must stay cool and quiet
  school: { name: 'School mode', dpr: 1, minRS: 0.65, chunkS: 0.5, chunkMax: 12, chunkBudget: 1, ped: 0.55, car: 0.62, parts: 100, fancy: false, windows: false, voices: 18, verb: 0 },
  medium: { name: 'Medium', dpr: 1.25, minRS: 0.7, chunkS: 0.75, chunkMax: 16, chunkBudget: 2, ped: 0.8, car: 0.82, parts: 900, fancy: true, windows: false, voices: 24, verb: 2 },
  high: { name: 'High', dpr: 1.5, minRS: 0.8, chunkS: 1, chunkMax: 22, chunkBudget: 3, ped: 1, car: 1, parts: 1800, fancy: true, windows: true, voices: 32, verb: 2.6 },
};
// Low-end profile: iOS, touch tablets and devices reporting 4 GB or less get Low under Auto (dpr 1, half-res
// chunks, 12 cached chunks ≈ 13 MB, fewer peds and particles). Auto never picks High there.
const LOW_END = IS_IOS || IS_TOUCH || /\bCrOS\b/.test(navigator.userAgent) || (navigator.deviceMemory > 0 && navigator.deviceMemory <= 4);
function autoQuality() { return LOW_END ? 'school' : 'high'; }
let qName = SET.gfx === 'auto' ? autoQuality() : SET.gfx;
if (!PRESETS[qName]) qName = autoQuality();
let Q = PRESETS[qName];
let RS = 1; // adaptive render scale (auto quality only)
const RS_MAX = 1; // adaptive resolution only ever climbs back to the preset's starting scale, never above it; quality presets only step down
function setQuality(name) {
  qName = name; Q = PRESETS[name]; RS = 1;
  if (typeof chunkCache !== 'undefined') chunkCache.clear();
  resize(); if (typeof linkVerb === 'function') linkVerb();
}

const cv = document.getElementById('c'), ctx = cv.getContext('2d', { alpha: false });
let VW = 0, VH = 0, DPR = 1, hudDt = 1 / 60;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, Q.dpr) * RS;
  VW = innerWidth; VH = innerHeight;
  cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR);
  cv.style.width = VW + 'px'; cv.style.height = VH + 'px';
}
addEventListener('resize', resize); resize();
// adaptive performance: drop render scale, then the preset, when frames run slow (auto mode only)
const PERF = { acc: 0, n: 0, slowT: 0, fastT: 0, fps: 60, shown: 60, t: 0 };
function perfTick(rdt) {
  PERF.acc += rdt; PERF.n++; PERF.t += rdt;
  if (PERF.t >= 0.5) { PERF.fps = PERF.n / PERF.acc; PERF.shown = Math.round(PERF.fps); PERF.acc = 0; PERF.n = 0; PERF.t = 0; }
  else return;
  if (SET.gfx !== 'auto' || !started || paused) return;
  const cap = SET.cap30 ? 0.5 : 1; // with the 30 fps cap on, slow means slow for 30
  if (PERF.fps < 42 * cap) { PERF.slowT += 0.5; PERF.fastT = 0; } else if (PERF.fps > 57 * cap) { PERF.fastT += 0.5; PERF.slowT = 0; } else { PERF.slowT = 0; PERF.fastT = 0; }
  if (PERF.slowT >= 2) {
    PERF.slowT = 0;
    if (RS > Q.minRS + 0.01) { RS = Math.max(Q.minRS, RS - 0.12); resize(); }
    else if (qName === 'high') setQuality('medium');
    else if (qName === 'medium') setQuality('low');
  } else if (PERF.fastT >= 8 && RS < RS_MAX) { PERF.fastT = 0; RS = Math.min(RS_MAX, RS + 0.08); resize(); }
}

const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const ri = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const hyp = Math.hypot;
function wrapA(a) { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; }
const ease = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const seedR = mulberry32(48151623);
const sr = (a, b) => a + seedR() * (b - a);
const spick = a => a[Math.floor(seedR() * a.length)];
function hexRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const shadeCache = new Map();
function shade(h, f) {
  const k = h + '|' + f; let v = shadeCache.get(k); if (v) return v;
  const [r, g, b] = hexRgb(h);
  const m = f >= 0 ? (c => Math.round(c + (255 - c) * f)) : (c => Math.round(c * (1 + f)));
  v = `rgb(${m(r)},${m(g)},${m(b)})`; shadeCache.set(k, v); return v;
}
function rr(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function ell(c, x, y, rx, ry, rot) { c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU); }
function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, Math.max(0.1, r), 0, TAU); }
function line(c, x1, y1, x2, y2) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }

// ---------- textures ----------
function noiseTex(size, base, amt, extra) {
  const c = mkCanvas(size, size), g = c.getContext('2d');
  const id = g.createImageData(size, size); const [r, gg, b] = hexRgb(base);
  for (let i = 0; i < size * size; i++) {
    const n = (Math.random() - 0.5) * amt;
    id.data[i * 4] = clamp(r + n, 0, 255); id.data[i * 4 + 1] = clamp(gg + n, 0, 255); id.data[i * 4 + 2] = clamp(b + n, 0, 255); id.data[i * 4 + 3] = 255;
  }
  g.putImageData(id, 0, 0); if (extra) extra(g, size); return c;
}
const TEX = {}, PAT = {};
// textures are rebuildable so a lost canvas backing store (iOS memory pressure) can be recreated
function buildTextures() {
TEX.asphalt = noiseTex(128, '#3a3c40', 14, (g, s) => {
  for (let i = 0; i < 90; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.05)'; g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 1 + Math.random() * 2); }
});
TEX.asphalt2 = noiseTex(128, '#46484c', 12);
TEX.side = noiseTex(88, '#aaa8a2', 9, (g, s) => {
  g.strokeStyle = 'rgba(70,70,70,.22)'; g.lineWidth = 1;
  for (let k = 0; k <= s; k += 22) { line(g, k + .5, 0, k + .5, s); line(g, 0, k + .5, s, k + .5); }
});
TEX.conc = noiseTex(128, '#9b9993', 10, (g, s) => {
  g.strokeStyle = 'rgba(60,60,60,.12)'; for (let k = 0; k <= s; k += 64) { line(g, k + .5, 0, k + .5, s); line(g, 0, k + .5, s, k + .5); }
});
TEX.plaza = (() => {
  const c = mkCanvas(64, 64), g = c.getContext('2d');
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#bdb4a4' : '#aea492'; g.fillRect(x * 16, y * 16, 16, 16); }
  g.strokeStyle = 'rgba(80,70,60,.25)'; for (let k = 0; k <= 64; k += 16) { line(g, k + .5, 0, k + .5, 64); line(g, 0, k + .5, 64, k + .5); }
  return c;
})();
TEX.grass = noiseTex(128, '#4d7838', 22, (g, s) => {
  for (let i = 0; i < 500; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(20,50,10,.25)' : 'rgba(150,190,90,.18)'; g.fillRect(Math.random() * s, Math.random() * s, 1, 2 + Math.random() * 2); }
});
TEX.lawn = noiseTex(128, '#5a8a3f', 14, (g, s) => {
  for (let k = 0; k < s; k += 32) { g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(0, k, s, 16); }
});
TEX.dirt = noiseTex(128, '#8a7355', 26);
TEX.sand = noiseTex(128, '#d9c89c', 14);
TEX.water = noiseTex(128, '#255a78', 8, (g, s) => {
  g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) { const x = Math.random() * s, y = Math.random() * s; g.beginPath(); g.arc(x, y, 6, PI * 1.1, PI * 1.9); g.stroke(); }
});
TEX.gravel = noiseTex(64, '#8f9091', 34);
TEX.tar = noiseTex(64, '#4b4946', 20);
TEX.wood = noiseTex(64, '#7a5a3a', 18, (g, s) => { g.strokeStyle = 'rgba(0,0,0,.25)'; for (let k = 0; k < s; k += 8) line(g, 0, k + .5, s, k + .5); });
for (const k of ['gravel', 'tar']) PAT[k] = ctx.createPattern(TEX[k], 'repeat');
}
buildTextures();

// ---------- tree sprites ----------
const TREE_SPR = [], PALM_SPR = [];
function buildTreeSprites() {
  TREE_SPR.length = 0; PALM_SPR.length = 0;
  const hues = [[105, 42], [95, 46], [118, 38], [88, 50], [125, 34], [100, 40], [80, 52], [30, 62]];
  for (let v = 0; v < hues.length; v++) {
    const R = 28, sz = R * 2 + 12, c = mkCanvas(sz, sz), g = c.getContext('2d'), cx = sz / 2;
    const [h, s] = hues[v];
    for (let k = 0; k < 16; k++) { const a = Math.random() * TAU, d = Math.random() * R * 0.5, r = R * rand(0.38, 0.55); g.fillStyle = `hsl(${h},${s}%,${rand(15, 21)}%)`; circ(g, cx + Math.cos(a) * d, cx + Math.sin(a) * d, r); g.fill(); }
    for (let k = 0; k < 46; k++) { const a = Math.random() * TAU, d = Math.random() * R * 0.75, r = R * rand(0.14, 0.28); g.fillStyle = `hsl(${h + rand(-6, 6)},${s}%,${rand(22, 31)}%)`; circ(g, cx + Math.cos(a) * d - 2, cx + Math.sin(a) * d - 2, r); g.fill(); }
    for (let k = 0; k < 34; k++) { const a = Math.random() * TAU, d = Math.random() * R * 0.6, r = R * rand(0.08, 0.17); g.fillStyle = `hsla(${h + 8},${s + 6}%,${rand(36, 46)}%,.85)`; circ(g, cx + Math.cos(a) * d - R * 0.22, cx + Math.sin(a) * d - R * 0.22, r); g.fill(); }
    TREE_SPR.push(c);
  }
  // palms: long fronds radiating from a crown, seen from above
  for (let v = 0; v < 3; v++) {
    const R = 30, sz = R * 2 + 12, c = mkCanvas(sz, sz), g = c.getContext('2d'), cx = sz / 2, n = 8 + v;
    for (let k = 0; k < n; k++) {
      const a = k / n * TAU + Math.random() * 0.3, L = R * rand(0.8, 1), w = rand(4.5, 6.5), h = 92 + v * 6 + Math.random() * 10;
      g.save(); g.translate(cx, cx); g.rotate(a);
      g.fillStyle = `hsl(${h},42%,${rand(20, 26)}%)`; g.beginPath(); g.moveTo(2, 0); g.quadraticCurveTo(L * 0.5, -w * 1.4, L, 0); g.quadraticCurveTo(L * 0.5, w * 1.4, 2, 0); g.fill();
      g.strokeStyle = `hsla(${h + 6},50%,40%,.8)`; g.lineWidth = 1; g.beginPath(); g.moveTo(2, 0); g.quadraticCurveTo(L * 0.5, -1.5, L - 2, 0); g.stroke();
      g.restore();
    }
    g.fillStyle = '#6b5232'; circ(g, cx, cx, 4.2); g.fill(); g.fillStyle = '#8a6c42'; circ(g, cx - 1, cx - 1, 2); g.fill();
    PALM_SPR.push(c);
  }
}
buildTreeSprites();
let TREE_SHADOW = null;
function buildTreeShadow() {
  const c = mkCanvas(80, 80), g = c.getContext('2d');
  const gr = g.createRadialGradient(40, 40, 6, 40, 40, 38); gr.addColorStop(0, 'rgba(0,0,0,.42)'); gr.addColorStop(.7, 'rgba(0,0,0,.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 80, 80); TREE_SHADOW = c;
}
buildTreeShadow();

// ---------- glow sprites (cheaper than per-frame gradients on mobile GPUs) ----------
function radSprite(size, stops) {
  const c = mkCanvas(size, size), g = c.getContext('2d'), r = size / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
  for (const st of stops) gr.addColorStop(st[0], st[1]); g.fillStyle = gr; g.fillRect(0, 0, size, size); return c;
}
const SPR = {};
function buildGlowSprites() {
Object.assign(SPR, {
  fire: radSprite(64, [[0, 'rgba(255,230,140,.9)'], [0.4, 'rgba(255,120,30,.6)'], [1, 'rgba(120,20,0,0)']]),
  scorch: radSprite(96, [[0, 'rgba(10,8,6,.85)'], [1, 'rgba(10,8,6,0)']]),
  red: radSprite(96, [[0, 'rgba(255,40,40,.35)'], [1, 'rgba(255,40,40,0)']]),
  blue: radSprite(96, [[0, 'rgba(40,90,255,.35)'], [1, 'rgba(40,90,255,0)']]),
  brake: radSprite(32, [[0, 'rgba(255,30,30,.35)'], [1, 'rgba(255,30,30,0)']]),
  spot: radSprite(128, [[0, 'rgba(255,255,230,.2)'], [1, 'rgba(255,255,230,0)']]),
  flash: (() => {
    const c = mkCanvas(72, 64), g = c.getContext('2d'), s = 32; g.translate(20, 32);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, s); gr.addColorStop(0, 'rgba(255,250,210,1)'); gr.addColorStop(0.35, 'rgba(255,190,80,.8)'); gr.addColorStop(1, 'rgba(255,120,0,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(s * 1.6, 0); g.lineTo(s * 0.3, s * 0.45); g.lineTo(0, s); g.lineTo(-s * 0.3, s * 0.3); g.lineTo(-s * 0.6, 0); g.lineTo(-s * 0.3, -s * 0.3); g.lineTo(0, -s); g.lineTo(s * 0.3, -s * 0.45); g.closePath(); g.fill();
    return c;
  })(),
});
}
buildGlowSprites();

// ---------- canvas context loss ----------
// iOS can discard canvas backing stores under memory pressure. Every cached canvas is either rebuilt on demand
// (chunks, maps, menus) or regenerated here when the main context comes back.
const GFX = { lost: false, nLost: 0, nRestored: 0, caches: [] };
function watchCanvas(c) { c.addEventListener('contextlost', () => { c._lost = true; GFX.nLost++; }); return c; }
function onGfxCache(fn) { GFX.caches.push(fn); }
cv.addEventListener('contextlost', e => { e.preventDefault(); GFX.lost = true; GFX.nLost++; });
cv.addEventListener('contextrestored', () => {
  GFX.lost = false; GFX.nRestored++;
  buildTextures(); buildTreeSprites(); buildTreeShadow(); buildGlowSprites();
  for (const fn of GFX.caches) { try { fn(); } catch (e) { /* keep going: other caches still need rebuilding */ } }
  resize();
});

// ---------- input ----------
const keys = {}, keysPressed = {};
const mouse = { x: 0, y: 0, down: false, clicked: false, wx: 0, wy: 0, aim: false }; // aim: right button held
addEventListener('keydown', e => {
  if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (!keys[e.code]) keysPressed[e.code] = true;
  keys[e.code] = true;
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'Tab' && typeof onTabUp === 'function') onTabUp(); });
addEventListener('mousemove', () => { if (typeof TC !== 'undefined') TC.mouseT = performance.now(); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.down = false; mouse.aim = false; });
cv.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
cv.addEventListener('mousedown', e => {
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (e.button === 2) { mouse.aim = true; return; }
  if (e.button !== 0) return;
  if (typeof onHudClick === 'function' && onHudClick()) return;
  mouse.down = true; mouse.clicked = true;
});
addEventListener('mouseup', e => { if (e.button === 0) mouse.down = false; if (e.button === 2) mouse.aim = false; });
cv.addEventListener('wheel', e => { if (typeof onWheelScroll === 'function') onWheelScroll(Math.sign(e.deltaY)); e.preventDefault(); }, { passive: false });
cv.addEventListener('contextmenu', e => e.preventDefault());
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
