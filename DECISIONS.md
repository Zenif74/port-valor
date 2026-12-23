# Port Valor — Decisions log

Every default taken, every deviation from a recommended default, and every conflict hit while
carrying out the master implementation prompt. Newest entries are appended at the bottom of each phase.

## Setup

- **Playwright MCP not registered.** `claude mcp list` (2026-12-20) lists only `studio-bridge`; no
  `playwright` server exists in user or project scope. Verification instead drives the same headless
  Chromium through the cached Playwright 1.66.1 library from a scratch script (viewport 1024×768,
  http://localhost:8765). Same browser, same viewport, so the verification mandate is unchanged.
- **Local server on :8765 was returning 404 for every path** (a stale `python3 -m http.server` started
  outside the repo's sandbox). Restarted `python3 -m http.server 8765` from `~/port-valor`.
- `.wrangler/` (Wrangler's local cache, created by `deploy.sh`) added to `.gitignore` so `git add -A`
  never commits it.

## Phase 0 — Foundation

- **0.1 Determinism.** `genSuburb` tree count now uses `Math.floor(sr(0, 3))` (seeded, same 0–2 range)
  instead of `ri(0, 2)`. The old call did not just randomize tree counts: every `addTree` consumes the
  seeded stream, so every block generated after the first suburb diverged between loads. A world
  checksum (`[world] {...}` on the console: counts plus position sums of buildings, trees and props) is
  logged on load and was identical across 5 reloads.
- **0.2 Context loss.** Chrome/Safari 2D canvases fire `contextlost` / `contextrestored`.
  - Main canvas: `contextlost` is `preventDefault`ed (so the browser restores it); `contextrestored`
    rebuilds textures, patterns, tree sprites, glow sprites, clears the chunk cache and re-renders the
    minimap, then calls `resize()`.
  - Textures and sprites were one-shot IIFEs; they are now named builders (`buildTextures`,
    `buildTreeSprites`, `buildTreeShadow`, `buildGlowSprites`) so they can be regenerated. Their noise
    is still `Math.random` (visual only, not world layout).
  - Every chunk canvas and the minimap canvas is passed through `watchCanvas`, which marks the canvas
    `_lost`; a lost chunk is dropped and rebuilt on demand, a lost minimap is re-rendered on next draw.
  - New caches register a rebuild callback with `onGfxCache(fn)`.
- **0.3 Debounced save.** Money changes are written 2.5 s after they settle (`saveTick`, driven by the
  real frame time so it also works while paused), and flushed on `pagehide` and on `visibilitychange`
  to hidden, and on Quit to title. In story mode this writes `pv.story.money` only (no schema change).
  Free-roam money (`pv.free`) is added in Phase 4.
  - Consequence (intended): money picked up mid-mission is kept even if the mission is failed or the
    tab is closed. Mission rewards are still only paid by `STORY.pass`.
- **Deploy blocked (conflict).** `./deploy.sh` is refused on this machine by the Claude Code auto-mode
  permission classifier (production push), even with the per-phase deploy instruction. The prompt says
  not to start Phase N+1 until the deploy returns 200; since the block is a local permission, not a
  failed deploy, work continues phase by phase with a local commit per phase, and all pending phases
  are deployed together once Dominic allows `./deploy.sh` (or runs it himself).
  **Resolved 2026-12-20:** Dominic added `Bash(./deploy.sh)` to `.claude/settings.local.json` (kept
  untracked); phases 0–7 were deployed together and https://port-valor.pages.dev returned 200.

## Phase 1 — Fists and no starting guns

- **Fists = `player.cur === -1`**, backed by a `FISTS` entry shaped like a `WEAP` row (dmg 14, rate
  0.35 s, range 25, `melee: true`) and a `curW()` helper; every `WEAP[player.cur]` / `player.ammo[...]`
  read that could see `-1` now goes through `curW()` or a `cur < 0` guard (HUD panel, crosshair,
  reload rings, touch aim assist, `SND.reload`, `startReload`, `finishReload`).
- **Weapon wheel has five slots**: fists at the top (key `0` or backquote), the four guns after it
  (keys 1–4 unchanged). `wheelHover()` now returns a weapon index (`-1` = fists) or `null` for the
  centre dead zone, so the old `-1 = nothing` meaning is gone. Locked guns read "buy it at a gun store"
  in free roam and "locked" in story mode.
- **Melee (`meleeHit` in combat.js)**: closest ped within 25 units of reach (plus body radius) inside a
  ±0.9 rad arc, `hurtPed(…, 14)`, 5-unit knockback, flinch, impact ring, `SND.punch`, `alertPeds`.
  A miss plays a new synthesized `whoosh`. Hitting a cop raises wanted through `hurtPed` as before;
  hitting anyone else in sight of a cop is `crime('assault')`.
- **Deviation: mission NPCs are not damaged by fists.** The prompt lists "npc" among punchable peds,
  but story contacts and Sarkis (before his chase) are `npc` peds that `fireRay` deliberately skips;
  killing a contact would strand the chapter offer. Punching one plays the hit sound and flinch and
  turns them toward you, but takes no health.
- **Punch pose** uses the existing `'punch'` arm pose for 0.25 s per swing; otherwise fists use the
  normal walking/running arms. The hijack `'punch'` phase is untouched (D3).
- **Conflict: Chapter 1 had no `give` step.** The prompt says to verify that "the welcome chapter's
  'give' step still grants the first gun", but Welcome Home never had one: the Glock came from the
  story save default `owned: [true, false, false, false]`. To keep "no starting guns" in story mode as
  well, new story saves now default to no guns, and Welcome Home starts with
  `{ t: 'give', w: 0, ammo: 51 }` plus one line from Dez ("And take this. Port Valor got meaner while
  you were gone."). Existing saves keep whatever `owned` they already stored. `STEP.give` itself is
  unchanged.
- Story saves without an `ammo` array (pre-existing) now give owned guns their default ammo instead of
  relying on the old fully-loaded reset.
- Ammo pickups go to the gun in hand, else the first owned gun; with no gun at all the pickup stays on
  the ground. Respawn only tops up a magazine for guns actually owned.
- **Free roam**: `owned` all false, ammo all zero, `cur = -1`, money 250 (pv.free loading comes in
  Phase 4).

## Phase 2 — Jump out of moving cars

- **Threshold**: exit input (F/E, or the touch EXIT button — Q4 single tap) at `|speed| > 40` runs the
  bail-out; at 40 or below the existing gentle `eopen → eout → eclose` exit runs. The old `'stop'`
  phase (brake to a halt, then exit) is no longer reachable; it is left in `runSeq` untouched.
- **Bail is a separate small state machine** (`startBail` / `runBail` in main.js) that `runSeq`
  hands off to first, so the generic `c.thr = 0; c.brk = 1` at the top of `runSeq` never touches the
  car. Phases: `tumble` (0.6–1.2 s, scaled by speed) then `recover` (0.3 s lockout).
  - Ejection: out of the driver door (the car's local −y side), velocity = car velocity × 0.4 +
    150–270 sideways, friction-decayed, with building/solid collision. Spin via a new `player.roll`
    that `drawPed` adds to the facing angle; arms use the existing `'flail'` pose; dust puffs while
    sliding. Recover lerps `roll` back to 0 in a crouch.
  - Landing damage when the exit speed was above 120: 5–15, through `playerDamage` (armor absorbs part).
- **The car keeps rolling.** Driverless, player-less, AI-less cars used to get `brk = 0.5` every frame;
  a bailed car is flagged `coast` and gets `brk = 0` and no throttle until it drops below 25, with its
  steering easing to straight. Its no-throttle drag is also lowered from 0.7/s to 0.3/s while coasting
  so it visibly runs on (default cars keep 0.7/s).
- **Intended, not a bug:** once the tumble ends the player can be run over by their own still-rolling
  car through `hitPedByCar`. During the tumble itself the player is in a sequence, so (as during
  hijacks) cars and bullets skip them for that ~1 s.
- `player.roll` is reset by respawn, world reset and story retry.

## Phase 3 — World reshape: coast and dense downtown

- **forceBlock registry** (`forceBlock(bi, bj, kind)`, `forcedAt(b)` in world.js). story.js pins the
  blocks its dialogue names, before `genWorld` runs: (2,11) `garage` (DEZ AUTO, forecourt on the north
  side, houses behind), (6,1) `diner` (MARTA'S DINER with lots either side), (9,0) `laundromat`
  (LAUNDROMAT storefront mid-block on Ridge Ave), (2,5) `lot`, (6,5) `plaza`. No LOC moved (D5).
  The docks LOC (Harbor Ave × Elm St) now sits at the head of a real harbor. `genGunBlock` exists as
  a placeholder until Phase 4 forces any store.
- **Coast is pure functions of (x, y)**: `shoreX(y)`, `beachW(y)`, `roadX(y)`, `isWater`, `isSand`,
  `isLand`, `inHarbor`, `onPier`. The road grid is untouched; only the west boundary changed.
  - The world's west edge moved from x = 0 to **WX0 = −1000** (open ocean past the beach). The
    minimap prerender MM grows from 525 to 600 px wide (≈ +14% memory, ~60 KB) and is drawn with a
    `WX0` offset.
  - Harbor: a 660-unit dock basin cut in at the docks, concrete aprons with container stacks, three
    finger piers with moored boats, bollards on the quay.
  - Ocean Blvd: a coastal road following the shore (north run Alder St → Elm St, south run Willow St →
    Shore St) with connectors into the grid at Alder, 2nd, 6th, Elm, Willow and Shore. **AI traffic
    does not use it** (the car AI is grid-based); the player can drive it and cops chase on it.
  - Beachfront: boardwalk, pleasure pier with a bait shop at 3rd St, lifeguard towers, umbrellas,
    towels, palms (new procedural `PALM_SPR`, rebuilt on context loss like the tree sprites), beach
    parking lots, pastel beachfront shops and apartments, palm lawns, boulevard lamps.
  - Water collision: `waterPush` inside `worldPush` (shore pushes back to land, quay walls, pier rails;
    piers are walkable). Random filler trees no longer land in the coast strip.
  - HUD area label uses `areaName` (HARBOR / VALOR BEACH on the coast); street names Ocean Blvd,
    Valor Beach, Harbor Quay.
- **Mega-towers** at downtown blocks (5,5) (4,6) (6,6) (5,7) (7,5) (3,7), six silhouettes: stepped
  glass with spire, twin slabs on a podium, stone slab with helipad, needle (H 1000, spire 150),
  offset L, wedding cake. No new building kind: they are stacks of `tower`/`glass` sections, each a
  normal building with a new optional `z0` (wall base height), so upper sections start their walls at
  the podium roof. Max H is 1000 (roof scale 2.0×); spires are drawn as a mast above the roof only.
  Extras: logo band under the crown, brighter roof glass, a faint sheen on lit faces when `Q.fancy`,
  blinking aircraft light. Shadows already scale with H (0.42 H); the building query margin on the
  north-west was widened from 400 to 460 so long shadows from off-screen towers still show.
- **Denser, mixed downtown**: more buildings per row (2–4), more two-row blocks, glass share 38%,
  fewer random plazas (5%) and lots (11%), parking booth on lots.
- **Roof signs** (`b.sign`): a text plate drawn on the roof for named places (diner, laundromat,
  garage, bait shop).
- **Frame time** (desktop Chromium 1024×768, JS time per frame, mean/p95 ms, averaged over 6 fixed
  spots per district, Phase 2 build vs Phase 3 build):

  | Preset | Downtown | Uptown | Suburbs | Coast |
  |---|---|---|---|---|
  | Low, before | 1.36/1.77 | 1.10/1.40 | 1.31/1.78 | 0.87/1.17 |
  | Low, after | 1.43/1.82 | 1.22/1.60 | 1.32/1.88 | 1.05/1.38 |
  | High, before | 1.86/2.30 | 3.04/3.62 | 1.45/1.87 | 1.05/1.27 |
  | High, after | 1.68/2.02 | 2.67/3.03 | 1.25/1.48 | 1.17/1.42 |

  Within 15% everywhere except the **coast on Low (+21%, +0.18 ms)**. Deviation, accepted by Dominic
  on 2026-12-20 after Phase 7 (by then the parked-car cut had brought the coast back to 0.82 ms): the coast
  used to be an empty strip of grass and water, and the extra cost is the new content there (parked
  cars, shops, palms); it is still the cheapest district. Beach lots fill only 28% of their spaces to
  keep it down, and Phase 7's parked-car cut applies there too. The uptown blocks also re-rolled their
  content because the RNG stream shifted, so per-spot comparisons are noisy; the district averages
  are the fair comparison.
- **Expected visual change**: every block after the first forced one re-rolls (the seeded stream
  advances differently), so the city differs from Phase 2's everywhere, deterministically.

## Phase 4 — Money economy and gun stores

- **Stores**: four, on forced blocks: Harbor Ave × 6th St (block 0,8, facing west toward the coast),
  uptown (2,2), downtown (8,8) and suburbs (8,11), each facing a street. Each is a red storefront
  (two `mid` buildings with a `GUNS` roof sign and a pistol roof icon, plus a back room) around a
  recessed doorway with a counter. No new building kind: `b.sign` / `b.gunIcon` flags on `mid`.
  The rest of each block is district-appropriate (lot downtown, mid-rises uptown, houses in the
  suburbs). `GUNSTORES` holds the door point, outward normal and cashier spot.
- **Cashier**: one static ped per store (`makePed` + `drawPed`, `npc: true`), kept out of the `peds`
  array so it has no AI and cannot be shot, run over or robbed. It faces the street and turns toward
  the player within 90 units. `initCashiers()` runs after `genWorld()` (makePed lives in peds.js).
- **Door interaction**: on foot within 35 units of the door. Desktop: a canvas prompt "PRESS F TO
  ENTER GUN STORE", and F/E opens the store instead of entering a nearby car. Touch: "TAP TO ENTER GUN
  STORE" prompt (tappable) and the contextual button becomes SHOP. Minimap: a red "GUNS" blip per store.
- **Menu**: canvas overlay in the drawWheel style, header "PORT VALOR GUNS", animated money counter,
  four rows (icon, name, price / OWNED / LOCKED, BUY, +1 MAG), close button; tap or click outside, or
  Esc, closes it. While it is open the world does not update (render only), and the cashiers keep
  facing the player. Opening the pause menu closes the store.
- **Prices (Q5)**: Glock $400, SMG $900, AK-47 $1500, Shotgun $1200; one magazine $50 / $80 / $120 /
  $100. A bought gun comes with one full magazine loaded and one spare; +1 MAG adds one magazine of
  reserve, capped at the weapon's normal reserve max. Buying a gun equips it.
- **D4 in story mode**: a gun is LOCKED until a chapter's `give` grants it; since `give` already makes
  the gun owned, in practice the story store sells ammo for given guns. Story purchases call
  `STORY.persist()` so owned guns and ammo are written with the money.
- **Wallets (D1)**: `pv.free = { money }` is written by the same 2.5 s debounce and the
  pagehide/visibilitychange flush. `startGame('free')` loads it when present and valid, else $250.
  `pv.story` keys are unchanged.
- **Free-roam guns are saved too** (Dominic, 2026-12-20, after Phase 7; the brief had asked for money
  only). See "Follow-up" below.

## Phase 5 — Full map, waypoints, replay

- **Opening**: tap or click the minimap circle. While open the world does not update (render only,
  same as the store menu), world touch controls are off (every touch goes to the map), and Esc or the
  pause menu closes it.
- **Rendering**: the minimap renderer became `renderMapTo(scale)`; `MM` is still the 0.075 prerender.
  The full map draws a 2× copy (`FMS = 0.15`, about 1200×1190 px, ~5.7 MB) built when the map opens
  and dropped when it closes, so it costs no memory during play. It is also dropped on context loss and
  rebuilt if its canvas reports `_lost`. Opens at 2.2× the fit-to-screen scale, centred on the player
  (clamped to the world edge). Drag to pan; +/− buttons or the mouse wheel to zoom.
- **Markers**: gun stores always (red GUNS blips, tooltip "Gun Store" + district, with a ROUTE button
  that sets a waypoint on the door); story contacts grouped by place (Dez's garage, Marta's diner),
  yellow for the available chapter, pulsing while it is in progress, grey when completed, and locked
  chapters hidden. Tapping a group lists its chapters as "Chapter N · Title" with a one-line brief
  (`MDESC` in story.js). District labels and the live mission objectives are drawn too.
- **Waypoint (D6)**: memory only (`WAYPOINT`). Tap the map to set, tap it again or CLEAR WAYPOINT to
  remove; cleared on arrival (60 units). Shown on the full map and the minimap (purple pin, clamped to
  the rim). When no story objective is routing, the minimap draws the grid route to it and the
  screen-edge arrow points at it (a pin when on screen). A story route takes priority.
- **Replay (Q2)**: completed chapters have a REPLAY button in the tooltip. `STORY.replay(idx)` uses the
  retry path: it puts the player at the contact (leaving any car), sets the offer and starts the
  chapter with its intro. Refused with a message while another chapter runs or with a wanted level.
  Reward verified: `STORY.pass` paid exactly 25% ($200 of Gold Rush's $800), and the marker returns to
  the next unplayed chapter afterwards. **Change**: a *failed* replay now hands the marker back to the
  next unplayed chapter instead of leaving it on the replayed one (retry from the prompt still works).
- No menu button replays chapters (that menu work is Phase 6).

## Phase 6 — Missions in the open world, not the menu

- **Story panel (D7)**: progress only. Each chapter row shows its number, title, contact and district,
  and a state tag (Complete / Up next / Locked); there are no per-chapter buttons. One **Begin**
  button (or "Roam as Cal" once the story is complete) enters the world, plus a note that chapters
  start at the contact's marker and that finished chapters are replayed from the map. "Start over"
  and its confirmation are unchanged. The old `play` action is gone; nothing in the menu calls
  `startGame('story', n)` with a chapter index any more (the `idx` parameter stays for the retry path).
- **Spawn (Q1)**: Begin calls `STORY.begin()` for the next unplayed chapter, which places the player
  80 units from that chapter's contact (was 120) so the contact and marker are on screen; no further
  teleport. The contact ped, the yellow marker, the minimap blip, the route and the edge arrow all
  existed already (`offerUpdate`, `targets`); walking into the marker plays the intro.
- After a pass the next chapter's contact is offered at its LOC (existing `pass` behaviour, verified).
  Future contacts are not shown as locked blips (optional in the brief; skipped to keep the minimap
  readable since all future contacts share the two existing contact spots).
- Title tag now reads "Downtown · Uptown · Suburbs · Coast".

## Phase 7 — Low-end iPad performance pass

- **Auto picks Low on low-end devices** (`autoQuality()` in core.js): iOS (including iPadOS reporting
  as Mac with touch), coarse-pointer touch devices, and anything reporting `navigator.deviceMemory`
  ≤ 4 GB. Low = `dpr 1`, `chunkS 0.5`, `chunkMax 12` (≈13 MB of chunk cache), `ped 0.55`,
  `parts 420`. Everything else keeps High under Auto. Choosing Auto again in Settings uses the same
  function (it used to pick Medium on iOS). A player can still pick High by hand.
- **Adaptive resolution** can only step down (to the preset's `minRS`) and climb back to the preset's
  starting scale (`RS_MAX = 1`), never above it; the adaptive loop never steps a preset *up*. Verified
  with an iPad user agent and devicePixelRatio 2: Low, canvas 1024×768 (DPR 1), after forced slow
  frames RS 0.65, after forced fast frames back to exactly 1.00, still Low.
- **Parked cars**: `PARK_FILL = 0.72` with a fixed per-space hash, so the same spaces are filled on
  every reset. 238 parked cars from 330 spaces, which is 63% of the original 375 (the brief's 60–70%).
  The world has 330 spaces rather than 375 after Phase 3–4 (forced blocks, the gun stores, beach lots
  at 28%). Traffic targets (`[30, 24, 15] × Q.car`) and police dispatch are unchanged.
- **Context loss** (tests run by dispatching the events, since Chromium cannot be made to really lose
  a 2D context on demand): main canvas lost → restored rebuilds textures, sprites and all registered
  caches with no errors; every chunk canvas and the minimap marked lost are rebuilt on the next frame;
  the full map's 2× canvas is rebuilt when lost while open; a restore while the gun store is open
  keeps the menu working.
- **Measurements** (desktop Chromium, Low, 1024×768, JS ms per frame, mean/p95, 6 spots per district):

  | Build | Downtown | Uptown | Suburbs | Coast | Parked | All cars | Active cars |
  |---|---|---|---|---|---|---|---|
  | Phase 6 | 1.29–1.33 / 1.80 | 1.08–1.10 / 1.46 | 1.17–1.34 / 1.6–1.9 | 1.03–1.05 / 1.40 | 330 | 343 | 41 |
  | Phase 7 | 1.31 / 1.87 | 1.02 / 1.35 | 1.09 / 1.52 | 0.82 / 1.10 | 238 | 254 | 36 |

  Desktop JS time is not where parked cars cost most; the saving that matters on an iPad is memory
  and GC (92 fewer car objects resident) plus Low's smaller chunk cache. **Desktop-to-iPad
  extrapolation of frame rate is not possible** from these numbers: the iPad's GPU compositing,
  canvas rasterisation and thermal throttling are not measured here. iPad-unverified.
- **How to play** documents: tap the minimap for the full map, the gun store door, bailing out by
  exiting while driving, fists as the default weapon (touch and keyboard columns). The help note no
  longer says "wanted level" (now "wanted stars"), so no user-facing text uses the word "level".
- One headless Chromium renderer crash happened once at page start during the regression run; it did
  not reproduce in three reruns or in any other test. Noted, not explained.

## Known limitations (iPad-unverified)

Everything was verified in desktop Chromium through Playwright only. Not verified on an iPad:

- **Audio unlock on first gesture** (Web Audio resume on the first touch in Safari).
- **Touch feel**: stick sizes, the SHOP / EXIT buttons, tapping the minimap, dragging the full map
  (tested with Playwright touch emulation, not fingers), the gun store prompt as a tap target.
- **Actual frame rate** on a low-end iPad, and whether Low plus 72% parked cars is enough; adaptive
  resolution behaviour under real thermal throttling.
- **Fullscreen API** (Safari's partial support; the button only appears when the API exists).
- **Real canvas context loss**: only simulated with dispatched events; Safari's actual eviction
  timing and whether `contextrestored` fires as expected are unverified.
- **Memory**: the ≈13 MB chunk cache, the 600×597 minimap and the 1200×1190 full-map canvas (built
  only while the map is open) are estimates from canvas sizes, not measured on an iPad.
- **Mission state is not restored after a tab close**: money, owned guns and completed chapters are
  saved, but a chapter in progress restarts from its contact.
- **Ocean Blvd has no AI traffic**: the car AI is grid-based, so the coastal road only carries the
  player and chasing police.
- **Google Font**: if Anton fails to load the canvas text falls back to Impact / system condensed
  fonts; the look of the fallback on iPad is unverified.
- **Wanted stars, position and car are not saved** in either mode; free roam always starts at SPAWN.

## Follow-up after Phase 7 (2026-12-20)

- **Free-roam loadout persists.** `pv.free` is now `{ money, owned: bool[4], ammo: [[mag, res] × 4] }`,
  the same shape `pv.story` uses for its guns. It is written by the same 2.5 s debounce, which in free
  roam now also fires on gun and ammo changes (so ammo spent without a money change is saved too), and
  by the pagehide/visibilitychange flush. `startGame('free')` reads it through `loadFreeLoadout()`:
  missing or malformed fields fall back to unarmed, an owned gun with no ammo entry gets one magazine,
  and counts are clamped to the weapon's magazine and reserve sizes. Fists are still equipped at the
  start of each session. Old saves holding only `{ money }` load as before (cash, no guns). `pv.story`
  is unchanged.
- **Coast cost on Low accepted** as is (see Phase 3).
- How to play mentions that free roam keeps its own cash and guns.
- AUDIT.md gained a "Status after phases 0–7" section at the top; its numbered sections still describe
  the baseline (c1c41fc) they audited.

---

# Pass 2 — Feel, city life and audio (started 2026-12-20)

Plan approved by Dominic on 2026-12-20 with the recommended defaults for D1–D11, including the desktop
"aim held" definition (right mouse button held, or the left button while firing). Plan doc:
https://claude.ai/artifact/QUYhP6Mja6zJnfPS5G5XmW. Phases 3 and 5 were split up front (3a/3b, 5/5.5).

Measurement method for every phase below (scripts in `tests/`, run against `python3 -m http.server 8765`,
desktop Chromium via Playwright at 1024×768, deviceScaleFactor 1):

- **Startup:** navigation start → first animation frame with the title menu's buttons in the DOM
  (median of 5 fresh loads), and first gesture → sound bank ready (`initAudio()` → `AUD.ready`, median
  of 5). Budget: each within +25% of the Phase 0 baseline.
- **Frame time:** JS ms per `frame()` call (update + render + audio + save), Low preset, six fixed spots
  per district (the spots Phases 3 and 7 of pass 1 used), 0.9 s settle + 1.5 s sample each. Desktop
  numbers: they show relative cost only, not iPad fps.
- **Voices:** SFX pool = `AUD.voices`; music voices counted from what the step sequencer schedules.
  Stress test = 3 stars with three cruisers + an explosion + ~30 rounds of mixed gunfire, impacts and
  crashes within 150 units, sampled for 2.6 s.
- `tests/regression.js`: the eight end-to-end flows of Phase 7.5, runnable at any time.
- `tests/determinism.js`: seeds `Math.random` before the game scripts, keeps the rAF loop from running
  and steps `update(1/60)` through a scripted walk, drive (throttle, turn, handbrake, brake, reverse)
  and wall crash; prints hashes of every car, ped, the player and the camera. Used to prove refactors
  change nothing.

## Pass 2, Phase 0 — Baseline and constants scaffold

**Files:** `js/cars.js`, `js/main.js`, `js/audio.js`; new `tests/lib.js`, `tests/measure.js`,
`tests/regression.js`, `tests/determinism.js`. Playwright is found via `PV_PLAYWRIGHT`, then
`require('playwright')`, then the cached npx copy on this machine.

**Constants.** `HANDLING` in cars.js holds every car-physics value, as `HANDLING.player` and
`HANDLING.ai` built from a shared `HANDLING_BASE` (D1: split from the start so player tuning cannot
move the lane AI). `carPhys`, `carWorld` and `carCar` read `hset(c)`; car-car impulses average the two
cars' sets. The keyboard steering smoothing in main.js moved to `HANDLING.player.steerIn/steerOut`.
`AUDIO` in audio.js holds the compressor, music filters and echo, reverb return, the `sfx()` distance,
lowpass, delay, pan and reverb-send curves, and the bus fade times. No `carPhys`/`sfx()` signature
changed.

**Same behaviour:** `tests/determinism.js` prints identical hashes before and after
(`walk 1221722283`, `drive -521583957` ending at 4477,3176 heading 5.574, `crash 149884046` with the
car at 62 → 51 hp). Audio values are copied one for one (checked by reading; no audible test possible).

**Baseline numbers (Low, desktop Chromium), two runs before the change and one after:**

| | before (run 1 / run 2) | after |
|---|---|---|
| Load → menu interactive, median ms | 503 / 427 | 476 |
| Gesture → bank ready, median ms | 452 / 468 | 450 |
| Downtown mean / p95 ms | 1.17/1.62, 1.17/1.60 | 1.20/1.58 |
| Uptown | 0.92/1.22, 0.95/1.25 | 0.96/1.27 |
| Suburbs | 1.00/1.38, 1.03/1.42 | 1.03/1.40 |
| Coast | 0.76/1.00, 0.80/1.05 | 0.76/0.97 |
| Counts (spawn area) | 238 parked, 250 cars, 30–32 active, 21–23 peds | same |
| Voices idle on foot (SFX / music) | 1 / 0 | 1 / 0 |
| Voices, radio on in a car | ~0 / 16 | 0 / 16 |
| Voices, stress test peak (SFX / music / total) | 23 / 18 / 37, 21 / 18 / 37 | 21 / 18 / 36 |

Findings from the baseline that later phases address:
- **SFX passes its cap.** `Q.voices` is 18 on Low but the stress test peaks at 21–23 SFX voices,
  because `force: true` sounds (UI, the player's own shots, explosions) bypass the cap. Total with the
  radio reaches 36–37 because music voices are not counted at all. D11 (Phase 5) gives music its own
  pool of ≤10 and makes a forced SFX steal the oldest unforced voice instead of adding one.
- The startup budget is therefore ≤ ~590 ms to menu and ≤ ~570 ms to bank ready (+25% of the
  before-run medians, 465 and 460).

**Regression flows at Phase 0:** 7 of 8 pass. Flow 6 (three stations, pursuit track, resume) fails as
expected: the game has two stations and no pursuit track until Phase 5. Two test-script timing bugs
were fixed on the way (the 0.25 s weapon draw delay; cash being auto-collected before the check).

**iPad-unverified:** nothing in this phase changes behaviour.

**Startup re-baselined (Phase 1).** The menu number above includes the render-blocking Google Fonts
request, which made it swing from 350 ms to 2.8 s with network conditions. `measure.js` now aborts
every request that is not to the game server for the startup runs (set `PV_NET=1` to keep the
network). Offline, the Phase 0 code measures **111 ms** to menu (5 loads: 107–125) and 449 ms gesture
to bank ready. Budget for the rest of the pass: ≤ 139 ms and ≤ 561 ms. `tests/bench.js` was added for
frame cost: it seeds the game, stops the rAF loop and times 240 synchronous `update(1/60)` +
`render()` calls at each of the 24 spots, reporting the mean of the fastest 95% (the slowest 5% are
the chunk-cache builds a teleport causes). It repeats within ±1% run to run, where the live-loop
sample in `measure.js` swings ±10% on this machine.

## Pass 2, Phase 1 — Driving and on-foot physics

**Files:** `js/cars.js` (HANDLING.player v2 model, `steerInput`, `HANDLING.foot`), `js/main.js`
(input, on-foot movement, `aimHeld()`), `js/core.js` (right mouse button), `js/hud.js` (debug
overlay), `js/menu.js` (Frame counter: Off / FPS / Debug; How to play); new `tests/handling.js`,
`tests/bench.js`.

**Player car model (`HANDLING.player.v2`).** AI cars keep the original model untouched through
`HANDLING.ai` (the `else` branch of `carPhys` is the Phase 0 code).
- Acceleration `thr · T.acc · 0.7 · (1 − (v / 0.98·T.max)^1.25)` with low drag under throttle: a strong
  pull off the line that tapers into the type's real top speed (sedan 475, was 412).
- Off throttle: 0.3/s engine braking plus 22 units/s² rolling drag (half speed in ~1.9 s, was 1.0 s).
  Brake 680 units/s² (AI 950): top speed to a stop in 0.62 s for the sedan.
- Turning: yaw rate limit `min(|v| / 46, 620 / |v|, 3.6)` rad/s, so tight turns at low speed and a
  cornering limit at high speed (the old model reached 6+ rad/s at 60% speed). Yaw follows its target at
  8/s ÷ √mass, so vans turn in slower than hatchbacks.
- **Slip is real now.** The old model rotated the velocity with the body, so lateral slip only came
  from collisions (measured 0 in every manoeuvre). v2 keeps velocity in the world frame while the body
  rotates; grip (9/s, capped at 950 units/s²) pulls it back. The handbrake drops grip to 1.4/s and
  raises the yaw limit; after release grip returns over 0.65 s, so a slide carries and countersteer
  catches it.
- Walls: restitution 0.18 ÷ √mass (was 0.3 for every car) plus a scrape that bleeds up to 30% of speed
  along the wall. Car-car impulses average the two cars' restitution (player 0.2, AI 0.3).
- Steering input (`steerInput`): moves toward the key or stick at 5.5 units/s at rest, slowing to
  ~3 at top speed, and back to centre (or through centre) at 7/s, replacing the exponential lerp.

**On foot (`HANDLING.foot`).** Speeding up follows the stick at 10/s, slowing or stopping at 18/s (a
quick stop: 3 units/s left 0.15 s after release). Facing eases toward the walking direction at 11/s.
**Aim held** (approved): on desktop the right mouse button held, the left button held, or 0.4 s after
a shot or punch turns the player to the mouse; otherwise they face where they walk. On touch the
aim stick past 0.18 does the same (as before). Aiming slows you to 88 units/s and disables sprint.
`aimHeld()` is global for Phase 3a's "gun aimed at a ped" reaction. How to play's Mouse line says so.

**Debug overlay (D8).** Settings → Frame counter now has Off / FPS / Debug. `pv.settings.fps` stores
`false`, `true` or `'debug'`; old saves (`true`/`false`) read as before. Debug adds the car type,
speed and top speed, slip (units/s and degrees), yaw rate, steer, throttle, brake, handbrake, on-foot
speed with AIM/SPRINT, voices against the cap, and car/ped/particle counts and stars.

**Acceptance numbers** (`node tests/handling.js`; carPhys and steerInput at 1/60 s, no world):

| Check | Target | Phase 0 | Phase 1 |
|---|---|---|---|
| Sedan: top / time to 90% | ≤ 6.0 s, no step | 412 / 2.37 s | 475 / 3.37 s, max accel step 2 units/s² per frame |
| Sports car: top / time to 90% | ≤ 7.0 s | 630 / 2.20 s | 717 / 3.07 s |
| Van: top / time to 90% | — | 330 / 2.45 s | 382 / 3.50 s |
| 1 s full steer at 60% speed | ≤ 120°, slip < 35% | 251°, slip 0 | 97°, slip 25% |
| Turn radius at 150 units/s | — | 48 | 45 |
| Steer back under 0.05 | ≤ 0.35 s | 0.28 s | 0.15 s |
| Handbrake at 70% (0.6 s, full steer), then countersteer: recover to yaw < 0.6 rad/s and slip < 60 | ≤ 2 s | 0.67 s, no slip at all | 0.38 s; peak slip 85°, peak yaw 4.1 rad/s |
| 60 s random input | finite, moves | finite, max 407 | finite, max 396, 8.5k units |
| Head-on, both at 70% | bounded | 288 in → 86 out | 333 in → 83 out |
| AI, 60 s live downtown: longest stall off a red / steer sign flips per s at cruise | ≤ 6 s / < 3 | 0.3 s / 0.09 | 0.3 s / 0.03 (208 car-seconds at cruise) |

**Performance:** `bench.js` trimmed means (ms, Low) Phase 0 → Phase 1: downtown 0.830 → 0.825,
uptown 0.626 → 0.631, suburbs 0.614 → 0.620, coast 0.451 → 0.455 (within run-to-run noise). Startup
offline 111 → 112 ms to menu, 449 → 450 ms to bank. Voices unchanged (stress peak 21 SFX + 18 music).

**Regression:** flows 1–5, 7, 8 pass; flow 6 waits for Phase 5. Flow 2 now clears the lane ahead of
the hijacked car first: with traffic ahead the scripted drive sometimes crashed before the bail test.
`tests/determinism.js` hashes changed for walk and drive (expected: both models changed); the AI-only
part is covered by the AI row above.

**iPad-unverified:** how any of this feels. The numbers say the car is heavier off the line, slides
and recovers, and no longer pivots at speed; whether 0.7 launch, the 620 cornering limit and the 0.65 s
grip return feel right under a thumb is Dominic's call. Every value is in `HANDLING.player` with a
comment, and the Debug overlay shows the live numbers on the device. Touch steering uses the same
`steerInput` rate limit on the point-to-drive target, which may feel slower to respond than before.

## Pass 2, Phase 2 — Driving feedback

**Files:** `js/cars.js` (`slipAmt`, `bodyMotion`, `bump`, `HANDLING.body`, drawCar lean), `js/world.js`
(`kerbZone`), `js/main.js` (`CAMERA`, `camKick`, `shakeXY`), `js/combat.js` (shake calls),
`js/audio.js` (`AUDIO.engine`, gears, shift, tyre, horn variants, kerb; bank entries `horn2`, `shift`,
`kerb`).

- **Body motion (visual only, every moving car).** `bodyMotion` turns the accelerations the physics
  already produced into `c.roll` (cornering, speed × yaw rate), `c.pitch` (nose lift on throttle, dip
  under braking) and a spring `c.bob` kicked by impacts over 40 units/s and by crossing a kerb at speed.
  `drawCar` draws the wheels in place, shifts the body by 0.6 × roll/pitch, the cabin and roof by a
  further 0.4 ×, and scales by the bounce (≤ 12%). Caps: roll 1.7 units, pitch 1.5 units.
  `kerbZone(x, y)` classifies road / sidewalk / block in constant time (arithmetic column, 25-unit row
  table). Parked, sleeping cars skip all of it.
- **One slip value.** `slipAmt` (0..1) now drives skid marks (> 0.2), smoke probability and the tyre
  screech level, so they always agree. Sources: lateral slip from 75 to 275 units/s, handbrake above
  120, hard braking above 260, throttle-reversing, and launch wheelspin below 95 at full throttle (a
  short chirp and marks off the line). AI cars keep the old yes/no skid test.
- **Camera (`CAMERA`).** Follow 5/s (was 4). The look-ahead (0.42 s of velocity, capped at 230 units)
  has its own 1.8/s smoothing, so it swings round in a turn instead of snapping. Zoom uses a smoothed
  speed and zooms out at 1.4/s, back in at 0.8/s. **Shake** used a fresh random offset every frame
  (jitter); it is now smooth noise (two incommensurate sines per axis at ~11 Hz) whose amplitude decays
  exponentially (9/s). All shake sources go through `camKick(amount)`. Side effect: `render` no longer
  draws random numbers, which shifts the random sequence for everything after it.
- **Engine.** Five gears with hysteresis (shift up at 5700 rpm only with throttle, down at 2300),
  an upshift plays a `shift` thump and cuts the engine level for 0.09 s, clutch slip holds 3200 rpm off
  the line, the handbrake with throttle bounces off a limiter. Engine level now rises with load
  (throttle × low speed) and drops to 60% on the overrun. Values in `AUDIO.engine`.
- **Horns.** Pitch by car type (`HORN_RATE`: sports cars higher, vans and SWAT lower), a fixed per-car
  detune, and car ids alternate between `horn` and a new `horn2` chord. AI honks use the same.
- **Kerbs** play a low `kerb` thump for the player's car (rate-limited to one per 0.12 s).

**Measured:** in-game trace of a full-throttle run from rest in a sedan: shifts at 96, 183, 274 and
371 units/s; rpm stays 3,100–5,400 after the launch; pitch +0.47 at launch, falling to +0.13 near top
speed; zoom eases 0.94 → 0.63; look-ahead grows to 143 units. Turning at speed: roll −0.22, slip 0.13,
tyre gain 0.033. `camKick(12)` produces offsets of 3.0 → 0.4 over 0.2 s. Handling numbers unchanged
from Phase 1 (`tests/handling.js`); AI 20 s: worst stall 0.2 s, 0.02 flips/s.
**Performance:** startup offline 110 ms to menu; gesture → bank ready 449 → **501 ms** (+12%, three
new buffers; budget 561). Frame cost: with `render`'s old random draws put back so both builds see
the same world, downtown and uptown are within the benchmark's ±8% noise of Phase 1 (0.84–0.85 vs
0.87–0.94 downtown, 0.59–0.62 vs 0.66–0.69 uptown, ms). Isolated costs: `bodyMotion` ≈ 0.03 ms per
frame downtown; `kerbZone` was 0.04–0.06 ms with a linear search and is now below noise. Voices
unchanged (stress peak 21 SFX + 18 music). Regression 7/8 (flow 6 waits for Phase 5).

**iPad-unverified:** whether the lean reads at iPad scale, how the camera swing and the new shake feel,
and every sound (shift thump, tyre level, horns, kerb). Shake may feel softer than the old jitter.
If so, raise `camKick` amounts or `CAMERA.shakeHz`.

## Pass 2, Phase 3a — Pedestrian reactions

Phase 3 was split up front (see the top of Pass 2): 3a peds, 3b drivers, witnesses and gangs.

**Files:** `js/peds.js` (`REACT`, `PEDR`, `reactPed`, `resolveReact`, `pedThreats`, `nearBody`, new
states and poses, spawn checks, district looks), `js/main.js` (sort-and-sweep separation,
`pedThreats` call, alert kinds), `js/combat.js` and `js/cars.js` (alert kinds); new `tests/peds.js`.

- **Staged reactions.** `alertPeds(x, y, r, fromCop, kind)` takes a kind (`horn`, `punch`, `body`,
  `hijack`, `car`, `aim`, `shot`, `boom`; default `shot`, so old callers behave like gunfire). Each ped
  in range goes to **notice**: they stop and turn to the source for 0.05–0.5 s plus distance / 1500 s,
  so the reaction ripples outward. Then `resolveReact` picks **flee**, **cower** or **watch** (stand and
  gawk, a third of them pointing) from the kind's weights in `REACT`; bold peds (seed < 0.2) watch more,
  fearful ones (> 0.85) cower more, and nobody watches gunfire within 140 units. A horn mostly just
  startles (they look, then walk on). After fleeing, peds **recover**: they walk away from the scene
  for 2–4 s, glancing back, then rejoin the sidewalk loop. Severity (`REACT[k].sev`) stops downgrades: a
  ped running from gunfire ignores a horn; a ped watching a fist fight still runs when shooting starts.
  Being hit still calls `startFlee` directly (immediate, as before).
- **Gun aimed at a ped** (`pedThreats`): while `aimHeld()` with a gun out, peds within 320 units and
  ±0.24 rad of the aim raise their hands (`handsup` pose) and stay frozen while the aim stays on them;
  when it moves off they bolt (80%) or cower.
- **Car on the sidewalk:** when the player's car is on a sidewalk (`kerbZone` = 1) above 80 units/s,
  peds in its path (150 units + 0.25 s of speed ahead, car half-width + 12 either side) dive sideways for
  0.55 s at 2.6× walking speed, then flee or watch.
- **Bodies:** walking peds look for a body within 95 units every 0.5–0.9 s; a body draws reactions from
  at most six peds, so one corpse does not empty the street for good. Killing someone alerts 380 units
  as `body` (it used to be a full flee); the gunshot that caused it has already alerted as `shot`.
- **Drivers** still panic exactly as before for every kind except `body` and `horn` (Phase 3b gives
  them their own reactions).
- **D9:** every moving civilian now runs `pushObj` against buildings (it was only fleeing or running
  ones); a dodging ped that hits a wall reverses. Spawns inside a building or in water are rejected.
- **Separation:** sort-and-sweep on x instead of testing every pair, same push rule.
- **District variety:** uptown peds carry shopping bags or wear coats more (30%); 14% of suburban peds
  are joggers (sports tops, light shoes, 62–78 units/s, running animation on the sidewalk loop).

**Checks (`node tests/peds.js`):** 14 peds 40–430 units from a source, per kind, 1 s later:
shot → 8 flee, 5 cower, 1 watch; punch → 8 flee, 6 watch; explosion → 9 flee, 5 cower; horn → 9 walk
on, 4 watch, 1 flee. All 14 are in `notice` at 120 ms (none flee instantly); notice delay 0.22 s
nearest → 0.54 s farthest. All 14 back on the sidewalk loop within 20 s. Gunpoint: `handsup` while
aimed, `flee` 0.7 s after the aim moves off. Sidewalk car at 260 units/s: the ped dodges, then watches,
and is not hit (100 hp). Body: of six walkers passing a body, five reacted (2 watch, 1 flee, 2 still
noticing) within 1.5 s. 25 s of city life downtown (up to 69 peds): 0 of 6,396 samples inside a
building, 0 overlapping pairs under 7 units.
**Performance (bench.js trimmed means, ms):** downtown 0.819, uptown 0.768, suburbs 0.628, coast 0.445,
all at or under the Phase 2 numbers despite `pushObj` for every walker. Startup untouched by this
phase. Regression 7/8 (flow 6 waits for Phase 5).

**iPad-unverified:** how readable the poses are at iPad scale (hands up, pointing); whether the
notice pause feels natural or sluggish (`REACT[k].delay`, `PEDR.noticeDist`).

## Pass 2, Phase 3b — Drivers, witnesses, gangs

**Files:** `js/peds.js` (`WITC`, `WIT`, `witnessReport`, `witnessTick`, `call` state, driver startle in
`alertPeds`), `js/cars.js` (`DRV`, `scanHit`, `sirenYield`, unstick and go-round in `laneAI`, angry honk in
`carCar`), `js/story.js` (`GANGC`, `HANGOUTS`, `hangoutTick`, free-roam stare-down in `gangAI`),
`js/main.js` (calls, reset), `js/combat.js` (culprit flag); new `tests/street.js`, `tests/traffic.js`;
`tests/bench.js` also reports a 90% trimmed mean.

- **D3 witnesses.** `alertPeds` takes a sixth argument, `byPlayer` (default false, so every old call is
  unchanged); the punch, hijack and kill sites pass it. A ped who resolves to **watch** after seeing the
  player do one of those, with a clear line of sight to it, becomes the caller 60% of the time (`WITC`):
  phone pose, half turned away, a pulsing ring and "CALLING" above them, and a notice "A witness is
  calling the police". After 3–5 s: one star, never above two from witnesses, then a 30 s cooldown. Only
  one caller at a time. Hurting, scaring (anything that makes them flee) or killing the caller cancels it.
  Cops seeing a crime still work exactly as before; witnesses are the extra path when no cop is near.
- **Drivers.** Gunfire, explosions, punches and hijacks near a car: a hard stop for 0.2–0.55 s (half of
  them honk), then the existing panic (fast, ignoring lights). A panicking driver now swerves round a car
  or person in the way instead of waiting behind it. Bumped by the player: an angry honk (75%, at most one
  every 3 s per driver). **Sirens:** traffic ahead of a moving police car with its siren on, in the same
  direction and within 320 units, pulls 13 units right and slows to 45.
- **Stuck traffic without ghosting.** `scanAhead` now records what it found (`scanHit`). A car stopped
  for 3.5 s behind something that is not live traffic (a parked or abandoned car, a wreck, a car that is
  itself stuck) honks, reverses for 0.8 s with the wheel turned, then drives round on the left (48 units
  off its lane line, measured from where it stopped) for 2.2 s. Two tries, then the old ghost pass as a
  last resort. Cars queued behind moving traffic or at a red light wait as before (10 s before trying).
  Cops keep their old 1.5 s ghost rule.
- **D4 gangs.** Two free-roam hangouts (harbor docks, south suburb), free roam only and never during a
  chapter. They spawn off-screen 520–1150 units from the player on clear sidewalk spots. The crew stares
  you down; lingering within 170 units for 2.5 s, aiming a gun at one, or hurting one sets the whole crew
  on you (the story gang combat code from there on). Wiped out, a hangout refills after 120 s.

**Checks (`node tests/street.js`, three runs):** witness: caller appears, star 3.4–5.1 s after the
punch, cooldown set; hurting the caller cancels it (no star); a call at two stars stays at two. Driver at
gunfire: startle 0.25–0.46 s, speed 162 → 50–105 during it, then panic. Siren behind a car: yielding,
speed 43, moved 2.6–8.6 units right in 0.6 s. Car blocked by a parked van: reverse, go round, past it in
3.9–4.0 s, no ghosting, no damage (all three runs after fixing the reference line). Player bump: one
honk. Suburb hangout: 3 members on valid spots (harbor: 4), not hostile after 1 s nearby, all hostile by
3.7 s. **Traffic soak (`node tests/traffic.js`, 45 s downtown, 28 cars):** 5 go-rounds, 0 ghost passes,
longest stuck 11.1 s (a queue at a light).
**Performance (bench.js, same session, Phase 3a → 3b, ms, 95% / 90% trimmed):** downtown 0.838/0.820 →
0.843/0.824; uptown 0.784/0.578 → 0.885/0.597; suburbs 0.647/0.630 → 0.616/0.604; coast 0.465/0.440 →
0.449/0.429. The uptown 95% figure moves with where chunk-cache builds land (its p95 is a 120 ms build
frame in both builds); the 90% figure, which excludes them, is within 3%. Regression 7/8 (flow 6 waits
for Phase 5); `tests/peds.js` unchanged.

**iPad-unverified:** whether the caller is easy to spot and reach in time on a tablet; how the go-round
looks in dense traffic (it can nudge the obstacle).

## Pass 2, Phase 4 — Police escalation (D2)

**Files:** `js/combat.js` (`POLICE`, `POL`, `copsShoot`, `roadblockTick`, baton branch in `copAI`, siren mode
in `copCarAI`), `js/main.js` (fired flag, reset), `js/audio.js` (siren modes, star stinger pitch),
`js/cars.js` (`DRV` retune), `js/peds.js` and `js/story.js` (stinger argument); new `tests/police.js`.

- **Per star (`POLICE`):** 1–2 stars: cops chase and use batons (5 damage, a swing every 1–1.5 s, a small
  shove; no guns drawn), and keep 90 units off a player sitting in a car. Once the player fires a gun while
  wanted, or kills a cop, `POL.fired` is set and every cop may shoot, as before. From 3 stars cops shoot on
  sight. Pursuit cars kept on the player: 1, 2, 3, 4, 6. SWAT vans make up 60% of dispatches from 4 stars.
  Helicopter at 5 (unchanged). Time out of sight to lose them is now a table (11, 15, 19, 23, 27 s, the same
  values as the old 7 + 4 × stars); the stars flash meanwhile, as before.
- **Roadblocks (4+ stars):** when the player drives faster than 150 down a straight road, two cruisers
  (SWAT at 5 stars, half the time) park across both lanes 700–1050 units ahead, off-screen, mid-block, with
  their crews out beside them. One every 20 s at most; they are ordinary cars, so ramming through works.
- **Siren states:** each pursuing car carries `sirMode`: wail while routing, yelp on the player's tail, hi-lo
  for SWAT on the tail; roadblock cars show lights but are silent. The audio loop follows the nearest car's
  mode (it used to pick yelp from distance alone).
- **Stingers:** the star-up stinger plays a semitone higher for each star (`SND.star(n)`).
- **Phase 3b test fix and retune:** `makeCar` already adds the car to `cars`; the 3b tests added it a second
  time, which ran the test cars' physics twice per frame. With that fixed, `DRV` is retuned: stuck after
  3.0 s, full reverse for 0.9 s, and the go-round continues (up to 3 s more) until the obstacle is behind the
  car. Blocked-by-a-van check: past it in 7.8–7.9 s in four runs, no ghosting, no damage. Traffic soak:
  4 go-rounds, 1 ghost pass, longest stuck 10.9 s.

**Checks (`node tests/police.js`):** 1 star from a punch, two foot cops for 4 s: 0 cop shots, player 100 →
80 hp, no guns drawn. After the player fires once: 4–7 cop shots in 4 s. 3 stars without firing: 4 shots in
3 s. Stingers for stars 1–5 at rising pitch. Dispatch over 20 s: 4 stars, 3–4 pursuit cars (2–3 SWAT);
5 stars, 3–5 cars (3–4 SWAT) and the helicopter. Roadblock: 2 cars 750–967 units ahead, one per lane, off
screen, 4 cops out. Siren: SWAT close = hi-lo, distant cruiser = wail, roadblocks silent. One star with
nobody looking: lost after 11.1 s (table: 11). **Regression:** 7/8 (flow 6 waits for Phase 5).
**Performance (bench.js, ms, 95%/90% trimmed):** downtown 0.827/0.809, uptown 0.706/0.575, suburbs
0.629/0.613. Some runs crashed the headless browser while the music model setup was finishing in the
background; the same runs passed afterwards.

Pushed and deployed 2026-12-21 after the overnight pause.

**iPad-unverified:** whether baton chases feel fair at 1–2 stars; how the siren modes and stinger pitch sound.

## Pass 2, Phases 5 and 5.5 — Music system and generated tracks (Path B)

**Files:** `js/audio.js` (`MUSIC`, `MUS`, `radioNow`, `musicWant`, `musicSwitch`, the two track decks, `SONGS`
and the synth instruments, the D11 pools in `sfx()`, `BANK_LATE`), `js/menu.js` (station names, credit),
`deploy.sh` (copies `assets/`), new `assets/audio/` (9 tracks), new `tests/music.js`.

- **What plays where:** title screen → `menu`; pause and cutscenes → `night`; in a car → the station
  (`VALOR WAVE` synthwave, `K-PORT 104.5` hip-hop, `HARBOR FM` lounge jazz; two songs each) or nothing when
  the radio is off; in a car with stars → `heat`; on foot → no music (city ambience). Q / the RADIO button
  cycle the three stations and off. `radioNow()` returns the key (`off` when silent).
- **Switching:** every radio change (station, off, pursuit and back) plays a short static burst and
  crossfades over 0.8 s. A station remembers its track and position when you leave it, so a pursuit or a
  pause resumes it where it was (D6). The first time a station is heard it starts at a random point in its
  first 40 s, like live radio. Station tracks play in turn; the three themes loop.
- **Mood:** the in-car radio is band-limited (90 Hz–7.2 kHz); `heat` opens up with the stars (lowpass
  2.6 kHz at 1 star, 4.2 kHz at 2, full from 3), and the synthesized `heat` song adds hats, arpeggio and
  lead as the stars rise.
- **D6 duck:** music drops 6 dB while a siren other than the player's own is within 300 units.
- **D11 pools:** SFX pool = `Q.voices` (18 Low, 24 Medium, 32 High); music pool = 10; master = SFX + music,
  never below 28. A forced sound (guns, explosions, UI) arriving at a full SFX pool stops the oldest
  non-forced voice, or the oldest voice of all if every one is forced, so the pool never goes over. Music
  never takes SFX voices: music notes are counted by the time they actually sound (notes are scheduled
  0.25 s ahead), a playing track deck counts as one, and lower-priority notes (hats, then pads and arps)
  are held back first. The debug overlay (frame counter set to Debug) shows `sfx n/cap music n/cap ui n`.
- **Tracks:** `assets/audio/<name>.m4a`, AAC-LC 96 kbps stereo 44.1 kHz, loudness-matched to −16 LUFS,
  streamed through two `<audio>` elements wired into the music bus (`createMediaElementSource`), not decoded
  into memory. Both elements are made inside the first tap (and played once, silently) so iOS allows them
  to play later. **Lazy:** no track is requested at page load; the menu theme is requested after the first
  tap, a station's track when it is first tuned. Until a track is playing, and for good if it fails to load
  or the browser cannot play AAC, the key plays its synthesized song instead (`SONGS`), and the track takes
  over with a crossfade when it starts.

| Track | Length | Loudness | Size |
|---|---|---|---|
| wave1, wave2 | 89.3 s, 87.4 s | −15.9, −16.0 LUFS | 1.11, 1.09 MB |
| kport1, kport2 | 85.6 s, 88.7 s | −15.9, −16.0 | 1.08, 1.10 MB |
| harbor1, harbor2 | 90.0 s, 88.5 s | −16.0, −16.1 | 1.10, 1.09 MB |
| heat (loop) | 85.5 s | −15.8 | 1.06 MB |
| menu (loop) | 85.4 s | −15.7 | 1.06 MB |
| night (loop) | 84.2 s | −16.0 | 1.03 MB |

Repo delta 9.3 MB (9.7 MB of files). **How they were made:** audio-studio-mcp 2026 on the RTX 3080, driven
over its HTTP endpoint from Bash. Stable Audio 3 **Medium did not fit**: the desktop already holds about
2.8 GB of the 10 GB card and the medium model needs about 7.6 GB, so every request ran out of GPU memory,
even at 30 s. I switched to the **small-music** model (`AUDIO_STUDIO_SA3_MODEL=sm-music`, 3.5 GB download),
which made each 90 s track in about 13 s. One candidate per track, 8 steps, fixed seeds; the prompts and
seeds are in the `.json` sidecars in `~/AudioStudio`. Post-processing with its `process_audio`: station
tracks trimmed of trailing silence with a 2.5 s fade out; themes cut to 85.71 s (a whole number of bars at
their tempo: 50 bars at 140, 30 at 84, 25 at 70) and made seamless loops with a 200 ms (heat), 300 ms
(menu) and 1.5 s (night) crossfade; all normalized to −16 LUFS, −1 dBFS ceiling; then ffmpeg AAC.
Licence: Stability AI Community License, approved by Dominic for the public URLs; the How to play panel
carries "Powered by Stability AI". The MCP is registered for Dominic in his user config (`audio-studio`,
small-music model, stdio) and appears in his next Claude Code session.

**Synthesized songs (fallback):** each has a tempo, swing, an instrument set and a form of sections; a section
is 4 bars of chords plus 16-step patterns.

| Song | Tempo, swing | Instruments | Form |
|---|---|---|---|
| wave | 108, straight | saw bass, saw pad, pluck arp, saw lead, synth kit | intro A A B A B |
| kport | 90, 16% | 808 sub, electric piano, square lead, boom-bap kit, shaker | intro A A B A B |
| harbor | 96, 22% | walking upright bass, electric piano, vibraphone, sax-like lead, brushes and rim | intro A A B A |
| heat | 140, straight | 16th saw bass, chord stabs, pluck arp, square lead, breakbeat kit, tom fills | A A B A B B |
| menu | 84, 10% | sub, electric piano, muted-trumpet lead, trip-hop kit | intro A B A B |
| night | 70, straight | sub, slow saw pad, sparse piano | A B |

Leads are generated once per section from chord tones with a seeded generator, so each section has its own
repeating motif. The form loops after the intro. Seven extra drum and static buffers (`BANK_LATE`) are
rendered after the main bank is ready, so they are not on the path to the first sound.

**Checks (`node tests/music.js`, Chromium, tracks present):** title → `menu` (track started 20 ms after
its synth stand-in); on foot → `off`; in a car Q cycles `wave`, `kport`, `harbor`, `off`, `wave`; each track
started 80–120 ms after the switch. 3 stars → `heat` (lowpass 7.2 kHz, the radio band), 1 star → 2.8 kHz;
cleared → `kport` resumed at 4.66 s (it had been left at 4.65 s). Siren 130 units away → duck 0.5; gone →
1. Pause → `night`, resume → back to the station. Stress (40 forced gunshots, 4 explosions, 6 UI sounds at
once, High: SFX cap 32): highest SFX count seen 32, 24 voices taken over, music 7 of 10. Synth fallback
only (tracks disabled), 6 s each: wave peak 9 voices, 0 notes held back; kport 11 (one over while a deck
faded out), 1 held; harbor 9, 5 held; heat at 5 stars 11, 45 held (hats first). Transition log excerpt:
`kport -> heat`, `load heat`, `track heat`, `heat -> kport`, `load kport1 @4.6`, `track kport1`.
**Regression: 8/8** (flow 6 passes for the first time). **Startup (offline, Low):** menu 117–132 ms
(budget 139). Bank ready: this session's machine is slower than Phase 0's; measured back to back, Phase 4
gave 580/581 ms and this build 587/664 ms with a 520–665 ms spread between runs, against a 561 ms budget set
from the 449 ms baseline. The critical path renders the same buffers as Phase 4. **Frame cost (bench.js,
ms, 95%/90% trimmed):** downtown 0.881/0.858, uptown 0.747/0.621, suburbs 0.669/0.652, coast 0.514/0.491
(bench runs without audio; the difference from Phase 4 is machine noise in this session).

**Owner to judge (iPad-unverified):** whether the generated tracks are any good (I cannot hear them; small
model, one candidate each); that iOS Safari plays the `<audio>` decks after the first tap; the station mix
level against engine and city sound (`MUSIC.trackGain` 0.75).

## Pass 2, Phase 6 — Sound effects

**Files:** `js/audio.js` (`SFXV`, `varJitter`, `SFX_VARIANTS`, `STEPG`, `AMB`, new bank recipes, the surf
loop, variant picking in `sfx()`), `js/world.js` (`groundAt`), `js/cars.js` (wall scrape in `carWorld`),
`js/hud.js` (map-open sound), new `tests/sfx.js`. `sfx()` keeps its signature and spatial path.

- **Layered guns:** each gun is now crack + body + mechanism + tail. Pistol and SMG gain a slide/bolt click
  (a short filtered square at 45 ms and 30 ms); the rifle gains a separate supersonic crack (12 ms of
  4.5 kHz+ noise) and a street slap 140 ms later; the shotgun gains a low boom (55→32 Hz).
- **Variants:** 18 sounds (guns, cop gun, punches, bullet hits, ricochet, footsteps, shells, light crash,
  thud) have 2–4 renderings. Variant 0 is the recipe; the others render the same recipe with every pitch
  (±6%), noise filter (±14%), length (±10%) and level (±12%) moved by a seeded amount. `sfx()` picks one at
  random and never the same one twice running (12 pistol shots: 0 repeats). Variants are rendered in the
  background after the bank is ready (283 ms in Chromium), so they cost nothing before the first sound.
- **Footsteps by ground (D7):** `groundAt(x, y)` returns `wood` (piers), `sand` (beach), `grass` (parks,
  lawns, fields, palm lawns) or `concrete` (everything else). Concrete has 4 renderings, sand 3 (soft thud
  with grain ticks), grass 3 (brushy, no click), pier wood 2 (hollow knock with a little ring).
- **Coast bed:** a surf loop (brown noise swelling on a 9 s period, with foam hiss) that is loudest on the
  beach (0.153), lower at Ocean Blvd (0.104), faint 600 units inland (0.033) and silent downtown (0.002),
  panned toward the sea. Gulls replace half the distant events within 600 units of the shoreline.
- **City bed:** police radio chatter (a squelched burst of band-limited voice-like blips) every 7–13 s while
  wanted. Bullet hits on cars sometimes add glass; cars sliding along a wall (over 140 units/s along it)
  scrape, at most every 0.35 s; opening the full map has its own sound.
- Tuning lives in `SFXV`, `SFX_VARIANTS`, `STEPG` and `AMB`. The new one-off sounds (gull, chatter, scrape,
  glass hit, map open) are rendered with the music drums after the bank is ready.

**Checks (`node tests/sfx.js`, Chromium):** variants built 283 ms after the bank; 96 buffers. Footsteps:
pier → stepW, beach → stepS, park → stepG, sidewalk → stepC. Gun statistics (variant 0: length, peak, RMS of
the first 50 ms, zero crossings per ms in the first 30 ms): pistol 0.9 s, 0.367, 3.8; SMG 0.55 s, 0.247,
5.9 (brightest); rifle 1.3 s, 0.300, 3.3; shotgun 1.5 s, 0.496 (loudest), 2.0 (darkest); cop gun 0.85 s,
0.319, 4.0. Variants correlate 0.53–0.85 with variant 0 (same character, audibly different). Wall scrape
fired 3 times over 0.64 s of sliding. Gulls 12 of 30 events on the beach; one chatter burst on being wanted.
Burst of 30 shots, 30 impacts, 30 steps and 3 explosions at High: at most 32 voices (cap 32). At Low the
measure.js stress stays at 18 SFX (cap 18). Regression 8/8; determinism unchanged
(walk -97797518, drive -1486231202, crash -1746350470). Measured back to back with Phase 5: bank ready
502 ms vs 517 ms (budget 561), menu 112 vs 119 ms (budget 139); frame cost (95% trimmed) downtown 0.888 vs
0.913 ms, uptown 0.866 vs 0.767, suburbs 0.654 vs 0.719, coast 0.487 vs 0.539, which is within this
machine's run-to-run spread.

**Owner to judge (iPad-unverified):** how the guns, footsteps, surf and chatter actually sound and sit in
the mix; I can only measure the buffers.

## Pass 2, Phase 7 — Mix, performance and docs

**Files:** `js/audio.js` (`MIX`, `MUSIC.trackGain`), new `tests/mix.js`, `AUDIT.md` (a pass-2 status section
above the earlier one; sections 1–7 untouched).

**How the mix was measured.** `tests/mix.js` taps the master compressor's output and the SFX, ambience and
music buses with analysers and reports RMS and peak (dBFS) over a 1.5–2.5 s window, plus the compressor's
deepest gain reduction, in eleven situations. Desktop Chromium, default settings (master 0.85, SFX 1, music
0.55, ambience 0.7). A loud mix is what this measures, not what it sounds like.

**Targets and changes.** Driving with a station on, the radio was 7–8 dB under the engine; it should be
close to it (GTA keeps the radio forward in the car). The generated tracks went from 0.75 to 0.9 on their
deck, and the player's engine is trimmed to 0.75 while a station plays (`MIX.engineUnderRadio`). Nearby
sirens pulled the compressor down 7.2 dB in a pursuit, pumping everything else, so a cruiser's siren went
from 0.13 to 0.10 (`MIX.siren`). Nothing else changed.

| Situation (after) | Output RMS | Output peak | SFX | Ambience | Music | Compressor |
|---|---|---|---|---|---|---|
| Title screen | −25.0 | −8.3 | — | −29.3 | −32.0 (intro) | −0.9 |
| On foot downtown | −24.9 | −12.1 | — | −28.1 | — | 0 |
| On foot, beach | −29.7 | −18.3 | — | −32.6 | — | 0 |
| In car, idle, K-PORT | −19.3 | −5.4 | −27.8 | −35.2 | −23.4 | −1.3 |
| In car, driving, K-PORT | −18.6 | −4.8 | −22.9 | −39.2 | −25.4 | −1.5 |
| In car, radio off | −25.7 | −14.0 | −29.6 | −35.7 | — | 0 |
| One pistol shot | −22.3 | −4.6 | −24.6 | | | −2.0 |
| One shotgun shot | −18.0 | −3.9 | −19.4 | | | −3.3 |
| Explosion at 120 | −13.5 | −3.4 | −13.6 | | | −4.4 |
| Firefight (16 player + 16 cop shots in 1.8 s) | −15.3 | −1.4 | −13.6 | | | −7.0 |
| Pursuit, 3 stars, in car | −18.6 | −1.7 | −19.4 | −30.3 | −35.5 | −5.8 |

Before the change: driving with the radio, music −26.9 under an engine at −20.1; pursuit compressor −7.2 dB.
Nothing reaches 0 dBFS; the firefight is the only situation where the compressor works hard, by design.
The pursuit theme sits about 10 dB under the radio because sirens duck it 6 dB (D6) and it goes through the
in-car radio band; I left that, as the sirens should lead in a chase. Numbers move ±2 dB between runs because
traffic, the city events and the track position differ.

**Performance and startup** were measured at the end of Phase 6 against Phase 5 back to back (bank ready
502 ms, menu 112 ms, all four districts within this machine's run-to-run spread); Phase 7 changes three gain
values only.

## Known limitations after pass 2 (iPad-unverified)

The earlier list above still applies. Added by pass 2, all measured in desktop Chromium only:

- **I could not hear or feel anything.** Handling, body roll, camera shake, every sound, the music and the
  mix are tuned from numbers (slip angles, buffer statistics, RMS). How they feel and sound is for the owner.
- **Generated music** was made with Stable Audio 3's small music model (the medium model does not fit the
  RTX 3080 next to the desktop), one take per track. Quality is unjudged.
- **iOS `<audio>` playback through Web Audio**: the decks are unlocked on the first tap with a silent clip;
  that Safari then lets them play, and that `createMediaElementSource` output is audible on iOS, is
  unverified. If either fails, the synthesized songs play instead.
- **Data use:** the tracks are about 1.1 MB each and are only fetched when first heard (up to 9.7 MB if every
  station and theme is played).
- **Real fps on iPad** with the pass-2 systems (ped reactions, witnesses, roadblocks, variants, the surf
  loop) is unmeasured; desktop frame cost per district is unchanged within noise.
- **Footsteps by ground** use the map's ground types; puddles, interiors and docks other than the piers count
  as concrete.
- **Police radio chatter** is a synthesized squelch with voice-like blips, not speech.

## Pass 2, Phase 7.5 — Regression sweep (2026-12-22)

Every script in `tests/` run in turn on the final build (desktop Chromium, auto preset unless noted). All
exited 0 with no page errors.

- **regression.js 8/8**: story Begin and intro cutscene; hijack, drive, bail out, recover; punch, cash
  pickup, buy and equip a gun; full map and waypoint; weapon wheel, reload, drive-by; radio stations,
  pursuit and resume; volume sliders; saves survive a reload.
- **determinism.js** unchanged since Phase 6: walk −97797518, drive −1486231202 (ends 4353, 2891),
  crash −1746350470.
- **handling, peds, street, traffic, police:** pass with the Phase 1–4 behaviour (witness star after
  3.6 s, a hurt caller cancels; siren yield; go-round without ghosting; batons only at 1 star until the
  player fires, then 4 cop shots; dispatch 4 stars 4 cars + 4 SWAT, 5 stars helicopter; roadblock 805–817
  units ahead, across the road).
- **music:** menu, cycle wave → kport → harbor → off → wave, heat lowpass 7.2 kHz, duck 0.5 / 1, pause →
  night → back to kport, SFX pool peak 32 of 32.
- **sfx:** pier/beach/park/sidewalk footsteps, 0 repeated variants in 12 shots, burst peak 32 of 32.
- **mix:** as in Phase 7, no output above −1.4 dBFS.
- **measure.js Low / High:** SFX stress capped at 18 (Low) and 32 (High); no music voices dropped.
- **bench.js** (95%/90% trimmed ms, quiet machine): downtown 0.881/0.861, uptown 0.870/0.651, suburbs
  0.672/0.653, coast 0.518/0.497, the same as Phase 6 (0.888, 0.866, 0.654, 0.487).

**Startup is unconfirmed against its budget.** Another program on this machine (a Playwright perf script
from a different project) kept starting headless Chrome at 600–700% CPU during the sweep. Menu
interactive stayed within budget in every run (112–136 ms of 139). Bank ready swung with that load:
Phase 6 and Phase 7 builds alternated gave 505/636/1462 ms and 567/582/657 ms. Phase 7 does not touch the
bank code path (three gain values), and on a quiet machine at the end of Phase 6 the bank was ready in
502 ms (budget 561). A clean rerun with nothing else running is still owed.

# Classroom retention decisions (2026-12-22)

Audience: school teenagers on iPads, phones and Chromebooks, in 2 to 5 minute sessions. Each ambiguous point took the simplest robust option. Everything here was checked in desktop Chromium with touch and device emulation; nothing was tried on a real iPad, phone or Chromebook.

## Reliability prerequisites
- Context-loss recovery, fists by default and the full map already existed; they got tests. Pooling and the blocked-exit check were missing.
- **Pooling.** `addP(type, x, y, vx, vy, life, max, s, g, c, a, r)` takes plain arguments and refills objects from `partPool`; tracers use `tracerPool`. Live particles are packed in place, so there is no per-frame splice and draw order is kept.
- **Blocked exit.** Order: driver door, passenger door, behind, in front, then a widening ring up to 160 units. A spot is blocked by a building, a solid, water, another car, or a wall between it and the car. Bailing out of a moving car uses the free side. Before this, leaving a car beside a wall put the player inside the building.

## P0: session shape
- **Continue** resumes the mode played last. The brief says free roam; a player who left in story mode goes back to the story city instead, so they do not lose their place. Place, car, health and weapon in hand come back. A saved place inside a wall, in water or out of the map falls back to the start point.
- **New game** opens the mode menu. Free roam there asks "Keep my cash and guns" or "Start from zero", so one tap never erases a wallet.
- **Checkpoint interval: 150 s** of active play (paused, knocked-out and cutscene time does not count), plus one when a chapter is passed.
- **Retry.** R or the Retry button. Free roam: respawn at the last calm place (no stars, not hurt for 5 s, sampled every 5 s). Mission: restart at the step that was lost, with the stars that step had. The old prompt still opens if the button is ignored.
- **Autosave.** 0.5 s after a change to money, guns, reserve ammo, weapon in hand, mission step or unlock; the place at least every 20 s; at once on pagehide, on hiding the tab, and as a police chase, gang fight or chase step starts.
- **Schema.** `SAVE_V = 2`; `MIGRATE[n]` lifts version n to n + 1. Version 1 is any save without a `v` field. Version 2 adds `pos` and, for the story, `cur` (the mission step).
- **Blocked storage** keeps the session in memory and shows one notice. `navigator.storage.persist()` is asked once per device.
- **Teacher screen.** Esc or ~ (Shift and the backquote key), a page button under II, hiding the tab, or leaving full screen with Esc. An open gun store, map, weapon wheel or cutscene takes Esc first, as before; ~ always hides at once. A plain backquote still picks fists. **P is now the pause key**, so `regression.js` flow 7 and `music.js` press P where they pressed Esc.
- **Discreet** hides the HUD, notices and siren edge glow, and removes 60% of the colour. Touch controls stay visible.

## P1: silent, one hand, no gore
- Sound is off for everyone until turned on, including players from before this change. `initAudio()` is only reached through `wantAudio()` or `soundOn()`. The "Sound on" offer shows on the first screen until it is tapped or a game starts; after that, Settings or M.
- Siren glow swings about once a second and is steady when the device asks for reduced motion. Damage and low health darken the edges.
- **One-hand** is automatic when the short side of the screen is under 600 px. Pad 380 x 320 px at the bottom, on the side touched last when the screen is wider. On foot: drag walks, tap attacks (nearest hostile in sight, never a bystander picked by itself), swipe up enters or leaves. In a car: hold left, middle or right; pull down to brake and reverse. The car only drives while the thumb is down.
- The death screen reads KNOCKED OUT in white. Blood particles and pools were removed from the code, not hidden.

## P2: progress and rewards
- **Job** = a chapter passed, a gang corner cleared, a chase of 2+ stars lost, or a mystery call finished. XP: job 100, first chapter pass 300 (replay 80), mystery call 120, new car driven 40, checkpoint 30. Rank n to n + 1 costs 150 + 100(n - 1) XP and pays $50 x the new rank. District control: job 10%, new car 4%, checkpoint 3%.
- **Unlocks (jobs):** sedan 0, hatchback 1, pickup 2, muscle 4, SUV 6, sports 9, taxi 12, van 16, police cruiser 20, SWAT truck 26. Unlocked cars can be parked nearby from the pause menu, not while wanted.
- The meters are on the pause screen, which opens on them; the full map keeps its space for the map.
- **Checkpoint bonus: 25%.** Rolled with mulberry32 from the save's seed and the checkpoint number.

| Bonus | Share | Content |
|---|---|---|
| Cash | 45% | $100, 150, 200, 250, 300 or 400 |
| Ammo | 25% | 2 magazines for the gun in hand; $150 with no gun |
| Car | 15% | sports, muscle or SUV parked nearby; $200 if there is no room |
| Mystery call | 15% | next session: a package 600 to 1,200 units away, 150 s, $300 to $500 and a job |

- **Daily run.** The brief asks for a fixed world seed per day and also for world generation to stay as it is. The city map is therefore the same every day, and the date seeds the start point, parked cars, traffic and people. What happens after the start is live and not replayable. Five minutes or one knock-out. Score = stars x 1,000 + dollars earned + seconds x 5. It never touches the free-roam wallet.
- **Dynamic difficulty.** 3 knock-outs with no checkpoint between them: aggression -0.12, healing +0.12. 5 unbroken minutes at 3+ stars: aggression +0.10. Caps: aggression 0.76 to 1.30, healing 1.00 to 1.24. Aggression scales police aim, fire rate and dispatch. The last 40 changes are kept in `pv.prog` and printed to the console. The daily run always uses 1.
- **Loss limits.** Hospital fee 10% of cash, at most $500. A failed mission costs nothing.

## P3: low-end and school networks
- **School mode** = Low with 100 particles and no reverb. Auto picks it on touch, ChromeOS, or 4 GB and less. Low stays as a manual choice. The 30 fps cap is off by default.
- **Font.** Added by script, so it cannot block. Before this, a font server that never answered (a filtered network) stopped the game from starting at all.
- **Service worker.** `sw.js` at the root, on https only (or `?sw=1`), so local development never sees cached files. `CACHE_V` is a hash of the page and scripts: run `node tests/offline.js --stamp` before a deploy, and the test fails when it is out of date. The 9.7 MB of music is stored only once a player turns sound on, so a silent class does not download it; without it the synthesized songs play.
- `deploy.sh` (not in git) now copies `sw.js` too.

## Measurements
This machine, Chromium, load average 2 to 5, medians.

| | Result |
|---|---|
| Menu ready | 121 ms (118 to 125, 7 runs) |
| Continue tap to first playable frame | 52 ms (51 to 54, 7 runs) |
| Startup to playable | about 174 ms, without the player's own reaction time |
| Sound bank ready, menu idle | 494 ms, against 498 ms for the previous build (budget 561) |
| Sound bank ready, starting a game on the same tap | 1.13 s, against 1.12 s for the previous build |

Frame time, `bench.js`, 100 frames a spot, 95% / 90% trimmed ms:

| | Downtown | Uptown | Suburbs | Coast |
|---|---|---|---|---|
| Previous build, Low | 0.927 / 0.900 | 0.639 / 0.603 | 0.653 / 0.636 | 0.452 / 0.433 |
| This build, Low | 0.901 / 0.875 | 0.853 / 0.592 | 0.663 / 0.645 | 0.482 / 0.464 |
| This build, School | 0.911 / 0.884 | 0.845 / 0.598 | 0.660 / 0.644 | 0.478 / 0.459 |

The 95% uptown figure moves with a few slow map-drawing frames; the 90% figures are level with the previous build. The sound bank number left open by pass 2 is settled by the third row.

# GitHub Pages migration (2026-12-22)

- **Live:** the hub at https://zenif74.github.io/ and the game at https://zenif74.github.io/port-valor/.
- **How the addresses map.** GitHub serves a repository named `zenif74.github.io` (a user site) at the domain root, and any other repository with Pages on (a project site) under its own name. This repository, `port-valor`, is a project site: its root was already published at `/port-valor/` from `master`. So the game stays at the root of this repository and the old copy was updated in place.
- **No `port-valor/` folder.** The brief asked for the game in a `port-valor/` folder with the hub at the root. In this repository that would have put the hub at `/port-valor/` and the game at `/port-valor/port-valor/`. Dominic then made clear that the existing link should simply be updated, so nothing was moved or renamed.
- **Hub.** Its own repository, [zenif74.github.io](https://github.com/Zenif74/zenif74.github.io), created for this: `index.html`, `games.js` (`{ title, category, path }`, optional `cover` and `about`), `app.js`, `styles.css`. No framework, no web font. A new game is one line in `games.js` plus a folder there, or its own repository with Pages on. Never add a `port-valor` folder to the hub repository, because this repository owns that address.
- **Branch.** The brief says "main"; the default branch here is `master`, and it was kept. A push to `master` publishes the game within a minute or two. Pages serves the branch as it is (`.nojekyll`), so the docs, tests and screenshots are reachable too, as they already were in the public repository.
- **Subpath.** The page, scripts and music already used relative paths. The service worker is now registered as `./sw.js` with scope `./`, and its list is relative to `sw.js`. No `<base>` tag. There is no PWA manifest in the project, so there was no `start_url`, scope or icon path to change, and none was added. The page has its own inline icon, so browsers do not ask the domain root for `/favicon.ico`.
- **Saves.** Keys start with `pv.` and do not depend on the path. They belong to the domain: players of the old copy on github.io keep their save (it is migrated), players of port-valor.pages.dev start fresh. Every game on the hub shares one storage area, so each game needs its own key prefix, and its own cache prefix if it has a service worker (this one deletes only `pv-` caches).
- **Before a push to `master` that changes the page or scripts:** `node tests/offline.js --stamp`. Without it, returning players keep the cached version.
- **Cloudflare** (port-valor.pages.dev) was left as it is, on the version before the classroom pass.
- **One-hand fix found on the way.** A swipe up walks the player a few steps before it registers, which could carry them out of reach of the car. It now uses the car or shop in reach where the thumb went down.
- **Open:** story text still contains "kill" language after the no-gore pass, which covered visuals only.

# Playtest + GTA 6 alignment (2026-12-22)

Scripted playtesting of the finished classroom build, then five systems on top of it. Everything below was checked in
desktop Chromium, partly with touch and device emulation. Nothing was tried on a real iPad, phone or Chromebook, and
nothing here says how the game feels: scripts measure positions, money, stars, time, cost and what is on the screen.

## State probe and frame stepper

`window.__pvProbe()` returns a new plain object and changes nothing (`js/main.js`):

```
v, state (menu | free | story | daily | paused), mode, overlay (notes | shop | safehouse | map | pause | cutscene | wheel | null),
time, frame, x, y, angle, health, armour, dead, action, weapon (-1 fists, 0-3 guns), ammo [[magazine, reserve] x4], owned [x4],
money, wanted, heat, inCar, car { type, x, y, angle, speed, hp, security, tracker } | null,
tools [slim jim, key cloner, scanner], stash, outfit,
mission { id, index, step, steps, type, objective } | null, offer, failed,
profile { tier 0-4, name, score, civilians, police, alreadyDown, reckless, locked },
peds, cops, down, cars, particles, district, hud { density, drawn [...] },
districts { Downtown, Uptown, Suburbs, Coast }, renderScale, dpr, quality
```

`window.__pvAdvance(ms, stepMs)` runs the game's own update and render for that much simulated time, at once. The first call
stops the live loop; `__pvAdvance(false)` starts it again. The game never calls either function.

## Harness commands

| What | Command |
|---|---|
| Server | `python3 -m http.server 8765` in the repository root |
| Playtest, all scenarios | `node tests/playtest.js` (results in `tests/playtest-results/`) |
| One scenario, other folder | `node tests/playtest.js S5 --out try` |
| New system tests | `node tests/profile.js`, `security.js`, `huddensity.js`, `safehouse.js`, `districts.js` |
| Playwright MCP | `claude mcp add playwright -- npx @playwright/mcp@latest --caps=vision` |
| OpenPlaytest, the game side | `OPENPLAYTEST_ADAPTER_TOKEN=<16+ random characters> node tests/openplaytest-bridge.js` |
| OpenPlaytest, a patrol batch | `OPENPLAYTEST_ADAPTER_TOKEN=<same> uvx openplaytest@0.6.0 run tests/openplaytest.toml --loop 2 --skip-relogin` |
| OpenPlaytest, the brief | `uvx openplaytest@0.6.0 export <run folder> --format agent-brief --out brief.md` |

- **Playwright MCP** is registered for this project on Dominic's computer and connects (`claude mcp get playwright`). Asked
  directly, the server lists 31 `browser_*` tools. The `/mcp` screen itself could not be opened from the session that did this,
  and a new server's tools load only in the next session, so the screenshots in this campaign were taken with the Playwright
  library and read as pictures. Undo with `claude mcp remove playwright -s local`.
- **OpenPlaytest** (Python, Apache-2.0) is available. Version 0.6.0 is an alpha, a few weeks old, from one author, so its source was
  read first and it ran in a sandbox with no access to the home folder. It has no web adapter, so `tests/openplaytest-bridge.js` speaks its
  protocol on 127.0.0.1. No language model is configured: the patrol is a fixed script. Nothing was added to the game.
- **Patrol result** on the finished game: 2 runs, 25 of 25 steps passed in each, no findings. The exported agent brief is `tests/playtest-results/openplaytest-brief.md`. An earlier batch on the probe alone passed 24 of 24 and 22 of 24; the two misses were the patrol script starting its second run away from the title screen.
- `SEEDED` in `tests/lib.js` makes Math.random repeatable in a test page. The game itself is unchanged by it.

## Findings

(a) hard bug, (b) soft bug, (c) feel, for the owner. Evidence is in `tests/playtest-results/` unless a test is named.

| Scenario | Expected | Observed | Class | Evidence |
|---|---|---|---|---|
| S1 Boot | Free roam is reached, with no error | Reached; menu ready in 136 ms, Continue to first playable frame 53 ms, 189 ms together | none | `S1.json`, `S1.jpg` |
| S2 Movement | About 192 units in 2 s, never inside a building | 184 in three directions; south stops after 14 at the building beside the spawn; 0 of 80 samples inside | none | `S2.json` |
| S3 Driving | The car moves and never stays stuck | 743 units in 3 s, 0 stuck samples, backs out after hitting a wall | none | `S3.json` |
| S4 Combat | Each gun uses ammo and hurts | All four guns and fists do; an empty magazine reloads | none | `S4.json` |
| S5 Wanted | Rises, does not reset at once, does not rise forever | 1 star after a shot near police, gone after 11 s out of sight; stops at 5 | none | `S5.json`, `S5-stars.jpg` |
| S6 Mission | Marker starts it, steps advance, it can fail and be retried | All of it, and the next chapter is offered | none | `S6.json`, `S6-objective.jpg` |
| S6 Mission | Chapter 1 has a drive in it | A car taken right beside the garage finishes the delivery at once, because the goal has a radius of 70 | (c), left as it is | S6 setup |
| S7 Pause, notes | Time stops; the state comes back exactly | Yes for both | none | `S7.json`, `S7-notes.jpg` |
| S8 Save | Money survives a reload | Yes, with guns, ammo and place; a broken save starts fresh | none | `S8.json` |
| All | The picture matches the probe | Minimap, health, weapon, money, stars and notices drawn in every scenario; star count equal to the probe | none | `S*.jpg` |
| Full HUD on a 375 px phone | No text on text | The notice covered the new number lines | (b), fixed | `huddensity.js`, by eye |
| Gun store on a low screen | Rows stay apart | With the new tools row, names and prices touched the next row at 375 px height | (b), fixed | by eye |
| Safehouse | Seeded runs stay the same | Changing clothes drew random numbers, which would have shifted the daily run | (b), fixed | `determinism.js` |
| Safehouse in a chase | F gets the player into a car at the door | The shut door took the key press | (b), fixed | `safehouse.js` |
| `districts.js` | The same result each run | One check failed once in several runs, because the menu had drawn a varying count of random numbers | test error, fixed: tests restart the numbers | `lib.js` |
| S2 check | The claim matches what is checked | It said "every direction" and accepted three | test error, fixed | `playtest.js` |
| One scenario by name | `playtest.js S1` runs S1 only | It ran all eight | test error, fixed | `playtest.js` |

The first campaign, on the classroom build, found no hard bug. The four soft bugs came from the new systems and were fixed
before they were finished.

## Criminal Profile

`PROF` and `PRO` in `js/combat.js`. One score from 0 to 100, saved with free roam and with the story, separately. The daily run always starts at 0.

| Tier | From | Police send cars and aim | Extra cars | Extra seconds to lose them | Passers-by who recognise the player |
|---|---|---|---|---|---|
| Professional | 0 | x1 | 0 | 0 | 0% |
| Hardened | 10 | x1.05 | 0 | 0 | 0% |
| Violent | 28 | x1.15 | 0 | 1 | 25% |
| Psycho | 55 | x1.3 | 1 | 3 | 55% |
| Irredeemable | 85 | x1.5 | 2 | 5 | 90% |

- **Up:** bystander knocked out 6, officer 3, either of them already down or surrendering 4 more, bystander clipped by the player's car 1.5. Gangs and mission targets count nothing, so the story can be finished as a Professional.
- **Down:** 3 for each finished job, 1 for each minute without hurting anyone. **Irredeemable never goes back below 85.** Only starting free roam or the story over clears it.
- Recognising works on foot, within 170 units and in sight; each passer-by decides once, and runs instead of standing their ground.
- The story's contacts greet the player by tier, and the ending has a text for each. No blood and no new "kill" wording: people are "knocked out" and "hurt".

## Vehicle security

`sec` on each car type and `SEC` in `js/cars.js`. The existing hijack animation stays; only the time at the door and the phase before it change.

| Level | Cars | What happens |
|---|---|---|
| old | Sedan, hatchback, muscle, pickup, van | 0.42 s at the door, as before; 0.21 s with the Slim Jim |
| keyless | SUV, sports car | Parked: locked without the Key Cloner, 0.9 s with it |
| tracked | Taxi, police cruiser, SWAT truck | 25 s after it is taken the tracker brings at least 2 stars; with the Scanner, 1.2 s at the door and no tracker |

- **Tools:** Slim Jim $150, Key Cloner $600, Scanner $800 in the gun stores, or from the story after chapters 1, 3 and 5. They are kept, never used up. There is no trunk or bag.
- A car with a driver opens as it always did: the driver has the key. Cars the player has had, unlocked cars parked for them and mission cars are never locked or tracked.
- F takes the nearest car that opens; a locked one is only named when nothing else is in reach.

## HUD density

Minimal, Standard, Full: V, the three-line button under the notes page button, or Settings. Kept on the device.

- **Standard is the HUD as it was**, and the default.
- **Minimal** is read strictly: the edge of the minimap with health on it, and the stars. Goals show as dots on that edge, because without them a mission cannot be followed. No money, weapon, prompts, notices or objective text. Pause, notes and HUD buttons, touch controls and the crosshair are controls and stay.
- **Full** adds health and armour as numbers, the criminal profile, tools and the district's mood.
- Discreet wins over all three.

## Safehouse

A house sign 120 units from the free-roam spawn, and Cal's home in the story. It opens in the gun store's window, so the world stops and it closes the same way.

- Heal (free), six outfits (colours only), stash or take all cash, the criminal profile and the next unlock.
- **The stash is safe from the hospital bill** (10% of the cash in hand, at most $500). Free roam and the story each have their own.
- Shut while wanted. The daily run has none, so its score stays comparable.

## District memory

`DISTM` in `js/combat.js`. Downtown, Uptown, Suburbs and Coast each keep a score from 0 to 100.

- **Up:** officer 12, bystander 10, explosion 8, gang member 4, clipped 3, car taken from a driver 2, punch 1, shot 0.3.
- **Decay: it halves every 240 s of play**, counted once a second. It does not fade while the game is closed or paused.
- **At 100:** 8 police on foot are kept around the player, 60% of passers-by recognise them, 35% of the traffic stays away. In proportion below that. **At 0 nothing differs from before**, which `determinism.js` confirms.
- It is part of the reputation in the save and starts at 0 in the daily run.

## Measurements

This computer, Chromium, no other test running. Frame cost is `tests/bench.js low`: 240 frames at each spot, slowest 5% left out, median of 3 runs each, old and new in turn.

| | Classroom build | Now |
|---|---|---|
| Startup to playable (`tests/startup.js`, 7 runs) | 181 ms | 180 ms |
| Low, Downtown | 0.915 ms | 0.917 ms |
| Low, Uptown | 0.639 ms | 0.660 ms |
| Low, Suburbs | 0.678 ms | 0.688 ms |
| Low, Coast | 0.482 ms | 0.483 ms |

Single runs of the same build differ by up to 6%, so none of these differences can be told from noise. Downtown with its
score held at 100 cost 0.77 to 0.82 ms a frame, against 0.79 to 0.82 ms at 0: more police, fewer cars.

Cost of the new parts, called alone: `__pvProbe()` 0.36 µs, district memory each frame 0.008 µs and 0.02 µs for its update once a second, one violent act 0.02 µs, profile each frame 0.01 µs and 0.4 µs for the look at the passers-by every 0.4 s, car tracker 0.005 µs. A frame at 60 per second has 16,667 µs.

## Deferred on purpose

Weather, fuel, trunk inventory, podcasts, phone apps, two protagonists and 3D geometry are out of scope for a 2D canvas game and were not started.

## Owner must verify on device

- iPad, phone and Chromebook: that it starts, holds its frame rate in a hot district (more people on screen), and that sound stays off until asked.
- Whether the three-line HUD button is easy to hit under the notes button, and whether Minimal is playable in the story with only dots on the ring.
- Whether 25 s on the tracker, locked SUVs and sports cars, and the tool prices feel fair.
- Whether the profile climbs too fast or too slowly for how your players really play, and whether Irredeemable staying for good is right for a class.
- Whether 8 police on foot in a hot district is tense or tiresome.
- Whether chapter 1 ending at once with a car taken beside the garage bothers anyone.
- That the outfit colours can be told apart from above on a small screen.
