# Reuse a physics take

For a physical release or collision, record one approved [simulation](../../design-with-ai/references/physics-simulation.md)
at the intended integer fps. Save the returned object and the actor's evaluated
bone tracks on the same clock, including body IDs, grip offsets, source units,
seed and dependency versions in the project. Its samples store absolute
`[x,y,z,qx,qy,qz,qw]` per body. The last sample is an exclusive boundary.

Use the same [replay helper](../../design-with-ai/scripts/physics-simulation.mjs)
for every camera. Evaluate frame `shot.start + localFrame` under an identity
root, before drawing. Never restart simulation at a cut. In Blender convert
both basis and quaternion order, with quaternion sign continuity, before keying.
Compare world contacts, release, first impact, rest and cut neighbours against
the source. Do not mix the recorder with a second active rigid-body solver.

For multiple angles list the take, rig and set as shared inputs in
[shot management](shot-management.md). Review the encoded receiving edit with
its audio. A repeatable physics hash does not verify a camera or a film.
