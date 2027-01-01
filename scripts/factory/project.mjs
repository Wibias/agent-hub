import { execFileSync } from '../../lib/spawn.mjs';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { buildBrief, checkPolicy, combineChecks, digest } from './contract.mjs';

export function load(file) {
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size > 1024 * 1024) throw new Error('ordinary bounded JSON required: ' + file);
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function save(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  const temp = file + '.' + randomUUID();
  writeFileSync(temp, JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  renameSync(temp, file);
}

export function git(project, ...args) {
  return execFileSync('git', args, { cwd: project, encoding: 'utf8', windowsHide: true,
    maxBuffer: 8 * 1024 * 1024, timeout: 30000 }).trimEnd();
}

const rev = (project, ref) => git(project, 'rev-parse', '--verify', '--end-of-options', ref + '^{commit}');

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
  const rel = relative(project, root);
  if (!rel || (!rel.startsWith('..') && !/^[a-z]:/i.test(rel) && !/^\.git[\\/]/.test(rel))) {
    throw new Error('keep evidence outside the candidate tree');
  }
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
  const gate = api.runtimeGate({ repository, root, headSha: sha, files, policies, intake: id });
  if (gate.decision !== 'ready' || !gate.approvedRun) throw new Error('verified candidate required: ' + gate.blockers.join(', '));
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
  if (stage === 'staging' && (!opts['integration-ref'] || rev(project, opts['integration-ref']) !== headSha)) {
    throw new Error('staging needs --integration-ref at the exact local integration HEAD');
  }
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
  for (const path of [entry, join(rootPath, 'SKILL.md')]) {
    const file = relative(project, path).replaceAll('\\', '/');
    if (!lstatSync(path).isFile() || relative(path, realpathSync.native(path))) throw new Error('ordinary tracked verifier required');
    git(project, 'ls-files', '--error-unmatch', '--', file);
  }
  const lineage = stage === 'staging' ? approvedCandidate(ctx, data, id, opts.candidate, headSha) : {};
  return { id, selection, gates, policy, stage, lineage, request, base, entry, rootPath,
    deliveryInput: { repository, headSha, files, policies, root, intake: id },
    changed: files.length, dir: join(root, headSha, stage) };
}
