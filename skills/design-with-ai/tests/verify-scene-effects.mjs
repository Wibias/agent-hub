import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { rainField } from '../scripts/scene-effects.mjs';

test('seeded fixed ticks replay across camera cuts and clean up', () => {
  const scene = new Scene();
  function sample(seed, ticks) {
    const field = rainField(scene, {seed});
    assert.throws(() => field.advance(-1));
    for (const n of ticks) field.advance(n);
    const geometry = field.lines.geometry;
    const count = geometry.drawRange.count;
    assert.ok(count > 40 && count <= geometry.attributes.position.count);
    const values = geometry.attributes.position.array.slice(0, count * 3);
    assert.ok(values.every(Number.isFinite));
    for(let i=1;i<values.length;i+=6) assert.ok(values[i] >= 0 && values[i+3] > values[i]);
    field.dispose();
    assert.equal(scene.children.length, 0);
    return values;
  }
  assert.deepEqual(sample(42,[120]), sample(42,[60,30,30]));
  assert.notDeepEqual(sample(42,[120]), sample(43,[120]));
  assert.throws(() => rainField(scene, {rate:Infinity}));
});
