# Shooting halo regression, 2026-12-04

Reproduction: node tools/profile-shooting.mjs after. Set BENCH_BASELINE=26375e1 for the old effects renderer. The tool asserts zero Canvas allocations while drawing warmed shooting effects.

Edge headless / 844x390 WebGL canvas / mobile atlas / 4x CPU throttle. 240 frames, 12 effects per frame, changing camera zoom. Covers full five-frame beam muzzle animation, two-frame machine-gun muzzle animation, and a real beam projectile config. This isolates rendering; it is NOT an end-to-end burst-fire, audio, network or physical phone benchmark.

| Renderer | Canvas allocations before/after | Texture uploads before/after | p95 ms before/after | max ms before/after |
|---|---:|---:|---:|---:|
| MG muzzle | 8 / 0 | 8 / 2 | 1.30 / 1.40 | 11.90 / 9.00 |
| Beam muzzle | 23 / 0 | 23 / 5 | 1.70 / 0.90 | 4.10 / 1.20 |
| Beam projectile | 11 / 0 | 11 / 1 | 1.30 / 1.00 | 6.50 / 4.20 |

The strongest verified improvement is removing zoom-dependent allocations. Average timing changes are small; MG p95 did not improve. Remaining first-upload/driver/shader or other gameplay stalls need further end-to-end device profiling. Do not interpret these measurements as a universal fix or promised FPS gain.

Fix: bake beam/MG/bazooka muzzle halos and beam projectile halos during asset loading; scale their glow with the sprite instead of regenerating blur radii with the camera. Preserve animation frame selection, colors, alpha, length scaling and Canvas/WebGL paths. No firing interval, burst semantics, damage or simulation edits.

Validation: 10 focused crowd/presentation/missile tests passed; render benchmark asserts no new shooting halo canvases after load. Native Android testing remains pending.
