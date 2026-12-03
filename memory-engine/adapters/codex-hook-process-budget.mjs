import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const MEMORY_HOOK_BUDGET_MS = 22_000;
const MAX_OUTPUT_BYTES = 1024 * 1024;
const workerScript = fileURLToPath(new URL('./codex-hook-cli.mjs', import.meta.url));

/**
 * Isolate the prompt-time operation so synchronous Git/SQLite stalls cannot
 * consume the host's 30-second hook budget. A timeout is not a successful
 * mutation receipt; the caller must not retry a command automatically.
 */
export function runBoundedMemoryHookProcess({
  event, args = [], timeoutMs = MEMORY_HOOK_BUDGET_MS,
  workerPath = workerScript, env = process.env,
} = {}) {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > MEMORY_HOOK_BUDGET_MS) {
    throw new RangeError('Invalid memory hook time budget');
  }
  return new Promise((resolve) => {
    const deadline = Date.now() + timeoutMs;
    const child = spawn(process.execPath, [
      workerPath, '--internal-hook-worker', String(deadline), ...args,
    ], { env, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    let settled = false;
    let size = 0;
    const chunks = [];
    const finish = (result, stop = false) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (stop) {
        try { child.kill(); } catch {}
        child.stdin.destroy();
        child.stdout.destroy();
        child.unref();
      }
      resolve(result);
    };
    const timer = setTimeout(() => finish({ status: 'timeout', output: null }, true), timeoutMs);
    child.on('error', () => finish({ status: 'failed', output: null }, true));
    child.stdin.on('error', () => {});
    child.stdout.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_OUTPUT_BYTES) {
        finish({ status: 'failed', output: null }, true);
      } else {
        chunks.push(chunk);
      }
    });
    child.on('close', code => {
      if (settled) return;
      if (code !== 0) return finish({ status: 'failed', output: null });
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        const output = raw ? JSON.parse(raw) : null;
        if (output !== null && (typeof output !== 'object' || Array.isArray(output))) {
          throw new TypeError('Invalid hook response');
        }
        finish({ status: 'ok', output });
      } catch {
        finish({ status: 'failed', output: null });
      }
    });
    child.stdin.end(JSON.stringify(event));
  });
}
