/** Authored camera rails. Room coverage belongs to the whole swept view, not only its endpoints. */
const xyz = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);

export function partitionRails(partition) {
  const views = new Map(partition.views.map(view => [view.id, view]));
  const packages = new Set(partition.packages.map(row => row.id));
  const map = new Map(), routeViews = [];
  if (partition.rails !== undefined && !Array.isArray(partition.rails)) throw Error("Invalid camera rails");
  let routeIndex=0;
  for (const rail of partition.rails ?? []) {
    const from = views.get(rail.from), to = views.get(rail.to);
    let id;
    do { id = "rail-internal-" + routeIndex++; } while (views.has(id));
    if (!from || !to || from === to || from.camera.type !== to.camera.type ||
        from.camera.aspect !== to.camera.aspect ||
        !Number.isFinite(rail.ms) || rail.ms < 150 || rail.ms > 20_000 ||
        !Array.isArray(rail.coverage) || rail.coverage.some(key => !packages.has(key)) ||
        !Array.isArray(rail.waypoints) || rail.waypoints.length > 32 ||
        !rail.waypoints.every(p => xyz(p.position) && (p.target === undefined ||
          (xyz(p.target) && p.position.some((value, i) => value !== p.target[i]))))) {
      throw Error("Invalid authored camera rail");
    }
    const route = { ...rail, id, forward: true };
    const key = (a,b) => a + "/" + b;
    if (map.has(key(rail.from,rail.to))) throw Error("Duplicate authored camera rail");
    map.set(key(rail.from,rail.to),route);
    if (rail.reversible !== false) {
      if (map.has(key(rail.to,rail.from))) throw Error("Duplicate authored camera rail");
      map.set(key(rail.to,rail.from),{ ...route, forward: false });
    }
    routeViews.push({ id, label: id, camera: from.camera, prefetch: [],
      required: [...new Set([...from.required,...to.required,...rail.coverage])] });
  }
  return { routeViews, between:(a,b) => map.get(a+"/"+b) };
}

/** Catmull-Rom position with arc-length pacing, quaternion orientation and continuous framing. */
export function createRailMotion(THREE, from, to, {waypoints, forward}) {
  const position = p => new THREE.Vector3().fromArray(p);
  const routeStart = forward ? from : to, routeEnd = forward ? to : from;
  const keys = [routeStart.position.clone(), ...waypoints.map(p=>position(p.position)), routeEnd.position.clone()];
  const spline = new THREE.CatmullRomCurve3(keys,false,"centripetal");
  spline.arcLengthDivisions = 160 + 80*waypoints.length;
  const length = spline.getLength();
  const orientations = [{t:0,q:routeStart.quaternion.clone()}];
  for (const [index,point] of waypoints.entries()) {
    if (!point.target) continue;
    const c=routeStart.clone();
    c.position.copy(keys[index+1]);
    c.lookAt(position(point.target));
    // Arc-length fractions of authored knots, matching getPointAt's parameter mapping.
    const lengths=spline.getLengths();
    const raw=(index+1)/(keys.length-1)*(lengths.length-1), i=Math.floor(raw);
    const travelled=THREE.MathUtils.lerp(lengths[i],lengths[i+1]??lengths[i],raw-i);
    const t=length>1e-8?travelled/length:(index+1)/(keys.length-1);
    if(t>orientations.at(-1).t&&t<1)orientations.push({t,q:c.quaternion.clone()});
  }
  orientations.push({t:1,q:routeEnd.quaternion.clone()});
  return (camera,fraction)=>{
    const progress=THREE.MathUtils.clamp(fraction,0,1);
    const eased=progress*progress*(3-2*progress);
    const t=forward?eased:1-eased;
    if (length>1e-8) spline.getPointAt(t,camera.position);
    else camera.position.copy(routeStart.position);
    const next=orientations.findIndex((key,i)=>i>0&&key.t>=t);
    const a=orientations[next-1], b=orientations[next];
    const blend=b.t>a.t?THREE.MathUtils.clamp((t-a.t)/(b.t-a.t),0,1):1;
    camera.quaternion.slerpQuaternions(a.q,b.q,blend);
    if (camera.isPerspectiveCamera) camera.fov=THREE.MathUtils.lerp(routeStart.fov,routeEnd.fov,t);
    else for(const key of ["left","right","top","bottom"]) camera[key]=THREE.MathUtils.lerp(routeStart[key],routeEnd[key],t);
    camera.near=THREE.MathUtils.lerp(routeStart.near,routeEnd.near,t);
    camera.far=THREE.MathUtils.lerp(routeStart.far,routeEnd.far,t);
    camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  };
}
