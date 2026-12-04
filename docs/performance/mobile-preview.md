# ARM64 performance preview, 2026-12-04

Comparison against 8b2fdbf. Chromium 158 on Linux, SwiftShader software GPU, touch viewport 844×390, DPR 1, adaptive performance preset, final surface 464×215. Release catalog. Maximum manual zoom out. Each row is one 15-second run per version. Timings include browser scheduling. The 60 Hz automation environment cannot certify 120 Hz desktop hardware.

| Scenario | Render candidates including viewport padding | FPS, baseline → preview | P95 frame interval, ms |
|---|---:|---:|---:|
| Training, idle enemies | 20 | 41.6 → 41.1 | 45.5 → 45.7 |
| Dense mixed combat, 50 actors | 49–50 | 15.0 → 19.8 | 126.6 → 95.9 |
| Spread mixed combat, 100 actors | 35–40 | 20.0 → 21.5 | 128.3 → 139.5 |

Idle training remains the largest unresolved acceptance issue. Longer frames in the 100-actor candidate also merit investigation. The earlier dense pair produced 19.1 → 18.8 FPS. Sample order, changing combat, CPU contention and asynchronous Worker timing limit causal interpretation. Compare repeated interleaved pairs on a physical phone; these results do not demonstrate a 2× improvement. The next experiment should isolate terrain, shadow, rigged bodies and HUD at frozen render resolution and identical visible actors.

The 100-actor single-process comparison alternates old/new snapshot assembly on exactly the same authoritative tick and compares every delta. Across 360 ticks contents matched. After 60 warm-up ticks the isolated mean cost was 3.89 → 3.02 ms, P95 5.16 → 3.62 ms. This excludes postMessage and screen rendering. Run with `node tools/benchmark-worker-delta.mjs`. All five deterministic combat traces in stress-combat matched the baseline.

The Android host now implements GeckoView choice prompts. Single, multiple and grouped HTML selects, disabled items and prompt updates are handled in Java. An ARM64 debug preview with separate application ID io.projectwar.game.perftest compiled successfully and passed APK v2 signature verification. This preview has separate app data. Hardware interaction, sustained phone FPS and thermal stability remain untested.
