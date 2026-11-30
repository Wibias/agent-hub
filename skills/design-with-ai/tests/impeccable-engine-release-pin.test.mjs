import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const expected = new Map([
  ['impeccable-darwin-arm64', '9cb1ab013ee26d58bdae8fad2a0c5d9b5d26e8a57b2c7ba7434cb6e35c03072e'],
  ['impeccable-darwin-x64', 'b4bf2cabcf88b39150348ef767af24a9fffe0cfe745a461087fab16bfd4de868'],
  ['impeccable-linux-x64', '625a5f37c07c947f36c8283c4fc855719315e46130f369fb681719cb99f0a533'],
  ['impeccable-linux-arm64', 'f95b2f5338c3bfffc98df5096aec60efca36789c611c441a06a9f9560cd21305'],
  ['impeccable-windows-x64.exe', 'c65f668ed800d3aca6dc9a443aa1c84c6d6d3d2e5fa86a73795ec8ec01304366'],
]);

test('optional internal Impeccable 0.1.33 pin has exact official release SHA-256 assets', () => {
  assert.equal(read('../internal/impeccable/scripts/VERSION').trim(), '0.1.33');
  const manifest = read('../internal/impeccable/scripts/engine-checksums.txt');
  const lines = manifest.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith('#'));
  const seen = new Set();
  assert.equal(lines.length, expected.size, 'release manifest has only the five published assets');
  for (const line of lines) {
    const match = line.match(/^(\S+) (impeccable-[^\s]+) ([0-9a-f]{64})$/);
    assert.ok(match, 'malformed manifest line: ' + line);
    const [, version, name, digest] = match;
    assert.equal(version, '0.1.33', 'no 0.1.27 or older mixed-version assets');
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

test('engine 0.1.33 provenance is bound to the engine and skill tags', () => {
  const record = read('../internal/impeccable/UPSTREAM.md');
  assert.match(record, /96898ff7d76c9705e79e066f80a12853450b4f18/);
  assert.match(record, /4192acd317acc338a5e2a931eec6ba483af81698/);
  assert.match(record, /c65f668ed800d3aca6dc9a443aa1c84c6d6d3d2e5fa86a73795ec8ec01304366/);
});
