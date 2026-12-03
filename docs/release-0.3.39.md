# 0.3.39

- Move offline-room simulation and AI into a 60 Hz module Worker, with bounded snapshot delivery, input-edge preservation, deployment/return handling and full-state runtime-error recovery.
- Pool authoritative projectiles and exhaust records; use bounded missile-trail rings and shared bone transforms. Preserve collision order and retained network/prediction history.
- Batch beam ribbons and GPU landing sparks; skip offscreen map markers, batch cached unit labels and health bars on the GPU, avoid hidden/unchanged UI work.
- Retain the maximum camera view and its 25% presentation margin. Offscreen combat continues; distant projectile presentation is omitted conservatively. Performance quality no longer imposes a 30 FPS cap and adapts pixel cost toward 60 FPS.
- Bound duplicate remote audio and smooth loop gain/pan at 30 Hz while maintaining immediate starts/stops and own-shot feedback.
- Add optional settings performance statistics for device-side diagnosis.

The controlled single-model dense 50-unit desktop improvement is approximately 1.9x. Mixed-model high-density checks varied from 1.44x to 1.82x, with a resolution difference in the Firefox pair. The requested minimum 2x and Xiaomi 11 Pro 25v25 at 60 FPS are not certified. Single-file HTML and training retain the synchronous simulation fallback; packaged Windows/Android local HTTP clients use the Worker.

See [architecture review, measurements and engine recommendation](performance/battle-architecture-0.3.39.md) for validation, reproduced legacy test failures, and the distinction between desktop tests and phone measurements.

For the Chinese device acceptance and migration plan, see [25v25 mobile next steps](performance/25v25-mobile-next-steps.md).
