export function sampleSkeleton(THREE, scene, clip, root, times) {
  const bones = new Map();
  scene.traverse(node => {
    if (!node.isBone) return;
    if (!node.name || bones.has(node.name)) throw Error('Expected unique bone names');
    bones.set(node.name, node);
  });
  if (!bones.has(root) || times.length < 2 || times[0] !== 0 ||
      Math.abs(times.at(-1) - clip.duration) > 1e-5) throw Error('Check root and clip range');
  const mixer = new THREE.AnimationMixer(scene);
  const action = mixer.clipAction(clip);
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  return times.map((t, i) => {
    if (!Number.isFinite(t) || (i && t <= times[i-1])) throw Error('Check sample times');
    mixer.setTime(t);
    scene.updateMatrixWorld(true);
    const points = Object.create(null), rotations = Object.create(null);
    for (const [name, bone] of bones) {
      const axes = new THREE.Matrix3().setFromMatrix4(bone.matrixWorld);
      const gram = axes.clone().transpose().multiply(axes);
      if (axes.determinant() <= 0 || gram.elements.some((x,j) =>
          !Number.isFinite(x) || Math.abs(x - Number(j % 4 === 0)) > .0002)) {
        throw Error('Expected unscaled right-handed bone frames');
      }
      points[name] = bone.getWorldPosition(new THREE.Vector3()).toArray();
      rotations[name] = bone.getWorldQuaternion(new THREE.Quaternion()).toArray();
    }
    return {t, root: points[root], points, rotations, stance: []};
  });
}
