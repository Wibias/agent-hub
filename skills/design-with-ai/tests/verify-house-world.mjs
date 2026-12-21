import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import { DEFAULT_QUERY_FILTER, createFindNearestPolyResult, findNearestPoly, FindPathResultFlags } from 'navcat';
import { crowd } from 'navcat/blocks';
import { Box3, DoubleSide, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  agentHeight, agentRadius, approach, buildHouseNavMesh, collisionProxies, queryExtent, route,
} from '../scripts/house-navigation.mjs';

const artifacts = resolve(process.env.WORLD_ARTIFACTS ?? 'evidence');
const seeds = ['tavern-13', 'tavern-7', 'tavern-42', 'garden-1818', 'garden-1307', 'garden-2020'];
const nearest = (nav, point) =>
  findNearestPoly(createFindNearestPolyResult(), nav, point, queryExtent, DEFAULT_QUERY_FILTER);
const distanceXZ = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const readLayout = async seed =>
  JSON.parse(await readFile(resolve(artifacts, seed + '.layout.json'), 'utf8'));

for (const seed of seeds) {
  test(seed + ' exports a loaded scene and has an open and closed entry result', async t => {
    const layout = await readLayout(seed);
    assert.equal(layout.family + '-' + layout.seed, seed);
    assert.ok(layout.layoutChecks.length >= 8 && layout.layoutChecks.every(check => check.ok));

    const binary = await readFile(resolve(artifacts, seed + '.glb'));
    assert.equal(binary.toString('ascii', 0, 4), 'glTF');
    assert.equal(binary.readUInt32LE(4), 2);
    assert.equal(binary.readUInt32LE(8), binary.length);
    const glb = binary.buffer.slice(binary.byteOffset, binary.byteOffset + binary.byteLength);
    const { scene } = await new GLTFLoader().parseAsync(glb, '');
    const bounds = new Box3().setFromObject(scene);
    assert.ok([...bounds.min, ...bounds.max].every(Number.isFinite));
    assert.ok(bounds.min.y < 0 && bounds.max.y > 3);
    let meshCount = 0;
    let triangles = 0;
    scene.traverse(mesh => {
      if (!mesh.isMesh) return;
      const { index, attributes } = mesh.geometry;
      assert.ok(attributes.position.array.every(Number.isFinite));
      triangles += (index?.count ?? attributes.position.count) / 3;
      meshCount++;
    });
    const detailTriangles = Object.values(layout.sourceTriangles).reduce((a, b) => a + b, 0);
    assert.ok(meshCount > 10);
    assert.equal(triangles, detailTriangles, 'exporter summary includes the ground slab');

    const { start, end, front, center, doorBox } = approach(layout);
    scene.updateMatrixWorld(true);
    scene.traverse(mesh => { if (mesh.isMesh) mesh.material.side = DoubleSide; });
    const depthDirection = new Vector3(0, 0, 1);
    for (const x of [center - agentRadius, center, center + agentRadius]) {
      for (const height of [0.15, 0.45, 0.9, 1.35, agentHeight]) {
        const sample = new Vector3(x, end[1] + height, front - 0.12);
        const ray = new Raycaster(sample, depthDirection, 0, 0.8);
        assert.equal(ray.intersectObject(scene).length, 0, 'visible mesh leaves the sampled throat clear');
      }
    }
    const proxies = collisionProxies(layout);
    const openNav = buildHouseNavMesh(proxies);
    const opened = route(openNav, start, end);
    assert.ok(opened.complete && opened.waypoints.length >= 2);
    assert.ok(distanceXZ(opened.waypoints.at(-1), end) < 0.1);
    assert.ok(opened.waypoints[0][2] < front && opened.waypoints.at(-1)[2] > front);
    assert.ok(opened.waypoints.at(-1)[1] > opened.waypoints[0][1] + 0.32);
    const crossing = opened.waypoints.findIndex(point => point[2] >= front);
    const before = opened.waypoints[crossing - 1];
    const after = opened.waypoints[crossing];
    const crossX = before[0] + (after[0] - before[0]) * (front - before[2]) / (after[2] - before[2]);
    assert.ok(crossX > doorBox[0] + agentRadius && crossX < doorBox[1] - agentRadius);

    const closedProxies = collisionProxies(layout, { closeFront: true });
    assert.deepEqual(closedProxies.boxes.at(-1), doorBox);
    assert.deepEqual(closedProxies.boxes.slice(0, -1), proxies.boxes);
    const shut = route(buildHouseNavMesh(closedProxies), start, end);
    assert.ok(shut.startOnMesh && shut.endOnMesh);
    assert.ok(shut.flags & FindPathResultFlags.PARTIAL_PATH);
    assert.equal(shut.complete, false);
    assert.ok(shut.waypoints.every(point => point[2] < front));
    const badTarget = route(openNav, start, [end[0], end[1] + 30, end[2]]);
    assert.equal(badTarget.complete, false);
    assert.equal(badTarget.endOnMesh, false);
    t.diagnostic(JSON.stringify({ meshCount, triangles, layoutChecks: layout.layoutChecks.length,
      proxyBoxes: proxies.boxes.length, cylinders: proxies.cylinders.length, clearDoorRays: 15,
      openFlags: opened.flags, closedFlags: shut.flags, outOfRangeFlags: badTarget.flags }));
  });
}

test('ten garden-1818 agents share the doorway and reach distinct interior destinations', async t => {
  const layout = await readLayout('garden-1818');
  const nav = buildHouseNavMesh(collisionProxies(layout));
  const { start, center, front, doorBox } = approach(layout);
  const instance = crowd.create(agentRadius);
  const { ANTICIPATE_TURNS, OBSTACLE_AVOIDANCE, SEPARATION } = crowd.CrowdUpdateFlags;
  const params = {
    radius: agentRadius, height: agentHeight, maxAcceleration: 5, maxSpeed: 1.15,
    collisionQueryRange: 1.5, separationWeight: 1.5,
    updateFlags: ANTICIPATE_TURNS | OBSTACLE_AVOIDANCE | SEPARATION,
    queryFilter: DEFAULT_QUERY_FILTER,
  };
  const offsets = [[2,3.85],[2.5,3.2],[1.8,3.2],[.2,3.2],[1.35,2.65],
    [0,2.65],[1.35,2.1],[0,2.1],[1.35,1.55],[0,1.3]];
  const agents = offsets.map(([x, z], i) => {
    const from = [start[0] + (i % 5 - 2) * 0.55, start[1], start[2] - Math.floor(i / 5) * 0.6];
    const to = [center + x, doorBox[4] + 0.015, front + z];
    const goal = nearest(nav, to);
    assert.ok(goal.success && distanceXZ(goal.position, to) < 0.10);
    assert.ok(route(nav, from, to).complete);
    const id = crowd.addAgent(instance, nav, from, params);
    assert.ok(crowd.requestMoveTarget(instance, id, goal.nodeRef, goal.position));
    return { id, goal: goal.position };
  });

  const dt = 1 / 30;
  const steps = 1800;
  let minSeparation = Infinity;
  let lastFirstArrival = 0;
  const crossed = new Set();
  const neighbors = new Set();
  const arrived = new Set();
  for (let frame = 0; frame < steps; frame++) {
    crowd.update(instance, nav, dt);
    for (const [i, {id}] of agents.entries()) {
      const agent = instance.agents[id];
      const [x, y, z] = agent.position;
      assert.ok([x,y,z].every(Number.isFinite));
      assert.equal(agent.state, crowd.AgentState.WALKING);
      if (agent.neis.length) neighbors.add(id);
      if (z >= front && !crossed.has(id)) {
        assert.ok(x > doorBox[0] + agentRadius && x < doorBox[1] - agentRadius);
        crossed.add(id);
      }
      if (!arrived.has(id) && distanceXZ(agent.position, agents[i].goal) < 0.24) {
        arrived.add(id);
        lastFirstArrival = (frame + 1) * dt;
      }
      for (const other of agents.slice(i + 1)) {
        minSeparation = Math.min(minSeparation, distanceXZ(agent.position, instance.agents[other.id].position));
      }
    }
  }
  assert.equal(crossed.size, agents.length);
  assert.equal(neighbors.size, agents.length);
  assert.equal(arrived.size, agents.length);
  assert.ok(minSeparation >= 2 * agentRadius - 0.001, 'agent discs should stay separated');
  const errors = agents.map(({id, goal}) => {
    const position = instance.agents[id].position;
    assert.ok(position[2] > front + 1 && Math.abs(position[1] - goal[1]) < 0.08);
    return distanceXZ(position, goal);
  });
  assert.ok(errors.every(error => error < 0.24));
  t.diagnostic(JSON.stringify({ crossed: crossed.size, neighbors: neighbors.size,
    arrived: arrived.size, steps, dt, minSeparation, lastFirstArrival,
    maxFinalError: Math.max(...errors) }));
});
