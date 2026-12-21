'use strict';
// Same-behaviour check for refactors: seeds Math.random, stops the animation loop, then steps update() at a fixed
// 1/60 s through a scripted drive (car) and walk (on foot) in free roam, and prints a hash of every car, ped and the player.
// Two builds that behave the same print the same hash.  Usage: node tests/determinism.js
const { open } = require('./lib');
// before any game script: seed Math.random and keep the game loop from ever running, so nothing random happens before the script
const INIT = `localStorage.clear();
  let s = 20261220; Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => (cb && cb.name === 'frame' ? 0 : raf(cb));`;
(async () => {
  const { b, p, errs } = await open({ init: INIT, wait: 500 });
  const out = await p.evaluate(() => {
    startGame('free'); UID = 0; CUID = 0; gameTime = 0; lightT = 0; spawnT = 0; zoomMul = 1; timeScale = 1;
    cam.x = player.x; cam.y = player.y; cam.zoom = 1; cam.shake = 0; mouse.x = VW / 2 + 200; mouse.y = VH / 2; heat = 0; wanted = 0;
    const dt = 1 / 60, K = keys, script = [];
    const step = n => { for (let i = 0; i < n; i++) { update(dt); for (const k in keysPressed) delete keysPressed[k]; } };
    const hash = () => { let h = 0; const add = v => { h = (h * 31 + Math.round(v * 1000)) | 0; };
      for (const c of cars) { add(c.x); add(c.y); add(c.a); add(c.vx); add(c.vy); add(c.steer); }
      for (const q of peds) { add(q.x); add(q.y); add(q.a); } add(player.x); add(player.y); add(player.a); add(cam.x); add(cam.y); add(cam.zoom); return h; };
    // on foot: walk east then north-east, sprinting
    K.KeyD = true; step(90); K.KeyW = true; K.ShiftLeft = true; step(60); K.KeyD = K.KeyW = K.ShiftLeft = false; step(20); script.push(['walk', hash()]);
    // in a car: full throttle, a left turn, a handbrake turn, braking, reverse
    const c = makeCar('sedan', player.x + 30, player.y, 0); c.parked = false; c.sleep = false; player.inCar = c; c.player = true; player.hidden = true;
    K.KeyW = true; step(150); K.KeyA = true; step(40); K.KeyA = false; step(30); K.Space = true; K.KeyD = true; step(35); K.Space = false; step(40); K.KeyD = false;
    K.KeyW = false; K.KeyS = true; step(80); step(60); K.KeyS = false; step(40);
    script.push(['drive', hash(), Math.round(c.x), Math.round(c.y), +c.a.toFixed(3)]);
    // collision: drive into the nearest building face
    c.x = XS[5] + 300; c.y = YS[5] + LANE; c.a = PI / 2; c.vx = 0; c.vy = 0; K.KeyW = true; step(120); K.KeyW = false; step(60);
    script.push(['crash', hash(), Math.round(c.x), Math.round(c.y), Math.round(c.hp)]);
    return script;
  });
  console.log(JSON.stringify(out), errs.length ? errs : '');
  await b.close();
})();
