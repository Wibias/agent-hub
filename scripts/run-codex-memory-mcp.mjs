#!/usr/bin/env node
import { readGlobalCodexMemoryAsync } from '../memory-engine/adapters/codex-async-read.mjs';
import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveCodexMemoryMcp } from '../memory-engine/adapters/codex-readonly-memory-mcp.mjs';
import { readScopedProtectedLabMemory } from '../memory-engine/adapters/codex-protected-claim-pipe.mjs';
import { readScopedUserDirectCi } from '../memory-engine/adapters/codex-protected-user-ci-mcp.mjs';
import { readScopedCiOneShot } from '../memory-engine/adapters/codex-ci-one-shot-read.mjs';
import {
  defaultGlobalMemoryScopePath, readGlobalCodexMemory,
} from '../memory-engine/adapters/codex-global-memory-scope.mjs';

/** Old explicitly pinned project mode is preserved.
 * Global mode never accepts --cwd: the Codex runtime chooses process.cwd()
 * when launching a local stdio MCP server without configured cwd.
 */
export function parseMemoryMcpArgs(argv) {
  if (Array.isArray(argv) && argv.length === 2 && argv[0] === '--cwd'
    && typeof argv[1] === 'string' && isAbsolute(argv[1])) {
    return { mode: 'pinned_project', cwd: resolve(argv[1]) };
  }
  if (Array.isArray(argv)
    && (argv.length === 1 || argv.length === 3)
    && (argv[0] === '--global' || argv[0] === '--global-async')
    && (argv.length === 1 || (argv[1] === '--scope'
      && typeof argv[2] === 'string' && isAbsolute(argv[2])))) {
    return { mode: argv[0] === '--global' ? 'global_scoped' : 'global_async',
      scopePath: argv.length === 3 ? resolve(argv[2]) : defaultGlobalMemoryScopePath() };
  }
  if (Array.isArray(argv) && argv.length === 3
    && argv[0] === '--ci-one-shot-read' && argv[1] === '--pin'
    && typeof argv[2] === 'string' && isAbsolute(argv[2])) {
    return { mode: 'ci_one_shot_read', pinPath: resolve(argv[2]) };
  }
  if (Array.isArray(argv) && argv.length === 5
    && argv[0] === '--ci-user-direct-read'
    && argv[1] === '--scope' && typeof argv[2] === 'string'
    && isAbsolute(argv[2]) && argv[3] === '--pin'
    && typeof argv[4] === 'string' && isAbsolute(argv[4])) {
    return { mode: 'ci_user_direct_read',
      scopePath: resolve(argv[2]), pinPath: resolve(argv[4]) };
  }
  if (Array.isArray(argv) && argv.length === 5
    && argv[0] === '--lab-protected-read'
    && argv[1] === '--scope' && typeof argv[2] === 'string'
    && isAbsolute(argv[2]) && argv[3] === '--pin'
    && typeof argv[4] === 'string' && isAbsolute(argv[4])) {
    return { mode: 'protected_lab_read', scopePath: resolve(argv[2]),
      pinPath: resolve(argv[4]) };
  }
  throw new Error('Usage: --global|--global-async [--scope ABS_SCOPE] OR --cwd ABS_REPO OR --lab-protected-read --scope ABS_SCOPE --pin ABS_ADMIN_PIN OR --ci-user-direct-read --scope ABS_SCOPE --pin ABS_ADMIN_PIN OR --ci-one-shot-read --pin ABS_ADMIN_PIN (CI ONLY)');
}

export async function runMemoryMcp(args, {
  hostCwd = process.cwd(), input = process.stdin, output = process.stdout,
} = {}) {
  const opts = parseMemoryMcpArgs(args);
  if (opts.mode === 'pinned_project') {
    return serveCodexMemoryMcp({ cwd: opts.cwd, input, output });
  }
  if (opts.mode === 'ci_one_shot_read') {
    return serveCodexMemoryMcp({
      cwd: hostCwd, input, output, env: {},
      toolFlavor: 'ci_one_shot',
      recall: ({ query, maxItems }) => readScopedCiOneShot({
        query, maxItems, pinPath: opts.pinPath,
      }),
    });
  }
  if (opts.mode === 'ci_user_direct_read') {
    return serveCodexMemoryMcp({
      cwd: hostCwd, input, output, env: {},
      recall: ({ cwd, query, maxItems }) => readScopedUserDirectCi({
        cwd, query, maxItems,
        scopePath: opts.scopePath, pinPath: opts.pinPath,
      }),
    });
  }
  if (opts.mode === 'protected_lab_read') {
    return serveCodexMemoryMcp({
      cwd: hostCwd, input, output, env: {},
      recall: ({ cwd, query, maxItems }) => readScopedProtectedLabMemory({
        cwd, query, maxItems,
        scopePath: opts.scopePath, pinPath: opts.pinPath,
      }),
    });
  }
  const reader = opts.mode === 'global_async' ? readGlobalCodexMemoryAsync : readGlobalCodexMemory;
  return serveCodexMemoryMcp({
    cwd: hostCwd, input, output, env: {},
    discovery: true, parallelReads: opts.mode === 'global_async',
    recall: ({ cwd, query, maxItems }) => reader({
      cwd, query, maxItems, scopePath: opts.scopePath,
    }),
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    await runMemoryMcp(process.argv.slice(2));
  } catch {
    process.stderr.write('AgentHub read-only memory MCP could not start.\n');
    process.exitCode = 1;
  }
}
