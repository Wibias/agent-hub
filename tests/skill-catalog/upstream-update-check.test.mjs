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
  assert.equal(registry.reviewedAt, '2026-12-21');
  assert.deepEqual(
    registry.sources.map((source) => source.id),
    ['addy', 'emil', 'matt', 'pstack', 'impeccable'],
  );

  const expected = new Map([
    ['addy', ['addyosmani/agent-skills', '6d9652ef3c1d10676d2bd61284e66c86cd3c6b41', 'current']],
    ['emil', ['emilkowalski/skills', '82d613b20ae1ef6e8c1951232d8f8edabf784f95', 'current']],
    ['matt', ['mattpocock/skills', '6634aff3416b6cd9cc6ac825ab68349096ff35eb', 'current']],
    ['pstack', ['cursor/plugins', '6e5454d3122958dd6a90e7299668a37cf2440ec3', 'deferred']],
    ['impeccable', ['pbakaus/impeccable', 'ba1ff6f68a9f5ac8b0ef3275214765a0ec41a83f', 'deferred']],
  ]);

  for (const source of registry.sources) {
    const [repository, reviewedCommit, decision] = expected.get(source.id);
    assert.equal(source.repository, repository);
    assert.equal(source.reviewedCommit, reviewedCommit);
    assert.equal(source.decision, decision);
    assert.match(source.reviewedCommit, /^[0-9a-f]{40}$/);
    assert.ok(source.scope.length > 0);
  }

  for (const source of registry.sources) {
    assert.equal(source.reviewedAt, registry.reviewedAt, source.id);
    assert.equal(source.reviewEvidence, 'docs/upstream-reviews/2026-12-21-all-sources.md', source.id);
    assert.ok(existsSync(resolve(source.reviewEvidence)), source.reviewEvidence);
  }

  const pstack = registry.sources.find((source) => source.id === 'pstack');
  assert.equal(pstack.scope, 'pstack/');
  assert.equal(pstack.localPin, '6e5454d3122958dd6a90e7299668a37cf2440ec3');
  assert.equal(pstack.blockedBy, 'runtime qualification');
  assert.match(pstack.deferReason, /runtime qualification/);

  const impeccable = registry.sources.find((source) => source.id === 'impeccable');
  assert.equal(impeccable.scope, 'whole repository');
  assert.equal(impeccable.reviewedEngineTag, 'engine-v0.1.54@08fbb290572705f31dd1f7f78eeeffedc21b619a');
  assert.equal(impeccable.localPin, 'acb4cfe14470b1fdf51e855431af618d936b7db8');
  assert.equal(impeccable.integrationOwner, 'design-with-ai');
  assert.equal(impeccable.activeEngineVersion, '0.1.36');
  assert.equal(impeccable.blockedBy, 'engine 0.1.54 runtime qualification');
  assert.match(impeccable.deferReason, /not qualified/);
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

test('offline upstream check records deferred pstack and impeccable with their summaries', () => {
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
  assert.match(result.stdout, /RECORDED matt 6634aff3416b6cd9cc6ac825ab68349096ff35eb decision=current/);
  assert.match(result.stdout, /DEFERRED pstack reviewed=6e5454d3122958dd6a90e7299668a37cf2440ec3 local=6e5454d3122958dd6a90e7299668a37cf2440ec3 scope=pstack\/ summary=pstack\/ matches the reviewed commit; runtime qualification is still outstanding/);
  assert.match(
    result.stdout,
    /DEFERRED impeccable reviewed=ba1ff6f68a9f5ac8b0ef3275214765a0ec41a83f local=acb4cfe14470b1fdf51e855431af618d936b7db8 .* summary=engine-v0\.1\.54 is reviewed but not qualified; the active engine stays 0\.1\.36/,
  );
  assert.doesNotMatch(result.stdout, /PENDING /);
  assert.doesNotMatch(result.stdout, /RECORDED impeccable/);
  assert.match(result.stdout, /REFERENCE_RECORDED penpot-mcp 366d8de68a3d90dc2e0eaa732cdecf43a6224156 decision=current scope=mcp\/packages\//);
  assert.match(result.stdout, /REFERENCE_RECORDED ui-ux-pro-max 379cf5c88b5e7978040eb244b8e1ad684e4e63f6 decision=current/);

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
    ['anthropic-design-handoff', ['anthropics/knowledge-work-plugins', 'cda82fc853026cda5cfac488ea6d931cf5c89859']],
    ['mengto-design', ['MengTo/skills', 'b94a46da91b50358f961db38ad27c37ac10beb69']],
    ['ui-ux-pro-max', ['nextlevelbuilder/ui-ux-pro-max-skill', '379cf5c88b5e7978040eb244b8e1ad684e4e63f6']],
    ['penpot-mcp', ['penpot/penpot', '366d8de68a3d90dc2e0eaa732cdecf43a6224156']],
    ['ibelick-ui-skills', ['ibelick/skills', '9cbc21ecaadc099e4ba6478b051b615cbe9d066a']],
    ['make-interfaces-feel-better', ['jakubkrehel/make-interfaces-feel-better', '2a1d3affe5ba207b68e084feef52b3254e9f7485']],
    ['vibecoded-design-tells', ['JCarterJohnson/vibecoded-design-tells', 'f7c4aefc2c797a66e55b49354a93917ab60d33ac']],
    ['signs-of-ai-design', ['febbhav/signs-of-ai-design', '854b46f18dee5cc174d45cec8cd4f3142fe46984']],
    ['no-slop-ui', ['LeoStehlik/no-slop-ui', '2f72bec34ecff4cdafceffb3a7e1f2c0295313d7']],
  ]);
  const allIds = new Set(registry.sources.map(source => source.id));
  const prior = new Map([['vibecoded-design-tells', '2026-11-27'], ['signs-of-ai-design', '2026-11-27']]);
  for (const ref of refs) {
    assert.deepEqual([ref.repository, ref.reviewedCommit], expected.get(ref.id), ref.id);
    assert.equal(ref.decision, 'current');
    assert.equal(ref.reviewedAt, prior.get(ref.id) ?? registry.reviewedAt);
    if (!prior.has(ref.id)) assert.equal(ref.reviewEvidence, 'docs/upstream-reviews/2026-12-21-all-sources.md');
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
