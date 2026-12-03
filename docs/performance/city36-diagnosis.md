# New City 18v18 diagnosis (2026-12-04)

User environment: Xiaomi 11 Pro, 60 Hz, Android APK, OFFLINE room with local AI, under 20 FPS. Diagnosis first: no additional map/renderer fixes or release were made during this investigation. Previously authorized missile-query work remains in the working tree.

## Findings

The evidence identifies implementation costs, not a fundamental HTML/JavaScript frame-rate ceiling:

1. **Reproducible static map texture-cache thrashing.** With the current mobile four-page WebGL atlas, a fixed furthest-zoom New City view, no actors and no combat, still averages six texture uploads, 1.5 atlas page replacements and 22.89 MiB of source RGBA pixels uploaded PER FRAME after warm-up. An experimental eight-page cache reduces all three to zero. No production cache size was changed. This isolates a cache-capacity/placement issue independently of AI or projectiles.
2. **Render work and offline simulation share the main thread.** A slow frame queues more 60 Hz steps in the next frame. The local loop admits up to .15 seconds per frame, hence nine catch-up steps in overloaded runs. This positive feedback consumes input and rendering time; reducing one projectile subsystem alone cannot guarantee recovery.
3. **DOM/CSS is secondary, not free.** Disabling HUD does not resolve the overloaded scene. Style/layout and text/meter updates still contribute meaningful overhead.
4. **Audio is not established as the dominant bottleneck.** Disabling audio did not consistently improve the controlled run. Audio allocation/mixing merits device checks but is not the first priority from this evidence.
5. The APK uses GeckoView with hardware acceleration enabled in the manifest. Desktop WebGL success does not prove the actual phone avoided fallback, driver stalls or thermal throttling. No phone or ADB was connected; physical-device GPU/thermal/Gecko profiling remains missing.

## Method

`tools/diagnose-battle.mjs`: actual client, NEWCITY_01, 844x390 touch viewport, furthest zoom, 1 player +35 local AI, dense center arrangement, mostly RGM_79_G, Performance quality. Starts the real training/deployment flow, then populates the equivalent 36-actor offline workload. It is not the exact user's mixed formation or offline-room lobby flow. Uses fixed RNG seed, normal startup/warm-up, then activates each ablation only after deployment. Measures eight seconds using Edge/Chromium and CDP 4x CPU throttling on desktop NVIDIA hardware. This is NOT phone emulation or sustained thermal testing.

Live combat evolves with elapsed simulation time; overloaded cases can advance less simulation time due to the .15-second cap. Therefore differences are diagnostic trends, not additive isolated cost estimates or a promised FPS uplift. Earlier exploratory files without `verified` had different startup conditions; one no-HUD startup failed. They are excluded from the table and saved final results.

| Verified run | Mean frame ms | Interpretation |
|---|---:|---|
| Normal | 216.6 | Severe artificial overload |
| No map draw | 189.0 | Reduces render workload; catch-up persists |
| No world draw | 40.8 | Simulation/UI alone are substantially faster |
| No HUD updates | 177.8 | Still severely overloaded |
| Frozen simulation | 107.4 | Rendering alone still expensive in this scene |
| No audio | 221.1 | No consistent improvement here |

In the normal run, mean simulation work was 89.8 ms per rendered frame (nine steps); drawWorld was 92.5 ms, of which map drawing was 45.6 ms. These are CPU-observed timings and may include driver waits; map time is INCLUDED in drawWorld and must not be added twice. The CPU profile contains texSubImage2D among prominent hotspots. Earlier native desktop run averaged 18.35 ms/frame; neither result is a Xiaomi FPS measurement.

`tools/profile-map-cache.mjs`: fixed New City bounds 4320x2430 centered on the map; mobile atlas, no units; 40 rendered frames, discard first ten. Four vs eight pages. Upload bytes are source pixel bytes submitted to texSubImage2D, not measured physical bandwidth or isolated GPU busy time. Atlas pages are 2112x2112 RGBA: four roughly 68 MiB, eight roughly 136 MiB, excluding other textures and surfaces. Simply doubling capacity trades memory for stability and is not yet the chosen production fix.

## Recommended order, not implemented during diagnosis

1. Fix atlas eviction behavior: keep terrain and transient unit/effect surfaces from evicting each other; use appropriate far-view terrain levels of detail where needed. Preserve full camera range and full unit detail. Do not force buildings into 32x32 textures.
2. Measure the corrected cache on Xiaomi/Gecko before deciding whether more memory or a different render backend is necessary.
3. Separate simulation/AI scheduling from presentation, preferably with a Worker and bounded state exchange. Preserve simulation correctness; do not silently drop elapsed combat time to inflate FPS.
4. Reduce remaining HUD invalidation and dynamic compositing uploads; investigate thermal/GPU behavior on actual hardware.

No evidence currently justifies a wholesale engine/language rewrite. No evidence yet proves a stable 30 FPS phone target either.

## Missile query work completed before diagnosis

Missiles now query compatible projectile-class grids. Potential intersecting pairs are collected, then resolved in original projectile order to preserve tie handling, destroyed-target fallback and blockage. Narrow-phase swept intersection is retained. A 12-seed before/after comparison matched all 360 tick states, including walls, friendly units and custom interception classes. Eleven focused tests pass, including two new ordering/configuration tests.

In the deliberately dense 200-round +100-missile fixture, interception cost changed from about 4.38 to 2.34 ms for vulcan rounds; default-ineligible MG/beam cases changed from about 4.0 to .45-.49 ms. These are native desktop simulation microbenchmarks, not complete client FPS. This change is retained but not released as the solution to the New City phone issue.

Captured evidence: city36-diagnosis-results.json. Tools modify browser responses or temporary source copies for instrumentation; production graphics settings and main-thread scheduling were not changed by the diagnosis.
