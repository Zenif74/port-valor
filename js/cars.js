'use strict';
// ================= CARS: types, drawing, physics, traffic AI =================
const CT = {
  sedan: { l: 54, w: 25, max: 520, acc: 400, hp: 100, name: 'Sedan', mass: 1, sec: 'old' },
  hatch: { l: 46, w: 24, max: 470, acc: 380, hp: 85, name: 'Hatchback', mass: 0.85, sec: 'old' },
  suv: { l: 58, w: 28, max: 500, acc: 380, hp: 130, name: 'SUV', mass: 1.3, sec: 'keyless' },
  sport: { l: 54, w: 26, max: 780, acc: 660, hp: 90, name: 'Sports Car', mass: 0.95, sec: 'keyless' },
  muscle: { l: 57, w: 27, max: 660, acc: 560, hp: 110, name: 'Muscle Car', mass: 1.1, sec: 'old' },
  taxi: { l: 54, w: 25, max: 520, acc: 400, hp: 100, name: 'Taxi', mass: 1, sec: 'tracked' },
  van: { l: 64, w: 29, max: 420, acc: 310, hp: 140, name: 'Box Van', mass: 1.5, sec: 'old' },
  pickup: { l: 60, w: 27, max: 500, acc: 400, hp: 130, name: 'Pickup', mass: 1.3, sec: 'old' },
  police: { l: 56, w: 26, max: 700, acc: 600, hp: 160, name: 'Police Cruiser', mass: 1.2, sec: 'tracked' },
  swat: { l: 68, w: 31, max: 540, acc: 440, hp: 280, name: 'SWAT Truck', mass: 2, sec: 'tracked' },
};
// Security, by car type (sec above). old: opens by hand, faster with a Slim Jim. keyless: a parked one stays shut without a Key Cloner.
// tracked: starts a countdown when it is taken, and reports in to the police at zero; a Scanner finds the tracker first.
// A car with its driver in it is running, so its lock does not matter. The player's own cars and mission cars are never locked.
const SEC = { names: ['Slim Jim', 'Key Cloner', 'Scanner'], price: [150, 600, 800], chapter: [0, 2, 4], // story: the chapter that hands it over
  open: 0.42, slim: 0.21, clone: 0.9, scan: 1.2, // seconds at the door
  trackT: 25, trackStars: 2 };
function carLocked(c) { return c.T.sec === 'keyless' && c.parked && !c.driver && !c.mine && !c.mission && !player.tools[1]; }
function openTime(c) { return c.mine || c.driver || c.mission || !c.parked ? SEC.open : c.T.sec === 'keyless' ? SEC.clone : c.T.sec === 'old' && player.tools[0] ? SEC.slim : SEC.open; }
function wantsScan(c) { return c.T.sec === 'tracked' && !c.mine && !c.mission && c.trackT === null && player.tools[2]; }
function trackTick(dt) {
  const c = player.inCar; if (!c || player.seq || !(c.trackT > 0)) return; c.trackT -= dt; if (c.trackT > 0) return; c.trackT = 0;
  if (wanted < SEC.trackStars) { wanted = SEC.trackStars; heat = Math.max(heat, 4); starPulse = 1.2; SND.star(wanted); } spotted(); notify('The tracker reported this car');
}
const CARCOL = ['#c9ccd1', '#1d1f23', '#f2f2f0', '#24355a', '#8a1c1c', '#2f4a36', '#bfae8f', '#5b5f66', '#6a2a3a', '#2b5f8a', '#9a9da3', '#3a3d42', '#e8e4da', '#4a5a6a'];
const SPORTCOL = ['#d01818', '#f0c419', '#1a5fd0', '#7ad01a', '#f07818', '#111111', '#e8e8e8'];
function carColor(t) {
  if (t === 'taxi') return '#f0c419'; if (t === 'police') return '#f4f4f4'; if (t === 'swat') return '#1c1e21';
  if (t === 'sport') return pick(SPORTCOL); if (t === 'muscle') return pick(['#8a1c1c', '#1d1f23', '#24355a', '#f07818', '#2f4a36', '#e8e8e8']);
  if (t === 'van') return pick(['#f2f2f0', '#e8e4da', '#c9ccd1', '#2b5f8a', '#8a1c1c']); return pick(CARCOL);
}
const GEOM = {
  sedan: [0.42, 0.06, -0.42, -0.66], taxi: [0.42, 0.06, -0.42, -0.66], police: [0.42, 0.06, -0.42, -0.66],
  hatch: [0.38, 0.02, -0.6, -0.86], suv: [0.45, 0.14, -0.74, -0.88], sport: [0.25, -0.06, -0.38, -0.62],
  muscle: [0.18, -0.12, -0.45, -0.62], van: [0.8, 0.6, -0.97, -0.97], swat: [0.8, 0.6, -0.97, -0.97], pickup: [0.42, 0.14, -0.18, -0.26],
};
let CUID = 0;
function makeCar(type, x, y, a, opts) {
  const T = CT[type]; opts = opts || {};
  const col = opts.col || carColor(type);
  const c = { id: ++CUID, type, T, x, y, a, vx: 0, vy: 0, av: 0, spin: 0, l: T.l, w: T.w, col, hp: T.hp, steer: 0, thr: 0, brk: 0, hb: false,
    driver: null, crew: [], ai: null, player: false, parked: !!opts.parked, sleep: !!opts.parked, temp: !opts.parked, door: 0, siren: false, isCop: type === 'police' || type === 'swat',
    wreck: false, burning: false, burnT: 0, fireT: 0, braking: false, speed: 0, lat: 0, stuck: 0, skL: null, skR: null, lastHit: null, deployed: false, smokeT: 0,
    mine: false, trackT: null }; // mine: the player has had it, so it opens for them; trackT: seconds until its tracker reports, null before that starts
  c.cs = { d: shade(col, -0.5), b: col, l: shade(col, 0.28), r: shade(col, 0.1), m: shade(col, -0.22) };
  cars.push(c); return c;
}
function l2w(c, lx, ly) { const ca = Math.cos(c.a), sa = Math.sin(c.a); return { x: c.x + lx * ca - ly * sa, y: c.y + lx * sa + ly * ca }; }
function w2l(c, x, y) { const dx = x - c.x, dy = y - c.y, ca = Math.cos(c.a), sa = Math.sin(c.a); return { x: dx * ca + dy * sa, y: -dx * sa + dy * ca }; }
function seatLocal(c) { const G = GEOM[c.type], hl = c.l / 2; return { x: G[1] * hl - 2, y: -c.w * 0.21 }; }
function doorLocal(c) { const G = GEOM[c.type], hl = c.l / 2; return { x: (G[1] * hl + G[2] * hl) / 2 - 7, y: -(c.w / 2 + 13) }; }

// ---------------- drawing ----------------
function drawOccupant(L, x, y, isPlayer) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = L.topC; ell(ctx, -1, 0, 3, 5.4); ctx.fill();
  ctx.strokeStyle = L.fore; ctx.lineWidth = 2; ctx.lineCap = 'round'; line(ctx, 0, -4, 6, -2.6); line(ctx, 0, 4, 6, 2.6);
  ctx.strokeStyle = '#0d0d0d'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(7, 0, 3.6, -1.2, 1.2); ctx.stroke();
  ctx.scale(0.82, 0.82); drawHead(L, 0);
  ctx.restore();
}
function drawCar(c) {
  const L = c.l, W = c.w, hl = L / 2, hw = W / 2, T = c.type, G = GEOM[T], cs = c.cs;
  const wsF = G[0] * hl, wsB = G[1] * hl, roofB = G[2] * hl, rwB = G[3] * hl;
  ctx.save(); ctx.translate(c.x, c.y);
  ctx.save(); ctx.translate(4, 5); ctx.rotate(c.a); ctx.fillStyle = 'rgba(0,0,0,0.34)'; rr(ctx, -hl - 1, -hw - 1, L + 2, W + 2, 7); ctx.fill(); ctx.restore();
  ctx.rotate(c.a);
  // wheels
  const wx = hl - Math.max(9, L * 0.19), wl = Math.min(11.5, L * 0.21), ww = 5.4;
  ctx.fillStyle = '#0e0e0e';
  for (const sx of [1, -1]) for (const sy of [1, -1]) { ctx.save(); ctx.translate(sx * wx, sy * (hw - 1.8)); if (sx > 0) ctx.rotate(c.steer * 0.42); ctx.fillRect(-wl / 2, -ww / 2, wl, ww); ctx.restore(); }
  // body: leans against the wheels (roll sideways, pitch fore-aft), bounces on impacts and kerbs
  const ro = c.roll || 0, pi = c.pitch || 0, bo = 1 + (c.bob || 0);
  ctx.translate(-pi * 0.6, ro * 0.6); if (bo !== 1) ctx.scale(bo, bo);
  if (Q.fancy) { const g = ctx.createLinearGradient(0, -hw, 0, hw); g.addColorStop(0, cs.d); g.addColorStop(0.18, cs.m); g.addColorStop(0.5, cs.l); g.addColorStop(0.82, cs.m); g.addColorStop(1, cs.d); ctx.fillStyle = g; }
  else ctx.fillStyle = cs.m;
  rr(ctx, -hl, -hw, L, W, (T === 'van' || T === 'swat') ? 4 : 6.5); ctx.fill();
  if (!Q.fancy) { ctx.fillStyle = cs.l; ctx.fillRect(-hl + 3, -hw * 0.36, L - 6, hw * 0.72); }
  if (T === 'police') { ctx.save(); rr(ctx, -hl, -hw, L, W, 6.5); ctx.clip(); ctx.fillStyle = '#16181c'; ctx.fillRect(wsF + 1, -hw, hl, W); ctx.fillRect(-hl, -hw, hl + rwB - 1, W); ctx.restore(); }
  ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 0.8; rr(ctx, -hl, -hw, L, W, (T === 'van' || T === 'swat') ? 4 : 6.5); ctx.stroke();
  // stripes
  if (T === 'sport' || T === 'muscle') { ctx.fillStyle = c.col === '#e8e8e8' || c.col === '#f0c419' ? 'rgba(20,20,20,.8)' : 'rgba(245,245,245,.85)'; ctx.fillRect(-hl + 1, -3.4, L - 2, 2.2); ctx.fillRect(-hl + 1, 1.2, L - 2, 2.2); }
  // hood lines
  ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 0.7;
  if (T !== 'van' && T !== 'swat') { line(ctx, wsF + 1, -hw * 0.38, hl - 4, -hw * 0.3); line(ctx, wsF + 1, hw * 0.38, hl - 4, hw * 0.3); }
  if (T === 'muscle') { ctx.fillStyle = '#1a1a1a'; rr(ctx, hl * 0.45, -3.5, 10, 7, 2); ctx.fill(); }
  // cabin interior (the cabin and roof lean further than the body)
  if (ro || pi) ctx.translate(-pi * 0.4, ro * 0.4);
  ctx.fillStyle = '#16181b'; ctx.fillRect(rwB, -hw + 2.2, wsF - rwB, W - 4.4);
  // occupants
  const st = seatLocal(c);
  if (c.player && player.inCar === c) drawOccupant(player.look, st.x, st.y, true);
  else if (c.driver) drawOccupant(c.driver.look, st.x, st.y);
  if (c.crew.length) drawOccupant(c.crew[0], st.x, -st.y);
  // windshield
  const gg = ctx.createLinearGradient(wsF, 0, wsB, 0); gg.addColorStop(0, 'rgba(25,40,55,.78)'); gg.addColorStop(1, 'rgba(90,120,145,.55)');
  ctx.fillStyle = c.wreck ? '#111' : gg; ctx.beginPath(); ctx.moveTo(wsF, -hw + 4.2); ctx.lineTo(wsF, hw - 4.2); ctx.lineTo(wsB, hw - 2.4); ctx.lineTo(wsB, -hw + 2.4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.moveTo(wsF - 1, -hw + 5); ctx.lineTo(wsF - 3, -hw + 9); ctx.lineTo(wsB + 2, -hw + 6); ctx.lineTo(wsB + 1, -hw + 3); ctx.closePath(); ctx.fill();
  // roof
  ctx.globalAlpha = 0.9; ctx.fillStyle = T === 'police' ? '#f4f4f4' : cs.r; rr(ctx, roofB, -hw + 2.6, wsB - roofB, W - 5.2, 3); ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255,255,255,.12)'; rr(ctx, roofB + 2, -hw + 4, wsB - roofB - 4, W * 0.28, 2); ctx.fill();
  // side windows
  ctx.fillStyle = 'rgba(40,58,72,.85)'; ctx.fillRect(roofB, -hw + 0.8, wsB - roofB, 1.8); ctx.fillRect(roofB, hw - 2.6, wsB - roofB, 1.8);
  // rear window
  if (rwB < roofB - 1) { ctx.fillStyle = c.wreck ? '#111' : 'rgba(35,52,66,.85)'; ctx.beginPath(); ctx.moveTo(roofB, -hw + 2.6); ctx.lineTo(roofB, hw - 2.6); ctx.lineTo(rwB, hw - 4.2); ctx.lineTo(rwB, -hw + 4.2); ctx.closePath(); ctx.fill(); }
  // type extras
  if (T === 'van' || T === 'swat') { ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 0.8; for (let k = roofB + 6; k < wsB - 2; k += 6) line(ctx, k, -hw + 3, k, hw - 3); }
  if (T === 'swat') { ctx.fillStyle = '#e8e8e8'; ctx.font = 'bold 8px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('SWAT', -6, 0.5); }
  if (T === 'pickup') { ctx.fillStyle = '#262626'; ctx.fillRect(-hl + 2.5, -hw + 3, -hl * 0.3 + hl - 2.5, W - 6); ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1; for (let k = -hl + 6; k < -hl * 0.3; k += 5) line(ctx, k, -hw + 3, k, hw - 3); }
  if (T === 'sport') { ctx.fillStyle = '#121212'; ctx.fillRect(-hl - 1, -hw + 1.5, 3, W - 3); ctx.strokeStyle = 'rgba(0,0,0,.4)'; for (let k = rwB + 3; k < roofB - 1; k += 3) line(ctx, k, -hw * 0.5, k, hw * 0.5); }
  if (T === 'taxi') { ctx.fillStyle = '#fff6c0'; rr(ctx, (roofB + wsB) / 2 - 3, -5.5, 6, 11, 1.5); ctx.fill(); ctx.strokeStyle = '#333'; ctx.lineWidth = 0.6; ctx.stroke(); ctx.fillStyle = '#111'; for (let k = -hl + 6; k < hl - 6; k += 4) { ctx.fillRect(k, -hw + 0.1, 2, 0.9); ctx.fillRect(k, hw - 1, 2, 0.9); } }
  if (c.isCop) {
    const bx = T === 'swat' ? wsB - 4 : (roofB + wsB) / 2;
    ctx.fillStyle = '#222'; rr(ctx, bx - 2.6, -hw + 3, 5.2, W - 6, 1.5); ctx.fill();
    const on = c.siren && !c.wreck, ph = Math.floor(gameTime * 8) % 2;
    ctx.fillStyle = on && ph ? '#ff2a2a' : '#7a1515'; ctx.fillRect(bx - 2, -hw + 3.6, 4, hw - 4);
    ctx.fillStyle = on && !ph ? '#2a6aff' : '#15307a'; ctx.fillRect(bx - 2, 0.4, 4, hw - 4);
    if (T === 'police') { ctx.fillStyle = '#16181c'; ctx.fillRect(hl - 1, -hw + 4, 2.4, W - 8); }
  }
  // lights
  ctx.fillStyle = c.wreck ? '#333' : '#f4f1d8'; rr(ctx, hl - 3.4, -hw + 2.4, 3, 5.5, 1); ctx.fill(); rr(ctx, hl - 3.4, hw - 7.9, 3, 5.5, 1); ctx.fill();
  ctx.fillStyle = c.braking && !c.wreck ? '#ff2a2a' : '#9a1414'; rr(ctx, -hl + 0.4, -hw + 2, 2.6, 5, 1); ctx.fill(); rr(ctx, -hl + 0.4, hw - 7, 2.6, 5, 1); ctx.fill();
  // mirrors
  ctx.fillStyle = cs.d; ell(ctx, wsF - 2, -hw - 1.2, 2, 1.3); ctx.fill(); ell(ctx, wsF - 2, hw + 1.2, 2, 1.3); ctx.fill();
  // damage
  if (!c.wreck && c.hp < c.T.hp * 0.55) { ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 0.8; line(ctx, hl - 6, -4, hl - 12, 2); line(ctx, hl - 9, 3, hl - 4, 6); line(ctx, -hl + 4, -6, -hl + 10, -2); }
  if (c.wreck) { ctx.fillStyle = 'rgba(18,16,14,.82)'; rr(ctx, -hl, -hw, L, W, 6); ctx.fill(); ctx.fillStyle = 'rgba(80,40,20,.4)'; ell(ctx, hl * 0.4, 0, hl * 0.4, hw * 0.6); ctx.fill(); }
  // driver door
  if (c.door > 0.01) {
    const dF = Math.min(wsF - 3, wsB + 10), dB = Math.max(roofB + 2, dF - 20), dl = dF - dB;
    ctx.fillStyle = '#2a2420'; ctx.fillRect(dB, -hw, dl, 5);
    ctx.save(); ctx.translate(dF, -hw); ctx.rotate(c.door * 1.15);
    ctx.fillStyle = cs.b; rr(ctx, -dl, -2.8, dl, 2.8, 1); ctx.fill(); ctx.strokeStyle = cs.d; ctx.lineWidth = 0.6; ctx.stroke();
    ctx.fillStyle = 'rgba(80,110,130,.85)'; ctx.fillRect(-dl + 2, -2.4, dl * 0.6, 1.2);
    ctx.restore();
  }
  ctx.restore();
  // glow
  if (c.isCop && c.siren && !c.wreck) {
    const ph = Math.floor(gameTime * 8) % 2; ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(ph ? SPR.red : SPR.blue, c.x - 55, c.y - 55, 110, 110); ctx.restore();
  }
  if (c.braking && !c.wreck && Math.abs(c.speed) > 5) {
    const p = l2w(c, -hl - 2, 0); ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(SPR.brake, p.x - 16, p.y - 16, 32, 32); ctx.restore();
  }
}

// ---------------- physics ----------------
// ---- HANDLING: every car-physics tuning value, split player / AI (D1, D8). carPhys reads the set for the car it moves. ----
// Units: world units (about 1 unit = 4 cm), seconds. Values marked "per s" are rates applied as x -= x*rate*dt.
const HANDLING_BASE = {
  revAcc: 1000,        // accel when throttle opposes motion (reversing into forward, braking by throttle), units/s^2
  revFrac: 0.6,        // reverse accel as a fraction of the type's acc
  revMax: 0.3,         // reverse top speed as a fraction of the type's max
  brake: 950,          // brake decel at full brake, units/s^2
  dragIdle: 0.7,       // forward drag with no throttle, per s
  dragCoast: 0.3,      // forward drag for a bailed-out car (keeps rolling), per s
  dragThr: 0.2,        // forward drag with throttle held, per s
  hbGrip: 1.6,         // lateral grip with the handbrake on, per s
  hbDrag: 0.9,         // extra forward drag with the handbrake on, per s
  hbYaw: 1.45,         // yaw-rate multiplier with the handbrake on
  yawDiv: 27,          // turning circle: yaw rate = steer * sMax * fwd / yawDiv (rad/s)
  avResp: 10,          // how fast yaw rate follows its target, per s
  spinDecay: 3,        // collision spin decay, per s
  wallBounce: 1.3,     // 1 + restitution: share of the normal speed removed at a wall
  wallSpin: 0.012,     // spin from an off-centre wall hit
  carBounce: 1.3,      // 1 + restitution for car-car impulses
  carSpin: 0.004,      // spin from an off-centre car hit
  skidLat: 75,         // lateral slip that leaves skid marks, units/s
  skidHb: 120,         // handbrake skid above this forward speed
  skidBrk: 260,        // hard-brake skid above this speed (brake > 0.6)
  skidRev: 250,        // throttle-reverse skid above this forward speed
};
const HANDLING = {
  // the player's car (pass 2, D1): weighty arcade. v2 = the pass-2 model below; AI stays on the original model.
  player: Object.assign({}, HANDLING_BASE, {
    v2: true,
    // acceleration: acc = thr * T.acc * launch * (1 - (fwd / (T.max * topMul)) ^ accPow); strong pull off the line, long taper
    launch: 0.7, topMul: 0.98, accPow: 1.25,
    brake: 680,        // weaker than the AI's 950: about 0.75 s from top speed to a stop
    dragThr: 0.05,     // drag with throttle held, per s (low, so the car really reaches its top speed)
    dragIdle: 0.3,     // engine braking off throttle, per s
    roll: 22,          // rolling resistance off throttle, units/s^2
    // turning: yaw rate limit = min(|fwd| / rMin, latAcc / |fwd|, wCap) rad/s, scaled by steer
    rMin: 46,          // tightest turning radius at low speed, units (a car is ~54 long)
    latAcc: 620,       // cornering limit, units/s^2: caps yaw rate at speed so the car cannot pivot on the spot
    wCap: 3.6,         // absolute yaw rate cap, rad/s
    avResp: 8,         // yaw rate follow speed, per s, divided by sqrt(mass): heavy cars turn in slower
    grip: 9,           // lateral grip, per s ...
    gripCap: 950,      // ... but at most this many units/s^2: big slides take time to catch (tyre saturation)
    // handbrake: rear lets go, the car rotates harder, grip comes back over gripBack seconds after release
    hbGrip: 1.4, hbYaw: 1.5, hbWCap: 4.2, hbDrag: 0.8, gripBack: 0.65,
    // collisions: restitution / sqrt(mass), plus a scrape that bleeds speed along the wall
    wallBounce: 1.18, wallScrape: 1 / 1400, carBounce: 1.2,
    // input (main.js / steerInput): steer moves toward the stick at a fixed rate, slower at speed, recentres faster
    steerIn: 5.5,      // steer units per s toward a held direction at rest
    steerSlow: 650,    // steerIn is scaled by (0.45 + 0.55 / (1 + |fwd| / steerSlow))
    steerOut: 7,       // steer units per s back to centre or through centre
    steerMax: 0.78, steerFall: 700, // only used by the original (non-v2) model
  }),
  // traffic, cops and mission cars: lane AI was tuned against these, keep them stable
  ai: Object.assign({}, HANDLING_BASE, {
    grip: 14,
    steerMax: 0.85,
    steerFall: 0,      // 0 = no speed falloff
  }),
};
// body motion drawn by drawCar (pass 2, Phase 2): offsets in world units, rates per s. Visual only.
HANDLING.body = {
  roll: 1 / 420,      // sideways lean per unit/s^2 of cornering (speed * yaw rate) ...
  rollMax: 1.7,       // ... capped here; the cabin and roof lean 1.6x as far as the body
  pitch: 1 / 520,     // nose lift under acceleration, dip under braking, per unit/s^2 ...
  pitchMax: 1.5,
  follow: 9,          // roll and pitch follow their targets this fast
  bobK: 160, bobD: 9, // impact and curb bounce spring stiffness and damping
  bobMax: 0.12,       // bounce shown as a scale change of up to 12%
  curb: 0.035,        // bounce kick for running a kerb at speed (per 100 units/s)
};
// skid, smoke and tyre sound share one slip amount (0..1), pass-2 model only
HANDLING.player.skidSpan = 200; // lateral slip from skidLat to skidLat + span maps to 0..1
HANDLING.player.spinV = 95;     // launch wheelspin below this speed at full throttle
// on foot (main.js): speeds in units/s, rates per s
HANDLING.foot = {
  walk: 96, sprint: 168, aimWalk: 88, // aiming (RMB, firing, or the touch aim stick) slows you to aimWalk and stops sprinting
  accel: 10,          // velocity follows the stick this fast when speeding up ...
  decel: 18,          // ... and this fast when slowing or stopping (quick stop, no ice)
  turn: 11,           // facing eases toward the walking direction when not aiming
  aimHold: 0.4,       // after a shot or punch, keep facing the aim point this long
};
const hset = c => (c.player ? HANDLING.player : HANDLING.ai);
// the player's steering input: rate-limited toward ts (-1..1); the original model used an exponential lerp
function steerInput(c, ts, dt) {
  const H = HANDLING.player;
  if (!H.v2) { c.steer = lerp(c.steer, ts, Math.min(1, dt * (ts ? H.steerIn : H.steerOut))); return; }
  const toward = ts !== 0 && (c.steer === 0 || Math.sign(ts) === Math.sign(c.steer)) && Math.abs(ts) > Math.abs(c.steer);
  const rate = toward ? H.steerIn * (0.45 + 0.55 / (1 + Math.abs(c.speed) / H.steerSlow)) : H.steerOut;
  c.steer += clamp(ts - c.steer, -rate * dt, rate * dt);
}
function carPhys(c, dt) {
  const T = c.T, H = hset(c); let fx = Math.cos(c.a), fy = Math.sin(c.a);
  let fwd = c.vx * fx + c.vy * fy, lat = c.vx * -fy + c.vy * fx;
  if (c.wreck) { c.thr = 0; c.steer = 0; c.brk = 0.7; }
  let acc = 0;
  if (H.v2) { // ---- pass-2 player model ----
    const vt = T.max * H.topMul, ms = Math.sqrt(T.mass || 1);
    if (c.thr > 0) acc = fwd < -10 ? H.revAcc * c.thr : c.thr * T.acc * H.launch * Math.max(0, 1 - Math.pow(Math.max(0, fwd) / vt, H.accPow));
    else if (c.thr < 0) { if (fwd > 10) acc = c.thr * H.revAcc; else acc = c.thr * T.acc * H.revFrac * (1 - Math.max(0, -fwd) / (T.max * H.revMax)); }
    fwd += acc * dt;
    if (c.brk > 0) { const d = Math.min(Math.abs(fwd), H.brake * c.brk * dt); fwd -= Math.sign(fwd) * d; }
    if (c.thr === 0) { fwd -= fwd * (c.coast ? H.dragCoast : H.dragIdle) * dt; if (!c.coast) fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), H.roll * dt); }
    else fwd -= fwd * H.dragThr * dt;
    // lateral: handbrake drops grip; after release grip returns over gripBack s; normal grip saturates at gripCap
    if (c.hb) c.hbT = 0; else c.hbT = (c.hbT === undefined ? 9 : c.hbT + dt);
    const back = clamp(c.hbT / H.gripBack, 0, 1), g = c.hb ? H.hbGrip : lerp(H.hbGrip, H.grip, back);
    const dl = Math.min(Math.abs(lat) * Math.min(1, g * dt), H.gripCap * dt * (c.hb ? 1 : 0.35 + 0.65 * back));
    lat -= Math.sign(lat) * dl;
    if (c.hb) fwd -= fwd * H.hbDrag * dt;
    const v = Math.abs(fwd);
    const wMax = c.hb ? Math.min(v / H.rMin * H.hbYaw, H.hbWCap) : Math.min(v / H.rMin, H.latAcc / Math.max(1, v), H.wCap);
    const tAV = c.steer * wMax * Math.sign(fwd);
    c.av = lerp(c.av, tAV, Math.min(1, H.avResp / ms * dt));
    // velocity stays in the world frame while the body turns: slip comes from rotating the heading under it
    c.vx = fx * fwd - fy * lat; c.vy = fy * fwd + fx * lat;
    c.a += (c.av + c.spin) * dt; c.spin *= Math.max(0, 1 - H.spinDecay * dt);
    fx = Math.cos(c.a); fy = Math.sin(c.a);
    c.x += c.vx * dt; c.y += c.vy * dt; c.speed = c.vx * fx + c.vy * fy; c.lat = c.vx * -fy + c.vy * fx;
    fwd = c.speed; lat = c.lat;
  } else { // ---- original model (AI traffic, cops, mission cars) ----
    if (c.thr > 0) acc = fwd < -10 ? H.revAcc * c.thr : c.thr * T.acc * (1 - Math.max(0, fwd) / T.max);
    else if (c.thr < 0) { if (fwd > 10) acc = c.thr * H.revAcc; else acc = c.thr * T.acc * H.revFrac * (1 - Math.max(0, -fwd) / (T.max * H.revMax)); }
    fwd += acc * dt;
    if (c.brk > 0) { const d = Math.min(Math.abs(fwd), H.brake * c.brk * dt); fwd -= Math.sign(fwd) * d; }
    fwd -= fwd * (c.thr === 0 ? (c.coast ? H.dragCoast : H.dragIdle) : H.dragThr) * dt; // a bailed-out car (coast) keeps more of its momentum
    const grip = c.hb ? H.hbGrip : H.grip;
    lat -= lat * Math.min(1, grip * dt);
    if (c.hb) fwd -= fwd * H.hbDrag * dt;
    const sMax = H.steerFall ? H.steerMax / (1 + Math.abs(fwd) / H.steerFall) : H.steerMax;
    const tAV = c.steer * sMax * fwd / H.yawDiv * (c.hb ? H.hbYaw : 1);
    c.av = lerp(c.av, tAV, Math.min(1, H.avResp * dt));
    c.a += (c.av + c.spin) * dt; c.spin *= Math.max(0, 1 - H.spinDecay * dt);
    fx = Math.cos(c.a); fy = Math.sin(c.a);
    c.vx = fx * fwd - fy * lat; c.vy = fy * fwd + fx * lat;
    c.x += c.vx * dt; c.y += c.vy * dt; c.speed = fwd; c.lat = lat;
  }
  // skid marks, smoke and (for the player) tyre sound all read one slip amount
  const sl = c.wreck ? 0 : slipAmt(c, H, fwd, lat); c.slip = sl;
  const sk = sl > 0.2;
  bodyMotion(c, fwd, dt);
  const rl = l2w(c, -c.l * 0.32, -c.w / 2 + 3), rrp = l2w(c, -c.l * 0.32, c.w / 2 - 3);
  if (sk) {
    if (c.skL) { addSkid(c.skL.x, c.skL.y, rl.x, rl.y); addSkid(c.skR.x, c.skR.y, rrp.x, rrp.y); }
    c.skL = rl; c.skR = rrp;
    if (Math.random() < 0.3 * (H.v2 ? Math.min(1, sl * 1.3) : 1)) addP('smoke', rl.x, rl.y, rand(-10, 10), rand(-10, 10), 0.8, 0.8, 4, 18, 200);
  } else { c.skL = null; c.skR = null; }
}
function slipAmt(c, H, fwd, lat) {
  const s = Math.abs(fwd);
  if (!H.v2) return (Math.abs(lat) > H.skidLat || (c.hb && s > H.skidHb) || (c.brk > 0.6 && s > H.skidBrk) || (c.thr < 0 && fwd > H.skidRev)) ? 1 : 0;
  let k = clamp((Math.abs(lat) - H.skidLat) / H.skidSpan, 0, 1);
  if (c.hb && s > H.skidHb) k = Math.max(k, 0.45 + 0.4 * Math.min(1, s / 500));
  if (c.brk > 0.6 && s > H.skidBrk) k = Math.max(k, 0.35 + 0.3 * Math.min(1, (s - H.skidBrk) / 300));
  if (c.thr < 0 && fwd > H.skidRev) k = Math.max(k, 0.5);
  if (c.thr > 0.9 && fwd >= 0 && s < H.spinV) k = Math.max(k, 0.55 * (1 - s / H.spinV)); // launch wheelspin
  return k;
}
// roll, pitch and bounce for drawCar: driven by the same accelerations the physics produced
function bodyMotion(c, fwd, dt) {
  const B = HANDLING.body, pv = c.pvFwd === undefined ? fwd : c.pvFwd; c.pvFwd = fwd;
  if (c.sleep || (c.parked && !c.player && Math.abs(fwd) < 1 && !c.bobV)) return;
  const along = dt > 0 ? (fwd - pv) / dt : 0, side = fwd * ((c.av || 0) + (c.spin || 0));
  const k = Math.min(1, B.follow * dt);
  c.roll = lerp(c.roll || 0, clamp(side * B.roll, -B.rollMax, B.rollMax), k);
  c.pitch = lerp(c.pitch || 0, clamp(along * B.pitch, -B.pitchMax, B.pitchMax), k);
  if (c.bob || c.bobV) { c.bobV = (c.bobV || 0) + (-B.bobK * (c.bob || 0) - B.bobD * c.bobV) * dt; c.bob = clamp((c.bob || 0) + c.bobV * dt, -B.bobMax, B.bobMax); if (Math.abs(c.bob) < 0.002 && Math.abs(c.bobV) < 0.02) { c.bob = 0; c.bobV = 0; } }
  // kerbs: crossing between road and sidewalk at speed gives a small bounce
  if (Math.abs(fwd) > 90) { const z = kerbZone(c.x, c.y); if (c.zone !== undefined && z !== c.zone) { c.bobV = (c.bobV || 0) + B.curb * Math.abs(fwd) / 100 * (c.player ? 1 : 0.6); if (c.player) SND.kerb(c.x, c.y, Math.abs(fwd)); } c.zone = z; }
}
function bump(c, v) { c.bobV = (c.bobV || 0) + Math.min(1.6, v / 260); }
function carCircles(c) {
  const r = c.w / 2, off = c.l / 2 - r, fx = Math.cos(c.a), fy = Math.sin(c.a);
  return [[c.x + fx * off, c.y + fy * off, 1], [c.x, c.y, 0], [c.x - fx * off, c.y - fy * off, -1]];
}
function carWorld(c) {
  const r = c.w / 2; const circles = carCircles(c);
  for (const k of circles) {
    const p = worldPush(k[0], k[1], r);
    const m = hyp(p[0], p[1]);
    if (m > 0.01) {
      c.x += p[0]; c.y += p[1]; for (const q of circles) { q[0] += p[0]; q[1] += p[1]; }
      const nx = p[0] / m, ny = p[1] / m, vn = c.vx * nx + c.vy * ny;
      if (vn < 0) {
        const H = hset(c), wb = H.v2 ? 1 + (H.wallBounce - 1) / Math.sqrt(c.T.mass || 1) : H.wallBounce; c.vx -= vn * nx * wb; c.vy -= vn * ny * wb;
        if (H.v2) { const k = 1 - Math.min(0.3, -vn * H.wallScrape); c.vx *= k; c.vy *= k; }
        const fx = Math.cos(c.a), fy = Math.sin(c.a);
        c.spin += k[2] * (fx * ny - fy * nx) * (-vn) * H.wallSpin;
        carImpact(c, -vn, k[0] - nx * r, k[1] - ny * r);
        const vt = Math.abs(c.vx * -ny + c.vy * nx); if (vt > 140 && -vn < 160) SND.scrape(k[0] - nx * r, k[1] - ny * r, vt); /* sliding along the wall (Phase 6) */
      }
    }
  }
}
function carImpact(c, v, x, y) {
  if (v > 40) bump(c, v);
  if (v > 70) {
    damageCar(c, (v - 70) * 0.09, null);
    for (let i = 0; i < Math.min(12, v / 25); i++) addP('spark', x, y, rand(-200, 200), rand(-200, 200), rand(0.15, 0.4), 0.4);
    if (v > 120) { SND.crash(v, x, y); if (c.player) camKick(Math.min(12, v / 40)); }
    if (c.ai && c.driver && v > 140) c.ai.panic = Math.max(c.ai.panic || 0, 3);
  }
}
function carCar() {
  const A = activeCars;
  for (let i = 0; i < A.length; i++) {
    const a = A[i];
    for (let j = i + 1; j < A.length; j++) {
      const b = A[j];
      if (Math.abs(a.x - b.x) > 75 || Math.abs(a.y - b.y) > 75) continue;
      if (a.sleep && b.sleep) continue;
      const ca = carCircles(a), cb = carCircles(b), ra = a.w / 2, rb = b.w / 2;
      let done = false;
      for (const p of ca) { for (const q of cb) {
        const dx = p[0] - q[0], dy = p[1] - q[1], d = hyp(dx, dy), m = ra + rb;
        if (d < m && d > 0.01) {
          const nx = dx / d, ny = dy / d, pen = m - d, ma = a.T.mass * (a.parked && !a.player ? 1.4 : 1), mb = b.T.mass * (b.parked && !b.player ? 1.4 : 1), tm = ma + mb;
          a.x += nx * pen * mb / tm; a.y += ny * pen * mb / tm; b.x -= nx * pen * ma / tm; b.y -= ny * pen * ma / tm;
          const vrel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (vrel < 0) {
            const HA = hset(a), HB = hset(b), jm = -((HA.carBounce + HB.carBounce) / 2) * vrel / (1 / ma + 1 / mb);
            a.vx += jm / ma * nx; a.vy += jm / ma * ny; b.vx -= jm / mb * nx; b.vy -= jm / mb * ny;
            a.spin += p[2] * HA.carSpin * vrel; b.spin -= q[2] * HB.carSpin * vrel;
            const cx = (p[0] + q[0]) / 2, cy = (p[1] + q[1]) / 2;
            carImpact(a, -vrel * 0.8, cx, cy); carImpact(b, -vrel * 0.8, cx, cy);
            if (a.player || b.player) { const o = a.player ? b : a; o.lastHit = player; if (o.ai && o.driver) { o.ai.panic = 6; if (!o.driver.isCop && !(o.ai.honkT > 0)) { o.ai.honkT = DRV.honkCool; if (Math.random() < 0.75) SND.horn(o.x, o.y, o); } } }
          }
          a.sleep = false; b.sleep = false; done = true; break;
        }
      } if (done) break; }
    }
  }
}
function carPeds() {
  for (const c of activeCars) {
    const sp = hyp(c.vx, c.vy); const ca = Math.cos(c.a), sa = Math.sin(c.a);
    // dodge: peds jump away from a speeding player car
    for (const p of pedsAll) {
      if (p.dead || p.state === 'dragged') continue;
      if (p === player && (player.inCar || player.seq)) continue;
      if (p.npc && !c.player) continue;
      const dx = p.x - c.x, dy = p.y - c.y; if (Math.abs(dx) > 120 || Math.abs(dy) > 120) continue;
      const lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca, hx = c.l / 2 + 5, hy = c.w / 2 + 5;
      if (c.player && p !== player && sp > 180 && lx > 0 && lx < 110 && Math.abs(ly) < 20 && !p.isCop && p.state !== 'ragdoll' && !p.dodged) {
        p.dodged = true; if (Math.random() < 0.55) { const s = ly >= 0 ? 1 : -1; p.state = 'ragdoll'; p.vx = -sa * s * 170; p.vy = ca * s * 170; p.spinV = rand(-4, 4); p.timer = 0.5; continue; }
      }
      if (Math.abs(lx) < hx && Math.abs(ly) < hy) {
        const px = hx - Math.abs(lx), py = hy - Math.abs(ly); let nx, ny, push;
        if (px < py) { nx = Math.sign(lx) * ca; ny = Math.sign(lx) * sa; push = px; } else { const s = Math.sign(ly) || 1; nx = -s * sa; ny = s * ca; push = py; }
        const vt = c.vx * nx + c.vy * ny;
        if (vt > 110 && p.state !== 'ragdoll' && !p.npc) hitPedByCar(p, c, vt);
        else { p.x += nx * push; p.y += ny * push; }
      }
    }
  }
}
function hitPedByCar(p, c, v) {
  SND.thud(p.x, p.y);
  if (p === player) { playerDamage(v * 0.12); player.vx += c.vx * 0.6; player.vy += c.vy * 0.6; return; }
  const downed = !!DOWNED[p.state]; p.hp -= v * 0.5; p.state = 'ragdoll'; p.vx = c.vx * 0.85 + rand(-50, 50); p.vy = c.vy * 0.85 + rand(-50, 50); p.spinV = rand(-12, 12); p.timer = rand(1.2, 2);
  puff(p.x, p.y, c.vx / (hyp(c.vx, c.vy) || 1), c.vy / (hyp(c.vx, c.vy) || 1), 8);
  c.vx *= 0.93; c.vy *= 0.93; damageCar(c, 2, null);
  if (p.hp <= 0) killPed(p, c.player ? player : null, 0, 0, 0, downed);
  else if (c.player) { profHit(p, 'reckless'); if (p.isCop) crime('assault'); }
  alertPeds(p.x, p.y, 260, false, 'car');
}

// ---------------- lane-following AI ----------------
function rightOf(d) { return { x: -d.y, y: d.x }; }
function chooseDir(ni, nj, dir, target) {
  const opts = [];
  for (const k of [0, 1, 3]) { const nd = (dir + k) % 4, D = DIRS[nd]; if (nodeValid(ni + D.x, nj + D.y)) opts.push(nd); }
  if (!opts.length) return (dir + 2) % 4;
  if (target) {
    let best = opts[0], bd = 1e12;
    for (const nd of opts) { const D = DIRS[nd]; const x = XS[ni + D.x], y = YS[nj + D.y]; const d = hyp(x - target.x, y - target.y) + (nd === dir ? -40 : 0); if (d < bd) { bd = d; best = nd; } }
    return best;
  }
  const w = opts.map(nd => nd === dir ? 3 : 1); let s = w.reduce((a, b) => a + b, 0), r = Math.random() * s;
  for (let i = 0; i < opts.length; i++) { r -= w[i]; if (r <= 0) return opts[i]; } return opts[0];
}
function planNext(c) {
  const ai = c.ai, d = DIRS[ai.dir], ni = ai.ni + d.x, nj = ai.nj + d.y;
  if (!nodeValid(ni, nj)) { ai.dir = (ai.dir + 2) % 4; return; }
  const Bx = XS[ni], By = YS[nj];
  const nd = chooseDir(ni, nj, ai.dir, ai.target), d2 = DIRS[nd], o = rightOf(d), o2 = rightOf(d2);
  const E = { x: Bx - d.x * 70 + o.x * LANE, y: By - d.y * 70 + o.y * LANE };
  const X = { x: Bx + d2.x * 70 + o2.x * LANE, y: By + d2.y * 70 + o2.y * LANE };
  const turn = nd !== ai.dir;
  const C = turn ? { x: Bx + (o.x + o2.x) * LANE, y: By + (o.y + o2.y) * LANE } : { x: (E.x + X.x) / 2, y: (E.y + X.y) / 2 };
  ai.wp.push({ x: E.x, y: E.y, turn });
  for (const t of [0.33, 0.66]) { const u = 1 - t; ai.wp.push({ x: u * u * E.x + 2 * u * t * C.x + t * t * X.x, y: u * u * E.y + 2 * u * t * C.y + t * t * X.y, turn }); }
  ai.wp.push({ x: X.x, y: X.y });
  if (lit(ni, nj)) ai.lights.push({ vert: d.x === 0, sx: Bx - d.x * (HR + 26), sy: By - d.y * (HR + 26), dx: d.x, dy: d.y });
  ai.ni = ni; ai.nj = nj; ai.dir = nd;
}
let scanHit = null; // what the last scanAhead found nearest (a car or a ped), for the unstick rules
function scanAhead(c, look) {
  const fx = Math.cos(c.a), fy = Math.sin(c.a); let best = look; scanHit = null;
  for (const o of activeCars) {
    if (o === c) continue; const dx = o.x - c.x, dy = o.y - c.y; if (Math.abs(dx) > look + 40 || Math.abs(dy) > look + 40) continue;
    const f = dx * fx + dy * fy; if (f <= 0) continue; const l = Math.abs(-dx * fy + dy * fx);
    const rel = Math.abs(Math.sin(o.a - c.a)), ext = o.l / 2 * (1 - rel) + o.w / 2 * rel;
    if (l < (c.w + o.w) / 2 + 3 + rel * 6 && f - ext < best) { best = f - ext; scanHit = o; }
  }
  for (const p of pedsAll) {
    if (p.dead || p.state === 'dragged' || (p === player && player.inCar)) continue;
    const dx = p.x - c.x, dy = p.y - c.y; if (Math.abs(dx) > look + 20 || Math.abs(dy) > look + 20) continue;
    const f = dx * fx + dy * fy; if (f <= 0) continue; const l = Math.abs(-dx * fy + dy * fx);
    if (l < c.w / 2 + 9 && f - 8 < best) { best = f - 8; scanHit = p; }
  }
  return best;
}
// civilian driver behaviour (pass 2, Phase 3b). Times in s, distances in world units.
const DRV = {
  stuckT: 3.0,        // blocked and stopped this long (not at a red light) before trying to get out ...
  revT: 0.9,          // ... by reversing this long with the wheel turned ...
  roundT: 2.2,        // ... then driving round on the left for this long; after two failed tries, the old ghost pass
  roundMax: 3,        // the go-round is extended (up to this many extra seconds) while the obstacle is not yet behind
  roundOff: 48,       // how far left of the lane line the go-round aims (2 x LANE: the middle of the oncoming lane)
  yieldR: 320,        // a siren this close behind makes traffic pull right and slow
  yieldOff: 13, yieldSpd: 45,
  panicSwerve: 0.9,   // panicking drivers go round an obstacle instead of waiting for it
  honkCool: 3,        // seconds between angry honks from one driver
};
function laneAI(c, dt, cop) {
  const ai = c.ai;
  if (ai.honkT > 0) ai.honkT -= dt;
  if (!cop && ai.revT > 0) { // getting unstuck, part 1: back out with the wheel turned (nose swings left)
    ai.revT -= dt; c.thr = -1; c.brk = 0; c.steer = 0.3 * (ai.roundSide || 1); c.hb = false; c.braking = false;
    if (ai.revT <= 0) ai.roundT = DRV.roundT; return;
  }
  if (ai.wp.length < 4) planNext(c);
  while (ai.wp.length && hyp(ai.wp[0].x - c.x, ai.wp[0].y - c.y) < 24) ai.wp.shift();
  if (!ai.wp.length) { planNext(c); if (!ai.wp.length) return; }
  const tgt = ai.wp[0]; let tx = tgt.x, ty = tgt.y;
  if (!cop && (ai.yieldT > 0 || ai.roundT > 0)) { // pull over right for a siren, or go round on the left
    // aim a short way ahead along the lane line, at the wanted sideways offset from it (left is negative)
    // a go-round uses the line the car was stopped on (heading and position saved when it got stuck)
    const R = ai.roundT > 0 && ai.rref, ox = R ? R.x : tgt.x, oy = R ? R.y : tgt.y;
    const nx = R ? R.dx : Math.cos(c.a), ny = R ? R.dy : Math.sin(c.a) /* yielding: along the way the car points */, nl = hyp(nx, ny) || 1, lx = nx / nl, ly = ny / nl;
    const want = ai.roundT > 0 ? -DRV.roundOff * (ai.roundSide || 1) : DRV.yieldOff, lat = (c.x - ox) * -ly + (c.y - oy) * lx;
    tx = c.x + lx * 55 - ly * (want - lat); ty = c.y + ly * 55 + lx * (want - lat);
  }
  const da = wrapA(Math.atan2(ty - c.y, tx - c.x) - c.a);
  c.steer = clamp(da * 2.4, -1, 1);
  const panic = ai.panic > 0;
  let desired = cop ? 390 : (panic ? 330 : ai.cruise);
  if (!cop) {
    if (ai.startle > 0) { ai.startle -= dt; desired = 0; } // a hard stop before panicking
    if (ai.yieldT > 0) { ai.yieldT -= dt; desired = Math.min(desired, DRV.yieldSpd); }
    if (ai.roundT > 0) {
      ai.roundT -= dt; desired = Math.min(desired, panic ? 200 : 90);
      const R = ai.rref; // keep going round until the obstacle is behind us (up to roundMax)
      if (R && R.blk && ai.roundT <= 0 && (R.t += 0.25) < DRV.roundMax) { const ahead = (R.blk.x - c.x) * R.dx + (R.blk.y - c.y) * R.dy; if (ahead > -(c.l + (R.blk.l || 0)) / 2 - 8) ai.roundT = 0.25; }
    }
  }
  if (tgt.turn || Math.abs(da) > 0.35) desired = Math.min(desired, cop ? 170 : 95);
  if (Math.abs(da) > 1.3) desired = Math.min(desired, 60);
  // lights
  while (ai.lights.length) { const L = ai.lights[0]; const ds = (L.sx - c.x) * L.dx + (L.sy - c.y) * L.dy; if (ds < -10) ai.lights.shift(); else break; }
  if (ai.lights.length && !cop && !panic) {
    const L = ai.lights[0], st = lightFor(L.vert), ds = (L.sx - c.x) * L.dx + (L.sy - c.y) * L.dy - c.l / 2;
    if (st !== 'g' && ds > -3 && !(st === 'y' && ds < 30)) desired = Math.min(desired, Math.sqrt(2 * 380 * Math.max(0, ds - 4)));
  }
  // obstacles
  if (!(ai.ghost > 0)) {
    const look = 26 + Math.abs(c.speed) * (cop ? 0.45 : 0.85) + c.l / 2;
    const ob = scanAhead(c, look); ai.blk = ob < look ? scanHit : null;
    if (ob < look) {
      if (!cop && panic && ob < c.l / 2 + 34 && !(ai.roundT > 0) && !(ai.startle > 0)) { ai.roundT = DRV.panicSwerve; ai.roundSide = c.id % 2 ? 1 : -1; ai.rref = { x: c.x, y: c.y, dx: Math.cos(c.a), dy: Math.sin(c.a) }; } // swerve
      else if (!(ai.roundT > 0)) desired = Math.min(desired, Math.max(0, ob - c.l / 2 - (cop ? 4 : 12)) * 2.4);
      else desired = Math.min(desired, Math.max(0, ob - c.l / 2) * 3 + 20);
    }
  } else ai.ghost -= dt;
  if (desired < 5 && Math.abs(c.speed) < 5) {
    ai.stuckT = (ai.stuckT || 0) + dt; const red = ai.lights.length && lightFor(ai.lights[0].vert) !== 'g';
    // queued behind live traffic (a driven car, not stuck itself) or a person: wait, as before. Anything else (a parked
    // or abandoned car, a wreck, a car stuck in turn) is worth going round.
    const B = ai.blk, queue = !B || (B.ai && B.driver && !B.wreck ? !(B.ai.stuckT > DRV.stuckT * 0.5 || B.ai.tries) : !B.l); // nothing ahead: waiting at a light or to turn
    if (cop) { if (ai.stuckT > 1.5 && !red) { ai.ghost = 1.6; ai.stuckT = 0; } }
    else if (ai.stuckT > (queue ? 10 : DRV.stuckT) && !(queue && red)) { // stuck behind something: honk, back out, go round; ghost only as the last resort
      ai.stuckT = 0; ai.tries = (ai.tries || 0) + 1; if (Math.random() < 0.6) SND.horn(c.x, c.y, c);
      if (ai.tries <= 2) { ai.revT = DRV.revT; ai.roundSide = 1; ai.rref = { x: c.x, y: c.y, dx: Math.cos(c.a), dy: Math.sin(c.a), blk: ai.blk, t: 0 }; } else { ai.ghost = 1.6; ai.tries = 0; }
    }
  }
  else { ai.stuckT = 0; if (c.speed > 60 && ai.tries) { ai.okT = (ai.okT || 0) + dt; if (ai.okT > 8) { ai.tries = 0; ai.okT = 0; } } }
  const e = desired - c.speed;
  if (e > 0) { c.thr = clamp(e / 70, 0, 1); c.brk = 0; } else { c.thr = 0; c.brk = clamp(-e / 70, 0, 1); }
  if (desired < 2 && c.speed < 12) c.brk = 1;
  c.hb = false; c.braking = c.brk > 0.15;
  if (ai.panic > 0) ai.panic -= dt;
}
// once per frame: traffic ahead of a moving siren pulls right and slows
function sirenYield() {
  for (const s of activeCars) {
    if (!s.siren || s.wreck || Math.abs(s.speed) < 60) continue;
    const fx = Math.cos(s.a), fy = Math.sin(s.a);
    for (const c of activeCars) {
      if (c === s || !c.ai || !c.driver || c.driver.isCop || c.ai.mode !== 'traffic' || c.ai.panic > 0) continue;
      const dx = c.x - s.x, dy = c.y - s.y; if (Math.abs(dx) > DRV.yieldR || Math.abs(dy) > DRV.yieldR) continue;
      const ahead = dx * fx + dy * fy; if (ahead < 0 || hyp(dx, dy) > DRV.yieldR) continue;
      if (Math.cos(c.a - s.a) > 0.6 && Math.abs(-dx * fy + dy * fx) < 60) c.ai.yieldT = 1.2;
    }
  }
}
function reroute(c, target) {
  const ai = c.ai; let bi = -1, bj = -1, bd = 1e12; const fx = Math.cos(c.a), fy = Math.sin(c.a);
  for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
    const dx = XS[i] - c.x, dy = YS[j] - c.y, d = hyp(dx, dy); if (d > 900) continue;
    const s = d - (dx * fx + dy * fy) * 0.6; if (s < bd) { bd = s; bi = i; bj = j; }
  }
  if (bi < 0) { bi = nearIdx(XS, c.x); bj = nearIdx(YS, c.y); }
  ai.wp = [{ x: XS[bi], y: YS[bj] }]; ai.lights = []; ai.ni = bi; ai.nj = bj;
  let hd = 0, best = -2; for (let k = 0; k < 4; k++) { const D = DIRS[k], v = D.x * fx + D.y * fy; if (v > best) { best = v; hd = k; } }
  ai.dir = chooseDir(bi, bj, hd, target || null);
  // allow any direction at reroute node toward target
  if (target) { let bdd = 1e12; for (let k = 0; k < 4; k++) { const D = DIRS[k]; if (!nodeValid(bi + D.x, bj + D.y)) continue; const d = hyp(XS[bi + D.x] - target.x, YS[bj + D.y] - target.y); if (d < bdd) { bdd = d; ai.dir = k; } } }
}
function carAI(c, dt) {
  const ai = c.ai; if (!ai) return;
  if (!c.driver) { c.thr = 0; c.brk = 0.5; c.steer *= 0.9; c.braking = false; return; }
  if (ai.mode === 'hold') { c.thr = 0; c.brk = 1; c.steer = 0; c.braking = true; return; }
  if (ai.mode === 'pursuit') { copCarAI(c, dt); return; }
  if (ai.mode === 'flee') { // story getaway: fast, ignores lights, heads for ai.target
    laneAI(c, dt, true); return;
  }
  laneAI(c, dt, false);
}
function spawnTraffic(fx, fy, forceType, cop, init) {
  const a = rand(0, TAU), d = init ? rand(150, 1500) : rand(950, 1700), x = fx + Math.cos(a) * d, y = fy + Math.sin(a) * d;
  const ni = clamp(nearIdx(XS, x), 0, NX - 1), nj = clamp(nearIdx(YS, y), 0, NY - 1);
  const opts = []; for (let k = 0; k < 4; k++) { const D = DIRS[k]; if (nodeValid(ni + D.x, nj + D.y)) opts.push(k); }
  const dir = pick(opts), D = DIRS[dir], o = rightOf(D);
  const len = hyp(XS[ni + D.x] - XS[ni], YS[nj + D.y] - YS[nj]), t = rand(0.25, 0.6) * len;
  const px = XS[ni] + D.x * t + o.x * LANE, py = YS[nj] + D.y * t + o.y * LANE;
  if (!init && onScreen(px, py, 120)) return null;
  for (const c of cars) if (Math.abs(c.x - px) < 70 && Math.abs(c.y - py) < 70) return null;
  const dist = distAt(px, py);
  let type = forceType;
  if (!type) {
    const tbl = [[['sedan', 30], ['taxi', 18], ['suv', 14], ['hatch', 12], ['van', 8], ['sport', 7], ['police', 5], ['pickup', 4], ['muscle', 2]],
      [['sedan', 30], ['suv', 20], ['sport', 12], ['hatch', 12], ['taxi', 8], ['muscle', 6], ['police', 4], ['van', 4], ['pickup', 4]],
      [['sedan', 25], ['suv', 22], ['pickup', 18], ['hatch', 15], ['muscle', 8], ['van', 7], ['sport', 3], ['police', 2]]][dist];
    let s = 0; for (const e of tbl) s += e[1]; let r = Math.random() * s; type = tbl[0][0];
    for (const e of tbl) { r -= e[1]; if (r <= 0) { type = e[0]; break; } }
  }
  const c = makeCar(type, px, py, Math.atan2(D.y, D.x));
  const isCop = type === 'police' || type === 'swat';
  c.driver = { look: isCop ? copLook(type === 'swat') : randomLook(dist), isCop };
  if (isCop) { c.crew = [copLook(type === 'swat')]; c.extra = type === 'swat' ? 2 : 0; }
  else if (Math.random() < 0.15) c.crew = [randomLook(dist)];
  c.ai = { ni, nj, dir, wp: [], lights: [], cruise: rand(150, 200) * (dist === 2 ? 0.9 : 1), mode: cop ? 'pursuit' : 'traffic', panic: 0 };
  const sp = cop ? 250 : c.ai.cruise * 0.8; c.vx = D.x * sp; c.vy = D.y * sp; c.speed = sp;
  if (cop) { c.siren = true; c.ai.target = { x: fx, y: fy }; }
  planNext(c);
  return c;
}
