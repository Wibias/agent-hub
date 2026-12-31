import { spawn } from '../../lib/spawn.mjs';
import { readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { canonicalizeGitRemote, canonicalizeLocalGitProjectId } from '../repository-identity.mjs';
import { readCodexMemory } from './codex-readonly-memory-mcp.mjs';
import {
  defaultGlobalMemoryScopePath, loadGlobalMemoryScope, readGlobalCodexMemory,
} from './codex-global-memory-scope.mjs';

function git(cwd, args, allowMissing = false) {
  return new Promise((resolve, reject) => {
    const child = spawn('git', args, {
      cwd, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'],
    });
    let text = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      if (text.length + chunk.length > 65536) child.kill();
      else text += chunk;
    });
    child.stdout.on('error', reject);
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0 && !child.killed) resolve(text.trim());
      else if (allowMissing && code === 1 && !child.killed) resolve('');
      else reject(new Error('git_context_unavailable'));
    });
  });
}

async function observe(cwd) {
  const identity = async () => {
    const local = await git(cwd, ['config', '--local', '--get', 'agent-hub.project-id'], true);
    return local ? canonicalizeLocalGitProjectId(local)
      : canonicalizeGitRemote(await git(cwd, ['remote', 'get-url', 'origin']));
  };
  const [context, projectId] = await Promise.allSettled([
    git(cwd, ['rev-parse', '--show-toplevel', '--absolute-git-dir', 'HEAD', '--symbolic-full-name', 'HEAD']),
    identity(),
  ]);
  if (context.status !== 'fulfilled' || projectId.status !== 'fulfilled') return null;
  const [repoPath, gitDir, revisionSha, ref, ...extra] = context.value.split(/\r?\n/);
  if (!projectId.value || extra.length || !/^[a-f0-9]{40}$/i.test(revisionSha)
      || !ref?.startsWith('refs/heads/') || !ref.slice(11)) return null;
  if (readFileSync(join(gitDir, 'HEAD'), 'utf8').trim() !== 'ref: ' + ref) return null;
  return {
    project: { root: realpathSync(repoPath), project_id: projectId.value, repo_identity: projectId.value },
    head: join(gitDir, 'HEAD'), ref,
    git: { repoPath, branch: ref.slice(11), revisionSha },
  };
}

export async function readGlobalCodexMemoryAsync({
  cwd, query, maxItems, scopePath = defaultGlobalMemoryScopePath(),
}) {
  const args = { cwd, query, maxItems, scopePath };
  if (typeof cwd !== 'string' || !isAbsolute(cwd)) return readGlobalCodexMemory(args);
  for (let attempt = 0; attempt < 3; attempt++) {
    let scope;
    try {
      scope = loadGlobalMemoryScope(scopePath);
    } catch {
      return { status: 'scope_invalid', items: [], read_only: true };
    }
    if (!scope) return { status: 'scope_not_configured', items: [], read_only: true };

    const before = await observe(cwd).catch(() => null);
    if (before) {
      const after = await observe(cwd).catch(() => null);
      if (!isDeepStrictEqual(before, after)) continue;
    }
    // Retain the canonical resolver for repositories without origin, detached
    // checkouts and unsupported Git output. Never reuse a previous result.
    const result = before ? readGlobalCodexMemory({
      ...args,
      describe: () => before.project,
      read: options => readCodexMemory({ ...options, gitResolver: () => before.git }),
    }) : readGlobalCodexMemory(args);

    if (before) {
      try {
        if (readFileSync(before.head, 'utf8').trim() !== 'ref: ' + before.ref) continue;
      } catch {
        continue;
      }
    } else if (result.items.length && !isDeepStrictEqual(result, readGlobalCodexMemory(args))) {
      continue;
    }
    try {
      if (isDeepStrictEqual(scope, loadGlobalMemoryScope(scopePath))) return result;
    } catch {
      return { status: 'scope_invalid', items: [], read_only: true };
    }
  }
  return { status: 'memory_read_failed', stage: 'project_context', items: [], read_only: true };
}
