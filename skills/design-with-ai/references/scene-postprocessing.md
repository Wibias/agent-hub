# A single WebGL output path

Stage the [effects adapter and packages](particle-effects.md). The reference
chain is an opaque sRGB WebGL canvas, linear half-float intermediates, bloom
on HDR highlights and one ACES filmic operator. Keep renderer tone mapping off.
Use a fresh renderer and an active camera, with no second output pass.

~~~js
import { filmPasses } from './scripts/scene-effects.mjs';
const composer = filmPasses(renderer, scene, camera, 0.48);
composer.setSize(width, height);
composer.render(1 / 60);
// composer.dispose() before tearing down the renderer
~~~

Update camera aspect and projection on resize. Keep the same camera object
or rebind the passes. Compare with bloom at zero. Check legibility, highlight
detail, silhouettes, motion, dark gradients and banding on the actual device.
Budget overlapping transparent particles, downsampled blur, depth, shadow maps,
render targets and display scaling together. Lower effect resolution or use
the base renderer on unsupported devices. Keep an accessible fallback.

[Postprocessing 6.39.6](https://github.com/pmndrs/postprocessing) (Zlib)
declares Three.js >=0.168.0 and <0.188.0. Recheck before an upgrade or a WebGPU
switch. The tone operator is a look, not an ACEScg file declaration. Transfer
the output encoding and look explicitly to [color management](../../video-production/references/color-management.md).
For the optional browser check, add esbuild 0.27.3 and playwright-core 1.66.1
to the isolated project's locked dependencies. Run
`node tests/verify-webgl-effects.mjs` from its root with Chrome installed.
The test compiles a local scene in memory, compares pixels inside and outside
a halo, checks half-float targets and exercises teardown and invalid settings.
