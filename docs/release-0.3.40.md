# 0.3.40 — deployment presentation and settings

- Continue the pose clock during the 1.4-second landing blend. Reused presentation actors previously retained a stale renderTime during this interval.
- Drive spawn protection from the live world/prediction clock rather than the sampled pose clock.
- Fix battlefield rendering to WebGL / TWGL. Ignore legacy Canvas preferences and query parameters; show a diagnostic if WebGL is unavailable or recovering. Canvas remains for HUD, previews and texture preparation.
- Split settings into Graphics, Sound, Controls/storage, Language and Debug tabs; preserve controls, saved values and localization.
- Remove obsolete adaptive Canvas battlefield switching and its extra software-renderer probe.

Validation: 15 focused spawn-protection/network-motion/worker-state tests pass. Browser coverage passes at desktop, portrait and landscape widths, in Chinese/English/Japanese; legacy Canvas preferences still select WebGL. Real redeployment samples advance during landing and protection stops on expiry. Reintroducing the old landing clock guard makes the regression fail.

Two older checks encountered while running broader presentation suites remain failing: the Dom hover visibility assertion and an indexed-renderer test fixture without indexedBatch. These are separate from the focused passes; the full suite is not claimed green. No native packages rebuilt for this source-only release.

Follow-up: pooled drawing state and extracted missile interception scratch storage; 20 focused renderer/interception/pool tests pass. The indexed-renderer fixture mentioned above is now updated and passes. See performance/review-0.3.40.md and its raw results for the full architecture review, pixel/replay parity and modest measured improvement.
