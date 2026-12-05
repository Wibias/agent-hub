import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { inspectAgentRuntime } from '../../scripts/inspect-agent-runtime.mjs';
import { watchdogStatePath } from '../../skills/github-delivery/scripts/lib/watchdog-state-store.mjs';

test('runtime report distinguishes frontend, historical activation and live enforcement', () => {
  const root = mkdtempSync(join(tmpdir(), 'runtime-inspect-'));
  try {
    const home = join(root, 'codex');
    const receipt = join(home, 'github-delivery', 'watchdog-activation.json');
    mkdirSync(dirname(receipt), { recursive: true });
    writeFileSync(receipt, JSON.stringify({ schemaVersion: 1, mode: 'stream', degradationReason: null, launcherPath: null, hookTrustVerified: true }));
    writeFileSync(join(home, 'hooks.json'), JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: 'command', command: 'node C:/fixture/codex-watchdog-hook.mjs' }] }] } }));
    const scope = { sessionId: 'fixture-session', turnId: 'fixture-turn', agentId: 'main' };
    const stateRoot = join(root, 'state');
    const state = watchdogStatePath(stateRoot, scope);
    mkdirSync(dirname(state), { recursive: true });
    writeFileSync(state, JSON.stringify({ watchdog: { schemaVersion: 2, consecutiveEvidenceAttempts: 7, executionProgressCount: 2, reads: { hidden: 'SECRET_FIXTURE_MARKER' } } }));
    const report = inspectAgentRuntime({ frontend: 't3-code', codexHome: home, stateRoot, ...scope });
    assert.equal(report.runtime, 'codex');
    assert.equal(report.capabilityEvidence, 'lab-observed');
    assert.equal(report.watchdog.receiptMode, 'stream');
    assert.equal(report.watchdog.liveEnforcement, 'unverified');
    assert.equal(report.watchdog.hookTrustNow, 'unverified');
    assert.deepEqual(report.watchdog.configuredEvents, ['Stop']);
    assert.equal(report.watchdog.progress.evidenceAttempts, 7);
    assert.doesNotMatch(JSON.stringify(report), /SECRET_FIXTURE_MARKER|fixture-session|fixture-turn/);
    const missing = inspectAgentRuntime({ codexHome: join(root, 'missing') });
    assert.equal(missing.watchdog.reason, 'activation_receipt_missing_or_invalid');
    assert.equal(existsSync(join(root, 'missing')), false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
