# Port Valor — Code Audit

Read-only audit of the code as it stands (11 JS files, 3,734 lines, plus `index.html`). Paths are relative to the project root. Measured numbers came from running the game in a desktop Chromium browser pane; none were measured on an iPad.

> **This audit describes the baseline commit `c1c41fc`.** Sections 1–7 below are left as written, as the record of what the implementation started from. The game has since gone through phases 0–7 of the master implementation prompt (commits `ea12b3b` … `e73cdab` and a follow-up). The section right below summarises what changed; `DECISIONS.md` has every decision, measurement and deviation.

## Playtest + GTA 6 alignment (2026-12-22)

Automated playtesting, then five systems added on top. Still 11 JS files, no build step, no new dependencies, and world
generation is unchanged. Probe shape, commands, findings, thresholds and measurements are in `DECISIONS.md` under
"Playtest + GTA 6 alignment". On the branch `claude/project-thread-xjff9f`; **not live until it is merged to `master`**.

**Tested.** `tests/playtest.js` steps the game through eight scenarios (boot, movement, driving, combat, wanted level, mission,
pause and notes, save) and records probe state, a screenshot and console errors for each in `tests/playtest-results/`.
All other scripts in `tests/` were run on the finished game too. OpenPlaytest ran a scripted patrol through `tests/openplaytest-bridge.js`.

**Found.** No hard bug in the classroom build. Four soft bugs, all in the new systems, and one chapter 1 shortcut left as it is.

**Fixed.** The four soft bugs: notice over text in the full HUD on phones, crowded gun store rows on low screens, an outfit
change that shifted seeded runs, and the safehouse door taking the key press for a car during a chase.

| Added | Where | Tests |
|---|---|---|
| State probe, frame stepper | `js/main.js` | `playtest.js` |
| Criminal Profile: five tiers that change police, passers-by, greetings and the ending | `js/combat.js`, `js/peds.js`, `js/story.js` | `profile.js` |
| Vehicle security: old, keyless, tracked; Slim Jim, Key Cloner, Scanner | `js/cars.js`, `js/main.js`, `js/hud.js` | `security.js` |
| HUD density: minimal, standard, full | `js/hud.js`, `js/touch.js`, `js/menu.js` | `huddensity.js` |
| Safehouse: heal, outfit, stash, profile and next unlock | `js/main.js`, `js/hud.js` | `safehouse.js` |
| District memory: police on foot, recognition, traffic | `js/combat.js`, `js/main.js`, `js/peds.js` | `districts.js` |

**Remains for the owner.** Anything on a real iPad, phone or Chromebook, and every question of feel and balance. The list is in
`DECISIONS.md` under "Owner must verify on device".

## GitHub Pages subpath (2026-12-22)

The game is served from https://zenif74.github.io/port-valor/, below the domain root, with a game hub above it. How the
addresses map and why nothing was moved is in `DECISIONS.md` under "GitHub Pages migration".

| What | Change |
|---|---|
| `js/menu.js` | Service worker registered as `./sw.js` with scope `./` |
| `index.html` | Inline icon, so nothing is requested from the domain root |
| `sw.js` | Checked: every cached path is relative; no fonts |
| `js/touch.js`, `js/main.js` | A one-hand swipe up uses the car or shop in reach where the thumb went down |
| `cover.jpg`, `.nojekyll` | Picture for the hub; Pages serves the files as they are |
| Tests | `subpath.js` serves the game from `/port-valor/`, or checks the live site when given `https://zenif74.github.io/`; `hub.js` checks the live hub, or a local copy when given its folder |

**Remaining absolute paths: none** in the page, scripts or service worker; `subpath.js` fails if one appears. The only
absolute address is the optional Google Font. There is no CSS file, `<base>` tag or PWA manifest.

**Checked live:** no 404 and no console error on either page, the hub link opens `/port-valor/`, the service worker is
limited to `/port-valor/`, its cache holds the page and 11 scripts, and the game reloads offline. Checked in desktop
Chromium only; a real iPad, phone and Chromebook are still untested.

## Classroom retention pass (2026-12-22)

For students playing in class on iPads, phones and Chromebooks. Still 11 JS files, no build step and no new dependencies;
`sw.js` is new at the root. Defaults, reward table, caps and measurements are in `DECISIONS.md` under "Classroom
retention decisions". Live at https://zenif74.github.io/port-valor/ since 2026-12-22.

| Area | What changed | Tests |
|---|---|---|
| Reliability | Pooled particles and tracers. Leaving a car never ends in a wall, in water or in another car. Context loss, fists and the full map already existed and are now tested. | `reliability.js` |
| Session | One-tap Continue at the saved place, 150 s checkpoints, instant Retry (missions restart at the lost step), versioned autosave with an in-memory fallback, teacher screen, Discreet. | `session.js` |
| Sound | Silent until the player turns it on; no AudioContext and no music download before that. Siren glow at the screen edge. | `silent.js` |
| Touch | One-hand scheme, default on phones; two sticks kept. Smaller HUD on narrow screens. | `onehand.js` |
| No gore | Dust and stars; blood and pools removed from the code; neutral KNOCKED OUT screen. | `nogore.js` |
| Progress | Rank, district control, car collection and unlocks, checkpoint bonuses, mystery call, daily run, dynamic difficulty, "Next" line, loss limits. | `progress.js` |
| Low end | School mode, 30 fps cap, optional font, offline play after the first visit. | `school.js`, `offline.js` |

`startup.js` measures startup. Two existing tests changed one key each: P pauses now, because Esc opens the teacher screen.

**Still open**
- Nothing was tried on a real iPad, phone or Chromebook: touch feel, Safari's service worker and range requests, and real frame rate and battery are unverified.
- Every deploy that changes the page or scripts needs `node tests/offline.js --stamp` first, or returning players keep the cached version.
- In full screen the browser keeps the first Esc for itself; the game treats leaving full screen as the teacher screen. iPad Safari has no Esc key without a keyboard, so there it is the page button.
- The daily run starts the same for everyone, but traffic and people then react live, so two runs are not identical.
- Some story lines still talk about killing. The pass covered pictures, not dialogue.

## Status after pass 2: feel, city life and audio (2026-12-22)

Still 11 JS files (5,480 lines), no build step and no new dependencies. Pass 2 adds `assets/audio/` (9 generated
music tracks, 9.7 MB, loaded only when first heard) and a `tests/` folder of Playwright scripts (`regression.js`,
`determinism.js`, `measure.js`, `bench.js` and one per area). Commits `e55f6db` … the Phase 7 commit; every
decision, number and deviation is in `DECISIONS.md` under "Pass 2".

| Area | What changed (pass 2 phase) | Key files |
|---|---|---|
| Car handling | Weight, slip and grip per car type, handbrake drifts, kerbs; all values in `HANDLING` (player and AI split) (1). Body roll and bounce, smoothed camera with shake, gears with shift thumps, tyre squeal (2). | `js/cars.js`, `js/main.js`, `js/audio.js` |
| On foot | Acceleration, turning and sprint feel; aiming slows to a walk; right mouse button aims (1). | `js/main.js` |
| Pedestrians | Staged reactions (notice, watch, flee, dodge, recover), hands up at gunpoint, bodies, building collision, crowd separation (3a). Witnesses phone the police (3b). | `js/peds.js` |
| Traffic | Drivers startle and swerve, pull over for sirens, honk; stuck cars reverse and go round instead of teleporting (3b). | `js/cars.js` |
| Gangs | Hangouts in the harbor and suburbs in free roam, with a stare-down before they shoot (3b). | `js/story.js` |
| Police | Batons until the player fires, guns from 3 stars, SWAT share, roadblocks from 4 stars, siren states, star stingers; all values in `POLICE` (4). | `js/combat.js` |
| Music | Three radio stations (two tracks each), pursuit, title and night themes; static switches, resume, siren duck, voice pools; synthesized fallback for every track (5, 5.5). | `js/audio.js`, `assets/audio/` |
| Sound effects | Layered guns, 2–4 variants per common sound with no repeats, footsteps by ground, surf, gulls, police radio chatter, wall scrape (6). Mix levels set from measurements (7). | `js/audio.js`, `js/world.js` |
| Build / tests | Playwright scripts are now in the repo: regression 8/8, determinism hashes, startup and frame-cost budgets. | `tests/` |

Everything about feel, sound and real iPad frame rate is unverified: see "Known limitations after pass 2" in
`DECISIONS.md`.

## Status after phases 0–7 (2026-12-20)

Still 11 JS files and no new dependencies, build step or external requests beyond the Google Font.

| System | Status now | What changed (phase) | Key files |
|---|---|---|---|
| World / land generation | EXISTS, deterministic | Seeded suburb RNG and a world checksum logged on load (0). `forceBlock(bi, bj, kind)` pins the diner, laundromat, Dez's garage, the 3rd St lot, the plaza, six mega-tower blocks and four gun-store blocks (3, 4). Curved LA-style coast as pure functions (`shoreX`, `isWater`, `isSand`, `isLand`), beach, boardwalk, pier, harbor basin with finger piers, Ocean Blvd; west edge moved to `WX0 = -1000` (3). | `js/world.js`, `js/story.js` |
| Buildings and props | EXISTS | Mega-towers H 800–1000 built from stacked `tower`/`glass` sections with a new `z0` wall base, spires, logo bands, helipads; denser mixed downtown; roof signs; palms, umbrellas, boats, bollards, counters (3, 4). | `js/world.js`, `js/core.js` |
| Player controller | EXISTS | Fists (`cur = -1`) are the default; melee punch (1). Bail-out from moving cars with tumble and recover (2). | `js/main.js`, `js/combat.js`, `js/peds.js` |
| Weapons and combat | EXISTS | No starting guns; `FISTS`, `meleeHit`, five-slot wheel (1). Guns bought at gun stores (4). | `js/combat.js`, `js/hud.js`, `js/main.js` |
| Missions / story | EXISTS | Dialogue places now match the world (3). Chapters start from contacts in the world; the menu is progress-only with Begin (6); finished chapters replay from the full map at 25% (5). | `js/story.js`, `js/menu.js`, `js/hud.js` |
| Money / economy | EXISTS | Gun stores with a cashier and a canvas purchase menu, Q5 prices (4). Separate free-roam wallet (4). | `js/main.js`, `js/hud.js`, `js/world.js` |
| HUD / minimap | EXISTS | Area label (HARBOR, VALOR BEACH), GUNS blips, waypoint pin and route, gun store prompt (3–5). Minimap is now 600 × 597. | `js/hud.js`, `js/touch.js` |
| Full map screen | EXISTS | Tap the minimap: pauses, centred on the player, waypoints, store and chapter tooltips, replay; a 2× map canvas built on open and dropped on close (5). | `js/hud.js`, `js/world.js` |
| Save / load | EXISTS (still unversioned) | Debounced 2.5 s writes plus pagehide/visibility flush (0). `pv.free = { money, owned, ammo }` (4, follow-up). `pv.story` keys unchanged. Mission progress inside a chapter is still not saved. | `js/main.js`, `js/menu.js`, `js/story.js` |
| Performance scaling | EXISTS | Context-loss recovery for the main canvas, chunks, minimap and full map (0, 7). Auto picks Low on iOS, touch and ≤ 4 GB devices; adaptive resolution never climbs above the starting scale (7). Parked cars at 72% of spaces: 238 cars (7). | `js/core.js`, `js/world.js`, `js/main.js` |
| Build / tests / VCS | PARTIAL | Git history per phase; Playwright scripts were used for verification but are not part of the repo. Still no lint or automated tests. | — |

Items from section 6 that are now fixed: 2 (determinism), 3 (story/free save gaps, except mid-chapter progress), 4 (melee), 5 (full map), 7 (a test confirmed no mission point or gang spawn offset lands in water or a building; `spawnGang` itself still does not validate), 8 (context-loss recovery; the iOS default is Low with a ≈13 MB chunk cache), 11 (version control). Still open: 1, 6, 9, 10. Everything iPad-specific remains unverified: see "Known limitations" in `DECISIONS.md`.

---

## 1 — What the game is

**As implemented.** Port Valor is a single-page, top-down open-world crime game drawn with the HTML5 Canvas 2D API. The city is a fixed 12 × 15 grid of roads (`XS`, `YS` in `js/world.js`). The blocks between the roads are filled procedurally, by horizontal band, with three districts: uptown (northern rows), downtown (middle rows) and suburbs (southern rows). The player walks and drives a vector-drawn character and can hijack AI-driven cars through a scripted, multi-phase animation. They shoot pedestrians, police and gang members with four hitscan guns, which raises a 1–5 star wanted level with police cars, SWAT and a helicopter. Dead pedestrians drop cash. There are two modes, launched from a DOM title menu: **Free Roam** and an **8-chapter Story** campaign with canvas-drawn cutscenes, objective steps and a localStorage save. Sound is fully synthesized with the Web Audio API; there are no audio or image asset files.

**Core loop right now.**
- *Free Roam* (`startGame('free')`, `js/menu.js`):
  - You spawn on the downtown sidewalk with $250 and all four guns.
  - You walk, steal cars, drive, shoot and pick up cash and ammo, and escape the police until the stars expire.
  - When you die, you respawn at the spawn point and pay a hospital fee of up to $500.
  - Money is not saved.
- *Story* (`startGame('story', idx)`):
  - A yellow contact marker appears. Walking or driving into it plays an intro cutscene, then a linear chain of steps (go to, steal a car, collect, kill the gang, chase, lose the cops).
  - The mission ends in MISSION PASSED (reward, save) or MISSION FAILED (DOM retry prompt).
  - The next chapter's marker then appears.

**Perspective and rendering.**
- Everything is **2D Canvas**; there is no WebGL or 3D geometry. Characters, cars and props are drawn each frame from canvas paths; trees and glows are pre-rendered bitmaps.
- The **ground plane is orthographic**: an affine canvas transform `setTransform(DPR*z, 0, 0, DPR*z, …)` in `render()` (`js/main.js`).
- **Elevated objects get a fake perspective.** A point at height `h` is scaled away from the camera centre by `D_CAM / (D_CAM − h)`, with `D_CAM = 2000` world units (`js/world.js`). This applies to:
  - building walls and roofs (`wallQuad`, `drawBuildings`)
  - trees (h = 45) and lamps (h = 70)
  - traffic lights (h = 55)
  - the helicopter (h = 420) and mission markers
  - The camera looks straight down, with no tilt.
  - Scale is 13 units = 1 m (comment on `C_SOUND` in `js/audio.js`), so the virtual eye is about 154 m up.
- **Camera zoom** (`update()`, `js/main.js`):
  - Base zoom by situation:
    - On foot: 1.45 (× 0.92 when touch controls are on).
    - In a car: `1.1 − min(0.38, |speed|/1300)`.
    - During a hijack: 1.8.
    - During cutscenes: 1.9.
  - That base is multiplied by `SET.zoom` (a 0.6–1.6 slider), by `zoomMul` (0.45–1.8, from the +/− keys), and by `clamp(min(VW/1400, VH/800), 0.72, 1)`.
  - The camera leads ahead of the player toward the aim point, or ahead of the car by its velocity.

---

## 2 — Tech stack and build

| Item | Value |
|---|---|
| Languages | JavaScript (ES2017+, `'use strict'`), HTML, CSS |
| Frameworks / engines | **None.** Plain Canvas 2D and Web Audio API |
| Libraries | None. One web font: Google Fonts *Anton*, linked in `index.html` |
| Module system | **None.** Eleven classic `<script>` tags share one global scope. Order in `index.html`: core → audio → world → peds → cars → combat → hud → touch → story → main → menu |
| Package manager / bundler | None. No `package.json`, no lockfile, no build step, no minification |
| Local dev server | `.claude/launch.json` runs `python3 -m http.server 8765`. The game is plain static files and also loads via `file://` |
| Build command | None |
| Tests / lint / CI | None |
| Version control | None. The folder is not a git repository |
| How it reaches the iPad | It is uploaded as a multi-file Claude artifact (slug `006e4dfb-4c09-4bbf-a911-15d857c661ad`) and opened by URL. How the owner actually opens it on the iPad: **UNKNOWN — needs owner input** |
| PWA | **No.** No web app manifest, no icons, no service worker, no offline cache. `index.html` has `<meta name="apple-mobile-web-app-capable" content="yes">` and nothing else PWA-related |

**Directory tree**
```
.
├── .claude/
│   └── launch.json        # dev-server config (python http.server :8765)
├── index.html             # markup for title/pause/retry UI, CSS, script tags
└── js/
    ├── core.js     (188)  # settings, quality presets, canvas/resize, math, procedural textures, sprites, keyboard/mouse input
    ├── audio.js    (430)  # Web Audio engine, synthesized sound bank, loops, music sequencer, radio
    ├── world.js    (658)  # road grid, district generation, spatial grids, collision, ground chunks, buildings, minimap prerender
    ├── peds.js     (275)  # ped appearance, vector drawing, civilian AI
    ├── cars.js     (386)  # car types, drawing, physics, collisions, lane-following traffic AI
    ├── combat.js   (363)  # weapons, hitscan, damage, wanted level, police AI, helicopter, particles, pickups
    ├── hud.js      (246)  # canvas HUD: minimap, weapon panel, weapon wheel, notices, crosshair, WASTED
    ├── touch.js    (127)  # virtual sticks, canvas-drawn touch buttons, aim assist
    ├── story.js    (477)  # mission data, story director, steps, gang/NPC AI, cutscenes, markers
    ├── main.js     (414)  # player, hijack/exit sequence, update/render loop, spawning, init
    └── menu.js     (170)  # DOM menus, game start/pause/quit, retry prompt, save merge
```

---

## 3 — System inventory

### World/land generation — **EXISTS**
`js/world.js`: `genWorld`, `genDowntown`, `genUptown`, `genSuburb`, `genSidewalkProps`, `rowDist`, `distAt`
- **Layout:**
  - A rectangular world `WW × WH = 7000 × 7950`.
  - Roads form a complete grid: 12 vertical roads at `XS = 200 + 600i`, and 15 horizontal roads at the uneven `YS` values.
  - That makes 154 blocks.
- **Districts:** chosen purely by each block row's centre y (`rowDist`): < 2400 is uptown, < 5100 is downtown, otherwise suburbs. No other district shapes exist.
- **"Coast":** `renderChunk` paints water everywhere, then a 36-unit sand strip around the world rectangle, then grass. The outer edge is a straight rectangle with no coastline shape.
  - Mission 5's "docks" (`LOC.docks`) is simply the road intersection `(XS[0], YS[12])`; no dock geometry exists.
- **Building placement:**
  - Downtown: 1–3 columns × 1–2 rows of towers or glass towers per block. 8% of blocks become plazas and 10% parking lots.
  - Uptown: parks (24%), mid-rise strips (50%), or brownstone rows.
  - Suburbs: 8 houses per block with yards and pools; 12% of blocks are sports fields.
  - In one measured load: 785 buildings, 1,573 trees, 2,132 props, 1,628 lamps, 120 traffic-light intersections and 375 parking spots.
- **Determinism is broken:**
  - Generation is meant to be seeded (`seedR = mulberry32(48151623)`, `js/core.js`).
  - But `genSuburb` calls `ri(0, 2)` (Math.random) for each lot's tree count, so the seeded sequence drifts after the first suburb block.
  - Result: block contents after that point differ on every page load (observed 785 vs 786 buildings across loads).
  - Since `genWorld` iterates i-outer/j-inner, that drift starts at the first suburb block in column 0, so every block in columns 1–10 can differ between loads.

### Buildings and props — **EXISTS**
`js/world.js`: `addB`, `genRoof`, `wallQuad`, `drawRoof`, `drawBuildings`, `drawShadows`, `drawItem`, `drawProp`; `js/core.js` `TEX`, `TREE_SPR`
- **Representation:** a building is an axis-aligned rectangle `{x, y, w, h, H, kind}`, where `kind` is one of `tower`, `glass`, `mid`, `brown` or `house`. There are no meshes or sprite images.
- **Drawing order each frame (`drawBuildings`):**
  - Visible buildings are sorted by height.
  - Each visible wall is a projected quad from ground level to roof height.
  - The roof rectangle is scaled about the camera centre.
  - Roof details (AC units, stairs, water tanks, helipads, solar panels, roof gardens, chimneys) come from `genRoof`.
  - A flat shadow polygon offset by `(0.42H, 0.30H)` is drawn first (`drawShadows`).
- **What a tall building looks like:**
  - A downtown `tower`/`glass` is up to `H = 520` units (about 40 m). Its roof is drawn about 1.35× larger, pushed away from screen centre, and visible walls lean outward.
  - On High (`Q.windows`), walls show one window band per floor (floor height 12–15 units) plus vertical mullion lines; brick kinds get individual windows.
  - On Medium and Low (`Q.windows: false`), walls show one dark band per floor.
  - Houses have no window detail.
  - Glass roofs get a diagonal gradient only when `Q.fancy` is on.
- **Ground items and props:** concrete, grass, lawn, plaza, parking lines, ponds, pools, fences, benches, hydrants, bins, bus stops, drains and similar. All are baked into cached ground chunks, so they cost nothing per frame once a chunk is built.
- **Trees:** 8 pre-rendered 68 × 68 canvas sprites plus a shadow sprite, drawn with parallax.
- **Collision:** buildings and solids (tree trunks, fountains) are circles or AABBs in uniform spatial grids (`GS = 200`: `BG`, `SG`, `TG`, `LG`, `LG2`), resolved by `worldPush`.

### Player controller — **EXISTS**
`js/main.js` (`player`, `updatePlayer`, `handleShooting`, `playerDamage`, `die`, `respawn`); drawing via `drawPed` in `js/peds.js`
- **Representation:** the player is a ped object (`makePed`) with `isPlayer`, `hp` (100), `armor` (50), `cur` (weapon index), `ammo[4]`, `owned[4]`, `inCar` and `seq`.
- **On-foot movement:**
  - Keyboard: walk 96 or sprint 168 units/s with Shift.
  - Touch: speed follows stick magnitude; full deflection (> 0.93) sprints.
  - Velocity is lerped, and the player is pushed out of buildings and solids with radius 7.
- **Facing:** toward the mouse on desktop. On touch, toward the aim-assisted stick angle (`touchAim`), otherwise toward the move direction.
- **Animation:** procedural, with no sprite sheets.
  - Leg swing comes from phase `ph`.
  - Arm poses: `gun`, `reach`, `pull`, `punch`, `flail`, `cower`, `phone`, `throw` (`drawPed`, peds.js:82).
  - A footstep sound plays on each half step cycle.
- **Health:** regenerates to 50 after 5 s without damage. Armour absorbs 70% of damage.
- **Death:** a 4.5 s WASTED screen, then `respawn()`.
  - Respawn point: `LOC.home` in story mode, `SPAWN` in free roam.
  - Fee: up to $500.
  - Wanted level is cleared.

### Camera — **EXISTS**
`js/main.js` `update()` (camera block), `render()`; `cam = {x, y, zoom, shake}`
- The camera follows the player or car with `lerp` factor `dt*4`, leading ahead by aim offset (on foot) or by velocity × 0.35 (in a car).
- Zoom is lerped toward the targets listed in §1.
- Screen shake is a random per-frame offset that decays at 30/s.
- Rotation: none. The view is always north-up.
- Title screen: `menuTick()` scrolls the camera east at 36 units/s along `MENU_Y`, wraps at the east edge and repopulates.

### Vehicles — **EXISTS**
`js/cars.js` (`CT`, `makeCar`, `drawCar`, `carPhys`, `carWorld`, `carCar`, `carPeds`, `hitPedByCar`, `laneAI`, `planNext`, `reroute`, `carAI`, `spawnTraffic`); `js/main.js` (`nearestEnterable`, `startEnter`, `startExit`, `runSeq`); `js/combat.js` (`damageCar`, `bail`, `updateCarFx`, `copCarAI`)
- **Types:** 10 car types (`CT`): sedan, hatch, suv, sport, muscle, taxi, van, pickup, police, swat. There are no motorbikes, boats or aircraft for the player.
- **Physics (`carPhys`):** arcade 2D.
  - Forward and lateral velocity are split.
  - Lateral grip: 9 for the player, 14 for AI, 1.6 with the handbrake.
  - Speed-sensitive steering.
  - Skid marks and tyre smoke appear above lateral-slip, handbrake and braking thresholds.
- **Collisions:**
  - Cars are approximated as 3 circles (`carCircles`).
  - Car–car collisions use an impulse response with mass.
  - Car–world collisions push out of buildings with restitution 1.3 and add impact damage.
  - Damage leads to smoke, then fire, then an explosion (`updateCarFx` → `explode`).
- **Traffic AI (`laneAI`):**
  - Right-hand lane following on the grid using bezier waypoints at intersections.
  - Obeys traffic lights (`lightFor`) and brakes for obstacles (`scanAhead`).
  - Unsticks by "ghosting" through obstacles and honks.
  - Panic mode raises speed.
  - AI modes: `traffic`, `pursuit` (police), `hold` (during a hijack) and `flee` (story getaway, `laneAI` in cop mode).
- **Enter / hijack (`runSeq`):** a state machine with phases:
  - `approach` (walk to the door, abort after 5 s or 220 units)
  - `open`
  - `grab` (driver dragged out)
  - `punch` (2 punches, 0.78 s)
  - `throw` (driver ragdolled)
  - `enter`
  - `close`
  - An empty car skips straight from `open` to `enter`.
- **Exit implementation:** `startExit()` on F/E or the touch EXIT button.
  - Phase `stop` (only if speed > 40): the car brakes with `brk = 1` until speed < 30.
  - Then `eopen` → `eout` → `eclose`. The player is lerped from the seat to the driver-side door and the door animates closed.
  - There is no bail-out or dive from a moving car.
  - Exiting into a building is not checked: the player position is set directly to the door point.

### Peds / NPCs — **EXISTS**
`js/peds.js` (`randomLook`, `copLook`, `makePed`, `drawPed`, `drawBody`, `civAI`, `updatePed`, `spawnPed`, `startFlee`, `alertPeds`); `js/combat.js` (`copAI`, `hurtPed`, `killPed`); `js/story.js` (`gangAI`, `npcAI`, `spawnGang`)
- **Spawning (`manage()`, main.js):** every 0.12 s, spawns up to the district target off-screen, 650–1500 units away.
  - Ped targets: 64 downtown, 44 uptown, 22 suburbs, multiplied by `Q.ped`.
  - Despawn beyond 2,500 units. Dead bodies are capped at 45.
  - About 5% of non-suburb spawns are foot-patrol cops.
- **Appearance:** randomised parts (skin, hair style and colour, top type, pants, shoes, accessories); suits are common downtown. Drawn as roughly 16-unit vector figures.
- **Civilian AI (`civAI`)** has these states:
  - `walk`: block-corner to block-corner.
  - `wait` and `cross`: crosswalks, waiting for the light (`pedCanCross`).
  - `idle`, `flee`, `cower`, `return`.
- **Reactions:**
  - `alertPeds` makes peds in a radius flee and makes nearby drivers panic.
  - Car hits cause ragdolls (`hitPedByCar`). Peds jump away from a fast player car 55% of the time.
- **Damage:** `hurtPed` (flinch, bleed, flee) and `killPed` (cash drop of $5–90, or $5–350 for suit wearers; cops drop $30–120 and sometimes ammo).
- **Police:** `copAI` handles foot cops.
- **Story-only AI:**
  - `gang`: aggro on sight within 330 units, then strafes and fires bursts.
  - `npc`: invulnerable contacts that turn to face the player.
- **Gaps:**
  - Ped–ped separation is O(n²) over all peds (`update()`).
  - Walking civilians do not collide with buildings (`pushObj` runs only when fleeing or running).

### Weapons and combat — **PARTIAL**
`js/combat.js` (`WEAP`, `fireRay`, `hurtPed`, `killPed`, `explode`); `js/main.js` (`handleShooting`, `startReload`, `finishReload`); `js/hud.js` (`drawWeaponPanel`, `drawWheel`, `selectWeapon`, `openWheel`, `closeWheel`)
- **Weapons:** four, in `WEAP`:
  - 9mm Glock: semi-automatic.
  - SMG: automatic.
  - AK-47: automatic.
  - Shotgun: 9 pellets.
  - Each has a magazine and reserve, reload time, spread and range.
- **Firing:** all hitscan (`fireRay`, which tests buildings, peds, cars and the helicopter), with tracer lines, muzzle flash, shells and recoil shake.
  - Drive-by shooting is supported: firing from a car aims at the mouse or stick.
- **Equip:**
  - Keys 1–4 or the mouse wheel.
  - The radial wheel opens by holding Tab, clicking the weapon panel, or tapping it on touch. It slows time to 0.15×.
  - Story mode locks weapons until a `give` step unlocks them (`player.owned`).
- **Unarmed state: ABSENT.** `player.cur` is always 0–3, and the player always holds a gun pose.
- **Punch: STUBBED** — it exists only as two scripted hits inside the hijack sequence (`runSeq` phase `punch`, 8 damage each). There is no player-triggered melee attack.
- No throwables, no weapon pickups (ammo pickups only), no headshots and no cover system.

### Missions — **EXISTS**
`js/story.js` (`MISSIONS`, `STEP`, `STORY`, `LOC`, `CAST`); `js/menu.js` (`storyPanel`, `startGame`, `showRetry`)
- **Definition:** each entry of the `MISSIONS` array is plain data:
  - `{ id, title, who, at, area, reward, intro: [[speaker, line]...], steps: [...], outro, ending? }`
  - Each step is `{ t: <stepType>, ...params }`.
  - Step types are implemented in `STEP`: `tip`, `give`, `wanted`, `say`, `alarm`, `npc`, `spawnCar`, `cut`, `enterCar`, `goto`, `lose`, `collect`, `gang`, `chase`.
  - Instant steps run in a loop in `STORY.nextStep()`; the others are polled through `update()` until they return true.
- **The 8 chapters:** welcome, gold, collect, house, courier, hot, evict, valor.
- **Selection and launch:**
  1. Title screen → "Story" (DOM button `data-k="story"`) → `storyPanel()` lists chapters as done, next or locked.
  2. "Continue" / "Play" / "Replay" (`data-k="play" data-i=n`) calls `startGame('story', n)`, which calls `STORY.begin(n)`.
  3. That teleports the player near the contact and sets `STORY.offer`.
  4. `offerUpdate()` spawns the contact NPC and starts the mission once the player enters the marker, has left it at least once (`armed`) and has no wanted level.
- **Pass and fail:**
  - Pass: `STORY.pass()` pays the reward (25% on replays), marks the chapter done, persists and offers the next chapter.
  - Fail (death, mission car destroyed, chase target escaped): `STORY.fail()` → `showRetry()`.
- **Fragile points:**
  - Mission locations are hard-coded grid points (`LOC`, built with `side(bi, bj, sd, t)`). Dialogue names places ("parking lot on 3rd St", "laundromat on Ridge Ave", "downtown plaza"), but the generated block there is random per load and is usually not that kind of place.
  - `spawnGang` does not check whether a spawn offset lands inside a building.
  - Testing was by scripted simulation in the browser, not by hand.

### Money / economy — **PARTIAL**
`js/main.js` (`money`, `moneyShown`, `collect`, `respawn`); `js/combat.js` (`killPed`); `js/story.js` (`pass`, `persist`)
- **Storage:** a global `let money` (main.js line 3), shown by an animated counter in the weapon panel.
- **Sources:** cash pickups from kills and mission rewards ($300 to $10,000).
- **Sinks:** only the hospital fee (≤ $500). There are no shops, purchases, ammo buying or property.
- **Persistence:**
  - Free roam: none. `startGame('free')` resets money to 250.
  - Story: `STORY.persist()` saves money only on mission pass and on "Quit to title" outside a mission.
  - Money picked up between those points is lost if the tab is closed.

### HUD / minimap — **EXISTS**
`js/hud.js` (`drawHUD`, `drawMinimap`, `drawWeaponPanel`, `drawWheel`, `drawPauseBtn`); `js/story.js` (`drawStoryHUD`, `drawStoryMinimap`, `drawObjectiveArrow`, `drawCut`); `js/touch.js` (`drawTouch`)
- **Drawing:** everything is drawn on the main canvas in screen space after the world pass. The only DOM UI is the menus and the retry prompt.
- **Minimap:**
  - A circular clip (radius `mmR()`: 98, or 74 when the short side is < 700 px) in the top-left. It blits a pre-rendered 525 × 597 canvas (`MM`, scale `MMS = 0.075`, zoom 1.25) and is **north-up**, not rotating.
  - It shows cops, cop cars, the helicopter, cash, the wanted "search zone", story blips and an L-shaped route along the grid.
  - Health and armour are shown as arcs around the minimap rim.
- **Top-right panel:** weapon icon, ammo, money and wanted stars.
- **Other elements:**
  - Street and district labels.
  - Speed and vehicle health in cars.
  - Up to 3 notices.
  - Crosshair (desktop), or laser sight and lock ring (touch).
  - Hurt and low-health vignettes (per-frame radial gradients).
  - FPS counter (setting).
- **Hit-testing:** touch buttons and the pause button are hit-tested on the canvas (`touchStart`, `onHudClick`). They are not DOM elements.

### Full map screen — **ABSENT**
There is no full-screen or pause map. The only map is the minimap. `MM` (the pre-rendered map canvas) exists and could be reused.

### Save / load — **PARTIAL**
`js/core.js` (`STORE`, `SET`, `saveSettings`); `js/story.js` (`STORY.load`, `STORY.store`, `STORY.persist`); `js/menu.js` (`bootSave`)
- **localStorage keys:**
  - `pv.settings`: the whole `SET` object.
  - `pv.story`: `{ done: bool[], money, ammo: [[mag, res] × 4], owned: bool[4] }`.
- `STORE` wraps every access in try/catch, so a failed localStorage (for example in private browsing) silently does nothing.
- **Not saved:** player position, car, wanted level, free-roam state, or a schema version. There is no migration path.
- **`bootSave()` (menu.js):**
  - Registers `window.claude.hot.snapshot` and `ready` callbacks, if that object exists, to carry the story save across artifact updates.
  - Whether the hosting page provides `window.claude.hot`: **UNKNOWN — needs owner input.**
  - `STORY.store()` contains an empty, dead `if` branch that refers to it.
- Save slots: one. "Start over" wipes it after an inline confirm.

### Audio — **EXISTS**
`js/audio.js` (`initAudio`, `buildBuses`, `buildBank`, `buildLoops`, `sfx`, `SND`, `audioUpdate`, `musicPlay`, `musicTick`, `cycleStation`, `STATIONS`, `SONGS`, `ENGINE`)
- **Mix graph:**
  - A single `AudioContext` (with `webkitAudioContext` fallback).
  - Compressor → master gain → buses: sfx, ambience, ui and music.
  - The music bus runs through high-pass and low-pass filters (narrowed to a "radio" sound in cars) and an echo.
  - A convolver reverb uses a generated impulse response.
- **One-shot sounds:** 50 buffers synthesized at load with `OfflineAudioContext` at 44.1 kHz (guns, impacts, footsteps, crashes, UI, stingers, drum hits).
  - `sfx()` adds distance gain and low-pass, stereo pan, a speed-of-sound delay (`C_SOUND = 4400` units/s) and a reverb send.
  - The voice cap is `Q.voices` (18, 24 or 32).
- **Live loops:**
  - Engine: 5 simulated gears, character per car type.
  - Tyre screech.
  - Siren with a doppler effect from the nearest siren.
  - Helicopter.
  - City rumble and air.
- **Music:** a step sequencer with 3 songs (menu, drive, night) and a 2-station car radio plus an off position (Q / RADIO).
- **iOS handling:**
  - Unlocked on the first `touchend` or `mousedown` through `initAudio`/`resumeAudio`.
  - Sets `navigator.audioSession.type = 'playback'` when available.
  - Suspended on `visibilitychange`.
- Whether this unlock sequence actually works on a real iPad: **UNKNOWN — needs owner input** (it has not been tested on a device).

---

## 4 — UI and input

### Screens and overlays
| Screen / overlay | Type | How it opens |
|---|---|---|
| Title menu (Story, Free roam, Settings, How to play, Full screen) | DOM `#ui` | On load (`showUI('title')`, end of `js/menu.js`); "Quit to title" |
| Story chapter panel | DOM `#panel` | Title → "Story" |
| Settings panel | DOM `#panel` | Title or Pause → "Settings" |
| How-to-play panel | DOM `#panel` | Title or Pause → "How to play" |
| Pause menu (Resume, Restart mission (story only), Settings, How to play, Quit to title) | DOM `#ui.pause` | Esc / P key; canvas "II" button next to the minimap (`pauseRect`); automatically on `visibilitychange` hidden |
| Mission failed / Retry prompt | DOM `#prompt` dialog | `STORY.failInfo` timer → `showRetry()` |
| Weapon wheel | Canvas (`drawWheel`) | Hold Tab; click or tap the weapon panel |
| Cutscene letterbox + Skip | Canvas (`drawCut`) | Mission intro, `cut` step, ending |
| Mission title card, MISSION PASSED / FAILED banner, subtitles, objective bar | Canvas (`drawStoryHUD`) | Story events |
| WASTED overlay (canvas `saturation` blend) | Canvas | Player death |
| Notices (toast) | Canvas | `notify()` |
| Touch controls | Canvas (`drawTouch`) | When `touchOn()` is true |
| Orientation prompt (`#rot` CSS rule) | **STUBBED**: CSS rule exists, no element and no logic | — |

### Input bindings
**Both touch and keyboard/mouse are supported.** `touchOn()` (`js/touch.js`) is true when the setting is On, or on Auto when touch has been used or the device reports a coarse pointer.

| Action | Keyboard / mouse | Touch |
|---|---|---|
| Move / drive | W A S D or arrow keys | Left-half **floating virtual joystick**. In a car, "point to drive": the car steers toward the stick direction and reverses when you point backwards (hysteresis via `c.tRev`) |
| Sprint | Shift | Push the move stick fully (> 0.93), or the RUN button (hold) |
| Aim | Mouse position | Right-half floating joystick (`y > 25%` of the screen), with aim assist (`assistAim`) |
| Fire | Left mouse (hold for automatic weapons) | Push the aim stick past 0.62 |
| Enter / hijack / exit | F or E | HIJACK/ENTER button (shown only near a car), EXIT button |
| Reload | R | RELOAD button |
| Handbrake | Space | DRIFT (hold) |
| Brake / reverse | S / Down | BRAKE (hold) |
| Horn | H | HORN |
| Police siren (in a cop car) | G | SIREN |
| Radio station | Q | RADIO |
| Weapon select | 1–4, mouse wheel, hold Tab (wheel) | Tap the weapon panel, then tap a segment |
| Zoom | + / − (and numpad) | Settings slider only |
| Mute | M | — (volume sliders in Settings) |
| Pause | Esc, P | "II" button |
| Cutscene | Space / Enter / F / E / click advances; Esc or the SKIP box skips | Tap advances; tap SKIP |
| Retry prompt | Enter = retry, Esc = not now | DOM buttons |

### Touch / gesture handling
- Touch uses **Touch Events** (`touchstart`, `touchmove`, `touchend`, `touchcancel` on the canvas, `{passive: false}`, `preventDefault`). **Pointer Events are not used anywhere.**
- `index.html` CSS:
  - `canvas { touch-action: none }`
  - `#ui { touch-action: pan-y }` (menus scroll)
  - `button { touch-action: manipulation }`
  - `-webkit-user-select: none`, `-webkit-touch-callout: none`, `-webkit-tap-highlight-color: transparent`, `overscroll-behavior: none`
- Viewport meta: `maximum-scale=1, user-scalable=no`.
- `js/core.js` calls `preventDefault` on `gesturestart`, `gesturechange`, `gestureend` and `dblclick` to block pinch and double-tap zoom.
- Up to two sticks plus one button per finger are tracked through `TC.move.id`, `TC.aim.id` and `TC.held[identifier]`.
- Multi-touch beyond that is ignored.

---

## 5 — Performance on iPad

No measurements on an iPad exist. All figures below are from desktop Chromium.

**Per-frame Canvas 2D work.** Measured by counting calls during one `render()` in free roam at 1249 × 948, Medium preset, zoom 1.16:
- `beginPath` 822, `fill` 515, `stroke` 315, `fillRect` 269, `drawImage` 61, `fillText` 15.
- Render time: 4.9 ms on desktop. The iPad cost is **UNKNOWN**.
- Counts scale with the number of visible peds and cars (each is dozens of path ops) and visible buildings (walls, windows, roof details).

**Object counts:**
- 785 buildings and 1,573 trees exist in total; only visible ones are drawn.
- `cars` held 391 entries, mostly parked: all 375 parking spots are filled at start and never despawned.
- `activeCars` (within 1900 × 1500 units of the player) held 108.
- Ped targets are up to 64 × `Q.ped`.

**Textures and memory (no atlasing anywhere):**
- Ground is cached as **chunk canvases** of 1024 world units plus a 2-unit margin, rendered at `Q.chunkS`:
  - High: 1028 × 1028 px, up to 22 cached, about 93 MB.
  - Medium: 771 × 771 px, up to 16 cached, about 38 MB.
  - Low: 514 × 514 px, up to 12 cached, about 13 MB.
  - New chunks per frame are limited by `Q.chunkBudget` (3, 2 or 1). Missing chunks show a flat grey fill until built.
  - High's chunk cache is a real **memory risk on low-RAM iPads**; iOS Safari limits total canvas memory, and the exact limit per device is **UNKNOWN**. Auto mode never selects High on iOS.
- Pattern textures: 64–128 px procedural canvases (`TEX`).
- Tree sprites: 8 × 68 px.
- Glow sprites (`SPR`): 32–128 px.
- Minimap canvas: 525 × 597.
- Main canvas backing store: `innerWidth × innerHeight × min(devicePixelRatio, Q.dpr) × RS`, with `Q.dpr` = 1, 1.25 or 1.5. A Retina iPad therefore renders below native resolution by design.

**LOD, culling and pooling:**
- **LOD:** only through quality presets (`PRESETS` in `js/core.js`):
  - Gradient vs flat fills (`Q.fancy`).
  - Window detail (`Q.windows`).
  - Particle cap (`Q.parts`: 420, 900 or 1800).
  - Ped and car density.
  - Audio voices and reverb length.
  - There is no distance-based LOD.
- **Adaptive resolution (`perfTick`):** auto mode only. Below 42 fps for 2 s it lowers render scale `RS` toward `Q.minRS`, then steps the preset down; above 57 fps for 8 s it raises `RS`.
- **Culling:**
  - Viewport tests for peds, cars, decals and pools.
  - Spatial-grid queries for buildings, trees and lamps.
  - Buildings within 250 units of the view.
  - Simulation is limited to `activeCars`, and parked cars sleep.
- **Pooling:** **none.** Particles, tracers, peds and cars are plain objects pushed into and spliced out of arrays (`parts.splice`, `peds.splice`), which creates garbage-collection pressure. Arrays are capped: skids 900, pools 140, scorch 40.
- **Per-frame allocations:**
  - `activeCars = cars.filter(...)` and `pedsAll = peds.concat(...)` every frame.
  - `STORY.targets()` builds new arrays several times per frame in story mode.
  - Radial gradients are created per frame for the hurt vignette and the minimap vignette.

**Lifecycle handlers:**
- `visibilitychange`: suspends and resumes audio (`js/audio.js`) and auto-pauses the game (`js/menu.js`).
- `blur`: clears held keys (`js/core.js`).
- `resize`: rebuilds the backing store. Orientation changes rely on this alone.
- **Canvas context loss: not handled.** There is no `contextlost`/`contextrestored` listener for the main canvas or the cached chunk canvases. If iOS discards canvas memory, the chunk canvases are not rebuilt.
- No `pagehide` or `pageshow` handling. No save on hide.

---

## 6 — Known gaps and risks

**Unfinished, hacky or fragile:**
1. **No module boundaries.** Eleven scripts share one global scope and depend on load order. `core.js` reaches forward into later files with `typeof X === 'function'` guards (`onTabUp`, `onHudClick`, `onWheelScroll`, `TC`, `chunkCache`), and `perfTick` reads `started` and `paused` from `main.js`. Renaming any global can break another file silently.
2. **Non-deterministic world** (the `ri()` call in `genSuburb`). Block contents change per load, so story dialogue that names a place (lot, laundromat, plaza) does not reliably match what is drawn there.
3. **Story save gaps.** Money is saved only on mission pass or Quit-to-title. Closing the tab, or an iOS tab eviction, loses everything since the last pass. Free roam saves nothing.
4. **No unarmed or melee state**, and no player punch outside the hijack.
5. **No full map**, so there is no way to see objectives beyond the minimap radius (the edge blip, route line and off-screen arrow are the only aids).
6. **Exit does not check for obstacles.** The player can be placed against or inside geometry and is resolved by `pushObj` the next frame.
7. **Gang spawn positions are unvalidated** (`spawnGang`).
8. **No canvas context-loss recovery**, and the High preset's chunk cache is about 93 MB.
9. **Unverified on target hardware.** Safari and iPad behaviour (audio unlock, performance, the full-screen API, Touch Events) has only been emulated in desktop Chromium. The `#rot` orientation prompt was never built.
10. `window.claude.hot` save-merge code relies on a host API whose availability is **UNKNOWN — needs owner input**.
11. **No tests, no lint, no version control**, so regressions can only be found by playing.

**Where the code differs from the intended game.** The only stated requirements available are the owner's chat requests (a GTA-style top-down open world with uptown, downtown and suburbs; very detailed, realistic peds; drivable AI cars; a detailed hijack; a circular top-left minimap; a tap-to-open weapon selector with Glock, SMG, AK-47 and shotgun; 5 stars; cash from dead peds; Safari/iPad optimisation; main menu; story; advanced sound). Against those:
- All are implemented in some form.
- "Very detailed and realistic peds" is met only as stylised 2D vector figures about 16 world units across (roughly 18–23 px on screen at normal zoom).
- "Optimized for low-end iPads" has not been measured on any iPad.
- Whether the intended game is 3D, or needs features beyond these requests (for example a full map, melee, shops, or a specific coastline or docks area), is **UNKNOWN — needs owner input**.

**The 5 most central and most dangerous files to touch:**
1. `js/main.js`: the game loop (`frame`), `update`/`render` order, the player controller, the hijack/exit state machine (`runSeq`), spawning (`manage`), world reset (`resetWorld`). Almost every system is called from here.
2. `js/story.js`: the mission director touches player, cars, peds, pickups, wanted level, camera and HUD state. Mission flags (`p.mission`, `c.mission`, `p.npc`, `p.gang`) change behaviour in `main.js`, `combat.js`, `cars.js` and `peds.js`.
3. `js/combat.js`: owns the shared entity arrays (`cars`, `peds`, `pickups`, `parts`, …), the global wanted state, and `fireRay`/`killPed`, which every damage path goes through.
4. `js/world.js`: the grid constants (`XS`, `YS`, `HR`, `PO`, `LANE`) are baked into car lane logic, ped corner logic, mission `LOC` coordinates and the minimap. Generation order and seeding affect the whole map.
5. `js/core.js`: global input state (`keys`, `keysPressed`, `mouse`), quality presets `Q` and `resize`, which every renderer reads.

---

## 7 — Summary table

| System | Status | Key files | Risk |
|---|---|---|---|
| World / land generation | EXISTS (not deterministic; rectangular "coast"; band districts) | `js/world.js`, `js/core.js` (`seedR`, `TEX`) | high |
| Buildings and props | EXISTS (2D extruded boxes with fake perspective) | `js/world.js` | med |
| Player controller | EXISTS | `js/main.js`, `js/peds.js` (`drawPed`) | high |
| Camera | EXISTS (top-down, north-up, orthographic + height parallax) | `js/main.js` (`update`, `render`) | med |
| Vehicles (physics, enter/exit, traffic AI) | EXISTS | `js/cars.js`, `js/main.js` (`runSeq`) | high |
| Peds / NPCs | EXISTS | `js/peds.js`, `js/combat.js` (`copAI`), `js/story.js` (`gangAI`, `npcAI`) | med |
| Weapons and combat | PARTIAL (4 hitscan guns; no unarmed/melee) | `js/combat.js`, `js/main.js`, `js/hud.js` | high |
| Wanted level / police / helicopter | EXISTS | `js/combat.js` | med |
| Missions / story | EXISTS (8 chapters; location names vs generated content mismatch) | `js/story.js`, `js/menu.js` | high |
| Money / economy | PARTIAL (no sinks except hospital; free roam not saved) | `js/main.js`, `js/combat.js`, `js/story.js` | low |
| HUD / minimap | EXISTS (canvas, north-up minimap) | `js/hud.js`, `js/story.js`, `js/touch.js` | med |
| Full map screen | ABSENT | — | low |
| Save / load | PARTIAL (localStorage, story only, no versioning) | `js/core.js`, `js/story.js`, `js/menu.js` | med |
| Audio | EXISTS (synthesized; not verified on iOS) | `js/audio.js` | med |
| Menus / pause / settings | EXISTS (DOM) | `index.html`, `js/menu.js` | low |
| Touch input | EXISTS (Touch Events; not verified on device) | `js/touch.js`, `js/main.js` | med |
| Performance scaling | PARTIAL (presets + adaptive res; no pooling, no context-loss handling) | `js/core.js`, `js/world.js` | high |
| PWA / offline | ABSENT | — | low |
| Build / tests / VCS | ABSENT | — | med |
