# Battle architecture review (2026-12-04)

Target: 25 vs 25, 60 presentations/second on Xiaomi 11 Pro Android APK; at least twice the previous complete-client throughput. A desktop CPU throttle is a diagnostic, not certification of an Android frame rate.

## Reviewed execution paths

| Area | Entry points / files | Finding / action |
|---|---|---|
| Main frame | game.js frame, drawWorld, acceptState, updateHud | Simulation catch-up, snapshots, presentation and DOM share one thread. Separate offline simulation; measure simulation/wall time as well as rendered frames. |
| Simulation | simulation.js World.step, emit, damage, snapshot | 60 Hz actor state, resource recovery, four pair collision passes, combat, projectiles. Pool projectile lifetimes without aliasing retained snapshots; preserve collision/shot order. |
| AI | ai.js botInput, findRoute, nearbyThreats, formationSeparation | Perception already throttled; firing/steering every tick. Path budgets and spatial index already exist. Do not turn off offscreen battles. |
| Broad phase | spatial-grid.js, battle-map.js, shield-hitbox.js | Static building index and projectile actor index exist; actor separation remains all-pairs. Shield pose cached within tick. |
| Graphics | battle-gl.js | Already WebGL, sprite atlas, gradients, triangle batches, GPU shadows. Replacing it with PixiJS alone does not eliminate JS pose, logic or UI work. |
| Units | skeleton.js, rig.js, animation-state.js, presentation-pose.js, actor-composite.js | Part visibility, pose sampling, transforms and sprite submission dominate render CPU. Test retained GPU poses against direct batches; keep only measured wins with acceptable visuals. |
| Interest | render-interest.js, graphics-quality.js, interest.js | 25% padded visible bounds and peripheral pose rates exist; need consistent early gates before detailed work. Maximum zoom can contain all units, so culling alone cannot meet target. |
| Effects | effects.js, boost-trails.js, melee-trails.js, projectile-trails.js, ground-particles.js, water-environment.js, flight-airflow.js | Dynamic ribbons and repeated arrays; pool/ring buffers and retained geometry candidates. Preserve muzzle/melee alignment and offscreen event lifecycle. |
| Terrain | battle-map.js, map-chunks.js, pvp-terrain.js | Cached map chunks and bounded independent GPU residency. Previously fixed texture thrashing. Verify moving camera/zoom, destruction and canopy ordering. |
| UI | game.js updateHud, sortie-ui.js, tactical-map.js, melee-clash-ui.js, ship-fire-control-ui.js, i18n.js | Hidden deployment cards still recompute eligibility and mutate DOM. Avoid hidden work and unchanged text writes; retain state transitions. |
| Audio | audio.js update/play | Actor scanning/loop management; keep proximity and movement gates. |
| Network | network-motion.js, state-stream.js, pilot-sync.js, server.js | Prediction and retained snapshots require independent projectile records; pooled references must not escape into retained history. |
| Packaging | package-client, package-app-content, desktop HTTP server, Android AssetServer | HTTP packaged clients support module Workers. Standalone data-URL modules need fallback or a separate worker bundle. |

## Initial controlled result

v0.3.38 source snapshot, 50 units / 49 AI, New City, farthest normal view, high quality, mobile atlas limits, Edge + RTX 3060 Ti, CPU throttling 4x: simulation 11.38 ms, render/setup 30.62 ms, total 42.00 ms; unit bodies 14.55 ms, ground effects 4.65 ms, shadows 3.06 ms. Fixed-step harness advances one 1/60 step per sample: this result diagnoses CPU cost, not real-time game speed. Full client must be measured separately.

Decision: first restructure hot paths and execution boundaries while preserving combat rules. Do not replace the entire implementation with a new library before demonstrating that batching is the limiting cost. Godot/Unity migration remains a separate alternative if measured end-to-end gains cannot meet the target; neither engine guarantees 50-unit performance without comparable architecture work.


## Implemented architecture

- Offline rooms use a module Worker for the unchanged 60 Hz World simulation and AI. Presentation runs on the main thread, extrapolating movement by at most 50 ms beyond the latest snapshot. Snapshot acknowledgement bounds outstanding messages; unchanged nested values use structural deltas. Input press/release edges are never coalesced. Pause, deployment, reserve units, end-of-match return and failure fallback are covered separately.
- Android and Windows packages serve modules over their local HTTP origin and use the Worker. The single-file HTML uses data-URL modules and retains the synchronous fallback. Training/editor remains synchronous. This release does not claim identical gains for that fallback.
- Simulation projectiles are pooled (bounded free list), expired in place with stable ordering, and copied before escaping to retained snapshots or prediction queues. Missile trail points use fixed ring buffers. Exhaust records are reused.
- Shared bone transforms, compiled layer visibility, lazy idle samples and presentation-only actor wrappers remove repeated work. Render snapshots retain actor identities; temporary extrapolated coordinates are restored in a finally block.
- Landing sparks use instanced GPU analytical motion. Beam ribbons bake their 13 color layers into one texture; ribbon geometry and exhaust gradients batch directly. Offscreen map/base geometry is skipped before tessellation. Static unit labels are rasterized once and submitted with health bars to the GPU; changing lock-distance text stays on Canvas to avoid dynamic text-atlas churn.
- Detailed unit rendering is restricted to the viewport plus a 25% margin on each side. Peripheral animations use lower sampling rates; movement and combat remain live. Distant projectile snapshots are omitted with a conservative travel margin, while their simulation, collisions and damage continue in the Worker. Global unit state remains available for radar and targeting.
- Hidden deployment UI and unchanged HUD text no longer rewrite DOM every frame. Remote duplicate audio is coalesced and voice counts bounded; own shots and critical feedback are exempt. Inaudible actors skip footstep/propulsion sampling.
- The performance quality preset no longer caps presentation at 30 FPS. Settings includes optional performance statistics with enlarged text on touch devices (FPS, render CPU, simulation cost/rate, snapshot age, visible actors/shots, draw calls, texture residency).

## Controlled full-client measurements

Three interleaved runs per version, native desktop CPU, Edge headless on RTX 3060 Ti, 844 x 390 touch viewport, high quality, New City, 50 living units (49 AI), farthest normal zoom, measurement from simulation time >= 5 seconds for 8 seconds. Both versions use identical seeded setup; simulation advances normally. Headless throughput above display refresh is useful for relative cost, not a physical monitor or Android FPS claim.

| Metric | v0.3.38 | v0.3.39 candidate |
|---|---:|---:|
| FPS, three runs | 66.85 / 66.51 / 66.47 | 125.29 / 127.77 / 128.29 |
| Median full-client throughput | 66.51 | 127.77 |
| Render CPU, median | 9.45 ms | 5.38 ms |
| Simulation / wall time | 0.9996-1.0003 | 0.9973-1.0014 |
| Visible actors | 50 | 50 |
| Errors | 0 | 0 |

The measured median improvement is **1.92x**, below the requested minimum 2x. Do not round this into a claim of meeting the target. Later small changes are rechecked separately. A one-minute mixed-nine-unit run sustained 127.78 FPS with simulation/wall ratio ~1.0 and no errors, but units dispersed; this is a soak result, not the same dense workload.

A 4x CDP main-thread throttle gave 6.32 -> 21.75 FPS. The Worker was not comparably throttled (its step time stayed near native), so this is only a main-thread starvation diagnostic and **must not be presented as a phone simulation or a total-CPU speedup**. No Xiaomi 11 Pro was attached. Android 25v25 at 60 FPS remains unverified.

## Rejected alternatives

A retained whole-unit GPU pose atlas gave only about 5% improvement while adding another 16 MB and state changes. Instanced skeletal sprites increased draw calls from roughly 103 to 187 and reduced throughput from about 111 to 106 FPS. Neither experiment ships. Replacing existing WebGL with PixiJS without changing pose sampling, simulation scheduling and DOM work would leave the measured bottlenecks largely intact.

## Verification and reproduction

`tools/profile-offline-client.mjs <tag>` runs the actual offline client, including HUD, audio, all effects and Worker. Set `BENCH_SOURCE` to an immutable copy of the previous public JavaScript modules for a baseline; assets are unchanged. Options: `BENCH_COUNT`, `BENCH_DURATION` (ms), `BENCH_SCENARIO=spread`, `BENCH_MIXED=1`, `BENCH_THROTTLE`, `BENCH_QUALITY`, `BENCH_MAIN=1`, `BENCH_PROFILE=1`, `BENCH_BROWSER=firefox`, `BENCH_RELEASE=1`, `BENCH_DPR=3`. Run timing comparisons sequentially, not concurrently with builds/tests.

`tools/profile-crowd-costs.mjs` is a fixed-step diagnostic and omits some full-client effects; its cost table is not an FPS benchmark. `tools/stress-combat.mjs` checks deterministic traces for dense AI, spread AI, melee, interception and explosions. `tools/compare-skeleton.mjs` compares 226 models x 7 pose modes against the previous source.

Focused checks cover pool ownership/retained history, input edges, state delta restoration, 50-unit Worker parity, reserve deployment/pause/fallback, actual intro/movement/return UI, network state streams, terrain destruction/seams, Canvas fallback, context loss/restoration, mobile resize and pixel comparisons. The initial broad suite had 69 failures; one was the changed trail ring test accessor and was fixed. The remaining 68 were reproduced against the v0.3.38 source (legacy balance/loadout/translation expectations). They are not claimed as passing or silently removed.

## If native migration becomes necessary

The current evidence shows substantial improvement, not proof that the browser architecture cannot reach 60 FPS. First run this APK on the Xiaomi 11 Pro at fixed 60 Hz for ten minutes, both dense and distributed 25v25, and record the performance overlay plus thermal behavior. A sustained 16.67 ms budget must include presentation and compositor/GPU time; low render CPU with low FPS points toward GPU/compositor or thermal limits, while rising simulation age/step time indicates simulation pressure.

For this specifically 2D, Android + Windows project, the preferred migration prototype is **Godot Compatibility**, with spatially partitioned 2D batches and native hot loops only where measurements justify them. This is an engineering recommendation, not a measured guarantee of smaller packages or faster gameplay. Godot recommends Compatibility for 2D and broad mobile hardware support: https://docs.godotengine.org/en/stable/tutorials/rendering/renderers.html . MultiMesh batches need spatial partitioning because individual instances are not culled independently: https://docs.godotengine.org/en/stable/tutorials/performance/using_multimesh.html .

Unity is the alternative if the team prioritizes its C# parallel simulation pipeline and tooling: its Job System explicitly supports multicore work (https://docs.unity.com/en-us/engine/6000.0/manual/scripting/programming-distribute-work-threads/job-system). Either migration must first reproduce one real 50-unit map, skeletal weapon alignment, dense firing, melee, AI, HUD and networking on the target phone. Porting all menus/assets first would not answer the performance question. Increasing map size can reduce average concentration, but cannot replace a dense 50-unit acceptance test.


## Additional validation (final candidate)

- Full Node suite: 691 tests, 623 passed, 68 failed. Every remaining failure name also occurs against the baseline source; no new failure names. Full-suite success is not claimed.
- Animated pixel comparison: five different units, twelve consecutive changing poses/headings/shield states, maximum channel error 0. Numeric pose comparison: 1,582 cases, maximum error 0.
- Worker runtime-error injection: a far projectile was first omitted from presentation, then restored by the full failure snapshot; main-thread simulation continued. Normal intro, automatic sortie, movement, actual firing, performance overlay, results and return-to-room passed through the real client UI.
- Ten-minute mixed-unit soak: 50 actors retained, no errors, 141.28 average desktop presentations/s after AI dispersion (31 visible at the end). JS heap minute minima stayed between 135.1 and 155.3 MiB rather than increasing continuously; transient maximum 449.3 MiB. Texture residency plateaued near 82 MiB. The match ended normally at simulation time 600; the final five measured wall seconds were the result sequence, so its 0.992 simulation/wall ratio is not a slowdown measurement. Long-run harness now extends only the test match duration.
- Firefox native desktop preliminary pair: 44.08 -> 80.16 FPS (1.82x), render CPU 14.13 -> 9.97 ms, no errors. This tests Gecko compatibility, not Android device performance.


## High-density presentation check

With DPR 3 and the performance preset, the old 30 FPS cap also caused adaptive resolution to settle at 1285 x 594. The candidate rendered at 2337 x 1080. Edge changed from 30.00 to approximately 143 FPS; Firefox from 29.85 to 63.18 FPS before the GPU label change (67.52 afterward). These values mix cap removal, resolution, quality sampling and code changes, so they are **not** evidence of a 4.8x / 2.1x intrinsic renderer speedup. All are desktop runs, not a Snapdragon 888 measurement.

Moving head labels and health bars into the existing GPU batch reduced the Firefox high-density HUD stage from about 2.0 to 0.5 ms/frame without changing world view. Label/role pixels matched the Canvas reference exactly at densities 1, 1.5 and 2. Screen airflow preserves its position between the world and head labels; water distortion happens before labels.

The final fixed-step combat traces still exactly match v0.3.38 for all five scenarios. Final native steps averaged 1.87 ms dense AI, 3.22 ms spread AI, 0.84 ms melee, 2.11 ms interception and 1.98 ms explosions; these are sequential simulation diagnostics, not full-client frame times.


## Packaged release verification

Final high-quality release-catalog pair (50 living units, DPR 1): Edge 73.46 -> 137.08 FPS (1.87x), Firefox 43.09 -> 81.60 FPS (1.89x), with simulation/wall ratios approximately 1.0 and zero runtime errors. The earlier interleaved developer-catalog result remains a separate experiment. Machine-readable summaries are in `battle-architecture-0.3.39-results.json`.

- Windows packaged Electron executable 0.3.39: hidden-window automation confirmed the real package starts, uses a Worker, deploys, moves and fires without page errors.
- Root development HTML, explicit standalone fallback and production standalone HTML booted successfully.
- Two real clients / ten units over WebSocket with 130-160 ms artificial round trip passed prediction-before-acknowledgement, actual firing and monotonic boosted remote movement.
- Android build completed successfully for arm64-v8a and armeabi-v7a. APK v2 signature verified; metadata is versionName 0.3.39, versionCode 3039, min SDK 26, target SDK 35. No device runtime or thermal result is implied.
- All 6,634 manifest entries matched file sizes and SHA-256. New simulation/render modules inside both APKs and the Windows package matched the final source bytes.

Release data size check: packaged `assets/rgm79.json` is 4.46 MiB versus 74.61 MiB for the readable developer file (including unreleased roster). Raw JSON file sizes include formatting differences and are not heap measurements. This is another reason to keep release-catalog results separate from developer-catalog results.


## Twenty-minute release-code live-combat soak

Firefox desktop, DPR 3, performance preset, 50 total actors with normal AI durability, nine unit models, four reserve slots and zoom changes every 30 seconds: completed 1,200 wall seconds / 1,200 simulation seconds, 1,148 unit-model changes, zero runtime errors. Live counts varied with deaths/respawns; visible counts ranged from 1 to 33 after measurement began. The 100.46 average FPS is a stability result with changing load, **not** a dense-50 comparison or an Android result.

Texture residency stayed bounded: five-minute maximums were 116.03, 116.03, 115.85 and 115.51 MiB, including the terrain cache as zoom changed. No increasing texture-residency trend was observed. Firefox does not provide the Chromium heap counter used by the earlier soak, so JS heap stability is not inferred here. Worker mean simulation cost was about 4.97 ms/tick and publication cost about 4.38 ms/snapshot on this desktop; these remain meaningful mobile CPU risks, even with the rendering thread separated.


## Fifty-client release server check

The actual packaged Windows server completed a 50-WebSocket-client / 50-unit large-space-map test with continuous movement, boost and fire: 60.036 measured wall seconds, 60.033 simulation seconds (0.99996 ratio), at least 1,183 received frames per client across startup and measurement, up to 186 visible projectiles, no protocol/runtime errors. Total wire traffic across all 50 clients including startup was 572,332,552 bytes; this is not a per-client bandwidth or latency guarantee. This protocol/simulation test does not render 50 separate browsers.

The Android Java AssetServer was also exercised directly with Firefox, including release-catalog validation, JavaScript module MIME types, invalid-request handling and a Worker-backed battle. It uses a desktop AssetManager stub for packaged files, so it still does not substitute for a GeckoView-on-phone test. Touch-mode performance text and normal sortie/movement/firing/return passed.


## Additional dense mixed-model check

Nine models, 50 living units, high quality, DPR 3: Edge 71.97 -> 131.06 FPS (1.82x), both at 2337 x 1080. Firefox 40.50 -> 58.18 FPS (1.44x), but the baseline had already reduced its surface to 1636 x 756 while the candidate stayed at 2337 x 1080. This is not an equal-resolution renderer comparison. It demonstrates that a universal 2x claim is unsupported and that high-density mixed combat can still miss 60 presentations/s even on desktop Firefox.

The performance preset's adaptive resolution thresholds were subsequently corrected to reduce pixel cost below 58 FPS and recover above 59.5 FPS, keeping the existing 0.55-1.0 bounds. High/balanced thresholds, maximum world view and simulation frequency are unchanged. This quality tradeoff is explicit; it is not a substitute for a same-quality 2x result. Focused quality checks pass all six cases.

The final performance-target candidate completed a 30-second mixed-model DPR-3 Firefox check without errors, with simulation/wall ratio 1.00019 and unchanged farthest zoom. Visible count fell to 39 (including explicit self-destruct abilities), so its 71.31 average FPS is not a constant-50 certification.


## Pure animated-unit diagnostic

A separate three-model, 50-unit animation-only scene (1920 x 1080, no map, AI, combat, projectiles or HUD) used 1.48 -> 1.28 ms render CPU without shadows, and 2.05 -> 1.79 ms with shadows, on desktop Edge. WebGL used one / three draw calls respectively and no steady-state uploads. These are submission/CPU timings, not a phone GPU measurement. This supports the narrower finding that merely displaying 50 sprites is not equivalent to the full combat workload; AI, effects, pose variants, UI, synchronization and browser composition must be considered together.
