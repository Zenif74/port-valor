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
