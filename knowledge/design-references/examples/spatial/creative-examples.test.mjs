import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { measureSurface } from './surface-study.mjs';
import { waterCrests } from './water-cue.mjs';

const view = JSON.parse(readFileSync(new URL('./chamber.json', import.meta.url), 'utf8'));

test('affine level placement isolates control spacing from frame letterbox', () => {
  const box = { width: 1000, height: 500, corners: [[0, 0], [1, 0], [1, 1], [0, 1]] };
  const study = measureSurface(box, 1000, 700, 500, 250, 100, 40);
  assert.equal(study.samples.length, 6);
  assert.equal(study.samples[0].lineSeparationPx, 80);
  assert.equal(study.samples[0].readingSlopeDeg, 0);
  assert.deepEqual(study.samples[0].cornersPx, [[0, 100], [200, 100], [200, 180], [0, 180]]);
});

test('actual sloped surface reveals tilt; an oblique plane is not a flat reading box', () => {
  const { samples } = measureSurface(view, 1440, 900, 520, 200, 130, 44);
  assert.ok(samples.every(row => Math.abs(row.readingSlopeDeg) > 2));
  assert.ok(samples[0].lineSeparationPx < samples[1].lineSeparationPx);
});

test('surface measurement rejects invalid frame, outsize control and bad geometry', () => {
  assert.throws(() => measureSurface(null, 1440, 900, 520, 200, 130, 44), RangeError);
  assert.throws(() => measureSurface(view, Infinity, 900, 520, 200, 130, 44), RangeError);
  assert.throws(() => measureSurface(view, 1440, 900, 520, 200, 521, 44), RangeError);
  assert.throws(() => measureSurface({ ...view, corners: [...view.corners].reverse() }, 1440, 900, 520, 200, 130, 44), RangeError);
});

test('ripple is tied to one world point and decays; depth affects scale', () => {
  const ripples = waterCrests(.3, .7, 300);
  assert.equal(ripples.length, 3);
  assert.ok(ripples.every(crest => crest.x === .3 && crest.y === .7 && crest.ry < crest.rx));
  assert.ok(ripples[0].rx > waterCrests(.3, .2, 300)[0].rx);
  assert.deepEqual(waterCrests(.3, .7, 910), []);
});

test('reduced-motion cue is steady while active and invalid points fail early', () => {
  const reduced = { reducedMotion: true };
  const still = waterCrests(.3, .7, 0, reduced);
  assert.equal(still.length, 1);
  assert.deepEqual(still, waterCrests(.3, .7, 300, reduced));
  assert.deepEqual(waterCrests(.3, .7, 650, reduced), []);
  for (const point of [[-1, .2, 0], [.2, NaN, 0], [.2, .2, -1]]) assert.throws(() => waterCrests(...point), RangeError);
});
