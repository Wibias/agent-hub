import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { createAuthoredVisibility, createOcclusionPass } from "./visibility.mjs";

const packagePath = process.env.THREE_PACKAGE_DIR;
if (!packagePath) throw new Error("Set THREE_PACKAGE_DIR to the installed Three.js package directory.");
const THREE = await import(pathToFileURL(resolve(packagePath, "build/three.module.js")));
const viewport = { width: 800, height: 800 };

function fixture() {
  const root = new THREE.Group(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  const material = new THREE.MeshStandardMaterial();
  function mesh({ x = 0, y = 0, z = -10, geometry = new THREE.BoxGeometry(), parent = root, data = {} } = {}) {
    const object = new THREE.Mesh(geometry, material.clone());
    object.position.set(x, y, z);
    object.userData = data;
    parent.add(object);
    return object;
  }
  function lod(parent = root) {
    const group = new THREE.Group();
    group.position.z = -10;
    group.userData = { dwa_lod: true, dwa_visibility_inert: true, dwa_lod_pixels: 40 };
    parent.add(group);
    const detail = mesh({ parent: group, z: 0, geometry: new THREE.BoxGeometry(1, 1, 1, 4, 4, 4), data: { dwa_lod_level: 0 } });
    const proxy = mesh({ parent: group, z: 0, data: { dwa_lod_level: 1 } });
    return { group, detail, proxy };
  }
  const blocker = ({ geometry = new THREE.BoxGeometry(3, 3, 0.5).toNonIndexed(), ...extra } = {}) => mesh({
    geometry, z: -5, data: { dwa_role: "static", dwa_occluder: true }, ...extra,
  });
  const detail = extra => mesh({ data: { dwa_visibility_inert: true, dwa_occludee: true }, ...extra });
  return { root, camera, mesh, lod, blocker, detail };
}

test("LOD uses projective size and a dead band and restores authored state", () => {
  const { root, camera, lod, mesh } = fixture();
  const { detail, proxy, group } = lod();
  const neverManaged = mesh();
  neverManaged.visible = false;
  const visibility = createAuthoredVisibility(THREE, root);
  const update = width => visibility.update(camera, { width, height: width });
  assert.deepEqual(update(600), { lodLow: 0, occluded: 0 });
  assert.deepEqual([detail.visible, proxy.visible], [true, false]);
  assert.equal(update(420).lodLow, 0, "approaching within the dead band retains detail");
  assert.equal(update(250).lodLow, 1);
  assert.deepEqual([detail.visible, proxy.visible], [false, true]);
  assert.equal(update(420).lodLow, 1, "withdrawing within the dead band retains proxy");
  assert.equal(update(600).lodLow, 0);
  assert.equal(update(250).lodLow, 1);
  camera.position.z = -9.5; // mixed near-plane signed depths, never choose proxy
  assert.equal(update(250).lodLow, 0);
  assert.deepEqual([detail.visible, proxy.visible], [true, false]);
  visibility.restore();
  assert.deepEqual([detail.visible, proxy.visible, neverManaged.visible], [true, true, false]);
  assert.equal(detail.parent, group);
  assert.equal(proxy.parent, group);
  assert.deepEqual(update(250), { lodLow: 0, occluded: 0 });
  assert.equal(proxy.visible, true);
});

test("LOD never switches protected families or a mixed/partial opt-in", () => {
  const { root, camera, lod } = fixture();
  const interactive = lod(), shadows = lod(), moving = lod(), untagged = lod();
  const role = new THREE.Group();
  role.userData.dwa_semantic = true;
  root.add(role);
  const semantic = lod(role);
  interactive.detail.userData.dwa_interact = true;
  shadows.proxy.castShadow = true;
  delete untagged.group.userData.dwa_visibility_inert;
  const helper = createAuthoredVisibility(THREE, root, { animatedObjects: new Set([moving.group]) });
  assert.deepEqual(helper.update(camera, { width: 200, height: 200 }), { lodLow: 0, occluded: 0 });
  for (const { detail, proxy } of [interactive, shadows, moving, untagged, semantic]) {
    assert.equal(detail.visible && proxy.visible, true);
  }
});

test("a real opaque cuboid hides only wholly covered inert targets; disabling features is independent", () => {
  const { root, camera, mesh, lod, blocker, detail } = fixture();
  const box = blocker(), hidden = detail(), partial = detail({ x: 2.85 }), closer = detail({ z: -3 });
  const normal = mesh(), shadow = detail();
  shadow.castShadow = true;
  const { detail: high, proxy } = lod();
  const helper = createAuthoredVisibility(THREE, root, { lod: false });
  assert.deepEqual(helper.update(camera, viewport), { lodLow: 0, occluded: 1 });
  assert.equal(hidden.visible, false);
  for (const safe of [box, partial, closer, normal, shadow, high]) assert.equal(safe.visible, true);
  assert.equal(proxy.visible, false);
  helper.restore();
  assert.equal(hidden.visible && proxy.visible, true);
  const noOcclusion = createAuthoredVisibility(THREE, root, { occlusion: false });
  assert.deepEqual(noOcclusion.update(camera, { width: 250, height: 250 }), { lodLow: 1, occluded: 0 });
  assert.equal(hidden.visible && box.visible, true);
  noOcclusion.restore();
});

test("moving, rotated, incomplete, clipping or transparent blockers cannot make a false hide", () => {
  const { root, camera, blocker, detail } = fixture();
  const box = blocker(), candidate = detail();
  const helper = createAuthoredVisibility(THREE, root);
  assert.equal(helper.update(camera, viewport).occluded, 1);
  box.position.x += 0.05;
  assert.equal(helper.update(camera, viewport).occluded, 0, "even a small transform change invalidates proof");
  assert.equal(candidate.visible, true);
  helper.restore();
  box.position.x -= 0.05;
  box.rotation.y = Math.PI / 7;
  assert.equal(createAuthoredVisibility(THREE, root).update(camera, viewport).occluded, 0);
  box.rotation.y = 0;
  box.material.transparent = true;
  assert.equal(createAuthoredVisibility(THREE, root).update(camera, viewport).occluded, 0);
  box.material.transparent = false;
  box.material.clippingPlanes = [new THREE.Plane()];
  assert.equal(createAuthoredVisibility(THREE, root).update(camera, viewport).occluded, 0);
  box.material.clippingPlanes = null;
  box.geometry.setDrawRange(0, 33);
  assert.equal(createAuthoredVisibility(THREE, root).update(camera, viewport).occluded, 0);
  box.geometry.setDrawRange(0, Infinity);
  box.geometry = new THREE.BoxGeometry(3, 3, 0.5);
  const index = box.geometry.index;
  for (let i = 3; i < 6; i++) index.setX(i, index.getX(i - 3)); // duplicate one triangle, leaving a gap
  assert.equal(createAuthoredVisibility(THREE, root).update(camera, viewport).occluded, 0);
  assert.equal(candidate.visible, true);
});

test("silhouette edges, near/far clipping, disabled layers and changed blockers restore targets", () => {
  const { root, camera, blocker, detail } = fixture();
  const box = blocker(), candidate = detail();
  const helper = createAuthoredVisibility(THREE, root);
  assert.equal(helper.update(camera, viewport).occluded, 1);
  box.layers.set(4);
  assert.equal(helper.update(camera, viewport).occluded, 0);
  box.layers.set(0);
  camera.near = 4.9;
  camera.updateProjectionMatrix();
  assert.equal(helper.update(camera, viewport).occluded, 0);
  camera.near = 0.1;
  camera.far = 10.1;
  camera.updateProjectionMatrix();
  assert.equal(helper.update(camera, viewport).occluded, 0);
  camera.far = 100;
  camera.updateProjectionMatrix();
  assert.equal(helper.update(new THREE.OrthographicCamera(-1, 1, 1, -1), viewport).occluded, 0);
  box.geometry.attributes.position.needsUpdate = true;
  assert.equal(helper.update(camera, viewport).occluded, 0);
  assert.equal(candidate.visible, true);
});

test("the corner of an oblique projected rectangle does not prove silhouette coverage", () => {
  const { root, camera, blocker, detail } = fixture();
  const wall = blocker({ x: 2, y: 2, geometry: new THREE.BoxGeometry(2, 2, 2) });
  const hidden = detail({ x: 3.8, y: 3.8, geometry: new THREE.BoxGeometry(0.1, 0.1, 0.1) });
  const outsideSilhouette = detail({ x: 1.9, y: 5.37, geometry: new THREE.BoxGeometry(0.1, 0.1, 0.1) });
  const helper = createAuthoredVisibility(THREE, root);
  assert.equal(helper.update(camera, viewport).occluded, 1);
  assert.equal(hidden.visible, false);
  assert.equal(outsideSilhouette.visible, true);
  assert.equal(wall.visible, true);
});

test("authored oriented cuboids are proved geometrically and rigid shutters follow current pose",()=>{
  const {root,camera,blocker,detail}=fixture();
  const wall=blocker({geometry:new THREE.BoxGeometry(3,3,.4)});
  wall.rotation.set(.16,.42,.12);
  wall.userData.dwa_occluder_oriented=true;
  const target=detail();
  const helper=createAuthoredVisibility(THREE,root);
  assert.equal(helper.update(camera,viewport).occluded,1);
  wall.rotation.y+=.1;
  assert.equal(helper.update(camera,viewport).occluded,0,"static proof cannot follow movement");
  helper.restore();
  wall.userData.dwa_role="dynamic";
  wall.userData.dwa_occluder_dynamic=true;
  const moving=createAuthoredVisibility(THREE,root,{animatedObjects:new Set([wall])});
  assert.equal(moving.update(camera,viewport).occluded,1);
  wall.position.x=2.7;
  assert.equal(moving.update(camera,viewport).occluded,0);
  assert.ok(target.visible);
  wall.position.x=0;
  assert.equal(moving.update(camera,viewport).occluded,1);
  wall.material.depthWrite=false;
  assert.equal(moving.update(camera,viewport).occluded,0);
  assert.ok(target.visible);
});

test("shared pass only uses mounted blockers and restores targets before a new camera pass",()=>{
  const {root,camera,blocker,detail}=fixture();
  const portal=new THREE.Group(), scene=new THREE.Scene();
  scene.add(root,portal);
  const target=detail();
  const wall=blocker({parent:portal});
  const first=createAuthoredVisibility(THREE,root);
  const second=createAuthoredVisibility(THREE,portal);
  const run=createOcclusionPass(THREE);
  assert.equal(first.update(camera,viewport).occluded,0);
  assert.equal(run(camera,[first,second],{...viewport,scene}).occluded,1);
  assert.equal(target.visible,false);
  portal.removeFromParent();
  assert.equal(run(camera,[first,second],{...viewport,scene}).occluded,0);
  assert.equal(target.visible,true);
  scene.add(portal);
  assert.equal(run(camera,[first,second],{...viewport,scene}).occluded,1);
  assert.equal(run(camera,[first,second],{...viewport,scene,safe:false}).occluded,0);
  assert.equal(target.visible,true);
  assert.equal(run(camera,[first,second],{...viewport,scene}).occluded,1);
  wall.geometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(300,0,0),.1);
  assert.equal(run(camera,[first,second],{...viewport,scene}).occluded,0);
  assert.equal(target.visible,true);
});

test("spatial groups amortize covered members without inheriting proofs for moved and protected leaves",()=>{
  const {root,camera,blocker,detail}=fixture();
  blocker({geometry:new THREE.BoxGeometry(4,4,.5)});
  const parent=new THREE.Group();root.add(parent);
  const members=Array.from({length:16},(_,i)=>
    detail({x:(i%4-1.5)*.24,y:(Math.floor(i/4)-1.5)*.24,z:-12,parent:i===0?parent:root,
      geometry:new THREE.BoxGeometry(.15,.15,.15)}));
  const helper=createAuthoredVisibility(THREE,root);
  const run=createOcclusionPass(THREE);
  const all=run(camera,[helper],viewport);
  assert.equal(all.occluded,16);
  assert.equal(all.groupProofs,1);
  assert.equal(all.meshTests,0);
  parent.userData.dwa_id="interactive-assembly";
  members[1].position.x+=8;
  members[2].castShadow=true;
  const subset=run(camera,[helper],viewport);
  assert.equal(subset.occluded,13);
  assert.ok(members.slice(0,3).every(m=>m.visible));
  assert.ok(members.slice(3).every(m=>!m.visible));
  members[3].userData.dwa_occludee=false;
  assert.equal(run(camera,[helper],viewport).occluded,12);
  assert.ok(members[3].visible);
  const refused=createOcclusionPass(THREE,{maxProofs:1})(camera,[helper],viewport);
  assert.equal(refused.occluded,0);
  assert.equal(refused.workLimited,true);
  assert.ok(members.every(m=>m.visible));
});

test("a slit between real occluders cannot be treated as a filled bounding box",()=>{
  const {root,camera,blocker,detail}=fixture();
  const a=blocker({x:-1.55,geometry:new THREE.BoxGeometry(3,4,.4)});
  const b=blocker({x:1.55,geometry:new THREE.BoxGeometry(3,4,.4)});
  const visible=detail({geometry:new THREE.BoxGeometry(.1,.3,.2)});
  const obscured=detail({x:2,geometry:new THREE.BoxGeometry(.1,.3,.2)});
  const helper=createAuthoredVisibility(THREE,root);
  assert.equal(helper.update(camera,viewport).occluded,1);
  assert.ok(a.visible&&b.visible&&visible.visible);
  assert.ok(!obscured.visible);
});
