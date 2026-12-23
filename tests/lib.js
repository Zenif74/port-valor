'use strict';
// Shared helpers for the Port Valor Playwright checks (desktop Chromium, 1024x768).
// Run from the repo root with the static server up:  python3 -m http.server 8765
// Playwright: set PV_PLAYWRIGHT to a playwright package path if it is not resolvable by require('playwright').
const path = require('path');
function loadPW() {
  const tries = [process.env.PV_PLAYWRIGHT, 'playwright', '/home/zenif74/.npm/_npx/e41f203b7505f1fb/node_modules/playwright'].filter(Boolean);
  for (const t of tries) { try { return require(t); } catch (e) { /* next */ } }
  throw new Error('Playwright not found: set PV_PLAYWRIGHT=/path/to/node_modules/playwright');
}
const { chromium } = loadPW();
const BASE = process.env.PV_URL || 'http://localhost:8765/';
const SHOTS = path.join(__dirname, '..', 'shots', 'pass2');

// open the game; o.init = init script, o.touch = touch emulation, o.wait = ms after load, o.ctx = extra browser-context options (viewport, userAgent)
async function open(o = {}) {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext(Object.assign({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1, hasTouch: !!o.touch }, o.ctx || {}));
  // time to menu: DOMContentLoaded fires after all 11 scripts ran; the next animation frame is the first frame drawn with the menu up
  await ctx.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const chk = () => { if (document.querySelector('#nav button')) requestAnimationFrame(() => { window.__tMenu = performance.now(); }); else requestAnimationFrame(chk); };
      chk();
    });
  });
  if (o.init) await ctx.addInitScript(o.init);
  // offline: fail every request that is not to the game server (Google Fonts), so startup timing measures the game, not the network
  if (o.offline) await ctx.route(u => !u.href.startsWith(BASE), r => r.abort());
  const p = await ctx.newPage(); p.setDefaultTimeout(o.timeout || 15000); const errs = [], logs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); logs.push(m.text()); });
  await p.goto(BASE + (o.q || ''));
  await p.waitForFunction(() => window.__tMenu > 0, null, { timeout: 20000 });
  await p.waitForTimeout(o.wait || 800);
  return { b, ctx, p, errs, logs };
}
const gfx = g => `if (!sessionStorage.__gfx) { const s = JSON.parse(localStorage.getItem('pv.settings') || '{}'); s.gfx = '${g}'; localStorage.setItem('pv.settings', JSON.stringify(s)); sessionStorage.__gfx = 1; }`;
async function free(p) { await p.evaluate(() => startGame('free')); await p.waitForTimeout(800); }
// teleport the player (or their car) and repopulate around it
async function tp(p, x, y) { await p.evaluate(([x, y]) => { const f = player.inCar || player; f.x = x; f.y = y; cam.x = x; cam.y = y; populate(x, y); }, [x, y]); await p.waitForTimeout(900); }
// JS ms per frame: wraps the global frame() so every call (update + render + audio + save) is timed
async function timeFrames(p) { await p.evaluate(() => { if (window.__ft) return; window.__ft = []; const of = window.frame; window.frame = function (n) { const t = performance.now(); of(n); window.__ft.push(performance.now() - t); }; }); }
async function frameStats(p, ms) {
  await p.evaluate(() => { window.__ft.length = 0; }); await p.waitForTimeout(ms);
  return p.evaluate(() => { const a = window.__ft.slice().sort((x, y) => x - y); return { mean: a.reduce((s, v) => s + v, 0) / a.length, p95: a[Math.floor(a.length * 0.95)], n: a.length }; });
}
// six fixed spots per district, the same spots DECISIONS.md used for phases 3 and 7
const SPOTS = { downtown: [[2, 4], [4, 5], [6, 7], [8, 6], [3, 8], [9, 9]], uptown: [[1, 0], [3, 1], [5, 2], [7, 0], [9, 2], [10, 1]], suburbs: [[1, 10], [3, 11], [5, 12], [7, 10], [9, 13], [2, 13]], coast: [[0, 1], [0, 3], [0, 6], [0, 9], [0, 12], [0, 13]] };
async function districtFrames(p, settle = 900, ms = 1500) {
  await timeFrames(p); const res = {};
  for (const k in SPOTS) {
    let s = 0, s95 = 0;
    for (const [i, j] of SPOTS[k]) {
      const [x, y] = await p.evaluate(([i, j, c]) => [c ? XS[0] - 380 : XS[i] + PO, YS[j] + 20], [i, j, k === 'coast']);
      await tp(p, x, y); await p.waitForTimeout(settle);
      const r = await frameStats(p, ms); s += r.mean; s95 += r.p95;
    }
    res[k] = { mean: +(s / SPOTS[k].length).toFixed(2), p95: +(s95 / SPOTS[k].length).toFixed(2) };
  }
  return res;
}
async function shot(p, name) { require('fs').mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, name + '.png') }); }
const median = a => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
// small pass/fail recorder for the behaviour tests: const T = suite('name'); T.ok('claim', condition, info); T.done();
// a failed claim or a page error makes the script exit with code 1
const CLEAN = "if (!sessionStorage.__clean) { localStorage.clear(); sessionStorage.__clean = 1; }";
// SEEDED makes Math.random repeat from run to run; MANUAL(p) hands the game loop to the test: from then on only __pvAdvance moves it
const SEEDED = `{ let s = 20261222; window.__reseed = () => { s = 20261222; }; Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }`;
const MANUAL = p => p.evaluate(() => { __pvAdvance(0); if (window.__reseed) __reseed(); }); // the menu ran for a varying number of frames: start the numbers over
function suite(name) {
  let fails = 0, n = 0;
  const T = {
    ok(claim, pass, info) { n++; if (!pass) fails++; console.log(`${pass ? 'PASS' : 'FAIL'}  ${claim}${info === undefined ? '' : '  ' + JSON.stringify(info)}`); return !!pass; },
    // run one group on its own fresh page; an exception or a page error counts as a failure of that group
    async page(group, o, fn) {
      const h = await open(Object.assign({ init: CLEAN, wait: 300 }, o));
      let tm; const limit = new Promise((_, no) => { tm = setTimeout(() => no(new Error('group took over 60 s')), o.limit || 60000); });
      try { await Promise.race([fn(h.p, h), limit]); } catch (e) { T.ok(group + ' (threw)', false, String(e).slice(0, 400)); }
      clearTimeout(tm);
      const errs = h.errs.filter(e => !/ERR_FAILED|ERR_INTERNET|Failed to load resource/.test(e));
      if (errs.length) T.ok(group + ' (page errors)', false, errs.slice(0, 3));
      await h.b.close();
    },
    done() { console.log(`${name}: ${n - fails}/${n} passed`); process.exit(fails ? 1 : 0); },
  };
  return T;
}
// A static server that behaves like GitHub Pages: folders answer with index.html, a folder without its slash redirects, 404 otherwise.
// mount: the folder of the site the files appear under, as a project repository does ('/port-valor/').
function serve(root, mount = '/') {
  const http = require('http'), fs = require('fs'), MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', m4a: 'audio/mp4', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml' };
  const socks = new Set(), srv = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(root, u.slice(mount.length - 1)); const end = (c, h, d) => { r.writeHead(c, h); r.end(d); };
    if (u + '/' === mount) return end(301, { location: mount }); if (!u.startsWith(mount) || !f.startsWith(root)) return end(404, {}); try { if (fs.statSync(f).isDirectory()) { if (!u.endsWith('/')) return end(301, { location: u + '/' }); f = path.join(f, 'index.html'); } } catch (e) { return end(404, {}); }
    fs.readFile(f, (e, d) => e ? end(404, {}) : end(200, { 'content-type': MIME[f.split('.').pop()] || 'text/plain' }, d));
  });
  srv.on('connection', s => { socks.add(s); s.on('close', () => socks.delete(s)); });
  return new Promise(res => srv.listen(0, () => res({ url: `http://localhost:${srv.address().port}/`, close() { srv.close(); for (const s of socks) s.destroy(); } })));
}

module.exports = { MANUAL, SEEDED, serve, CLEAN, suite, chromium, open, gfx, free, tp, timeFrames, frameStats, districtFrames, shot, median, SPOTS, BASE };
