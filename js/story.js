'use strict';
// ================= STORY: campaign missions, cutscenes, markers, gang AI =================
const CAST = {
  cal: { name: 'CAL', col: '#f2a83a' },
  dez: { name: 'DEZ', col: '#62c8ff', letter: 'D', look: () => finishLook({ fem: false, skin: '#8a5534', hairC: '#16110d', hair: 'cap', capC: '#c0392b', top: 'tee', topC: '#c0392b', pantC: '#22252b', shoeC: '#eeeeee', build: 1.02, sh: 1.02, acc: null, speed: 40 }) },
  marta: { name: 'MARTA', col: '#ff8fb4', letter: 'M', look: () => finishLook({ fem: true, skin: '#eac39f', hairC: '#2a1c12', hair: 'bun', top: 'coat', topC: '#6a2a3a', pantC: '#1a1a1a', shoeC: '#151515', build: 0.98, sh: 0.92, acc: null, speed: 36 }) },
  sarkis: { name: 'SARKIS', col: '#ff5a4a', look: () => finishLook({ fem: false, skin: '#d9a982', hairC: '#7d7d7d', hair: 'bald', top: 'suit', topC: '#e8e4da', pantC: '#e8e4da', tie: '#1a1a1a', shoeC: '#3a2a1e', build: 1.12, sh: 1.08, acc: null, speed: 40 }) },
  nar: { name: '', col: '#dddddd' },
};
function gangLook() {
  return finishLook({ fem: Math.random() < 0.15, skin: pick(SKIN), hairC: pick(HAIRC), hair: pick(['beanie', 'cap', 'buzz', 'short']), capC: '#1d1f23', top: pick(['hoodie', 'hoodie', 'jacket']), topC: pick(['#1f6b58', '#24584a', '#2f7a64']), pantC: pick(['#1a1a1a', '#22252b']), shoeC: '#151515', build: rand(1, 1.1), sh: rand(1, 1.08), acc: null, speed: 42 });
}
// points on a block's sidewalk path: side 'n','s','w','e', t along the side (0..1)
function side(bi, bj, sd, t) {
  const x0 = XS[bi] + PO, x1 = XS[bi + 1] - PO, y0 = YS[bj] + PO, y1 = YS[bj + 1] - PO;
  if (sd === 'n') return { x: lerp(x0, x1, t), y: y0 }; if (sd === 's') return { x: lerp(x0, x1, t), y: y1 };
  if (sd === 'w') return { x: x0, y: lerp(y0, y1, t) }; return { x: x1, y: lerp(y0, y1, t) };
}
const LOC = {
  home: { x: XS[2] + PO + 60, y: YS[11] + PO },
  garage: side(2, 11, 'n', 0.5), garageMark: { x: (XS[2] + XS[3]) / 2, y: YS[11] + 30 },
  diner: side(6, 1, 'n', 0.5), dinerMark: { x: (XS[6] + XS[7]) / 2, y: YS[1] + 30 },
  goldCar: { x: XS[1] + 34, y: (YS[1] + YS[2]) / 2, a: -PI / 2 },
  env1: side(3, 0, 's', 0.5), env2: side(8, 1, 'n', 0.5), env3: side(5, 1, 'w', 0.5),
  laundro: side(9, 0, 'e', 0.5),
  vanStart: { x: XS[7] - LANE, y: (YS[4] + YS[5]) / 2, a: PI / 2 }, docks: { x: XS[0], y: YS[12] },
  pkg: side(6, 7, 'n', 0.5),
  lot: side(2, 5, 'n', 0.5),
  plaza: side(6, 5, 'n', 0.5), suv: { x: (XS[6] + XS[7]) / 2 + 90, y: YS[5] + LANE, a: 0 }, escape: { x: XS[11], y: YS[13] },
};
// pin the blocks that dialogue names, so the world matches the story (world.js reads these in genWorld)
forceBlock(2, 11, 'garage'); forceBlock(6, 1, 'diner'); forceBlock(9, 0, 'laundromat'); forceBlock(2, 5, 'lot'); forceBlock(6, 5, 'plaza');
// one-line briefs for the full map's tooltips
const MDESC = {
  welcome: 'Bring Dez a car. Any car.', gold: 'Steal a gold sports car uptown and shake the cops.',
  collect: "Collect Marta's three envelopes before the Ridgebacks do.", house: 'Clear the Ridgebacks out of the laundromat on Ridge Ave.',
  courier: 'Stop the courier van before it reaches the docks.', hot: 'Grab a package downtown with the cops watching it.',
  evict: 'Take the ledger from the guarded lot on 3rd St.', valor: 'Meet Sarkis at the downtown plaza. It is a trap.',
};
// what the contacts say about the player's criminal profile before a chapter (nothing for a Professional), and how the story closes
const GREET = {
  dez: [null, 'Word is you have been getting rough out there. Keep it tidy, cousin.', 'People on this street cross the road when they hear your name. That is bad for business.', 'My neighbours lock their doors when you park here, Cal. I do not like that.', 'I do not know who came back on that bus. But it was not my cousin.'],
  marta: [null, 'You are leaving a mess behind you. I notice these things.', 'My customers talk about you. None of it is nice.', 'You frighten people who did nothing to you. Remember who you work for.', 'Sit where I can see you. I will say this once, and then you will go.'],
};
const ENDINGS = [
  'Nobody who stood aside got hurt. The south side remembers that, and doors stay open for Cal Reyes.',
  'A few people got hurt along the way. The south side says thank you, and keeps its distance.',
  'The garage is safe. The street outside it is empty most evenings, and Cal knows why.',
  'Dez keeps the garage. He does not leave the side door open for Cal any more.',
  'Sarkis is gone, and people whisper about someone worse. Nobody comes to the garage to say thank you.',
];
function profGreet(who) { const t = (GREET[who] || [])[profTier()]; return t ? [[who, t]] : []; }
function profEnding(lines) { const n = lines.length - 1; return [...lines.slice(0, n), ['nar', ENDINGS[profTier()]], lines[n]]; }
const MISSIONS = [
  { id: 'welcome', title: 'Welcome Home', who: 'dez', at: LOC.garage, area: 'Suburbs', reward: 300,
    intro: [['nar', 'Six years ago Cal Reyes left Port Valor with a bus ticket and a grudge.'], ['nar', 'Now his cousin Dez has sent one message: "Come home. I need you."'],
      ['dez', 'Cal! Look at you. Six years and you still dress like a getaway driver.'], ['cal', 'Your message said you needed me. Here I am.'],
      ['dez', "Ivo Sarkis and his Ridgebacks are buying up every garage on the south side. Mine's next."], ['dez', "So I'm going big. Cars in, cars out, no questions. Bring me something with four wheels."], ['dez', 'And take this. Port Valor got meaner while you were gone.']],
    steps: [{ t: 'give', w: 0, ammo: 51 }, { t: 'tip', key: 'hijack' }, { t: 'enterCar', car: 'any', text: 'Get a car. Any car.' }, { t: 'goto', at: LOC.garageMark, r: 70, car: 'any', text: "Drive it to Dez's garage." }],
    outro: [['dez', "That's my cousin. Leave it running, I'll make it disappear."]] },
  { id: 'gold', title: 'Gold Rush', who: 'dez', at: LOC.garage, area: 'Uptown', reward: 800,
    intro: [['dez', 'Got a buyer who wants a gold sports car. Not yellow. Gold.'], ['cal', 'And you happen to know where one is.'], ['dez', 'Uptown, on Grove Ave. Some dentist parks it there every night like he is daring the city.'], ['dez', 'It has an alarm. When it screams, the cops come running. Shake them before you bring it here.']],
    steps: [{ t: 'spawnCar', key: 'gold', type: 'sport', col: '#d4af37', at: LOC.goldCar, keep: 'the gold sports car' }, { t: 'goto', at: LOC.goldCar, r: 170, text: 'Find the gold sports car on Grove Ave, uptown.' },
      { t: 'enterCar', car: 'gold', text: 'Steal the gold sports car.' }, { t: 'alarm' }, { t: 'wanted', n: 2 }, { t: 'say', lines: [['cal', 'And there goes the alarm.']] },
      { t: 'lose', text: 'Lose the cops.' }, { t: 'goto', at: LOC.garageMark, r: 70, car: 'gold', text: "Take the gold car to Dez's garage." }],
    outro: [['dez', 'Not a scratch. Well, not many. Here is your cut.']] },
  { id: 'collect', title: 'Collections', who: 'marta', at: LOC.diner, area: 'Uptown', reward: 1200,
    intro: [['marta', "So you're Dez's cousin. He says you can drive and you don't talk much. Good."], ['marta', 'Three people on my list owe me money. Lately they have been paying Sarkis instead.'], ['cal', 'And you want me to change their minds.'], ['marta', 'I want my envelopes. Take this. Try not to use it in my diner.']],
    steps: [{ t: 'give', w: 1, ammo: 150 }, { t: 'collect', at: LOC.env1, label: 'envelope', text: 'Collect the first envelope.' },
      { t: 'goto', at: LOC.env2, r: 280, text: 'Collect the second envelope.' },
      { t: 'gang', at: LOC.env2, spawn: [[-110, 0, 0], [110, 0, 0], [30, -118, 1]], aggro: true, text: 'Ridgebacks! Take them out.' },
      { t: 'collect', at: LOC.env2, label: 'envelope', text: 'Collect the second envelope.' }, { t: 'collect', at: LOC.env3, label: 'envelope', text: 'Collect the last envelope.' },
      { t: 'lose', text: 'Lose the cops.' }, { t: 'goto', at: LOC.dinerMark, r: 70, text: 'Bring the envelopes to Marta.' }],
    outro: [['marta', 'Every envelope. Dez was right about you.']] },
  { id: 'house', title: 'House Call', who: 'marta', at: LOC.diner, area: 'Uptown', reward: 1500,
    intro: [['marta', 'Sarkis did not like losing those envelopes. His boys are sitting outside the laundromat on Ridge Ave.'], ['marta', "They're waiting for me to come out. I'm not coming out. You're going in."], ['cal', 'How many?'], ['marta', 'Five. Maybe six. Take the shotgun, it makes a better argument.']],
    steps: [{ t: 'give', w: 3, ammo: 40 }, { t: 'goto', at: LOC.laundro, r: 300, text: 'Go to the laundromat on Ridge Ave.' },
      { t: 'gang', at: LOC.laundro, spawn: [[0, 0, 1], [0, -100, 0], [0, 100, 0], [118, -60, 0], [118, 70, 1]], text: 'Take out the Ridgebacks.' },
      { t: 'lose', text: 'Lose the cops.' }],
    outro: [['marta', 'The street is quiet now. I like it quiet.']] },
  { id: 'courier', title: 'Courier', who: 'marta', at: LOC.diner, area: 'Downtown', reward: 2000,
    intro: [['marta', 'Sarkis moves his money in a white van. Every Thursday. Today is Thursday.'], ['marta', 'It leaves downtown any minute, heading for the docks. If it gets there, the money is gone.'], ['cal', 'And if it does not?'], ['marta', 'Then it is mine. Bring me the case.']],
    steps: [{ t: 'goto', at: LOC.vanStart, r: 480, text: 'Get downtown before the van leaves. Grab a fast car.' },
      { t: 'chase', type: 'van', col: '#f2f2f0', from: LOC.vanStart, to: LOC.docks, hp: 2.2, text: 'Stop the courier van.', escape: 'The van made it to the docks.' },
      { t: 'collect', at: 'drop', label: 'cash case', text: 'Grab the cash case.' }, { t: 'lose', text: 'Lose the cops.' },
      { t: 'goto', at: LOC.dinerMark, r: 70, text: 'Bring the case to Marta.' }],
    outro: [['marta', 'Half a million in a dented briefcase. Sarkis is going to be very upset.']] },
  { id: 'hot', title: 'Hot Property', who: 'dez', at: LOC.garage, area: 'Downtown', reward: 2500,
    intro: [['dez', 'Cal, we have a problem. Sarkis knows it was you.'], ['dez', "He's leaning on a cop, and the cop is leaning on me. There's a package downtown that makes it all go away."], ['dez', 'Problem is, the cops are watching it too. The second you touch it, they will be all over you.'], ['dez', 'Take this. I am told it is very loud.']],
    steps: [{ t: 'give', w: 2, ammo: 150 }, { t: 'collect', at: LOC.pkg, label: 'package', text: 'Pick up the package downtown.' }, { t: 'wanted', n: 3 },
      { t: 'say', lines: [['cal', "Cops everywhere. Dez wasn't kidding."]] }, { t: 'lose', text: 'Lose the cops.' }, { t: 'goto', at: LOC.garageMark, r: 70, text: 'Bring the package to Dez.' }],
    outro: [['dez', 'That is a lot of evidence for one shoebox. We are square with the cop.']] },
  { id: 'evict', title: 'Eviction', who: 'marta', at: LOC.diner, area: 'Downtown', reward: 3000,
    intro: [['marta', 'I opened your package. Ledgers. Sarkis has a councilman on his payroll.'], ['marta', 'He keeps the originals at a parking lot on 3rd St. Guarded.'], ['cal', "Let me guess. I'm the eviction notice."], ['marta', 'Clear them out and take the ledger.']],
    steps: [{ t: 'goto', at: LOC.lot, r: 330, text: 'Go to the parking lot on 3rd St, downtown.' },
      { t: 'gang', at: LOC.lot, spawn: [[-120, 0, 0], [120, 0, 1], [0, -118, 0], [-210, -118, 1]], text: 'Clear out the Ridgebacks.' },
      { t: 'say', lines: [['marta', 'More of them are coming. Hold your ground.']] },
      { t: 'gang', at: LOC.lot, spawn: [[-470, 0, 1], [470, 0, 1], [-380, -118, 0], [380, -118, 0]], aggro: true, text: 'Hold off the second wave.' },
      { t: 'collect', at: LOC.lot, label: 'ledger', text: 'Take the ledger.' }, { t: 'lose', text: 'Lose the cops.' }, { t: 'goto', at: LOC.dinerMark, r: 70, text: 'Bring the ledger to Marta.' }],
    outro: [['marta', 'With this, the councilman works for us now. And Sarkis just lost his favorite friend.']] },
  { id: 'valor', title: 'Valor', who: 'dez', at: LOC.garage, area: 'Downtown', reward: 10000,
    intro: [['dez', 'Sarkis called. He wants to meet. Downtown plaza, tonight.'], ['cal', "It's a trap."], ['dez', 'Obviously.'], ['cal', 'So we go anyway.'], ['dez', 'Six years away and you came back crazier. I missed you, cousin.']],
    steps: [{ t: 'npc', key: 'sarkis', at: LOC.plaza }, { t: 'spawnCar', key: 'suv', type: 'suv', col: '#121417', at: LOC.suv },
      { t: 'goto', at: LOC.plaza, r: 260, text: 'Meet Sarkis at the downtown plaza.' },
      { t: 'cut', at: LOC.plaza, lines: [['sarkis', 'Reyes. You took my money, my ledger and my councilman.'], ['cal', 'You were going to take my cousin\'s garage.'], ['sarkis', 'It is just business. Kill him.']] },
      { t: 'gang', at: LOC.plaza, spawn: [[-140, 0, 1], [140, 0, 1], [-60, -118, 0], [60, -118, 0], [-260, 0, 0], [260, 0, 1]], aggro: true, text: "Take out Sarkis's bodyguards." },
      { t: 'say', lines: [['sarkis', 'You want this city? Come and take it!']] },
      { t: 'chase', car: 'suv', driver: 'sarkis', to: LOC.escape, hp: 1.8, text: 'Sarkis is running. Stop him!', escape: 'Sarkis got away.' },
      { t: 'wanted', n: 4 }, { t: 'lose', text: 'Lose the cops.' }, { t: 'goto', at: LOC.garageMark, r: 70, text: 'Go home to Dez.' }],
    outro: [], ending: [['dez', 'Is it over?'], ['cal', 'In this city? It is never over. But tonight it is ours.'], ['nar', 'Port Valor is yours to roam. Your money and weapons carry over.']] },
];

// ---------- gang and contact AI ----------
function spawnGang(x, y, wpn, aggro) {
  const p = makePed(gangLook(), x, y, false);
  Object.assign(p, { gang: true, mission: true, state: 'gang', wpn: wpn || 0, hp: 85, home: { x, y }, aggro: !!aggro, cool: rand(0.6, 1.4), lx: x, ly: y, a: rand(-PI, PI) });
  peds.push(p); return p;
}
// ---------- D4: free-roam gang hangouts (free roam only; none while a chapter runs) ----------
// Members stand around and stare you down. Linger within warnR with them watching for warnT seconds, point a gun
// at them, or hurt one, and the whole crew opens fire. Wiped out, a hangout refills after `respawn` seconds.
const GANGC = { spawnR: 1150, minR: 520, respawn: 120, warnR: 170, warnT: 2.5, aimR: 420 };
const HANGOUTS = [
  { name: 'harbor', x: XS[0] + PO + 40, y: YS[12] - 200, n: 4, wpn: [0, 0, 1, 0] },
  { name: 'suburb', x: XS[8] + PO + 60, y: YS[12] + PO + 30, n: 3, wpn: [0, 1, 0] },
];
for (const H of HANGOUTS) { H.members = []; H.cool = 0; H.spots = null; }
function hangoutSpots(H) { // clear standing spots near the hangout: on land, outside buildings, off the roadway
  const out = [];
  for (let r = 0; r <= 180 && out.length < H.n; r += 18) for (let k = 0; k < 12 && out.length < H.n; k++) {
    const a = k / 12 * TAU + r * 0.05, x = H.x + Math.cos(a) * r, y = H.y + Math.sin(a) * r;
    if (isWater(x, y) || inBuilding(x, y, 10) || kerbZone(x, y) === 0) continue;
    if (out.some(q => hyp(q.x - x, q.y - y) < 22)) continue;
    out.push({ x, y });
  }
  return out;
}
function hangoutTick(dt) {
  if (gameMode !== 'free' || STORY.M || STORY.cut) return;
  const f = player.inCar || player;
  for (const H of HANGOUTS) {
    if (!H.spots) H.spots = hangoutSpots(H);
    if (H.cool > 0) H.cool -= dt;
    const had = H.members.length; H.members = H.members.filter(p => peds.indexOf(p) >= 0);
    if (had && H.members.length && H.members.every(p => p.dead)) { H.cool = GANGC.respawn; H.members = []; jobDone('Crew cleared out'); continue; }
    if (H.members.length || H.cool > 0) continue;
    const d = hyp(f.x - H.x, f.y - H.y);
    if (d > GANGC.spawnR || d < GANGC.minR || onScreen(H.x, H.y, 120)) continue;
    H.spots.forEach((s, i) => { const p = spawnGang(s.x, s.y, H.wpn[i % H.wpn.length], false); p.mission = false; p.free = true; p.warnT = 0; p.hangout = H; H.members.push(p); });
  }
}
function freeGangAggro(p) { for (const q of p.hangout ? p.hangout.members : [p]) if (!q.dead) q.aggro = true; }
function gangAI(p, dt) {
  const f = player.inCar || player, dx = f.x - p.x, dy = f.y - p.y, d = hyp(dx, dy);
  p.running = false; p.pose = 'gun';
  if (!p.aggro && p.free) { // free-roam crew: stare down, then fight
    p.pose = null; p.vx = p.vy = 0;
    const see = d < GANGC.aimR && !player.dead && los(p.x, p.y, f.x, f.y);
    if (see && d < GANGC.warnR * 1.8) p.a += wrapA(Math.atan2(dy, dx) - p.a) * Math.min(1, dt * 4); else p.a += wrapA(Math.sin(p.animT * 0.4 + p.seed * 9) * 2 - p.a) * dt;
    if (see && d < GANGC.warnR) p.warnT += dt; else p.warnT = Math.max(0, p.warnT - dt * 0.5);
    const aimed = see && !player.inCar && player.cur >= 0 && aimHeld() && Math.abs(wrapA(Math.atan2(-dy, -dx) - player.a)) < 0.3;
    if (p.warnT > GANGC.warnT || aimed || p.hp < 85) freeGangAggro(p);
    animPed(p, dt, false); return;
  }
  if (!p.aggro) {
    p.pose = null; p.vx = p.vy = 0;
    if ((d < 330 && !player.dead && los(p.x, p.y, f.x, f.y)) || p.hp < 85) { p.aggro = true; for (const q of peds) if (q.gang && !q.dead && hyp(q.x - p.x, q.y - p.y) < 450) q.aggro = true; }
    p.a += wrapA(Math.sin(p.animT * 0.4 + p.seed * 9) * 2 - p.a) * dt; animPed(p, dt, false); return;
  }
  if (player.dead) { p.pose = null; p.vx = p.vy = 0; animPed(p, dt, false); return; }
  const vis = d < 640 && los(p.x, p.y, f.x, f.y);
  let mx = 0, my = 0;
  if (vis) {
    p.lx = f.x; p.ly = f.y;
    p.a += wrapA(Math.atan2(dy, dx) - p.a) * Math.min(1, dt * 7);
    if (d > 300) { mx = dx / d; my = dy / d; p.running = d > 450; }
    else if (d < 110) { mx = -dx / d * 0.6; my = -dy / d * 0.6; }
    else { const s = p.seed > 0.5 ? 1 : -1; mx = -dy / d * s * 0.4; my = dx / d * s * 0.4; }
    p.cool -= dt;
    if (p.cool <= 0 && Math.abs(wrapA(Math.atan2(dy, dx) - p.a)) < 0.3) {
      const ox = p.x + Math.cos(p.a) * 14, oy = p.y + Math.sin(p.a) * 14;
      fireRay(ox, oy, Math.atan2(f.y - oy, f.x - ox) + rand(-0.13, 0.13), 700, p.wpn === 1 ? 6 : 8, p);
      addP('flash', ox, oy, 0, 0, 0.05, 0.05, 9, 0, 0, p.a); SND.gangShot(p.wpn, ox, oy);
      alertPeds(ox, oy, 380);
      if (p.wpn === 1) { p.burst = (p.burst || 0) + 1; p.cool = p.burst >= 4 ? rand(0.9, 1.5) : 0.1; if (p.burst >= 4) p.burst = 0; }
      else p.cool = rand(0.6, 1.15);
    }
  } else {
    const lx = p.lx - p.x, ly = p.ly - p.y, dd = hyp(lx, ly);
    if (dd > 30) { mx = lx / dd; my = ly / dd; p.running = true; } else { p.lx = f.x; p.ly = f.y; }
  }
  const spd = p.running ? 120 : 70; p.vx = mx * spd; p.vy = my * spd; p.x += p.vx * dt; p.y += p.vy * dt;
  const pu = pushObj(p, 6, false);
  if (Math.abs(pu[0]) + Math.abs(pu[1]) > 0.4) { p.x += -my * (p.seed > 0.5 ? 1 : -1) * 60 * dt; p.y += mx * (p.seed > 0.5 ? 1 : -1) * 60 * dt; }
  animPed(p, dt, !vis);
}
function npcAI(p, dt) {
  p.vx = p.vy = 0; p.running = false;
  const f = player.inCar || player, d = hyp(f.x - p.x, f.y - p.y);
  const ta = d < 260 ? Math.atan2(f.y - p.y, f.x - p.x) : p.faceA;
  p.a += wrapA(ta - p.a) * Math.min(1, dt * 4);
  p.pose = p.talk ? (Math.floor(p.animT * 2) % 2 ? 'reach' : null) : null; p.poseT = 0.6;
  animPed(p, dt, false);
}

// ---------- the story director ----------
const STORY = {
  on: false, save: null, offer: -1, M: null, cut: null, subs: [], banner: null, title: null, contact: null, hintT: 0, failInfo: null, tipShown: {},
  load() { this.save = Object.assign({ done: [], money: 250, ammo: null, owned: [false, false, false, false], cur: null, v: SAVE_V }, STORE.save('pv.story')); return this.save; },
  store() { STORE.set('pv.story', this.save); if (window.claude && window.claude.hot && window.claude.hot.snapshot) { /* registered in menu.js */ } },
  next() { const d = this.save.done; for (let i = 0; i < MISSIONS.length; i++) if (!d[i]) return i; return -1; },
  begin(idx, resume) {
    this.on = true; this.load(); repLoad(this.save.rep); this.giveTools(); loadHome(this.save); this.M = null; this.cut = null; this.subs = []; this.banner = null; this.title = null; this.failInfo = null;
    money = this.save.money; moneyShown = money; player.owned = this.save.owned.slice();
    if (this.save.ammo) this.save.ammo.forEach((a, i) => { player.ammo[i].mag = a[0]; player.ammo[i].res = a[1]; });
    else player.ammo.forEach((a, i) => { if (player.owned[i]) { a.mag = WEAP[i].mag; a.res = WEAP[i].res; } else { a.mag = 0; a.res = 0; } }); // saves from before ammo was stored
    player.cur = -1; // fists are the default weapon
    const cp = resume && this.save.cur;
    if (cp && MISSIONS[cp.idx] && MISSIONS[cp.idx].steps[cp.step]) { this.retry(cp.idx, cp); return; } // left in the middle of a mission: back to the step they were on
    this.save.cur = null;
    const i = idx === undefined ? this.next() : idx;
    if (i >= 0) { const m = MISSIONS[i]; this.setOffer(i, true); this.place(m.at.x - 80, m.at.y); notify(`Chapter ${i + 1}: ${m.title}`); notify('Walk into the yellow marker to begin'); }
    else { this.offer = -1; this.place(LOC.home.x, LOC.home.y); notify('Story complete. The city is yours.'); }
    if (resume) placeAt(this.save.pos);
  },
  giveTools() { player.tools = SEC.chapter.map(i => !!this.save.done[i]); }, // tools follow from the chapters done, so older saves have them too
  place(x, y) { player.x = x; player.y = y; cam.x = x; cam.y = y; player.a = 0; },
  end() { this.cleanup(); this.removeContact(); this.on = false; this.M = null; this.cut = null; this.offer = -1; this.subs = []; this.banner = null; this.title = null; },
  setOffer(i, armed) { this.removeContact(); this.offer = i; this.armed = !!armed; },
  removeContact() { if (this.contact) { const k = peds.indexOf(this.contact); if (k >= 0) peds.splice(k, 1); this.contact = null; } },
  persist() { this.save.money = money; this.save.rep = repSnap(); saveHome(this.save); this.save.ammo = player.ammo.map(a => [a.mag, a.res]); this.save.owned = player.owned.slice(); this.store(); },
  // ----- per-frame -----
  update(dt) {
    if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) { const cb = this.banner.cb; this.banner = null; if (cb) cb(); } }
    if (this.title) { this.title.t -= dt; if (this.title.t <= 0) this.title = null; }
    if (this.subs.length) { const s = this.subs[0]; s.t -= dt; if (s.t <= 0) this.subs.shift(); }
    if (this.hintT > 0) this.hintT -= dt;
    if (!this.on) return;
    if (this.failInfo && !player.dead) { this.failInfo.t -= dt; if (this.failInfo.t <= 0) { const f = this.failInfo; this.failInfo = null; showRetry(f.idx, f.reason, f.cp); } }
    if (this.cut) { this.cutUpdate(dt); return; }
    if (this.M) { this.run(dt); return; }
    if (this.offer >= 0) this.offerUpdate(dt);
  },
  offerUpdate() {
    const m = MISSIONS[this.offer], f = player.inCar || player, d = hyp(f.x - m.at.x, f.y - m.at.y);
    if (d < 1300 && !this.contact) { const p = makePed(CAST[m.who].look(), m.at.x, m.at.y + 6, false); Object.assign(p, { npc: true, mission: true, state: 'npc', faceA: -PI / 2, a: -PI / 2 }); peds.push(p); this.contact = p; }
    else if (d > 1700 && this.contact) this.removeContact();
    if (player.dead || player.seq || this.banner) return;
    if (d > 110) this.armed = true;
    const near = player.inCar ? d < 56 && Math.abs(player.inCar.speed) < 160 : d < 34;
    if (!near || !this.armed) return;
    if (wanted > 0) { if (this.hintT <= 0) { notify('Lose the cops before starting a mission'); this.hintT = 4; } return; }
    this.startMission(this.offer, true);
  },
  startMission(idx, withIntro, from, drop) {
    const def = MISSIONS[idx];
    this.M = { idx, def, i: from ? this.rewind(def, from) - 1 : -1, cp: null, s: null, t: 0, cars: {}, npcs: {}, peds: [], pk: [], keep: null, alarmT: 0, drop: drop || null };
    if (player.inCar) { player.inCar.vx *= 0.1; player.inCar.vy *= 0.1; }
    TC_reset(); notices.length = 0;
    const go = () => { this.title = { text: def.title, sub: `Chapter ${idx + 1} · ${def.area}`, t: 3.6 }; if (from) this.restage(this.M, this.M.i + 1); this.nextStep(); };
    if (withIntro) {
      const c = this.contact; if (c) c.talk = true;
      const fx = c ? (c.x + player.x) / 2 : player.x, fy = c ? (c.y + player.y) / 2 : player.y;
      this.playCut(profGreet(def.who).concat(def.intro), { x: fx, y: fy }, () => { if (c) c.talk = false; go(); });
    } else go();
  },
  // ----- step checkpoints: a mission resumes or retries at the step it was on, not from its start -----
  // the instant steps right before a step (alarm, stars, a line of dialogue) belong to it, so a resume starts from them
  rewind(def, k) { while (k > 0 && STEP[def.steps[k - 1].t].instant && !['give', 'npc', 'spawnCar'].includes(def.steps[k - 1].t)) k--; return k; },
  // put back the mission cars and people that earlier steps created and the remaining steps still use
  restage(M, k) {
    const later = key => M.def.steps.slice(k).some(s => s.car === key || s.driver === key);
    for (let i = 0; i < k; i++) { const s = M.def.steps[i]; if ((s.t === 'spawnCar' || s.t === 'npc') && later(s.key)) STEP[s.t].init(M, s); }
  },
  checkpointStep(M) {
    const p = posSnap(); M.cp = { idx: M.idx, step: M.i, x: p.x, y: p.y, a: p.a, car: p.car, stars: wanted, drop: M.drop };
    const own = player.inCar && Object.keys(M.cars).find(q => M.cars[q] === player.inCar); if (own && M.cp.car) M.cp.car.key = own;
    this.save.cur = M.cp; if (['gang', 'chase', 'lose'].includes(M.s.t)) flushSave(); else saveSoon(); // saved at once before anything that can be lost
  },
  nextStep() {
    const M = this.M;
    for (let guard = 0; guard < 20 && this.M === M; guard++) {
      M.i++; if (M.i >= M.def.steps.length) { this.pass(); return; }
      M.s = Object.assign({}, M.def.steps[M.i]); const S = STEP[M.s.t];
      if (S.init) S.init(M, M.s);
      if (this.M !== M || this.cut) return;
      if (!S.instant) { this.checkpointStep(M); return; }
    }
  },
  run(dt) {
    const M = this.M; M.t += dt;
    if (M.keep && M.keep.c.wreck) { this.fail(`${M.keep.name[0].toUpperCase()}${M.keep.name.slice(1)} was destroyed.`); return; }
    if (M.alarmT > 0 && M.cars.gold) { M.alarmT -= dt; M.alarmBeat = (M.alarmBeat || 0) - dt; if (M.alarmBeat <= 0) { M.alarmBeat = 1.2; SND.alarm(M.cars.gold.x, M.cars.gold.y); } }
    const S = STEP[M.s.t]; if (S.update && S.update(M, M.s, dt) && this.M === M && !this.cut) this.nextStep();
  },
  objective() {
    const M = this.M; if (!M || !M.s) return '';
    const s = M.s; if (s.need) return s.need; return s.text || '';
  },
  pass() {
    const M = this.M, def = M.def, first = !this.save.done[M.idx];
    const reward = first ? def.reward : Math.round(def.reward * 0.25);
    money += reward; this.save.done[M.idx] = true; this.giveTools(); const tk = SEC.chapter.indexOf(M.idx); if (first && tk >= 0) notify(`${def.who === 'dez' ? 'Dez' : 'Marta'} gives you a ${SEC.names[tk]}`); this.save.cur = null; this.cleanup(); this.M = null;
    this.banner = { text: 'MISSION PASSED', sub: `+$${reward.toLocaleString('en-US')}`, col: '#f2c14e', t: 4.2, cb: () => {
      if (def.ending) { this.playCut(profEnding(def.ending), { x: player.x, y: player.y }, () => { this.banner = { text: 'PORT VALOR', sub: 'Story complete', col: '#f2a83a', t: 4.5 }; }); }
      const n = this.next(); if (n >= 0) { this.setOffer(n); notify(`New chapter: ${MISSIONS[n].title} · find ${CAST[MISSIONS[n].who].name[0] + CAST[MISSIONS[n].who].name.slice(1).toLowerCase()} on the map`); } else this.offer = -1;
    } };
    SND.passed(); this.say(def.outro); this.persist(); jobDone(null, first ? 300 : 80); checkpoint();
  },
  fail(reason) {
    const M = this.M; if (!M) return; this.cleanup(); this.M = null; this.cut = null;
    this.banner = { text: 'MISSION FAILED', sub: reason, col: '#ffffff', t: 3.2 }; SND.failed();
    this.failInfo = { idx: M.idx, reason, cp: M.cp, t: player.dead ? 0.6 : 3.4 }; this.save.cur = null; saveSoon(); this.setOffer(this.save.done[M.idx] ? this.next() : M.idx); // a failed replay gives the marker back to the next chapter
  },
  retry(idx, cp) { // cp = a step checkpoint; without one the mission starts over at the contact
    const m = MISSIONS[idx]; clearWanted(); if (heli) heli.leave = true; if (this.M) { this.cleanup(); this.M = null; } this.cut = null; this.failInfo = null;
    if (player.inCar) { player.inCar.player = false; player.inCar = null; }
    Object.assign(player, { hp: 100, armor: Math.max(player.armor, 25), hidden: false, under: false, seq: null, vx: 0, vy: 0, dead: false, state: 'player', roll: 0, pose: null });
    for (const a of player.ammo) if (a.res + a.mag > 0) a.mag = Math.max(a.mag, 1);
    const at = cp && openGround(cp.x, cp.y); this.setOffer(idx, true);
    if (!at) { this.place(m.at.x - 90, m.at.y); this.startMission(idx, false); return; }
    for (let i = peds.length - 1; i >= 0; i--) if (peds[i].isCop && peds[i].state === 'cop') peds.splice(i, 1);
    this.place(at.x, at.y); this.startMission(idx, false, cp.step, cp.drop); const M = this.M; if (!M) return;
    // the car they had: the mission's own when it is the one, otherwise a like one
    const k = cp.car && cp.car.key || (M.def.steps[M.i] || {}).car, own = k && k !== 'any' && M.s.t === 'goto' || cp.car && cp.car.key ? M.cars[k] : null;
    if (own && own !== (M.s.c || 0)) { own.x = at.x; own.y = at.y; own.a = +cp.a || 0; seatIn(own); }
    else if (cp.car && CT[cp.car.type]) seatIn(makeCar(cp.car.type, at.x, at.y, +cp.a || 0, { col: String(cp.car.col) }), cp.car.hp);
    if (M.s.t === 'lose' && cp.stars > wanted) STEP.wanted.init(M, { n: clamp(cp.stars | 0, 0, 5) }); // the chase they still have to lose
    this.checkpointStep(M);
  },
  onDeath() { if (this.M) this.fail('You were knocked out.'); },
  // Q2: replay a completed chapter from the full map. Same path as retry: stand at the contact, intro, then the steps.
  // pass() already pays 25% when save.done[idx] is set.
  replay(idx) {
    if (!this.on || this.M || this.cut || !this.save.done[idx]) return 'Not available right now';
    if (wanted > 0) return 'Lose the cops first';
    if (player.dead || player.seq) return 'Not now';
    const m = MISSIONS[idx];
    if (player.inCar) { player.inCar.player = false; player.inCar = null; }
    Object.assign(player, { hidden: false, under: false, vx: 0, vy: 0, roll: 0 });
    this.place(m.at.x - 40, m.at.y + 20); this.setOffer(idx, true); this.offerUpdate(); this.startMission(idx, true);
    return null;
  },
  cleanup() {
    const M = this.M; if (!M) return;
    for (const p of M.peds) { p.mission = false; p.target = false; if (!p.dead && p.gang) { p.gang = false; if (onScreen(p.x, p.y, 40)) { p.state = 'return'; startFlee(p, player.x, player.y, 8); } else p.gone = true; } }
    for (let i = peds.length - 1; i >= 0; i--) if (peds[i].gone || (peds[i].npc && peds[i] !== this.contact)) peds.splice(i, 1);
    for (const k in M.cars) { const c = M.cars[k]; c.mission = false; c.temp = true; if (c.ai && c.ai.mode === 'flee') c.ai.mode = 'traffic'; }
    for (const p of M.pk) { const i = pickups.indexOf(p); if (i >= 0) pickups.splice(i, 1); }
  },
  say(lines) { if (lines) for (const l of lines) this.subs.push({ who: l[0], text: l[1], t: 2.2 + l[1].length * 0.045 }); },
  // ----- cutscenes -----
  playCut(lines, focus, onEnd) {
    this.cut = { lines, i: 0, shown: 0, focus, onEnd, t: 0 }; TC_reset(); mouse.down = false;
    if (player.inCar) { player.inCar.thr = 0; player.inCar.brk = 1; }
  },
  cutUpdate(dt) {
    const C = this.cut; C.t += dt; const line = C.lines[C.i]; C.shown = Math.min(line[1].length, C.shown + dt * 48);
    if (keysPressed.Space || keysPressed.Enter || keysPressed.KeyF || keysPressed.KeyE) this.tap(-1, -1);
    if (keysPressed.Escape) this.skip();
    const c = this.contact;
    if (c && C.focus && !player.inCar && hyp(c.x - player.x, c.y - player.y) < 160) { player.a += wrapA(Math.atan2(c.y - player.y, c.x - player.x) - player.a) * Math.min(1, dt * 6); }
  },
  skipRect() { return { x: VW - 132, y: 14, w: 112, h: 40 }; },
  tap(x, y) {
    const C = this.cut; if (!C) return; const r = this.skipRect();
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) { this.skip(); return; }
    const line = C.lines[C.i]; if (C.shown < line[1].length) { C.shown = line[1].length; return; }
    SND.ui(); C.i++; C.shown = 0; if (C.i >= C.lines.length) this.endCut();
  },
  skip() { if (this.cut) { SND.uiBack(); this.endCut(); } },
  endCut() { const cb = this.cut.onEnd; this.cut = null; if (cb) cb(); },
  // ----- markers -----
  targets() {
    const out = [], M = this.M;
    if (!M) { if (this.offer >= 0 && !this.cut) { const m = MISSIONS[this.offer]; out.push({ x: m.at.x, y: m.at.y, k: 'contact', letter: CAST[m.who].letter, col: '#f2c14e', r: 30, route: true }); } return out; }
    const s = M.s; if (!s) return out;
    const carGoal = s.car && s.car !== 'any' ? M.cars[s.car] : null;
    if (s.t === 'goto') {
      if (carGoal && player.inCar !== carGoal && !carGoal.wreck) out.push({ x: carGoal.x, y: carGoal.y, k: 'car', col: '#5aa8ff', obj: carGoal, route: true });
      else out.push({ x: s.at.x, y: s.at.y, k: 'dest', col: '#f2c14e', r: s.r < 120 ? s.r : 0, route: true });
    } else if (s.t === 'enterCar' && carGoal) out.push({ x: carGoal.x, y: carGoal.y, k: 'car', col: '#5aa8ff', obj: carGoal, route: true });
    else if (s.t === 'collect' && s.p) out.push({ x: s.p.x, y: s.p.y, k: 'item', col: '#6fe06f', route: true });
    else if (s.t === 'gang' && s.list) { for (const p of s.list) if (!p.dead) out.push({ x: p.x, y: p.y, k: 'enemy', col: '#ff4a3a', obj: p }); }
    else if (s.t === 'chase') { const o = s.ped && !s.ped.dead ? s.ped : s.c; if (o) out.push({ x: o.x, y: o.y, k: o === s.c ? 'car' : 'enemy', col: '#ff4a3a', obj: o, route: false }); }
    return out;
  },
};
function TC_reset() { if (typeof touchReset === 'function') touchReset(); }

// ---------- mission steps ----------
const STEP = {
  tip: { instant: true, init(M, s) { if (s.key === 'hijack' && !STORY.tipShown.hijack) { STORY.tipShown.hijack = true; notify(touchOn() ? 'Tip: walk up to a car and tap HIJACK' : 'Tip: walk up to a car and press F'); } } },
  give: { instant: true, init(M, s) { const first = !player.owned[s.w]; player.owned[s.w] = true; player.ammo[s.w].res += s.ammo; if (player.ammo[s.w].mag === 0) { const n = Math.min(WEAP[s.w].mag, player.ammo[s.w].res); player.ammo[s.w].mag = n; player.ammo[s.w].res -= n; } notify((first ? 'New weapon: ' : 'Ammo: ') + WEAP[s.w].name); SND.ammo(); if (first) selectWeapon(s.w); } },
  wanted: { instant: true, init(M, s) { const h = [0, 1, 4, 9, 16, 26][s.n]; if (wanted < s.n) { heat = Math.max(heat, h); wanted = s.n; starPulse = 1.2; SND.star(s.n); } spotted(); } },
  say: { instant: true, init(M, s) { STORY.say(s.lines); } },
  alarm: { instant: true, init(M) { M.alarmT = 7; M.alarmBeat = 0; } },
  npc: { instant: true, init(M, s) { const p = makePed(CAST[s.key].look(), s.at.x, s.at.y, false); Object.assign(p, { npc: true, mission: true, state: 'npc', faceA: PI / 2, a: PI / 2 }); peds.push(p); M.npcs[s.key] = p; M.peds.push(p); } },
  spawnCar: { instant: true, init(M, s) {
    for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i]; if (!c.player && hyp(c.x - s.at.x, c.y - s.at.y) < 70) cars.splice(i, 1); }
    const c = makeCar(s.type, s.at.x, s.at.y, s.at.a, { parked: true, col: s.col }); c.mission = true; c.temp = false; c.hp *= 1.4;
    M.cars[s.key] = c; if (s.keep) M.keep = { c, name: s.keep };
  } },
  cut: { init(M, s) { STORY.playCut(s.lines, s.at, () => STORY.nextStep()); } },
  enterCar: { update(M, s) { s.need = ''; if (s.car === 'any') return !!player.inCar && !player.seq; return player.inCar === M.cars[s.car] && !player.seq; } },
  goto: { update(M, s) {
    const f = player.inCar || player; s.need = '';
    if (s.car === 'any' && !player.inCar) { s.need = 'Get a car.'; return false; }
    if (s.car && s.car !== 'any' && player.inCar !== M.cars[s.car]) { s.need = `Get back in ${M.keep ? M.keep.name : 'the car'}.`; return false; }
    return hyp(f.x - s.at.x, f.y - s.at.y) < s.r && !player.seq;
  } },
  lose: { update(M, s) { return wanted === 0; } },
  collect: {
    init(M, s) { const at = s.at === 'drop' ? (M.drop || { x: player.x, y: player.y }) : s.at; s.p = { x: at.x, y: at.y, type: 'pkg', label: s.label, t: 0, mission: true }; pickups.push(s.p); M.pk.push(s.p); },
    update(M, s) { return s.p.got; },
  },
  gang: {
    init(M, s) { s.list = s.spawn.map(g => { const p = spawnGang(s.at.x + g[0], s.at.y + g[1], g[2], s.aggro); M.peds.push(p); return p; }); },
    update(M, s) { return s.list.every(p => p.dead); },
  },
  chase: {
    init(M, s) {
      let c;
      if (s.car) { c = M.cars[s.car]; M.keep = null; } else { c = makeCar(s.type, s.from.x, s.from.y, s.from.a, { col: s.col }); }
      c.mission = true; c.temp = false; c.parked = false; c.sleep = false; c.hp = c.T.hp * (s.hp || 1);
      let look = gangLook();
      if (s.driver && M.npcs[s.driver]) { const n = M.npcs[s.driver]; look = n.look; const k = peds.indexOf(n); if (k >= 0) peds.splice(k, 1); delete M.npcs[s.driver]; }
      c.driver = { look, isCop: false }; c.crew = [];
      c.ai = { ni: 0, nj: 0, dir: 0, wp: [], lights: [], cruise: 330, mode: 'flee', panic: 0, target: s.to };
      reroute(c, s.to); s.c = c; s.look = look; s.far = 0; s.ped = null; M.cars.chase = c;
    },
    update(M, s, dt) {
      const c = s.c; s.need = '';
      if (c.driver && c.ai) {
        if (hyp(c.x - s.to.x, c.y - s.to.y) < 170) { STORY.fail(s.escape); return false; }
        const f = player.inCar || player, d = hyp(c.x - f.x, c.y - f.y);
        if (d > 1500) { s.far += dt; if (s.far > 7) { STORY.fail(s.escape); return false; } } else s.far = 0;
        if (s.far > 1) s.need = 'The target is getting away!';
        return false;
      }
      if (!s.ped) { s.ped = peds.find(p => p.look === s.look) || null; if (s.ped) { s.ped.mission = true; s.ped.target = true; s.ped.hp = Math.min(s.ped.hp, 60); M.peds.push(s.ped); } }
      if (s.ped && !s.ped.dead) { s.need = 'Finish the driver.'; return false; }
      const o = s.ped || c; M.drop = { x: o.x + 18, y: o.y + 12 };
      if (inBuilding(M.drop.x, M.drop.y, 4)) M.drop = { x: c.x, y: c.y };
      return true;
    },
  },
};

// ---------- drawing: world markers ----------
function drawMarkersGround() {
  if (!STORY.on) return;
  const T = STORY.targets();
  for (const m of T) {
    if (m.k !== 'dest' && m.k !== 'contact') continue;
    const r = m.r || 30, pul = 1 + Math.sin(gameTime * 4) * 0.06;
    ctx.fillStyle = m.k === 'contact' ? 'rgba(242,193,78,.22)' : 'rgba(242,193,78,.16)'; circ(ctx, m.x, m.y, r * pul); ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,110,.9)'; ctx.lineWidth = 2.5; circ(ctx, m.x, m.y, r * pul); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,214,110,.35)'; ctx.lineWidth = 1.5; circ(ctx, m.x, m.y, r * (0.55 + ((gameTime * 0.8) % 1) * 0.45)); ctx.stroke();
  }
}
function chevron(x, y, col, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = col; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-7, -9); ctx.lineTo(0, 0); ctx.lineTo(7, -9); ctx.lineTo(0, -5); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}
function drawMarkersOver(cx, cy) {
  if (!STORY.on) return;
  for (const m of STORY.targets()) {
    const h = (m.k === 'car' ? 62 : m.k === 'enemy' ? 40 : 70) + Math.sin(gameTime * 4 + m.x * 0.01) * 6, s = D_CAM / (D_CAM - h);
    const px = cx + (m.x - cx) * s, py = cy + (m.y - cy) * s;
    if (m.k === 'dest' || m.k === 'contact') {
      const g = ctx.createLinearGradient(m.x, m.y, px, py); g.addColorStop(0, 'rgba(255,210,100,.35)'); g.addColorStop(1, 'rgba(255,210,100,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 10; line(ctx, m.x, m.y, px, py);
    }
    if (m.k === 'contact') {
      ctx.fillStyle = '#f2c14e'; circ(ctx, px, py, 11); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#111'; ctx.font = `15px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(m.letter, px, py + 1); ctx.textBaseline = 'alphabetic';
    } else chevron(px, py, m.col, m.k === 'enemy' ? 1 : 1.4);
  }
}
// screen-edge arrow for the main objective when it is off screen
function drawObjectiveArrow() {
  if (!STORY.on || STORY.cut) return;
  const T = STORY.targets(); if (!T.length) return;
  const f = player.inCar || player; let m = T[0], bd = 1e9;
  for (const q of T) { const d = hyp(q.x - f.x, q.y - f.y); if (d < bd) { bd = d; m = q; } }
  const sx = VW / 2 + (m.x - cam.x) * cam.zoom, sy = VH / 2 + (m.y - cam.y) * cam.zoom, pad = 60;
  if (sx > pad && sx < VW - pad && sy > pad && sy < VH - pad) return;
  const a = Math.atan2(sy - VH / 2, sx - VW / 2), rx = VW / 2 - pad, ry = VH / 2 - pad;
  const k = Math.min(Math.abs(rx / (Math.cos(a) || 1e-6)), Math.abs(ry / (Math.sin(a) || 1e-6)));
  const x = VW / 2 + Math.cos(a) * k, y = VH / 2 + Math.sin(a) * k;
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = m.col; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -12); ctx.lineTo(-3, 0); ctx.lineTo(-8, 12); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.font = `13px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
  const t = Math.round(bd / 13) + ' m'; ctx.strokeText(t, x - Math.cos(a) * 26, y - Math.sin(a) * 26 + 4); ctx.fillText(t, x - Math.cos(a) * 26, y - Math.sin(a) * 26 + 4);
}
// minimap: route along the road grid and blips, clamped to the rim
function drawStoryMinimap(M, cx, cy, R, zoom, f) {
  if (!STORY.on) return;
  const T = STORY.targets();
  const r = T.find(t => t.route);
  if (r) {
    const i0 = nearIdx(XS, f.x), j0 = nearIdx(YS, f.y), i1 = nearIdx(XS, r.x), j1 = nearIdx(YS, r.y);
    const pts = Math.abs(XS[i0] - f.x) < Math.abs(YS[j0] - f.y)
      ? [[f.x, f.y], [XS[i0], f.y], [XS[i0], YS[j1]], [XS[i1], YS[j1]], [r.x, r.y]]
      : [[f.x, f.y], [f.x, YS[j0]], [XS[i1], YS[j0]], [XS[i1], YS[j1]], [r.x, r.y]];
    ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const path = () => { ctx.beginPath(); pts.forEach((p, k) => { const q = M(p[0], p[1]); if (k) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.stroke(); };
    path(); ctx.strokeStyle = r.col === '#f2c14e' ? '#f2c14e' : r.col; ctx.lineWidth = 3; path();
  }
  for (const t of T) {
    let q = M(t.x, t.y); const dx = q[0] - cx, dy = q[1] - cy, d = hyp(dx, dy), edge = d > R - 8;
    if (edge) q = [cx + dx / d * (R - 8), cy + dy / d * (R - 8)];
    ctx.fillStyle = t.col; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
    if (t.k === 'contact') { circ(ctx, q[0], q[1], 8); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#111'; ctx.font = `11px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t.letter, q[0], q[1] + 1); ctx.textBaseline = 'alphabetic'; }
    else if (t.k === 'enemy') { circ(ctx, q[0], q[1], edge ? 3.5 : 4); ctx.fill(); ctx.stroke(); }
    else { circ(ctx, q[0], q[1], edge ? 5 : 6); ctx.fill(); ctx.stroke(); }
  }
}

// ---------- drawing: story HUD ----------
function wrapText(text, maxW) {
  const words = text.split(' '), out = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
  if (cur) out.push(cur); return out;
}
function drawStoryHUD() {
  if (STORY.cut) { drawCut(); return; }
  const base = !touchOn() ? VH - 96 : oneHand() ? Math.max(200, VH - onePad().h - 34) : VH - stickR() * 2 - 70;
  // subtitles
  if (STORY.subs.length) {
    const s = STORY.subs[0], who = CAST[s.who];
    ctx.font = '600 18px system-ui, -apple-system, sans-serif'; const lines = wrapText(s.text, Math.min(640, VW * 0.6));
    let y = base - 34 - (lines.length - 1) * 24;
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    lines.forEach((l, k) => {
      const t = (k === 0 && who.name ? who.name + ': ' : '') + l;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(t, VW / 2, y);
      if (k === 0 && who.name) {
        const full = ctx.measureText(t).width, nameW = ctx.measureText(who.name + ': ').width, x0 = VW / 2 - full / 2;
        ctx.textAlign = 'left'; ctx.fillStyle = who.col; ctx.fillText(who.name + ': ', x0, y); ctx.fillStyle = '#fff'; ctx.fillText(l, x0 + nameW, y); ctx.textAlign = 'center';
      } else { ctx.fillStyle = '#fff'; ctx.fillText(t, VW / 2, y); }
      y += 24;
    });
  }
  // objective
  const obj = STORY.objective();
  if (obj && !STORY.banner) {
    ctx.font = `20px ${FONT}`; ctx.textAlign = 'center'; const w = ctx.measureText(obj).width + 34;
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(VW / 2 - w / 2, base - 18, w, 32);
    ctx.fillStyle = '#f2c14e'; ctx.fillRect(VW / 2 - w / 2, base - 18, 4, 32);
    ctx.fillStyle = '#fff'; ctx.fillText(obj, VW / 2, base + 5);
  }
  // mission title
  if (STORY.title) {
    const T = STORY.title, a = clamp(Math.min(T.t, 3.6 - T.t) * 2, 0, 1); ctx.globalAlpha = a;
    outlined(T.text.toUpperCase(), VW / 2, VH * 0.27, Math.min(64, VW * 0.08), '#f2c14e', 'center');
    outlined(T.sub, VW / 2, VH * 0.27 + 34, 20, '#fff', 'center'); ctx.globalAlpha = 1;
  }
  // pass / fail banner
  if (STORY.banner) {
    const B = STORY.banner, a = clamp(Math.min(B.t * 1.5, 1), 0, 1);
    ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(0, VH * 0.38 - 62, VW, 118);
    outlined(B.text, VW / 2, VH * 0.38 + 8, Math.min(78, VW * 0.09), B.col, 'center');
    if (B.sub) outlined(B.sub, VW / 2, VH * 0.38 + 44, 24, '#fff', 'center');
    ctx.globalAlpha = 1;
  }
}
function drawCut() {
  const C = STORY.cut, bh = Math.max(64, VH * 0.13);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, bh); ctx.fillRect(0, VH - bh - 40, VW, bh + 40);
  const line = C.lines[C.i], who = CAST[line[0]], text = line[1].slice(0, Math.floor(C.shown));
  const maxW = Math.min(820, VW - 80), x0 = VW / 2 - maxW / 2; let y = VH - bh - 40 + 34;
  if (who.name) { ctx.font = `22px ${FONT}`; ctx.textAlign = 'left'; ctx.fillStyle = who.col; ctx.fillText(who.name, x0, y); y += 30; }
  ctx.font = (who.name ? '' : 'italic ') + '19px system-ui, -apple-system, sans-serif'; ctx.fillStyle = who.name ? '#fff' : '#cfcfcf'; ctx.textAlign = 'left';
  for (const l of wrapText(text, maxW)) { ctx.fillText(l, x0, y); y += 26; }
  if (C.shown >= line[1].length) { ctx.font = '13px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.textAlign = 'right'; ctx.fillText((touchOn() ? 'Tap' : 'Click or press Space') + ' to continue  ▸', VW / 2 + maxW / 2, VH - 18); }
  const r = STORY.skipRect(); ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1.5; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w, r.h);
  ctx.font = `16px ${FONT}`; ctx.fillStyle = '#ddd'; ctx.textAlign = 'center'; ctx.fillText('SKIP  ▸▸', r.x + r.w / 2, r.y + 26);
}
