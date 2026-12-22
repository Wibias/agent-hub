import assert from 'node:assert/strict';
import test from 'node:test';
import { coverageErrors, DISCOVERY_COMMAND, executedByWorkflow, loadRepoCoverage, SKIP_MANIFEST } from '../../scripts/dwa-ci-suites.mjs';

const uncovered = 'skills/design-with-ai/tests/component-regression/helpers.test.mjs';

test('every design-with-ai suite is executed or skipped with a reason', () => {
  const coverage = loadRepoCoverage(process.cwd());
  assert.deepEqual(coverageErrors(coverage), []);
  assert.match(coverage.workflows.get('.github/workflows/verify-skill-routing.yml'), new RegExp(DISCOVERY_COMMAND));
});

test('a dummy suite outside the workflow and the skip manifest fails the contract', () => {
  const dummy = 'skills/design-with-ai/tests/unlisted-dummy.test.mjs';
  const errors = coverageErrors({
    suites: [dummy],
    workflows: new Map([
      ['.github/workflows/verify-skill-routing.yml', 'run: node --test skills/design-with-ai/tests/taste-gate.test.mjs\n'],
    ]),
    skips: new Map(),
  });
  assert.equal(errors.length, 1);
  assert.match(errors[0], new RegExp(dummy.replaceAll('.', '\\.')));
  assert.match(errors[0], /\.github\/workflows\/verify-skill-routing\.yml/);
  assert.match(errors[0], new RegExp(SKIP_MANIFEST.replaceAll('.', '\\.')));
});

test('calibration and taste-receipt suites stay on the discovered Ubuntu run', () => {
  const coverage = loadRepoCoverage(process.cwd());
  const workflow = coverage.workflows.get('.github/workflows/verify-skill-routing.yml');
  for (const file of [
    'skills/design-with-ai/tests/source-calibration.test.mjs',
    'skills/design-with-ai/tests/render-calibration.test.mjs',
    'skills/design-with-ai/tests/taste-evidence-receipt.test.mjs',
  ]) {
    assert.equal(coverage.skips.has(file), false, file);
    assert.equal(executedByWorkflow(workflow, file, coverage.skips), true, file);
  }
  const hidden = new Map(coverage.skips);
  hidden.set('skills/design-with-ai/tests/source-calibration.test.mjs', 'temporarily skipped');
  assert.equal(executedByWorkflow(workflow, 'skills/design-with-ai/tests/source-calibration.test.mjs', hidden), false);
});

test('dropping the previously uncovered helper suite from the skip manifest fails', () => {
  const coverage = loadRepoCoverage(process.cwd());
  const workflows = new Map();
  for (const [file, text] of coverage.workflows) {
    workflows.set(file, text.replaceAll(DISCOVERY_COMMAND, 'node --test skills/design-with-ai/tests/taste-gate.test.mjs'));
  }
  coverage.skips.delete(uncovered);
  const errors = coverageErrors({ ...coverage, workflows });
  assert.match(errors.join('\n'), new RegExp(`${uncovered.replaceAll('.', '\\.')} is neither executed by \\.github/workflows/verify-skill-routing\\.yml nor listed with a reason in ${SKIP_MANIFEST.replaceAll('.', '\\.')}`));
});
