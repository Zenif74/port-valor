'use strict';
// ================= AUDIO: synthesized sound engine =================
// One-shot sounds are rendered once into buffers with OfflineAudioContext (cheap to play on tablets),
// then played through per-voice distance filtering, stereo panning, speed-of-sound delay and a shared reverb.
// Engine, tyres, siren, helicopter and city ambience are live loops; music is a small step sequencer.
let AC = null, muted = false;
const listener = { x: 0, y: 0, vx: 0, vy: 0 };
const AUD = { ready: false, bank: {}, voices: 0, bus: null, L: null, pan: false, verbMul: 1, duck: 1, amb: 3, sirPh: 0, fireT: 0, station: 0, inCarPrev: false, paused: false };
const C_SOUND = 4400; // speed of sound in world units per second (13 units = 1 m)
// ---- AUDIO: mixer and spatial tuning values (D8). Gains are linear, times in seconds, frequencies in Hz. ----
const AUDIO = {
  comp: { threshold: -15, knee: 12, ratio: 4, attack: 0.003, release: 0.25 }, // master bus compressor (dB, ratio, s)
  musicHP: 20, musicLP: 18000,       // music bus band limits; ducking and the radio "static" move these
  echo: { lp: 2400, fb: 0.38, out: 0.5 }, // music echo: feedback lowpass, feedback gain, return level
  verbOut: 0.6, verbDecay: 2.6,       // reverb return level; impulse decay exponent (length is Q.verb seconds)
  sfxRef: 300, sfxRoll: 1.7,          // distance attenuation: att = 1 / (1 + (d / ref) ^ roll)
  sfxLPStart: 260, sfxLP: [22000, 240, 650, 18000], // beyond LPStart, lowpass = clamp(a / (1 + d / b), min, max)
  sfxDelayStart: 350,                 // speed-of-sound delay only past this distance (C_SOUND units/s)
  sfxPan: 0.8, sfxPanPad: 150,        // stereo spread and the half-screen padding it is measured against
  sfxVerb: 0.22, sfxVerbNear: 0.45, sfxVerbFar: 550, sfxVerbMax: 1.6, // reverb send: verb * (near + min(max, d / far))
  sfxVary: 0.05, sfxFloor: 0.005,     // default pitch variation; gains below the floor are not played
  fade: { master: 0.05, sfx: 0.06, ui: 0.05, amb: 0.1, music: 0.15 }, // volume change time constants
};
function vol(x, y) { if (x === undefined) return 1; return clamp(1 - hyp(x - listener.x, y - listener.y) / 1700, 0, 1); }

function initAudio() {
  if (AC) { resumeAudio(); return; }
  const Ctor = window.AudioContext || window.webkitAudioContext; if (!Ctor) return;
  try { AC = new Ctor({ latencyHint: 'interactive' }); } catch (e) { try { AC = new Ctor(); } catch (e2) { AC = null; return; } }
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* not supported */ }
  try { const b = AC.createBuffer(1, 1, 22050), s = AC.createBufferSource(); s.buffer = b; s.connect(AC.destination); s.start(0); } catch (e) { /* iOS unlock */ }
  resumeAudio();
  AUD.pan = typeof AC.createStereoPanner === 'function';
  makeNoise(); buildBuses(); buildLoops();
  buildBank().then(() => { AUD.ready = true; });
}
function resumeAudio() { if (!AC || AC.state === 'running') return; try { const p = AC.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ } }
addEventListener('touchend', resumeAudio, { passive: true });
addEventListener('mousedown', resumeAudio);
document.addEventListener('visibilitychange', () => { if (!AC) return; if (document.hidden) { try { AC.suspend(); } catch (e) { /* ignore */ } } else resumeAudio(); });

// ---------- noise ----------
const NZ = { w: null, b: null, p: null };
function makeNoise() {
  const n = 44100 * 2; NZ.w = new Float32Array(n); NZ.b = new Float32Array(n); NZ.p = new Float32Array(n);
  let last = 0, b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1; NZ.w[i] = w;
    last = (last + 0.02 * w) / 1.02; NZ.b[i] = last * 3.5;
    b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; NZ.p[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
  }
  AUD.nw = bufFrom(AC, NZ.w); AUD.nb = bufFrom(AC, NZ.b); AUD.np = bufFrom(AC, NZ.p);
}
function bufFrom(c, arr) { const b = c.createBuffer(1, arr.length, 44100); b.getChannelData(0).set(arr); return b; }

// ---------- mixer ----------
function buildBuses() {
  const comp = AC.createDynamicsCompressor();
  const K = AUDIO.comp; comp.threshold.value = K.threshold; comp.knee.value = K.knee; comp.ratio.value = K.ratio; comp.attack.value = K.attack; comp.release.value = K.release;
  comp.connect(AC.destination);
  const master = AC.createGain(); master.connect(comp);
  const mk = to => { const g = AC.createGain(); g.connect(to); return g; };
  const sfx = mk(master), amb = mk(master), ui = mk(master);
  const music = AC.createGain(), mHP = AC.createBiquadFilter(), mLP = AC.createBiquadFilter();
  mHP.type = 'highpass'; mHP.frequency.value = AUDIO.musicHP; mLP.type = 'lowpass'; mLP.frequency.value = AUDIO.musicLP;
  music.connect(mHP); mHP.connect(mLP); mLP.connect(master);
  // music echo (dotted eighth)
  const echo = AC.createDelay(1.5), fb = AC.createGain(), eLP = AC.createBiquadFilter(), eOut = AC.createGain();
  eLP.type = 'lowpass'; eLP.frequency.value = AUDIO.echo.lp; fb.gain.value = AUDIO.echo.fb; eOut.gain.value = AUDIO.echo.out;
  echo.connect(eLP); eLP.connect(fb); fb.connect(echo); eLP.connect(eOut); eOut.connect(music);
  // reverb: generated impulse, longer on stronger devices
  const verb = AC.createConvolver(); verb.buffer = impulse(Q.verb, AUDIO.verbDecay);
  const verbIn = AC.createGain(), vOut = AC.createGain(); vOut.gain.value = AUDIO.verbOut;
  verbIn.connect(verb); verb.connect(vOut); vOut.connect(master);
  AUD.bus = { master, comp, sfx, amb, ui, music, mHP, mLP, echo, verbIn, vOut };
  applyVolumes();
}
function impulse(sec, decay) {
  const sr = AC.sampleRate, len = Math.floor(sr * sec), b = AC.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) { const t = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * Math.min(1, i / (sr * 0.015)); }
    for (let k = 0; k < 7; k++) { const i = Math.floor(sr * (0.009 + k * 0.016 + Math.random() * 0.007)); if (i < len) d[i] += (Math.random() < 0.5 ? -1 : 1) * (0.55 - k * 0.06); }
  }
  return b;
}
function applyVolumes() {
  if (!AC || !AUD.bus) return; const B = AUD.bus, t = AC.currentTime, inGame = AUD.paused ? 0 : 1;
  const F = AUDIO.fade;
  B.master.gain.setTargetAtTime(muted ? 0 : SET.master, t, F.master);
  B.sfx.gain.setTargetAtTime(SET.sfx * inGame, t, F.sfx); B.ui.gain.setTargetAtTime(SET.sfx, t, F.ui);
  B.amb.gain.setTargetAtTime(SET.amb * inGame, t, F.amb);
  B.music.gain.setTargetAtTime(SET.music * AUD.duck, t, F.music);
}
function setMuted(m) { muted = m; applyVolumes(); }
function audioPause(p) { AUD.paused = p; applyVolumes(); }

// ---------- offline synthesis helpers ----------
function offline(sec, build) {
  const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OC) return Promise.resolve(null);
  const sr = 44100; let oc;
  try { oc = new OC(1, Math.max(64, Math.ceil(sr * sec)), sr); } catch (e) { return Promise.resolve(null); }
  const X = { oc, out: oc.destination, W: bufFrom(oc, NZ.w), B: bufFrom(oc, NZ.b), P: bufFrom(oc, NZ.p) };
  try { build(X); } catch (e) { return Promise.resolve(null); }
  return new Promise(res => {
    oc.oncomplete = e => res(e.renderedBuffer);
    try { const p = oc.startRendering(); if (p && p.then) p.then(res, () => res(null)); } catch (e) { res(null); }
  });
}
function env(p, t, a, dur, peak, hold) {
  p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(peak, t + a);
  if (hold) p.setValueAtTime(peak, t + a + hold);
  p.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, a + (hold || 0) + 0.005));
}
function filt(X, type, f, q, f2, t, dur) {
  const b = X.oc.createBiquadFilter(); b.type = type; b.frequency.setValueAtTime(f, t || 0); b.Q.value = q || 0.7;
  if (f2) b.frequency.exponentialRampToValueAtTime(f2, (t || 0) + dur); return b;
}
// noise burst: {type,f,q,f2,g,a,hold,src:'w'|'b'|'p',to}
function nz(X, t, dur, o) {
  const s = X.oc.createBufferSource(); s.buffer = o.src === 'b' ? X.B : o.src === 'p' ? X.P : X.W;
  let n = s; if (o.type) { const f = filt(X, o.type, o.f, o.q, o.f2, t, dur); n.connect(f); n = f; }
  if (o.type2) { const f = filt(X, o.type2, o.f2b, o.q2); n.connect(f); n = f; }
  const g = X.oc.createGain(); env(g.gain, t, o.a || 0.0008, dur, o.g, o.hold); n.connect(g); g.connect(o.to || X.out);
  s.start(t, Math.random() * 1.2); s.stop(t + dur + 0.05);
}
// tone: {type,f,f2,ft,g,a,hold,lp,vib,vibF,to}
function tn(X, t, dur, o) {
  const os = X.oc.createOscillator(); os.type = o.type || 'sine'; os.frequency.setValueAtTime(o.f, t);
  if (o.f2) os.frequency.exponentialRampToValueAtTime(o.f2, t + (o.ft || dur));
  if (o.vib) { const l = X.oc.createOscillator(), lg = X.oc.createGain(); l.frequency.value = o.vibF || 30; lg.gain.value = o.vib; l.connect(lg); lg.connect(os.frequency); l.start(t); l.stop(t + dur + 0.05); }
  let n = os; if (o.lp) { const f = filt(X, 'lowpass', o.lp, o.q || 0.7); n.connect(f); n = f; }
  const g = X.oc.createGain(); env(g.gain, t, o.a || 0.002, dur, o.g, o.hold); n.connect(g); g.connect(o.to || X.out);
  os.start(t); os.stop(t + dur + 0.05);
}
function shaper(X, k, to) {
  const ws = X.oc.createWaveShaper(), n = 1024, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); }
  ws.curve = c; ws.connect(to || X.out); return ws;
}
function normalize(b, peak) {
  if (!b) return b; const d = b.getChannelData(0); let m = 0;
  for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > m) m = v; }
  if (m > 0) { const k = peak / m; for (let i = 0; i < d.length; i++) d[i] *= k; }
  return b;
}
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// ---------- the sound bank ----------
const BANK = {
  // weapons: crack + body + thump + tail, through soft saturation
  gun0: [0.9, X => { const d = shaper(X, 2.2); nz(X, 0, 0.05, { type: 'highpass', f: 1800, g: 1, to: d }); nz(X, 0, 0.13, { type: 'bandpass', f: 950, q: 0.9, g: 0.9, to: d }); tn(X, 0, 0.12, { f: 160, f2: 45, g: 0.9, to: d }); nz(X, 0.012, 0.7, { type: 'lowpass', f: 1500, f2: 260, g: 0.22 }); nz(X, 0.05, 0.03, { type: 'bandpass', f: 3800, q: 4, g: 0.25 }); }],
  gun1: [0.55, X => { const d = shaper(X, 2.4); nz(X, 0, 0.035, { type: 'highpass', f: 2400, g: 1, to: d }); nz(X, 0, 0.07, { type: 'bandpass', f: 1300, q: 1, g: 0.75, to: d }); tn(X, 0, 0.06, { f: 210, f2: 70, g: 0.6, to: d }); nz(X, 0.01, 0.4, { type: 'lowpass', f: 1900, f2: 380, g: 0.18 }); }],
  gun2: [1.3, X => { const d = shaper(X, 3); nz(X, 0, 0.06, { type: 'highpass', f: 1500, g: 1.1, to: d }); nz(X, 0, 0.17, { type: 'bandpass', f: 700, q: 0.8, g: 1, to: d }); tn(X, 0, 0.2, { f: 125, f2: 35, g: 1.1, to: d }); nz(X, 0.015, 1.1, { type: 'lowpass', f: 1100, f2: 180, g: 0.32, src: 'p' }); }],
  gun3: [1.5, X => { const d = shaper(X, 2.6); nz(X, 0, 0.06, { type: 'highpass', f: 1200, g: 1, to: d }); nz(X, 0, 0.38, { type: 'lowpass', f: 950, f2: 150, g: 1.2, src: 'p', to: d }); tn(X, 0, 0.36, { f: 92, f2: 28, g: 1.25, to: d }); nz(X, 0.02, 1.3, { type: 'lowpass', f: 750, f2: 140, g: 0.4, src: 'b' }); }],
  cop: [0.85, X => { const d = shaper(X, 2); nz(X, 0, 0.045, { type: 'highpass', f: 1600, g: 1, to: d }); nz(X, 0, 0.12, { type: 'bandpass', f: 1100, q: 1, g: 0.85, to: d }); tn(X, 0, 0.11, { f: 175, f2: 50, g: 0.8, to: d }); nz(X, 0.012, 0.6, { type: 'lowpass', f: 1300, f2: 260, g: 0.2 }); }],
  pump: [0.5, X => { nz(X, 0, 0.04, { type: 'bandpass', f: 2200, q: 3, g: 0.8 }); nz(X, 0.01, 0.12, { type: 'bandpass', f: 1500, q: 2, g: 0.25 }); nz(X, 0.22, 0.04, { type: 'bandpass', f: 2700, q: 3, g: 0.9 }); tn(X, 0.22, 0.04, { type: 'square', f: 300, f2: 190, g: 0.18, lp: 1500 }); }],
  magout: [0.32, X => { nz(X, 0, 0.02, { type: 'bandpass', f: 3000, q: 5, g: 0.7 }); nz(X, 0.02, 0.13, { type: 'bandpass', f: 1800, q: 2, g: 0.3 }); tn(X, 0.01, 0.03, { f: 900, f2: 650, g: 0.1 }); }],
  magin: [0.22, X => { nz(X, 0, 0.03, { type: 'bandpass', f: 2400, q: 3, g: 1 }); tn(X, 0, 0.045, { f: 260, f2: 120, g: 0.5 }); nz(X, 0.012, 0.02, { type: 'bandpass', f: 4200, q: 6, g: 0.4 }); }],
  rack: [0.36, X => { nz(X, 0, 0.08, { type: 'bandpass', f: 2000, f2: 3000, q: 3, g: 0.5 }); nz(X, 0.12, 0.03, { type: 'bandpass', f: 3100, q: 4, g: 1 }); tn(X, 0.12, 0.035, { f: 620, f2: 300, g: 0.3 }); }],
  dry: [0.09, X => { nz(X, 0, 0.015, { type: 'highpass', f: 3500, g: 0.8 }); tn(X, 0, 0.012, { f: 1800, g: 0.2 }); }],
  shell: [0.5, X => { tn(X, 0, 0.09, { f: 5200, g: 0.4 }); tn(X, 0.12, 0.06, { f: 6100, g: 0.25 }); tn(X, 0.22, 0.05, { f: 4800, g: 0.15 }); nz(X, 0, 0.01, { type: 'highpass', f: 6000, g: 0.3 }); }],
  // impacts
  punch1: [0.3, X => { tn(X, 0, 0.16, { f: 110, f2: 45, g: 1 }); nz(X, 0, 0.08, { type: 'lowpass', f: 700, g: 0.8 }); nz(X, 0, 0.03, { type: 'bandpass', f: 1600, q: 1.2, g: 0.7 }); }],
  punch2: [0.3, X => { tn(X, 0, 0.17, { f: 95, f2: 40, g: 1 }); nz(X, 0, 0.09, { type: 'lowpass', f: 600, g: 0.8 }); nz(X, 0, 0.035, { type: 'bandpass', f: 1250, q: 1.2, g: 0.8 }); }],
  whoosh: [0.22, X => { nz(X, 0, 0.17, { type: 'bandpass', f: 700, f2: 1900, q: 1.6, g: 0.55, a: 0.05 }); }],
  thud: [0.45, X => { tn(X, 0, 0.25, { f: 85, f2: 33, g: 1 }); nz(X, 0, 0.16, { type: 'lowpass', f: 480, g: 0.8, src: 'p' }); }],
  hitwall: [0.18, X => { nz(X, 0, 0.04, { type: 'highpass', f: 2500, g: 0.8 }); nz(X, 0, 0.07, { type: 'bandpass', f: 1000, q: 1, g: 0.45 }); }],
  hitmetal: [0.4, X => { tn(X, 0, 0.22, { type: 'triangle', f: 1800, g: 0.4 }); tn(X, 0, 0.16, { type: 'triangle', f: 2650, g: 0.25 }); nz(X, 0, 0.02, { type: 'highpass', f: 4000, g: 0.6 }); }],
  hitflesh: [0.22, X => { tn(X, 0, 0.08, { f: 140, f2: 60, g: 0.8 }); nz(X, 0, 0.06, { type: 'lowpass', f: 900, g: 0.7 }); nz(X, 0, 0.05, { type: 'bandpass', f: 420, q: 1, g: 0.4 }); }],
  ric1: [0.5, X => { nz(X, 0, 0.02, { type: 'highpass', f: 3000, g: 0.6 }); tn(X, 0.005, 0.38, { f: 3300, f2: 1400, g: 0.35, vib: 160, vibF: 42 }); }],
  ric2: [0.45, X => { nz(X, 0, 0.02, { type: 'highpass', f: 2600, g: 0.6 }); tn(X, 0.005, 0.32, { f: 2700, f2: 1800, g: 0.3, vib: 120, vibF: 55 }); }],
  whiz: [0.3, X => { nz(X, 0, 0.26, { type: 'bandpass', f: 2600, f2: 700, q: 3, g: 0.7, a: 0.09 }); }],
  // vehicles
  door: [0.5, X => { nz(X, 0, 0.022, { type: 'bandpass', f: 3200, q: 5, g: 0.65 }); tn(X, 0.03, 0.26, { type: 'sawtooth', f: 175, f2: 235, g: 0.08, lp: 900, q: 6 }); nz(X, 0.04, 0.05, { type: 'bandpass', f: 1800, q: 2, g: 0.15 }); }],
  slam: [0.65, X => { tn(X, 0, 0.3, { f: 70, f2: 32, g: 1 }); nz(X, 0, 0.26, { type: 'lowpass', f: 900, f2: 200, g: 0.9, src: 'p' }); nz(X, 0.02, 0.08, { type: 'bandpass', f: 2500, q: 2, g: 0.25 }); }],
  crash1: [1, X => { nz(X, 0, 0.32, { type: 'bandpass', f: 1200, q: 1.6, g: 0.9 }); for (const [f, d, g] of [[420, 0.42, 0.22], [637, 0.33, 0.16], [913, 0.26, 0.12]]) tn(X, 0, d, { type: 'triangle', f, g }); tn(X, 0, 0.22, { f: 90, f2: 35, g: 0.9 }); for (let i = 0; i < 6; i++) tn(X, 0.04 + Math.random() * 0.3, 0.05, { f: 3000 + Math.random() * 3500, g: 0.08 }); }],
  crash2: [1.7, X => { const d = shaper(X, 1.6); nz(X, 0, 0.6, { type: 'lowpass', f: 2200, f2: 300, g: 1, to: d }); nz(X, 0, 0.5, { type: 'bandpass', f: 700, q: 1, g: 0.8, src: 'p' }); tn(X, 0, 0.5, { f: 62, f2: 25, g: 1.2 }); for (const [f, dd] of [[300, 0.7], [470, 0.55], [760, 0.45], [1130, 0.35]]) tn(X, 0, dd, { type: 'triangle', f, g: 0.16 }); for (let i = 0; i < 9; i++) nz(X, 0.08 + Math.random() * 0.8, 0.05, { type: 'bandpass', f: 2000 + Math.random() * 2500, q: 3, g: 0.25 }); }],
  glass: [1.1, X => { nz(X, 0, 0.12, { type: 'highpass', f: 3000, g: 0.6 }); for (let i = 0; i < 22; i++) tn(X, Math.random() * 0.6, 0.06 + Math.random() * 0.12, { f: 2500 + Math.random() * 5500, g: 0.12 + Math.random() * 0.1 }); }],
  boom: [3.2, X => { const d = shaper(X, 2.2); nz(X, 0, 0.09, { type: 'highpass', f: 700, g: 1, to: d }); nz(X, 0, 2.6, { type: 'lowpass', f: 420, f2: 55, g: 1.4, src: 'b', to: d }); tn(X, 0, 1.7, { f: 56, f2: 18, g: 1.4, to: d }); nz(X, 0.02, 3, { type: 'lowpass', f: 130, g: 0.6, src: 'b' }); for (let i = 0; i < 46; i++) { const t = 0.08 + Math.pow(Math.random(), 1.6) * 2.4; nz(X, t, 0.012 + Math.random() * 0.03, { type: 'bandpass', f: 1800 + Math.random() * 3500, q: 2, g: 0.35 * (1 - t / 2.6) }); } }],
  crackle: [0.7, X => { for (let i = 0; i < 14; i++) nz(X, Math.random() * 0.6, 0.008 + Math.random() * 0.02, { type: 'bandpass', f: 1500 + Math.random() * 3500, q: 2, g: 0.3 + Math.random() * 0.4 }); }],
  horn2: [0.5, X => { tn(X, 0, 0.48, { type: 'square', f: 370, g: 0.3, hold: 0.38, lp: 1900 }); tn(X, 0, 0.48, { type: 'sawtooth', f: 466, g: 0.2, hold: 0.38, lp: 1700 }); }],
  shift: [0.18, X => { tn(X, 0, 0.12, { f: 95, f2: 48, g: 0.9 }); nz(X, 0, 0.05, { type: 'bandpass', f: 1400, q: 2, g: 0.35 }); nz(X, 0.01, 0.12, { type: 'lowpass', f: 380, g: 0.5, src: 'p' }); }],
  kerb: [0.22, X => { tn(X, 0, 0.16, { f: 70, f2: 38, g: 1 }); nz(X, 0, 0.1, { type: 'lowpass', f: 700, g: 0.7, src: 'p' }); nz(X, 0.06, 0.08, { type: 'lowpass', f: 500, g: 0.4, src: 'p' }); }],
  horn: [0.5, X => { tn(X, 0, 0.48, { type: 'square', f: 415, g: 0.32, hold: 0.38, lp: 2200 }); tn(X, 0, 0.48, { type: 'square', f: 523, g: 0.26, hold: 0.38, lp: 2200 }); }],
  alarm: [1.25, X => { for (let i = 0; i < 8; i++) tn(X, i * 0.15, 0.15, { type: 'square', f: i % 2 ? 1300 : 900, g: 0.35, hold: 0.12, lp: 2600 }); }],
  // footsteps
  step0: [0.13, X => { nz(X, 0, 0.05, { type: 'bandpass', f: 1100, q: 1.3, g: 0.6 }); nz(X, 0, 0.06, { type: 'lowpass', f: 300, g: 0.4 }); }],
  step1: [0.13, X => { nz(X, 0, 0.045, { type: 'bandpass', f: 1450, q: 1.3, g: 0.55 }); nz(X, 0, 0.05, { type: 'lowpass', f: 260, g: 0.45 }); }],
  step2: [0.13, X => { nz(X, 0, 0.05, { type: 'bandpass', f: 950, q: 1.1, g: 0.6 }); nz(X, 0, 0.06, { type: 'lowpass', f: 340, g: 0.35 }); }],
  // pickups and interface
  cash: [0.7, X => { tn(X, 0, 0.35, { f: 1568, g: 0.5 }); tn(X, 0.07, 0.3, { f: 2349, g: 0.3 }); tn(X, 0.07, 0.25, { f: 3136, g: 0.18 }); tn(X, 0.12, 0.4, { f: 1047, g: 0.3 }); nz(X, 0, 0.05, { type: 'highpass', f: 7000, g: 0.15 }); }],
  ammo: [0.35, X => { nz(X, 0, 0.03, { type: 'bandpass', f: 2600, q: 3, g: 0.8 }); for (let i = 0; i < 4; i++) nz(X, 0.05 + i * 0.04, 0.02, { type: 'bandpass', f: 3500 + i * 300, q: 5, g: 0.35 }); }],
  pkg: [0.7, X => { [523, 659, 784, 1047].forEach((f, i) => tn(X, i * 0.06, 0.25, { type: 'triangle', f, g: 0.4 })); }],
  star: [0.9, X => { for (const f of [196, 247, 294]) tn(X, 0, 0.3, { type: 'sawtooth', f, g: 0.22, lp: 1600 }); for (const f of [262, 330, 392]) tn(X, 0.16, 0.6, { type: 'sawtooth', f, g: 0.24, lp: 1800 }); tn(X, 0.16, 0.5, { f: 65, g: 0.5 }); }],
  starlost: [0.9, X => { [784, 659, 523].forEach((f, i) => tn(X, i * 0.11, 0.35, { type: 'triangle', f, g: 0.3 })); }],
  ui: [0.09, X => { tn(X, 0, 0.06, { type: 'triangle', f: 1350, g: 0.4 }); nz(X, 0, 0.01, { type: 'highpass', f: 5000, g: 0.2 }); }],
  uiback: [0.1, X => { tn(X, 0, 0.07, { type: 'triangle', f: 900, f2: 700, g: 0.35 }); }],
  radio: [1.5, X => { const bp = filt(X, 'bandpass', 1700, 0.9); bp.connect(X.out); nz(X, 0, 0.06, { type: 'highpass', f: 1500, g: 0.5 }); let t = 0.09; for (let i = 0; i < 9; i++) { const d = 0.05 + Math.random() * 0.1; nz(X, t, d, { type: 'bandpass', f: 800 + Math.random() * 1500, q: 4, g: 0.7, a: 0.01, to: bp }); t += d + 0.02 + Math.random() * 0.05; } nz(X, Math.min(1.35, t), 0.09, { type: 'highpass', f: 1500, g: 0.5 }); }],
  bark: [0.55, X => { for (const t of [0, 0.22]) { tn(X, t, 0.1, { type: 'sawtooth', f: 540, f2: 370, g: 0.7, lp: 1100, q: 2 }); nz(X, t, 0.07, { type: 'bandpass', f: 1200, q: 1.5, g: 0.3 }); } }],
  bird: [0.6, X => { tn(X, 0, 0.06, { f: 3200, f2: 4300, g: 0.3 }); tn(X, 0.1, 0.05, { f: 3600, f2: 4800, g: 0.25 }); tn(X, 0.22, 0.08, { f: 3000, f2: 3900, g: 0.3 }); }],
  farhorn: [0.7, X => { tn(X, 0, 0.55, { type: 'square', f: 350, g: 0.35, hold: 0.4, lp: 800 }); }],
  // music one-shots
  kick: [0.3, X => { tn(X, 0, 0.26, { f: 150, f2: 42, ft: 0.12, g: 1 }); nz(X, 0, 0.01, { type: 'highpass', f: 3000, g: 0.15 }); }],
  snare: [0.25, X => { nz(X, 0, 0.18, { type: 'bandpass', f: 1900, q: 0.8, g: 0.8 }); tn(X, 0, 0.09, { type: 'triangle', f: 190, f2: 150, g: 0.4 }); }],
  hat: [0.06, X => { nz(X, 0, 0.04, { type: 'highpass', f: 7500, g: 0.5 }); }],
  clap: [0.25, X => { for (let i = 0; i < 3; i++) nz(X, i * 0.012, 0.12, { type: 'bandpass', f: 1300, q: 1, g: 0.6 }); }],
  passed: [3.4, X => {
    const lead = [[0, 67, 0.15], [0.15, 72, 0.15], [0.3, 76, 0.15], [0.45, 79, 0.55], [1.1, 76, 0.18], [1.3, 79, 0.18], [1.5, 84, 1.5]];
    for (const [t, m, d] of lead) { tn(X, t, d + 0.1, { type: 'square', f: mtof(m), g: 0.16, lp: 3000, hold: d * 0.6 }); tn(X, t, d + 0.1, { type: 'sawtooth', f: mtof(m) * 1.005, g: 0.1, lp: 2200, hold: d * 0.6 }); }
    const pads = [[0, 1.0, [60, 64, 67]], [1.0, 0.5, [55, 59, 62]], [1.5, 1.8, [60, 64, 67, 72]]];
    for (const [t, d, ns] of pads) for (const m of ns) tn(X, t, d, { type: 'sawtooth', f: mtof(m), g: 0.07, lp: 1400, a: 0.03, hold: d * 0.7 });
    for (const [t, m, d] of [[0, 36, 1], [1, 31, 0.5], [1.5, 36, 1.8]]) tn(X, t, d, { type: 'triangle', f: mtof(m), g: 0.45, hold: d * 0.6 });
    for (const t of [0, 0.45, 1.1, 1.5]) tn(X, t, 0.25, { f: 150, f2: 42, ft: 0.12, g: 0.7 });
    nz(X, 1.5, 1.6, { type: 'highpass', f: 6000, g: 0.25 });
  }],
  failed: [2.6, X => { tn(X, 0, 2.2, { type: 'sawtooth', f: 220, f2: 104, g: 0.22, lp: 900 }); tn(X, 0, 2.2, { type: 'sawtooth', f: 233, f2: 110, g: 0.18, lp: 900 }); tn(X, 0, 1.6, { f: 70, f2: 30, g: 0.8 }); nz(X, 0, 1.5, { type: 'lowpass', f: 400, f2: 80, g: 0.4, src: 'b' }); }],
  wasted: [3.2, X => { nz(X, 0, 0.8, { type: 'highpass', f: 1500, g: 0.3, a: 0.7 }); tn(X, 0.8, 2.3, { f: 82, f2: 28, g: 1 }); nz(X, 0.8, 2.2, { type: 'lowpass', f: 320, f2: 50, g: 0.7, src: 'b' }); tn(X, 0.8, 2.3, { type: 'sawtooth', f: 110, f2: 55, g: 0.12, lp: 600 }); }],
};
async function buildBank() {
  for (const k in BANK) {
    const [dur, fn] = BANK[k];
    const b = await offline(dur, fn);
    if (b) AUD.bank[k] = normalize(b, 0.9);
  }
}

// ---------- voices ----------
// o: { g, rate, vary, verb, delay, ref, bus, force }
function sfx(name, x, y, o) {
  if (!AC || !AUD.ready || AC.state !== 'running') return null;
  const b = AUD.bank[name]; if (!b) return null; o = o || {};
  if (AUD.voices >= Q.voices && !o.force) return null;
  let d = 0, pan = 0, att = 1; const A = AUDIO;
  if (x !== undefined) {
    const dx = x - listener.x, dy = y - listener.y; d = hyp(dx, dy);
    att = 1 / (1 + Math.pow(d / (o.ref || A.sfxRef), A.sfxRoll));
    pan = clamp(dx / (VW / 2 / Math.max(0.3, cam.zoom) + A.sfxPanPad), -1, 1) * A.sfxPan;
  }
  const gain = (o.g === undefined ? 1 : o.g) * att; if (gain < A.sfxFloor) return null;
  const t = AC.currentTime + (o.delay || 0) + (d > A.sfxDelayStart ? (d - A.sfxDelayStart) / C_SOUND : 0);
  const s = AC.createBufferSource(); s.buffer = b;
  s.playbackRate.value = (o.rate || 1) * (1 + (o.vary === undefined ? A.sfxVary : o.vary) * (Math.random() * 2 - 1));
  const g = AC.createGain(); g.gain.value = gain; s.connect(g);
  const nodes = [s, g]; let n = g;
  if (d > A.sfxLPStart) { const f = AC.createBiquadFilter(), L = A.sfxLP; f.type = 'lowpass'; f.frequency.value = clamp(L[0] / (1 + d / L[1]), L[2], L[3]); n.connect(f); n = f; nodes.push(f); }
  if (AUD.pan && Math.abs(pan) > 0.03) { const p = AC.createStereoPanner(); p.pan.value = pan; n.connect(p); n = p; nodes.push(p); }
  n.connect(o.bus || AUD.bus.sfx);
  const vs = (o.verb === undefined ? A.sfxVerb : o.verb) * (A.sfxVerbNear + Math.min(A.sfxVerbMax, d / A.sfxVerbFar)) * AUD.verbMul;
  if (vs > 0.01) { const sg = AC.createGain(); sg.gain.value = vs; n.connect(sg); sg.connect(AUD.bus.verbIn); nodes.push(sg); }
  AUD.voices++;
  s.onended = () => { AUD.voices--; for (const k of nodes) { try { k.disconnect(); } catch (e) { /* already gone */ } } };
  s.start(t);
  return s;
}
const UIO = () => ({ bus: AUD.bus && AUD.bus.ui, verb: 0, force: true, vary: 0 });
const SND = {
  shot(k, x, y) {
    sfx('gun' + k, x, y, { g: [0.85, 0.72, 1, 1.05][k], verb: 0.4, ref: 420, vary: 0.04, force: true });
    if (k === 3) sfx('pump', x, y, { delay: 0.42, g: 0.7, verb: 0.1 });
  },
  shell(x, y) { sfx('shell', x, y, { g: 0.22, delay: rand(0.28, 0.42), vary: 0.15, verb: 0.05 }); },
  copShot(x, y) { sfx('cop', x, y, { g: 0.8, verb: 0.4, ref: 420 }); },
  gangShot(w, x, y) { sfx(w === 1 ? 'gun1' : w === 2 ? 'gun2' : 'cop', x, y, { g: 0.75, verb: 0.4, ref: 420, rate: 0.94 }); },
  impact(kind, x, y) {
    if (kind === 'wall') sfx(Math.random() < 0.28 ? (Math.random() < 0.5 ? 'ric1' : 'ric2') : 'hitwall', x, y, { g: 0.55, vary: 0.12 });
    else if (kind === 'car') sfx('hitmetal', x, y, { g: 0.5, vary: 0.15 });
    else sfx('hitflesh', x, y, { g: 0.6, vary: 0.1, verb: 0.05 });
  },
  whiz(x, y) { sfx('whiz', x, y, { g: 0.55, verb: 0, vary: 0.25 }); },
  punch(x, y) { sfx(Math.random() < 0.5 ? 'punch1' : 'punch2', x, y, { g: 1, verb: 0.15 }); },
  whoosh(x, y) { sfx('whoosh', x, y, { g: 0.5, verb: 0.05, vary: 0.15 }); },
  door(x, y) { sfx('door', x, y, { g: 0.85, verb: 0.1 }); },
  slam(x, y) { sfx('slam', x, y, { g: 0.95, verb: 0.18 }); },
  crash(v, x, y) { const h = v > 300; sfx(h ? 'crash2' : 'crash1', x, y, { g: clamp(v / 450, 0.3, 1.1), verb: 0.25 }); if (h && Math.random() < 0.5) sfx('glass', x, y, { g: 0.45, delay: 0.03 }); },
  boom(x, y) { sfx('boom', x, y, { g: 1.35, verb: 0.55, ref: 700, force: true }); sfx('glass', x, y, { g: 0.45, delay: 0.12 }); },
  cash() { sfx('cash', undefined, undefined, Object.assign(UIO(), { g: 0.55, vary: 0.03 })); },
  ammo() { sfx('ammo', undefined, undefined, Object.assign(UIO(), { g: 0.7 })); },
  pkg() { sfx('pkg', undefined, undefined, Object.assign(UIO(), { g: 0.6 })); },
  click() { sfx('dry', undefined, undefined, { g: 0.6, verb: 0 }); },
  reload(k) {
    if (k === undefined) k = player.cur; if (k < 0) return; const r = WEAP[k].reload;
    if (k === 3) { for (let i = 0; i < 3; i++) sfx('magin', undefined, undefined, { g: 0.5, delay: 0.2 + i * r * 0.22, verb: 0.05, rate: 0.8 }); sfx('pump', undefined, undefined, { g: 0.7, delay: r * 0.82, verb: 0.05 }); return; }
    sfx('magout', undefined, undefined, { g: 0.6, verb: 0.05 }); sfx('magin', undefined, undefined, { g: 0.7, delay: r * 0.55, verb: 0.05 }); sfx('rack', undefined, undefined, { g: 0.6, delay: r * 0.82, verb: 0.05 });
  },
  // horns differ by car: type sets the pitch, the car id picks one of two horns and a fixed small detune
  horn(x, y, c) { const r = c ? (HORN_RATE[c.type] || 1) * (1 + ((c.id * 37) % 9 - 4) * 0.01) : 1; sfx(c && c.id % 2 ? 'horn2' : 'horn', x, y, { g: 0.75, verb: 0.15, vary: c ? 0 : 0.02, rate: r }); },
  shift(x, y) { sfx('shift', x, y, { g: 0.4, verb: 0, vary: 0.06 }); },
  kerb(x, y, v) { if (AUD.kerbT > 0) return; AUD.kerbT = 0.12; sfx('kerb', x, y, { g: Math.min(0.7, 0.2 + v / 900), verb: 0.02, vary: 0.1 }); },
  alarm(x, y) { sfx('alarm', x, y, { g: 0.7, verb: 0.2, vary: 0 }); },
  thud(x, y) { sfx('thud', x, y, { g: 0.9, verb: 0.1 }); },
  step(x, y, run) { sfx('step' + ri(0, 2), x, y, { g: run ? 0.32 : 0.2, verb: 0.03, vary: 0.12 }); },
  star(n) { sfx('star', undefined, undefined, Object.assign(UIO(), { g: 0.55, rate: Math.pow(2, ((n || 1) - 1) / 12) })); /* a semitone higher per star */ setTimeout(() => sfx('radio', undefined, undefined, { g: 0.28, verb: 0.05, bus: AUD.bus && AUD.bus.amb }), 700); },
  starLost() { sfx('starlost', undefined, undefined, Object.assign(UIO(), { g: 0.5 })); },
  ui() { sfx('ui', undefined, undefined, Object.assign(UIO(), { g: 0.45 })); },
  uiBack() { sfx('uiback', undefined, undefined, Object.assign(UIO(), { g: 0.45 })); },
  passed() { duckMusic(0.15, 3.6); sfx('passed', undefined, undefined, Object.assign(UIO(), { g: 0.8 })); },
  failed() { duckMusic(0.2, 3); sfx('failed', undefined, undefined, Object.assign(UIO(), { g: 0.7 })); },
  wasted() { sfx('wasted', undefined, undefined, Object.assign(UIO(), { g: 0.85 })); },
};
function duckMusic(to, sec) { AUD.duck = to; applyVolumes(); clearTimeout(AUD.duckTO); AUD.duckTO = setTimeout(() => { AUD.duck = 1; applyVolumes(); }, sec * 1000); }

// ---------- live loops ----------
function osc(type, f) { const o = AC.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; }
function gainN(v) { const g = AC.createGain(); g.gain.value = v; return g; }
function bq(type, f, q) { const b = AC.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || 0.7; return b; }
function loopNoise(buf) { const s = AC.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random()); return s; }
function panN() { return AUD.pan ? AC.createStereoPanner() : AC.createGain(); }
function buildLoops() {
  const B = AUD.bus, L = {};
  // engine: two detuned saws + sub square through a resonant low-pass, amplitude-modulated at the firing rate
  { const g = gainN(0), lp = bq('lowpass', 600, 2.5), am = gainN(0.75), o1 = osc('sawtooth', 50), o2 = osc('sawtooth', 50.4), sub = osc('square', 25), sg = gainN(0.55), lfo = osc('square', 12), lg = gainN(0.22);
    o1.connect(lp); o2.connect(lp); sub.connect(sg); sg.connect(lp); lp.connect(am); am.connect(g); g.connect(B.sfx); lfo.connect(lg); lg.connect(am.gain);
    const n = loopNoise(AUD.np), nf = bq('bandpass', 900, 1), ng = gainN(0); n.connect(nf); nf.connect(ng); ng.connect(g); // intake hiss
    L.eng = { g, lp, o1, o2, sub, sg, lfo, ng, rpm: 800, gear: 0 }; }
  // tyre screech
  { const n = loopNoise(AUD.nw), f1 = bq('bandpass', 1900, 7), f2 = bq('bandpass', 2750, 6), g = gainN(0); n.connect(f1); n.connect(f2); f1.connect(g); f2.connect(g); g.connect(B.sfx); L.tyre = { g, f1, f2 }; }
  // siren
  { const o = osc('sawtooth', 700), o2 = osc('square', 702), lp = bq('lowpass', 2400, 1), og = gainN(0.4), g = gainN(0), p = panN(), vs = gainN(0.25);
    o.connect(lp); o2.connect(og); og.connect(lp); lp.connect(g); g.connect(p); p.connect(B.sfx); p.connect(vs); vs.connect(B.verbIn); L.siren = { o, o2, lp, g, p }; }
  // helicopter: low noise chopped at blade-pass rate plus a thump
  { const n = loopNoise(AUD.nb), lp = bq('lowpass', 480, 1), am = gainN(0.5), lfo = osc('sawtooth', 11), lg = gainN(0.5), th = osc('sine', 48), tg = gainN(0.35), g = gainN(0), p = panN();
    n.connect(lp); lp.connect(am); th.connect(tg); tg.connect(am); lfo.connect(lg); lg.connect(am.gain); am.connect(g); g.connect(p); p.connect(B.sfx); L.heli = { g, p, lfo }; }
  // city: traffic rumble + air
  { const n = loopNoise(AUD.nb), lp = bq('lowpass', 280, 0.8), g = gainN(0); n.connect(lp); lp.connect(g); g.connect(B.amb); L.city = { g, lp }; }
  { const n = loopNoise(AUD.np), bp = bq('bandpass', 520, 0.5), g = gainN(0); n.connect(bp); bp.connect(g); g.connect(B.amb); L.air = { g }; }
  AUD.L = L;
}
const HORN_RATE = { sport: 1.18, hatch: 1.1, taxi: 1.04, van: 0.82, swat: 0.74, pickup: 0.9, suv: 0.92, muscle: 0.86, police: 0.95 };
// engine model (pass 2, Phase 2): gears with hysteresis, a shift thump and a short throttle cut on upshifts
AUDIO.engine = {
  gears: [0.2, 0.38, 0.57, 0.77, 1.02], // top of each gear as a fraction of the car's top speed
  idle: 850, red: 6200,  // rpm range inside a gear
  up: 5700, down: 2300,  // shift points (rpm); hysteresis keeps it from hunting
  cut: 0.09,             // throttle cut on an upshift, s
  launchRpm: 3200,       // clutch slip from rest at full throttle
  gain: 0.085, load: 0.085, overrun: 0.6, // base level, extra at full load, level multiplier off throttle at speed
  tyre: 0.22,            // tyre screech level at slip amount 1
};
const ENGINE = { sport: [1.25, 1.35, 0.95], muscle: [0.78, 0.9, 1.25], van: [0.7, 0.7, 0.9], swat: [0.62, 0.7, 1.05], suv: [0.86, 0.9, 1], pickup: [0.8, 0.85, 1.05], police: [1.05, 1.1, 1.05], hatch: [1.12, 1.05, 0.85] };
function tri(x) { const f = x - Math.floor(x); return f < 0.5 ? f * 2 : 2 - f * 2; }
function audioUpdate(dt) {
  if (!AC || !AUD.L) return;
  const L = AUD.L, t = AC.currentTime, playing = started && !paused;
  if (AUD.kerbT > 0) AUD.kerbT -= dt;
  musicTick();
  const f = player.inCar || player;
  // listener velocity (for doppler)
  listener.vx = player.inCar ? player.inCar.vx : 0; listener.vy = player.inCar ? player.inCar.vy : 0;
  AUD.verbMul = [1.35, 1, 0.55][distAt(listener.x, listener.y)];
  // --- engine & tyres
  const c = playing && !player.dead ? player.inCar : null, E = L.eng;
  if (c && !c.wreck) {
    const ch = ENGINE[c.type] || [1, 1, 1], EA = AUDIO.engine, G = EA.gears, s = Math.abs(c.speed), top = c.T.max * (HANDLING.player.topMul || 1), r = clamp(s / top, 0, 1.05);
    if (E.car !== c) { E.car = c; E.gear = 0; E.cutT = 0; }
    let gear = E.gear || 0;
    const rpmIn = g => { const lo = g ? G[g - 1] : 0; return EA.idle + clamp((r - lo * 0.55) / (G[g] - lo * 0.55), 0, 1.06) * (EA.red - EA.idle); };
    if (c.speed < -8) gear = 0;
    else { while (gear < G.length - 1 && rpmIn(gear) > EA.up && c.thr > 0) { gear++; E.cutT = EA.cut; SND.shift(c.x, c.y); }
      while (gear > 0 && rpmIn(gear) < EA.down) gear--; }
    E.gear = gear;
    let rpm = c.speed < -8 ? 1100 + s * 7 : rpmIn(gear);
    if (c.thr > 0 && gear === 0 && s < 60) rpm = Math.max(rpm, EA.launchRpm * (0.6 + 0.4 * c.thr)); // clutch slip off the line
    if (c.hb && c.thr > 0) rpm = Math.max(rpm, 4600 + 300 * Math.sin(t * 40)); // bouncing off the limiter
    E.rpm = lerp(E.rpm, rpm, Math.min(1, dt * (rpm > E.rpm ? 6 : 10)));
    if (E.cutT > 0) E.cutT -= dt;
    const load = c.thr > 0 && E.cutT <= 0 ? c.thr * (0.55 + 0.45 * (1 - r)) : 0, over = c.thr <= 0 && s > 60;
    const fq = E.rpm / 30 * ch[0];
    E.o1.frequency.setTargetAtTime(fq, t, 0.03); E.o2.frequency.setTargetAtTime(fq * 1.008, t, 0.03); E.sub.frequency.setTargetAtTime(fq / 2, t, 0.03); E.lfo.frequency.setTargetAtTime(fq / 2, t, 0.03);
    E.lp.frequency.setTargetAtTime(260 + E.rpm * 0.22 * (0.85 + load * 1.1) * ch[1], t, 0.05);
    E.g.gain.setTargetAtTime((EA.gain + EA.load * load) * (over ? EA.overrun : 1) * ch[2], t, E.cutT > 0 ? 0.015 : 0.08);
    E.ng.gain.setTargetAtTime(load > 0 ? 0.03 + load * 0.04 + r * 0.04 : 0.012, t, 0.1);
    // tyres: the same slip amount that draws skid marks and smoke
    const slip = Math.abs(c.lat || 0), sk = clamp(c.slip || 0, 0, 1);
    L.tyre.g.gain.setTargetAtTime(sk * EA.tyre, t, 0.04); L.tyre.f1.frequency.setTargetAtTime(1650 + slip * 1.2 + s * 0.4, t, 0.1); L.tyre.f2.frequency.setTargetAtTime(2600 + slip * 0.8, t, 0.1);
  } else { E.g.gain.setTargetAtTime(0, t, 0.08); E.ng.gain.setTargetAtTime(0, t, 0.08); L.tyre.g.gain.setTargetAtTime(0, t, 0.05); }
  // --- siren (nearest active), with doppler shift and stereo position
  let sc = null, sd = 1e9;
  if (playing) for (const k of activeCars) if (k.siren && !k.wreck && k.sirMode !== 'off') { const d = hyp(k.x - listener.x, k.y - listener.y); if (d < sd) { sd = d; sc = k; } }
  if (sc && sd < 2200) {
    // siren states: wail while en route, yelp when on the player's tail, hi-lo for SWAT; the player's own cruiser wails
    AUD.sirPh += dt; const mode = sc === player.inCar ? 'wail' : (sc.sirMode || (sd < 380 ? 'yelp' : 'wail'));
    if (mode !== AUD.sirMode) { AUD.sirMode = mode; AUD.sirPh = 0; }
    const base = mode === 'yelp' ? 820 + 520 * tri(AUD.sirPh * 3.1) : mode === 'hilo' ? (Math.floor(AUD.sirPh / 0.42) % 2 ? 760 : 980) : 720 + 560 * (0.5 - 0.5 * Math.cos(AUD.sirPh * TAU / 4.4));
    const ux = sd > 1 ? (listener.x - sc.x) / sd : 0, uy = sd > 1 ? (listener.y - sc.y) / sd : 0;
    const vs = sc === player.inCar ? 0 : sc.vx * ux + sc.vy * uy, vl = sc === player.inCar ? 0 : listener.vx * ux + listener.vy * uy;
    const dop = clamp((C_SOUND - vl) / (C_SOUND - vs), 0.8, 1.25);
    L.siren.o.frequency.setTargetAtTime(base * dop, t, 0.02); L.siren.o2.frequency.setTargetAtTime(base * dop * 1.003, t, 0.02);
    L.siren.lp.frequency.setTargetAtTime(clamp(9000 / (1 + sd / 300), 700, 4000), t, 0.1);
    L.siren.g.gain.setTargetAtTime((sc === player.inCar ? 0.06 : 0.13) / (1 + Math.pow(sd / 380, 1.5)), t, 0.08);
    if (AUD.pan) L.siren.p.pan.setTargetAtTime(clamp((sc.x - listener.x) / 600, -0.85, 0.85), t, 0.08);
  } else L.siren.g.gain.setTargetAtTime(0, t, 0.15);
  // --- helicopter
  if (playing && heli) {
    const d = hyp(heli.x - listener.x, heli.y - listener.y);
    L.heli.g.gain.setTargetAtTime((heli.dead ? 0.35 : 0.5) / (1 + Math.pow(d / 450, 1.6)), t, 0.15);
    L.heli.lfo.frequency.setTargetAtTime(heli.dead ? 7 : 11, t, 0.3);
    if (AUD.pan) L.heli.p.pan.setTargetAtTime(clamp((heli.x - listener.x) / 700, -0.85, 0.85), t, 0.1);
  } else L.heli.g.gain.setTargetAtTime(0, t, 0.3);
  // --- city ambience
  const dist = distAt(listener.x, listener.y);
  let traffic = 0; for (const k of activeCars) { if (k.sleep || k.player) continue; const d = hyp(k.x - listener.x, k.y - listener.y); if (d < 600) traffic += (1 - d / 600) * Math.min(1, Math.abs(k.speed) / 300); }
  const inside = player.inCar ? 0.55 : 1;
  L.city.g.gain.setTargetAtTime(([0.2, 0.13, 0.06][dist] + Math.min(1, traffic * 0.3) * 0.16) * inside, t, 0.4);
  L.air.g.gain.setTargetAtTime([0.025, 0.035, 0.05][dist] * inside, t, 0.6);
  // occasional distant events
  if (playing || !started) {
    AUD.amb -= dt;
    if (AUD.amb <= 0) {
      AUD.amb = rand(2.5, 7);
      const a = rand(0, TAU), r = rand(350, 900), x = listener.x + Math.cos(a) * r, y = listener.y + Math.sin(a) * r, o = { bus: AUD.bus.amb, g: 0.8, verb: 0.5 };
      const roll = Math.random();
      if (dist === 0) sfx(roll < 0.6 ? 'farhorn' : 'horn', x, y, o);
      else if (dist === 1) sfx(roll < 0.55 ? 'bird' : 'farhorn', x, y, o);
      else sfx(roll < 0.6 ? 'bird' : roll < 0.9 ? 'bark' : 'farhorn', x, y, o);
    }
    // burning cars crackle
    AUD.fireT -= dt;
    if (AUD.fireT <= 0) { AUD.fireT = rand(0.25, 0.5); for (const k of activeCars) if ((k.burning || k.fireT > 0) && hyp(k.x - listener.x, k.y - listener.y) < 700) { sfx('crackle', k.x, k.y, { g: 0.5, vary: 0.2 }); break; } }
  }
  // --- radio: music in cars, menu theme on the title screen
  if (!started) musicPlay('menu', false);
  else if (paused) { /* keep whatever was playing */ }
  else if (playing && player.inCar && !player.dead) {
    if (!AUD.inCarPrev) { AUD.inCarPrev = true; if (AUD.station < 2) notify('Radio: ' + STATIONS[AUD.station].name); }
    if (AUD.station < 2) musicPlay(STATIONS[AUD.station].song, true); else musicStop();
  } else { AUD.inCarPrev = false; musicStop(); }
}
function cycleStation() { AUD.station = (AUD.station + 1) % 3; notify(AUD.station < 2 ? 'Radio: ' + STATIONS[AUD.station].name : 'Radio off'); SND.ui(); }

// ---------- music: a small step sequencer ----------
const STATIONS = [{ name: 'VALOR FM', song: 'drive' }, { name: 'NIGHT SHIFT 98.1', song: 'night' }];
const SONGS = {
  menu: { bpm: 90, chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], bass: [45, 41, 36, 43], bp: 'x..x..x.x..x..x.', arp: '0120120120120120', k: 'x.........x.....', s: '....x.......x...', h: '..x...x...x...x.', pad: 1 },
  drive: { bpm: 112, chords: [[52, 55, 59], [48, 52, 55], [55, 59, 62], [50, 54, 57]], bass: [40, 36, 43, 38], bp: 'x.xxx.xxx.xxx.x.', arp: '0121012101210121', k: 'x...x...x...x...', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', pad: 0.6 },
  night: { bpm: 84, chords: [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]], bass: [38, 34, 41, 36], bp: 'x.....x...x.....', arp: '0.2.1.2.0.2.1.2.', k: 'x.....x...x.....', s: '....x.......x..x', h: '..x...x...x...xx', pad: 1 },
};
const SEQ = { song: null, name: '', next: 0, step: 0, radio: false };
function musicPlay(name, radio) {
  if (!AC || !AUD.ready) return;
  if (SEQ.name === name) { setRadio(radio); return; }
  SEQ.name = name; SEQ.song = SONGS[name]; SEQ.step = 0; SEQ.next = AC.currentTime + 0.12; setRadio(radio);
}
function musicStop() { SEQ.song = null; SEQ.name = ''; }
function setRadio(r) {
  if (SEQ.radio === r || !AUD.bus) return; SEQ.radio = r; const t = AC.currentTime;
  AUD.bus.mLP.frequency.setTargetAtTime(r ? 3400 : 18000, t, 0.1); AUD.bus.mHP.frequency.setTargetAtTime(r ? 160 : 20, t, 0.1);
}
function musicTick() {
  if (!SEQ.song || !AUD.ready || AC.state !== 'running') return;
  const S = SEQ.song, sd = 60 / S.bpm / 4;
  if (SEQ.next < AC.currentTime - 0.3) SEQ.next = AC.currentTime + 0.05; // after a stall, resync instead of bursting
  while (SEQ.next < AC.currentTime + 0.25) { playStep(S, SEQ.step, SEQ.next, sd); SEQ.next += sd; SEQ.step++; }
}
function mVoice(type, f, t, dur, g, lpF, toEcho, a) {
  const o = AC.createOscillator(); o.type = type; o.frequency.value = f;
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(lpF, t);
  const gg = AC.createGain(); env(gg.gain, t, a || 0.005, dur, g);
  o.connect(lp); lp.connect(gg); gg.connect(AUD.bus.music); if (toEcho) gg.connect(AUD.bus.echo);
  o.start(t); o.stop(t + dur + 0.05);
  o.onended = () => { try { gg.disconnect(); lp.disconnect(); } catch (e) { /* gone */ } };
  return lp;
}
function mHit(name, t, g) {
  const b = AUD.bank[name]; if (!b) return; const s = AC.createBufferSource(), gg = AC.createGain(); s.buffer = b; gg.gain.value = g;
  s.connect(gg); gg.connect(AUD.bus.music); s.start(t); s.onended = () => { try { gg.disconnect(); } catch (e) { /* gone */ } };
}
function playStep(S, step, t, sd) {
  const i = step % 16, bar = Math.floor(step / 16) % S.chords.length, ch = S.chords[bar];
  if (i === 0 && S.pad) for (const m of ch) { mVoice('sawtooth', mtof(m), t, sd * 16, 0.035 * S.pad, 1100, false, 0.35); mVoice('sawtooth', mtof(m) * 1.006, t, sd * 16, 0.03 * S.pad, 900, false, 0.4); }
  if (S.bp[i] === 'x') { const lp = mVoice('sawtooth', mtof(S.bass[bar]), t, sd * 1.8, 0.16, 700); lp.frequency.exponentialRampToValueAtTime(160, t + sd * 1.6); }
  const ai = S.arp[i]; if (ai !== '.' && ai !== undefined && step >= 32) mVoice(i % 4 === 0 ? 'square' : 'triangle', mtof(ch[+ai] + 12), t, sd * 1.4, 0.045, 2600, true);
  if (S.k[i] === 'x') mHit('kick', t, 0.55);
  if (S.s[i] === 'x' && step >= 16) mHit(S === SONGS.night ? 'clap' : 'snare', t, 0.35);
  if (S.h[i] === 'x' && step >= 16) mHit('hat', t, i % 2 ? 0.12 : 0.2);
}
