import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function resolveReader(root) {
  const state = JSON.parse(readFileSync(join(root, 'active.json'), 'utf8'));
  for (const sha of new Set([state.current, state.previous, state.original])) {
    if (typeof sha !== 'string' || !/^[a-f0-9]{40}$/.test(sha)) continue;
    const entry = join(root, 'releases', sha, 'scripts', 'run-codex-memory-mcp.mjs');
    try {
      const mod = await import(pathToFileURL(entry).href);
      if (typeof mod.runMemoryMcp === 'function') return mod.runMemoryMcp;
    } catch {
      continue;
    }
  }
  throw new Error('No loadable reader release');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const serve = await resolveReader(import.meta.dirname);
    await serve(process.argv.slice(2));
  } catch {
    process.stderr.write('AgentHub read-only memory MCP could not start.\n');
    process.exitCode = 1;
  }
}
