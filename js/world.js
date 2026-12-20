'use strict';
// ================= WORLD: layout, generation, collision, ground chunks, buildings =================
const HR = 48, RW = 96, SWK = 22, LANE = 24, PO = HR + 11;
const XS = []; for (let i = 0; i < 12; i++) XS.push(200 + i * 600);
const YS = [200, 850, 1500, 2150, 2750, 3150, 3550, 3950, 4350, 4750, 5350, 5950, 6550, 7150, 7750];
const NX = XS.length, NY = YS.length, WW = 7000, WH = 7950;
const D_CAM = 2000;
const AVES = ['Harbor Ave', 'Grove Ave', 'Lincoln Ave', 'Mercer Ave', 'Union Ave', 'Grand Ave', 'Central Ave', 'Bishop Ave', 'Madison Ave', 'Carver Ave', 'Ridge Ave', 'Ocean Ave'];
const STS = ['Alder St', 'Birch St', 'Cedar St', '1st St', '2nd St', '3rd St', '4th St', '5th St', '6th St', 'Oak St', 'Pine St', 'Maple St', 'Elm St', 'Willow St', 'Shore St'];
const DNAMES = ['DOWNTOWN', 'UPTOWN', 'SUBURBS'];
const DIRS = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];

function rowDist(j) { const c = (YS[j] + YS[j + 1]) / 2; return c < 2400 ? 1 : c < 5100 ? 0 : 2; }
function bIdx(arr, v) { let i = 0; while (i < arr.length - 2 && arr[i + 1] <= v) i++; return i; }
function distAt(x, y) { return rowDist(bIdx(YS, y)); }
function nearIdx(arr, v) { let b = 0, bd = 1e9; for (let i = 0; i < arr.length; i++) { const d = Math.abs(arr[i] - v); if (d < bd) { bd = d; b = i; } } return b; }
function lit(i, j) { return distAt(XS[i], YS[j]) !== 2; }
function nodeValid(i, j) { return i >= 0 && j >= 0 && i < NX && j < NY; }
function cornerPt(bi, bj, c) { return { x: (c === 0 || c === 3) ? XS[bi] + PO : XS[bi + 1] - PO, y: c < 2 ? YS[bj] + PO : YS[bj + 1] - PO }; }
function streetName(x, y) {
  const i = nearIdx(XS, x), j = nearIdx(YS, y);
  return Math.abs(XS[i] - x) < Math.abs(YS[j] - y) ? AVES[i] : STS[j];
}

// ---------- data ----------
const blocks = [], buildings = [], trees = [], solids = [], props = [], lamps = [], parkSpots = [], tlights = [];

function addB(x, y, w, h, H, kind, wall, roofc) {
  const b = { x, y, w, h, H, kind, wall, roofc, det: [], _q: 0 };
  b.wc = [shade(wall, 0.06), shade(wall, -0.42), shade(wall, -0.12), shade(wall, -0.32)];
  genRoof(b); buildings.push(b); return b;
}
function addTree(x, y, r) { trees.push({ x, y, r, v: Math.floor(seedR() * (TREE_SPR.length - 1)) + (seedR() < 0.06 ? 1 : 0), rot: seedR() * TAU, _q: 0 }); solids.push({ x, y, r: Math.max(4, r * 0.22), _q: 0 }); }

function genRoof(b) {
  const k = b.kind, ins = 6;
  if (k === 'tower' || k === 'glass' || k === 'mid') {
    let heli = false;
    if (k === 'tower' && b.H > 320 && b.w > 110 && b.h > 110 && seedR() < 0.55) { b.det.push({ t: 'heli', x: b.x + b.w / 2, y: b.y + b.h / 2, r: Math.min(b.w, b.h) * 0.3 }); heli = true; }
    if (k === 'mid' && seedR() < 0.35 && b.w > 60 && b.h > 60) b.det.push({ t: 'garden', x: b.x + 12, y: b.y + 12, w: b.w - 24, h: b.h - 24 });
    if (k === 'glass' && seedR() < 0.5) b.det.push({ t: 'solar', x: b.x + 10, y: b.y + 10, w: Math.min(60, b.w - 20), h: Math.min(40, b.h - 20) });
    const n = Math.min(8, Math.floor(1 + seedR() * 2 + b.w * b.h / 8000));
    for (let q = 0; q < n; q++) {
      const w = sr(10, 18), h = sr(8, 14), x = sr(b.x + ins + 2, b.x + b.w - ins - 2 - w), y = sr(b.y + ins + 2, b.y + b.h - ins - 2 - h);
      if (heli && hyp(x + w / 2 - b.x - b.w / 2, y + h / 2 - b.y - b.h / 2) < Math.min(b.w, b.h) * 0.36) continue;
      b.det.push({ t: 'ac', x, y, w, h });
    }
    if (seedR() < 0.6 && b.w > 50 && b.h > 40) { const w = sr(16, 24), h = sr(12, 18); b.det.push({ t: 'stair', x: sr(b.x + ins, b.x + b.w - ins - w), y: sr(b.y + ins, b.y + b.h - ins - h), w, h }); }
    if (k === 'tower' && !heli && seedR() < 0.35 && b.w > 60) b.det.push({ t: 'tank', x: sr(b.x + 16, b.x + b.w - 16), y: sr(b.y + 16, b.y + b.h - 16), r: sr(7, 11) });
  } else if (k === 'house') {
    if (seedR() < 0.55) b.det.push({ t: 'chim', x: sr(b.x + 8, b.x + b.w - 16), y: sr(b.y + 6, b.y + b.h - 14) });
  } else if (k === 'brown') {
    b.det.push({ t: 'hatch', x: b.x + sr(6, b.w - 14), y: b.y + sr(10, b.h - 20) });
    if (seedR() < 0.7) b.det.push({ t: 'chim', x: b.x + 3, y: b.y + sr(8, b.h - 16) });
  }
}

function parkingLot(b, x, y, w, h) {
  const g = { t: 'park', x, y, w, h, lines: [] }; const sw = 30, sd = 56, aisle = 60;
  let yy = y + 4, k = 0;
  while (yy + sd <= y + h - 2) {
    let xx = x + 8;
    for (; xx + sw <= x + w - 8; xx += sw) {
      g.lines.push([xx, yy, xx, yy + sd]);
      if (seedR() < 0.55) parkSpots.push({ x: xx + sw / 2, y: yy + sd / 2, a: (k % 2 === 0 ? -PI / 2 : PI / 2) + (seedR() - 0.5) * 0.08 });
    }
    g.lines.push([xx, yy, xx, yy + sd]);
    yy += sd + (k % 2 === 0 ? aisle : 0); k++;
  }
  b.g.push(g);
}

function genDowntown(b) {
  const W = b.x1 - b.x0, H = b.y1 - b.y0, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  const hf = 1 + Math.max(0, 1 - hyp(cx - 3500, cy - 3750) / 2600) * 1.0;
  const r = seedR();
  if (r < 0.08) {
    b.g.push({ t: 'plaza', x: b.x0, y: b.y0, w: W, h: H });
    b.g.push({ t: 'fountain', x: cx, y: cy, r: 44 }); solids.push({ x: cx, y: cy, r: 46, _q: 0 });
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.39; const tx = cx + Math.cos(a) * W * 0.38, ty = cy + Math.sin(a) * H * 0.36; b.g.push({ t: 'planter', x: tx, y: ty }); addTree(tx, ty, sr(15, 20)); }
    for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; props.push({ t: 'bench', x: cx + Math.cos(a) * 82, y: cy + Math.sin(a) * 72, a: a + PI / 2 }); }
  } else if (r < 0.18) {
    b.g.push({ t: 'asph', x: b.x0, y: b.y0, w: W, h: H });
    parkingLot(b, b.x0 + 4, b.y0 + 4, W - 8, H - 8);
  } else {
    b.g.push({ t: 'conc', x: b.x0, y: b.y0, w: W, h: H });
    const n = spick([1, 2, 2, 3, 3, 3]); const ws = []; let tot = 0;
    for (let k = 0; k < n; k++) { const v = sr(0.6, 1.4); ws.push(v); tot += v; }
    const gap = 14; let x = b.x0;
    for (let k = 0; k < n; k++) {
      const w = (W - gap * (n - 1)) * ws[k] / tot;
      const rows = (H > 300 && seedR() < 0.65) ? 2 : 1, rh = (H - (rows - 1) * gap) / rows;
      for (let q = 0; q < rows; q++) {
        const y = b.y0 + q * (rh + gap), ins = sr(2, 8), glass = seedR() < 0.33;
        const Hh = clamp(sr(90, 300) * hf * (rows === 2 ? 0.85 : 1), 70, 520);
        const wall = glass ? spick(['#3f5f78', '#36556b', '#4b6d80', '#2e4a5f', '#5a7486', '#41606e']) : spick(['#a7abb1', '#c4bfb3', '#8b929b', '#d6d0c4', '#727a85', '#b3a48f', '#9c8f80', '#bcb6ad']);
        const roofc = glass ? spick(['#56687a', '#4b5e70', '#5f6f7c']) : spick(['#8c8e91', '#7b7e83', '#96928a', '#6f7377', '#85827b']);
        addB(x + ins, y + ins, w - ins * 2, rh - ins * 2, Hh, glass ? 'glass' : 'tower', wall, roofc);
      }
      if (k < n - 1) { props.push({ t: 'dumpster', x: x + w + gap / 2, y: sr(b.y0 + 24, b.y1 - 24), a: PI / 2 }); }
      x += w + gap;
    }
  }
}

function genUptown(b) {
  const W = b.x1 - b.x0, H = b.y1 - b.y0, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2; const r = seedR();
  if (r < 0.24) {
    b.g.push({ t: 'grass', x: b.x0, y: b.y0, w: W, h: H });
    b.g.push({ t: 'path', pts: [[b.x0, cy], [b.x1, cy]], w: 14 }); b.g.push({ t: 'path', pts: [[cx, b.y0], [cx, b.y1]], w: 14 });
    b.g.push({ t: 'ring', x: cx, y: cy, r: 62, w: 12 });
    let pond = null;
    if (seedR() < 0.7) { pond = { x: cx + (seedR() < .5 ? -1 : 1) * W * 0.26, y: cy + (seedR() < .5 ? -1 : 1) * H * 0.26, rx: sr(50, 72), ry: sr(38, 58) }; b.g.push({ t: 'pond', ...pond }); }
    b.g.push({ t: 'fountain', x: cx, y: cy, r: 24 }); solids.push({ x: cx, y: cy, r: 26, _q: 0 });
    for (let k = 0; k < 40; k++) {
      const x = sr(b.x0 + 14, b.x1 - 14), y = sr(b.y0 + 14, b.y1 - 14);
      if (Math.abs(x - cx) < 22 || Math.abs(y - cy) < 22 || hyp(x - cx, y - cy) < 86) continue;
      if (pond && ((x - pond.x) / (pond.rx + 18)) ** 2 + ((y - pond.y) / (pond.ry + 18)) ** 2 < 1) continue;
      addTree(x, y, sr(15, 26));
    }
    for (let k = 0; k < 4; k++) props.push({ t: 'bench', x: cx + (k < 2 ? (k ? 1 : -1) * 130 : 12), y: cy + (k < 2 ? 12 : (k === 2 ? 1 : -1) * 130), a: k < 2 ? 0 : PI / 2 });
  } else if (r < 0.74) {
    b.g.push({ t: 'conc', x: b.x0, y: b.y0, w: W, h: H });
    const wall = spick(['#b0614a', '#c49c74', '#d6c6a3', '#9a5b45', '#bdb3a2', '#a8876a', '#cfb48c', '#8f6f5a']);
    const roofc = spick(['#6e6a66', '#5d5955', '#76716a']);
    const dT = sr(110, 150), dB = sr(110, 150);
    const strip = (y, d) => {
      const n = seedR() < 0.5 ? 1 : 2; let x = b.x0 + 3; const w = (W - 6 - (n - 1) * 10) / n;
      for (let k = 0; k < n; k++) { addB(x, y, w, d, sr(55, 165), 'mid', seedR() < 0.7 ? wall : spick(['#c49c74', '#b0614a', '#d6c6a3']), roofc); x += w + 10; }
    };
    strip(b.y0 + 3, dT); strip(b.y1 - 3 - dB, dB);
    const my0 = b.y0 + dT + 10, my1 = b.y1 - dB - 10;
    if (my1 - my0 > 60) {
      addB(b.x0 + 3, my0, 54, my1 - my0, sr(45, 90), 'mid', wall, roofc);
      addB(b.x1 - 57, my0, 54, my1 - my0, sr(45, 90), 'mid', wall, roofc);
      b.g.push({ t: 'grass', x: b.x0 + 68, y: my0 + 4, w: W - 136, h: my1 - my0 - 8 });
      b.g.push({ t: 'path', pts: [[b.x0 + 68, (my0 + my1) / 2], [b.x1 - 68, (my0 + my1) / 2]], w: 8 });
      for (let k = 0; k < 5; k++) addTree(sr(b.x0 + 90, b.x1 - 90), sr(my0 + 18, my1 - 18), sr(14, 22));
    }
  } else {
    b.g.push({ t: 'grass', x: b.x0, y: b.y0, w: W, h: H });
    const pal = ['#8b4a35', '#a0553c', '#7a4030', '#9c6b4e', '#6e3d2d', '#b0785a', '#8c5a48'];
    const row = (top) => {
      let x = b.x0; const d = sr(95, 112);
      while (x < b.x1 - 30) {
        let w = sr(38, 58); if (x + w > b.x1) w = b.x1 - x; if (w < 28) break;
        const y = top ? b.y0 : b.y1 - d;
        addB(x + 1, y, w - 2, d, sr(40, 66), 'brown', spick(pal), '#4a3c36');
        b.g.push({ t: 'fence', pts: [[x, top ? b.y0 + d : b.y1 - d], [x, (b.y0 + b.y1) / 2]] });
        x += w;
      }
    };
    row(true); row(false);
    b.g.push({ t: 'fence', pts: [[b.x0, (b.y0 + b.y1) / 2], [b.x1, (b.y0 + b.y1) / 2]] });
    for (let k = 0; k < 7; k++) addTree(sr(b.x0 + 20, b.x1 - 20), (b.y0 + b.y1) / 2 + (seedR() < .5 ? -1 : 1) * sr(30, 70), sr(14, 22));
  }
}

function genSuburb(b) {
  const W = b.x1 - b.x0, H = b.y1 - b.y0;
  b.g.push({ t: 'lawn', x: b.x0, y: b.y0, w: W, h: H });
  if (seedR() < 0.12) {
    b.g.push({ t: 'field', x: b.x0 + 30, y: b.y0 + H * 0.45, w: W - 60, h: H * 0.5 });
    addB(b.x0 + W - 230, b.y0 + 20, 210, 120, 42, 'mid', '#c9b28f', '#6a6862');
    b.g.push({ t: 'asph', x: b.x0 + 16, y: b.y0 + 16, w: 180, h: 130 });
    b.g.push({ t: 'court', x: b.x0 + 30, y: b.y0 + 30, w: 150, h: 100 });
    for (let k = 0; k < 6; k++) addTree(b.x0 + 20 + k * (W - 40) / 5, b.y1 - 12, sr(14, 20));
    return;
  }
  const n = 4, lw = W / n, mid = (b.y0 + b.y1) / 2;
  const walls = ['#e8e0d0', '#d9cbb0', '#c9d3d9', '#e3d4c1', '#b8c4a8', '#f0ebe0', '#d8c8b8', '#c2b6a0', '#a9b8c4'];
  const roofs = ['#5a5552', '#6b4a3a', '#8a3f2e', '#4f5a63', '#7a6b5a', '#3f3f44', '#6d5848', '#5c6650'];
  for (const top of [true, false]) {
    for (let k = 0; k < n; k++) {
      const lx = b.x0 + k * lw;
      const hw = Math.min(lw - 34, sr(66, 84)), hh = sr(52, 66), set = sr(42, 56);
      const left = seedR() < 0.5, dw = 26;
      const hx = clamp(lx + (lw - hw) / 2 + (left ? 14 : -14), lx + 4, lx + lw - hw - 4);
      const hy = top ? b.y0 + set : b.y1 - set - hh;
      addB(hx, hy, hw, hh, sr(26, 34), 'house', spick(walls), spick(roofs));
      const dx = clamp(left ? hx - dw - 3 : hx + hw + 3, lx + 1, lx + lw - dw - 1);
      if (top) {
        b.g.push({ t: 'drive', x: dx, y: b.y0 - SWK, w: dw, h: hy + hh - 4 - (b.y0 - SWK) });
        if (seedR() < 0.5) parkSpots.push({ x: dx + dw / 2, y: b.y0 + 30, a: seedR() < .5 ? PI / 2 : -PI / 2 });
        b.g.push({ t: 'walk', x: hx + hw / 2 - 3, y: b.y0, w: 6, h: hy - b.y0 });
        b.g.push({ t: 'flower', x: hx + 4, y: hy - 7, w: hw - 8, h: 5 });
        props.push({ t: 'mailbox', x: dx + (left ? -5 : dw + 5), y: b.y0 + 3 });
      } else {
        b.g.push({ t: 'drive', x: dx, y: hy + 4, w: dw, h: b.y1 + SWK - (hy + 4) });
        if (seedR() < 0.5) parkSpots.push({ x: dx + dw / 2, y: b.y1 - 30, a: seedR() < .5 ? PI / 2 : -PI / 2 });
        b.g.push({ t: 'walk', x: hx + hw / 2 - 3, y: hy + hh, w: 6, h: b.y1 - hy - hh });
        b.g.push({ t: 'flower', x: hx + 4, y: hy + hh + 2, w: hw - 8, h: 5 });
        props.push({ t: 'mailbox', x: dx + (left ? -5 : dw + 5), y: b.y1 - 3 });
      }
      const by0 = top ? hy + hh + 8 : mid + 6, by1 = top ? mid - 6 : hy - 8;
      let pool = null;
      if (seedR() < 0.4 && by1 - by0 > 44) {
        const pw = sr(40, 54), ph = sr(22, 28); pool = { x: sr(lx + 10, lx + lw - 10 - pw), y: sr(by0 + 4, by1 - 4 - ph), w: pw, h: ph };
        b.g.push({ t: 'pool', ...pool });
      } else if (seedR() < 0.5 && by1 - by0 > 30) b.g.push({ t: 'patio', x: hx + 8, y: top ? by0 : by1 - 22, w: Math.min(50, hw - 16), h: 22 });
      const nt = Math.floor(sr(0, 3)); // seeded: Math.random here used to desync the whole world stream
      for (let q = 0; q < nt; q++) {
        const tx = sr(lx + 14, lx + lw - 14), ty = sr(by0 + 10, by1 - 10);
        if (pool && tx > pool.x - 18 && tx < pool.x + pool.w + 18 && ty > pool.y - 18 && ty < pool.y + pool.h + 18) continue;
        addTree(tx, ty, sr(14, 24));
      }
      if (k > 0) b.g.push({ t: 'fence', pts: [[lx, top ? hy : mid], [lx, top ? mid : hy + hh]] });
    }
  }
  b.g.push({ t: 'fence', pts: [[b.x0, mid], [b.x1, mid]] });
}

function genSidewalkProps(b) {
  const sides = [
    [b.x0, b.y0 - SWK + 5, b.x1, b.y0 - SWK + 5, 0, -1], [b.x0, b.y1 + SWK - 5, b.x1, b.y1 + SWK - 5, 0, 1],
    [b.x0 - SWK + 5, b.y0, b.x0 - SWK + 5, b.y1, -1, 0], [b.x1 + SWK - 5, b.y0, b.x1 + SWK - 5, b.y1, 1, 0]];
  for (const s of sides) {
    const len = hyp(s[2] - s[0], s[3] - s[1]), ux = (s[2] - s[0]) / len, uy = (s[3] - s[1]) / len;
    const at = d => ({ x: s[0] + ux * d, y: s[1] + uy * d });
    for (let d = 60; d < len - 40; d += 165) { const p = at(d); lamps.push({ x: p.x, y: p.y, nx: s[4], ny: s[5], _q: 0 }); }
    if (b.d === 1) for (let d = 105; d < len - 40; d += 90) { const p = at(d); if (seedR() < 0.85) { b.g.push({ t: 'pit', x: p.x - s[4] * 2, y: p.y - s[5] * 2 }); addTree(p.x - s[4] * 2, p.y - s[5] * 2, sr(13, 18)); } }
    if (b.d !== 2 && seedR() < 0.55) { const p = at(sr(40, len - 40)); props.push({ t: 'hydrant', x: p.x, y: p.y }); }
    if (b.d === 0 && seedR() < 0.6) { const p = at(sr(40, len - 40)); props.push({ t: 'bin', x: p.x - s[4] * 10, y: p.y - s[5] * 10 }); }
    if (b.d === 0 && seedR() < 0.3) { const p = at(sr(40, len - 40)); props.push({ t: 'news', x: p.x - s[4] * 13, y: p.y - s[5] * 13, a: Math.atan2(s[5], s[4]) }); }
    if (b.d !== 2 && seedR() < 0.12) { const p = at(sr(120, len - 120)); props.push({ t: 'bus', x: p.x - s[4] * 8, y: p.y - s[5] * 8, a: Math.atan2(uy, ux) }); }
    for (let d = 90; d < len - 60; d += 240) { const p = at(d); props.push({ t: 'drain', x: p.x + s[4] * 6, y: p.y + s[5] * 6, a: Math.atan2(uy, ux) }); }
  }
}

function genWorld() {
  for (let i = 0; i < NX - 1; i++) for (let j = 0; j < NY - 1; j++) {
    const b = { i, j, x0: XS[i] + HR + SWK, y0: YS[j] + HR + SWK, x1: XS[i + 1] - HR - SWK, y1: YS[j + 1] - HR - SWK, d: rowDist(j), g: [] };
    if (b.d === 0) genDowntown(b); else if (b.d === 1) genUptown(b); else genSuburb(b);
    genSidewalkProps(b); blocks.push(b);
  }
  const ex0 = XS[0] - HR - SWK, ex1 = XS[NX - 1] + HR + SWK, ey0 = YS[0] - HR - SWK, ey1 = YS[NY - 1] + HR + SWK;
  for (let k = 0; k < 420; k++) {
    const side = k % 4; let x, y;
    if (side === 0) { x = sr(14, ex0 - 14); y = sr(10, WH - 10); }
    else if (side === 1) { x = sr(ex1 + 14, WW - 14); y = sr(10, WH - 10); }
    else if (side === 2) { y = sr(14, ey0 - 14); x = sr(10, WW - 10); }
    else { y = sr(ey1 + 14, WH - 14); x = sr(10, WW - 10); }
    addTree(x, y, sr(14, 26));
  }
  for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) if (lit(i, j)) tlights.push({ i, j, x: XS[i], y: YS[j], _q: 0 });
  for (const b of buildings) gridAdd(BG, b, b.x, b.y, b.x + b.w, b.y + b.h);
  for (const s of solids) gridAdd(SG, s, s.x - s.r, s.y - s.r, s.x + s.r, s.y + s.r);
  for (const t of trees) gridAdd(TG, t, t.x - t.r, t.y - t.r, t.x + t.r, t.y + t.r);
  for (const l of lamps) gridAdd(LG, l, l.x, l.y, l.x, l.y);
  for (const l of tlights) gridAdd(LG2, l, l.x, l.y, l.x, l.y);
}

// ---------- spatial grids ----------
const GS = 200;
const BG = new Map(), SG = new Map(), TG = new Map(), LG = new Map(), LG2 = new Map();
function gridAdd(G, o, x0, y0, x1, y1) {
  for (let gx = Math.floor(x0 / GS); gx <= Math.floor(x1 / GS); gx++) for (let gy = Math.floor(y0 / GS); gy <= Math.floor(y1 / GS); gy++) {
    const k = gx * 4096 + gy; let c = G.get(k); if (!c) { c = []; G.set(k, c); } c.push(o);
  }
}
let QID = 1;
function gridQ(G, x0, y0, x1, y1, out) {
  QID++; out.length = 0;
  const gx0 = Math.floor(x0 / GS), gx1 = Math.floor(x1 / GS), gy0 = Math.floor(y0 / GS), gy1 = Math.floor(y1 / GS);
  for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) {
    const c = G.get(gx * 4096 + gy); if (!c) continue;
    for (const o of c) if (o._q !== QID) { o._q = QID; out.push(o); }
  }
  return out;
}

// ---------- collision ----------
const tmpB = [], tmpS = [], tmpL = [];
// returns push vector [px,py] to resolve circle at x,y radius r against buildings + solids + world bounds
function worldPush(x, y, r, noSolids) {
  let px = 0, py = 0;
  gridQ(BG, x - r, y - r, x + r, y + r, tmpB);
  for (const b of tmpB) {
    const cx = x + px, cy = y + py;
    const qx = clamp(cx, b.x, b.x + b.w), qy = clamp(cy, b.y, b.y + b.h);
    let dx = cx - qx, dy = cy - qy; const d2 = dx * dx + dy * dy;
    if (d2 < r * r) {
      if (d2 < 1e-6) {
        const l = cx - b.x, rt = b.x + b.w - cx, t = cy - b.y, bt = b.y + b.h - cy, m = Math.min(l, rt, t, bt);
        if (m === l) px -= l + r; else if (m === rt) px += rt + r; else if (m === t) py -= t + r; else py += bt + r;
      } else { const d = Math.sqrt(d2), pen = r - d; px += dx / d * pen; py += dy / d * pen; }
    }
  }
  if (!noSolids) {
    gridQ(SG, x - r, y - r, x + r, y + r, tmpS);
    for (const s of tmpS) {
      const cx = x + px, cy = y + py, dx = cx - s.x, dy = cy - s.y, d = hyp(dx, dy), m = r + s.r;
      if (d < m && d > 0.001) { px += dx / d * (m - d); py += dy / d * (m - d); }
    }
  }
  const fx = x + px, fy = y + py;
  if (fx < r + 4) px += r + 4 - fx; if (fx > WW - r - 4) px -= fx - (WW - r - 4);
  if (fy < r + 4) py += r + 4 - fy; if (fy > WH - r - 4) py -= fy - (WH - r - 4);
  return [px, py];
}
function pushObj(o, r, noSolids) { const p = worldPush(o.x, o.y, r, noSolids); o.x += p[0]; o.y += p[1]; return p; }
function rayBox(ox, oy, dx, dy, b) {
  let tmin = -Infinity, tmax = Infinity;
  if (Math.abs(dx) < 1e-9) { if (ox < b.x || ox > b.x + b.w) return -1; }
  else { let t1 = (b.x - ox) / dx, t2 = (b.x + b.w - ox) / dx; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); }
  if (Math.abs(dy) < 1e-9) { if (oy < b.y || oy > b.y + b.h) return -1; }
  else { let t1 = (b.y - oy) / dy, t2 = (b.y + b.h - oy) / dy; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); }
  if (tmax < Math.max(tmin, 0)) return -1; return tmin > 0 ? tmin : 0;
}
function rayCircle(ox, oy, dx, dy, cx, cy, r) {
  const fx = ox - cx, fy = oy - cy, b = fx * dx + fy * dy, c = fx * fx + fy * fy - r * r, disc = b * b - c;
  if (disc < 0) return -1; const s = Math.sqrt(disc); let t = -b - s; if (t < 0) t = -b + s; return t < 0 ? -1 : t;
}
function los(ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, len = hyp(dx, dy); if (len < 1) return true;
  gridQ(BG, Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by), tmpL);
  for (const b of tmpL) { const t = rayBox(ax, ay, dx / len, dy / len, b); if (t >= 0 && t < len) return false; }
  return true;
}
function inBuilding(x, y, m) { gridQ(BG, x - m, y - m, x + m, y + m, tmpB); for (const b of tmpB) if (x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m) return true; return false; }

// ---------- ground item drawing (chunks) ----------
function drawItem(g, it, P) {
  switch (it.t) {
    case 'conc': g.fillStyle = P.conc; g.fillRect(it.x, it.y, it.w, it.h); break;
    case 'asph': g.fillStyle = P.asphalt2; g.fillRect(it.x, it.y, it.w, it.h); break;
    case 'grass': g.fillStyle = P.grass; g.fillRect(it.x, it.y, it.w, it.h); break;
    case 'lawn': g.fillStyle = P.lawn; g.fillRect(it.x, it.y, it.w, it.h); break;
    case 'plaza': g.fillStyle = P.plaza; g.fillRect(it.x, it.y, it.w, it.h); g.strokeStyle = 'rgba(90,80,70,.5)'; g.lineWidth = 3; g.strokeRect(it.x + 10, it.y + 10, it.w - 20, it.h - 20); break;
    case 'park': {
      g.fillStyle = P.asphalt2; g.fillRect(it.x, it.y, it.w, it.h);
      g.strokeStyle = 'rgba(235,235,225,.75)'; g.lineWidth = 1.6; for (const l of it.lines) line(g, l[0], l[1], l[2], l[3]);
      g.fillStyle = 'rgba(0,0,0,.12)'; for (let k = 0; k < 8; k++) { ell(g, it.x + ((k * 97) % it.w), it.y + ((k * 53) % it.h), 9, 6); g.fill(); }
      break;
    }
    case 'pond': {
      g.fillStyle = '#8a7a58'; ell(g, it.x, it.y, it.rx + 5, it.ry + 5); g.fill();
      const gr = g.createRadialGradient(it.x - it.rx * .2, it.y - it.ry * .2, 4, it.x, it.y, Math.max(it.rx, it.ry));
      gr.addColorStop(0, '#3f86a8'); gr.addColorStop(1, '#234f6a'); g.fillStyle = gr; ell(g, it.x, it.y, it.rx, it.ry); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(it.x + k * 9 - 14, it.y + k * 7 - 10, 9, 4, 0, PI, TAU); g.stroke(); }
      g.fillStyle = '#3d6b2f'; for (let k = 0; k < 4; k++) { circ(g, it.x + Math.cos(k * 1.7) * it.rx * .5, it.y + Math.sin(k * 1.7) * it.ry * .5, 3); g.fill(); }
      break;
    }
    case 'path': { g.strokeStyle = '#cdbf9f'; g.lineWidth = it.w; g.lineCap = 'butt'; g.beginPath(); g.moveTo(it.pts[0][0], it.pts[0][1]); for (const p of it.pts) g.lineTo(p[0], p[1]); g.stroke(); g.strokeStyle = 'rgba(120,100,70,.35)'; g.lineWidth = 1; g.stroke(); break; }
    case 'ring': { g.strokeStyle = '#cdbf9f'; g.lineWidth = it.w; circ(g, it.x, it.y, it.r); g.stroke(); break; }
    case 'fountain': {
      g.fillStyle = '#9a958c'; circ(g, it.x, it.y, it.r); g.fill(); g.fillStyle = '#c4beb2'; circ(g, it.x, it.y, it.r - 3); g.fill();
      const gr = g.createRadialGradient(it.x, it.y, 2, it.x, it.y, it.r - 6); gr.addColorStop(0, '#7ec4e0'); gr.addColorStop(1, '#2f7396');
      g.fillStyle = gr; circ(g, it.x, it.y, it.r - 7); g.fill();
      g.fillStyle = '#b8b2a6'; circ(g, it.x, it.y, it.r * 0.25); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)';
      for (let k = 0; k < 18; k++) { const a = k / 18 * TAU; circ(g, it.x + Math.cos(a) * it.r * .45, it.y + Math.sin(a) * it.r * .45, 1.2); g.fill(); }
      break;
    }
    case 'planter': g.fillStyle = '#8f877a'; g.fillRect(it.x - 15, it.y - 15, 30, 30); g.fillStyle = '#4a3a28'; g.fillRect(it.x - 12, it.y - 12, 24, 24); break;
    case 'pit': g.fillStyle = '#4a3a28'; g.fillRect(it.x - 7, it.y - 7, 14, 14); g.strokeStyle = '#6a6a66'; g.lineWidth = 1; g.strokeRect(it.x - 7, it.y - 7, 14, 14); break;
    case 'pool': {
      g.fillStyle = '#d8cfbd'; rr(g, it.x - 6, it.y - 6, it.w + 12, it.h + 12, 4); g.fill();
      const gr = g.createLinearGradient(it.x, it.y, it.x + it.w, it.y + it.h); gr.addColorStop(0, '#6fd2ea'); gr.addColorStop(1, '#2b9cc4');
      g.fillStyle = gr; rr(g, it.x, it.y, it.w, it.h, 3); g.fill(); g.strokeStyle = '#e9f6fa'; g.lineWidth = 1.2; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(it.x + 6 + k * 13, it.y + it.h * .4); g.quadraticCurveTo(it.x + 12 + k * 13, it.y + it.h * .25, it.x + 18 + k * 13, it.y + it.h * .5); g.stroke(); }
      g.fillStyle = '#f4f4f4'; g.fillRect(it.x + it.w - 2, it.y + it.h / 2 - 4, 4, 2); g.fillRect(it.x + it.w - 2, it.y + it.h / 2 + 2, 4, 2);
      break;
    }
    case 'patio': g.fillStyle = '#b9ad98'; g.fillRect(it.x, it.y, it.w, it.h); g.strokeStyle = 'rgba(0,0,0,.15)'; g.lineWidth = 1; for (let k = 0; k < it.w; k += 10) line(g, it.x + k, it.y, it.x + k, it.y + it.h); g.fillStyle = '#5a4030'; circ(g, it.x + it.w / 2, it.y + it.h / 2, 5); g.fill(); break;
    case 'drive': g.fillStyle = '#b5b1a8'; g.fillRect(it.x, it.y, it.w, it.h); g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(it.x + 5, it.y, 4, it.h); g.fillRect(it.x + it.w - 9, it.y, 4, it.h); break;
    case 'walk': g.fillStyle = '#c8c0ae'; g.fillRect(it.x, it.y, it.w, it.h); break;
    case 'flower': { g.fillStyle = '#4a3324'; g.fillRect(it.x, it.y, it.w, it.h); const cols = ['#e84a5f', '#ffd166', '#f78fb3', '#ffffff', '#c77dff']; for (let k = 2; k < it.w; k += 4) { g.fillStyle = cols[(k * 7) % 5]; circ(g, it.x + k, it.y + it.h / 2 + ((k % 3) - 1), 1.3); g.fill(); } break; }
    case 'fence': { g.strokeStyle = '#7d6a55'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(it.pts[0][0], it.pts[0][1]); g.lineTo(it.pts[1][0], it.pts[1][1]); g.stroke(); break; }
    case 'field': {
      const st = 24; for (let x = 0; x < it.w; x += st) { g.fillStyle = (x / st) % 2 ? '#4f8a3a' : '#5a9842'; g.fillRect(it.x + x, it.y, Math.min(st, it.w - x), it.h); }
      g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.strokeRect(it.x + 6, it.y + 6, it.w - 12, it.h - 12);
      line(g, it.x + it.w / 2, it.y + 6, it.x + it.w / 2, it.y + it.h - 6); circ(g, it.x + it.w / 2, it.y + it.h / 2, 26); g.stroke();
      g.strokeRect(it.x + 6, it.y + it.h / 2 - 34, 40, 68); g.strokeRect(it.x + it.w - 46, it.y + it.h / 2 - 34, 40, 68);
      break;
    }
    case 'court': {
      g.fillStyle = '#3d6e8f'; g.fillRect(it.x, it.y, it.w, it.h); g.fillStyle = '#c4703a'; g.fillRect(it.x + 10, it.y + 10, it.w - 20, it.h - 20);
      g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.strokeRect(it.x + 10, it.y + 10, it.w - 20, it.h - 20); line(g, it.x + it.w / 2, it.y + 10, it.x + it.w / 2, it.y + it.h - 10);
      circ(g, it.x + it.w / 2, it.y + it.h / 2, 14); g.stroke(); g.beginPath(); g.arc(it.x + 10, it.y + it.h / 2, 30, -PI / 2, PI / 2); g.stroke(); g.beginPath(); g.arc(it.x + it.w - 10, it.y + it.h / 2, 30, PI / 2, PI * 1.5); g.stroke();
      break;
    }
  }
}
function drawProp(g, p) {
  switch (p.t) {
    case 'hydrant': g.fillStyle = 'rgba(0,0,0,.3)'; circ(g, p.x + 1.5, p.y + 1.5, 3.4); g.fill(); g.fillStyle = '#c62828'; circ(g, p.x, p.y, 3.4); g.fill(); g.fillStyle = '#ef5350'; circ(g, p.x - .6, p.y - .6, 1.6); g.fill(); g.fillStyle = '#9e1c1c'; g.fillRect(p.x - 4.5, p.y - 1, 9, 2); break;
    case 'bin': g.fillStyle = 'rgba(0,0,0,.3)'; circ(g, p.x + 2, p.y + 2, 4.5); g.fill(); g.fillStyle = '#2f4a37'; circ(g, p.x, p.y, 4.5); g.fill(); g.strokeStyle = '#1d2e22'; g.lineWidth = 1; circ(g, p.x, p.y, 3); g.stroke(); break;
    case 'mailbox': g.fillStyle = '#5a4a3a'; g.fillRect(p.x - 1, p.y - 1, 2, 2); g.fillStyle = '#3a4a6a'; rr(g, p.x - 3, p.y - 2, 6, 4, 1.5); g.fill(); break;
    case 'drain': g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = '#222'; g.fillRect(-6, -2, 12, 4); g.strokeStyle = '#555'; g.lineWidth = .7; for (let k = -5; k < 6; k += 2) line(g, k, -2, k, 2); g.restore(); break;
    case 'bench': g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(-9, -2, 20, 8); g.fillStyle = '#6b4a2b'; g.fillRect(-10, -3.5, 20, 7); g.strokeStyle = '#4a321c'; g.lineWidth = .8; for (let k = -2; k <= 2; k += 1.7) line(g, -10, k, 10, k); g.fillStyle = '#333'; g.fillRect(-10, -3.5, 2, 7); g.fillRect(8, -3.5, 2, 7); g.restore(); break;
    case 'news': g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = '#1f5fa8'; g.fillRect(-3, -4, 6, 8); g.fillStyle = '#ddd'; g.fillRect(-1, -3, 3, 6); g.restore(); break;
    case 'dumpster': g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(-9, -4, 22, 12); g.fillStyle = '#2e5a3a'; g.fillRect(-10, -5.5, 20, 11); g.fillStyle = '#244a2e'; g.fillRect(-10, -5.5, 10, 11); g.strokeStyle = '#183020'; g.lineWidth = 1; g.strokeRect(-10, -5.5, 20, 11); g.restore(); break;
    case 'bus': g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(-20, -4, 44, 14); g.fillStyle = 'rgba(170,210,230,.55)'; g.fillRect(-22, -6, 44, 12); g.strokeStyle = '#555c63'; g.lineWidth = 2; g.strokeRect(-22, -6, 44, 12); g.fillStyle = '#e0a526'; g.fillRect(-22, -6, 6, 12); g.fillStyle = '#5a3e26'; g.fillRect(-12, -1, 26, 4); g.restore(); break;
  }
}

// ---------- ground chunks ----------
const CH = 1024, CM = 2; const chunkCache = new Map(); let chunkBuilds = 0;
function renderChunk(ci, cj) {
  const S = Q.chunkS, c = watchCanvas(mkCanvas(Math.ceil((CH + CM * 2) * S), Math.ceil((CH + CM * 2) * S))), g = c.getContext('2d');
  const ox = ci * CH - CM, oy = cj * CH - CM, x1 = ox + CH + CM * 2, y1 = oy + CH + CM * 2;
  g.scale(S, S); g.translate(-ox, -oy);
  const P = {}; for (const k in TEX) P[k] = g.createPattern(TEX[k], 'repeat');
  g.fillStyle = P.water; g.fillRect(ox, oy, x1 - ox, y1 - oy);
  g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(-60, -60, WW + 120, WH + 120);
  g.fillStyle = P.sand; g.fillRect(-36, -36, WW + 72, WH + 72);
  g.fillStyle = P.grass; g.fillRect(0, 0, WW, WH);
  const gx0 = XS[0] - HR, gy0 = YS[0] - HR, gx1 = XS[NX - 1] + HR, gy1 = YS[NY - 1] + HR;
  g.fillStyle = P.side; g.fillRect(gx0 - SWK, gy0 - SWK, gx1 - gx0 + 2 * SWK, gy1 - gy0 + 2 * SWK);
  g.fillStyle = P.asphalt; g.fillRect(gx0, gy0, gx1 - gx0, gy1 - gy0);
  g.strokeStyle = '#cfccc4'; g.lineWidth = 2; g.strokeRect(gx0 - 1, gy0 - 1, gx1 - gx0 + 2, gy1 - gy0 + 2);
  for (const b of blocks) {
    if (b.x1 + SWK < ox || b.x0 - SWK > x1 || b.y1 + SWK < oy || b.y0 - SWK > y1) continue;
    const sx = b.x0 - SWK, sy = b.y0 - SWK, sw = b.x1 - b.x0 + 2 * SWK, sh = b.y1 - b.y0 + 2 * SWK;
    g.fillStyle = 'rgba(0,0,0,.35)'; rr(g, sx - 1.5, sy - 1.5, sw + 3, sh + 3, 9); g.fill();
    g.fillStyle = P.side; rr(g, sx, sy, sw, sh, 8); g.fill();
    g.strokeStyle = '#d2cfc7'; g.lineWidth = 2; rr(g, sx + 1, sy + 1, sw - 2, sh - 2, 7); g.stroke();
    g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(b.x0 - 3, b.y0 - 3, b.x1 - b.x0 + 6, b.y1 - b.y0 + 6);
    for (const it of b.g) drawItem(g, it, P);
  }
  markings(g, ox, oy, x1, y1);
  for (const p of props) if (p.x > ox - 30 && p.x < x1 + 30 && p.y > oy - 30 && p.y < y1 + 30) drawProp(g, p);
  return c;
}
function zebra(g, x, y, w, h, vertBars) {
  g.fillStyle = 'rgba(238,238,232,.82)';
  if (vertBars) for (let k = 0; k + 5 <= w; k += 10) g.fillRect(x + k, y, 5, h);
  else for (let k = 0; k + 5 <= h; k += 10) g.fillRect(x, y + k, w, 5);
}
function markings(g, ox, oy, x1, y1) {
  g.lineCap = 'butt';
  for (let i = 0; i < NX; i++) {
    const x = XS[i]; if (x + HR < ox || x - HR > x1) continue;
    for (let j = 0; j < NY - 1; j++) {
      const ya = YS[j] + HR, yb = YS[j + 1] - HR; if (yb < oy || ya > y1) continue;
      const sub = distAt(x, (ya + yb) / 2) === 2;
      g.strokeStyle = '#d4ad38'; g.lineWidth = 1.6;
      if (sub) { g.setLineDash([16, 14]); line(g, x, ya + 30, x, yb - 30); g.setLineDash([]); }
      else { line(g, x - 1.8, ya + 30, x - 1.8, yb - 30); line(g, x + 1.8, ya + 30, x + 1.8, yb - 30); }
      g.strokeStyle = 'rgba(235,235,230,.45)'; g.lineWidth = 1.2; line(g, x - HR + 5, ya, x - HR + 5, yb); line(g, x + HR - 5, ya, x + HR - 5, yb);
      zebra(g, x - HR + 6, ya + 3, RW - 12, 17, true); zebra(g, x - HR + 6, yb - 20, RW - 12, 17, true);
      g.fillStyle = 'rgba(240,240,235,.85)'; g.fillRect(x + 3, ya + 24, HR - 8, 3); g.fillRect(x - HR + 5, yb - 27, HR - 8, 3);
      if (((i * 7 + j * 13) % 5) === 0) { g.fillStyle = '#2a2b2e'; circ(g, x + 22, (ya + yb) / 2, 6); g.fill(); g.strokeStyle = '#4c4d50'; g.lineWidth = 1; circ(g, x + 22, (ya + yb) / 2, 4); g.stroke(); }
      g.fillStyle = 'rgba(0,0,0,.10)'; ell(g, x - 24, (ya + yb) / 2 + 40, 6, 14); g.fill(); ell(g, x + 24, (ya + yb) / 2 - 60, 6, 14); g.fill();
    }
  }
  for (let j = 0; j < NY; j++) {
    const y = YS[j]; if (y + HR < oy || y - HR > y1) continue;
    const sub = distAt(XS[0], y + 1) === 2 && distAt(XS[0], y - 1) === 2;
    for (let i = 0; i < NX - 1; i++) {
      const xa = XS[i] + HR, xb = XS[i + 1] - HR; if (xb < ox || xa > x1) continue;
      g.strokeStyle = '#d4ad38'; g.lineWidth = 1.6;
      if (sub) { g.setLineDash([16, 14]); line(g, xa + 30, y, xb - 30, y); g.setLineDash([]); }
      else { line(g, xa + 30, y - 1.8, xb - 30, y - 1.8); line(g, xa + 30, y + 1.8, xb - 30, y + 1.8); }
      g.strokeStyle = 'rgba(235,235,230,.45)'; g.lineWidth = 1.2; line(g, xa, y - HR + 5, xb, y - HR + 5); line(g, xa, y + HR - 5, xb, y + HR - 5);
      zebra(g, xa + 3, y - HR + 6, 17, RW - 12, false); zebra(g, xb - 20, y - HR + 6, 17, RW - 12, false);
      g.fillStyle = 'rgba(240,240,235,.85)'; g.fillRect(xb - 27, y + 3, 3, HR - 8); g.fillRect(xa + 24, y - HR + 5, 3, HR - 8);
      if (((i * 11 + j * 5) % 4) === 0) { g.fillStyle = '#2a2b2e'; circ(g, (xa + xb) / 2, y - 22, 6); g.fill(); g.strokeStyle = '#4c4d50'; g.lineWidth = 1; circ(g, (xa + xb) / 2, y - 22, 4); g.stroke(); }
      g.fillStyle = 'rgba(0,0,0,.10)'; ell(g, (xa + xb) / 2 + 50, y + 24, 14, 6); g.fill(); ell(g, (xa + xb) / 2 - 70, y - 24, 14, 6); g.fill();
    }
  }
}
function drawGroundChunks(vx0, vy0, vx1, vy1) {
  chunkBuilds = 0;
  const ci0 = Math.floor(vx0 / CH), ci1 = Math.floor(vx1 / CH), cj0 = Math.floor(vy0 / CH), cj1 = Math.floor(vy1 / CH);
  for (let ci = ci0; ci <= ci1; ci++) for (let cj = cj0; cj <= cj1; cj++) {
    const k = ci + ',' + cj; let e = chunkCache.get(k);
    if (e && e.cv._lost) { chunkCache.delete(k); e = null; } // backing store discarded: rebuild
    if (!e) { if (chunkBuilds < Q.chunkBudget) { e = { cv: renderChunk(ci, cj), used: 0 }; chunkCache.set(k, e); chunkBuilds++; } else { ctx.fillStyle = '#3a3c40'; ctx.fillRect(ci * CH, cj * CH, CH, CH); continue; } }
    e.used = frameNo; ctx.drawImage(e.cv, ci * CH - CM, cj * CH - CM, CH + CM * 2, CH + CM * 2);
  }
  if (chunkBuilds === 0 && (Q.name !== 'Low' || frameNo % 4 === 0)) { // prefetch a neighbour
    outer: for (let ci = ci0 - 1; ci <= ci1 + 1; ci++) for (let cj = cj0 - 1; cj <= cj1 + 1; cj++) {
      const k = ci + ',' + cj; if (!chunkCache.has(k)) { chunkCache.set(k, { cv: renderChunk(ci, cj), used: frameNo }); break outer; }
    }
  }
  while (chunkCache.size > Q.chunkMax) {
    let oldK = null, oldU = Infinity; for (const [k, e] of chunkCache) if (e.used < oldU) { oldU = e.used; oldK = k; }
    if (oldK && oldU < frameNo) chunkCache.delete(oldK); else break;
  }
}

// ---------- buildings (pseudo-3D extrusion) ----------
function drawShadows(vis) {
  ctx.fillStyle = 'rgba(10,14,24,.30)'; ctx.beginPath();
  for (const b of vis) {
    const ox = b.H * 0.42, oy = b.H * 0.30;
    ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + b.w, b.y); ctx.lineTo(b.x + b.w + ox, b.y + oy); ctx.lineTo(b.x + b.w + ox, b.y + b.h + oy); ctx.lineTo(b.x + ox, b.y + b.h + oy); ctx.lineTo(b.x, b.y + b.h); ctx.closePath();
  }
  ctx.fill();
}
function wallQuad(b, ax, ay, bx, by, side, cx, cy) {
  const H = b.H, sT = D_CAM / (D_CAM - H);
  const P = (x, y, s) => [cx + (x - cx) * s, cy + (y - cy) * s];
  const a1 = P(ax, ay, sT), b1 = P(bx, by, sT);
  ctx.fillStyle = b.wc[side]; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(b1[0], b1[1]); ctx.lineTo(a1[0], a1[1]); ctx.closePath(); ctx.fill();
  const edge = hyp(bx - ax, by - ay); const k = b.kind;
  const fh = k === 'house' ? 99 : k === 'brown' ? 15 : k === 'mid' ? 13 : 12;
  const floors = Math.max(1, Math.floor(H / fh)); if (k === 'house') return;
  if (!Q.windows) { // low preset: one band per floor instead of individual windows
    ctx.beginPath();
    for (let f = 0; f < floors; f++) {
      const h0 = H * (f + 0.3) / floors, h1 = H * (f + 0.78) / floors, s0 = D_CAM / (D_CAM - h0), s1 = D_CAM / (D_CAM - h1);
      const p0 = P(ax, ay, s0), p1 = P(bx, by, s0), p2 = P(bx, by, s1), p3 = P(ax, ay, s1);
      ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.closePath();
    }
    ctx.fillStyle = side === 1 || side === 3 ? 'rgba(25,30,40,.5)' : 'rgba(40,50,62,.4)'; ctx.fill(); return;
  }
  ctx.beginPath();
  if (k === 'tower' || k === 'glass') {
    for (let f = 0; f < floors; f++) {
      const h0 = H * (f + 0.28) / floors, h1 = H * (f + 0.82) / floors, s0 = D_CAM / (D_CAM - h0), s1 = D_CAM / (D_CAM - h1);
      const p0 = P(ax, ay, s0), p1 = P(bx, by, s0), p2 = P(bx, by, s1), p3 = P(ax, ay, s1);
      ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.closePath();
    }
    ctx.fillStyle = k === 'glass' ? (side === 1 || side === 3 ? 'rgba(20,40,60,.45)' : 'rgba(190,220,240,.22)') : (side === 1 || side === 3 ? 'rgba(20,28,38,.55)' : 'rgba(40,55,70,.42)');
    ctx.fill();
    const cols = Math.floor(edge / (k === 'glass' ? 18 : 11));
    ctx.beginPath();
    for (let q = 1; q < cols; q++) { const t = q / cols, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, p = P(x, y, sT); ctx.moveTo(x, y); ctx.lineTo(p[0], p[1]); }
    ctx.strokeStyle = k === 'glass' ? 'rgba(220,235,245,.18)' : 'rgba(0,0,0,.18)'; ctx.lineWidth = 1; ctx.stroke();
  } else {
    const cols = Math.max(1, Math.floor(edge / 12));
    for (let f = 0; f < floors; f++) {
      const h0 = H * (f + 0.3) / floors, h1 = H * (f + 0.78) / floors, s0 = D_CAM / (D_CAM - h0), s1 = D_CAM / (D_CAM - h1);
      for (let q = 0; q < cols; q++) {
        const t0 = (q + 0.25) / cols, t1 = (q + 0.75) / cols;
        const xa = ax + (bx - ax) * t0, ya = ay + (by - ay) * t0, xb = ax + (bx - ax) * t1, yb = ay + (by - ay) * t1;
        const p0 = P(xa, ya, s0), p1 = P(xb, yb, s0), p2 = P(xb, yb, s1), p3 = P(xa, ya, s1);
        ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.closePath();
      }
    }
    ctx.fillStyle = side === 1 || side === 3 ? 'rgba(25,30,40,.55)' : 'rgba(40,50,62,.45)'; ctx.fill();
  }
  // edge highlight
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1; line(ctx, ax, ay, a1[0], a1[1]);
}
function drawRoof(b) {
  const { x, y, w, h, kind: k } = b;
  if (k === 'house') {
    const ridgeH = w >= h;
    ctx.fillStyle = shade(b.roofc, -0.25); ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    if (ridgeH) {
      ctx.fillStyle = shade(b.roofc, 0.12); ctx.fillRect(x - 1, y - 1, w + 2, h / 2 + 1);
      ctx.fillStyle = shade(b.roofc, -0.12); ctx.fillRect(x - 1, y + h / 2, w + 2, h / 2 + 1);
      ctx.strokeStyle = 'rgba(0,0,0,.16)'; ctx.lineWidth = 0.8; ctx.beginPath(); for (let k2 = 4; k2 < h / 2; k2 += 4) { ctx.moveTo(x, y + h / 2 - k2); ctx.lineTo(x + w, y + h / 2 - k2); ctx.moveTo(x, y + h / 2 + k2); ctx.lineTo(x + w, y + h / 2 + k2); } ctx.stroke();
      ctx.strokeStyle = shade(b.roofc, 0.3); ctx.lineWidth = 2; line(ctx, x + 2, y + h / 2, x + w - 2, y + h / 2);
    } else {
      ctx.fillStyle = shade(b.roofc, 0.12); ctx.fillRect(x - 1, y - 1, w / 2 + 1, h + 2);
      ctx.fillStyle = shade(b.roofc, -0.12); ctx.fillRect(x + w / 2, y - 1, w / 2 + 1, h + 2);
      ctx.strokeStyle = 'rgba(0,0,0,.16)'; ctx.lineWidth = 0.8; ctx.beginPath(); for (let k2 = 4; k2 < w / 2; k2 += 4) { ctx.moveTo(x + w / 2 - k2, y); ctx.lineTo(x + w / 2 - k2, y + h); ctx.moveTo(x + w / 2 + k2, y); ctx.lineTo(x + w / 2 + k2, y + h); } ctx.stroke();
      ctx.strokeStyle = shade(b.roofc, 0.3); ctx.lineWidth = 2; line(ctx, x + w / 2, y + 2, x + w / 2, y + h - 2);
    }
  } else {
    ctx.fillStyle = b.roofc; ctx.fillRect(x, y, w, h);
    if (k === 'glass' && Q.fancy) {
      const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, 'rgba(160,200,230,.35)'); g.addColorStop(.5, 'rgba(60,90,120,.1)'); g.addColorStop(1, 'rgba(160,200,230,.25)');
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    } else { ctx.globalAlpha = 0.35; ctx.fillStyle = k === 'brown' ? PAT.tar : PAT.gravel; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1; }
    ctx.strokeStyle = shade(b.roofc, 0.28); ctx.lineWidth = 3; ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1; ctx.strokeRect(x + 3.5, y + 3.5, w - 7, h - 7);
  }
  for (const d of b.det) {
    switch (d.t) {
      case 'ac': ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(d.x + 2, d.y + 2, d.w, d.h); ctx.fillStyle = '#c8cbcd'; ctx.fillRect(d.x, d.y, d.w, d.h); ctx.fillStyle = '#a5a9ac'; ctx.fillRect(d.x, d.y + d.h - 2, d.w, 2);
        ctx.fillStyle = '#6f7477'; circ(ctx, d.x + d.w / 2, d.y + d.h / 2, Math.min(d.w, d.h) * 0.33); ctx.fill(); ctx.strokeStyle = '#3d4144'; ctx.lineWidth = .8; line(ctx, d.x + d.w / 2 - 3, d.y + d.h / 2, d.x + d.w / 2 + 3, d.y + d.h / 2); break;
      case 'stair': ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(d.x + 3, d.y + 3, d.w, d.h); ctx.fillStyle = shade(b.roofc, -0.15); ctx.fillRect(d.x, d.y, d.w, d.h); ctx.fillStyle = shade(b.roofc, 0.1); ctx.fillRect(d.x, d.y, d.w, 3); break;
      case 'tank': ctx.fillStyle = 'rgba(0,0,0,.35)'; circ(ctx, d.x + 4, d.y + 4, d.r); ctx.fill(); ctx.fillStyle = '#7a5a3a'; circ(ctx, d.x, d.y, d.r); ctx.fill(); ctx.strokeStyle = '#4a3420'; ctx.lineWidth = 1; circ(ctx, d.x, d.y, d.r * 0.65); ctx.stroke(); circ(ctx, d.x, d.y, d.r * 0.25); ctx.stroke(); break;
      case 'heli': ctx.fillStyle = '#4b4e52'; circ(ctx, d.x, d.y, d.r); ctx.fill(); ctx.strokeStyle = '#e0c040'; ctx.lineWidth = 3; circ(ctx, d.x, d.y, d.r - 4); ctx.stroke();
        ctx.fillStyle = '#f2f2f2'; const s = d.r * 0.42; ctx.fillRect(d.x - s * 0.6, d.y - s, s * 0.28, s * 2); ctx.fillRect(d.x + s * 0.32, d.y - s, s * 0.28, s * 2); ctx.fillRect(d.x - s * 0.6, d.y - s * 0.14, s * 1.2, s * 0.28); break;
      case 'garden': ctx.fillStyle = '#4c6e38'; ctx.fillRect(d.x, d.y, d.w, d.h); ctx.fillStyle = '#5e8a44'; for (let q = 0; q < 8; q++) { circ(ctx, d.x + ((q * 37) % d.w), d.y + ((q * 23) % d.h), 5); ctx.fill(); } ctx.strokeStyle = '#a89878'; ctx.lineWidth = 3; line(ctx, d.x, d.y + d.h / 2, d.x + d.w, d.y + d.h / 2); break;
      case 'solar': ctx.fillStyle = '#1e2c48'; ctx.fillRect(d.x, d.y, d.w, d.h); ctx.strokeStyle = 'rgba(150,180,220,.35)'; ctx.lineWidth = .8; for (let q = 0; q <= d.w; q += 8) line(ctx, d.x + q, d.y, d.x + q, d.y + d.h); for (let q = 0; q <= d.h; q += 8) line(ctx, d.x, d.y + q, d.x + d.w, d.y + q); break;
      case 'chim': ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(d.x + 3, d.y + 3, 8, 8); ctx.fillStyle = '#8a4a3a'; ctx.fillRect(d.x, d.y, 8, 8); ctx.fillStyle = '#2a2a2a'; ctx.fillRect(d.x + 2, d.y + 2, 4, 4); break;
      case 'hatch': ctx.fillStyle = '#6a6460'; ctx.fillRect(d.x, d.y, 8, 8); ctx.strokeStyle = '#3a3634'; ctx.lineWidth = 1; ctx.strokeRect(d.x, d.y, 8, 8); break;
    }
  }
}
function drawBuildings(vis, cx, cy) {
  vis.sort((a, b) => a.H - b.H);
  for (const b of vis) {
    const X0 = b.x, Y0 = b.y, X1 = b.x + b.w, Y1 = b.y + b.h;
    if (cy < Y0) wallQuad(b, X0, Y0, X1, Y0, 0, cx, cy);
    if (cy > Y1) wallQuad(b, X1, Y1, X0, Y1, 1, cx, cy);
    if (cx < X0) wallQuad(b, X0, Y1, X0, Y0, 2, cx, cy);
    if (cx > X1) wallQuad(b, X1, Y0, X1, Y1, 3, cx, cy);
    const s = D_CAM / (D_CAM - b.H);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy); drawRoof(b); ctx.restore();
  }
}
const tmpT = [];
function drawTrees(vx0, vy0, vx1, vy1, cx, cy) {
  gridQ(TG, vx0 - 40, vy0 - 40, vx1 + 40, vy1 + 40, tmpT);
  for (const t of tmpT) ctx.drawImage(TREE_SHADOW, t.x + 8 - t.r * 1.25, t.y + 6 - t.r * 1.25, t.r * 2.5, t.r * 2.5);
  const s = D_CAM / (D_CAM - 45);
  for (const t of tmpT) {
    const px = cx + (t.x - cx) * s, py = cy + (t.y - cy) * s, R = t.r * s * 1.06;
    ctx.save(); ctx.translate(px, py); ctx.rotate(t.rot); ctx.drawImage(TREE_SPR[t.v], -R * 1.21, -R * 1.21, R * 2.43, R * 2.43); ctx.restore();
  }
}
function drawLamps(vx0, vy0, vx1, vy1, cx, cy) {
  gridQ(LG, vx0 - 40, vy0 - 40, vx1 + 40, vy1 + 40, tmpT);
  const s = D_CAM / (D_CAM - 70);
  ctx.lineCap = 'round';
  for (const l of tmpT) {
    const hx = l.x + l.nx * 18, hy = l.y + l.ny * 18;
    const px = cx + (hx - cx) * s, py = cy + (hy - cy) * s, bx = cx + (l.x - cx) * s, by = cy + (l.y - cy) * s;
    ctx.fillStyle = '#2d2f33'; circ(ctx, l.x, l.y, 2.2); ctx.fill();
    ctx.strokeStyle = '#3c3f44'; ctx.lineWidth = 2; line(ctx, l.x, l.y, bx, by); line(ctx, bx, by, px, py);
    ctx.fillStyle = '#55595f'; ell(ctx, px, py, 4.5, 2.6, Math.atan2(l.ny, l.nx)); ctx.fill();
    ctx.fillStyle = '#fff4c8'; ell(ctx, px, py, 2.6, 1.4, Math.atan2(l.ny, l.nx)); ctx.fill();
  }
  gridQ(LG2, vx0 - 80, vy0 - 80, vx1 + 80, vy1 + 80, tmpT);
  const s2 = D_CAM / (D_CAM - 55);
  const ns = lightFor(true), ew = lightFor(false), col = { g: '#38e070', y: '#ffc23a', r: '#ff3b30' };
  for (const t of tmpT) {
    for (let q = 0; q < 4; q++) {
      const sx = q === 0 || q === 3 ? -1 : 1, sy = q < 2 ? -1 : 1;
      const x = t.x + sx * (HR + 6), y = t.y + sy * (HR + 6);
      const st = (q === 1 || q === 3) ? ns : ew;
      const ax = x - sx * 16, ay = y - sy * 16;
      const px = cx + (ax - cx) * s2, py = cy + (ay - cy) * s2;
      ctx.fillStyle = '#222'; circ(ctx, x, y, 2); ctx.fill();
      ctx.strokeStyle = '#2b2d31'; ctx.lineWidth = 1.8; line(ctx, x, y, px, py);
      ctx.fillStyle = '#16181b'; rr(ctx, px - 3.5, py - 3.5, 7, 7, 1.5); ctx.fill();
      ctx.fillStyle = col[st]; circ(ctx, px, py, 2.3); ctx.fill();
      ctx.globalAlpha = 0.25; circ(ctx, px, py, 6); ctx.fill(); ctx.globalAlpha = 1;
    }
  }
}

// ---------- traffic lights ----------
let lightT = 0; const CYC = 22;
function lightFor(vertical) {
  const t = lightT % CYC;
  if (vertical) return t < 8 ? 'g' : t < 10.5 ? 'y' : 'r';
  return (t >= 11 && t < 19) ? 'g' : (t >= 19 && t < 21.5) ? 'y' : 'r';
}
function pedCanCross(acrossVertical) { const t = lightT % CYC; return acrossVertical ? (t >= 11 && t < 17.5) : (t < 6.5); }

// ---------- minimap prerender ----------
const MMS = 0.075; let MM = null;
function renderMinimap() {
  MM = watchCanvas(mkCanvas(WW * MMS, WH * MMS)); const g = MM.getContext('2d'); g.scale(MMS, MMS);
  g.fillStyle = '#2f5f7e'; g.fillRect(0, 0, WW, WH); g.fillStyle = '#4f6347'; g.fillRect(0, 0, WW, WH);
  const dc = ['#4d5056', '#5a5650', '#4f6a45'];
  for (const b of blocks) {
    g.fillStyle = dc[b.d]; g.fillRect(b.x0 - SWK, b.y0 - SWK, b.x1 - b.x0 + 2 * SWK, b.y1 - b.y0 + 2 * SWK);
    for (const it of b.g) {
      if (it.t === 'grass' || it.t === 'field') { g.fillStyle = '#4f7d3e'; g.fillRect(it.x, it.y, it.w, it.h); }
      else if (it.t === 'pond') { g.fillStyle = '#3f86b0'; ell(g, it.x, it.y, it.rx, it.ry); g.fill(); }
      else if (it.t === 'pool') { g.fillStyle = '#5ac0e0'; g.fillRect(it.x, it.y, it.w, it.h); }
      else if (it.t === 'park') { g.fillStyle = '#3e4044'; g.fillRect(it.x, it.y, it.w, it.h); }
    }
  }
  for (const b of buildings) { g.fillStyle = b.kind === 'house' ? '#8a8378' : b.kind === 'glass' ? '#6c7e8e' : '#77797d'; g.fillRect(b.x, b.y, b.w, b.h); }
  g.fillStyle = '#a7aab0';
  for (const x of XS) g.fillRect(x - HR, YS[0] - HR, RW, YS[NY - 1] - YS[0] + RW);
  for (const y of YS) g.fillRect(XS[0] - HR, y - HR, XS[NX - 1] - XS[0] + RW, RW);
}
onGfxCache(() => { chunkCache.clear(); renderMinimap(); });
