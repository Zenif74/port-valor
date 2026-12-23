'use strict';
// Lets OpenPlaytest (a Python game-QA tool) patrol the game: it speaks that tool's loopback protocol (openplaytest-rpc 1.1, one JSON
// message per line) on one side and drives the page with Playwright on the other. Listens on 127.0.0.1 only and wants a token.
// Usage: see "Harness commands" in DECISIONS.md.  OPENPLAYTEST_ADAPTER_TOKEN=... node tests/openplaytest-bridge.js [port]
const net = require('net'), { open, CLEAN } = require('./lib');
const PORT = +process.argv[2] || 19731, TOKEN = process.env.OPENPLAYTEST_ADAPTER_TOKEN || '';
if (TOKEN.length < 16) { console.error('set OPENPLAYTEST_ADAPTER_TOKEN to a random string of 16 characters or more'); process.exit(2); }
(async () => {
  let h = await open({ init: CLEAN, wait: 300, offline: true }), sent = 0;
  h.b.on('disconnected', () => process.exit(0)); // Playwright closes the browser when this program is told to stop, but leaves the program running
  const wait = ms => h.p.waitForTimeout(ms), probe = () => h.p.evaluate(() => Object.assign(__pvProbe(), { fps: PERF.shown, mem: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null }));
  const buttons = () => h.p.evaluate(() => [...document.querySelectorAll('#nav button, #panel button')].filter(b => b.offsetParent).map(b => { const r = b.getBoundingClientRect(); return { id: b.dataset.k || b.textContent.trim(), role: 'button', name: b.textContent.trim().slice(0, 60), text: b.textContent.trim().slice(0, 60), visible: true, enabled: !b.disabled, bounds: [r.x, r.y, r.width, r.height].map(Math.round) }; }));
  const ACT = {
    async fresh() { await h.p.evaluate(() => { started = false; localStorage.clear(); }); await h.p.reload(); await h.p.waitForFunction(() => window.__tMenu > 0); await wait(300); }, // back to the title screen with no save, so every patrol of a batch starts alike
    async click(a) { await h.p.click(`#nav [data-k="${String(a.id).replace(/\W/g, '')}"], #panel [data-k="${String(a.id).replace(/\W/g, '')}"]`, { timeout: 3000 }); await wait(400); },
    async press(a) { await h.p.keyboard.press(a.key); await wait(a.ms || 200); },
    async hold(a) { for (const k of a.keys) await h.p.keyboard.down(k); await wait(Math.min(20000, a.ms || 1000)); for (const k of a.keys) await h.p.keyboard.up(k); },
    async fire(a) { await h.p.mouse.move(a.x || 700, a.y || 380); await h.p.mouse.down(); await wait(a.ms || 100); await h.p.mouse.up(); },
  };
  const RPC = {
    ping: async () => ({ pong: true, protocol_version: '1.1', engine: 'web', capabilities: Object.keys(RPC) }),
    get_state: async () => { const q = await probe(); return { ts: Date.now() / 1000, scene: q.state, position: [q.x, q.y, 0], fps: q.fps, memory_mb: q.mem, active_panels: q.overlay ? [q.overlay] : [], ui_tree: [], extra: q }; },
    dump_ui: async () => ({ elements: await buttons() }),
    invoke_action: async a => { const f = ACT[a.action] || (a.action === 'click_element' && ACT.click); if (!f) return { ok: false, detail: 'unknown action ' + a.action }; await f(a); return { ok: true }; },
    drain_errors: async () => { const e = h.errs.slice(sent).filter(m => !/ERR_FAILED/.test(m)); sent = h.errs.length; return { errors: e.map(m => ({ ts: Date.now() / 1000, source: 'client', level: 'ERROR', message: String(m).slice(0, 2000) })) }; },
    get_frame_stats: async () => { const q = await probe(); return { fps: q.fps, memory_mb: q.mem }; },
    capture_frame: async () => { const d = await h.p.screenshot(); return { ok: true, format: 'png', width: d.readUInt32BE(16), height: d.readUInt32BE(20), data_b64: d.toString('base64') }; },
    reload_or_relogin: async () => { await h.p.reload(); await h.p.waitForFunction(() => window.__tMenu > 0); await h.p.click('#nav [data-k="continue"]', { timeout: 3000 }); await wait(500); return { ok: true }; },
    shutdown: async () => { setTimeout(async () => { await h.b.close(); process.exit(0); }, 100); return { ok: true }; },
  };
  let line = Promise.resolve(); // one request at a time: they share one page
  net.createServer(s => {
    let buf = ''; s.on('error', () => {}); s.on('data', d => {
      buf += d; if (buf.length > 65536) return s.destroy(); let i;
      while ((i = buf.indexOf('\n')) >= 0) { const raw = buf.slice(0, i); buf = buf.slice(i + 1); line = line.then(async () => {
        let m; try { m = JSON.parse(raw); } catch (e) { return s.destroy(); } let r;
        if (m.token !== TOKEN) r = { id: m.id, ok: false, error: 'bad token' }; else if (!RPC[m.method]) r = { id: m.id, ok: false, error: 'unknown method' };
        else { try { r = { id: m.id, ok: true, result: await RPC[m.method](m.params || {}) }; } catch (e) { r = { id: m.id, ok: false, error: String(e).slice(0, 300) }; } }
        if (!s.destroyed) s.write(JSON.stringify(r) + '\n');
      }); }
    });
  }).listen(PORT, '127.0.0.1', () => console.log('bridge ready on 127.0.0.1:' + PORT));
})().catch(e => { console.error(e); process.exit(1); });
