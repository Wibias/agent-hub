import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectMemoryTextSensitivity, REDACTED_SECRET } from '../../memory-engine/index.mjs';
import { redactString, isSensitiveMetadataKey } from '../../memory-engine/secret-redaction.mjs';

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
    ['-----BEGIN RSA PRIVATE KEY-----\n' + secret + '\n-----END RSA PRIVATE KEY-----', secret],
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
