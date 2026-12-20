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
