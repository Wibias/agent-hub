// Classifies declared, evidence-linked observations. It does not discover
// affected files, authenticate evidence, or certify visual quality.
const HIGH = new Set([
  'NEW_SURFACE', 'NEW_OVERLAY', 'PRIMARY_INTERACTION', 'SCENE_CHANGE',
  'CAMERA_MOVEMENT', 'SEMANTIC_DUPLICATION', 'MAJOR_SHARED_IMPACT',
  'RESULT_REVEAL', 'REPEATED_STRUCTURAL_COMPLAINT', 'STRUCTURAL_REDESIGN'
]);
const MEDIUM = new Set([
  'CONTROL_GRAMMAR', 'ASSET_PRESENTATION', 'COMPOSITION_CHANGE',
  'INTERACTION_CHANGE', 'MOTION_CHANGE', 'SHARED_IMPACT'
]);
const LOW = new Set(['ISOLATED_MECHANICAL', 'MATCHING_ADDITION']);
const text = value => typeof value === 'string' && value.trim().length > 0;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const requireInput = (condition, message) => {
  if (!condition) throw new TypeError(message);
};

export function classifyDesignRisk(input) {
  requireInput(record(input), 'Expected design risk input object');
  const {visualImpact, affectedScope: scope, baseline, observations} = input;
  requireInput(['NONE', 'VISIBLE', 'UNKNOWN'].includes(visualImpact), 'Invalid visualImpact');
  requireInput(record(scope) && ['COMPLETE', 'UNKNOWN'].includes(scope.status) &&
    Array.isArray(scope.targets) && scope.targets.every(text) &&
    new Set(scope.targets).size === scope.targets.length, 'Invalid affectedScope');
  requireInput(Array.isArray(observations), 'Expected observations array');
  for (const observation of observations) {
    requireInput(record(observation) && text(observation.evidenceRef) &&
      (HIGH.has(observation.kind) || MEDIUM.has(observation.kind) || LOW.has(observation.kind)),
      'Invalid evidence-linked observation');
  }
  if (baseline !== undefined) {
    requireInput(record(baseline) && ['INSPECTED', 'NOT_EXISTING', 'UNKNOWN'].includes(baseline.status) &&
      ['SOUND', 'WEAK', 'UNKNOWN'].includes(baseline.composition), 'Invalid baseline');
  }

  const triggers = new Set(observations.map(item => item.kind));
  const blockers = [];
  if (scope.status !== 'COMPLETE' || !text(scope.evidenceRef)) blockers.push('IMPACT_UNVERIFIED');
  if (visualImpact === 'UNKNOWN') blockers.push('VISUAL_IMPACT_UNKNOWN');

  let level;
  if (visualImpact === 'NONE') {
    if (scope.targets.length || observations.length || baseline?.composition === 'WEAK') {
      blockers.push('CONTRADICTORY_NO_IMPACT');
    }
    level = 'NONE';
  } else {
    if (!scope.targets.length) blockers.push('MISSING_TARGETS');
    if (!observations.length) blockers.push('NO_CLASSIFIED_OBSERVATION');
    if (!baseline || !text(baseline.evidenceRef) || baseline.status === 'UNKNOWN') {
      blockers.push('BASELINE_UNVERIFIED');
    } else if (baseline.status === 'NOT_EXISTING') {
      if (!triggers.has('NEW_SURFACE') || baseline.composition !== 'UNKNOWN') blockers.push('INVALID_ABSENT_BASELINE');
    } else if (baseline.composition === 'UNKNOWN') {
      blockers.push('COMPOSITION_UNVERIFIED');
    }
    if (baseline?.composition === 'WEAK') triggers.add('WEAK_COMPOSITION');
    level = [...triggers].some(kind => HIGH.has(kind) || kind === 'WEAK_COMPOSITION') ? 'HIGH'
      : [...triggers].some(kind => MEDIUM.has(kind)) ? 'MEDIUM' : 'LOW';
  }
  if (blockers.length) level = 'HIGH';
  const structural = level === 'HIGH' || level === 'MEDIUM';
  return {
    level,
    status: blockers.length ? 'BLOCKED' : 'CLASSIFIED',
    triggers: [...triggers].sort(),
    blockers,
    requirements: {
      scopedRender: level !== 'NONE',
      conceptComparison: structural,
      independentExperienceReview: structural,
      representativeComparison: level === 'HIGH'
    }
  };
}

// CLI keeps blocked classifications distinct from invalid inputs.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 4 || process.argv[2] !== '--input') {
      throw new TypeError('Usage: classify-design-risk.mjs --input <risk-input.json>');
    }
    const result = classifyDesignRisk(JSON.parse(readFileSync(process.argv[3], 'utf8')));
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.status === 'BLOCKED' ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
