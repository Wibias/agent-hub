import assert from 'node:assert/strict';
import test from 'node:test';
import {
  coverageErrors,
  DISCOVERY_COMMAND,
  executedByWorkflow,
  loadRepoCoverage,
  SKIP_MANIFEST,
} from '../../scripts/video-production-ci-suites.mjs';

const uncovered = 'skills/video-production/tests/test_temporal_quality.py';
const allowedSkips = new Set([
  'skills/video-production/scripts/test_captions.py',
  'skills/video-production/tests/bake-character-performance.test.mjs',
  'skills/video-production/tests/test-post.py',
  'skills/video-production/tests/test_blendqueue.py',
  'skills/video-production/tests/test_camera_diagnosis.py',
  'skills/video-production/tests/test_camera_validation.py',
  'skills/video-production/tests/test_character_motion_audit.py',
  'skills/video-production/tests/test_fit_contacts.py',
  'skills/video-production/tests/test_pose_capture.py',
  'skills/video-production/tests/test_recompose_passes.py',
  'skills/video-production/tests/test_render_resume.py',
  'skills/video-production/tests/test_shot_color.py',
  'skills/video-production/tests/test_stereo_calibration.py',
  'skills/video-production/tests/test_stereo_sync.py',
  'skills/video-production/tests/test_temporal_quality.py',
  'skills/video-production/tests/verify-character-performance.mjs',
  'skills/video-production/tests/verify-stereo-timing.py',
]);

test('every video-production suite is executed or skipped with a reason', () => {
  const coverage = loadRepoCoverage(process.cwd());
  assert.deepEqual(coverageErrors({ ...coverage, allowedSkips }), []);
  assert.match(coverage.workflows.get('.github/workflows/verify-skill-routing.yml'), new RegExp(DISCOVERY_COMMAND));
});

test('a dummy suite outside the workflow and the skip manifest fails the contract', () => {
  const dummy = 'skills/video-production/tests/unlisted-dummy.test.mjs';
  const errors = coverageErrors({
    suites: [dummy],
    workflows: new Map([
      ['.github/workflows/verify-skill-routing.yml', 'run: node --test skills/video-production/tests/voxel-shot.test.mjs\n'],
    ]),
    skips: new Map(),
    allowedSkips,
  });
  assert.equal(errors.length, 1);
  assert.match(errors[0], new RegExp(dummy.replaceAll('.', '\\.')));
  assert.match(errors[0], /\.github\/workflows\/verify-skill-routing\.yml/);
  assert.match(errors[0], new RegExp(SKIP_MANIFEST.replaceAll('.', '\\.')));
});

test('portable caption-free suites stay on the discovered Ubuntu run', () => {
  const coverage = loadRepoCoverage(process.cwd());
  const workflow = coverage.workflows.get('.github/workflows/verify-skill-routing.yml');
  for (const file of [
    'skills/video-production/tests/voxel-shot.test.mjs',
    'skills/video-production/tests/unreal-shot.test.mjs',
    'skills/video-production/tests/test_clock.py',
  ]) {
    assert.equal(coverage.skips.has(file), false, file);
    assert.equal(executedByWorkflow(workflow, file, coverage.skips), true, file);
  }
  const hidden = new Map(coverage.skips);
  hidden.set('skills/video-production/tests/voxel-shot.test.mjs', 'temporarily skipped');
  assert.equal(executedByWorkflow(workflow, 'skills/video-production/tests/voxel-shot.test.mjs', hidden), false);
});

test('dropping the previously uncovered temporal-quality suite from the skip manifest fails', () => {
  const coverage = loadRepoCoverage(process.cwd());
  const workflows = new Map();
  for (const [file, text] of coverage.workflows) {
    workflows.set(file, text.replaceAll(DISCOVERY_COMMAND, 'node --test skills/video-production/tests/voxel-shot.test.mjs'));
  }
  coverage.skips.delete(uncovered);
  const errors = coverageErrors({ ...coverage, workflows, allowedSkips });
  assert.match(errors.join('\n'), new RegExp(`${uncovered.replaceAll('.', '\\.')} is neither executed by \\.github/workflows/verify-skill-routing\\.yml nor listed with a reason in ${SKIP_MANIFEST.replaceAll('.', '\\.')}`));
});

test('a new skip entry fails so the skip manifest can only shrink', () => {
  const coverage = loadRepoCoverage(process.cwd());
  coverage.skips.set('skills/video-production/tests/voxel-shot.test.mjs', 'temporarily skipped');
  const errors = coverageErrors({ ...coverage, allowedSkips });
  assert.match(errors.join('\n'), /skills\/video-production\/tests\/voxel-shot\.test\.mjs is a new skip in skills\/video-production\/tests\/ci-skip\.json/);
  assert.match(errors.join('\n'), /The skip manifest can only shrink/);
  assert.match(errors.join('\n'), new RegExp(DISCOVERY_COMMAND.replaceAll('.', '\\.')));
});
