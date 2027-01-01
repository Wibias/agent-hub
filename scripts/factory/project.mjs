import { execFileSync } from '../../lib/spawn.mjs';
import {
  closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { buildBrief, checkPolicy, combineChecks, digest } from './contract.mjs';

const maxJsonBytes = 1024 * 1024;

export function load(file) {
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size > maxJsonBytes) throw new Error('ordinary bounded JSON required: ' + file);
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function save(file, value) {
  const json = JSON.stringify(value, null, 2) + '\n';
  if (Buffer.byteLength(json) > maxJsonBytes) throw new Error('ordinary bounded JSON required: ' + file);
  mkdirSync(dirname(file), { recursive: true });
  const temp = file + '.' + randomUUID();
  const fd = openSync(temp, 'wx', 0o600);
  try {
    try {
      writeFileSync(fd, json);
    } finally {
      closeSync(fd);
    }
    renameSync(temp, file);
  } catch (error) {
    try {
      rmSync(temp, { force: true });
    } catch (cleanup) {
      error.message += '\nTemporary file cleanup failed: ' + cleanup.message;
    }
    throw error;
  }
}

export function git(project, ...args) {
  return execFileSync('git', args, { cwd: project, encoding: 'utf8', windowsHide: true,
    maxBuffer: 8 * 1024 * 1024, timeout: 30000 }).trimEnd();
}

const rev = (project, ref) => git(project, 'rev-parse', '--verify', '--end-of-options', ref + '^{commit}');

function checkEvidenceRoot(project, root) {
  const rel = relative(project, root);
  const outside = isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep);
  if (!outside && !rel.startsWith('.git' + sep)) throw new Error('keep evidence outside the candidate tree');
}

export async function connect(options) {
  const project = realpathSync.native(options.project ?? '.');
  if (relative(project, realpathSync.native(git(project, 'rev-parse', '--show-toplevel')))) throw new Error('project root required');
  const source = options['delivery-root'] ?? fileURLToPath(new URL('../../skills/github-delivery', import.meta.url));
  const scripts = resolve(source, 'scripts');
  const runtime = join(scripts, 'lib/runtime-gate.mjs');
  if (!existsSync(runtime)) throw new Error('Install compatible GitHub Delivery or pass --delivery-root <trusted checkout>');
  const api = await import(pathToFileURL(runtime).href);
  const receipts = await import(pathToFileURL(join(scripts, 'runtime-verification-receipt.mjs')).href);
  const diff = await import(pathToFileURL(join(scripts, 'lib/branch-review-input.mjs')).href);
  const root = resolve(api.evidenceRoot(project));
  checkEvidenceRoot(project, root);
  // A not-yet-created evidence folder can still be below a junction into the checkout.
  let parent = root;
  while (dirname(parent) !== parent && !lstatSync(parent, { throwIfNoEntry: false })) parent = dirname(parent);
  checkEvidenceRoot(project, resolve(realpathSync.native(parent), relative(parent, root)));
  const remote = git(project, 'remote', 'get-url', 'origin');
  const repository = remote.match(/[:/]([^/]+\/[^/]+?)(?:\.git)?$/)?.[1];
  if (!repository) throw new Error('cannot identify origin');
  return { project, root, repository, api, receipts, diff };
}

export function current(project) {
  const headSha = rev(project, 'HEAD');
  if (git(project, 'status', '--porcelain', '--untracked-files=normal')) throw new Error('clean committed HEAD required');
  return headSha;
}

export function intake(ctx, opts) {
  const { project, repository, root, api } = ctx;
  const source = current(project);
  const base = rev(project, opts.base ?? 'HEAD');
  git(project, 'merge-base', '--is-ancestor', base, source);
  const request = load(opts.request);
  const policy = opts.policy ? load(opts.policy) : api.readProjectPolicy(source, project);
  if (!policy || repository !== request.repository) throw new Error('wrong repository or missing policy');
  api.planRuntime({ repository, headSha: source, policies: [null, policy], files: [] });
  checkPolicy(policy, request);
  const data = { source, base, repository, request, policy, created_at: new Date().toISOString() };
  const id = digest(data);
  save(join(root, 'intake', id + '.json'), data);
  return { id, base, source, repository, criteria: request.criteria.length };
}

function approvedCandidate(ctx, intake, id, ref, integration) {
  const { project, repository, root, api, diff } = ctx;
  const sha = rev(project, ref ?? integration);
  git(project, 'merge-base', '--is-ancestor', intake.source, sha);
  // A fast-forward or merge has ancestry. A squash must retain the exact approved tree.
  if (git(project, 'rev-parse', sha + '^{tree}') !== git(project, 'rev-parse', integration + '^{tree}')) {
    git(project, 'merge-base', '--is-ancestor', sha, integration);
  }
  const policies = [intake.base, sha].map(commit => api.readProjectPolicy(commit, project));
  const files = diff.parseNullDelimitedNameStatus(git(project, 'diff', '--name-status', '-z', '--find-renames', intake.base, sha));
  const gate = api.runtimeGate({ repository, root, baseSha: intake.base, headSha: sha, files, policies, intake: id });
  if (gate.decision !== 'ready' || !gate.approvedRun) throw new Error('verified candidate required: ' + gate.blockers.join(', '));
  if (rev(project, ref ?? integration) !== sha) throw new Error('candidate ref changed during verification');
  return { candidate_sha: sha, candidate_run_id: gate.approvedRun };
}

export function plan(ctx, opts) {
  const { project, repository, root, api, diff } = ctx;
  const id = opts.id;
  if (!/^[0-9a-f]{64}$/.test(id)) throw new Error('intake --id required');
  const data = load(join(root, 'intake', id + '.json'));
  if (digest(data) !== id || data.repository !== repository) throw new Error('intake changed');
  const { base, source, request } = data;
  const headSha = current(project);
  const stage = opts.stage ?? 'candidate';
  if (!['candidate', 'staging', 'replay'].includes(stage)) throw new Error('unknown stage');
  const integrationRef = opts['integration-ref'];
  function checkIntegration() {
    if (!integrationRef || rev(project, integrationRef) !== headSha) {
      throw new Error('staging needs --integration-ref at the exact local integration HEAD');
    }
  }
  if (stage === 'staging') checkIntegration();
  git(project, 'merge-base', '--is-ancestor', stage === 'staging' ? base : source, headSha);
  const policies = [base, headSha].map(sha => api.readProjectPolicy(sha, project));
  const [before, policy] = policies;
  if (digest(policy) !== digest(data.policy)) throw new Error('candidate policy differs from frozen intake');
  if (before) checkPolicy(before, request, { baseline: true });
  checkPolicy(policy, request);
  const gates = combineChecks(before, policy);
  const files = diff.parseNullDelimitedNameStatus(git(project, 'diff', '--name-status', '-z', '--find-renames', base, headSha));
  const selection = api.planRuntime({ repository, headSha, files, policies });
  // Requested probes are mandatory even when no path rule matched.
  for (const { feature, id: check } of request.criteria) {
    const ids = Object.hasOwn(selection.features, feature) ? selection.features[feature] : [];
    selection.features[feature] = [...new Set([...ids, check])];
  }
  buildBrief(selection, request, 'plan', stage);
  const entry = join(project, policy.verifier);
  const rootPath = resolve(entry, '../..');
  const tests = gates.flatMap(gate => gate.kind === 'node-test' ? gate.files : []);
  const skill = relative(project, rootPath).replaceAll('\\', '/');
  const inputs = new Set([policy.verifier, skill + '/SKILL.md', skill + '/features/README.md', ...tests]);
  const npmGates = gates.filter(gate => gate.kind === 'npm');
  if (npmGates.length) inputs.add('package.json');
  for (const file of inputs) {
    const path = join(project, file);
    const row = git(project, 'ls-tree', headSha, '--', file);
    if (!/^100(?:644|755) blob /.test(row) || !lstatSync(path, { throwIfNoEntry: false })?.isFile() ||
        relative(path, realpathSync.native(path))) throw new Error('ordinary tracked file required: ' + file);
  }
  if (npmGates.length) {
    const manifest = load(join(project, 'package.json'));
    const committed = JSON.parse(git(project, 'show', headSha + ':package.json'));
    if (digest(manifest) !== digest(committed)) throw new Error('package.json differs from HEAD');
    for (const { script } of npmGates) {
      const command = manifest?.scripts?.[script];
      if (typeof command !== 'string' || !command.trim()) throw new Error('missing npm script: ' + script);
    }
  }
  const candidateRef = opts.candidate ?? headSha;
  function readApproval() {
    const approval = approvedCandidate(ctx, data, id, candidateRef, headSha);
    checkIntegration();
    return approval;
  }
  const lineage = stage === 'staging' ? readApproval() : {};
  function checkCandidate() {
    const latest = readApproval();
    if (latest.candidate_sha !== lineage.candidate_sha || latest.candidate_run_id !== lineage.candidate_run_id) {
      throw new Error('candidate approval changed');
    }
  }
  return { id, selection, gates, policy, stage, lineage, request, base, entry, rootPath,
    checkCandidate: stage === 'staging' ? checkCandidate : undefined,
    deliveryInput: { repository, baseSha: base, headSha, files, policies, root, intake: id },
    changed: files.length, dir: join(root, headSha, stage) };
}
