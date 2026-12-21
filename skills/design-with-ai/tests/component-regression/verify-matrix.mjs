import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const [reportPath = 'captures/vitest/matrix.json'] = process.argv.slice(2);
const report = JSON.parse(readFileSync(reportPath, 'utf8'));
const a11yPath = 'captures/vitest/a11y.json';
const a11y = JSON.parse(readFileSync(a11yPath, 'utf8'));
const clean = [
  ['Clean Light', 'clean-light-focused'],
  ['Clean Dark', 'clean-dark'],
  ['Clean Loading', 'clean-loading'],
];
const defects = [
  ['Defect Type', 'defect-type', /font-size: expected '14px' to be '16px'/u],
  ['Defect Spacing', 'defect-spacing', /column-gap: expected '8px' to be '12px'/u],
  ['Defect Focus', 'defect-focus', /outline-style: expected 'none' to be 'solid'/u],
  ['Defect Loading', 'defect-loading', /toHaveTextContent[\s\S]*Saving/u],
  ['Defect Theme', 'defect-theme', /rgb\(255, 255, 255\).*rgb\(168, 204, 242\)/u],
  ['Defect Override', 'defect-override', /rgb\(52, 96, 128\).*rgb\(32, 64, 96\)/u],
  ['Defect Name', 'defect-name', /toHaveNoViolations[\s\S]*button-name/u],
];

const assertions = report.testResults.flatMap(file => file.assertionResults);
assert.equal(assertions.length, clean.length + defects.length);
const tests = new Map(assertions.map(test => [test.title, test]));

function assertFreshPng(name) {
  const file = `captures/vitest/${name}.png`;
  assert.ok(statSync(file).mtimeMs >= report.startTime, `Stale screenshot: ${file}`);
  assert.equal(readFileSync(file).subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
}

assert.ok(statSync(a11yPath).mtimeMs >= report.startTime, 'Stale axe report');
for (const [title, image] of clean) {
  assert.equal(tests.get(title)?.status, 'passed', title);
  assert.equal(a11y[title]?.status, 'passed', title);
  assert.equal(a11y[title]?.engine?.name, 'axe-core', title);
  assert.deepEqual(a11y[title]?.violations, [], title);
  assertFreshPng(image);
}
for (const [title, image, message] of defects) {
  const test = tests.get(title);
  assert.equal(test?.status, 'failed', title);
  assert.match(test.failureMessages.join('\n'), message, title);
  assertFreshPng(image);
}
console.log('Verified 3 clean axe reports, 7 expected browser failures, and 10 fresh PNGs.');
