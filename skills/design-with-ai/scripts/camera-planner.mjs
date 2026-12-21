import * as THREE from 'three'
import CameraControls from 'camera-controls'

CameraControls.install({ THREE })

// Produce independent candidate views. Pass a world-space box enclosing all
// poses of the subject over the shot, including attached props.
export function planViews(camera, box, margin = 1.15, angles = [0, Math.PI/4, -Math.PI/4]) {
  if (!camera.isPerspectiveCamera || camera.view?.enabled || camera.filmOffset ||
      !(camera.aspect > 0 && camera.near > 0 && camera.far > camera.near) ||
      !box.isBox3 || box.isEmpty() || !Number.isFinite(margin) || margin < 1 ||
      !angles.length || !angles.every(Number.isFinite)) throw Error('Invalid framing input')
  const centre = box.getCenter(new THREE.Vector3())
  const radius = box.getSize(new THREE.Vector3()).length() / 2
  const halfY = THREE.MathUtils.degToRad(camera.getEffectiveFOV()) / 2
  const halfX = Math.atan(Math.tan(halfY) * camera.aspect)
  const distance = Math.max(radius * margin / Math.sin(Math.min(halfX, halfY)), radius + camera.near)
  if (!(radius > 0 && distance + radius < camera.far) || !centre.toArray().every(Number.isFinite))
    throw Error('Subject outside clip budget')
  return angles.map(azimuth => ({
    eye: centre.clone().add(new THREE.Vector3().setFromSphericalCoords(distance, 1.28, azimuth)).toArray(),
    target: centre.toArray()
  }))
}

export function shotCamera(camera) {
  if (!camera.isPerspectiveCamera || camera.parent || !camera.up.equals(new THREE.Vector3(0, 1, 0))) throw Error('Use an unparented Y-up perspective camera')
  const controls = typeof DOMRect === 'undefined' ? null : new CameraControls(camera)
  function seek(a, b, t) {
    const points = [a?.eye, a?.target, b?.eye, b?.target]
    if (!Number.isFinite(t) || t < 0 || t > 1 ||
        points.some(p => !Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite)))
      throw Error('Invalid camera key')
    const values = points.flat()
    const polar = key => new THREE.Spherical().setFromVector3(
      new THREE.Vector3().fromArray(key.eye).sub(new THREE.Vector3().fromArray(key.target)))
    const start = polar(a), end = polar(b)
    if (Math.min(start.radius, end.radius) <= camera.near) throw Error('Camera too near')
    if (controls) {
      controls.lerpLookAt(...values, t, false)
      controls.update(0)
    } else {
      // Node has no DOMRect. Match the default Y-up spherical interpolation.
      const target = new THREE.Vector3().fromArray(a.target).lerp(new THREE.Vector3().fromArray(b.target), t)
      const mix = key => THREE.MathUtils.lerp(start[key], end[key], t)
      camera.position.setFromSphericalCoords(mix('radius'), mix('phi'), mix('theta')).add(target)
      camera.lookAt(target)
    }
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
  }
  return { seek, dispose: () => controls?.dispose() }
}
