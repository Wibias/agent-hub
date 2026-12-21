# Frame a 3D subject

Use [camera-planner.mjs](../scripts/camera-planner.mjs) with the project's
Three.js and [camera-controls](https://github.com/yomotsu/camera-controls)
(MIT, Windows study 3.1.2 with Three r187). Bundle locally and pin dependencies.
The planner owns no event listeners or product input. Use a detached Y-up
perspective camera, no lens shift, with the destination aspect and clip planes.

~~~js
const bounds = new THREE.Box3()
for (const frame of reviewedFrames) {
  applyPose(frame)
  subject.updateWorldMatrix(true, true)
  bounds.union(new THREE.Box3().setFromObject(subject, true))
}
const choices = planViews(camera, bounds, 1.12, [0, .55, -.55])
const control = shotCamera(camera)
try { control.seek(choices[0], choices[1], .5) } finally { control.dispose() }
~~~

Import both functions from the staged helper. Supply all poses that can change
the silhouette, including held props and deformed bounds. A bounding sphere
gives safe starting distances, not a composition verdict. Score candidates by
visible face and hands, screen-space size, available look room and overlap with
controls. Reject occluded paths and sweep near-plane corners against the actual
room. Recompute on resize. Keep the selected object recognizable and preserve
keyboard focus. For reduced motion cut directly to the chosen view.

The browser uses camera-controls with damping disabled for absolute seeks.
Node without DOMRect uses equivalent Three spherical interpolation. Keep both
ends away from the poles and split paths across the azimuth seam. Verify the
same pose after seeking backwards. An edited camera sequence belongs in
video-production.
