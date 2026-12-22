export function restoreScatter(THREE, scene, prototype, positions) {
  if (!prototype?.isMesh || prototype.isSkinnedMesh || prototype.isInstancedMesh ||
      prototype.children.length || prototype.morphTargetInfluences?.length ||
      !Array.isArray(positions) || !positions.length) {
    throw Error('Expected one static leaf mesh and metre-space translations');
  }
  scene.updateMatrixWorld(true);
  if (!scene.getObjectById(prototype.id)) throw Error('Missing prototype');
  const local = new THREE.Matrix4().copy(scene.matrixWorld).invert().multiply(prototype.matrixWorld);
  const scatter = new THREE.InstancedMesh(prototype.geometry, prototype.material, positions.length);
  positions.forEach((point, index) => {
    if (!Array.isArray(point) || point.length !== 3 || !point.every(Number.isFinite)) {
      throw Error('Expected finite Y-up xyz');
    }
    const transform = new THREE.Matrix4().makeTranslation(...point).multiply(local);
    scatter.setMatrixAt(index, transform);
  });
  scatter.instanceMatrix.needsUpdate = true;
  scatter.computeBoundingSphere();
  prototype.removeFromParent();
  scene.add(scatter);
  return scatter;
}
