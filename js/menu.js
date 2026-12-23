'use strict';
// ================= MENUS: title screen, story chapters, settings, pause, retry =================
const UI = { ctx: 'title', panel: null, confirm: false };
const $ = id => document.getElementById(id);
const escH = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function navItems() {
  if (UI.ctx === 'resume') return [['continue', 'Continue'], ['newgame', 'New game']];
  if (UI.ctx === 'title') return [['story', 'Story'], ['free', 'Free roam'], ['daily', 'Daily run'], ['settings', 'Settings'], ['help', 'How to play']];
  if (UI.ctx === 'daily') return [['again', 'Run again'], ['quit', 'Done']];
  const L = [['resume', 'Resume'], ['progress', 'Progress']];
  if (gameMode === 'daily') L.push(['again', 'Start the run again']);
  if (STORY.M) L.push(['restart', 'Restart mission']);
  L.push(['settings', 'Settings'], ['help', 'How to play'], ['quit', 'Quit to title']);
  return L;
}
function renderNav() {
  $('nav').innerHTML = navItems().map(([k, t]) => `<button data-k="${k}" class="${UI.panel === k ? 'sel' : ''}">${t}</button>`).join('');
  $('ui').classList.toggle('pause', UI.ctx === 'pause'); $('ui').classList.toggle('resume', UI.ctx === 'resume');
  $('logo').innerHTML = UI.ctx === 'pause' ? 'PAUSED' : 'PORT <span>VALOR</span>';
  $('tag').textContent = UI.ctx === 'pause' ? (STORY.M ? `Chapter ${STORY.M.idx + 1}: ${STORY.M.def.title}` : gameMode === 'story' ? 'Story mode' : gameMode === 'daily' ? 'Daily run' : 'Free roam') : UI.ctx === 'daily' ? 'Daily run · ' + DAILY.day : UI.ctx === 'resume' ? resumeLine() : 'Downtown · Uptown · Suburbs · Coast';
}
function setPanel(k) {
  UI.panel = k; UI.confirm = false; const P = $('panel');
  if (!k) { P.classList.remove('on'); P.innerHTML = ''; renderNav(); return; }
  P.innerHTML = k === 'progress' ? progressPanel() : k === 'daily' ? dailyPanel() : k === 'free' ? freePanel() : k === 'story' ? storyPanel() : k === 'settings' ? settingsPanel() : helpPanel();
  P.classList.add('on'); renderNav();
}
// ---------- progress ----------
const pct = k => Math.round(clamp(k, 0, 1) * 100);
function meter(id, name, right, k) { return `<div class="meter" data-m="${id}"><b>${name}</b><span>${right}</span><div><i style="width:${pct(k)}%"></i></div></div>`; }
function carIcon(t, on) { const c = CT[t], w = c.l * 0.95, h = c.w * 0.95, x = 36 - w / 2, y = 18 - h / 2, col = on ? { taxi: '#e0b020', police: '#e8eaee', swat: '#3a4048', sport: '#d4af37', muscle: '#8f3f3f' }[t] || '#7f9fbf' : '#3a3d42'; return `<svg viewBox="0 0 72 36" width="72" height="36" aria-hidden="true"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${col}"/><rect x="${x + w * 0.24}" y="${y + 3}" width="${w * 0.48}" height="${h - 6}" rx="4" fill="rgba(0,0,0,.45)"/></svg>`; }
function progressPanel() {
  const r = rankOf(PROG.xp), got = Object.keys(PROG.cars).length, all = UNLOCKS.length;
  const cars = UNLOCKS.map(([n, t]) => { const on = PROG.jobs >= n, left = n - PROG.jobs; return `<button data-k="car" data-car="${t}" class="${on ? 'open' : 'lock'}" ${on ? '' : 'disabled'}>${carIcon(t, on || PROG.cars[t])}<b>${CT[t].name}</b><small>${on ? 'Call it in' : `${left} more job${left > 1 ? 's' : ''}`}${PROG.cars[t] ? ' · driven' : ''}</small></button>`; }).join('');
  const t = profTier(), prof = started ? `<p class="note" id="prof"><b>Criminal profile: ${PROF.tiers[t]}.</b> ${['Clean work. Nobody gets hurt.', 'A few people got in the way.', 'People have started to recognise you, and the police push harder.', 'Most people run when they see you. The police send extra cars.', 'Everyone knows your face. This one stays with you.'][t]}</p>` : '';
  return `<h2>Progress</h2>${prof}${meter('rank', 'Rank ' + r.r, `${r.left} XP to rank ${r.r + 1}`, r.k)}
  <h3>District control</h3><div class="ctl">${AREAS.map((a, i) => meter('ctl-' + i, a, (PROG.control[i] >= 100 ? 'Yours' : `${100 - PROG.control[i]}% to go`) + (started && DIST[i] >= DISTM.tense ? ' \u00b7 ' + distWord(DIST[i]) : ''), PROG.control[i] / 100)).join('')}</div>
  <h3>Cars · ${got} of ${all} driven</h3><div class="cars">${cars}</div><p class="note">Jobs: pass a chapter, clear a gang corner, lose a chase of two stars or more, or finish a mystery call.</p>`;
}
function renderNext() { // "Next: ..." on the pause menu and on the first screen
  const on = UI.ctx === 'pause' || UI.ctx === 'resume', e = $('nextup'); e.classList.toggle('on', on); if (!on) return;
  const g = nextGoal(); e.querySelector('p').textContent = 'Next: ' + g.text; e.querySelector('i').style.width = Math.max(4, pct(g.k)) + '%';
}
function dailyPanel() {
  const b = dailyBest() || { score: 0, stars: 0, cash: 0, time: 0 }, st = n => `${n} star${n === 1 ? '' : 's'}`;
  return `<h2>${DAILY.isBest ? 'New best today' : 'Run over'}</h2><p class="sub">${dailyScore().toLocaleString('en-US')} points</p>
  <dl class="score"><dt>Reached</dt><dd>${st(DAILY.stars)}</dd><dt>Earned</dt><dd>$${DAILY.cash.toLocaleString('en-US')}</dd><dt>Survived</dt><dd>${mmss(DAILY.t)}</dd><dt>Best today</dt><dd>${b.score.toLocaleString('en-US')} points · ${st(b.stars)}</dd></dl>
  <textarea id="shareT" readonly rows="3" aria-label="Result to share">${escH(dailyText())}</textarea><button class="big" data-k="copy">Copy result<small id="copyS">Paste it anywhere</small></button><p class="note">Score: 1,000 a star, $1 a point, 5 points a second. Same start for everyone today. Best scores stay on this device.</p>`;
}
function copyResult() {
  const done = ok => { const s = $('copyS'); if (s) s.textContent = ok ? 'Copied' : 'Select the text above to copy it'; };
  const old = () => { const t = $('shareT'); t.focus(); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* not allowed */ } done(ok); };
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(dailyText()).then(() => done(true), old); else old(); } catch (e) { old(); }
}
function resumeLine() { // what Continue goes back to
  const m = savedMode(), s = STORE.save(m === 'story' ? 'pv.story' : 'pv.free') || {}, at = s.pos && openGround(s.pos.x, s.pos.y);
  return `${m === 'story' ? 'Story' : 'Free roam'} · $${(s.money || 0).toLocaleString('en-US')}${at ? ' · ' + areaName(at.x, at.y) : ''}`;
}
function freePanel() {
  const f = STORE.save('pv.free') || {};
  return `<h2>Free roam</h2><p class="sub">You have a saved wallet with $${(f.money || 0).toLocaleString('en-US')}.</p><button class="big" data-k="freekeep">Keep my cash and guns<small>Start downtown with what you have</small></button><button class="big alt" data-k="freefresh">Start from zero<small>$250 and bare hands. The saved wallet is replaced.</small></button>`;
}
function storyPanel() {
  const sv = STORY.load(), done = MISSIONS.filter((m, i) => sv.done[i]).length, n = STORY.next();
  // D7: progress only. One Begin button enters the world at the current contact (Q1); chapters start by walking
  // into the contact's marker, and finished ones are replayed from the full map (Q2), never from this menu.
  const who = i => CAST[MISSIONS[i].who].name[0] + CAST[MISSIONS[i].who].name.slice(1).toLowerCase();
  const cont = n >= 0 ? `<button class="big" data-k="begin">Begin<small>${done ? 'Next up' : 'First up'}: chapter ${n + 1}, ${escH(MISSIONS[n].title)} · find ${who(n)} at ${MISSIONS[n].who === 'dez' ? 'the garage' : 'the diner'}</small></button>`
    : `<button class="big" data-k="begin">Roam as Cal<small>Story complete · $${sv.money.toLocaleString('en-US')} saved</small></button>`;
  const rows = MISSIONS.map((m, i) => {
    const st = sv.done[i] ? 'done' : i === n ? 'next' : 'locked';
    const tag = st === 'done' ? 'Complete' : st === 'next' ? 'Up next' : 'Locked';
    return `<li class="${st}"><span class="n">${i + 1}</span><span class="t">${escH(m.title)}<small>${who(i)} · ${m.area}</small></span><span class="lockt">${tag}</span></li>`;
  }).join('');
  const danger = UI.confirm ? '<span>Erase all story progress and money?</span><button data-k="wipe">Erase and start over</button><button data-k="nowipe" style="border-color:#555;color:#ddd">Cancel</button>'
    : (done ? '<button data-k="newstory">Start over</button>' : '');
  return `<h2>Story</h2><p class="sub">Cal Reyes comes home to settle a score. ${done} of ${MISSIONS.length} chapters complete.</p>${cont}<ol class="ch">${rows}</ol><p class="note">Chapters start in the city: walk into the contact's yellow marker. Replay a finished chapter from the map (tap the minimap).</p><div class="danger">${danger}</div>`;
}
function seg(key, opts) { return `<div class="seg" data-set="${key}">${opts.map(([v, t]) => `<button data-v="${v}" class="${String(SET[key]) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`; }
function range(key, min, max, step) { return `<input type="range" id="s-${key}" data-range="${key}" min="${min}" max="${max}" step="${step}" value="${SET[key]}" aria-label="${key}">`; }
function settingsPanel() {
  const gNote = SET.gfx === 'auto' ? `Auto is using ${Q.name} quality${RS < 1 ? ` at ${Math.round(RS * 100)}% resolution` : ''}. It steps down by itself if the game slows.` : `${Q.name} quality is fixed. Pick Auto to let the game adjust itself.`;
  return `<h2>Settings</h2><p class="sub">Saved on this device.</p>
  <div class="row"><span>Graphics</span>${seg('gfx', [['auto', 'Auto'], ['school', 'School'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}</div>
  <p class="note" id="gNote">${gNote}</p>
  <div class="row"><span>30 fps cap</span>${seg('cap30', [[false, 'Off'], [true, 'On']])}</div>
  <p class="note">${Q.name === 'School mode' ? 'School mode is on. ' : ''}Capping at 30 frames a second keeps a laptop cooler, quieter and longer on battery.</p>
  <div class="row"><span>Sound</span>${seg('sound', [[false, 'Off'], [true, 'On']])}</div>
  <div class="row"><span>Touch scheme</span>${seg('scheme', [['auto', 'Auto'], ['one', 'One-hand'], ['two', 'Two sticks']])}</div>
  <p class="note">Auto uses One-hand on phones. One-hand: drag to walk, tap to shoot, swipe up to get in or out. In a car hold left, middle or right to drive, and pull down to brake.</p>
  <div class="row"><span>Touch controls</span>${seg('touch', [['auto', 'Auto'], ['on', 'On'], ['off', 'Off']])}</div>
  <div class="row"><span>HUD</span>${seg('hud', [['minimal', 'Minimal'], ['standard', 'Standard'], ['full', 'Full']])}</div>
  <p class="note">Minimal shows only your health, the stars and the edge of the minimap. Full adds numbers, your criminal profile and tools. V or the button with three lines switches while you play.</p>
  <div class="row"><span>Discreet</span>${seg('discreet', [[false, 'Off'], [true, 'On']])}</div>
  <p class="note">Discreet hides the money, map and notices and mutes the colours. Esc, ~ or the page button switches to a notes page at any time.</p>
  <div class="row"><span>Frame counter</span>${seg('fps', [[false, 'Off'], [true, 'FPS'], ['debug', 'Debug']])}</div>
  <div class="row"><span>Master volume</span>${range('master', 0, 1, 0.05)}</div>
  <div class="row"><span>Effects</span>${range('sfx', 0, 1, 0.05)}</div>
  <div class="row"><span>Music and radio</span>${range('music', 0, 1, 0.05)}</div>
  <div class="row"><span>City ambience</span>${range('amb', 0, 1, 0.05)}</div>
  <div class="row"><span>Camera zoom</span>${range('zoom', 0.6, 1.6, 0.05)}</div>
  <p class="note">No sound on an iPad? Check the side switch and the volume buttons.</p>`;
}
function helpPanel() {
  return `<h2>How to play</h2><p class="sub">Steal cars, run jobs, stay ahead of the police.</p><div class="cols">
  <div><h3>One-hand touch</h3><dl>
  <dt>Drag</dt><dd>Walk. Drag further to sprint.</dd>
  <dt>Tap</dt><dd>Punch or shoot. The aim finds the nearest threat.</dd>
  <dt>Swipe up</dt><dd>Get in, take a car, get out, or enter a gun store.</dd>
  <dt>In a car</dt><dd>Hold left, middle or right to drive. Pull down to brake and reverse.</dd></dl></div>
  <div><h3>Two sticks</h3><dl>
  <dt>Left thumb</dt><dd>Move. Push fully to sprint. In a car, point where you want to drive.</dd>
  <dt>Right thumb</dt><dd>Aim. Push past the dashed ring to fire. Aim assist locks onto threats.</dd>
  <dt>HIJACK</dt><dd>Appears near a car. Drags the driver out.</dd>
  <dt>EXIT while driving</dt><dd>Over walking pace, you bail out and tumble. The car keeps rolling.</dd>
  <dt>Minimap</dt><dd>Tap it for the full map. Tap the map to set a waypoint, tap a marker for details.</dd>
  <dt>Gun store door</dt><dd>Tap TAP TO ENTER GUN STORE (or SHOP) to buy guns and ammo.</dd>
  <dt>Safehouse</dt><dd>The house sign near where you start. Tap the prompt to heal, change clothes or stash cash.</dd>
  <dt>DRIFT · BRAKE</dt><dd>Handbrake and brake or reverse.</dd>
  <dt>Weapon box</dt><dd>Tap it, then tap a weapon on the wheel.</dd>
  <dt>II</dt><dd>Pause, next to the minimap.</dd>
  <dt>Page button</dt><dd>Under II: hides the game behind a notes page.</dd>
  <dt>Three lines</dt><dd>Under the page button: less or more on screen.</dd></dl></div>
  <div><h3>Keyboard and mouse</h3><dl>
  <dt>W A S D</dt><dd>Walk or drive. Shift sprints, Space is the handbrake.</dd>
  <dt>Mouse</dt><dd>Hold the right button to aim, click to shoot or punch. Aiming slows you to a walk. Drive-bys aim with the mouse.</dd>
  <dt>F or E</dt><dd>Enter, hijack or get out. Press it at speed to bail out of a moving car.</dd>
  <dt>Click the minimap</dt><dd>Full map: click to set a waypoint, drag to pan, scroll to zoom.</dd>
  <dt>F at a gun store</dt><dd>Walk up to the door and press F to buy guns, ammo and car tools.</dd>
  <dt>F at the safehouse</dt><dd>The house sign near where you start: heal, change clothes, stash cash.</dd>
  <dt>0 · \`</dt><dd>Fists. You start unarmed; punches knock people down.</dd>
  <dt>Tab · 1-4</dt><dd>Weapon wheel or quick select. R reloads.</dd>
  <dt>H · G · Q</dt><dd>Horn, police siren, radio station (VALOR WAVE, K-PORT 104.5, HARBOR FM, off).</dd>
  <dt>V</dt><dd>HUD: minimal, standard or full.</dd>
  <dt>+ − · M · P</dt><dd>Zoom, mute, pause.</dd>
  <dt>Esc · ~</dt><dd>Notes page: hides the game and freezes it. Again to come back.</dd>
  <dt>R after a loss</dt><dd>Retry at once.</dd></dl></div></div>
  <p class="note">You start with your fists; buy guns at the red GUNS stores, or earn them in the story. Free roam keeps its own cash and the guns you buy; story progress and money are saved separately. Fighting or shooting people and police earns wanted stars, up to five. Stay out of sight until the stars stop flashing to lose them. Lose the cops before starting a story chapter.</p>
  <p class="note"><b>Car locks.</b> Older cars open by hand, and faster with a Slim Jim. Parked SUVs and sports cars are keyless: they stay shut until you have a Key Cloner. Taxis and police cars are tracked: they report in 25 seconds after you take them, unless a Scanner finds the tracker first. A car with its driver inside is never locked. Free roam sells the tools at the gun stores; the story hands them over after chapters 1, 3 and 5.</p>
  <p class="note"><b>The city remembers.</b> Your criminal profile follows how you treat people: Professional, Hardened, Violent, Psycho, Irredeemable. Finished jobs and quiet time bring it down, but the last one stays. Each district also remembers trouble for a while: more police on foot, and people who know your face.</p>
  <p class="note">Music generated with Stable Audio 3. Powered by Stability AI (Stability AI Community License).</p>`;
}
function showUI(ctxName, panel) { UI.ctx = ctxName; $('ui').classList.add('on'); setPanel(panel || null); soundOffer(); renderNext(); }
function soundOffer() { $('snd').classList.toggle('on', !SET.sound && !SET.soundAsked && !started); } // offered once, on the first screen
function hideUI() { $('ui').classList.remove('on'); $('snd').classList.remove('on'); setPanel(null); }

// ---------- game flow ----------
function startGame(mode, idx, resume) { // resume: go back to the saved place (and mission step) instead of the mode's start
  if (mode === 'daily') { withSeed(daySeed(dayKey()), () => startMode(mode)); return; } // everything the start draws at random follows the date
  startMode(mode, idx, resume);
}
function startMode(mode, idx, resume) {
  wantAudio(); hideUI(); resetWorld(); if (!SET.soundAsked) { SET.soundAsked = true; saveSettings(); } gameMode = mode; started = true; paused = false; audioPause(false); touchReset();
  SAVE.last = null; SAVE.t = 0;
  if (mode === 'free') {
    const fr = STORE.save('pv.free'); // D1: free roam has its own wallet; absent or old saves start at $250
    STORY.end(); money = fr && typeof fr.money === 'number' && fr.money >= 0 ? fr.money : 250; moneyShown = money; loadFreeLoadout(fr); repLoad(fr && fr.rep); loadTools(fr && fr.tools); loadHome(fr); player.cur = -1; // guns bought in free roam are kept, fists stay equipped at start
    player.x = SPAWN.x; player.y = SPAWN.y; cam.x = SPAWN.x; cam.y = SPAWN.y; if (resume && fr) placeAt(fr.pos); notify(resume ? 'Welcome back' : 'Free roam · the city is yours');
  } else if (mode === 'daily') { repLoad(null); loadTools(null); loadHome(null); dailyStart(); notify(`Daily run \u00b7 ${mmss(DAILY.len)} or one knock-out`);
  } else { STORY.begin(idx === -1 ? undefined : idx, resume); if (idx === -1) STORY.offer = -1; }
  populate(player.x, player.y); checkReset(); SAVE.posT = SAVE.every - 2; if (PROG.mystery && mode !== 'daily') EVENT.wait = 8;
}
function openPause() {
  if (!started || paused) return; if (shop.open) closeShop(); if (fmap.open) closeMap(); paused = true; touchReset(); mouse.down = false; wheel.open = false;
  audioPause(true); showUI('pause', 'progress');
}
function closePause() { if (!paused) return; paused = false; audioPause(false); hideUI(); last = performance.now(); }
function quitToTitle() {
  flushSave(); if (gameMode === 'daily') dailyCommit(); shop.open = false;
  if (gameMode === 'story' && !STORY.M) STORY.persist();
  STORY.end(); resetWorld(); started = false; paused = false; gameMode = null; audioPause(false);
  cam.x = SPAWN.x - 300; cam.y = SPAWN.y - 200; populate(cam.x, cam.y);
  showUI(savedMode() ? 'resume' : 'title');
}
function showRetry(idx, reason, cp) {
  UI.cp = cp || null;
  paused = true; audioPause(true); touchReset();
  $('pText').textContent = `${reason} Chapter ${idx + 1}: ${MISSIONS[idx].title}.`; $('prompt').classList.add('on'); $('prompt').dataset.i = idx;
  $('pRetry').focus();
}
function closeRetry(retry) {
  const cp = UI.cp; $('prompt').classList.remove('on'); paused = false; audioPause(false); last = performance.now();
  if (retry) STORY.retry(+$('prompt').dataset.i, cp);
}
$('pRetry').addEventListener('click', () => { SND.ui(); closeRetry(true); });
$('pLater').addEventListener('click', () => { SND.uiBack(); closeRetry(false); });

// ---------- teacher screen ----------
// Esc, ~ or the page button: a plain notes page over everything, with the simulation frozen and all sound off. It changes
// no game state, so closing it returns to exactly what was on screen before (play, pause menu, gun store or map).
function deskOn() { if (DESK.on) return; DESK.on = true; $('desk').classList.add('on'); document.title = 'Notes'; mouse.down = false; for (const k in keys) keys[k] = false; for (const k in keysPressed) delete keysPressed[k]; touchReset(); audioHush(true); }
function deskOff() { if (!DESK.on) return; DESK.on = false; $('desk').classList.remove('on'); document.title = 'Port Valor'; last = performance.now(); renderedPaused = false; audioHush(false); }
addEventListener('keydown', e => { // captured first, so no other key handler sees keys pressed on the notes page
  const tilde = e.key === '~' || (e.code === 'Backquote' && e.shiftKey);
  if (DESK.on) { if (!e.repeat && (tilde || e.code === 'Escape')) { e.preventDefault(); deskOff(); } e.stopImmediatePropagation(); return; }
  if (tilde) { e.preventDefault(); e.stopImmediatePropagation(); deskOn(); }
}, true);
$('deskX').addEventListener('click', deskOff);
// in full screen the browser keeps Esc for itself and only leaves full screen; treat that as the same request
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && started && !UI.fsOff) deskOn(); UI.fsOff = false; });
$('again').addEventListener('click', retryNow);
$('snd').addEventListener('click', () => { soundOn(true); SND.ui(); });

$('ui').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; wantAudio();
  const segEl = b.closest('.seg');
  if (segEl) {
    const key = segEl.dataset.set; let v = b.dataset.v; if (v === 'true') v = true; else if (v === 'false') v = false;
    if (key === 'sound') { soundOn(v); setPanel(UI.panel); return; }
    SET[key] = v; saveSettings(); SND.ui(); renderedPaused = false;
    if (key === 'gfx') { if (v === 'auto') setQuality(autoQuality()); else setQuality(v); }
    setPanel(UI.panel); return;
  }
  const k = b.dataset.k;
  switch (k) {
    case 'daily': SND.ui(); startGame('daily'); break;
    case 'again': SND.ui(); dailyCommit(); startGame('daily'); break;
    case 'copy': SND.ui(); copyResult(); break;
    case 'car': if (deliverCar(b.dataset.car)) { SND.ui(); closePause(); } else { SND.click(); b.querySelector('small').textContent = wanted > 0 ? 'Lose the cops first' : 'No room here'; } break;
    case 'story': case 'settings': case 'help': case 'progress': SND.ui(); setPanel(UI.panel === k && UI.ctx === 'title' ? null : k); break;
    case 'continue': SND.ui(); startGame(savedMode() || 'free', undefined, true); break;
    case 'newgame': SND.ui(); showUI('title'); break;
    case 'free': SND.ui(); if (STORE.save('pv.free')) setPanel(UI.panel === 'free' ? null : 'free'); else startGame('free'); break;
    case 'freekeep': SND.ui(); startGame('free'); break;
    case 'freefresh': SND.ui(); STORE.set('pv.free', { v: SAVE_V, money: 250, owned: [], ammo: [], pos: null }); startGame('free'); break;
    case 'begin': SND.ui(); startGame('story', STORY.next() >= 0 ? undefined : -1); break;
    case 'newstory': SND.uiBack(); UI.confirm = true; $('panel').innerHTML = storyPanel(); break;
    case 'nowipe': SND.ui(); setPanel('story'); break;
    case 'wipe': SND.uiBack(); STORE.set('pv.story', {}); if (STORE.get('pv.last') === 'story') STORE.set('pv.last', 'free'); STORY.load(); setPanel('story'); break;
    case 'resume': SND.ui(); closePause(); break;
    case 'restart': { SND.ui(); const i = STORY.M.idx; STORY.cleanup(); STORY.M = null; closePause(); STORY.retry(i); break; }
    case 'quit': SND.uiBack(); quitToTitle(); break;
    case 'fs': {
      const el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
      const on = document.fullscreenElement || document.webkitFullscreenElement;
      try { UI.fsOff = !!on; if (on) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else if (rq) { const p = rq.call(el); if (p && p.catch) p.catch(() => {}); } } catch (err) { /* refused */ }
      break;
    }
  }
});
$('ui').addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.range; if (!k) return;
  SET[k] = +e.target.value; saveSettings(); applyVolumes();
});
if (document.fullscreenEnabled || document.webkitFullscreenEnabled) $('fsBtn').hidden = false;

addEventListener('keydown', e => {
  if ($('prompt').classList.contains('on')) { if (e.code === 'Escape') deskOn(); else if (e.code === 'Enter' || e.code === 'KeyR') closeRetry(true); return; }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (!started) { if (e.code === 'Escape') deskOn(); return; }
    if (paused) { if (e.code === 'Escape') deskOn(); else closePause(); return; }
    if (wheel.open) { closeWheel(false); return; }
    if (shop.open) { closeShop(); return; }
    if (fmap.open) { closeMap(); return; }
    if (STORY.cut) { if (e.code === 'Escape') STORY.skip(); return; }
    if (e.code === 'Escape') deskOn(); else openPause();
  }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) deskOn(); });

// ---------- save data across artifact updates ----------
(function bootSave() {
  const H = window.claude && window.claude.hot;
  const merge = d => {
    try {
      const cur = STORE.get('pv.story', {}), inc = d && d.story;
      const cnt = s => (s && s.done ? s.done.filter(Boolean).length : 0);
      if (inc && cnt(inc) > cnt(cur)) STORE.set('pv.story', inc);
    } catch (e) { /* ignore */ }
  };
  try {
    if (H && H.snapshot) H.snapshot(() => ({ story: STORE.get('pv.story', null) }));
    if (H && H.ready) H.ready(merge); else merge((H && H.data) || {});
  } catch (e) { /* hot reload unavailable */ }
})();

showUI(savedMode() ? 'resume' : 'title');

// offline support: only on the real site (or with ?sw=1 for tests), so local development never sees cached files
try { if ('serviceWorker' in navigator && (location.protocol === 'https:' || /[?&]sw=1\b/.test(location.search))) navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {}); } catch (e) { /* not available: the game needs no worker */ }
