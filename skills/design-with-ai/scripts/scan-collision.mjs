// Static, embedded collision GLBs only. World coordinates are XYZ in metres, +Y up.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Box3, BoxGeometry, Matrix4, Mesh, Ray, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DEFAULT_QUERY_FILTER, findPath, FindPathResultFlags as Flags } from 'navcat';
import { generateSoloNavMesh } from 'navcat/blocks';
import { getPositionsAndIndices } from 'navcat/three';

function requireThat(ok, message) {
  if (!ok) throw Error(message);
}

function numbers(a, n) {
  return Array.isArray(a) && a.length === n && a.every(Number.isFinite);
}

function transform(values) {
  requireThat(numbers(values, 16) && values[3] === 0 && values[7] === 0 &&
    values[11] === 0 && values[15] === 1, 'Expected a finite affine column-major matrix');
  const matrix = new Matrix4().fromArray(values);
  const x = new Vector3(), y = new Vector3(), z = new Vector3();
  matrix.extractBasis(x, y, z);
  const volume = x.length() * y.length() * z.length();
  requireThat(volume > 0 && Math.abs(matrix.determinant() / volume - 1) < 1e-6,
    'Reflected, singular or sheared transform. Bake clean transforms and outward winding.');
  return matrix;
}

export async function readProxy(file, worldFromGLB) {
  const root = transform(worldFromGLB);
  const bytes = readFileSync(file);
  requireThat(bytes.toString('ascii', 0, 4) === 'glTF' && bytes.readUInt32LE(4) === 2 &&
    bytes.readUInt32LE(8) === bytes.length && bytes.toString('ascii', 16, 20) === 'JSON',
    'Expected a GLB 2.0 file');
  const doc = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  requireThat(doc.buffers?.length === 1 && doc.buffers[0].uri === undefined &&
    !doc.images?.length && !doc.textures?.length && !doc.animations?.length &&
    !doc.skins?.length && !doc.extensionsUsed?.length && !doc.extensionsRequired?.length &&
    doc.scenes?.length === 1 && (doc.scene === undefined || doc.scene === 0),
    'Use one embedded static scene without textures or extensions');
  for (const n of doc.nodes) {
    requireThat(!n.extensions && n.skin === undefined, 'Unsupported node');
    if (n.matrix !== undefined) {
      requireThat(n.rotation === undefined && n.translation === undefined && n.scale === undefined,
        'Mixed matrix and TRS');
      transform(n.matrix);
    }
    if (n.rotation !== undefined) requireThat(numbers(n.rotation, 4) &&
      Math.abs(Math.hypot(...n.rotation) - 1) < 1e-6, 'Invalid quaternion');
    for (const key of ['translation', 'scale']) {
      if (n[key] !== undefined) requireThat(numbers(n[key], 3), 'Invalid node ' + key);
    }
  }
  for (const m of doc.meshes) for (const p of m.primitives) {
    requireThat((p.mode === undefined || p.mode === 4) && !p.targets && !p.extensions &&
      doc.accessors[p.attributes.POSITION]?.type === 'VEC3', 'Require static triangles');
  }
  const { scene } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  scene.applyMatrix4(root);
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.traverse(node => {
    transform(node.matrixWorld.elements);
    if (node.isMesh) {
      requireThat(!node.isInstancedMesh && !node.isSkinnedMesh, 'Bake instances and skin first');
      const { index, attributes } = node.geometry;
      const count = index?.count ?? attributes.position.count;
      requireThat(count > 0 && count % 3 === 0 && (!index || (index.itemSize === 1 &&
        index.array.every(i => i < attributes.position.count))), 'Invalid primitive indices');
      meshes.push(node);
    }
  });
  requireThat(meshes.length, 'Empty collision scene');
  const [positions, indices] = getPositionsAndIndices(meshes);
  requireThat(positions.length && positions.every(Number.isFinite) && indices.length &&
    indices.length % 3 === 0 && indices.every(i => Number.isInteger(i) && i >= 0 &&
      i * 3 < positions.length), 'Invalid triangle data');
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), bounds = new Box3();
  for (let i = 0; i < indices.length; i += 3) {
    a.fromArray(positions, indices[i] * 3);
    b.fromArray(positions, indices[i+1] * 3);
    c.fromArray(positions, indices[i+2] * 3);
    bounds.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    requireThat(b.sub(a).cross(c.sub(a)).lengthSq() > 0, 'Degenerate triangle');
  }
  return { meshes, triangles: indices.length / 3, bounds };
}

const radius = 0.25, height = 1.7, cellSize = 0.05, cellHeight = 0.025;

export function bake(meshes) {
  const [positions, indices] = getPositionsAndIndices(meshes);
  const size = new Box3().setFromArray(positions).getSize(new Vector3());
  requireThat(Math.max(size.x, size.y, size.z) <= 64 && size.x * size.z <= 1600,
    'Crop or check units before a solo bake');
  return generateSoloNavMesh({ positions, indices }, {
    // Reserve two cells for rasterization and contour shortcuts around corners.
    cellSize, cellHeight, walkableRadiusWorld: radius + 2 * cellSize, walkableRadiusVoxels: 7,
    walkableHeightWorld: height, walkableHeightVoxels: 68,
    walkableClimbWorld: 0.15, walkableClimbVoxels: 6, walkableSlopeAngleDegrees: 38,
    borderSize: 0, minRegionArea: 6, mergeRegionArea: 12, maxSimplificationError: 0.6,
    maxEdgeLength: 24, maxVerticesPerPoly: 6, detailSampleDistance: 0.3,
    detailSampleMaxError: cellHeight,
  }).navMesh;
}

export function route(nav, start, end) {
  requireThat(numbers(start, 3) && numbers(end, 3), 'Expected two finite foot anchors');
  const r = findPath(nav, start, end, [0.1, 0.18, 0.1], DEFAULT_QUERY_FILTER);
  const anchored = (ref, p, q) => ref != null && Math.hypot(p[0]-q[0], p[2]-q[2]) <= 0.1 &&
    Math.abs(p[1]-q[1]) <= 0.18;
  const points = r.path.map(p => p.position);
  const onMesh = anchored(r.startNodeRef, start, r.startPosition) &&
    anchored(r.endNodeRef, end, r.endPosition);
  const complete = onMesh && r.success && r.flags === (Flags.SUCCESS | Flags.COMPLETE_PATH) &&
    points.length >= 2 && anchored(r.endNodeRef, end, points.at(-1));
  return { onMesh, complete, flags: r.flags, points };
}

function box(pair) {
  requireThat(Array.isArray(pair) && pair.length === 2 && pair.every(v => numbers(v, 3)) &&
    pair[0].every((v, i) => v < pair[1][i]), 'Expected ordered [minXYZ,maxXYZ]');
  return new Box3(...pair.map(v => new Vector3(...v)));
}

function hits(a, b, bounds) {
  const origin = new Vector3(...a), delta = new Vector3(...b).sub(origin);
  const length = delta.length();
  const hit = new Ray(origin, delta.normalize()).intersectBox(bounds, new Vector3());
  return bounds.containsPoint(origin) || Boolean(hit && hit.distanceTo(origin) <= length);
}

// Check registration against surveyed surfaces before interpreting a path.
function landmarks(meshes, start, end, center, across, opening, block) {
  const errors = {};
  function probe(name, origin, axis, sign, expected) {
    const direction = new Vector3().setComponent(axis, sign);
    const hit = new Raycaster(origin, direction).intersectObjects(meshes, false)[0];
    requireThat(hit, 'Missing surface at ' + name);
    const error = hit.point.getComponent(axis) - expected;
    requireThat(Math.abs(error) <= 0.075, 'Registration error at ' + name + ': ' + error);
    errors[name] = error;
  }
  for (const [name, foot] of [['start', start], ['end', end]]) {
    const origin = new Vector3(...foot);
    origin.y += 0.5;
    probe(name, origin, 1, -1, foot[1]);
  }
  probe('sill', center, 1, -1, opening.min.y);
  probe('lintel', center, 1, 1, opening.max.y);
  probe('jambMin', center, across, -1, opening.min.getComponent(across));
  probe('jambMax', center, across, 1, opening.max.getComponent(across));
  const top = block.getCenter(new Vector3());
  top.y = block.max.y + 0.5;
  probe('furniture', top, 1, -1, block.max.y);
  return errors;
}

// Single entrance and one independently measured, floor-standing obstruction.
export function checkEntrance(meshes, { start, end, door, furniture }) {
  const opening = box(door), block = box(furniture);
  const size = opening.getSize(new Vector3()), center = opening.getCenter(new Vector3());
  const axis = size.x < size.z ? 0 : 2;
  const across = 2 - axis, plane = center.getComponent(axis);
  requireThat(numbers(start, 3) && numbers(end, 3), 'Expected two finite foot anchors');
  const errors = landmarks(meshes, start, end, center, across, opening, block);
  const nav = bake(meshes);
  const open = route(nav, start, end);
  requireThat(open.complete, 'Open route incomplete or anchors off mesh');
  requireThat((start[axis]-plane)*(end[axis]-plane) < 0 && hits(start, end, block.clone()
    .expandByVector(new Vector3(0, 0.18, 0))), 'Anchors must straddle door and challenge furniture');
  const forbidden = block.clone().expandByVector(new Vector3(radius, 0, radius));
  forbidden.min.y -= height;
  let crossing;
  for (let i = 1; i < open.points.length; i++) {
    const a = open.points[i-1], b = open.points[i];
    requireThat(!hits(a, b, forbidden), 'Route clips furniture clearance box');
    if (a[axis] === b[axis]) continue;
    const t = (plane - a[axis]) / (b[axis] - a[axis]);
    if (t < 0 || t > 1) continue;
    crossing = a.map((v, j) => v + t * (b[j] - v));
    requireThat(Math.abs(crossing[across] - center.getComponent(across)) + radius <
      size.getComponent(across) / 2 && crossing[1] >= opening.min.y - cellHeight &&
      crossing[1] + height <= opening.max.y, 'Missed clear door aperture');
  }
  requireThat(crossing, 'No portal crossing');
  const blocker = new Mesh(new BoxGeometry(size.x, size.y, size.z));
  blocker.position.copy(center);
  blocker.updateMatrixWorld(true);
  const closed = route(bake([...meshes, blocker]), start, end);
  requireThat(closed.onMesh && closed.flags === (Flags.SUCCESS | Flags.PARTIAL_PATH),
    'Closed door must disconnect two valid anchors');
  requireThat(closed.points.length > 0 &&
    closed.points.every(p => (p[axis] - plane) * (start[axis] - plane) > 0),
    'Partial path crosses the closed partition');
  return { errors, open, crossing, closed };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [, , file, config] = process.argv;
    requireThat(file && process.argv.length <= 4, 'Usage: node scan-collision.mjs proxy.glb [trial.json]');
    const trial = config && JSON.parse(readFileSync(config, 'utf8'));
    const { meshes, triangles, bounds } = await readProxy(file,
      config ? trial.worldFromGLB : new Matrix4().elements);
    const result = config ? checkEntrance(meshes, trial) : undefined;
    console.log(JSON.stringify({ file, triangles, bounds, result }, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
