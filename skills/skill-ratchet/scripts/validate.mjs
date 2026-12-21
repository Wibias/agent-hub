import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { readdir, readFile, readlink, stat } from 'node:fs/promises';
import path from 'node:path';
import { checkSkill } from './reference-reachability.mjs';
import {
  isInside, normalizeSlash, parseFrontmatter, parseJsonLines, sha256,
} from './shared.mjs';

const REQUIRED_CASES = ['D1', 'D2', 'D3', 'N1', 'N2', 'N3', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6'];
const REQUIRED_EDGE = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'];
const REQUIRED_FIELDS = [
  'id', 'category', 'invocation', 'prompt', 'expected_skill',
  'expected_resources', 'unnecessary_resources', 'assertion_ids', 'scenario',
];

async function nonEmpty(target) {
  try {
    const info = await stat(target);
    return info.isFile() && info.size > 0;
  } catch {
    return false;
  }
}

async function fileExists(target) {
  try {
    return (await stat(target)).isFile();
  } catch {
    return false;
  }
}

async function computeSkillDigest(skillRoot) {
  const hash = createHash('sha256');
  const entries = [];

  async function visit(current) {
    const children = await readdir(current, { withFileTypes: true });
    children.sort((a, b) => a.name.localeCompare(b.name));
    for (const child of children) {
      if (child.name === '.git' || child.name === 'node_modules') continue;
      if (child.name === '.DS_Store' || child.name === 'Thumbs.db') continue;
      const target = path.join(current, child.name);
      const relative = normalizeSlash(path.relative(skillRoot, target));
      if (child.isDirectory()) await visit(target);
      else if (child.isFile()) entries.push({ kind: 'file', relative, target });
      else if (child.isSymbolicLink()) entries.push({ kind: 'symlink', relative, target });
    }
  }

  await visit(skillRoot);
  entries.sort((a, b) => a.relative.localeCompare(b.relative));

  for (const entry of entries) {
    hash.update(entry.kind, 'utf8');
    hash.update('\0');
    hash.update(entry.relative, 'utf8');
    hash.update('\0');
    if (entry.kind === 'symlink') {
      hash.update(await readlink(entry.target), 'utf8');
    } else {
      const contents = await readFile(entry.target);
      hash.update(String(contents.length), 'utf8');
      hash.update('\0');
      hash.update(contents);
    }
    hash.update('\0');
  }
  return { digest: hash.digest('hex'), files: entries.map((entry) => entry.relative) };
}

function verifyReviewedRevision(skillRoot, revision, files, errors) {
  const env = { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1', GIT_OPTIONAL_LOCKS: '0' };
  for (const key of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete env[key];
  const git = (...args) => execFileSync('git', ['-c', 'core.fsmonitor=false', ...args], {
    cwd: skillRoot, env, windowsHide: true, timeout: 15_000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    if (git('cat-file', '-t', revision).trim() !== 'commit') {
      errors.push('Review revision must identify a Git commit');
      return;
    }
    // A worktree diff alone misses untracked files included in the skill digest.
    const tracked = new Set(git('ls-tree', '-r', '-z', '--name-only', revision, '--', '.').split('\0'));
    if (files.some((file) => !tracked.has(file))) {
      errors.push('Review revision does not contain every file in the target skill');
      return;
    }
    git('diff', '--quiet', '--no-ext-diff', '--no-textconv', revision, '--', '.');
  } catch (error) {
    errors.push(error.status === 1
      ? 'Review revision differs from the current target skill'
      : `Cannot verify review revision as a local commit in the target skill repository (${error.code ?? error.status})`);
  }
}

function validateCase(row, label, errors, includeAdded = false) {
  for (const field of REQUIRED_FIELDS) {
    if (!(field in row)) errors.push(`${label} '${row.id || '<no id>'}' missing '${field}'`);
  }
  for (const field of ['id', 'category', 'invocation', 'prompt', 'scenario']) {
    if (typeof row[field] !== 'string' || !row[field].trim()) errors.push(`${label} '${row.id || '<no id>'}' has invalid '${field}'`);
  }
  const nonBlank = (value) => typeof value === 'string' && value.trim().length > 0;
  if (row.expected_skill !== null && !nonBlank(row.expected_skill)) {
    errors.push(`${label} '${row.id}' expected_skill must be a non-empty string or null`);
  }
  for (const field of ['expected_resources', 'unnecessary_resources', 'assertion_ids']) {
    if (!Array.isArray(row[field]) || !row[field].every(nonBlank)) {
      errors.push(`${label} '${row.id}' '${field}' must be an array of non-empty strings`);
    }
  }
  if (!row.assertion_ids?.length) errors.push(`${label} '${row.id || '<no id>'}' requires at least one assertion ID`);
  if (includeAdded && (typeof row.added !== 'string' || !row.added.trim())) errors.push(`${label} '${row.id || '<no id>'}' missing 'added'`);
  const categories = ['config', 'must-trigger', 'must-not-trigger', 'explicit-invocation', 'implicit-invocation', 'routing', 'adversarial', 'regression'];
  if (!categories.includes(row.category)) errors.push(`${label} '${row.id}' has invalid category '${row.category}'`);
  if (!['n/a', 'explicit', 'implicit'].includes(row.invocation)) errors.push(`${label} '${row.id}' has invalid invocation '${row.invocation}'`);

  if ('trials' in row) {
    if (!Number.isInteger(row.trials) || row.trials < 1) errors.push(`${label} '${row.id}' trials must be a positive integer`);
    const threshold = row.pass_threshold ?? row.trials;
    if (!Number.isInteger(threshold) || threshold < 1) errors.push(`${label} '${row.id}' pass_threshold must be a positive integer`);
    if (Number.isInteger(row.trials) && Number.isInteger(threshold) && threshold > row.trials) errors.push(`${label} '${row.id}' pass_threshold cannot exceed trials`);
  } else if ('pass_threshold' in row) {
    errors.push(`${label} '${row.id}' pass_threshold requires trials`);
  }
}

function resultMap(rows = []) {
  return new Map(rows.map((row) => [row.id, row]));
}

async function readReceipt(runDir, filename, errors) {
  const target = path.join(runDir, filename);
  try {
    const info = await stat(target);
    if (!info.isFile()) throw new Error('not a file');
    const receipt = JSON.parse(await readFile(target, 'utf8'));
    if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)) {
      errors.push(`review receipt '${filename}' must be a JSON object`);
      return null;
    }
    return receipt;
  } catch (error) {
    errors.push(`review receipt missing '${filename}': ${error.message}`);
    return null;
  }
}

function modelId(receipt) {
  return typeof receipt?.model === 'string' ? receipt.model.trim().toLowerCase() : '';
}

function validateReceipt(receipt, slotName, metadata, dataCases, expectedSkillDigest, errors) {
  if (!receipt) return;
  if (receipt.skill !== metadata.name) errors.push(`${slotName} review skill '${receipt.skill}' does not match '${metadata.name}'`);
  if (receipt.slot !== slotName) errors.push(`${slotName} review has slot '${receipt.slot}', expected '${slotName}'`);
  const model = modelId(receipt);
  if (!model || /^(?:unknown|placeholder|model[-_ ]?[ab12]?)$/.test(model)) {
    errors.push(`${slotName} review lacks a concrete model`);
  }
  if (typeof receipt.revision !== 'string' || !/^[0-9a-f]{40}$/i.test(receipt.revision)) {
    errors.push(`${slotName} review requires the full 40-character Git revision`);
  }
  if (typeof receipt.skill_digest !== 'string' || !/^[0-9a-f]{64}$/i.test(receipt.skill_digest)) {
    errors.push(`${slotName} review requires a 64-character skill_digest`);
  } else if (receipt.skill_digest.toLowerCase() !== expectedSkillDigest) {
    errors.push(`${slotName} review skill_digest does not match the current target skill`);
  }
  if (receipt.result !== 'pass') errors.push(`${slotName} review is '${receipt.result}', expected pass`);
  if (!Array.isArray(receipt.findings)) errors.push(`${slotName} review findings must be an array`);

  const rows = Array.isArray(receipt.cases) ? receipt.cases : [];
  if (!Array.isArray(receipt.cases)) errors.push(`${slotName} review cases must be an array`);
  const expectedIds = dataCases.map((row) => row.id);
  const expected = new Set(expectedIds);
  const reviewed = new Map();
  for (const row of rows) {
    if (typeof row?.id !== 'string' || !row.id.trim()) {
      errors.push(`${slotName} review case requires a non-empty ID`);
      continue;
    }
    if (!expected.has(row.id)) errors.push(`${slotName} review contains undeclared case '${row.id}'`);
    if (reviewed.has(row.id)) errors.push(`${slotName} review has duplicate case '${row.id}'`);
    reviewed.set(row.id, row);
  }
  for (const id of expectedIds) {
    const row = reviewed.get(id);
    if (!row) {
      errors.push(`${slotName} review missing case '${id}'`);
      continue;
    }
    if (row.result !== 'pass') errors.push(`${slotName} review case '${id}' is '${row.result}', expected pass`);
    if (typeof row.note !== 'string' || !row.note.trim()) errors.push(`${slotName} review case '${id}' requires a concise evidence note`);
  }
}

export async function validateSkill(options) {
  const errors = [];
  const warnings = [];
  const skillRoot = path.resolve(options.skillRoot || '');
  const skillMdPath = path.join(skillRoot, 'SKILL.md');
  if (!(await nonEmpty(skillMdPath))) {
    return { ok: false, mode: options.runEvidence ? 'complete' : 'structural', skill_root: skillRoot, errors: [`SKILL.md missing or empty: ${skillMdPath}`], warnings };
  }

  const skillText = await readFile(skillMdPath, 'utf8');
  let skillDigest = null;
  let skillFiles = [];
  try {
    const snapshot = await computeSkillDigest(skillRoot);
    skillDigest = snapshot.digest;
    skillFiles = snapshot.files;
  } catch (error) {
    errors.push(`Could not compute skill_digest: ${error.message}`);
  }
  const metadata = parseFrontmatter(skillText);
  if (!metadata.name) errors.push('SKILL.md frontmatter missing name');
  if (!metadata.description) errors.push('SKILL.md frontmatter missing description');
  if (metadata.name && metadata.name !== path.basename(skillRoot)) errors.push(`Skill name '${metadata.name}' does not match folder '${path.basename(skillRoot)}'`);

  const referenceMatch = skillText.match(/<!--\s*eval:references\s*-->([\s\S]*?)<!--\s*\/eval:references\s*-->/);
  const declaredRefs = [];
  if (!referenceMatch) errors.push('SKILL.md missing eval:references block');
  else {
    for (const line of referenceMatch[1].split(/\r?\n/)) {
      const match = line.trim().match(/^-\s+((?:references\/[^\s]+)|(?:tests\/evals\/[^\s]+))/);
      if (match) declaredRefs.push(match[1]);
    }
    if (!declaredRefs.length) errors.push('eval:references block is empty');
  }
  for (const reference of declaredRefs) {
    const parts = normalizeSlash(reference).split('/');
    const validDepth = (parts[0] === 'references' && parts.length === 2)
      || (parts[0] === 'tests' && parts[1] === 'evals' && parts.length === 3);
    if (!validDepth) errors.push(`Declared path has invalid depth: ${reference}`);
    const target = path.join(skillRoot, reference);
    const mayBeEmpty = normalizeSlash(reference) === 'tests/evals/regression-cases.jsonl';
    if (mayBeEmpty ? !(await fileExists(target)) : !(await nonEmpty(target))) {
      errors.push(`Declared path missing or empty: ${reference}`);
    }
  }

  const casesPath = path.join(skillRoot, 'tests', 'evals', 'cases.jsonl');
  const regressionPath = path.join(skillRoot, 'tests', 'evals', 'regression-cases.jsonl');
  const lockPath = path.join(skillRoot, 'tests', 'evals', 'regression-lock.json');
  const caseText = (await nonEmpty(casesPath)) ? await readFile(casesPath, 'utf8') : '';
  if (!caseText) errors.push('tests/evals/cases.jsonl missing or empty');
  const cases = parseJsonLines(caseText, 'cases.jsonl', errors);
  const configRows = cases.filter((row) => row.id === 'model_config');
  if (configRows.length !== 1) errors.push('cases.jsonl must contain exactly one model_config row');
  else {
    const config = configRows[0];
    if (config.category !== 'config' || !config.strong_model_hint || !config.weaker_model_hint) errors.push('model_config is incomplete');
  }
  const dataCases = cases.filter((row) => row.id !== 'model_config');
  const byId = resultMap(dataCases);
  for (const required of REQUIRED_CASES) if (!byId.has(required)) errors.push(`cases.jsonl missing required ID '${required}'`);
  if (!dataCases.some((row) => /^E\d+$/.test(row.id))) errors.push('cases.jsonl requires at least one E* case');
  for (const row of dataCases) {
    validateCase(row, 'cases.jsonl', errors);
    if (/^A\d+$/.test(row.id) && !REQUIRED_EDGE.includes(row.id)) errors.push(`Reserved adversarial ID not allowed: ${row.id}`);
    if (/^ADV/.test(row.id)) errors.push(`Reserved ADV prefix not allowed: ${row.id}`);
  }
  const dCases = dataCases.filter((row) => /^D[1-3]$/.test(row.id));
  if (!dCases.some((row) => row.invocation === 'explicit')) errors.push('D-series lacks explicit invocation');
  if (!dCases.some((row) => row.invocation === 'implicit')) errors.push('D-series lacks implicit invocation');

  const hasRegressionFile = await fileExists(regressionPath);
  if (!hasRegressionFile) errors.push('regression-cases.jsonl missing');
  const regressionText = hasRegressionFile ? await readFile(regressionPath, 'utf8') : '';
  const regressions = regressionText.trim() ? parseJsonLines(regressionText, 'regression-cases.jsonl', errors) : [];
  for (const row of regressions) validateCase(row, 'regression-cases.jsonl', errors, true);
  let lock = [];
  try {
    lock = JSON.parse(await readFile(lockPath, 'utf8'));
    if (!Array.isArray(lock)) throw new Error('root must be an array');
  } catch (error) {
    lock = [];
    errors.push(`regression-lock.json invalid: ${error.message}`);
  }
  const rawRegressionLines = regressionText.split(/\r?\n/).filter((line) => line.trim());
  if (lock.length !== rawRegressionLines.length) errors.push('regression lock count differs from retained cases');
  for (const line of rawRegressionLines) {
    try {
      const row = JSON.parse(line);
      const entry = lock.find((candidate) => candidate?.id === row.id);
      if (!entry) errors.push(`regression lock missing '${row.id}'`);
      else if (entry.sha256 !== sha256(line)) errors.push(`retained regression '${row.id}' was mutated`);
    } catch (error) {
      errors.push(`regression-cases.jsonl invalid: ${error.message}`);
    }
  }

  if (options.runEvidence) {
    const runDir = path.resolve(options.runEvidence);
    if (!isInside(tmpdir(), runDir)) errors.push(`Run evidence must be inside OS temp: ${runDir}`);
    try {
      if (!(await stat(runDir)).isDirectory()) errors.push(`Run evidence must be a directory containing strong.json and weaker.json: ${runDir}`);
    } catch (error) {
      errors.push(`Run evidence directory missing: ${error.message}`);
    }

    const strong = await readReceipt(runDir, 'strong.json', errors);
    const weaker = await readReceipt(runDir, 'weaker.json', errors);
    validateReceipt(strong, 'strong', metadata, dataCases, skillDigest, errors);
    validateReceipt(weaker, 'weaker', metadata, dataCases, skillDigest, errors);

    if (modelId(strong) && modelId(strong) === modelId(weaker)) {
      errors.push('strong and weaker reviews must use distinct concrete models');
    }
    if (strong?.revision && weaker?.revision && strong.revision !== weaker.revision) {
      errors.push('strong and weaker reviews must cover the same committed revision');
    }
    if (typeof strong?.skill_digest === 'string' && typeof weaker?.skill_digest === 'string'
      && strong.skill_digest.toLowerCase() !== weaker.skill_digest.toLowerCase()) {
      errors.push('strong and weaker reviews must cover the same skill_digest');
    }
    if (!errors.length) verifyReviewedRevision(skillRoot, strong.revision, skillFiles, errors);
  }

  errors.push(...checkSkill(skillRoot));

  return {
    ok: errors.length === 0,
    mode: options.runEvidence ? 'complete' : 'structural',
    skill_root: skillRoot,
    declared_references: declaredRefs.length,
    case_count: dataCases.length,
    regression_count: regressions.length,
    skill_digest: skillDigest,
    errors,
    warnings,
  };
}
