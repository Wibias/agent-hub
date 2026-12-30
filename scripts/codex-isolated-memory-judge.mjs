import { spawn } from 'node:child_process';
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  createIsolatedCodexEnv,
  prepareIsolatedCodexHome,
} from '../memory-engine/codex-memory-behavioral-eval.mjs';
import { resolveCodexJudgeExecutable } from '../memory-engine/codex-judge-executable.mjs';
import {
  parseCodexExecJsonUsage,
} from '../memory-engine/codex-exec-usage.mjs';
import {
  buildCodexIsolatedJudgeExecArgs,
} from '../memory-engine/codex-isolated-judge-exec.mjs';

function nonEmpty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function runProcess(command, args, {
  cwd,
  env,
  input = /** @type {string|null} */ (null),
  deferInput = /** @type {null | ((child:import('node:child_process').ChildProcessWithoutNullStreams)=>void)} */ (null),
  timeoutMs = 120_000,
} = {}) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill('SIGTERM');
      } catch {}
      reject(new Error(command + ' timed out after ' + timeoutMs + 'ms'));
    }, timeoutMs);

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise({
        code,
        signal,
        stdout,
        stderr,
      });
    });

    child.stdin.on('error', () => {});
    if (deferInput) deferInput(child);
    else if (input === null) child.stdin.end();
    else child.stdin.end(input);
  });
}

async function initializeWorkspace(workspace, env, label, timeoutMs = 30_000) {
  await mkdir(workspace, { recursive: true });
  await writeFile(
    join(workspace, 'README.md'),
    '# Isolated Agent Hub ' + label + '\n',
    'utf8',
  );
  const initialized = await runProcess(
    'git',
    ['init', '-b', 'main'],
    {
      cwd: workspace,
      env,
      timeoutMs,
    },
  );
  if (initialized.code !== 0) {
    throw new Error(
      'failed to initialize isolated judge workspace: '
      + initialized.stderr.trim(),
    );
  }
}

export async function createIsolatedCodexJsonJudge({
  workspaceLabel,
  policyVersion,
  model = null,
  reasoningEffort = 'medium',
  env = process.env,
  timeoutMs = 120_000,
  deadlineMs = null,
  sourceCodexHome = (
    process.env.CODEX_HOME
    || join(homedir(), '.codex')
  ),
  executable = process.env.CODEX_BIN || 'codex',
} = {}) {
  if (!nonEmpty(workspaceLabel)) {
    throw new TypeError('workspaceLabel must be a non-empty string');
  }
  if (!nonEmpty(policyVersion)) {
    throw new TypeError('policyVersion must be a non-empty string');
  }
  if (!['low', 'medium', 'high'].includes(reasoningEffort)) {
    throw new TypeError('reasoningEffort must be low, medium, or high');
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) {
    throw new TypeError('timeoutMs must be a positive integer');
  }
  if (!nonEmpty(executable)) {
    throw new TypeError('executable must be a non-empty string');
  }

  if (deadlineMs !== null && !Number.isSafeInteger(deadlineMs)) throw new TypeError('deadlineMs must be a timestamp or null');
  const bounded = (requested) => {
    const ms = deadlineMs === null ? requested : Math.min(requested, deadlineMs - Date.now());
    if (ms < 1) throw Error('Isolated memory judge time budget exhausted');
    return ms;
  };
  bounded(timeoutMs);
  const resolvedCodex = resolveCodexJudgeExecutable({
    env, ...((executable && executable !== 'codex')
      ? { env: { ...env, AGENT_HUB_MEMORY_JUDGE_CODEX_BIN: executable } } : {}),
  });

  const root = await mkdtemp(
    join(tmpdir(), 'agent-hub-' + workspaceLabel.replace(/[^a-z0-9-]+/gi, '-') + '-'),
  );
  const isolatedCodexHome = join(root, 'codex-home');
  const workspace = join(root, 'workspace');

  try {
    const isolation = await prepareIsolatedCodexHome({
      sourceCodexHome,
      isolatedCodexHome,
    });
    if (!isolation.authCopied) {
      throw new Error(
        'isolated memory judge requires an authenticated Codex home containing auth.json',
      );
    }

    const isolatedEnv = createIsolatedCodexEnv(env, isolatedCodexHome);
    await initializeWorkspace(workspace, isolatedEnv, workspaceLabel, bounded(30_000));

    const evaluatorId = [
      'codex',
      model || 'default',
      policyVersion,
    ].join(':');

    let sequence = 0;
    let lastUsage = null;
    /** @typedef {import('node:child_process').ChildProcessWithoutNullStreams} Process */
    /** @type {(ReturnType<typeof launch> & {child?:Process}) | null} */
    let pending = null;
    /** @param {string|null} input @param {null|((child:Process)=>void)} deferInput */
    function launch(input, deferInput = null) {
      const resultPath = join(root, 'result-' + (++sequence) + '.json');
      const args = buildCodexIsolatedJudgeExecArgs({ workspace, resultPath, reasoningEffort, model });
      const execution = runProcess(resolvedCodex.command, [...resolvedCodex.prefixArgs, ...args], {
        cwd: workspace, env: isolatedEnv, input, deferInput, timeoutMs: bounded(timeoutMs),
      });
      return { resultPath, execution };
    }
    function warm() {
      if (pending || sequence) return;
      let child;
      const run = launch(null, value => { child = value; });
      pending = { ...run, child };
      run.execution.catch(() => {}); // observed below, including unused warmups
    }
    const judge = async (prompt) => {
      if (!nonEmpty(prompt)) {
        throw new TypeError('judge prompt must be a non-empty string');
      }
      // Never leak the previous call's usage into telemetry for a failed
      // retry that produced no turn.completed event.
      lastUsage = null;
      const ready = pending;
      pending = null;
      const reuse = ready?.child?.stdin.writable && ready.child.exitCode === null && !ready.child.killed;
      const { resultPath, execution } = reuse ? ready : launch(prompt);
      if (reuse) ready.child?.stdin.end(prompt);
      const executed = await execution;
      if (executed.code !== 0) {
        throw new Error(
          [
            'codex isolated memory judge failed with exit ' + executed.code,
            executed.stderr.trim(),
            executed.stdout.trim(),
          ].filter(Boolean).join(': '),
        );
      }
      lastUsage = parseCodexExecJsonUsage(executed.stdout);
      return readFile(resultPath, 'utf8');
    };

    return {
      judge,
      warm,
      evaluatorId,
      lastUsage() {
        return lastUsage;
      },
      isolation: {
        freshCodexHome: true,
        copiedAuthOnly: isolation.modelConfigCopied !== true,
        inheritedModelRouting: isolation.modelConfigCopied === true,
        inheritedHooks: false,
        inheritedConfig: false,
        inheritedLegacyMemory: false,
        emptyWorkspace: true,
      },
      async close() {
        if (pending) {
          pending.child?.stdin.end();
          await pending.execution.catch(() => {});
          pending = null;
        }
        await rm(root, {
          recursive: true,
          force: true,
        });
      },
    };
  } catch (error) {
    await rm(root, {
      recursive: true,
      force: true,
    }).catch(() => {});
    throw error;
  }
}
