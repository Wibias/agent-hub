# video-production upstreams

`video-production` is an Agent Hub orchestration layer. It owns discovery,
renderer selection, cross-renderer production boundaries, progressive loading,
and completion policy. Upstream projects provide renderer contracts and production
craft guidance.

| Source | Reviewed snapshot | Local role | Licence / provenance |
|---|---|---|---|
| `heygen-com/hyperframes` | `3ca1005a81e76565a69d5874371c857321b66d59` reviewed 2026-10-28 | Default backend model for new standalone authored films when no renderer is selected; deterministic HTML/media/timeline rendering concepts | Apache-2.0 |
| `remotion-dev/remotion` | `4725fadc9d4bab2779af5846554b18adff1613c6` reviewed 2026-10-28 | Existing Remotion projects; React/video application, editor/player, and batch-render architecture; maintained upstream Agent Skills | special Remotion licence; do not vendor; verify current official terms when material |
| `Vincentwei1021/video-shotcraft` | `c358f0c84e17d731fd4b16a96b4389675c8dc4bd` reviewed 2026-12-05 | Product inspection, real-screen capture discipline, product-derived art direction, shot vocabulary, holds/rest, sound and conditional beat-sync methodology | Apache-2.0 |

## HyperFrames renderer contract refresh (2026-12-15)

Scope: [HyperFrames 0.10.46](https://github.com/heygen-com/hyperframes/releases/tag/v0.10.46), commit `3eaf9df9fe76660a16ca1715b683817d8ee8c83e`, was reviewed for the standalone local MP4 path. The earlier craft snapshot above is historical. The comparison used published npm builds `hyperframes@0.8.214` and `hyperframes@0.10.46`. The latter resolved to npm `latest` at review time. It requires Node 22.19 or newer; the test ran with Node 24.22.1. No renderer is installed, vendored, or globally pinned by Agent Hub.

The unchanged synthetic fixture had twelve local video clips and cuts, on-screen shot labels, a GSAP opacity animation and one audio track. Each version rendered with two workers, software screenshot capture, PNG frame extraction and standard H.264 MP4 settings. The Windows comparison used the same Chrome Headless Shell 152.0.7977.30 and FFmpeg tools.

| Evidence | 0.8.214 | 0.10.46 |
| --- | --- | --- |
| Output | 640 × 384, 24 fps, 288 H.264 frames, 12.000 s, AAC | Same |
| Comparable elapsed time | 14.94 s | 17.01 s |
| Decoded audio | 563 decoded blocks | Identical decoded block hashes |
| Encoded repeat within each version | Same file hash | Same file hash |

Visual review covered the first, midpoint and last frame of each shot. The shot labels and media stayed in order at the cuts with no blank frame in the inspected set. Across versions the video was **not** pixel-identical (decoded-frame SSIM 0.9768); do not promise a byte- or image-identical replacement for a locked project. Lint reported no error and one density warning on the deliberately concentrated fixture. The newer renderer also logged a non-blocking HTTP 404; the failed resource wasn't identified, and the sample output still passed the stated checks.

The release contains changes for off-screen decoders and `ffprobe` concurrency. The fixture establishes basic local render continuity, not those changes' benefit on a large timeline. It did not measure RAM use or establish a representative speedup. Local authoring guidance stays version-aware; cloud upload, Studio, other formats and existing-project migration were not reviewed. Keep the existing renderer choice and acceptance procedure.

## Deliberate non-adoptions

- No renderer source tree or upstream Agent Skill catalog is copied into Agent Hub.
- HyperFrames' renderer-specific design files do not become a second Agent Hub
  design source of truth. Project-native design authority and
  `design-with-ai`'s durable design contract remain authoritative.
- Remotion package APIs, licence thresholds, pricing, cloud limits, and other
  drift-prone facts are not frozen into this skill.
- video-shotcraft's large demo, media, and shot-asset corpus is not vendored.
  Named shot implementation details are read from current upstream when needed.
- UI/component motion remains under `design-with-ai/motion-build`.

## Refresh policy

An upstream refresh is normally `EXTEND`, not a reason to create new top-level
HyperFrames, Remotion, or shotcraft discovery owners. Promote a new discovery
surface only when it owns a genuinely different user problem rather than a new
renderer command or upstream sub-skill.

When refreshing:

1. compare the current upstream contract against the reviewed pin;
2. classify the delta against existing `video-production` ownership;
3. preserve explicit renderer choice, existing-stack authority, design-contract
   authority, privacy rules, and verification semantics;
4. update this provenance file with the newly reviewed immutable commit.

## Local voxel shot toolchain

Reviewed 2026-12-20 for an optional source-shot path, subject to
[renderer selection](references/renderer-selection.md). No additional skill,
bridge or account is required. Provision only with separate installation
authority. Use the same trusted host root as the local design tools, either
an absolute `AGENTHUB_DESIGN_TOOLS` or `AgentHub/design-tools` under the user's
local app data. Keep runtime files outside the skill catalog.

- [Froxel v0.8.1](https://github.com/theromis/Froxel/releases/tag/v0.8.1).
  Windows x64 archive `froxel-0.8.1-windows-x64.zip` SHA-256
  `89c3ae2c56f9c5a163a1783ef0fc580897cf68f03da4e3436d353370f7fac7b9`.
  Place the executable at `froxel/froxel.exe`, preserving adjacent DLLs,
  license and OIDN/oneTBB notices.
- [cinematic-3d-video source](https://github.com/cumalibilgic/cinematic-3d-video/tree/0420aa7432b516206d0c2c6f98de7dc836158282).
  Pin commit `0420aa7432b516206d0c2c6f98de7dc836158282`. Preserve the layout
  under `cinematic-3d-video/` with `scripts/`, `templates/starter/`,
  `templates/smoke-test.html`, `package.json`, `LICENSE`, `docs/guide.md` and
  `references/contract.md`. This is the local Three.js starter and renderer
  subset. Do not register upstream skill files or assume other templates exist.

Both projects declare MIT. Keep the starter Three.js and font notices.
Check assets, audio, browser and FFmpeg build terms independently. No hosted
generation, external asset pack or model weights are part of this route.
On upgrade, repeat the [actor, camera and decode checks](references/voxel-shots.md)
with the same inputs. Verify the actual browser sandbox flags, server binding,
duration, clip names and GLB skin across the saved .vox round trip.

## Procedural Blender motion

Reviewed [v1.6.1](https://github.com/remi-kailli/blender-procedural-animation-skill/tree/180d3234fb0e9407037702ca95a1ce04930f6de5)
([MIT](https://github.com/remi-kailli/blender-procedural-animation-skill/blob/180d3234fb0e9407037702ca95a1ce04930f6de5/LICENSE)).
Keep the notice and these seven scripts flat in `blender-motion/` below the
[local tool root](#local-voxel-shot-toolchain). From `skills/*/scripts/` use

- `three-d-rigging` for `humanoid_control_rig.py` and `qualify_control_rig.py`,
- `three-d-body-animation` for `gait_planner.py`, `apply_gait_rig.py` and `locomotion_probes.py`,
- `three-d-hands-contacts` for `audit_contacts.py`,
- `procedural-blender-animation` for `approval_manifest.py`.

Use Blender separately (GPL) and the system Python for the audit tools.
Check scene and prop rights separately. When changing releases, inspect
the scripts and embedded text before updating the adapter hashes. Repeat
[rig, contact and frame checks](references/blender-character-motion.md)
including a colliding rig text name, a slipping foot, a displaced grip and
a missing frame. Never register the upstream skills globally.

## BlockReel on Windows

Reviewed [v0.7.1](https://github.com/ViniciusNoetzold/mine-blockreel-skill/tree/52055242509ffd199c573afa9faeeaa4bddaac54)
([MIT](https://github.com/ViniciusNoetzold/mine-blockreel-skill/blob/52055242509ffd199c573afa9faeeaa4bddaac54/LICENSE)).
The upstream [asset notes](https://github.com/ViniciusNoetzold/mine-blockreel-skill/blob/52055242509ffd199c573afa9faeeaa4bddaac54/docs/LEGAL.md)
identify the original built-in block textures and skins as CC0. Keep
game downloads, third-party packs and speech models out of this route.

In `blockreel/` keep `core/`, `styles/`, `examples/hello-world/story.json`,
the local documentation, MIT notice, package and lock. Keep `tools/` with
`render.py`, `audio.py`, `build_timelapse.py`, `city_timelapse.py`,
`compose.py` and `score.py`. In a clean authorized staging directory
`npm ci --ignore-scripts` resolves Three.js 0.170.0. Use a private `venv/`
with Python 3.14.5, Playwright 1.66.1, NumPy 2.5.5 and Pillow 13.0.0 for
the reviewed setup. Local Chrome, FFmpeg and ffprobe are separate.
Check imported scripts, browser flags and licenses on upgrade. Retest
[software and hardware](references/blockreel.md) against the same source
and check a generated build with sound before accepting a new runtime.

## EngineWire for local shots

Reviewed [EngineWire 0.6.1-beta-c](https://github.com/ChiR24/Unreal_mcp/tree/c745adfbc1af8bcfb7dbf2d9260cb1841ab0c982)
([MIT](https://github.com/ChiR24/Unreal_mcp/blob/c745adfbc1af8bcfb7dbf2d9260cb1841ab0c982/LICENSE)).
Keep source and proxy on this same revision. In a dedicated approved
checkout use `npm ci --ignore-scripts`, `npm run build:core` and
`node scripts/fetch-ortools.mjs win64-x64` after reviewing the pinned
download and hashes. Retain the OR-Tools 9.12.4544 runtime and notices
(Apache-2.0 plus bundled component licenses). Use the core plugin only.

Place the core under `enginewire/Plugins/EngineWire`. Keep `LICENSE`,
`README.md`, `package.json` and the compiled CLI with its proxy, constants
and imported utilities under `enginewire/dist/`. Use a supported Node version
(the reviewed run used 24.22.1). No precompiled editor module, engine,
account, project, authorization token or marketplace assets ship with
this skill. When upgrading, recheck the [project-scoped launcher](references/unreal-shot.md),
the compiler and the live Movie Render Queue schema. Validate the actual
PNG sequence and MP4 for the intended Unreal minor before claiming a render.

Windows build prerequisite for the reviewed UE 5.9.0 setup. The SwarmInterface
module needs the .NET Framework SDK in addition to the bundled .NET SDK.
Use an existing supported SDK first. For the private AutoSDK layout the
local Visual Studio catalog supplied `Microsoft.Net.4.6.2.SDK` 4.6.1590.5.
Verify both published payload hashes and the Microsoft signature. Keep only
the headers and AMD64 libraries below `enginewire/AutoSDK/HostWin64/Win64/Windows Kits/NETFXSDK/4.6.2`
under `Include/um` and `Lib/um/x64`. Preserve existing SDK selections and
use a dedicated build shell. Microsoft terms apply. Do not redistribute
those files with the skill.

Local source compatibility for UE 5.9.0 with MSVC 14.44. The upstream
revision is the starting point. Record and replay these narrow changes
only against matching source in the private plugin copy.

- In `Source/EngineWire/Public/McpEGraph.h`, `FMcpEGraph` owns its
  classes via unique pointers. Explicitly delete its copy constructor
  and copy assignment, and default its move constructor and move
  assignment. This prevents MSVC from generating an invalid DLL copy.
- In `Source/EngineWire/Private/Domains/ControlActor/Placement/Coplanar/McpCoplanarPairs.cpp`,
  use `FMath::RoundToInt32` for the four `int32` fields returned by
  `KeyOf`. The double overload of `RoundToInt` returns a wider integer here.

- In `McpSystemProcessRun.cpp` rename the two local `LogPath` parameters
  and their uses to `ProcessLogPath`. In `McpSouffleLowering.cpp` rename
  the `LoadSouffle` parameter to `SourceProgram`. Both address C4459.
- In `EngineWireFabModule.cpp` use the upstream unavailable branch of the
  optional Fab adapter on UE 5.9. Its `FFabDownloadQueue` lives in a
  private engine header. This build cannot search or import through Fab.
  Leave the user's engine and marketplace configuration untouched.
- Rename the `Solver` local in `McpLagCompProbe.h` to `RigidSolver` to
  avoid shadowing the inherited member (C4458).
- Add the `Slate` and `SlateCore` link dependencies to the enabled IK
  branch of `EngineWireFullBodyIK.Build.cs`. Its widgets use both.
- In `EngineWire.Build.cs` keep `ControlRig` conditional and remove
  delay loading for that library. The modular rig uses the imported
  data symbol `FRigName::EmptyName`, which caused LNK1194 on Windows.
  Use the matching engine distribution with Control Rig available.

The [MSVC helper](scripts/enginewire-msvc.mjs) checks the complete plugin
against the pinned revision. It accepts the 4,442 upstream files alone or
with all nine reviewed Win64 OR-Tools files. The runtime is required for
the render setup. Generated top-level `Intermediate` and `Binaries` folders
are outside this source check. Verify the proxy and build outputs separately.
Run only on a private, idle copy. Keep local changes intact on mismatch.
Do not change Unreal headers or suppress compiler errors.

To reproduce the pin from a verified upstream tree, hash each file with
SHA-256, normalizing CRLF to LF only for files without NUL bytes. Map an
exact patched hash back to its original hash at that same path. Sort rows
of plugin-relative path (forward slashes), NUL, lowercase hex hash and LF
by path and hash their concatenation with SHA-256. For the integration
test set `ENGINEWIRE_TEST_PLUGIN` to an unmodified pinned plugin directory
and run `node --test tests/unreal-shot.test.mjs` from this skill directory.
The drift test edits a temporary copy only.

## Local dialogue study

Private Windows base `$HOME/AppData/Local/AgentHub/design-tools/world-3d`.
Provision only on request in new directories. No default uploads, server,
model weights or paid APIs are required for this workflow. Treat imported
Python packages, executable files and Blender projects as trusted code only.
The local profile is not a network sandbox.

- [OpenFaceFX 0.24.0](https://pypi.org/project/openfacefx/0.24.0/) under
  [MIT](https://github.com/OpenFaceFX/OpenFaceFX/blob/main/LICENSE).
  Tested with Python 3.14 x64 and NumPy 2.5.5. From the private base use
  `python -m pip install --only-binary=:all: --target face openfacefx==0.24.0 numpy==2.5.5`.
  Preserve the wheel notices. Keep third-party sample faces outside production.
- [eSpeak NG 1.52.0](https://github.com/espeak-ng/espeak-ng/releases/tag/1.52.0),
  [GPL-3.0-or-later](https://github.com/espeak-ng/espeak-ng/blob/master/README.md#license-information).
  The reviewed MSI has SHA-256 `7f673c709ea5dd579d3b5ebb98688cc575328a6ab7438d2bc405b88cedaeafb9`.
  Use an administrative extraction into an empty voice directory, preserving
  voice/eSpeak NG/espeak-ng.exe, libespeak-ng.dll and espeak-ng-data together.
  Keep it a separate CLI. Review terms before redistributing binaries or
  language data. Voice and performance rights remain separate.

## Optional local director tools

The paths below are relative to `$HOME/AppData/Local/AgentHub/design-tools/director`
on this Windows host. Pin trusted binaries and wrappers, retain notices, keep
models and cleared media outside the skill. Package provisioning uses network
access. Only load trusted local project code and media. Avoid sending recordings
or telemetry. Native executables and bundled libraries have user-level access.

- [OpenTimelineIO](https://github.com/AcademySoftwareFoundation/OpenTimelineIO),
  Apache-2.0. Private stage/env with CPython 3.13 x64 and 0.18.1.
  Use [shot management](references/shot-management.md) for installation.
- [C++ Motion Guide](https://github.com/cth9191/cpp-motion-guide/tree/59217c675c8528a8ebcd5c2c71b4d9f5f5cad00d),
  MIT. Save the [pinned source](https://codeload.github.com/cth9191/cpp-motion-guide/zip/59217c675c8528a8ebcd5c2c71b4d9f5f5cad00d)
  as cpp/source.zip. The adapter verifies its digest before extracting.
  Review upstream before repinning. Use original assets for production.
- [OpenCV Zoo](https://github.com/opencv/opencv_zoo/tree/48b10fa505aeb51fbd127fc60a5c660040e823b7/models)
  under hands. Take mp_palmdet.py and palm_detection_mediapipe_2023feb.onnx from
  [palm detection](https://huggingface.co/opencv/palm_detection_mediapipe),
  mp_handpose.py and handpose_estimation_mediapipe_2023feb.onnx from
  [hand pose](https://huggingface.co/opencv/handpose_estimation_mediapipe).
  Keep both directory licenses (Apache-2.0 including weights). Preserve exact
  bytes. Use body/env (CPython 3.14 x64, opencv-python-headless
  4.13.0.92, NumPy 2.5.3) for hand and stereo work. The separate body folder
  holds the four pinned [pose files](references/motion-capture.md).
- [MediaPipe](https://github.com/google-ai-edge/mediapipe) Apache-2.0, local
  Windows CPython 3.14 x64 venv face/env. From the skill directory use its
  interpreter with `-m pip install --only-binary=:all: --require-hashes -r references/face-win64.lock`.
  Save [float16/1](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task)
  under face as face_landmarker.task. [Model clarification](https://github.com/google-ai-edge/mediapipe-samples/issues/407)
  identifies the underlying models as Apache-2.0. Do not redistribute the
  archive without checking bundled metadata. Observe the upstream metrics notice.
- [Montreal Forced Aligner](https://github.com/MontrealCorpusTools/Montreal-Forced-Aligner)
  MIT. From align create a private prefix using
  `micromamba create --no-rc --override-channels -c conda-forge -p ./cpu python=3.12 montreal-forced-aligner=3.4.5 kaldi=5.5.1172=cpu_hc375f06_6`.
  In align retain the unmodified German MFA 3.0.0
  [acoustic german_mfa.zip](https://github.com/MontrealCorpusTools/mfa-models/releases/tag/acoustic-german_mfa-v3.0.0)
  and [dictionary german_mfa.dict](https://github.com/MontrealCorpusTools/mfa-models/releases/tag/dictionary-german_mfa-v3.0.0).
  Credit Montreal Corpus Tools and the listed authors for both, link their
  [CC BY 4.0 license](https://creativecommons.org/licenses/by/4.0/) and
  indicate changes, including vocabulary subsets. Training corpora are separate.

## Short finger studies

Use a private Windows root such as AgentHub/design-tools/bridges/rtm under
local app data. Keep [RTM-Mocap by Marvin Herbold](https://github.com/mherbold/rtm-mocap/tree/efed828f8fa89d363fce4194ba638037946cd101)
(AGPL-3.0, including its notices) in source at that exact revision. Treat
the external solver and tracking adapters as a local study. Review copyleft
obligations before distribution or network use. No upstream code is vendored.

Use an isolated Python 3.12 env directory with mediapipe 1.2.3, NumPy 2.5.5
and opencv-contrib-python 5.1.0.95. Do not upgrade the OpenCV 4 pose environment.
Preserve the resolved dependency set. [MediaPipe](https://github.com/google-ai-edge/mediapipe)
and the [Holistic task](https://huggingface.co/litert-community/MediaPipe-HolisticLandmarker)
declare Apache-2.0 separately. Stage the float16 task as holistic.task with
SHA-256 `e2dab61191e2dcd0a15f943d8e3ed1dce13c82dfa597b9dd39f562975a50c3f8`.
No sample assets ship with the skill. The real motion study extracted and
retargeted Cam3 frames 128–134 of [FreeMoCap Test Data by Jonathan Matthis](https://doi.org/10.6084/m9.figshare.24188454.v1)
([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).

## Three.js procedural character performance

The recorder uses [Three.js](https://github.com/mrdoob/three.js) 0.187.0 (MIT).
The optional two-actor test reuses the [design-with-ai runtime pins and archive checksums](../design-with-ai/UPSTREAM.md#optional-regression-character-and-world-tools).
Three Procedural Locomotion and Hackbuild IK are MIT. The separate KinemIQ v1.0 GLB archive contains the Quaternius mesh and motions under CC0 1.0.
No weights, animation files or executables ship with this route. Review the license of the chosen FFmpeg build, including libx264, before redistribution.
