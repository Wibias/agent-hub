# Repeatable weather and particles

Use a world-space field for a moving camera. Bind the volume to the set, give
every emitter its own seed and clock, and choose a visible start after warmup.
At each simulation tick update once for all views. Rebuild and replay for a
backward seek. A fixed seed does not guarantee bit-identical pixels across GPUs.

## Rain over level ground

Stage [scene-effects.mjs](../scripts/scene-effects.mjs) and its test together
in a trusted project with the reviewed versions. Windows 11 used Node 24.22.1,
Three.js r187 and WebGL2. These npm packages execute code. Review and lock the
dependency tree. Provision once and keep textures local with their own rights.
No service, account, model weights or third-party particle assets are needed.

~~~sh
npm install --ignore-scripts --save-exact three@0.187.0 @types/three@0.186.0 three-nebula@13.3.0 postprocessing@6.39.6
node --test tests/verify-scene-effects.mjs
~~~

~~~js
import { rainField } from './scripts/scene-effects.mjs';
const rain = rainField(scene, {seed: 701, rate: 24, width: 6, height: 6, depth: 25});
rain.advance(85); // pre-roll before frame zero
// Advance only the difference from the previous clock tick.
let previous = 0;
function sample(frame, fps) {
  const tick = Math.floor(frame * 60 / fps);
  rain.advance(tick - previous);
  previous = tick;
}
// Call rain.dispose() on teardown.
~~~

Rate is drops per 60 Hz tick. The volume is centered on XZ at the origin,
world Y up, ground at zero. It draws streaks and clips the drops below ground.
Use a contact query and a separate short-lived emitter for splashes. Mask indoor
volumes and roofs before reusing this open-air study. Bind fire and sparks to
their source, move smoke with airflow, and keep the wind consistent across
fabric and particles. Inspect high-contrast edges during movement.

For interactive use derive ticks from elapsed active time, cap catch-up after
stalls and pause when hidden. Respect reduced motion and provide a still state.
For offline delivery preserve every tick and hand the clock to
[cinematic effects](../../video-production/references/cinematic-effects.md).

[Three Nebula 13.3.0](https://github.com/creativelifeform/three-nebula) (MIT)
owns emission and motion. The batched line geometry is local. For HDR lighting
see [postprocessing](scene-postprocessing.md).
