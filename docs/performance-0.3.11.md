# Battle performance pass - 0.3.11

Release baseline: `70fae52`. The release was pushed before this performance pass.
Generated client/build folders remain excluded from Git.

## Changes

- Static rotated-building spatial index for rays, navigation probes and body collisions.
- Reusable actor-grid buckets for projectile collision broad phase; exact hit tests remain unchanged.
- Lazy navigation cells, heap-based A*, four route requests per simulation tick, and a 4096-node expansion limit with partial routes.
- Terrain is rasterized into visible 1024-pixel chunks. A 32-canvas LRU reuses evicted canvases; a maximum-2048-pixel overview serves radar/tactical/deployment maps. Building destruction and restoration invalidate affected chunks and overview regions.
- Ground sparks/dust use a capped visual-object pool and in-place expiry. Authoritative projectiles are deliberately not pooled because snapshots retain their values.
- Projectile trail blur is baked once per texture/style instead of recomputed for every segment. Crowded and ordinary scenes use the same sprite and color.
- Stream 2 receives projectiles near the camera, with a 1024-world-unit margin and additional velocity margin. Own shots and shells targeting the viewport remain included. All actor/radar/score/event state stays global. Old clients without a viewport retain full snapshots.
- Actor delta calculations are shared per broadcast; AI planning fields are omitted from wire snapshots while aim coordinates remain present. Re-entering projectiles restore their creation order.

## Reproduction

From the repository root with Node and the installed Edge browser:

```powershell
node tools/benchmark-battle.mjs final
node tools/benchmark-browser.mjs optimized
node tools/benchmark-network.mjs
node tests/map-chunks.browser.mjs
node --test tests/performance-safety.test.js tests/state-stream.test.js tests/custom-effects.test.js tests/ai-missile-cannon.test.js tests/weapon-parameters.test.js tests/weapon-behavior-fixes.test.js
```

Outputs are written to ignored `tmp/performance/`. Browser baseline mode reads the old modules from Git commit `70fae52`; it has a 60-second watchdog. Browser rendering uses headless Edge software rendering to avoid shared GPU interference. Its 16-ms paced intervals are **not a measurement of actual in-game FPS**.

## Measurements on this machine

100 AI actors, 60-Hz simulation; one initial step, 30 warm-up steps and 180 measured steps. Snapshot encoding is timed separately. Large terrain repeats the existing city four times on each axis (16x area), without adding a shipped map.

| Scenario | Baseline mean step | Final mean step | Final p95 |
| --- | ---: | ---: | ---: |
| City 4800x6000, 42 buildings | 4.844 ms | 3.558 ms | 7.143 ms |
| Large 19200x24000, 672 buildings, dispersed | 49.781 ms | 8.314 ms | 11.754 ms |
| Large terrain, dense actors | 33.749 ms | 4.273 ms | 9.347 ms |

Large dispersed first step: 2433.59 -> 56.90 ms. AI path scheduling changes the exact combat trajectory: peak projectiles were 140 before and 127 after, so this is a scenario comparison, not an identical event replay.

Large map chunk canvases plus overview after panning: approximately **137.8 MiB**, bounded by cache capacity. Two old full-size map canvases alone would require about **3515.6 MiB** at this terrain size. These estimates exclude textures, GPU copies and all other game memory. Full-map tile data and source textures still load up front; this is raster chunking, not network asset streaming.

Software-rendered stress view: **100 visible actors and 500 visible projectiles**, 45 frames with the first 11 excluded. Final large-map draw submission averaged **48.785 ms**, p95 **60.1 ms**. A cold pan averaged 33.953 ms, p95 67.3 ms. This dense all-visible case is still over a 60-FPS budget. The old live-blur renderer failed to finish the same stress run within the 60-second watchdog; no numeric old-FPS comparison is claimed.

Synthetic network encoder: 100 recipients distributed over the large map, 1000 moving projectiles, 12 broadcasts (first two excluded). No real WAN traffic or 100 real clients is simulated.

| Delivery | Bytes per broadcast | Mean encode |
| --- | ---: | ---: |
| Full view, one shared delta encoding | 13,283,160 | 8.486 ms |
| Projectile interest views, shared actor deltas | 1,235,884 | 35.368 ms |

Interest views save about 90.7% of uncompressed payload in this dispersed fixture, at a per-view encoding CPU cost. At 20 Hz even the reduced traffic exceeds the current aggregate socket budget; 50v50 Internet-room readiness is **not** established. The existing formal room cap remains **25v25**. Dense fights naturally benefit less from interest filtering.

## Validation and remaining work

- 36 focused tests passed, including both stream versions with real four-peer slow-client recovery, view changes, ray/circle queries against brute force, aim-field preservation and particle reuse.
- Browser pixel comparison passed for flipped tiles, rotated sprites crossing chunk boundaries, destruction/restoration and cache recycling. Tiny edge-antialias differences are tolerated.
- Actual developer client: training scene loads; movement, boost, radar/map and O panel work without page errors. Standalone client HTML regenerated.
- Broader suite: 274 passed / 22 failed before the final two focused additions. The same 22 failures reproduce with baseline modules (270 passed / 22 failed); they include outdated gameplay contracts and existing missing test dependencies. The separate armaments test did not finish and was excluded from both broad comparisons. This is not a claim of a fully green legacy suite.
- Next steps for production 50v50: budget asynchronous chunk raster work to remove cold-pan spikes, profile dense actor animation/rendering, compress or lower cadence for distant actor detail while retaining radar proxies, and run real 100-client reconnect/latency/bandwidth tests. Keep authoritative gameplay and offscreen AI active; do not unload simulation based solely on camera visibility.
