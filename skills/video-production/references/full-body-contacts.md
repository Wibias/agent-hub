# Fit simultaneous contacts on a moving support

For an offline hold use [fit_contacts.py](../scripts/fit_contacts.py) on a
reviewed, sampled skeleton. For noisy two-link markers start with
[contact refinement](contact-refinement.md). Split at cuts, gaps and changes
of contact. Preserve the source clip, support transforms and timing.

## Windows x64

Use a private working directory and an isolated Python 3.12 environment.
The Windows study used the following binary wheels.

~~~powershell
uv venv --python 3.12
uv pip install --only-binary=:all: mink==1.5.0 mujoco==4.2.0 qpsolvers==4.14.0 daqp==0.12.1 numpy==2.5.5 scipy==1.18.1
$py = ".venv/Scripts/python.exe"
& $py -IB "$video/tests/test_fit_contacts.py" -v
& $py -IB "$video/scripts/fit_contacts.py" source.json fitted.json
~~~

Set $video to the absolute skill directory. Review native packages before
installation. [Mink](https://github.com/kevinzakka/mink) and
[MuJoCo](https://github.com/google-deepmind/mujoco) use Apache-2.0,
[qpsolvers](https://github.com/qpsolvers/qpsolvers) LGPL-3.0 and
[DAQP](https://github.com/darnstrom/daqp) MIT. Keep bundled notices.
The CPU fit generates its own kinematic model from numbers. It needs no
external XML, plugins, model weights, service or GPU. Use trusted local files
on a private disk. Keep captures local and check character and clip rights.

## Prepare source.json

Start with the runnable [three-contact example](../tests/test_fit_contacts.py)
in take(). Sample a contiguous interval at integer fps (1–120, 2–36000
frames). Use metres, the same right-handed world throughout and unit XYZW
quaternions. Remove scale and shear before sampling.

- Supply bones as one parent-first map of up to 80 unique named joints.
  Begin names with a letter or underscore, then use letters, digits, dots,
  underscores or hyphens. Each entry has parent, offset (constant local XYZ)
  and limits (three symmetric XYZ hinge correction bounds in radians around
  the sampled rotation, zero locks that axis). Use null parent and zero
  offset on the first bone. Select conservative bounds within actual joint
  range over the entire interval. Optional stiffness scales the posture
  penalty from 0.1 to 10, default 1.
- Each frames item has root (world XYZ), local (every bone's local rotation,
  root rotation in world space) and targets. Each target maps a bone name to
  position and rotation in world space. Keep the same nonempty contact set.
  For each frame multiply the support pose by the held local anchor and
  the inverse bone-to-surface transform to get the target bone pose.
- Set thresholds before fitting. For example [0.002, 0.01, 2.5] caps position
  residual in metres, rotation error in radians and adjacent correction
  speed per axis in rad/s. This speed excludes the source movement.

The solver shares the correction across the tree while preserving root
translation. Exit 0 writes a fresh candidate with fps, frames (root and local)
and three peak errors in threshold order. The CLI writes a temporary file
beside the destination and publishes only a completed take to a fresh path.
On any nonzero exit stop. Never substitute a previous take. For unreachable goals,
change the source blocking or contact interval and recheck adjacent frames.

## Verify the receiving rig

Use the [Three.js adapter](../../design-with-ai/references/character-interaction.md)
or convert world axes and bone rest transforms into the receiving Blender
armature space before keying a duplicate action. Retain all unedited channels.
Review actual limits, balance, joint flips, collisions, sliding against the
moving surface and skin stretch at each frame and between samples. These
are separate from the solver residuals. Use the existing renderer and
[verify the encoded take](verification.md).

Windows study on the [CC0 traversal fixture](../../design-with-ai/references/character-traversal.md)
used its original proportions and a variant with legs 12% longer and arms
9% shorter. Both 60-frame, 30 Hz takes held both feet and the left hand during
a platform translation. Each used 0.19 rad correction bounds and thigh
stiffness 2. The injected displacement peaked at 25.17 mm. Three.js playback
gave at most 0.88 mm foot error, 0.09 mm hand error, 1.22 mm/s sole slip
and 0.99 mm penetration. The largest relative change of an edge longer
than 5 mm was 24.4% against a 25% trial limit. An unreachable grip failed.
This is a synthetic hold. Walking, finger wrapping and dynamic balance
require separate tests.
