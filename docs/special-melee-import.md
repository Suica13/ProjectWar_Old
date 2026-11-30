# Special melee import (0.3.28)

- Battle Universe 0079: pilot-gated melee definitions are shared by actual behavior; existing weapons are reused. Left punch A reuses CloseCombat_AL. Original pilot skill thresholds are provenance only until the pilot system exists.
- Added arm beam saber F, left punch B, beam lance B2 and YMS-15 saber F. Existing imported units receive candidates without changing their default loadouts.
- Battle Operation 2: added EF_BeamSaber_I Lv2 with its preparation/swing animation and preparation flash. The early-deployment GM itself is not imported; its weapon is available in the editor library.
- Flying kicks: right Lv1–3 and left Lv1–2 are general-purpose variants. Only the kicking leg/foot forward displacement is reduced to 45%; damage and DP are unchanged. They never change leg textures.
- Pixy additionally has a separate right-foot Lv2 texture variant with the original extended leg animation and unit-specific replacement art. That replacement is active only during the attack and is not borrowed by other units.
- Melee damage uses the existing x2.5 import multiplier. Native source DP is preserved. Linear kick effects use a foot anchor; saber arcs use weapon attachment poses.

Run `node tools/import-pilot-melee.mjs` with the two local source mods installed, then `node tools/build-armaments.mjs`. See `data/special-melee-import.json` for source files, candidates and units not yet in the roster.

Validation: `tests/pilot-melee.test.js`, `tests/pilot-melee.browser.mjs`; screenshots in ignored `tmp/verification/`.
