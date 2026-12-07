import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, truncateSync, rmSync, existsSync } from 'node:fs';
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
    assert.equal(Object.hasOwn(report, 'model'), false);
    const missing = inspectAgentRuntime({ codexHome: join(root, 'missing') });
    assert.equal(missing.watchdog.reason, 'activation_receipt_missing_or_invalid');
    assert.equal(existsSync(join(root, 'missing')), false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('model report binds to the exact route slug and selected catalog, not image-detail flags', () => {
  const home = mkdtempSync(join(tmpdir(), 'runtime-model-'));
  try {
    const slug = 'provider-a/model';
    const save = (catalog, models) => writeFileSync(join(home, catalog), JSON.stringify({ models }));
    save('models_cache.json', [{ slug, input_modalities: ['text', 'image'] }]);
    save('opencodex-catalog.json', [
      { slug, input_modalities: ['text'], supports_image_detail_original: true, context_window: 128000, auto_compact_token_limit: 115200, apiKey: 'PRIVATE_FIXTURE' },
      { slug: 'provider-b/model', id: slug, input_modalities: ['text', 'image'] },
    ]);
    const options = { codexHome: home, modelCatalog: 'opencodex-catalog.json' };
    const text = inspectAgentRuntime({ ...options, model: slug }).model;
    assert.deepEqual(text, {
      slug, slugSource: 'caller-selected', catalog: 'opencodex-catalog.json', status: 'catalog_declared',
      inputModalities: ['text'], imageInputDeclared: false, contextWindow: 128000,
      autoCompactTokenLimit: 115200, liveImageDelivery: 'unverified',
    });
    assert.doesNotMatch(JSON.stringify(text), /PRIVATE_FIXTURE|supports_image_detail_original/);
    const vision = inspectAgentRuntime({ ...options, model: 'provider-b/model' }).model;
    assert.equal(vision.imageInputDeclared, true);
    assert.equal(vision.liveImageDelivery, 'unverified');
    assert.equal(inspectAgentRuntime({ ...options, model: 'model' }).model.status, 'model_not_found');
    assert.equal(inspectAgentRuntime({ ...options, model: 'Provider-a/model' }).model.status, 'model_not_found');
    assert.equal(inspectAgentRuntime({ codexHome: home, model: slug }).model.imageInputDeclared, true);
    assert.throws(() => inspectAgentRuntime({ ...options, model: slug, modelCatalog: '../secret.json' }), /Invalid model or catalog/);
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('absent, oversized, malformed or ambiguous model evidence stays unknown', () => {
  const home = mkdtempSync(join(tmpdir(), 'runtime-model-'));
  try {
    const slug = 'provider/model';
    const target = join(home, 'models_cache.json');
    const inspect = () => inspectAgentRuntime({ codexHome: home, model: slug }).model;
    assert.equal(inspect().status, 'catalog_unavailable');
    for (const raw of ['not json', '{"models":{}}']) {
      writeFileSync(target, raw);
      assert.equal(inspect().status, 'catalog_unavailable');
    }
    for (const invalid of [undefined, [], [''], ['text', 'unknown'], 'image', ['image', 'image']]) {
      writeFileSync(target, JSON.stringify({ models: [{ slug, input_modalities: invalid, supports_image_detail_original: true }] }));
      const observed = inspect();
      assert.equal(observed.status, 'modalities_unknown');
      assert.equal(observed.imageInputDeclared, null);
      assert.equal(observed.inputModalities, null);
    }
    writeFileSync(target, JSON.stringify({ models: [{ slug, input_modalities: ['image'] }, { slug, input_modalities: ['text'] }] }));
    assert.equal(inspect().status, 'model_ambiguous');
    assert.equal(inspect().imageInputDeclared, null);
    truncateSync(target, 4 * 1024 * 1024 + 1);
    assert.equal(inspect().status, 'catalog_unavailable');
  } finally { rmSync(home, { recursive: true, force: true }); }
});
