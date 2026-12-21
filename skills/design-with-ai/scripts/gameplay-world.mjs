import { assign, createActor, createMachine } from 'xstate';
import { BehaviourTree, State } from 'mistreevous';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { approach, agentHeight, agentRadius, buildHouseNavMesh, collisionProxies, route } from './house-navigation.mjs';

export const tickRate = 30;
const half = agentHeight / 2;
const gap = 0.01;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const point = p => [p.x, p.y, p.z];
let ready;

function makePlanner() {
  let facts, intent;
  const choose = (when, name) => {
    if (!when) return State.FAILED;
    intent = name;
    return State.SUCCEEDED;
  };
  const tree = new BehaviourTree(`root { selector {
    action [Deliver] action [Meet] action [Divert] action [Guard] action [Wait]
  } }`, {
    Deliver: () => choose(facts.courier && facts.loaded && facts.reachable, 'enter'),
    Meet: () => choose(facts.courier && !facts.loaded && facts.blocked, 'meet'),
    Divert: () => choose(facts.blocked, 'divert'),
    Guard: () => choose(!facts.courier && facts.reachable, 'guard'),
    Wait: () => choose(true, 'wait'),
  });
  return input => {
    facts = input;
    tree.step();
    return intent;
  };
}

// A single, one-way entrance. Physics and planners project the machine's fixed ticks.
export async function createGameplayWorld(layout, { obstructed = true } = {}) {
  if (typeof obstructed !== 'boolean') throw new TypeError('Expected boolean obstructed');
  await (ready ??= RAPIER.init());
  const { center, front, start, end, doorBox } = approach(layout);
  const proxies = collisionProxies(layout);
  const load = [doorBox[0]+0.04, doorBox[1]-0.04, front+0.14, front+0.39, end[1], end[1]+1.1];
  const entrance = extra => {
    const nav = buildHouseNavMesh({ ...proxies, boxes: proxies.boxes.concat(extra) });
    const path = route(nav, start, end);
    if (!path.startOnMesh || !path.endOnMesh || path.complete !== (extra.length === 0)) {
      throw new Error('Expected projected anchors and one entrance without a bypass');
    }
    return { nav, path };
  };
  const shut = entrance([doorBox]);
  const portals = {
    closed: shut, opening: shut, open: entrance([]),
    obstructed: obstructed ? entrance([load]) : null,
  };
  const routes = {};
  for (const [phase, portal] of Object.entries(portals)) {
    if (portal) routes[phase] = structuredClone(portal.path);
  }

  const physics = new RAPIER.World({ x: 0, y: 0, z: 0 });
  physics.timestep = 1 / tickRate;
  const box = ([l, r, near, far, low, high]) => physics.createCollider(
    RAPIER.ColliderDesc.cuboid((r-l)/2, (high-low)/2, (far-near)/2)
      .setTranslation((r+l)/2, (high+low)/2, (far+near)/2));
  proxies.boxes.forEach(box);
  for (const { center, height, radius, topRadius } of proxies.cylinders) {
    physics.createCollider(RAPIER.ColliderDesc.cylinder(height/2, Math.max(radius, topRadius))
      .setTranslation(...center));
  }

  // Reserve the entire throat during travel. A separate solid load can block the raised shutter.
  const shutter = box(doorBox);
  const crate = obstructed ? box(load) : null;
  const controller = physics.createCharacterController(gap);
  controller.enableAutostep(0.30, 0.08, false);
  controller.enableSnapToGround(0.30);
  function spawn(id, offset, z) {
    const body = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(center + offset, half + gap, start[2] + z));
    const collider = physics.createCollider(RAPIER.ColliderDesc.cylinder(half, agentRadius), body);
    return { id, body, collider };
  }
  const player = spawn('player', 0, 0);
  const npcs = [spawn('courier', 1.94, 0.55), spawn('west', -2, 0.2), spawn('east', 2.8, -0.4)];
  const plans = npcs.map(makePlanner);
  physics.step();

  function pose({ id, body }) {
    const { x, y, z } = body.translation();
    return { id, x, y: y-half-gap, z };
  }
  function move({ body, collider }, x, z, speed) {
    const scale = Math.min(1, speed / tickRate / (Math.hypot(x, z) || 1));
    controller.computeColliderMovement(collider, { x: x*scale, y: -0.06, z: z*scale });
    const delta = controller.computedMovement();
    const p = body.translation();
    body.setNextKinematicTranslation({ x: p.x+delta.x, y: p.y+delta.y, z: p.z+delta.z });
  }
  function steer(npc, p, intent, nav, target) {
    const side = npc.id === 'west' ? -1 : 1;
    const goal = {
      enter: end,
      meet: [target.x + 0.74, target.y, target.z],
      divert: [center + side * 2.35, 0, start[2] - 0.55],
      guard: [center + (side < 0 ? -1.62 : 2.84), 0, front - 2.1],
    }[intent];
    if (goal) {
      const path = route(nav, point(p), goal);
      const next = path.complete && path.waypoints.slice(1).find(([x,,z]) => Math.hypot(x-p.x,z-p.z) > 0.045);
      if (next) return move(npc, next[0]-p.x, next[2]-p.z, 1.32);
    }
    move(npc, 0, 0, 0);
  }

  const advance = (phase, effect) => assign(({ context: c, event: input }) => {
    effect?.();
    const { nav, path: { complete: reachable } } = portals[phase];
    const intents = plans.map((plan, i) => plan({
      courier: i === 0, loaded: c.owner === 'courier', reachable, blocked: phase === 'obstructed',
    }));
    move(player, input.x, input.z, 1.65 * Math.min(1, Math.hypot(input.x, input.z)));
    npcs.forEach((npc, i) => steer(npc, c.npcs[i], intents[i], nav, c.player));
    physics.step();
    const next = pose(player);
    const actors = npcs.map((npc, i) => ({ ...pose(npc), intent: intents[i] }));
    const give = input.give && c.owner === 'player' && intents[0] === 'meet'
      && distance(next, actors[0]) <= 0.92 && Math.abs(next.y-actors[0].y) <= 0.25
      && Math.max(next.z, actors[0].z) < front - 0.5;
    return {
      tick: c.tick + 1, player: next, npcs: actors, reachable,
      lift: phase === 'opening' ? c.lift+1 : phase === 'closed' ? 0 : tickRate,
      owner: give ? 'courier' : c.owner, transfers: give ? c.transfers + 1 : c.transfers,
    };
  });
  const done = ({ context }) => context.lift === tickRate-1;
  const release = () => physics.removeCollider(shutter, true);
  const machine = createMachine({
    initial: 'closed',
    context: { tick: 0, player: pose(player), npcs: npcs.map(n => ({ ...pose(n), intent: 'wait' })),
      reachable: false, lift: 0, owner: 'player', transfers: 0 },
    states: {
      closed: { on: { STEP: [
        { guard: ({ event }) => event.open, target: 'opening', actions: advance('opening') },
        { actions: advance('closed') },
      ] } },
      opening: { on: { STEP: [
        { guard: args => done(args) && !!crate, target: 'obstructed', actions: advance('obstructed', release) },
        { guard: done, target: 'open', actions: advance('open', release) },
        { actions: advance('opening') },
      ] } },
      obstructed: { on: { STEP: [
        { guard: ({ event }) => event.clear, target: 'open',
          actions: advance('open', () => physics.removeCollider(crate, true)) },
        { actions: advance('obstructed') },
      ] } },
      open: { on: { STEP: { actions: advance('open') } } },
    },
  });
  const actor = createActor(machine).start();
  const snapshot = () => {
    const { value, context } = actor.getSnapshot();
    return structuredClone({ door: value, ...context });
  };
  let disposed = false;
  return {
    load, routes, snapshot,
    step({ x = 0, z = 0, open = false, clear = false, give = false } = {}) {
      if (disposed) throw new Error('World disposed');
      if (![x,z].every(v => Number.isFinite(v) && Math.abs(v) <= 1)) throw new RangeError('Expected finite axes in [-1,1]');
      if (![open, clear, give].every(v => typeof v === 'boolean')) throw new TypeError('Expected boolean actions');
      actor.send({ type: 'STEP', x, z, open, clear, give });
      return snapshot();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      actor.stop();
      physics.free();
    },
  };
}
