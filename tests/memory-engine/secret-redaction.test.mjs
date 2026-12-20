import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectMemoryTextSensitivity, REDACTED_SECRET } from '../../memory-engine/index.mjs';
import { redactString, isSensitiveMetadataKey } from '../../memory-engine/secret-redaction.mjs';

test('key redaction pairs matching labels and preserves ordinary text around incomplete blocks', () => {
  const marker = (side, label) => ['-----' + side, label, 'KEY-----'].join(' ');
  const begin = label => marker('BEGIN', label);
  const end = label => marker('END', label);
  const incomplete = (begin('PRIVATE') + '\n').repeat(32) + end('EC PRIVATE');
  const first = begin('RSA PRIVATE') + '\nfixture\n' + end('RSA PRIVATE');
  const second = begin('ENCRYPTED PRIVATE') + 'fixture' + end('ENCRYPTED PRIVATE');
  assert.deepEqual(redactString(incomplete), { value: incomplete, redacted: false });
  assert.deepEqual(redactString(incomplete + first + ' text ' + second), {
    value: incomplete + REDACTED_SECRET + ' text ' + REDACTED_SECRET, redacted: true,
  });
  const nested = begin('PRIVATE') + first + end('PRIVATE');
  assert.deepEqual(redactString(nested), { value: REDACTED_SECRET, redacted: true });
  assert.deepEqual(redactString(begin('PRIVATE') + nested), { value: REDACTED_SECRET, redacted: true });
  const overlap = begin('PRIVATE') + begin('EC PRIVATE') + end('PRIVATE')
    + begin('EC PRIVATE') + 'fixture' + end('EC PRIVATE');
  assert.deepEqual(redactString(overlap + ' tail'), { value: REDACTED_SECRET + ' tail', redacted: true });
});

test('structured and vendor credential fixtures are redacted at both memory boundaries', () => {
  const key = 'AK' + 'IA' + 'Z'.repeat(16);
  const slack = 'xox' + 'b-' + 'synthetic-'.repeat(3);
  const secret = 'fixture' + '-private-value';
  const cases = [
    [key, key],
    [slack, slack.slice(0, -1)],
    ["$env:AWS_SECRET_ACCESS_KEY = '" + secret + "'", secret],
    ['client_secret: "' + secret + '"', secret],
    ['password = "fixture words with spaces"', 'fixture words with spaces'],
    ['postgresql://fixture:' + secret + '@example.invalid/db', secret],
    [['-----BEGIN', 'RSA', 'PRIVATE', 'KEY-----'].join(' ') + '\n' + secret + '\n' + ['-----END', 'RSA', 'PRIVATE', 'KEY-----'].join(' '), secret],
    ['refresh_token = "' + secret + '"', secret],
    [JSON.stringify({ AWS_SECRET_ACCESS_KEY: secret }), secret],
    [JSON.stringify({ password: 'fixture words with spaces' }), 'fixture words with spaces'],
  ];
  for (const [input, forbidden] of cases) {
    const direct = redactString(input);
    const canonical = inspectMemoryTextSensitivity(input);
    assert.equal(direct.redacted, true, 'expected detection');
    assert.equal(canonical.containsSecret, true);
    assert.equal(canonical.redacted, direct.value);
    assert.ok(direct.value.includes(REDACTED_SECRET));
    assert.equal(direct.value.includes(forbidden), false);
  }
  for (const key of ['AWS_SECRET_ACCESS_KEY', 'client_secret', 'refresh_token', 'OPENAI_API_KEY']) {
    assert.equal(isSensitiveMetadataKey(key), true);
  }
  for (const ordinary of ['Parser status: token: generated successfully.', 'The public API uses a key identifier.', 'https://example.invalid/path']) {
    assert.deepEqual(redactString(ordinary), { value: ordinary, redacted: false });
  }
});

test('quoted credential redaction consumes the entire JSON string including escapes', () => {
  const values = [
    'prefix"private-tail',
    '"private-tail',
    'before\\\\after"private-tail',
    'before\nprivate-tail',
    'before"private-tail\\',
    'x"private-tail',
    'sk-' + 'synthetic0123456789' + '"private-tail',
  ];
  for (const key of ['client_secret', 'AWS_SECRET_ACCESS_KEY', 'refresh_token', 'OPENAI_API_KEY', 'password', 'secret', 'access_token']) {
    for (const value of values) {
      const input = JSON.stringify({ before: 'visible', [key]: value, after: 'visible' });
      const expected = '{"before":"visible","' + REDACTED_SECRET + ',"after":"visible"}';
      assert.deepEqual(redactString(input), { value: expected, redacted: true }, key);
      assert.deepEqual(inspectMemoryTextSensitivity(input), { containsSecret: true, redacted: expected });
      assert.deepEqual(redactString(expected), { value: expected, redacted: false });
    }
  }
  const ordinary = JSON.stringify({ description: 'ordinary "quoted" content with a backslash \\' });
  assert.deepEqual(redactString(ordinary), { value: ordinary, redacted: false });
});
