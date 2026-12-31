import { execFileSync } from '../../lib/spawn.mjs';
import { fileURLToPath } from 'node:url';
import { withMemoryDiscovery } from '../../memory-engine/adapters/codex-memory-discovery.mjs';
import { Readable } from 'node:stream';
import { createCodexMemoryMcpDispatcher, serveCodexMemoryMcp } from '../../memory-engine/adapters/codex-readonly-memory-mcp.mjs';
import { createApprovedMemoryWriteDispatcher } from '../../memory-engine/adapters/codex-approved-memory-write-mcp.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const key = 'io.modelcontextprotocol/protocolVersion';
const request = (method, params = {}) => ({
  jsonrpc: '2.0', id: 7, method, params: { _meta: { [key]: '2026-07-28' }, ...params },
});

test('memory discovery preserves legacy instructions, tool schema and gated access', async () => {
  for (const create of [createCodexMemoryMcpDispatcher, createApprovedMemoryWriteDispatcher]) {
    const legacy = create({ cwd: process.cwd() });
    const modern = withMemoryDiscovery(legacy);
    const init = await modern({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    assert.equal(init.result.protocolVersion, '2025-06-18');
    const info = (await modern(request('server/discover'))).result;
    assert.equal(info.instructions, init.result.instructions);
    assert.deepEqual(info.supportedVersions, ['2026-07-28']);
    assert.equal(info.cacheScope, 'private');
    const list = (await modern(request('tools/list'))).result;
    assert.equal(list.resultType, 'complete');
    assert.deepEqual(list.tools, (await legacy(request('tools/list'))).result.tools);
    assert.equal(await modern({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
  }
});

test('per-request metadata cannot override scope or bypass validation', async () => {
  const calls = [];
  const cwd = process.cwd();
  const read = withMemoryDiscovery(createCodexMemoryMcpDispatcher({
    cwd, recall: async (args) => { calls.push(args.cwd); return { status: 'ok' }; },
  }));
  const r = request('tools/call', { name: 'memory_recall', arguments: { query: 'example' } });
  r.params._meta.cwd = 'elsewhere';
  assert.equal((await read(r)).result.isError, false);
  r.params.arguments.cwd = 'elsewhere';
  assert.equal((await read(r)).result.isError, true);
  assert.deepEqual(calls, [cwd]);
  const write = withMemoryDiscovery(createApprovedMemoryWriteDispatcher({
    cwd, commit: async (args) => { calls.push(args.cwd); return { committed: false }; },
  }));
  const w = request('tools/call', { name: 'memory_commit_approved', arguments: { evidence_id: 'test' } });
  w.params._meta.cwd = 'elsewhere';
  assert.equal((await write(w)).result.isError, true);
  w.params._meta[key] = 'unknown';
  assert.equal((await write(w)).error.code, -32022);
  assert.deepEqual(calls, [cwd, cwd]);
});

test('installed launcher modes negotiate modern discovery and still accept legacy clients', () => {
  for (const [file, args] of [
    ['run-codex-memory-mcp.mjs', ['--global']],
    ['run-codex-memory-mcp.mjs', ['--global-async']],
    ['run-codex-approved-memory-write-mcp.mjs', ['--cwd', process.cwd()]],
  ]) {
    const script = fileURLToPath(new URL('../../scripts/' + file, import.meta.url));
    const input = [
      request('server/discover'),
      { ...request('tools/list'), id: 8 },
      { ...request('tools/call', { name: 'invalid', arguments: {} }), id: 9 },
    ];
    const send = (requests) => execFileSync(process.execPath, [script, ...args], {
      input: requests.map((r) => JSON.stringify(r)).join('\n') + '\n',
      encoding: 'utf8', timeout: 15000,
    }).trim().split('\n').map((line) => JSON.parse(line).result);
    const [info, list, denied] = send(input);
    assert.deepEqual(info.supportedVersions, ['2026-07-28']);
    assert.equal(denied.isError, true);
    const [init, old] = send(['initialize', 'tools/list'].map((method, id) => ({ jsonrpc: '2.0', method, id })));
    assert.equal(init.protocolVersion, '2025-06-18');
    assert.deepEqual(list.tools, old.tools);
  }
});

test('parallel global reads preserve response IDs, limit concurrency and drain at EOF', async () => {
  const calls = [1, 2, 3].map(id => ({
    ...request('tools/call', { name: 'memory_recall', arguments: { query: String(id) } }), id,
  }));
  const replies = [];
  let active = 0, peak = 0;
  let release;
  const first = new Promise(resolve => { release = resolve; });
  const timer = setTimeout(release, 3000);
  try {
    await serveCodexMemoryMcp({
      cwd: process.cwd(), discovery: true, parallelReads: true,
      input: Readable.from(calls.map(call => JSON.stringify(call) + '\n')),
      output: { write: line => {
        const response = JSON.parse(line);
        replies.push(response);
        if (response.id === 2) release();
      } },
      recall: async ({ query }) => {
        peak = Math.max(peak, ++active);
        if (query === '1') await first;
        active--;
        return { status: 'found', items: [query] };
      },
    });
    assert.equal(peak, 2);
    assert.deepEqual(replies.map(r => r.id), [2, 1, 3]);
    for (const r of replies) {
      assert.deepEqual(JSON.parse(r.result.content[0].text).items, [String(r.id)]);
    }
  } finally { clearTimeout(timer); }
});
