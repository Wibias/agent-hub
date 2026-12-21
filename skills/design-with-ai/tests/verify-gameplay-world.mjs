import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createGameplayWorld } from '../scripts/gameplay-world.mjs';

const layout = JSON.parse(await readFile(resolve(process.env.WORLD_ARTIFACTS ?? 'evidence',
  'garden-1818.layout.json'), 'utf8'));

async function simulate(t, options) {
  const world = await createGameplayWorld(layout, options);
  t.after(() => world.dispose());
  return world;
}

test('solid entrance stops the controller until fully open, then both steps and sill are passable', async t => {
  const world = await simulate(t, { obstructed: false });
  const forward = () => world.step({ z: 1 });
  const stopped = Array.from({ length: 92 }, forward).at(-1);
  assert.equal(stopped.door, 'closed');
  assert.equal(stopped.reachable, false);
  assert.ok(stopped.player.z > 3.35 && stopped.player.z < 3.8);
  assert.ok(Math.abs(stopped.player.y - 0.45) < 0.03);
  assert.equal(world.step({ open: true }).lift, 1);
  for (let i = 2; i < 30; i++) {
    const s = forward();
    assert.equal(s.door, 'opening');
    assert.equal(s.reachable, false);
    assert.ok(s.player.z < 3.8);
  }
  assert.equal(forward().door, 'open');
  const inside = Array.from({ length: 25 }, forward).at(-1);
  assert.equal(inside.door, 'open');
  assert.ok(inside.reachable && inside.player.z > 4.65);
});

test('blocked route triggers exterior exchange, then the recipient walks in once cleared', async t => {
  const world = await simulate(t, { obstructed: true });
  assert.ok(world.routes.open.complete);
  for (const path of [world.routes.closed, world.routes.opening, world.routes.obstructed]) {
    assert.ok(path.startOnMesh && path.endOnMesh && !path.complete);
    assert.ok(path.waypoints.at(-1)[2] < 3.8);
  }
  const tape = Array.from({ length: 260 }, (_, i) => ({
    z: i < 12 ? 1 : i >= 90 && i < 110 ? -1 : 0,
    open: i === 12, give: [0, 43, 82, 83].includes(i), clear: i === 110,
  }));
  const frames = tape.map(input => world.step(input));
  const blocked = frames[44];
  assert.equal(blocked.door, 'obstructed');
  assert.equal(blocked.reachable, false);
  assert.equal(blocked.owner, 'player');
  assert.deepEqual(blocked.npcs.map(n => n.intent), ['meet', 'divert', 'divert']);
  assert.ok(frames[81].npcs[0].x < blocked.npcs[0].x);
  assert.equal(frames[81].owner, 'player');
  assert.ok(frames.slice(82).every(s => s.owner === 'courier' && s.transfers === 1));
  assert.equal(frames[110].door, 'open');
  assert.equal(frames[110].npcs[0].intent, 'enter');
  assert.ok(frames.at(-1).npcs[0].z > 4.6);
  assert.ok(frames.every(s => s.npcs.length === 3 && s.npcs.every(n => Number.isFinite(n.y))));
  const replay = await simulate(t, { obstructed: true });
  assert.deepEqual(tape.map(input => replay.step(input)), frames);
});

test('obstruction physically blocks forward input and cannot be cleared early', async t => {
  const world = await simulate(t, { obstructed: true });
  world.step({ clear: true });
  const s = Array.from({ length: 110 }, () => world.step({ open: true, z: 1 })).at(-1);
  assert.equal(s.door, 'obstructed');
  assert.ok(s.player.z > 3.35 && s.player.z < 3.95);
  assert.throws(() => world.step({ x: NaN }), /finite/);
  assert.equal(world.snapshot().tick, 111);
});

test('isolated snapshots, analog input and disposal', async t => {
  const world = await simulate(t, { obstructed: false });
  const initial = world.snapshot();
  initial.owner = 'courier';
  initial.npcs.length = 0;
  assert.throws(() => world.step({ open: 'false' }), /boolean/);
  const s = world.step({ z: 0.5 });
  assert.equal(s.owner, 'player');
  assert.equal(s.npcs.length, 3);
  assert.ok(Math.abs(s.player.z - initial.player.z - 0.0275) < 0.001);
  world.dispose();
  assert.throws(() => world.step(), /disposed/);
});
