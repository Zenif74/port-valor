'use strict';
// ================= COMBAT: weapons, damage, wanted level, police, helicopter, effects =================
const WEAP = [
  { name: '9mm Glock', short: 'GLOCK 19', dmg: 34, rate: 0.14, auto: false, mag: 17, res: 204, spread: 0.03, range: 950, pellets: 1, reload: 1.25, len: 15, recoil: 2 },
  { name: 'SMG', short: 'SMG', dmg: 21, rate: 0.07, auto: true, mag: 30, res: 360, spread: 0.085, range: 850, pellets: 1, reload: 1.6, len: 17, recoil: 1.6 },
  { name: 'AK-47', short: 'AK-47', dmg: 40, rate: 0.1, auto: true, mag: 30, res: 270, spread: 0.05, range: 1300, pellets: 1, reload: 2.2, len: 24, recoil: 3 },
  { name: 'Shotgun', short: 'PUMP SHOTGUN', dmg: 17, rate: 0.85, auto: false, mag: 8, res: 72, spread: 0.2, range: 520, pellets: 9, reload: 2.4, len: 22, recoil: 6 },
];
// player.cur === -1 means bare fists: no ammo, short melee swing
const FISTS = { name: 'Fists', short: 'FISTS', dmg: 14, rate: 0.35, auto: true, mag: 0, res: 0, spread: 0.02, range: 25, pellets: 1, reload: 0, len: 6, recoil: 0, melee: true };
function curW() { return player.cur < 0 ? FISTS : WEAP[player.cur]; }
const cars = [], peds = [], pickups = [], parts = [], tracers = [], floats = [], skids = [], scorch = [];
let activeCars = [], pedsAll = [];
let wanted = 0, heat = 0, seenT = 0, lastKnown = { x: 0, y: 0 }, starPulse = 0, dispatchT = 0, gameTime = 0;
let heli = null, heliT = 0;
// D2 police escalation (pass 2, Phase 4). Index = stars.
const POLICE = {
  units: [0, 1, 2, 3, 4, 6],      // pursuit cars kept on the player
  footCap: 14,                    // no more cars dispatched while this many foot cops are chasing
  dispatchEvery: 2.5,             // s between dispatch checks
  shootAt: 3,                     // from this many stars cops shoot on sight; below it only once the player has fired
  swatAt: 4, swatShare: 0.6,      // SWAT vans from 4 stars
  heliAt: 5,
  lose: [0, 11, 15, 19, 23, 27],  // s out of sight to lose them (the stars flash meanwhile)
  baton: { reach: 24, dmg: 5, cool: [1.0, 1.5], push: 7 }, // cops who may not shoot use batons
  standOff: 90,                   // non-shooting foot cops keep this far from a player sitting in a car
  roadblock: { at: 4, every: 20, ahead: [700, 1050], minSpeed: 150, keepR: 2200 },
};
const POL = { fired: false, blockT: 0 }; // fired: the player shot while wanted, so every cop may shoot
function copAggr() { return ddaAggr() * PROF.aggr[profTier()]; }
function copsShoot() { return wanted >= POLICE.shootAt || POL.fired; }

// ---------- criminal profile ----------
// How the player goes about it, not how much they take. Hurting people raises the score; finished jobs and quiet time lower it.
// Taking a car or losing the police without hurting anybody costs nothing. Five tiers; from the last one there is no way back.
const PROF = {
  tiers: ['Professional', 'Hardened', 'Violent', 'Psycho', 'Irredeemable'],
  at: [0, 10, 28, 55, 85],         // score where each tier starts (0-100)
  add: { civ: 6, cop: 3, down: 4, reckless: 1.5 }, // a bystander or an officer knocked out; extra when they were already down or had given up; a bystander clipped by the player's car
  job: 3, calm: 60,                // points off for a finished job, and one point for every `calm` seconds without hurting anyone
  aggr: [1, 1.05, 1.15, 1.3, 1.5], // police: how fast they send cars and how well they shoot
  units: [0, 0, 0, 1, 2],          // extra pursuit cars
  lose: [0, 0, 1, 3, 5],           // extra seconds out of sight to lose them
  know: [0, 0, 0.25, 0.55, 0.9],   // share of passers-by who recognise the player on foot and run instead of standing their ground
  knowR: 170,                      // from this close
};
const PRO = { score: 0, civ: 0, cop: 0, down: 0, reckless: 0, lock: false, calmT: 0, knowT: 0 };
function profTier() { let t = 0; while (t < 4 && PRO.score >= PROF.at[t + 1]) t++; return t; }
function profAdd(d) {
  const a = profTier(); PRO.score = clamp(PRO.score + d, PRO.lock ? PROF.at[4] : 0, 100); const b = profTier(); if (b === 4) PRO.lock = true;
  if (a !== b && started) { notify('Criminal profile: ' + PROF.tiers[b]); saveSoon(); }
}
const DOWNED = { ragdoll: 1, getup: 1, cower: 1, handsup: 1, dragged: 1 }; // no longer a threat to anyone
function profHit(p, kind, downed) { // kind: 'out' (knocked out) or 'reckless' (clipped by the player's car); gang members and mission targets do not count
  if (p.gang || p.npc || p === player) return; PRO.calmT = 0;
  if (kind === 'reckless') { if (p.isCop) return; PRO.reckless++; distAdd(p.x, p.y, 'clip'); profAdd(PROF.add.reckless); return; }
  PRO[p.isCop ? 'cop' : 'civ']++; if (downed) PRO.down++; profAdd((p.isCop ? PROF.add.cop : PROF.add.civ) + (downed ? PROF.add.down : 0));
}
function profTick(dt) {
  PRO.calmT += dt; if (PRO.calmT >= PROF.calm) { PRO.calmT -= PROF.calm; if (PRO.score > 0) profAdd(-1); }
  PRO.knowT -= dt; if (PRO.knowT > 0) return; PRO.knowT = 0.4; const k = knownShare(); if (k <= 0 || player.hidden || player.dead || player.inCar) return;
  for (const p of peds) { // each passer-by decides once
    if (p.knew || (p.state !== 'walk' && p.state !== 'idle') || !canReact(p) || Math.abs(p.x - player.x) > PROF.knowR || Math.abs(p.y - player.y) > PROF.knowR || !los(p.x, p.y, player.x, player.y)) continue;
    p.knew = true; if (Math.random() < k) reactPed(p, 'known', player.x, player.y);
  }
}
function knownShare() { const f = player; return Math.max(PROF.know[profTier()], DIST[areaIdx(f.x, f.y)] / 100 * DISTM.know); }
function repSnap() { return { score: Math.round(PRO.score * 10) / 10, civ: PRO.civ, cop: PRO.cop, down: PRO.down, reckless: PRO.reckless, lock: PRO.lock, dist: DIST.map(v => Math.round(v * 10) / 10) }; }
function repLoad(r) { // from a save; anything missing or malformed starts clean
  r = r && typeof r === 'object' ? r : {}; const n = (v, m) => clamp(+v || 0, 0, m); PRO.score = n(r.score, 100); PRO.lock = r.lock === true || PRO.score >= PROF.at[4]; if (PRO.lock) PRO.score = Math.max(PRO.score, PROF.at[4]);
  for (const k of ['civ', 'cop', 'down', 'reckless']) PRO[k] = Math.floor(n(r[k], 1e6)); PRO.calmT = 0; PRO.knowT = 0;
  for (let i = 0; i < 4; i++) DIST[i] = n(Array.isArray(r.dist) ? r.dist[i] : 0, 100);
}

// ---------- district memory ----------
// Each district (AREAS: Downtown, Uptown, Suburbs, Coast) keeps a violence score from 0 to 100 for what the player did there.
// It halves every `half` seconds of play. The higher it is, the more police patrol on foot, the more passers-by recognise the
// player, and the fewer cars are about. At 0 a district is exactly as it always was.
const DISTM = { half: 240, add: { civ: 10, cop: 12, gang: 4, clip: 3, boom: 8, punch: 1, hijack: 2, shot: 0.3 },
  cops: 8, know: 0.6, traffic: 0.35, // at 100: foot patrols kept around the player, share of passers-by who recognise them, share of the traffic that stays away
  tense: 25, hot: 60 };              // words for the HUD, and one notice when a district turns hot
const DIST = [0, 0, 0, 0]; let distT = 0;
function distAdd(x, y, kind) { const i = areaIdx(x, y), a = DIST[i]; DIST[i] = Math.min(100, a + DISTM.add[kind]); if (a < DISTM.hot && DIST[i] >= DISTM.hot && started) notify(`${AREAS[i]} remembers you: more police on foot`); }
function distWord(v) { return v >= DISTM.hot ? 'hot' : v >= DISTM.tense ? 'tense' : 'calm'; }
function distTick(dt) { distT += dt; if (distT < 1) return; const k = Math.pow(0.5, distT / DISTM.half); distT = 0; for (let i = 0; i < 4; i++) DIST[i] = DIST[i] < 0.05 ? 0 : DIST[i] * k; }

// ---------- effects ----------
// Particles and tracers are pooled: expired objects go to a free list and are refilled, so a gunfight allocates nothing per shot.
// Every field is written on reuse, so nothing leaks from an object's last life.
const partPool = [], tracerPool = [];
function addP(t, x, y, vx, vy, life, max, s = 0, g = 0, c = 0, a = 0, r = 0) {
  if (parts.length >= Q.parts) return;
  const p = partPool.pop() || {};
  p.t = t; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = life; p.max = max; p.s = s; p.g = g; p.c = c; p.a = a; p.r = r;
  parts.push(p);
}
function addTracer(x1, y1, x2, y2, mine) {
  const t = tracerPool.pop() || {};
  t.x1 = x1; t.y1 = y1; t.x2 = x2; t.y2 = y2; t.life = 0.06; t.p = mine; tracers.push(t);
}
function addSkid(x1, y1, x2, y2) { if (hyp(x2 - x1, y2 - y1) > 40) return; skids.push({ x1, y1, x2, y2, a: 0.55 }); if (skids.length > 900) skids.shift(); }
// No gore (classroom pass): a hit puffs dust and a star or two, a knock-out throws a small ring of stars. Nothing stays on the ground.
function puff(x, y, dx, dy, n) {
  for (let i = 0; i < n; i++) addP('dust', x, y, dx * rand(30, 110) + rand(-40, 40), dy * rand(30, 110) + rand(-40, 40), rand(0.25, 0.5), 0.5, rand(1.2, 2.4));
  addP('star', x, y, dx * 50 + rand(-60, 60), dy * 50 + rand(-60, 60), 0.5, 0.5, rand(2.5, 3.5), 0, 0, 0, rand(0, TAU));
}
function koStars(x, y) { for (let k = 0; k < 5; k++) { const a = k * TAU / 5 + rand(-0.2, 0.2); addP('star', x, y, Math.cos(a) * 60, Math.sin(a) * 60, rand(0.9, 1.2), 1.2, rand(3, 4), 0, 0, 0, rand(0, TAU)); } }
function sparks(x, y, dx, dy, n) { for (let i = 0; i < n; i++) addP('spark', x, y, -dx * rand(60, 220) + rand(-120, 120), -dy * rand(60, 220) + rand(-120, 120), rand(0.1, 0.3), 0.3); addP('dust', x, y, -dx * 20, -dy * 20, 0.5, 0.5, 3); }
function floatText(x, y, text, col) { floats.push({ x, y, text, col: col || '#7ee07e', life: 1.4 }); }
function explode(x, y, src) {
  SND.boom(x, y); camKick(20 * vol(x, y)); if (src === player) distAdd(x, y, 'boom');
  addP('flash', x, y, 0, 0, 0.25, 0.25, 90, 0, 0, 0);
  for (let i = 0; i < 30; i++) addP('fire', x + rand(-15, 15), y + rand(-15, 15), rand(-160, 160), rand(-160, 160), rand(0.4, 1.0), 1, rand(8, 18));
  for (let i = 0; i < 24; i++) addP('smoke', x + rand(-20, 20), y + rand(-20, 20), rand(-60, 60), rand(-60, 60), rand(1.5, 3), 3, rand(10, 18), 14, 40);
  for (let i = 0; i < 16; i++) addP('debris', x, y, rand(-300, 300), rand(-300, 300), rand(0.6, 1.2), 1.2, rand(2, 4), 0, 0, 0, rand(0, TAU));
  scorch.push({ x, y, r: rand(40, 55) }); if (scorch.length > 40) scorch.shift();
  for (const p of pedsAll) {
    if (p.dead || p.npc) continue; const d = hyp(p.x - x, p.y - y); if (d > 150) continue;
    const dx = (p.x - x) / (d || 1), dy = (p.y - y) / (d || 1);
    if (p === player) { playerDamage((150 - d) * 0.9); continue; }
    p.hp -= (150 - d) * 1.2; p.state = 'ragdoll'; p.vx = dx * 420; p.vy = dy * 420; p.spinV = rand(-14, 14); p.timer = 1.6;
    if (p.hp <= 0) killPed(p, src, dx, dy, 0);
  }
  for (const c of activeCars) {
    const d = hyp(c.x - x, c.y - y); if (d > 170 || d < 1) continue;
    const dx = (c.x - x) / d, dy = (c.y - y) / d; c.vx += dx * (170 - d) * 3 / c.T.mass; c.vy += dy * (170 - d) * 3 / c.T.mass; c.spin += rand(-3, 3); c.sleep = false;
    damageCar(c, (170 - d) * 0.9, src);
  }
  if (heli && !heli.dead && hyp(heli.x - x, heli.y - y) < 120) heli.hp -= 200;
  alertPeds(x, y, 650, false, 'boom');
}
function damageCar(c, amt, by) {
  if (c.wreck) return; c.hp -= amt; if (by === player) c.lastHit = player;
  if (c.driver && c.ai && !c.driver.isCop && c.hp < c.T.hp * 0.3 && !c.bailed && Math.abs(c.speed) < 120) bail(c);
  if (c.hp <= 0 && !c.burning) { c.burning = true; c.burnT = rand(2.5, 4); if (c.driver && c.ai && !c.bailed) bail(c); }
}
function bail(c) {
  c.bailed = true; const all = [c.driver.look].concat(c.crew); const isCop = c.driver.isCop;
  all.forEach((lk, i) => {
    const sd = i === 0 ? -1 : 1, p0 = l2w(c, -2, sd * (c.w / 2 + 9));
    const p = makePed(lk, p0.x, p0.y, isCop); p.a = c.a + sd * PI / 2;
    if (isCop) p.state = 'cop'; else startFlee(p, c.x, c.y, rand(7, 12));
    peds.push(p);
  });
  c.driver = null; c.crew = [];
}
function updateCarFx(c, dt) {
  if (c.burning) {
    c.burnT -= dt; if (Math.random() < 0.6) { const p = l2w(c, c.l * 0.3, rand(-5, 5)); addP('fire', p.x, p.y, rand(-20, 20), rand(-20, 20), rand(0.3, 0.6), 0.6, rand(5, 9)); }
    if (c.burnT <= 0) {
      c.burning = false; c.wreck = true; c.fireT = 9; c.siren = false;
      if (c.driver) { if (c.lastHit === player) crime(c.driver.isCop ? 'copkill' : 'kill'); c.driver = null; c.crew = []; }
      explode(c.x, c.y, c.lastHit);
      if (c.player) { playerDamage(400); }
    }
  } else if (!c.wreck && c.hp < c.T.hp * 0.35) {
    c.smokeT -= dt; if (c.smokeT <= 0) { c.smokeT = c.hp < c.T.hp * 0.15 ? 0.05 : 0.14; const p = l2w(c, c.l * 0.32, 0); addP('smoke', p.x, p.y, rand(-15, 15), rand(-15, 15), 1.4, 1.4, 4, 14, c.hp < c.T.hp * 0.15 ? 50 : 140); }
  }
  if (c.wreck && c.fireT > 0) { c.fireT -= dt; if (Math.random() < 0.5) addP('fire', c.x + rand(-10, 10), c.y + rand(-6, 6), rand(-15, 15), rand(-15, 15), 0.5, 0.5, rand(4, 8)); if (Math.random() < 0.2) addP('smoke', c.x, c.y, rand(-20, 20), rand(-20, 20), 2, 2, 6, 12, 30); }
}

// ---------- shooting ----------
function rayCar(ox, oy, dx, dy, c) {
  const ca = Math.cos(c.a), sa = Math.sin(c.a), rx = ox - c.x, ry = oy - c.y;
  return rayBox(rx * ca + ry * sa, -rx * sa + ry * ca, dx * ca + dy * sa, -dx * sa + dy * ca, { x: -c.l / 2, y: -c.w / 2, w: c.l, h: c.w });
}
const tmpR = [];
function fireRay(ox, oy, ang, range, dmg, shooter) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  let best = range, hit = null, ht = 0;
  gridQ(BG, Math.min(ox, ox + dx * range), Math.min(oy, oy + dy * range), Math.max(ox, ox + dx * range), Math.max(oy, oy + dy * range), tmpR);
  for (const b of tmpR) { const t = rayBox(ox, oy, dx, dy, b); if (t >= 0 && t < best) { best = t; hit = b; ht = 1; } }
  const fromPlayer = shooter === player;
  for (const p of pedsAll) {
    if (p === shooter || p.dead || p.state === 'dragged' || p.npc) continue;
    if (shooter && shooter.gang && p.gang) continue;
    if (p === player && (player.inCar || player.seq)) continue;
    if (!fromPlayer && p.isCop) continue;
    const t = rayCircle(ox, oy, dx, dy, p.x, p.y, p.state === 'ragdoll' ? 9 : 7.5); if (t >= 0 && t < best) { best = t; hit = p; ht = 2; }
  }
  for (const c of activeCars) {
    if (c === shooter || (fromPlayer && c === player.inCar)) continue;
    const t = rayCar(ox, oy, dx, dy, c); if (t >= 0 && t < best) { best = t; hit = c; ht = 3; }
  }
  if (fromPlayer && heli && !heli.dead) { const t = rayCircle(ox, oy, dx, dy, heli.x, heli.y, 36); if (t >= 0 && t < range) { best = Math.min(best, t); hit = heli; ht = 4; } }
  const ex = ox + dx * best, ey = oy + dy * best;
  addTracer(ox, oy, ex, ey, fromPlayer);
  if (!fromPlayer && ht !== 2 && !player.inCar) { // near-miss whiz when a bullet passes close to the player
    const t = clamp((player.x - ox) * dx + (player.y - oy) * dy, 0, best), mx = ox + dx * t, my = oy + dy * t;
    if (hyp(player.x - mx, player.y - my) < 34 && t > 60) SND.whiz(mx, my);
  }
  if (ht === 1) { sparks(ex, ey, dx, dy, 4); if (Math.random() < 0.6) SND.impact('wall', ex, ey); }
  else if (ht === 2) { hurtPed(hit, dmg, dx, dy, shooter); if (hit !== player) SND.impact('flesh', ex, ey); }
  else if (ht === 3) {
    sparks(ex, ey, dx, dy, 3); SND.impact('car', ex, ey); damageCar(hit, dmg * 0.35, fromPlayer ? player : null);
    if (hit === player.inCar) playerDamage(dmg * 0.3);
    else if (hit.ai && hit.driver && !hit.driver.isCop) hit.ai.panic = 8;
    if (fromPlayer && hit.isCop && hit.driver && wanted === 0) crime('assault');
  } else if (ht === 4) { heli.hp -= dmg; sparks(ex, ey, dx, dy, 4); }
}
// ---------- melee ----------
// hitscan in front of the attacker: the closest ped whose body is within reach and inside a 100-degree arc
function meleeHit(src) {
  const reach = FISTS.range + 8; let best = null, bd = 1e9;
  for (const p of peds) {
    if (p === src || p.dead || p.state === 'dragged') continue;
    const dx = p.x - src.x, dy = p.y - src.y; if (Math.abs(dx) > reach || Math.abs(dy) > reach) continue;
    const d = hyp(dx, dy); if (d > reach) continue;
    if (d > 9 && Math.abs(wrapA(Math.atan2(dy, dx) - src.a)) > 0.9) continue;
    if (d < bd) { bd = d; best = p; }
  }
  if (!best) { SND.whoosh(src.x, src.y); return null; }
  const ux = (best.x - src.x) / (bd || 1), uy = (best.y - src.y) / (bd || 1);
  SND.punch(best.x, best.y); camKick(2.5); if (src === player) distAdd(best.x, best.y, 'punch');
  addP('impact', best.x - ux * 4, best.y - uy * 4, 0, 0, 0.2, 0.2, 8);
  best.x += ux * 5; best.y += uy * 5; best.flinch = 0.2;
  if (best.npc) { best.a = Math.atan2(-uy, -ux); return best; } // mission contacts react but cannot be beaten (guns cannot hurt them either)
  const wasCop = best.isCop;
  hurtPed(best, FISTS.dmg, ux, uy, src);
  if (!wasCop && src === player && wanted === 0 && copsWitness(best.x, best.y, 520)) crime('assault');
  alertPeds(best.x, best.y, 200, false, 'punch', src === player);
  return best;
}
function hurtPed(p, dmg, dx, dy, by) {
  if (p === player) { playerDamage(dmg); puff(p.x, p.y, dx, dy, 3); return; }
  const downed = !!DOWNED[p.state]; p.hp -= dmg; puff(p.x, p.y, dx, dy, 6); p.flinch = 0.18;
  if (p.hp <= 0) killPed(p, by, dx, dy, 150, downed);
  else if (p.gang) { p.aggro = true; if (by) { p.lx = by.x; p.ly = by.y; } }
  else if (!p.isCop) startFlee(p, by.x, by.y);
  else if (by === player) { crime('assault'); }
}
function killPed(p, by, dx, dy, force, downed) {
  if (p.killed) return; p.killed = true; p.hp = 0; if (by === player) { profHit(p, 'out', downed); distAdd(p.x, p.y, p.gang ? 'gang' : p.isCop ? 'cop' : 'civ'); }
  if (p.state !== 'ragdoll') { p.dead = true; p.vx = dx * force; p.vy = dy * force; p.a = Math.atan2(dy, dx) + rand(-0.4, 0.4); p.state = 'dead'; }
  const amt = p.isCop ? ri(30, 120) : ri(5, p.look.top === 'suit' ? 350 : 90);
  pickups.push({ x: p.x + rand(-6, 6), y: p.y + rand(-6, 6), type: 'cash', amt, t: rand(0, 6) });
  if (p.isCop && Math.random() < 0.6) pickups.push({ x: p.x + rand(-8, 8), y: p.y + rand(-8, 8), type: 'ammo', t: 0 });
  if (by === player && (!p.gang || copsWitness(p.x, p.y, 700))) crime(p.isCop ? 'copkill' : 'kill');
  alertPeds(p.x, p.y, 380, false, 'body', by === player);
}

// ---------- wanted level ----------
function crime(kind) {
  const add = { kill: 1, copkill: 3, shots: 1, hijack: 1, copcar: 2, assault: 1 }[kind] || 1;
  if ((kind === 'shots' || kind === 'hijack') && wanted > 0) { spotted(); return; }
  heat += add;
  let s = heat >= 26 ? 5 : heat >= 16 ? 4 : heat >= 9 ? 3 : heat >= 4 ? 2 : 1;
  if (kind === 'copkill') { s = Math.max(s, 2); POL.fired = true; }
  if (s > wanted) { wanted = s; starPulse = 1.2; SND.star(s); if (heat < [0, 1, 4, 9, 16, 26][s]) heat = [0, 1, 4, 9, 16, 26][s]; }
  spotted();
}
function spotted(x, y) { seenT = 0; const f = player.inCar || player; lastKnown.x = x !== undefined ? x : f.x; lastKnown.y = y !== undefined ? y : f.y; }
function copsWitness(x, y, r) {
  for (const p of peds) if (p.isCop && !p.dead && hyp(p.x - x, p.y - y) < r && los(p.x, p.y, x, y)) return true;
  for (const c of activeCars) if (c.isCop && c.driver && hyp(c.x - x, c.y - y) < r && los(c.x, c.y, x, y)) return true;
  return false;
}
function clearWanted() {
  if (wanted > 0) SND.starLost();
  wanted = 0; heat = 0; seenT = 0; POL.fired = false; POL.blockT = 0;
  for (const c of cars) if (c.ai && c.ai.mode === 'pursuit') { c.ai.mode = 'traffic'; c.ai.target = null; c.siren = false; c.ai.direct = false; reroute(c, null); }
  for (const p of peds) if (p.isCop && !p.dead && p.state === 'cop') { p.state = 'return'; p.pose = null; }
}
function updateWanted(dt) {
  if (starPulse > 0) starPulse -= dt;
  if (wanted === 0) return;
  seenT += dt;
  const need = POLICE.lose[wanted] + PROF.lose[profTier()];
  if (seenT > need) { const pk = POL.peak; clearWanted(); notify('Lost the cops'); if (pk >= 2) jobDone('Got away clean'); return; }
  // dispatch
  dispatchT -= dt;
  if (dispatchT <= 0) {
    dispatchT = POLICE.dispatchEvery / copAggr();
    const want = POLICE.units[wanted] + PROF.units[profTier()]; let n = 0;
    for (const c of cars) if (c.ai && c.ai.mode === 'pursuit' && c.driver && !c.wreck) n++;
    let foot = 0; for (const p of peds) if (p.isCop && !p.dead && p.state === 'cop') foot++;
    const f = player.inCar || player;
    if (n < want && foot < POLICE.footCap) {
      for (let k = 0; k < 6; k++) { const c = spawnTraffic(f.x, f.y, wanted >= POLICE.swatAt && Math.random() < POLICE.swatShare ? 'swat' : 'police', true); if (c) break; }
    }
    for (const c of activeCars) if (c.isCop && c.ai && c.driver && c.ai.mode === 'traffic' && hyp(c.x - f.x, c.y - f.y) < 1400) { c.ai.mode = 'pursuit'; c.siren = true; reroute(c, f); }
  }
  if (wanted >= POLICE.heliAt && !heli) { heliT -= dt; if (heliT <= 0) spawnHeli(); }
  roadblockTick(dt);
}
// roadblocks (4+ stars): two cruisers parked across the road the player is speeding down, out of sight ahead,
// with their crews out beside them. Ram through (they are ordinary cars) or turn off.
function roadblockTick(dt) {
  const R = POLICE.roadblock; POL.blockT -= dt;
  const c = player.inCar; if (wanted < R.at || !c || POL.blockT > 0 || gameMode === null) return;
  const sp = hyp(c.vx, c.vy); if (sp < R.minSpeed) return;
  POL.blockT = 2; // retry soon if this attempt finds no spot
  const horiz = Math.abs(c.vx) > Math.abs(c.vy), j = nearIdx(horiz ? YS : XS, horiz ? c.y : c.x), line = (horiz ? YS : XS)[j];
  if (Math.abs((horiz ? c.y : c.x) - line) > HR + 10) return; // not on a straight road (crossing a block, a lot)
  const sg = Math.sign(horiz ? c.vx : c.vy), G = horiz ? XS : YS, want = (horiz ? c.x : c.y) + sg * rand(R.ahead[0], R.ahead[1]);
  let i = -1; for (let k = 0; k < G.length - 1; k++) if (G[k] < want && want < G[k + 1]) i = k; if (i < 0) return;
  const lo = G[i] + HR + 70, hi = G[i + 1] - HR - 70; if (lo >= hi) return;
  const m = clamp(want, lo, hi), ni = horiz ? i : j, nj = horiz ? j : i, nj2 = horiz ? 0 : 1;
  if (!nodeValid(ni, nj) || !nodeValid(ni + (horiz ? 1 : 0), nj + nj2)) return;
  const spots = [-1, 1].map(s => horiz ? { x: m + s * 6, y: line + s * LANE, a: PI / 2 + s * 0.35 } : { x: line + s * LANE, y: m + s * 6, a: s * 0.35 });
  for (const q of spots) { if (onScreen(q.x, q.y, 90) || isWater(q.x, q.y)) return; for (const o of cars) if (Math.abs(o.x - q.x) < 60 && Math.abs(o.y - q.y) < 60) return; }
  for (const q of spots) {
    const k = makeCar(wanted >= POLICE.swatAt + 1 && Math.random() < 0.5 ? 'swat' : 'police', q.x, q.y, q.a);
    k.driver = { look: copLook(k.type === 'swat'), isCop: true }; k.crew = [copLook(k.type === 'swat')]; k.extra = k.type === 'swat' ? 1 : 0;
    k.ai = { ni, nj, dir: 0, wp: [], lights: [], cruise: 0, mode: 'parked', panic: 0 }; k.siren = true; k.sirMode = 'off'; k.roadblock = true;
    deployCops(k); // makeCar already added it to cars
  }
  POL.blockT = R.every;
}
function deployCops(c) {
  c.deployed = true; const looks = [c.driver.look].concat(c.crew); for (let k = 0; k < (c.extra || 0); k++) looks.push(copLook(true));
  looks.forEach((lk, i) => {
    const sd = i % 2 === 0 ? -1 : 1, back = i >= 2 ? -c.l * 0.35 : 0, p0 = l2w(c, back, sd * (c.w / 2 + 9));
    const p = makePed(lk, p0.x, p0.y, true); p.a = c.a + sd * PI / 2; p.state = 'cop'; p.wpn = lk.top === 'swat' ? 1 : 0; p.cool = rand(0.6, 1.4); peds.push(p);
  });
  c.driver = null; c.crew = []; c.door = 1; c.ai.mode = 'parked';
}
function copShoot(p, tx, ty) {
  const ox = p.x + Math.cos(p.a) * 14, oy = p.y + Math.sin(p.a) * 14;
  const spread = Math.max(0.05, 0.17 - wanted * 0.018) / copAggr();
  fireRay(ox, oy, Math.atan2(ty - oy, tx - ox) + (Math.random() - 0.5) * 2 * spread, 750, p.swat ? 9 : 7, p);
  addP('flash', ox, oy, 0, 0, 0.05, 0.05, 9, 0, 0, p.a);
  SND.copShot(ox, oy);
}
function copAI(p, dt) {
  p.running = false;
  if (wanted === 0 || player.dead) { p.pose = null; if (p.state === 'cop') p.state = 'return'; civAI(p, dt); return; }
  const f = player.inCar || player, tx = f.x, ty = f.y, dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy);
  if (p.state !== 'cop') { if (d < 900) p.state = 'cop'; else { civAI(p, dt); return; } }
  const vis = d < 620 && los(p.x, p.y, tx, ty);
  let mx = 0, my = 0; p.pose = copsShoot() ? 'gun' : null;
  if (vis && !copsShoot()) { // 1-2 stars and the player has not fired: run them down with batons
    spotted(tx, ty);
    if (p.swing > 0) { p.swing -= dt; p.pose = 'punch'; p.punch = Math.sin(clamp(1 - p.swing / 0.25, 0, 1) * PI); } else { p.pose = null; p.punch = 0; }
    p.a += wrapA(Math.atan2(dy, dx) - p.a) * Math.min(1, dt * 8);
    const B = POLICE.baton, stop = player.inCar ? POLICE.standOff : B.reach - 6;
    if (d > stop) { mx = dx / d; my = dy / d; p.running = d > 60; }
    p.cool -= dt;
    if (!player.inCar && d < B.reach && p.cool <= 0) {
      p.cool = rand(B.cool[0], B.cool[1]); p.swing = 0.25;
      playerDamage(B.dmg); SND.punch(player.x, player.y); camKick(2);
      player.x += dx / (d || 1) * B.push; player.y += dy / (d || 1) * B.push;
    }
  } else if (vis) {
    spotted(tx, ty);
    p.a += wrapA(Math.atan2(dy, dx) - p.a) * Math.min(1, dt * 8);
    if (d > 260) { mx = dx / d; my = dy / d; p.running = d > 420; }
    else if (d < 130) { mx = -dx / d * 0.6; my = -dy / d * 0.6; }
    else { const s = p.seed > 0.5 ? 1 : -1; mx = -dy / d * s * 0.35; my = dx / d * s * 0.35; }
    p.cool -= dt;
    if (p.cool <= 0 && Math.abs(wrapA(Math.atan2(dy, dx) - p.a)) < 0.3) {
      copShoot(p, tx, ty);
      if (p.swat) { p.burst = (p.burst || 0) + 1; p.cool = p.burst >= 3 ? rand(0.8, 1.3) : 0.11; if (p.burst >= 3) p.burst = 0; }
      else p.cool = rand(0.7, 1.3) / ((1 + wanted * 0.15) * copAggr());
    }
  } else {
    const lx = lastKnown.x - p.x, ly = lastKnown.y - p.y, dd = hyp(lx, ly);
    if (dd > 30) { mx = lx / dd; my = ly / dd; p.running = true; }
    else { p.fa += rand(-2, 2) * dt; mx = Math.cos(p.fa) * 0.4; my = Math.sin(p.fa) * 0.4; }
  }
  const spd = p.running ? 125 : 72; p.vx = mx * spd; p.vy = my * spd; p.x += p.vx * dt; p.y += p.vy * dt;
  const pu = pushObj(p, 6, false);
  if (Math.abs(pu[0]) + Math.abs(pu[1]) > 0.4) { p.slide = (p.slide || 0) + dt; if (p.slide > 0.4) { p.x += -my * (p.seed > 0.5 ? 1 : -1) * 70 * dt; p.y += mx * (p.seed > 0.5 ? 1 : -1) * 70 * dt; } } else p.slide = 0;
  animPed(p, dt, !vis);
}
function copCarAI(c, dt) {
  const ai = c.ai; const f = player.inCar || player, tx = f.x, ty = f.y, d = hyp(tx - c.x, ty - c.y);
  if (player.dead) { c.thr = 0; c.brk = 1; return; }
  const vis = d < 560 && los(c.x, c.y, tx, ty); if (vis) spotted(tx, ty);
  if (!player.inCar && vis && d < 300) {
    c.thr = 0; c.brk = 1; c.steer = 0; c.braking = true;
    if (Math.abs(c.speed) < 30 && !c.deployed) deployCops(c);
    return;
  }
  if (vis && d < 480) ai.direct = true;
  else if (ai.direct && (!vis || d > 650)) { ai.direct = false; reroute(c, f); }
  c.sirMode = ai.direct ? (c.type === 'swat' ? 'hilo' : 'yelp') : 'wail';
  if (ai.direct) {
    const lead = player.inCar ? 0.45 : 0, px = tx + (player.inCar ? player.inCar.vx * lead : 0), py = ty + (player.inCar ? player.inCar.vy * lead : 0);
    const da = wrapA(Math.atan2(py - c.y, px - c.x) - c.a);
    if (Math.abs(da) > 2.2 && Math.abs(c.speed) < 120) { c.thr = -0.8; c.steer = -Math.sign(da); }
    else { c.steer = clamp(da * 2.6, -1, 1); c.thr = c.speed < (player.inCar ? 560 : 230) ? 1 : 0.2; }
    c.brk = 0; c.hb = Math.abs(da) > 0.9 && c.speed > 220; c.braking = false;
    if (copsShoot() && c.crew.length && d < 430 && vis) {
      c.shootT = (c.shootT || 0) - dt;
      if (c.shootT <= 0) { c.shootT = rand(0.35, 0.7); const sp = l2w(c, 0, c.w / 2 + 4); fireRay(sp.x, sp.y, Math.atan2(ty - sp.y, tx - sp.x) + rand(-0.12, 0.12), 600, 7, c); SND.copShot(sp.x, sp.y); }
    }
  } else { ai.target = { x: tx, y: ty }; laneAI(c, dt, true); }
}

// ---------- helicopter ----------
function spawnHeli() {
  const f = player.inCar || player, a = rand(0, TAU);
  heli = { x: f.x + Math.cos(a) * 1300, y: f.y + Math.sin(a) * 1300, vx: 0, vy: 0, a: 0, hp: 650, rot: 0, shootT: 2, orb: rand(0, TAU), dead: false, fall: 0, leave: false };
  notify('Police helicopter inbound!');
}
function updateHeli(dt) {
  if (!heli) return; const h = heli; h.rot += dt * 32;
  const f = player.inCar || player;
  if (h.dead) {
    h.fall += dt; h.a += dt * 6; h.x += h.vx * dt; h.y += h.vy * dt;
    if (Math.random() < 0.8) addP('smoke', h.x, h.y, rand(-20, 20), rand(-20, 20), 1.5, 1.5, 7, 12, 30);
    if (h.fall > 2.2) { explode(h.x, h.y, player); heli = null; heliT = 30; }
    return;
  }
  if (h.hp <= 0) { h.dead = true; h.vx *= 0.4; h.vy *= 0.4; SND.boom(h.x, h.y); notify('Helicopter down!'); return; }
  if (wanted < 5 || player.dead) h.leave = true;
  let tx, ty;
  if (h.leave) { tx = h.x + (h.x - f.x); ty = h.y + (h.y - f.y); if (hyp(h.x - f.x, h.y - f.y) > 2200) { heli = null; return; } }
  else { h.orb += dt * 0.35; tx = f.x + Math.cos(h.orb) * 230; ty = f.y + Math.sin(h.orb) * 230; }
  const dx = tx - h.x, dy = ty - h.y, d = hyp(dx, dy) || 1, sp = Math.min(260, d * 1.2);
  h.vx = lerp(h.vx, dx / d * sp, Math.min(1, dt * 1.5)); h.vy = lerp(h.vy, dy / d * sp, Math.min(1, dt * 1.5));
  h.x += h.vx * dt; h.y += h.vy * dt;
  const fa = Math.atan2(f.y - h.y, f.x - h.x); h.a += wrapA(fa - h.a) * Math.min(1, dt * 2);
  const pd = hyp(f.x - h.x, f.y - h.y);
  if (!h.leave && pd < 750) {
    spotted(f.x, f.y);
    h.shootT -= dt;
    if (h.shootT <= 0) { h.shootT = rand(0.18, 0.3); if (Math.random() < 0.75) { fireRay(h.x, h.y, fa + rand(-0.09, 0.09), 900, 6, h); SND.copShot(h.x, h.y); } }
  }
}
function drawHeliShadow() { if (!heli) return; ctx.fillStyle = 'rgba(0,0,0,.3)'; ell(ctx, heli.x + 70, heli.y + 50, 30, 16, heli.a); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.1)'; circ(ctx, heli.x + 70, heli.y + 50, 44); ctx.fill(); }
function drawHeli(cx, cy) {
  const h = heli; if (!h) return;
  const alt = h.dead ? Math.max(0, 420 - h.fall * 190) : 420, s = D_CAM / (D_CAM - alt);
  const px = cx + (h.x - cx) * s, py = cy + (h.y - cy) * s;
  if (!h.dead && !h.leave) { const f = player.inCar || player; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(SPR.spot, f.x - 70, f.y - 70, 140, 140); ctx.restore(); }
  ctx.save(); ctx.translate(px, py); ctx.rotate(h.a); ctx.scale(s, s);
  ctx.fillStyle = '#1d2430'; ctx.fillRect(-48, -2.5, 34, 5); ctx.fillRect(-52, -8, 6, 16);
  ctx.strokeStyle = 'rgba(30,30,30,.8)'; ctx.lineWidth = 2; const tr = h.rot * 1.7; line(ctx, -49 + Math.cos(tr) * 9, Math.sin(tr) * 2 + 9, -49 - Math.cos(tr) * 9, -Math.sin(tr) * 2 + 9);
  ctx.strokeStyle = '#333'; ctx.lineWidth = 2; line(ctx, -14, -14, 18, -14); line(ctx, -14, 14, 18, 14);
  ctx.fillStyle = '#b4b9c0'; ell(ctx, 0, 0, 23, 12); ctx.fill(); ctx.fillStyle = '#eef0f2'; ell(ctx, 0, 0, 22, 5.5); ctx.fill();
  ctx.fillStyle = '#1f3e8a'; ctx.fillRect(-20, -2, 30, 4);
  ctx.fillStyle = '#22313f'; ell(ctx, 11, 0, 10, 9); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.25)'; ell(ctx, 13, -3, 5, 3); ctx.fill();
  const bl = Math.floor(gameTime * 4) % 2; ctx.fillStyle = bl ? '#ff3030' : '#3060ff'; circ(ctx, -8, 0, 2.2); ctx.fill();
  ctx.fillStyle = 'rgba(25,25,25,.13)'; circ(ctx, 0, 0, 46); ctx.fill();
  ctx.strokeStyle = 'rgba(20,20,20,.75)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let k = 0; k < 4; k++) { const a = h.rot + k * PI / 2; line(ctx, 0, 0, Math.cos(a) * 46, Math.sin(a) * 46); }
  ctx.fillStyle = '#222'; circ(ctx, 0, 0, 3.5); ctx.fill();
  ctx.restore();
}

// ---------- particles & decals ----------
function updateFx(dt) {
  let w = 0; // live particles are packed to the front in place, keeping their draw order
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]; p.life -= dt;
    if (p.life <= 0) { partPool.push(p); continue; }
    parts[w++] = p;
    p.x += p.vx * dt; p.y += p.vy * dt;
    const f = p.t === 'smoke' ? 0.98 : p.t === 'shell' ? 0.9 : 0.92; p.vx *= Math.pow(f, dt * 60); p.vy *= Math.pow(f, dt * 60);
    if (p.t === 'smoke' || p.t === 'fire') p.s += (p.g || 10) * dt;
    if (p.t === 'shell' || p.t === 'debris' || p.t === 'star') p.r += dt * 14 * (hyp(p.vx, p.vy) / 100);
  }
  parts.length = w; w = 0;
  for (let i = 0; i < tracers.length; i++) { const t = tracers[i]; t.life -= dt; if (t.life <= 0) tracerPool.push(t); else tracers[w++] = t; }
  tracers.length = w;
  for (let i = floats.length - 1; i >= 0; i--) { floats[i].life -= dt; floats[i].y -= 30 * dt; if (floats[i].life <= 0) floats.splice(i, 1); }
  for (const s of skids) s.a = Math.max(0.12, s.a - dt * 0.004);
}
function drawDecals(vx0, vy0, vx1, vy1) {
  ctx.lineCap = 'round'; ctx.lineWidth = 3.5;
  for (const s of skids) { if (s.x1 < vx0 - 10 || s.x1 > vx1 + 10 || s.y1 < vy0 - 10 || s.y1 > vy1 + 10) continue; ctx.strokeStyle = `rgba(15,15,15,${s.a})`; line(ctx, s.x1, s.y1, s.x2, s.y2); }
  for (const s of scorch) { if (s.x < vx0 - 60 || s.x > vx1 + 60 || s.y < vy0 - 60 || s.y > vy1 + 60) continue; ctx.drawImage(SPR.scorch, s.x - s.r, s.y - s.r, s.r * 2, s.r * 2); }
}
function drawParts() {
  for (const t of tracers) {
    ctx.strokeStyle = t.p ? 'rgba(255,230,150,.75)' : 'rgba(255,200,120,.6)'; ctx.lineWidth = 1.3; line(ctx, t.x1, t.y1, t.x2, t.y2);
  }
  for (const p of parts) {
    const k = clamp(p.life / p.max, 0, 1);
    switch (p.t) {
      case 'smoke': ctx.fillStyle = `rgba(${p.c},${p.c},${p.c},${0.35 * k})`; circ(ctx, p.x, p.y, p.s); ctx.fill(); break;
      case 'star': ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.globalAlpha = Math.min(1, k * 2); ctx.fillStyle = '#ffe58a'; starPath(ctx, 0, 0, p.s); ctx.fill(); ctx.restore(); break;
      case 'shell': ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = '#d9a73a'; ctx.fillRect(-1.6, -0.7, 3.2, 1.4); ctx.restore(); break;
      case 'debris': ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = '#2a2622'; ctx.fillRect(-p.s, -p.s / 2, p.s * 2, p.s); ctx.restore(); break;
      case 'dust': ctx.fillStyle = `rgba(190,180,160,${0.5 * k})`; circ(ctx, p.x, p.y, p.s * (2 - k)); ctx.fill(); break;
      case 'impact': ctx.strokeStyle = `rgba(255,255,255,${k})`; ctx.lineWidth = 1.5; circ(ctx, p.x, p.y, p.s * (1.5 - k)); ctx.stroke(); break;
    }
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const p of parts) {
    const k = clamp(p.life / p.max, 0, 1);
    if (p.t === 'spark') { ctx.strokeStyle = `rgba(255,210,120,${k})`; ctx.lineWidth = 1.3; line(ctx, p.x, p.y, p.x - p.vx * 0.025, p.y - p.vy * 0.025); }
    else if (p.t === 'fire') { ctx.globalAlpha = k; ctx.drawImage(SPR.fire, p.x - p.s, p.y - p.s, p.s * 2, p.s * 2); ctx.globalAlpha = 1; }
    else if (p.t === 'flash') {
      const m = p.s / 32; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.globalAlpha = k;
      ctx.drawImage(SPR.flash, -20 * m, -32 * m, 72 * m, 64 * m); ctx.restore();
    }
  }
  ctx.restore();
  ctx.textAlign = 'center'; ctx.font = `15px ${FONT}`;
  for (const f of floats) { ctx.globalAlpha = clamp(f.life, 0, 1); ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.col; ctx.fillText(f.text, f.x, f.y); }
  ctx.globalAlpha = 1;
}
function drawPickups() {
  for (const p of pickups) {
    const b = Math.sin(gameTime * 4 + p.t) * 1.5;
    ctx.save(); ctx.translate(p.x, p.y);
    ctx.globalAlpha = 0.35 + Math.sin(gameTime * 5 + p.t) * 0.15; ctx.fillStyle = p.type === 'cash' ? '#5fe05f' : p.type === 'pkg' ? '#8ff08f' : '#f2c14e'; circ(ctx, 0, 0, p.type === 'pkg' ? 16 : 10); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(-6, -2, 13, 8);
    ctx.translate(0, b); ctx.rotate(0.3);
    if (p.type === 'cash') { ctx.fillStyle = '#2f7a2f'; ctx.fillRect(-7, -4, 14, 8); ctx.fillStyle = '#4caf50'; ctx.fillRect(-6.5, -4.5, 13, 7); ctx.fillStyle = '#d8f5d0'; ctx.font = 'bold 6px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', 0, -1); }
    else if (p.type === 'pkg') { ctx.fillStyle = '#6b4a2a'; ctx.fillRect(-8, -5.5, 16, 11); ctx.fillStyle = '#8c6a3e'; ctx.fillRect(-7.5, -5, 15, 4); ctx.fillStyle = '#d8c79a'; ctx.fillRect(-1, -5.5, 2, 11); }
    else { ctx.fillStyle = '#5a5a2a'; ctx.fillRect(-6, -4, 12, 8); ctx.fillStyle = '#d9a73a'; for (let k = -4; k <= 4; k += 2.6) ctx.fillRect(k - 0.8, -3, 1.6, 4); }
    ctx.restore();
  }
}
