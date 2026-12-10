// Optional camera-only draw reduction for deliberately redundant, inert assets.
// Never tag an interactive object, a pick blocker, a renderer-dependent effect, or a
// shadow caster as an inert detail. The helper owns visibility on the tagged meshes
// only while attached. Rebuild it after changing scene topology or authoring markers.
const renderHooks = ["onBeforeRender", "onAfterRender", "onBeforeShadow", "onAfterShadow"];
const visibilityKeys = new Set([
  "name", "dwa_visibility_inert", "dwa_lod_level", "dwa_occludee", "dwa_occluder",
  "dwa_role", "dwa_cast_shadow", "dwa_receive_shadow", "dwa_zone", "dwa_lightmap", "dwa_occluder_oriented", "dwa_occluder_dynamic",
]);

function ancestors(object, root) {
  const chain = [];
  for (let it = object; it; it = it.parent) {
    chain.push(it);
    if (it === root) return chain;
  }
  return [];
}

const exported = new WeakMap();

function inertBranch(chain, animated) {
  return chain.length > 0 && chain.every(object => {
    const data = object.userData;
    return !animated.has(object) && data.dwa_role !== "dynamic" && !data.dwa_live &&
      !data.dwa_id && !data.dwa_interact && !data.dwa_semantic && !data.dwa_pick &&
      !data.dwa_pick_blocker;
  });
}

function ordinaryMesh(THREE, mesh) {
  const geo = mesh.geometry;
  return Object.getPrototypeOf(mesh) === THREE.Mesh.prototype && !mesh.children.length &&
    mesh.raycast === THREE.Mesh.prototype.raycast &&
    renderHooks.every(key => mesh[key] === THREE.Mesh.prototype[key]) &&
    geo?.isBufferGeometry && geo.attributes.position?.itemSize === 3 &&
    !Object.keys(geo.morphAttributes).length &&
    !mesh.customDepthMaterial && !mesh.customDistanceMaterial;
}

import { transferPreservesOpaque } from "./lighting.mjs";

function opaque(THREE, mesh) {
  const m = mesh.material;
  return !Array.isArray(m) && (m?.isMeshStandardMaterial || m?.isMeshBasicMaterial) &&
    m.visible && m.colorWrite && m.depthTest && m.depthWrite && m.depthFunc === THREE.LessEqualDepth &&
    (m.side === THREE.FrontSide || m.side === THREE.DoubleSide) && m.blending === THREE.NormalBlending && m.opacity === 1 &&
    !m.transparent && !m.alphaHash && !m.alphaTest && !m.alphaMap && !m.alphaToCoverage &&
    !m.transmission && !m.wireframe && !m.polygonOffset && !m.stencilWrite &&
    !m.clippingPlanes?.length && !m.displacementMap &&
    transferPreservesOpaque(THREE,m);
}

function corners(THREE, box) {
  return Array.from({ length: 8 }, (_, i) => new THREE.Vector3(
    i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z,
  ));
}

function localBounds(THREE, geo) {
  const pos = geo.attributes.position;
  if (!pos.count) return null;
  const box = new THREE.Box3();
  const point = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    point.fromBufferAttribute(pos, i);
    if (![point.x, point.y, point.z].every(Number.isFinite)) return null;
    box.expandByPoint(point);
  }
  return box;
}

// Establish actual filled faces, not a hollow mesh's misleading bounding box.
// Accept indexed or non-indexed cuboids (including glTF BufferGeometry), 2
// outward triangles per face, with a complementary shared diagonal.
function verifiedBox(THREE, geo, box) {
  const pos = geo.attributes.position, index = geo.index;
  const count = index?.count ?? pos.count;
  if (count !== 36 || geo.drawRange.start !== 0 || geo.drawRange.count < count ||
      box.max.x <= box.min.x || box.max.y <= box.min.y || box.max.z <= box.min.z) return false;
  const vertices = corners(THREE, box);
  const cornersByVertex = Array.from({ length: pos.count }, (_, i) =>
    vertices.findIndex(p => p.x === pos.getX(i) && p.y === pos.getY(i) && p.z === pos.getZ(i)));
  if (cornersByVertex.includes(-1)) return false;
  const faces = Array.from({ length: 6 }, () => []);
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < count; i += 3) {
    const tri = [i, i + 1, i + 2].map(j => cornersByVertex[index ? index.getX(j) : j]);
    if (tri.some(v => !Number.isInteger(v)) || new Set(tri).size !== 3) return false;
    const axis = [1, 2, 4].find(bit => tri.every(v => (v & bit) === (tri[0] & bit)));
    if (!axis) return false;
    const d = Math.log2(axis), high = Boolean(tri[0] & axis);
    a.subVectors(vertices[tri[1]], vertices[tri[0]]);
    b.subVectors(vertices[tri[2]], vertices[tri[0]]);
    if ((high ? 1 : -1) * a.cross(b).getComponent(d) <= 0) return false;
    const missing = vertices.findIndex((_, v) => Boolean(v & axis) === high && !tri.includes(v));
    faces[2 * d + Number(high)].push(missing);
  }
  return faces.every((face, i) => face.length === 2 && (face[0] ^ face[1]) === (7 ^ (1 << (i >> 1))));
}

function axisAligned(matrix) {
  const e = matrix.elements;
  if (!e.every(Number.isFinite) || !(matrix.determinant() > 0)) return false;
  const used = new Set();
  for (const offset of [0, 4, 8]) {
    const coordinates = e.slice(offset, offset + 3).map(Math.abs);
    const max = Math.max(...coordinates), axis = coordinates.indexOf(max);
    if (max < 1e-8 || used.has(axis) ||
        coordinates.some((v, i) => i !== axis && v > max * 1e-9)) return false;
    used.add(axis);
  }
  return true;
}

function rigidAffine(THREE, matrix) {
  const e=matrix.elements;
  if (!e.every(Number.isFinite) || !(matrix.determinant()>1e-18) ||
      e[3]!==0 || e[7]!==0 || e[11]!==0 || e[15]!==1) return false;
  const axes=[0,1,2].map(i=>new THREE.Vector3().setFromMatrixColumn(matrix,i));
  if(axes.some(v=>v.length()<1e-8))return false;
  axes.forEach(v=>v.normalize());
  return Math.max(Math.abs(axes[0].dot(axes[1])),Math.abs(axes[0].dot(axes[2])),
    Math.abs(axes[1].dot(axes[2])))<1e-8;
}

function visibleThroughScene(chain) {
  if(!chain.length||!chain.every(o=>o.visible))return false;
  for(let o=chain.at(-1).parent;o;o=o.parent)if(!o.visible)return false;
  return true;
}

function conservativeSphere(sample) {
  const {mesh,localPoints}=sample;
  if(!mesh.frustumCulled)return true;
  const sphere=mesh.geometry.boundingSphere;
  if(!sphere)return true; // Three derives it from this verified geometry.
  if(!Number.isFinite(sphere.radius)||sphere.radius<=0)return false;
  const epsilon=1e-9*Math.max(1,sphere.radius);
  return localPoints.every(p=>p.distanceTo(sphere.center)<=sphere.radius+epsilon);
}

function snapshot(THREE, mesh) {
  const geometry = mesh.geometry, position = geometry.attributes.position, index = geometry.index;
  const local = localBounds(THREE, geometry);
  if (!local || !mesh.matrixWorld.elements.every(Number.isFinite)) return null;
  const world = local.clone().applyMatrix4(mesh.matrixWorld);
  const positionVersion = position.version ?? position.data?.version;
  const indexVersion = index?.version;
  const drawRange = { ...geometry.drawRange };
  return {
    mesh, local, world,
    points: corners(THREE, world),
    matrix: mesh.matrixWorld.clone(),
    sameGeometry: () => mesh.geometry === geometry && geometry.attributes.position === position &&
      (position.version ?? position.data?.version) === positionVersion &&
      geometry.index === index && index?.version === indexVersion &&
      geometry.drawRange.start === drawRange.start && geometry.drawRange.count === drawRange.count,
  };
}

function projection(sample, camera, work) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let near = Infinity, far = -Infinity;
  for (const point of sample.points) {
    work.copy(point).applyMatrix4(camera.matrixWorldInverse);
    const depth = -work.z;
    // The projected corner hull only applies when vertices remain in front of near.
    if (!(depth > camera.near * (1 + 1e-6) && depth < camera.far * (1 - 1e-6))) return null;
    near = Math.min(near, depth); far = Math.max(far, depth);
    work.applyMatrix4(camera.projectionMatrix);
    if (!Number.isFinite(work.x) || !Number.isFinite(work.y)) return null;
    minX = Math.min(minX, work.x); maxX = Math.max(maxX, work.x);
    minY = Math.min(minY, work.y); maxY = Math.max(maxY, work.y);
  }
  return { minX, minY, maxX, maxY, near, far };
}

function covers(THREE, blocker, target, front, back, camera, origin, width, height, group) {
  if (!(front.far < back.near - Math.max(1e-6, back.near * 1e-6))) return false;
  const mx = 4 / width, my = 4 / height; // Refuse ambiguous silhouette/edge samples.
  if (back.minX < -1 + mx || back.maxX > 1 - mx || back.minY < -1 + my || back.maxY > 1 - my ||
      back.minX < front.minX + mx || back.maxX > front.maxX - mx ||
      back.minY < front.minY + my || back.maxY > front.maxY - my) return false;
  const localOrigin = origin.clone().applyMatrix4(blocker.inverse);
  if(blocker.local.containsPoint(localOrigin))return false;
  const direction = new THREE.Vector3(), ray = new THREE.Ray(localOrigin, direction);
  const hit = new THREE.Vector3(), projected = new THREE.Vector3(), worldRay = new THREE.Vector3();
  function enters(x,y) {
    worldRay.set(x,y,0).unproject(camera).sub(origin).normalize();
    direction.copy(worldRay).transformDirection(blocker.inverse);
    if (!ray.intersectBox(blocker.inner, hit)) return false;
    return ["x", "y", "z"].some((axis, i) => {
      const component = direction[axis];
      const face = component > 0 ? blocker.inner.min[axis] : blocker.inner.max[axis];
      return Math.abs(worldRay.dot(blocker.axes[i])) >= 0.1 &&
        Math.abs(hit[axis] - face) <= 2e-6 * (blocker.local.max[axis] - blocker.local.min[axis]);
    });
  }
  // An opaque inner convex box projects to a convex polygon (positive depths).
  // Prove the whole expanded screen rectangle at internal nodes.
  if (enters(back.minX-mx,back.minY-my) && enters(back.minX-mx,back.maxY+my) &&
      enters(back.maxX+mx,back.minY-my) && enters(back.maxX+mx,back.maxY+my))return true;
  if (group)return false;
  // At a mesh, the tightened projected hull can fit even when its rectangle
  // does not. Four dilation rays for each hull vertex preserve the pixel margin.
  for (const p of target.points) {
    projected.copy(p).project(camera);
    for (const dx of [-mx,mx])for(const dy of [-my,my])
      if(!enters(projected.x+dx,projected.y+dy))return false;
  }
  return true;
}

function partitionTargets(THREE, targets) {
  if (!targets.length)return null;
  const box=new THREE.Box3();
  for(const sample of targets)box.union(sample.world);
  if(targets.length<=2)return {members:targets,points:targets.length===2?corners(THREE,box):null};
  const bounds=box.getSize(new THREE.Vector3());
  const axis=bounds.x>=bounds.y&&bounds.x>=bounds.z?"x":bounds.y>=bounds.z?"y":"z";
  const sorted=[...targets].sort((a,b)=>(a.world.min[axis]+a.world.max[axis])-(b.world.min[axis]+b.world.max[axis]));
  const middle=Math.floor(sorted.length/2);
  return {points:corners(THREE,box),
    children:[partitionTargets(THREE,sorted.slice(0,middle)),partitionTargets(THREE,sorted.slice(middle))]};
}

/** One color-camera pass across currently mounted packages. Broad phase can
 * reject work only. Visibility is hidden solely by fresh volume proofs. */
export function createOcclusionPass(THREE,{hierarchy=true,maxProofs=1536,maxBlockers=192}={}){
  if(![maxProofs,maxBlockers].every(n=>Number.isSafeInteger(n)&&n>0))throw new RangeError("Invalid occlusion work budget");
  const origin=new THREE.Vector3(),work=new THREE.Vector3();
  const cells=12,coordinate=value=>Math.max(0,Math.min(cells-1,Math.floor((value+1)*cells/2)));
  return (camera,helpers,{width,height,safe=true,scene}={})=>{
    const stats={occluded:0,blockers:0,groupTests:0,groupProofs:0,meshTests:0,volumeTests:0,workLimited:false};
    const supplied=[...new Set(helpers)].map(helper=>exported.get(helper)).filter(entry=>entry?.active());
    for(const entry of supplied)entry.clearOcclusion();
    const roots=scene?supplied.filter(entry=>entry.attachedTo(scene)):supplied;
    if(!safe||!camera?.isPerspectiveCamera||!(camera.near>0&&camera.far>camera.near)||
      !Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0||
      !roots.some(entry=>entry.targets.length)||!roots.some(entry=>entry.blockers.length))return stats;
    camera.updateWorldMatrix(true,false);
    origin.setFromMatrixPosition(camera.matrixWorld);
    const grid=Array.from({length:cells*cells},()=>[]);
    let scannedBlockers=0;
    collect: for(const entry of roots)for(const sample of entry.blockers){
      if(++scannedBlockers>maxBlockers){stats.workLimited=true;break collect;}
      if(!entry.refreshBlocker(sample,camera))continue;
      const front=projection(sample,camera,work);
      if(!front||front.maxX< -1||front.minX>1||front.maxY< -1||front.minY>1)continue;
      stats.blockers++;
      for(let y=coordinate(front.minY);y<=coordinate(front.maxY);y++)
        for(let x=coordinate(front.minX);x<=coordinate(front.maxX);x++)
          grid[y*cells+x].push([sample,front]);
    }
    if(!stats.blockers)return stats;
    function proofAvailable(){
      if(stats.groupTests+stats.meshTests+stats.volumeTests<maxProofs)return true;
      stats.workLimited=true;return false;
    }
    function proved(target,group){
      const back=projection(target,camera,work);
      if(!back)return false;
      const bucket=grid[coordinate((back.minY+back.maxY)/2)*cells+coordinate((back.minX+back.maxX)/2)];
      for(const [sample,front] of bucket){
        if(!proofAvailable())return false;
        stats.volumeTests++;
        if(covers(THREE,sample,target,front,back,camera,origin,width,height,group))return true;
      }
      return false;
    }
    function hide(entry,sample){if(entry.hide(sample))stats.occluded++;}
    function walk(entry,node,covered=false){
      if(!covered&&!proofAvailable())return;
      if(!covered&&node.points){
        stats.groupTests++;
        if(proved(node,true)){covered=true;stats.groupProofs++;}
      }
      if(node.members){
        for(const sample of node.members){
          if(!covered&&!proofAvailable())break;
          if(!entry.valid(sample,camera,true))continue;
          if(covered)hide(entry,sample);
          else {
            stats.meshTests++;
            if(proved(sample,false))hide(entry,sample);
          }
        }
        return;
      }
      // A stale/changed member never inherits a proof: every hide validates
      // its original geometry, world snapshot, current semantic state and layer.
      for(const child of node.children)walk(entry,child,covered);
    }
    for(const entry of roots)if(entry.tree)
      walk(entry,hierarchy?entry.tree:{members:entry.targets});
    return stats;
  };
}

/**
 * Authoring: group dwa_lod=true plus dwa_visibility_inert=true; exactly two direct
 * Mesh children with numeric dwa_lod_level 0 (detailed) and 1 (proxy), initially
 * visible; optionally per-group dwa_lod_pixels. Use actual viewport pixel sizes.
 * Occlusion: dwa_occludee=true and dwa_visibility_inert=true on a static inert
 * detail; dwa_occluder=true and dwa_role="static" on a stable opaque cuboid.
 * Set dwa_occluder_oriented=true for a rigid non-axis-aligned static blocker,
 * or dwa_occluder_dynamic=true for a genuine rigid door/shutter that moves.
 * Deforming, clipped, transparent or merely bounding proxy meshes are never
 * used as solid blockers. Inert targets have no pick, semantic or shadow role.
 * A renderer using global clipping or a custom depth pipeline must disable occlusion.
 * Use independently for one render camera, and call restore() before other passes.
 * For streaming, update mounted helpers with deferOcclusion=true, then call a
 * single createOcclusionPass over those helpers in the same frame.
 */
export function createAuthoredVisibility(THREE, root, {
  lod = true, occlusion = true, pixelThreshold = 24, hysteresis = 0.2, animatedObjects = new Set(),
} = {}) {
  if (!Number.isFinite(pixelThreshold) || pixelThreshold <= 0 ||
      !Number.isFinite(hysteresis) || hysteresis < 0 || hysteresis >= 1) {
    throw new RangeError("Invalid LOD threshold/hysteresis");
  }
  root.updateWorldMatrix(true, true);
  const families = [], blockers = [], targets = [], hidden = new Set(), culled = new Set();
  const work = new THREE.Vector3();
  let active = true;
  function removable(mesh, chain) {
    return ordinaryMesh(THREE, mesh) && opaque(THREE, mesh) && inertBranch(chain, animatedObjects) &&
      !chain.some(o => o.userData.dwa_cast_shadow === true || o.userData.dwa_occluder === true) &&
      !mesh.castShadow && !mesh.userData.dwa_instance &&
      Object.keys(mesh.userData).every(key => visibilityKeys.has(key));
  }
  root.traverse(object => {
    const data = object.userData;
    const chain = ancestors(object, root);
    if (data.dwa_lod === true && data.dwa_visibility_inert === true && !object.isMesh &&
        object.children.length === 2 && inertBranch(chain, animatedObjects)) {
      const levels = [0, 1].map(level => object.children.find(child => child.userData.dwa_lod_level === level));
      const threshold = data.dwa_lod_pixels ?? pixelThreshold;
      if (Number.isFinite(threshold) && threshold > 0 && levels.every(mesh =>
        mesh?.visible && mesh.layers.mask === levels[0].layers.mask && !mesh.userData.dwa_occludee &&
        removable(mesh, ancestors(mesh, root)))) {
        const [detail, proxy] = levels.map(mesh => snapshot(THREE, mesh));
        if (detail && proxy) {
          families.push({ detail, proxy, threshold, low: false,
            extent: { points: corners(THREE, detail.world.clone().union(proxy.world)) } });
        }
      }
    }
    const dynamic=data.dwa_occluder_dynamic===true;
    const oriented=dynamic||data.dwa_occluder_oriented===true;
    if (occlusion && data.dwa_occluder===true &&
        (dynamic||data.dwa_role==="static") && (dynamic||inertBranch(chain,animatedObjects)) &&
        !data.dwa_occludee && data.dwa_lod_level===undefined && visibleThroughScene(chain) &&
        !chain.some(o=>o.userData.dwa_lod) && ordinaryMesh(THREE,object) && opaque(THREE,object) &&
        (oriented?rigidAffine(THREE,object.matrixWorld):axisAligned(object.matrixWorld))) {
      const mark=snapshot(THREE,object);
      if(mark&&verifiedBox(THREE,object.geometry,mark.local)){
        const extent=mark.local.getSize(new THREE.Vector3()).multiplyScalar(.01);
        const inner=new THREE.Box3(mark.local.min.clone().add(extent),mark.local.max.clone().sub(extent));
        const points=corners(THREE,mark.local);
        blockers.push({...mark,points,localPoints:points.map(p=>p.clone()),dynamic,oriented,inner,
          transformed:false,inverse:new THREE.Matrix4(),axes:Array.from({length:3},()=>new THREE.Vector3())});
      }
    }
    if (occlusion && data.dwa_occludee === true && data.dwa_visibility_inert === true &&
        object.visible && !chain.some(o => o.userData.dwa_lod) && removable(object, chain)) {
      const mark = snapshot(THREE, object);
      if (mark) targets.push(mark);
    }
  });
  const unhide = () => {
    for (const mesh of hidden) mesh.visible = true;
    hidden.clear();
  };
  const hide = mesh => { mesh.visible = false; hidden.add(mesh); };
  function valid(sample, camera, remove) {
    const { mesh } = sample, chain = ancestors(mesh, root);
    if(remove==="occlude"){
      const data=mesh.userData;
      if(data.dwa_visibility_inert!==true||data.dwa_occludee!==true||chain.some(o=>o.userData.dwa_lod))return false;
    }
    mesh.updateWorldMatrix(true, false);
    const baseline = sample.sameGeometry() && mesh.matrixWorld.equals(sample.matrix) &&
      visibleThroughScene(chain) && inertBranch(chain, animatedObjects) &&
      ordinaryMesh(THREE, mesh) && opaque(THREE, mesh) &&
      (!camera || mesh.layers.test(camera.layers));
    return baseline && (!remove || removable(mesh, chain));
  }
  function refreshBlocker(sample,camera){
    const {mesh,dynamic}=sample,chain=ancestors(mesh,root),data=mesh.userData;
    mesh.updateWorldMatrix(true,false);
    if(data.dwa_occluder!==true||data.dwa_occludee||data.dwa_lod_level!==undefined||
      !visibleThroughScene(chain)||chain.some(o=>o.userData.dwa_lod)||
      !mesh.layers.test(camera.layers)||!sample.sameGeometry()||
      !ordinaryMesh(THREE,mesh)||!opaque(THREE,mesh)||!conservativeSphere(sample))return false;
    const unchanged=mesh.matrixWorld.equals(sample.matrix);
    if(dynamic){
      if(data.dwa_occluder_dynamic!==true||(!unchanged&&!rigidAffine(THREE,mesh.matrixWorld)))return false;
      if(!unchanged)sample.matrix.copy(mesh.matrixWorld);
    }else if(data.dwa_role!=="static"||!inertBranch(chain,animatedObjects)||!unchanged||
      (sample.oriented&&data.dwa_occluder_oriented!==true&&!axisAligned(sample.matrix)))return false;
    if(!sample.transformed||!unchanged){
      sample.inverse.copy(sample.matrix).invert();
      sample.points.forEach((point,i)=>point.copy(sample.localPoints[i]).applyMatrix4(sample.matrix));
      sample.axes.forEach((axis,i)=>axis.setFromMatrixColumn(sample.matrix,i).normalize());
      sample.transformed=true;
    }
    return true;
  }
  const localOcclusion=createOcclusionPass(THREE);
  function clearOcclusion(){for(const mesh of culled)mesh.visible=true;culled.clear();}
  const api={
    update(camera, { width, height, deferOcclusion=false, safe=true } = {}) {
      const stats = { lodLow: 0, occluded: 0 };
      if (!active) return stats;
      unhide();
      clearOcclusion();
      const usable = camera?.isPerspectiveCamera && camera.near > 0 && camera.far > camera.near &&
        Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0;
      if(families.length&&usable)camera.updateWorldMatrix(true,false);
      for (const row of families) {
        const { detail, proxy, threshold } = row;
        if (!valid(detail, null, true) || !valid(proxy, null, true) ||
            detail.mesh.layers.mask !== proxy.mesh.layers.mask) continue;
        const bounds = usable && lod && projection(row.extent, camera, work);
        const size = bounds && Math.max((bounds.maxX - bounds.minX) * width / 2,
          (bounds.maxY - bounds.minY) * height / 2);
        row.low = Boolean(bounds && size < threshold * (1 + (row.low ? hysteresis : -hysteresis)));
        if (row.low) stats.lodLow++;
        hide(row.low ? detail.mesh : proxy.mesh);
      }
      if(!deferOcclusion&&occlusion)stats.occluded=localOcclusion(camera,[api],{width,height,safe}).occluded;
      return stats;
    },
    restore() { unhide();clearOcclusion();active=false; },
  };
  exported.set(api,{active:()=>active,blockers,targets,refreshBlocker,clearOcclusion,
    valid:(sample,camera)=>valid(sample,camera,"occlude"),
    attachedTo(scene){for(let node=root;node;node=node.parent)if(node===scene)return true;return false;},
    tree:partitionTargets(THREE,targets),hide(sample){sample.mesh.visible=false;culled.add(sample.mesh);return true;}});
  return api;
}
