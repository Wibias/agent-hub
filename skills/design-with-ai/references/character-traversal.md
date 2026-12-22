# Jump or climb a measured ledge

Use [character-traversal.mjs](../scripts/character-traversal.mjs) to preflight one static, straight traversal. Start with a detached identity KinemIQ mannequin in metres, Y up, facing +Z. Give this adapter sole pose ownership. Stop [locomotion](animation-blending.md) before playback.

## Reproduce on Windows x64

Copy the script and [fixture](../tests/traversal-fixture.mjs), [test](../tests/verify-character-traversal.mjs), [renderer](../tests/render-character-traversal.mjs) and [views](../tests/traversal-views.mjs) into matching subfolders of a fresh local project. Use reviewed local Node 24.22.1, Three.js 0.187.0 (MIT) and @dimforge/rapier3d-deterministic-compat 0.21.0 (Apache-2.0). The trial copied both pinned packages from the reviewed local world project into private node_modules. Set $world to its absolute path and run from the project root. Review JS and bundled WASM before execution. Preserve notices.

Extract the [KinemIQ v1.0 GLB pack](https://github.com/Kinemiq/free-game-animations/releases/tag/v1.0) under kin. Verify archive SHA-256 `64ca5ab4a92c9da079c5e88ca509391b0a58a24ccf2a1307b16e2f0fc6b23ffc`. Keep its README. Quaternius mesh and these four clips are CC0 1.0 per that archive. The fixture checks each GLB hash, refuses external resources and uses neutral materials. Stop on rights, hash, rig, clip or WASM mismatch. Keep assets, samples and rendering local.

~~~powershell
New-Item -ItemType Directory node_modules/@dimforge
Copy-Item -Recurse "$world/node_modules/three" node_modules
Copy-Item -Recurse "$world/node_modules/@dimforge/rapier3d-deterministic-compat" node_modules/@dimforge
node tests/verify-character-traversal.mjs kin
$encoder = (Get-Command ffmpeg.exe).Source
node tests/render-character-traversal.mjs kin evidence $encoder
ffprobe -v error -count_frames -show_entries stream=codec_name,width,height,avg_frame_rate,nb_read_frames,duration -of json evidence/traversal.mp4
~~~

Use a trusted local FFmpeg with libx264 and a new output directory. Windows trial used FFmpeg N-129398-gbfce5ca571 (GPL v3 or later). No binaries ship here. The renderer reloads each JSON take on a fresh rig and projects skinned triangles from two angles. Expect 208 silent 960×540 H.264 frames at 30 fps. Inspect both views around takeoff, contact, release, recovery and cuts at frames 64, 112 and 160.

## Drive one take

~~~js
import { planTraversal, traversalPlayer } from './scripts/character-traversal.mjs'
import { fixture, course } from './tests/traversal-fixture.mjs'

const { actor, clips } = await fixture('kin')
const boxes = course(1, 0.60)
const take = await planTraversal(actor, clips, boxes)
if (!take.ok) throw Error(take.reason)
const player = traversalPlayer(actor, take)
const first = player.seek(0)
// Each subsequent 1/60 s tick
const frame = player.step(false)
~~~

Supply static boxes as [left, right, near, far, bottom, top] in the launch frame. Rapier probes a supported start at y=0, a vertical face 0.56–0.64 m ahead, a flat top and clear standing space on that same solid. Aim 0.42 m beyond the lip. Jump 0.30–0.50 m or climb 0.90–1.10 m. Stay within ±0.10 m of nominal rise. Stop on rejection. No partial take is playable.

Jump blends Jump_take_off, Jump_in_the_air and Jump_landing over a gravity arc. Move_climb_up_1_m uses a left wrist and middle knuckle brace at ticks 20–32, a free right arm and a right foot plant from tick 36. Blend into landing to finish the running stride. Each accepted frame records actor translation, local pelvis translation, local XYZW rotations in names order and the Rapier capsule center. Preserve the rig hierarchy and static scale. Use two samples per [gameplay tick](gameplay-orchestration.md) or seek even indices for [video](../../video-production/references/character-performance.md). Use only trusted unmodified takes.

Cancel with step(true) during travel, then step() until aborted. This reverses validated samples to the entry pose. End states hold. Discard the take if geometry changes. Replan from a supported start. This offline trial cannot resolve moving obstacles or simulate a physical fall.

## Check contact

Tests exercise six rises, fresh replay, shuffled seeks, abort, height and reach bounds, missing support, blocked landing, overhead and limb obstacles. They measure planar ball drift during stance, sole height, brace marker error and nearest hand skin height. Rapier sweeps a torso capsule (0.19 m radius, 0.16 m segment half-height) between samples. Deformed vertices are checked against boxes at 60 Hz with a 1 mm rejection threshold. These checks miss triangle interiors, between-sample limb hits and self-contact. Recheck final materials, fingers, timing and clearance in the receiving scene.

A moving support needs its own path and collision checks. For a known hold use the [baked contact clip](character-interaction.md#replay-a-baked-hold) and recheck world space at playback.
