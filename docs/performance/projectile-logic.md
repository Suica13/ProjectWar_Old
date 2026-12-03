# Projectile logic audit

2026-12-04. Analysis only; no gameplay source modified by this audit.
Reproduce: node tools/profile-projectile-logic.mjs. Instrumentation copies public JS into tmp/performance/projectile-profile-public. Results: tmp/performance/projectile-logic.json.

Node / native desktop CPU, no rendering/audio/network, 50 stationary non-AI actors. Each tick resets 200 rounds plus 0/10/50/100 durable missiles into a deliberately dense crossing arrangement. Real emitted projectile templates: default head vulcan, 90mm MG, beam spray gun and RGM_79_G missile. 300 steps per case, first 60 discarded. Timer includes missile grid construction/query, ordering, compatibility, swept intersection and blocker checks. Counters add some profiling overhead. It excludes melee interception. These are stress fixtures, not typical gameplay FPS or Xiaomi measurements; total step timing includes JIT/order variation.

Mean interception ms per simulation step:

| Missiles + 200 rounds | Vulcan | 90mm MG | Beam spray |
|---|---:|---:|---:|
| 0 | .008 | .008 | .006 |
| 10 | .769 | .605 | .514 |
| 50 | 2.011 | 1.933 | 1.798 |
| 100 | 4.383 | 4.020 | 4.087 |

In the 100-missile MG/beam cases, 15,560 candidate pair visits occur per step even though this missile config rejects those interception classes; zero blocker checks follow. Eligibility filtering happens after grid query and sorting. This is the clearest remaining avoidable cost. Do not hard-code rejection of all beam/MG weapons: per-missile interceptedBy configuration can allow them.

Priorities:
1. Build allowed interception classes from active missile configs and skip ineligible projectile queries; optionally index missiles per interception class/team while preserving friendly-fire rules and tie order.
2. Cache each missile's model/velocity per step; reject dead/friendly pairs before model checks. Remove repeated distance/trigonometry work without changing swept collision precision.
3. Melee interception still scans every projectile per active melee attacker. Share a missile-only broad phase, built at the correct point in the simulation order.
4. Ground-target artillery/mines currently query unit collision candidates only to reject all of them. Skip those broad-phase queries. Mine proximity activation scans all actors and can use actorGrid.
5. Charged projectile damage objects are rebuilt during flight; defer construction until impact/expiry or safely cache charge variants. Ordinary uncharged rounds already return the original weapon without cloning.
6. Ordinary projectile body/plate/building tests already use spatial broad phases and a per-step shield-box cache. Do not lower all projectile collision frequency: fast rounds could tunnel through targets and missiles.

With no durable missiles present the interception stage is negligible; it cannot explain shooting stalls in those scenes. Rendering, projectile lifetime/count, impact/explosion effects and network serialization must be considered separately. Removing interception is not necessary to pursue the safe eligibility-filter optimization.
