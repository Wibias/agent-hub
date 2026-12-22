# Renderer Selection

Use this reference for every modifying or render-capable `video-production` request.
The job is to select the renderer with the least unnecessary migration and the
strongest fit to the actual artifact.

## Decision order

Apply these rules in order. Stop at the first rule that resolves ownership.

1. **Explicit choice wins.** Honor the selected renderer for its stated scope,
   including HyperFrames, Remotion or a local cinematic-3d-video shot. Surface
   any execution or safety blocker before changing renderers.
2. **Existing project renderer wins.** Detect the actual project before choosing.
   Existing Remotion compositions stay Remotion. Existing HyperFrames
   compositions stay HyperFrames. Do not migrate merely because another backend
   is the Agent Hub default.
3. **Remotion owns video products.** Prefer Remotion when the deliverable is a
   video application/editor/player, a React-based video composition system, or
   batch/server rendering infrastructure where Remotion is already the product
   architecture.
4. **HyperFrames is the default for a new standalone authored film.** Use it for
   a new launch film, promo, explainer, social clip, or similar artifact when no
   renderer or existing video project has already been selected.
5. **No executable renderer means no render claim.** Produce the useful planning
   or implementation specification that is possible, state which execution
   capability is missing, and leave final rendering blocked.

## Detect existing ownership

Inspect only enough project evidence to classify the stack. Useful signals
include dependency manifests, renderer config, composition roots, imports, and
existing render scripts.

Do not classify from filenames or user-facing copy alone. A web product built in
React is not automatically a Remotion video project.

When both renderers genuinely coexist, bind the task to the existing composition
or output path the user named. If the target remains ambiguous, do not migrate or
rewrite both stacks on speculation.

## Local 3D source or selected renderer

For a programmable shot, separate who builds the scene from who owns the
finished edit. [Code-driven 3D shots](voxel-shots.md) covers Froxel assets,
camera variants and a local MP4 from cinematic-3d-video. Use the existing or
explicitly selected shot project for that output. When the shot feeds a film,
return it to the film's selected renderer at the agreed frame rate and duration.
An existing GLB, Three.js app or request for voxel styling alone does not choose
the final renderer. Preserve the standalone default above.

Choose a specialist source only for its actual job.

| Need | Source and delivery check |
| --- | --- |
| Render a local MP4 with a moving actor passing behind scanned furniture. | [Render a registered scan shot](engine-shots.md) |
| Prepare a Blender character shot using the original textured mesh and a simplified skinned proxy. | [Verify a transferred character in motion](blender-character-motion.md) |
| A release, fall or impact across camera cuts | [Replay one simulation](physics-shots.md) on the actor clock. |
| Camera coverage and selective rerenders | [Shot management](shot-management.md) for linked cuts and input fingerprints. |
| A native Windows C++ lens or cut study | [C++ Motion Guide](cpp-motion-guide.md) for a silent local preview. |
| Resume an interrupted UHD Cycles shot on my NVIDIA card and compare filtered previews. | [Resume a verified Cycles pass sequence](gpu-rendering.md) |
| Calibrate three fixed cameras and check a recorded marker take in an unused view. | [Calibrate fixed cameras and check an unused view](multicamera-calibration.md) |
| Diagnose a large projection error on my unused camera without adjusting the frozen take. | [Camera diagnosis](camera-diagnosis.md) |
| Keep both feet and one hand anchored to a moving platform in a sampled film take. | [Whole-body hold](full-body-contacts.md) |
| Before fitting my motion capture, identify likely swapped limbs and short tracking gaps. | [Review 3D markers before fitting contacts](motion-quality.md) |
| Test a paused Blender CPU preview with a local BlendQueue worker on Windows. | [Interrupt a local Blender preview](blendqueue.md) |
| A pair with unknown timing or camera geometry | [Prepare stereo footage](stereo-prep.md) before two-view capture. |
| A synchronized calibrated camera pair | [Multi-view proxy](multiview-capture.md) for timing with visible joints. |
| Mixed-rate face, voice and body tracks | [Performance capture](performance-capture.md) to align each reviewed source with the shot clock. |
| Both hands and arms visible on a Mixamo-rigged performer | [Short finger studies](rtm-mocap.md) for a checked interval and skin review. |
| Visible fingers on a single hand | [Hand capture](hand-capture.md) for a separate gesture proxy. |
| A recorded expression or blink | [Face capture](face-capture.md) for selected, unused shape keys. |
| German speech needing subtitles or timed highlights | [Local word captions](captions.md) for a draft, reviewed sidecars and proof. |
| A checked German transcript and isolated voice | [Forced alignment](forced-alignment.md) for audio-derived phone timing. |
| A character delivers dialogue | [Facial animation](facial-animation.md) for a timed mouth track. Verify the rig, mouth closure, pauses and final audio. |
| A costume grade, light-group change or depth haze on a locked Blender take | [Recompose cached passes](composite-passes.md) and check mask boundaries. |
| Weather, cloth or suspicious frame changes in an authored shot | Keep the renderer and use [cinematic effects](cinematic-effects.md). For RGB interchange use [color management](color-management.md). |
| A slipping baked humanoid or known hand or foot targets | Use [motion cleanup](motion-cleanup.md) for a UAL clip or [contact refinement](contact-refinement.md) for timed markers. |
| A timed parallax shot from a painting or photograph | [Environment shots](environment-shots.md) for registered layers, camera limits and relighting. |
| A flythrough of a procedural landscape | [Environment shots](environment-shots.md) for the scene handoff, clearance and temporal checks. |
| A frontal gesture from a fixed camera with planted feet | [OpenCV pose capture](motion-capture.md) for timing on a Blender proxy. Review visibility and contact before retargeting. |
| A procedural Three.js action or two actors passing a prop for a fixed take | [Bake character performance](character-performance.md), replay at exact output times and inspect the encoded contact frames. |
| A skinned actor walking, stopping or handling a prop | [Blender](blender-character-motion.md) for evaluated feet and grip, then review the rendered action. |
| An ordered block build or an existing BlockReel story | [BlockReel](blockreel.md) for a local storyboard and generated placement audio. Check the actual WebGL backend. |
| A Godot scene, explicit Unity Recorder take or captured Three.js environment | [Engine and scan shots](engine-shots.md) for Movie Maker, optional Unity or Spark. Verify the take in its receiving edit. |
| An Unreal scene or an explicit Unreal cinematic | [Unreal](unreal-shot.md) for Sequencer and Movie Render Queue. Check the bound editor, output frames and encode. |

These are optional local tools. Keep existing Froxel work editable there.
Do not install an engine, change a project or add a server to global client
settings just to compare renderers.

## HyperFrames lane

HyperFrames is a web-native authored-video backend. Current upstream provides an
HTML/CSS/media composition model, seekable deterministic animation, preview and
render tooling, and a component registry. Use current upstream documentation or
source for exact CLI/API behavior when implementing against it.

Agent Hub does not vendor HyperFrames skills or registry content. Use the
existing project's renderer version. For a new standalone film, check the
selected release's Node, browser and FFmpeg requirements before rendering.
A [reviewed local MP4 comparison](../UPSTREAM.md#hyperframes-renderer-contract-refresh-2026-12-15)
covers 0.10.46; it does not qualify existing-project upgrades or cloud execution.

## Remotion lane

Remotion is the natural lane for an existing Remotion project and for systems
where React compositions, player/editor behavior, batch rendering, or Remotion
application architecture are already material.

Remotion has its own maintained Agent Skills and current documentation. Reuse
those sources when available rather than copying them into Agent Hub.

### Licensing boundary

Remotion uses a special licence whose eligibility can depend on the legal entity
and intended use. Before relying on a free-use assumption for material commercial
execution, check the current official Remotion licence. Do not freeze employee
thresholds, pricing, or other changeable terms into implementation logic.

The licence check is not permission to derail unrelated video planning. It
becomes blocking only when the intended execution actually depends on Remotion
eligibility.

## Migration requests

A renderer migration is a separate migration task, not an incidental production
choice.

When migration is explicit:

- preserve observable video behavior and approved design intent;
- inventory renderer-specific features before promising parity;
- use current upstream migration/source guidance;
- verify representative frames and timing against the source artifact;
- report unsupported or intentionally changed behavior explicitly.

## Current upstream snapshots used for this reference

The provenance file records reviewed snapshots. Those pins establish what was
reviewed, not a permanent claim that latest upstream behavior matches them.
