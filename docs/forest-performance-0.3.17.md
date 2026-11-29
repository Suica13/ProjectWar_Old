# Forest performance verification — 0.3.17

Reproduce: node tools/benchmark-forest.mjs TAG and node tools/benchmark-forest-melee.mjs TAG.
Edge headless, 1920×1080 WebGL; deterministic seed; 60 units including 59 AI, 480 simulation steps, first 61 excluded.
The central combat case includes terrain, tree canopy, unit skeletons, GPU shadows, projectile trails, particles and combat effects. HUD, networking and audio are excluded; these timings do not guarantee end-user FPS.

Measured CPU time (ms):
- Basic forest before: average 10.37, p95 14.3.
- Basic forest after river query optimization: average 7.81, p95 11.1.
- Dense central combat before shared poses/compiled tracks: average 13.27, p95 17.2.
- Dense central combat after: average 11.87, p95 16.6. This is a modest improvement; remaining render costs and occasional frame stalls require further device profiling.

Changes: exact squared-distance river broad phase; bounded canopy chunk caching; cached navigation edges invalidated after obstacle destruction; shared same-frame poses between shadows and bodies; compiled animation track lists; skip unnecessary visibility checks on unconditional layers; 32-pixel atlas cells.
Checks: 5000 river reference comparisons; movement/canopy/capture tests; pose and tackle regressions; map browser smoke; overlay bottom-edge pixel checks at three aspect ratios.

Known baseline: tests/water-environment.test.js has two existing failures (boolean return and legacy splash-transition expectation); reproduced with released pvp-maps.js before optimization. Focused environment-adaptability and new river tests pass.
