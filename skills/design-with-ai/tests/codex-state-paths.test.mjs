import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, existsSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { designProjectAuthorityRoot } from '../scripts/codex-state-paths.mjs';
import { recordTurnHook, readTurnContext } from '../scripts/codex-turn-context.mjs';
import { beforeTool } from '../scripts/codex-preedit-guard.mjs';
import { recordNativeGateProof, listRecentNativeGateProofs } from '../scripts/native-gate-proof-index.mjs';
import { appendStopDiagnostic } from '../scripts/stop-diagnostic-journal.mjs';
import { planInstall } from '../scripts/install-codex-stop-gate.mjs';

test('Codex homes isolate turn data, proof hints and journal but retain project locks', () => {
  const root = mkdtempSync(join(tmpdir(), 'dwa-cross-home-'));
  const keys = ['HOME', 'USERPROFILE', 'CODEX_HOME', 'DESIGN_WITH_AI_STOP_DIAGNOSTICS'];
  const original = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  try {
    process.env.HOME = process.env.USERPROFILE = join(root, 'user');
    process.env.DESIGN_WITH_AI_STOP_DIAGNOSTICS = '1';
    mkdirSync(homedir(), { recursive: true });
    const first = join(root, 'codex-a'), second = join(root, 'codex-b');
    const project = join(root, 'project');
    mkdirSync(project);
    const canonical = realpathSync.native(project);
    const event = { cwd: canonical, session_id: 'session-a', turn_id: 'turn-a',
      hook_event_name: 'UserPromptSubmit', prompt: 'Improve UI with design-with-ai.' };
    process.env.CODEX_HOME = first;
    const authority = designProjectAuthorityRoot();
    mkdirSync(authority, { recursive: true });
    const hash = createHash('sha256').update(process.platform === 'win32' ? canonical.toLowerCase() : canonical).digest('hex');
    writeFileSync(join(authority, hash + '.json'), JSON.stringify({
      schemaVersion: 1, id: 'fixture', project: canonical, scratch: root, codex: process.execPath,
      shell: process.execPath, sourceDigest: 'a'.repeat(64), phase: 'EXPLORING',
      session: 'session-a', turn: 'turn-a',
    }));
    assert.equal(recordTurnHook(event).recorded, true);
    assert.ok(readTurnContext(event));
    const executedAt = new Date().toISOString();
    const proofPath = join(canonical, '.design-with-ai', 'proof.json');
    assert.equal(recordNativeGateProof({ sourceRoot: canonical, proofPath, executedAt }).recorded, true);
    assert.equal(appendStopDiagnostic({ event: {}, result: {} }).written, true);
    assert.equal(planInstall().hooksPath, join(first, 'hooks.json'));
    process.env.CODEX_HOME = second;
    assert.equal(designProjectAuthorityRoot(), authority);
    assert.equal(readTurnContext(event), null);
    assert.deepEqual(listRecentNativeGateProofs({ cwd: canonical, startedAt: executedAt }), []);
    assert.equal(existsSync(join(second, 'design-with-ai', 'stop-events.jsonl')), false);
    assert.equal(planInstall().hooksPath, join(second, 'hooks.json'));
    const denied = beforeTool({ ...event, hook_event_name: 'PreToolUse', session_id: 'session-b', tool_name: 'apply_patch' });
    assert.equal(denied.hookSpecificOutput.permissionDecision, 'deny');
    assert.match(denied.hookSpecificOutput.permissionDecisionReason, /another session/);
    process.env.CODEX_HOME = first;
    assert.ok(readTurnContext(event));
    assert.deepEqual(listRecentNativeGateProofs({ cwd: canonical, startedAt: executedAt }), [proofPath]);
    assert.ok(existsSync(join(first, 'design-with-ai', 'stop-events.jsonl')));
    delete process.env.CODEX_HOME;
    assert.equal(designProjectAuthorityRoot(), authority);
    assert.equal(planInstall().hooksPath, join(homedir(), '.codex', 'hooks.json'));
  } finally {
    for (const k of keys) {
      if (original[k] === undefined) delete process.env[k]; else process.env[k] = original[k];
    }
    rmSync(root, { recursive: true, force: true });
  }
});
