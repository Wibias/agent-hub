import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function read(path) {
  return readFileSync(resolve(path), 'utf8');
}

function git(...args) {
  const result = spawnSync('git', args, { cwd: resolve('.'), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result.stdout.trim();
}

test('upstream update check tracks the five canonical sources and decisions', () => {
  assert.equal(existsSync(resolve('upstream-sources.json')), true, 'upstream-sources.json must exist');
  assert.equal(existsSync(resolve('scripts/check-upstream-sources.mjs')), true, 'upstream checker must exist');

  const registry = JSON.parse(read('upstream-sources.json'));
  assert.equal(registry.schemaVersion, 2);
  assert.equal(registry.reviewedAt, '2026-12-05');
  assert.deepEqual(
    registry.sources.map((source) => source.id),
    ['addy', 'emil', 'matt', 'pstack', 'impeccable'],
  );

  const expected = new Map([
    ['addy', ['addyosmani/agent-skills', '57d90c8b288b6d87787e6451f24af6e095ef4488', 'current']],
    ['emil', ['emilkowalski/skills', 'f2a50de0df80919bea4a498af1c7d2b38bce5ebf', 'current']],
    ['matt', ['mattpocock/skills', '72188b29f453b07d5759c56e303e1542cb1cea92', 'current']],
    ['pstack', ['cursor/plugins', '6e5454d3122958dd6a90e7299668a37cf2440ec3', 'update-pending']],
    ['impeccable', ['pbakaus/impeccable', 'fd00b34ef636a3b69b82e500b18370664dc9274e', 'update-pending']],
  ]);

  for (const source of registry.sources) {
    const [repository, reviewedCommit, decision] = expected.get(source.id);
    assert.equal(source.repository, repository);
    assert.equal(source.reviewedCommit, reviewedCommit);
    assert.equal(source.decision, decision);
    assert.match(source.reviewedCommit, /^[0-9a-f]{40}$/);
    assert.ok(source.scope.length > 0);
  }

  const laterReviews = new Map([
    ['pstack', ['2026-12-21', 'docs/upstream-reviews/2026-12-21-pstack-render.md']],
  ]);
  for (const source of registry.sources) {
    const [reviewedAt, reviewEvidence] = laterReviews.get(source.id)
      ?? [registry.reviewedAt, 'docs/upstream-reviews/2026-12-05-pr493-drift.md'];
    assert.equal(source.reviewedAt, reviewedAt, source.id);
    assert.equal(source.reviewEvidence, reviewEvidence, source.id);
    assert.ok(existsSync(resolve(source.reviewEvidence)), source.reviewEvidence);
  }

  const pstack = registry.sources.find((source) => source.id === 'pstack');
  assert.equal(pstack.scope, 'pstack/');
  assert.equal(pstack.localPin, '6e5454d3122958dd6a90e7299668a37cf2440ec3');

  const impeccable = registry.sources.find((source) => source.id === 'impeccable');
  assert.equal(impeccable.scope, 'whole repository');
  assert.equal(impeccable.reviewedEngineTag, 'engine-v0.1.36@a7b3e560ab47fe91617efe13823997d2c7617abf');
  assert.equal(impeccable.localPin, 'acb4cfe14470b1fdf51e855431af618d936b7db8');
  assert.equal(impeccable.integrationOwner, 'design-with-ai');
  assert.equal(impeccable.activeEngineVersion, '0.1.36');
  assert.equal(Object.hasOwn(impeccable, 'pendingIssue'), false);
  assert.notEqual(impeccable.decision, 'not-applicable');
  const policy = read('skills/design-with-ai/UPSTREAM.md');
  assert.match(policy, /## Impeccable upstream integration policy/);
  for (const decision of ['INTEGRATE', 'ALREADY_COVERED', 'NOT_RELEVANT', 'BLOCKED_PENDING']) {
    assert.ok(policy.includes(decision), decision);
  }
  assert.match(policy, /single owner/);
  assert.equal(existsSync(resolve('skills/impeccable/SKILL.md')), false);
  assert.equal(existsSync(resolve('skills/design-with-ai/internal/impeccable/SKILL.md')), false);

  const checker = read('scripts/check-upstream-sources.mjs');
  assert.match(checker, /--offline/);
  assert.match(checker, /git[^\n]*ls-remote|ls-remote/);
  assert.match(checker, /classifyUpstreamStatus/);
  assert.match(checker, /needsUpstreamAction/);
  assert.match(read('scripts/lib/upstream-status.mjs'), /CURRENT/);
  assert.match(checker, /PENDING/);
  assert.match(checker, /hasScopedChanges/);
  assert.match(checker, /validateUpstreamIntegration/);
});

test('offline upstream check keeps native Rust Live pending with engine 0.1.36 candidate', () => {
  const result = spawnSync(process.execPath, ['scripts/check-upstream-sources.mjs', '--offline'], {
    cwd: resolve('.'),
    encoding: 'utf8',
  });

  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.trim().split(/\r?\n/);
  assert.equal(lines.length, 14, 'five canonical sources plus nine reference-only GitHub sources');
  assert.equal(lines.filter(line => line.startsWith('REFERENCE_RECORDED ')).length, 9);
  assert.match(result.stdout, /RECORDED addy .*decision=current/);
  assert.match(result.stdout, /RECORDED emil .*decision=current/);
  assert.match(result.stdout, /RECORDED matt 72188b29f453b07d5759c56e303e1542cb1cea92 decision=current/);
  assert.match(result.stdout, /PENDING pstack reviewed=6e5454d3122958dd6a90e7299668a37cf2440ec3 local=6e5454d3122958dd6a90e7299668a37cf2440ec3/);
  assert.match(
    result.stdout,
    /PENDING impeccable reviewed=fd00b34ef636a3b69b82e500b18370664dc9274e local=acb4cfe14470b1fdf51e855431af618d936b7db8/,
  );
  assert.doesNotMatch(result.stdout, /RECORDED impeccable/);
  assert.match(result.stdout, /REFERENCE_RECORDED penpot-mcp fba0c31a1e0728e0d117fb6a09a4f229386b871d decision=current scope=mcp\/packages\//);
  assert.match(result.stdout, /REFERENCE_RECORDED ui-ux-pro-max 81926e821c58e2fd2072db285ff21ae68c19d01f decision=current/);

});

test('integrated Impeccable engine pin remains unqualified until executable verification', () => {
  const upstream = read('skills/design-with-ai/internal/impeccable/UPSTREAM.md');
  const routes = read('skills/design-with-ai/references/impeccable-routes.md');
  const skill = read('skills/design-with-ai/SKILL.md');
  const scripts = 'skills/design-with-ai/internal/impeccable/scripts/';
  assert.match(upstream, /2fc5e1459efbbf06d92c7306517c286bf12490cf/);
  assert.match(upstream, /Skill version: `4[.]9[.]1`/);
  assert.match(upstream, /Engine version: `0[.]1[.]24`/);
  assert.equal(read(scripts + 'VERSION').trim(), '0.1.36');
  assert.match(upstream, /Active engine version: `0[.]1[.]36`/);
  assert.match(read(scripts + 'engine-checksums.txt'),
    /0[.]1[.]36 impeccable-windows-x64[.]exe [0-9a-f]{64}/);
  assert.match(routes, /DWA/);
  assert.match(skill, /^name: design-with-ai$/m);
  assert.match(skill, /impeccable <verb>/);
  assert.equal(existsSync(resolve('skills/impeccable/SKILL.md')), false);
});

test('reviewed engine 0.1.36 manifest and locally adapted launchers retain recorded Git blob provenance', () => {
  const expected = new Map([
    ['agents/impeccable_finish_reviewer.toml', '40d58d11818cde624baad91316a637e553f09f67'],
    ['reference/degraded/finish-reviewer.md', 'b2cc1cceaa3f0692541ea2ac51d4d8a0107a8fac'],
    ['reference/overdrive.md', '4ac7f17fc7d3a96a08e12d6e915e2108b8fedda5'],
    ['scripts/VERSION', '072d0fa39eff9ab273473c58a470ea860a9e0117'],
    ['scripts/engine-checksums.txt', '218fe9780b1b55454b26d3725f554079af31881f'],
    ['scripts/impeccable', '067a49de046187f08b7827154525262cc84894c8'],
    ['scripts/impeccable.cmd', '111c8ba18e4e69c9dbd0382ca4564669c0ab653e'],
    ['scripts/live-browser.js', 'dc6844b092d419938fc05b1f5ddb916ea5e1cecd'],
    ['scripts/command-metadata.json', '4686bb6deea643493198bff1369bc2958b3909a7'],
  ]);
  for (const [relative, sha] of expected) {
    const path = 'skills/design-with-ai/internal/impeccable/' + relative;
    assert.equal(git('hash-object', path), sha, path + ' must match recorded release or local-adaptation provenance');
  }
  assert.match(git('ls-tree', 'HEAD', 'skills/design-with-ai/internal/impeccable/scripts/impeccable'), /^100755 blob /);
});


test('secondary DWA source monitor records nine exact GitHub snapshots without owner authority', () => {
  const registry = JSON.parse(read('upstream-sources.json'));
  const refs = registry.referenceSources;
  assert.ok(Array.isArray(refs));
  assert.equal(registry.sources.length, 5, 'canonical five-source registry remains unchanged');
  assert.equal(refs.length, 9);
  const expected = new Map([
    ['anthropic-design-handoff', ['anthropics/knowledge-work-plugins', '0f9465302d18cc503f46846404d270678dc2e971']],
    ['mengto-design', ['MengTo/skills', '83f7342ebc9e15d46e46971500019f7943f6f9f5']],
    ['ui-ux-pro-max', ['nextlevelbuilder/ui-ux-pro-max-skill', '81926e821c58e2fd2072db285ff21ae68c19d01f']],
    ['penpot-mcp', ['penpot/penpot', 'fba0c31a1e0728e0d117fb6a09a4f229386b871d']],
    ['ibelick-ui-skills', ['ibelick/skills', 'aa3806d9817883d1c9d7a0a31d14d22d2da06571']],
    ['make-interfaces-feel-better', ['jakubkrehel/make-interfaces-feel-better', '7e2fab591128e6d41fa03e04f4a4926136c0b3cf']],
    ['vibecoded-design-tells', ['JCarterJohnson/vibecoded-design-tells', 'f7c4aefc2c797a66e55b49354a93917ab60d33ac']],
    ['signs-of-ai-design', ['febbhav/signs-of-ai-design', '854b46f18dee5cc174d45cec8cd4f3142fe46984']],
    ['no-slop-ui', ['LeoStehlik/no-slop-ui', 'c5f80190f0a6cbd906b81d54e79e2756931077fb']],
  ]);
  const allIds = new Set(registry.sources.map(source => source.id));
  const prior = new Map([['anthropic-design-handoff', '2026-11-30'], ['vibecoded-design-tells', '2026-11-27'], ['signs-of-ai-design', '2026-11-27'], ['no-slop-ui', '2026-11-27']]);
  for (const ref of refs) {
    assert.deepEqual([ref.repository, ref.reviewedCommit], expected.get(ref.id), ref.id);
    assert.equal(ref.decision, 'current');
    assert.equal(ref.reviewedAt, prior.get(ref.id) ?? registry.reviewedAt);
    if (!prior.has(ref.id)) assert.equal(ref.reviewEvidence, 'docs/upstream-reviews/2026-12-05-pr493-drift.md');
    assert.match(ref.reviewedCommit, /^[0-9a-f]{40}$/);
    assert.ok(ref.scope.length > 0);
    assert.equal(Object.hasOwn(ref, 'localPin'), false, ref.id + ' must not claim an implementation pin');
    assert.equal(Object.hasOwn(ref, 'integrationOwner'), false, ref.id + ' must not claim skill ownership');
    assert.equal(allIds.has(ref.id), false, 'reference source ID collision');
    allIds.add(ref.id);
  }
  const monitor = read('scripts/check-upstream-sources.mjs');
  assert.match(monitor, /referenceSources/);
  assert.match(monitor, /REFERENCE_RECORDED/);
  assert.match(monitor, /REFERENCE_\$\{status\}/);
  assert.match(monitor, /needsUpstreamAction\(status\)/);
});
