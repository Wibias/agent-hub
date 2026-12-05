import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { projectPlane, cssMatrix, mountRegistration } from './projection.mjs';

const capture = JSON.parse(readFileSync(new URL('./chamber.json', import.meta.url), 'utf8'));
const approx = (actual, expected) => {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);
};

function apply(matrix, x, y) {
  const z = matrix[3] * x + matrix[7] * y + matrix[15];
  return [
    (matrix[0] * x + matrix[4] * y + matrix[12]) / z,
    (matrix[1] * x + matrix[5] * y + matrix[13]) / z,
  ];
}

test('the exported render corners still register after uniform viewport scaling', () => {
  for (const width of [1280, 960, 720]) {
    const height = width * capture.height / capture.width;
    const m = projectPlane(capture.corners, 520, 200, width, height);
    const points = [[0, 0], [520, 0], [520, 200], [0, 200]];
    for (let i = 0; i < points.length; i++) {
      const [x, y] = apply(m, ...points[i]);
      approx(x, capture.corners[i][0] * width);
      approx(y, capture.corners[i][1] * height);
    }
    assert.equal(cssMatrix(m), `matrix3d(${m.join(',')})`);
  }
});


test('the checked-in vector plate is still registered to the same camera corners', () => {
  const svg = readFileSync(new URL('./chamber.svg', import.meta.url), 'utf8');
  const path = svg.match(/id="glass"[^>]+d="([^"]+)"/)?.[1];
  assert.ok(path, 'Expected a glass geometry marker in the original diagram');
  const coords = path.match(/-?\d+(?:\.\d+)?/g).map(Number);
  assert.equal(coords.length, 8);
  const target = capture.corners.flatMap(([x,y]) => [x * capture.width, y * capture.height]);
  coords.forEach((value, i) => assert.ok(Math.abs(value - target[i]) < .02));
});

test('maps an interior control through perspective, not bilinear interpolation', () => {
  const pinholeProjection = (x, y) => [(.2 + .65*x)/(1 + .5*x), (.15 + .65*y)/(1 + .5*x)];
  const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x,y]) => pinholeProjection(x,y));
  const result = apply(projectPlane(corners, 500, 300, 1280, 720), 125, 225);
  const expected = pinholeProjection(.25, .75);
  approx(result[0], expected[0] * 1280);
  approx(result[1], expected[1] * 720);
});

test('flat fronts (affine cases) map correctly', () => {
  const m = projectPlane([[.1,.2],[.6,.2],[.6,.7],[.1,.7]], 100, 100, 1000, 1000);
  const [x,y] = apply(m, 25, 50);
  approx(x, 225);
  approx(y, 450);
});

test('rejects reversed, crossed, degenerate, off-frame and non-numeric inputs', () => {
  const valid = [[.1,.1],[.9,.1],[.9,.9],[.1,.9]];
  for (const bad of [
    [...valid].reverse(),
    [valid[0],valid[2],valid[1],valid[3]],
    [[0,0],[.5,.5],[1,1],[0,1]],
    [[0,0],[.00001,0],[.00001,.00001],[0,.00001]],
    [[-.1,0],[1,0],[1,1],[0,1]],
    [['.1',.1],...valid.slice(1)],
  ]) assert.throws(() => projectPlane(bad, 520, 200, 1280, 720), RangeError);
  for (const width of [0, Infinity, '1280']) {
    assert.throws(() => projectPlane(valid, 520, 200, width, 720), RangeError);
  }
  assert.throws(() => cssMatrix(Array(16).fill(Infinity)), RangeError);
});


test('registration distinguishes a level inset from the real rendered face', () => {
  const corners = [[.1, .2], [.9, .14], [.82, .8], [.16, .7]];
  const frame = { left: 80, top: 50, width: 1000, height: 600 };
  const expected = [[180, 170], [980, 134], [900, 530], [240, 470]];
  assert.deepEqual(mountRegistration(corners, frame, expected).map(p => p.driftPx), [0, 0, 0, 0]);
  const inset = [[240, 170], [900, 170], [900, 470], [240, 470]];
  assert.deepEqual(mountRegistration(corners, frame, inset).map(p => p.driftPx),
    [60, Math.hypot(80, 36), 60, 0]);
  assert.throws(() => mountRegistration(corners, { ...frame, width: 0 }, expected), RangeError);
});
