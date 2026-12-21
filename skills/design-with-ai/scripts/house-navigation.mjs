import { DEFAULT_QUERY_FILTER, findPath, FindPathResultFlags } from 'navcat';
import { generateSoloNavMesh } from 'navcat/blocks';
import { getPositionsAndIndices } from 'navcat/three';
import { BoxGeometry, CylinderGeometry, Mesh } from 'three';

export const agentRadius = 0.18;
export const agentHeight = 1.65;
export const queryExtent = [0.26, 0.24, 0.26];

function splitWall([u0, u1, v0, v1, w0, w1], openings) {
  const thinU = u1 - u0 <= v1 - v0;
  const [a0, a1] = thinU ? [v0, v1] : [u0, u1];
  const holes = openings.map(box => thinU ? box.slice(2) : [box[0], box[1], box[4], box[5]]);
  const cuts = (min, max, coordinates) =>
    [...new Set([min, max, ...coordinates.filter(value => value > min && value < max)])]
      .sort((a, b) => a - b);
  const widths = cuts(a0, a1, holes.flatMap(hole => hole.slice(0, 2)));
  const heights = cuts(w0, w1, holes.flatMap(hole => hole.slice(2)));
  const boxes = [];
  for (let i = 1; i < widths.length; i++) {
    for (let j = 1; j < heights.length; j++) {
      const [left, right] = widths.slice(i - 1, i + 1);
      const [bottom, top] = heights.slice(j - 1, j + 1);
      const x = (left + right) / 2;
      const y = (bottom + top) / 2;
      if (holes.some(([a, b, low, high]) => a < x && x < b && low < y && y < high)) continue;
      boxes.push(thinU ? [u0, u1, left, right, bottom, top] : [left, right, v0, v1, bottom, top]);
    }
  }
  return boxes;
}

function boxMesh([u0, u1, v0, v1, w0, w1]) {
  const mesh = new Mesh(new BoxGeometry(u1 - u0, w1 - w0, v1 - v0));
  mesh.position.set((u1 + u0) / 2, (w1 + w0) / 2, (v1 + v0) / 2);
  return mesh;
}

export function approach(layout) {
  const { passport, plan } = layout;
  const [, , front] = plan.razmery.korpus;
  const door = plan.proemy.find(opening => opening.storona === 'ul' && opening.vid === 'dver_vhod');
  if (!door) throw new Error('Layout has no front doorway');
  const [u0, u1] = passport.parametry.s < 0
    ? [passport.sled[0] - door.a1, passport.sled[0] - door.a0] : [door.a0, door.a1];
  const center = (u0 + u1) / 2;
  return {
    front, center,
    start: [center, 0, front - 3.2],
    end: [center, door.w0, front + 1.05],
    doorBox: [u0, u1, front - 0.06, front + 0.5, door.w0 - 0.015, door.w1],
  };
}

/** Convert the reflected detail stream (u,v,w) to GLB world axes (x,y,z) = (u,w,v). */
export function collisionProxies(layout, { closeFront = false } = {}) {
  const { details, passport, plan } = layout;
  const [width, depth] = passport.sled;
  const { start, doorBox } = approach(layout);
  const ground = [-3, width + 3, Math.min(-3, start[2] - 1), depth + 3, -0.15, 0];
  const boxes = [ground];
  const cylinders = [];
  for (const detail of details) {
    const { g: group, t: type, b: bounds, vyr: openings } = detail;
    if (group === 'krysha' || group === 'melochi') continue;
    if (type === 'stena') boxes.push(...splitWall(bounds, openings));
    if (type === 'kor') boxes.push(bounds);
    if (type === 'cil' && group === 'mebel') {
      cylinders.push({ center: [detail.c[0], detail.w0 + detail.h / 2, detail.c[1]],
        height: detail.h, radius: detail.r, topRadius: detail.r2 ?? detail.r });
    }
  }
  for (const [u, v, w, scale] of plan.derevya ?? []) {
    cylinders.push({ center: [u, w + 1.2 * scale, v], height: 2.4 * scale,
      radius: 0.13 * scale, topRadius: 0.09 * scale });
  }
  if (closeFront) boxes.push(doorBox);
  return { boxes, cylinders };
}

export function buildHouseNavMesh(proxies, { radius = agentRadius, height = agentHeight } = {}) {
  const meshes = proxies.boxes.map(boxMesh);
  for (const { center, height, radius, topRadius } of proxies.cylinders) {
    const mesh = new Mesh(new CylinderGeometry(topRadius, radius, height, 8));
    mesh.position.fromArray(center);
    meshes.push(mesh);
  }
  for (const mesh of meshes) mesh.updateMatrixWorld(true);
  const [positions, indices] = getPositionsAndIndices(meshes);
  for (const mesh of meshes) mesh.geometry.dispose();
  const cellSize = 0.075;
  const cellHeight = 0.025;
  const climb = 0.30;
  return generateSoloNavMesh({ positions, indices }, {
    cellSize, cellHeight,
    walkableRadiusWorld: radius, walkableRadiusVoxels: Math.ceil(radius / cellSize),
    walkableClimbWorld: climb, walkableClimbVoxels: Math.floor(climb / cellHeight + 1e-8),
    walkableHeightWorld: height, walkableHeightVoxels: Math.ceil(height / cellHeight),
    walkableSlopeAngleDegrees: 38,
    borderSize: 0, minRegionArea: 6, mergeRegionArea: 12,
    maxSimplificationError: 1.1, maxEdgeLength: 24, maxVerticesPerPoly: 6,
    detailSampleDistance: 0.45, detailSampleMaxError: cellHeight,
  }).navMesh;
}

export function route(navMesh, start, end) {
  const result = findPath(navMesh, start, end, queryExtent, DEFAULT_QUERY_FILTER);
  return {
    complete: result.success && Boolean(result.flags & FindPathResultFlags.COMPLETE_PATH),
    flags: result.flags,
    startOnMesh: result.startNodeRef != null,
    endOnMesh: result.endNodeRef != null,
    waypoints: result.path.map(point => point.position),
  };
}
