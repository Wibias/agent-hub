# Camera-projected 2.5D scenes from a still

Use when an approved still (a painting, photograph or generated frame) must
become a parallax scene with occlusion and relighting: foreground subjects on
their own surfaces, a camera move, and materials that react to light. For
modelled assets use [Blender and glTF](blender-gltf.md); for camera choice on a
modelled subject use [camera composition](camera-composition.md).

For interactive use, bound the camera by the player's actual pan range.
For an authored shot, hand the registered layers, projection and tested
camera limits to video-production, even if the request stops at a Blender take.

Start from the approved composition at the delivery aspect ratio and decide the
largest camera move first. That move determines which hidden background needs
painting, which silhouettes need separate surfaces, and whether a second angle
is needed at all.

## Registered passes

Produce every pass from the same original still, at the same crop, lens and
scale. Any depth or normal estimator, renderer or hand painting can supply them;
record which passes were generated and which were authored.

| Pass | Requirement | Use |
| --- | --- | --- |
| Depth | Same silhouettes and horizon; a documented encoding and polarity | Decode to distance and calibrate near and far |
| Normals | Every edge preserved; a documented axis convention | Light across cloth, armour and masonry |
| Object IDs | One flat colour per subject; gaps between thin parts stay open | Masks, refined against the source |
| Roughness and metal | Authored per material | Highlights on wet ground, paint, metal, fabric |

- Check registration at a few demanding spots (a thin spoke, an eye or visor, a
  distant roofline) and fix crop or perspective drift before cutting layers.
- Decode packed or colour-coded depth with its own decoder at native size
  before resizing; converting it to luminance discards distance. Calibrate the
  predicted scale against the plate before treating it as a measurement.
- Confirm the normal convention: a camera-facing flat patch is about
  (128, 128, 255), and a light swept across a known bevel moves the right way.
  Flip a channel once if the source convention differs.
- Sample object IDs with nearest filtering and keep soft coverage in a separate
  mask from the binary labels. Load colour as sRGB and data maps as non-colour.

## Build the stage

1. Inpaint a clean background behind each foreground and middle-distance object,
   out to the largest expected disocclusion.
2. Put each independently occluding object on its own projected surface. Matte
   it, and extend its colour and depth into the transparent border so the
   contour stays clean.
3. Split ground, facades and skyline wherever depth jumps. Set relative
   distances from horizon, feet and contact lines; let normals add finer relief.
4. Project all layers from one reference camera. Interpolate depth in
   reciprocal distance, add mesh density around thin shapes, and drop faces that
   span a larger depth jump than a set threshold.
5. Review the silhouettes in clay before adding light and motion.

## The camera move

Choose an anchor such as the nearest face and limit its screen travel with
camera shift or a small compensated orbit, while deeper layers move more.
Measure pixel drift and inspect disoccluded edges at both extremes of the move.
A reverse shot needs its own registered stage, not a wider orbit.

Source lineage: MengTo/skills (MIT) `3d/project-depth-mapped-layers` at
`b94a46da91b50358f961db38ad27c37ac10beb69`, adapted as tool-neutral methods; no
builder script, prompts or images copied.
