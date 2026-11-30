import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const expected = new Map([
  ['impeccable-darwin-arm64', '36daa783fff56b9bc08836a311cf8cbe37cae92017b6e60e944dd06704e49024'],
  ['impeccable-darwin-x64', 'bf1e266be92696793fe395c044730e335559f6ac8907c019b6f2d3b6f6e9cff4'],
  ['impeccable-linux-x64', '739c719efdca8f93e0c7ce1499588c47d26bbde2f8bb63b093cd6a5ccf6a6913'],
  ['impeccable-linux-arm64', '02725065db488780d86954f4106be6cc0cdf373e88e7c19891cb4c357889a85d'],
  ['impeccable-windows-x64.exe', '97f56fc57d14fee25af6f0656703a0471292ce2319a482c680c71afec06ce0cb'],
]);

test('optional internal Impeccable 0.1.32 pin has exact official release SHA-256 assets', () => {
  assert.equal(read('../internal/impeccable/scripts/VERSION').trim(), '0.1.32');
  const manifest = read('../internal/impeccable/scripts/engine-checksums.txt');
  const lines = manifest.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith('#'));
  const seen = new Set();
  assert.equal(lines.length, expected.size, 'release manifest has only the five published assets');
  for (const line of lines) {
    const match = line.match(/^(\S+) (impeccable-[^\s]+) ([0-9a-f]{64})$/);
    assert.ok(match, 'malformed manifest line: ' + line);
    const [, version, name, digest] = match;
    assert.equal(version, '0.1.32', 'no 0.1.27 or older mixed-version assets');
    assert.ok(expected.has(name), 'unexpected release asset ' + name);
    assert.equal(digest, expected.get(name), 'official GitHub Release SHA-256 for ' + name);
    assert.equal(seen.has(name), false, 'duplicate release asset ' + name);
    seen.add(name);
  }
  assert.equal(seen.size, expected.size);
  assert.match(manifest, /check-engine-release[.]mjs --record/);
});

test('Windows and POSIX launchers retain checksum and explicit opt-in boundaries', () => {
  const win = read('../internal/impeccable/scripts/impeccable.cmd');
  const sh = read('../internal/impeccable/scripts/impeccable');
  assert.match(win, /engine-checksums\.txt/);
  assert.match(win, /checksum mismatch/);
  assert.match(win, /:probe/);
  assert.match(sh, /engine-checksums\.txt/);
  assert.match(sh, /sha256|shasum/);
  assert.match(read('../UPSTREAM.md'), /single owner|sole.*owner/i);
});

test('engine 0.1.31 provenance identifies the stale engine-tag manifest and coherent skill-tag release', () => {
  const record = read('../internal/impeccable/UPSTREAM.md');
  assert.match(record, /ce0733287403d77e1017612ec0bc9f5a9251b52a/);
  assert.match(record, /skill-v4\.11\.1/);
  assert.match(record, /0\.1\.30/);
  assert.match(record, /stale[\s\S]*?manifest/i);
  assert.match(record, /0\.1\.28/);
  assert.match(record, /not[\s\S]{0,300}(?:full|complete)[\s\S]{0,200}parity/i);
});

test('engine 0.1.32 provenance is bound to the engine and skill tags', () => {
  const record = read('../internal/impeccable/UPSTREAM.md');
  assert.match(record, /4238c08186485be8fe1a98582078322b7392fe92/);
  assert.match(record, /e8bb44356318379e054dc61c46b1340060945d4f/);
  assert.match(record, /97f56fc57d14fee25af6f0656703a0471292ce2319a482c680c71afec06ce0cb/);
});
