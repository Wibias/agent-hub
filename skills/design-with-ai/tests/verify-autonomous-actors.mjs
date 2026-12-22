import assert from 'node:assert/strict';
import test from 'node:test';
import * as fc from 'fast-check';
import { serviceTick } from '../scripts/goal-planner.mjs';

const fresh = () => ({ seats: Array(6).fill(null), owners: [null, null] });
function verify({ seats, owners }) {
  for (const list of [seats, owners]) {
    const used = list.filter(x => x !== null);
    assert.equal(new Set(used).size, used.length);
  }
  for (const guest of owners) if (guest !== null) assert.ok(seats.includes(guest));
}

test('replan after a blocked door and a server conflict', () => {
  const state = fresh();
  const act = (guest, server = 0, open = true, leave = false) =>
    serviceTick(state, { guest, server, open, leave });
  for (let i = 0; i < 10; i++) assert.equal(act(i), i < 6 ? 'seat' : 'wait');
  assert.equal(act(0, 0, false), 'wait');
  assert.equal(act(0), 'handover');
  assert.equal(act(1), 'wait');
  assert.equal(act(1, 1), 'handover');
  assert.equal(act(1, 0), 'done');
  act(0, 0, true, true);
  assert.equal(act(9), 'seat');
  verify(state);
  state.owners[0] = 1;
  assert.throws(() => verify(state));
});

test('one seat and at most one cup per guest across command sequences', () => {
  const command = fc.record({
    guest: fc.integer({ min: 0, max: 9 }), server: fc.integer({ min: 0, max: 1 }),
    open: fc.boolean(), leave: fc.boolean(),
  });
  fc.assert(fc.property(fc.array(command, { minLength: 20, maxLength: 60 }), commands => {
    const state = fresh();
    for (const cmd of commands) {
      const before = structuredClone(state);
      const action = serviceTick(state, cmd);
      if (!cmd.open && !cmd.leave) assert.deepEqual(state, before);
      if (action === 'handover') {
        assert.equal(before.owners[cmd.server], null);
        assert.equal(state.owners[cmd.server], cmd.guest);
      }
      verify(state);
    }
  }), { seed: 1818, numRuns: 1000 });
});
