import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const expected = new Map([
  ['impeccable-darwin-arm64', 'c7450a969723fa96c037b749f05ca88b3cd4023078d34dfe3d06d648c1362c87'],
  ['impeccable-darwin-x64', 'ca78f97f14c63cb422851ed07e5e236f3c943f2074dd25eb1eabed78c7a8bb85'],
  ['impeccable-linux-x64', 'ddf12b4e6fedd14689ae53de1d3ec1f2eb8026cad4a5cf4b72b04046c983d860'],
  ['impeccable-linux-arm64', '00c93e0390e861a992df19ea46ee08d14f0ef7488b8cb6aa52f439adb437061f'],
  ['impeccable-windows-x64.exe', 'c6165ba071f56b5c622b00b8d7c59a60945fe6933e69cf882d26cf6942b9e2d1'],
]);

test('optional internal Impeccable 0.1.36 pin has exact official release SHA-256 assets', () => {
  assert.equal(read('../internal/impeccable/scripts/VERSION').trim(), '0.1.36');
  const manifest = read('../internal/impeccable/scripts/engine-checksums.txt');
  const lines = manifest.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith('#'));
  const seen = new Set();
  assert.equal(lines.length, expected.size, 'release manifest has only the five published assets');
  for (const line of lines) {
    const match = line.match(/^(\S+) (impeccable-[^\s]+) ([0-9a-f]{64})$/);
    assert.ok(match, 'malformed manifest line: ' + line);
    const [, version, name, digest] = match;
    assert.equal(version, '0.1.36', 'no 0.1.27 or older mixed-version assets');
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

test('engine 0.1.36 provenance is bound to the engine and skill tags', () => {
  const record = read('../internal/impeccable/UPSTREAM.md');
  assert.match(record, /a0be9b89757255af91a8fdde409fff14c8f60c9c/);
  assert.match(record, /179c3919db60d1b097268e241c96cd198698a929/);
  assert.match(record, /c6165ba071f56b5c622b00b8d7c59a60945fe6933e69cf882d26cf6942b9e2d1/);
});
