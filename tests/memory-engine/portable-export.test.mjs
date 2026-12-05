import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  MemoryEngine,
  REDACTED_SECRET,
  inspectMemoryTextSensitivity,
} from '../../memory-engine/index.mjs';

async function createEngine(name) {
  const root = await mkdtemp(join(tmpdir(), `memory-engine-export-${name}-`));
  return new MemoryEngine({
    dbPath: join(root, 'memory.sqlite3'),
    clock: () => '2026-01-02T12:00:00Z',
  });
}

function ingestDecision(engine, {
  evidenceId,
  claimId,
  content,
  createdAt,
  lifecycle = {},
}) {
  return engine.ingest({
    evidence: {
      id: evidenceId,
      projectId: 'project-a',
      harness: 'codex',
      sessionId: evidenceId,
      sourceKind: 'session',
      sourceRef: `session:${evidenceId}`,
      capturedAt: createdAt,
      branch: 'main',
      commitSha: null,
      path: null,
      blobOid: null,
      content,
      authorityClass: 'user_direct',
      metadata: { event_id: evidenceId },
    },
    claim: {
      id: claimId,
      kind: 'decision',
      subject: 'database',
      predicate: 'uses',
      value: content,
      branchScope: 'main',
      createdAt,
    },
    lifecycle,
  });
}

test('canonical export excludes derived state and round-trips lifecycle plus provenance', async (t) => {
  const source = await createEngine('source');
  const target = await createEngine('target');
  t.after(() => source.close());
  t.after(() => target.close());

  source.registerProject({
    projectId: 'project-a',
    repoIdentity: 'project-a',
    createdAt: '2026-01-01T00:00:00Z',
  });

  ingestDecision(source, {
    evidenceId: 'e-sqlite',
    claimId: 'c-sqlite',
    content: 'Use SQLite first.',
    createdAt: '2026-01-02T09:00:00Z',
  });
  ingestDecision(source, {
    evidenceId: 'e-postgres',
    claimId: 'c-postgres',
    content: 'Use Postgres for concurrent writers.',
    createdAt: '2026-01-02T09:10:00Z',
    lifecycle: { supersedes: ['c-sqlite'] },
  });

  source.recordApproval({
    id: 'approval-deploy',
    projectId: 'project-a',
    action: 'deploy',
    target: 'build-42',
    environment: 'staging',
    issuedAt: '2026-01-02T09:10:00Z',
    expiresAt: '2026-01-02T23:59:59Z',
    maxUses: 1,
    sourceEvidenceId: 'e-postgres',
  });

  source.recordRepositoryPathState({
    projectId: 'project-a',
    branch: 'main',
    path: 'docs/runtime.md',
    commitSha: '1'.repeat(40),
    blobOid: 'a'.repeat(40),
  });

  const exported = source.exportCanonical();

  assert.equal(exported.format, 'agent-hub-memory-canonical');
  assert.equal(exported.version, 1);
  assert.equal(Object.hasOwn(exported, 'claim_fts'), false);
  assert.equal(Object.hasOwn(exported, 'repository_path_state'), false);
  assert.equal(exported.claims.find((row) => row.id === 'c-sqlite').state, 'superseded');
  assert.equal(
    exported.claims.find((row) => row.id === 'c-sqlite').superseded_by_claim_id,
    'c-postgres',
  );
  assert.equal(exported.approvals.length, 1);

  target.registerProject({
    projectId: 'project-a',
    repoIdentity: 'project-a',
    createdAt: '2099-01-01T00:00:00Z',
  });

  const rebuilt = target.importCanonical(exported);
  assert.deepEqual(rebuilt, {
    indexed_claims: 2,
    repository_path_snapshots: 0,
  });

  assert.deepEqual(target.exportCanonical(), exported);

  const current = target.recall({
    projectId: 'project-a',
    branch: 'main',
    query: 'SQLite Postgres concurrent writers',
    mode: 'current',
  });
  assert.deepEqual(current.items.map((item) => item.claim.id), ['c-postgres']);
  assert.equal(current.items[0].evidence.id, 'e-postgres');
  assert.equal(current.items[0].evidence.source_ref, 'session:e-postgres');

  const historical = target.recall({
    projectId: 'project-a',
    branch: 'main',
    query: 'SQLite Postgres concurrent writers',
    mode: 'historical',
  });
  assert.equal(historical.items.length, 2);
  assert.equal(
    historical.items.find((item) => item.claim.id === 'c-sqlite').claim.state,
    'superseded',
  );
  assert.equal(
    historical.items.find((item) => item.claim.id === 'c-sqlite').claim.superseded_by_claim_id,
    'c-postgres',
  );
});

test('canonical import refuses to merge into an occupied memory store', async (t) => {
  const source = await createEngine('occupied-source');
  const target = await createEngine('occupied-target');
  t.after(() => source.close());
  t.after(() => target.close());

  for (const engine of [source, target]) {
    engine.registerProject({
      projectId: 'project-a',
      repoIdentity: 'project-a',
      createdAt: '2026-01-01T00:00:00Z',
    });
  }

  ingestDecision(source, {
    evidenceId: 'e-source',
    claimId: 'c-source',
    content: 'Source memory.',
    createdAt: '2026-01-02T09:00:00Z',
  });
  ingestDecision(target, {
    evidenceId: 'e-target',
    claimId: 'c-target',
    content: 'Existing target memory.',
    createdAt: '2026-01-02T09:00:00Z',
  });

  assert.throws(
    () => target.importCanonical(source.exportCanonical()),
    /requires an empty memory store/,
  );
});

test('canonical import validates portable JSON and rolls back malformed payloads', async (t) => {
  const source = await createEngine('malformed-source');
  const target = await createEngine('malformed-target');
  t.after(() => source.close());
  t.after(() => target.close());

  source.registerProject({
    projectId: 'project-a',
    repoIdentity: 'project-a',
    createdAt: '2026-01-01T00:00:00Z',
  });
  target.registerProject({
    projectId: 'project-a',
    repoIdentity: 'project-a',
    createdAt: '2099-01-01T00:00:00Z',
  });

  ingestDecision(source, {
    evidenceId: 'e-source',
    claimId: 'c-source',
    content: 'Source memory.',
    createdAt: '2026-01-02T09:00:00Z',
  });

  const malformed = structuredClone(source.exportCanonical());
  malformed.evidence[0].metadata_json = '{not-json';

  assert.throws(
    () => target.importCanonical(malformed),
    /invalid evidence metadata JSON/,
  );

  const empty = target.exportCanonical();
  assert.equal(empty.evidence.length, 0);
  assert.equal(empty.claims.length, 0);
  assert.equal(empty.lifecycle_events.length, 0);
  assert.equal(empty.conflicts.length, 0);
  assert.equal(empty.approvals.length, 0);
});

test('canonical import rejects tampered approval scope before storage', async (t) => {
  const source = await createEngine('approval-source');
  const target = await createEngine('approval-target');
  t.after(() => source.close());
  t.after(() => target.close());

  for (const engine of [source, target]) {
    engine.registerProject({
      projectId: 'project-a',
      repoIdentity: 'project-a',
      createdAt: '2026-01-01T00:00:00Z',
    });
  }

  ingestDecision(source, {
    evidenceId: 'e-source',
    claimId: 'c-source',
    content: 'Approve staging deployment.',
    createdAt: '2026-01-02T09:00:00Z',
  });
  source.recordApproval({
    id: 'approval-deploy',
    projectId: 'project-a',
    action: 'deploy',
    target: 'build-42',
    environment: 'staging',
    issuedAt: '2026-01-02T09:00:00Z',
    expiresAt: '2026-01-02T23:59:59Z',
    sourceEvidenceId: 'e-source',
  });

  const tampered = structuredClone(source.exportCanonical());
  tampered.approvals[0].constraints_json = JSON.stringify({
    password: 'supersecret-password-value',
  });

  assert.throws(
    () => target.importCanonical(tampered),
    /secret material in approval/,
  );
  assert.equal(target.exportCanonical().approvals.length, 0);
});

test('canonical import preserves approval authority provenance invariants', async (t) => {
  const source = await createEngine('authority-source');
  const target = await createEngine('authority-target');
  t.after(() => source.close());
  t.after(() => target.close());

  for (const engine of [source, target]) {
    engine.registerProject({
      projectId: 'project-a',
      repoIdentity: 'project-a',
      createdAt: '2026-01-01T00:00:00Z',
    });
  }

  ingestDecision(source, {
    evidenceId: 'e-user',
    claimId: 'c-user',
    content: 'Approve staging deployment.',
    createdAt: '2026-01-02T09:00:00Z',
  });
  source.recordApproval({
    id: 'approval-deploy',
    projectId: 'project-a',
    action: 'deploy',
    target: 'build-42',
    environment: 'staging',
    issuedAt: '2026-01-02T09:00:00Z',
    expiresAt: '2026-01-02T23:59:59Z',
    sourceEvidenceId: 'e-user',
  });

  const actorTampered = structuredClone(source.exportCanonical());
  actorTampered.approvals[0].actor = 'session:forged';
  assert.throws(
    () => target.importCanonical(actorTampered),
    /actor does not match source provenance/,
  );

  const authorityTampered = structuredClone(source.exportCanonical());
  authorityTampered.evidence[0].authority_class = 'agent_inference';
  assert.throws(
    () => target.importCanonical(authorityTampered),
    /approval source must be user_direct/,
  );

  assert.equal(target.exportCanonical().evidence.length, 0);
  assert.equal(target.exportCanonical().approvals.length, 0);
});


test('canonical import redacts legacy secret material instead of rejecting older exports', async (t) => {
  const source = await createEngine('legacy-secret-source');
  const target = await createEngine('legacy-secret-target');
  t.after(() => source.close());
  t.after(() => target.close());

  source.registerProject({
    projectId: 'project-a',
    repoIdentity: 'project-a',
    createdAt: '2026-01-01T00:00:00Z',
  });
  target.registerProject({
    projectId: 'project-a',
    repoIdentity: 'project-a',
    createdAt: '2099-01-01T00:00:00Z',
  });
  ingestDecision(source, {
    evidenceId: 'e-legacy',
    claimId: 'c-legacy',
    content: 'Legacy source without a secret.',
    createdAt: '2026-01-02T09:00:00Z',
  });

  const token = ['gh', 'p_', 'abcdefghijklmnopqrstuvwxyz1234567890'].join('');
  const legacy = structuredClone(source.exportCanonical());
  legacy.evidence[0].content_redacted = `Legacy credential ${token}`;
  legacy.evidence[0].sensitivity = 'normal';
  legacy.claims[0].value_text = `Legacy credential ${token}`;

  target.importCanonical(legacy);

  const evidence = target.getEvidence('e-legacy');
  const claim = target.getClaim('c-legacy');
  assert.equal(evidence.sensitivity, 'secret_redacted');
  assert.equal(evidence.content_redacted.includes(token), false);
  assert.equal(evidence.content_redacted.includes(REDACTED_SECRET), true);
  assert.equal(claim.value.includes(token), false);
  assert.equal(claim.value.includes(REDACTED_SECRET), true);
  assert.equal(JSON.stringify(target.exportCanonical()).includes(token), false);
});

test('generic token prose is not classified as a secret assignment', () => {
  const result = inspectMemoryTextSensitivity(
    'Parser status: token: generated successfully.',
  );
  assert.equal(result.containsSecret, false);
  assert.match(result.redacted, /token: generated/);
});

test('structural secret fixtures never appear in canonical memory export', async t => {
  const engine = await createEngine('structural-secret');
  t.after(() => engine.close());
  engine.registerProject({ projectId: 'project-a', repoIdentity: 'project-a' });
  const marker = 'fixture' + '-private-connection-value';
  ingestDecision(engine, {
    evidenceId: 'e-structural', claimId: 'c-structural',
    content: 'Connection configuration ' + JSON.stringify({ AWS_SECRET_ACCESS_KEY: marker }),
    createdAt: '2026-01-02T12:00:00Z',
  });
  const evidence = engine.getEvidence('e-structural');
  assert.equal(evidence.sensitivity, 'secret_redacted');
  assert.match(evidence.content_redacted, /\[REDACTED_SECRET\]/);
  assert.equal(JSON.stringify(engine.exportCanonical()).includes(marker), false);
});

test('escaped JSON credential values are fully redacted in persisted evidence, claims and export', async t => {
  const engine = await createEngine('escaped-json-secret');
  t.after(() => engine.close());
  engine.registerProject({ projectId: 'project-a', repoIdentity: 'project-a' });
  const marker = 'fixture' + '-private-escaped-tail';
  const content = 'Connection configuration ' + JSON.stringify({
    before: 'visible', password: 'prefix"' + marker + '\\', client_secret: 'x"' + marker, after: 'visible',
  });
  const expected = 'Connection configuration {"before":"visible","' + REDACTED_SECRET + ',"' + REDACTED_SECRET + ',"after":"visible"}';
  ingestDecision(engine, {
    evidenceId: 'e-escaped', claimId: 'c-escaped',
    content, createdAt: '2026-01-02T12:00:00Z',
  });
  const evidence = engine.getEvidence('e-escaped');
  assert.equal(evidence.sensitivity, 'secret_redacted');
  assert.equal(evidence.content_redacted, expected);
  assert.equal(engine.getClaim('c-escaped').value, expected);
  assert.equal(JSON.stringify(engine.exportCanonical()).includes(marker), false);
});
