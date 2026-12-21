# Share a humanoid gesture between avatars

Use VRM 1.0 for each rigged character and VRMA 1.0 for the shared motion. This route was exercised with Blender 5.3.1, VRM Add-on 4.10.6, Three 0.187.0 and both Pixiv packages at 3.6.1.

Keep the editable project and metadata. Check each character's commercial,
redistribution and performance permissions independently. Review [the pinned
extension and packages](../UPSTREAM.md#animated-delivery). Work on private
copies. The add-on executes Python with your privileges. Use a disposable
profile, factory startup, offline mode, disabled autoexec and a nonzero
Python error exit code. Extract the verified extension ZIP under the isolated
BLENDER_USER_EXTENSIONS/user_default/vrm directory. In that Blender process
enable bl_ext.user_default.vrm and check its actual path before use.
Never run a generic GLB simplifier on an avatar with VRM extensions.

## Author and check in Blender

1. Start from two authorized, skinned characters in T-pose. Check the humanoid assignments on both, including the hand and every finger joint the motion uses. Inspect the exported mapping. An automatic guess on the reduced test skeleton shifted the arm chain by one joint.
2. Bind the same expression preset on both rigs. Here, `happy` drives a smile shape key at weight one. Export neutral avatars with `bpy.ops.export_scene.vrm` before posing.
3. Animate the source armature object and key the preset's `preview` on its **armature data**. Give the data a separate action with an ARMATURE slot first. In this build, shared slots could produce a valid-looking VRMA with an empty expression table.
4. Set the scene range and fps. Export once with `bpy.ops.export_scene.vrma(filepath=path, armature_object_name=rig.name)`. Check `VRMC_vrm_animation.expressions.preset.happy` and the humanoid tracks in the saved file.
5. In a clean process for each avatar, import the VRM, then call `bpy.ops.import_scene.vrma` with that rig's name and the same motion path. Compare the evaluated shape key, wrist and finger during motion and at rest.

## Replay in Three

Use `GLTFLoader` from Three's addons and register `VRMLoaderPlugin` from `@pixiv/three-vrm`. Load the VRMA separately with `VRMAnimationLoaderPlugin` from `@pixiv/three-vrm-animation`. Build a clip for each target.

```js
import * as THREE from 'three'
import { createVRMAnimationClip } from '@pixiv/three-vrm-animation'
const motion = (await motionLoader.loadAsync(url)).userData.vrmAnimations[0]
const players = avatars.map(vrm => {
  const mixer = new THREE.AnimationMixer(vrm.scene)
  const clip = createVRMAnimationClip(motion, vrm)
  const action = mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1)
  action.clampWhenFinished = true
  action.play()
  return dt => {
    mixer.update(dt)
    vrm.update(dt)
  }
})
// Each frame, pass the same delta in seconds to every player before rendering.
```

Check normalized motion against the source, then compare each avatar's actual wrist and finger positions with its own Blender import. Different limb lengths should change the reach. For a look-at track add VRMLookAtQuaternionProxy to the avatar before creating its clip. Release mixers and owned GPU assets on teardown. For expression proof, hold the pose and compare pixels with the morph on and off.

The tested gesture covers one index chain, wrist, arms, head and smile on segmented mannequins. Validate additional fingers, contacts, locomotion, facial presets, secondary motion and body deformation separately for the intended assets.
