#!/usr/bin/env node
// Opt-in instruction maintenance check; no model calls, hooks or writes.
import { readFileSync, lstatSync, realpathSync } from 'node:fs';
import { resolve, relative, isAbsolute, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function checkInstructionContext(root, maxBytes = 16384) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1024) throw Error('Invalid byte budget');
  root = realpathSync(root);
  const source = resolve(root, 'AGENTS.md');
  if (!lstatSync(source).isFile() || lstatSync(source).isSymbolicLink()) throw Error('Expected regular AGENTS.md');
  const bytes = readFileSync(source);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const references = [...new Set([...text.matchAll(/`([^`\r\n]+)`/g)]
    .map(m => m[1]).filter(x => /^(?:agent-rules|policy)\/[A-Za-z0-9_./-]+\.md$/.test(x)))].sort();
  const problems = [];
  if (bytes.length > maxBytes) problems.push('INSTRUCTION_BUDGET_EXCEEDED');
  const git = spawnSync('git', ['-C', root, 'rev-parse', '--is-inside-work-tree'], { encoding: 'utf8', windowsHide: true });
  const inGit = git.status === 0 && git.stdout.trim() === 'true';
  for (const ref of references) {
    try {
      if (ref.split('/').some(p => !p || p === '.' || p === '..')) throw Error('Unsafe path');
      let path = root;
      for (const part of ref.split('/')) {
        path = resolve(path, part);
        if (lstatSync(path).isSymbolicLink()) throw Error('Linked reference');
      }
      const rel = relative(root, realpathSync(path));
      if (isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep) || !lstatSync(path).isFile()) throw Error('Outside scope or not a file');
      if (inGit) {
        const ignored = spawnSync('git', ['-C', root, 'check-ignore', '--quiet', '--', ref], { windowsHide: true });
        if (ignored.status === 0) problems.push('REFERENCE_IGNORED: ' + ref);
        else if (ignored.status !== 1) problems.push('REFERENCE_TRACKING_UNVERIFIED: ' + ref);
      }
    } catch (error) {
      problems.push('REFERENCE_INVALID: ' + ref + ' (' + error.message + ')');
    }
  }
  return { ok: !problems.length, root, bytes: bytes.length, maxBytes, headroomBytes: maxBytes - bytes.length, references: references.length, gitIgnoreChecked: inGit, problems };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    let root = process.cwd(), maxBytes = 16384;
    const args = process.argv.slice(2);
    for (let i = 0; i < args.length; i += 2) {
      if (!args[i+1]) throw Error('Expected --root or --max-bytes value');
      if (args[i] === '--root') root = args[i+1];
      else if (args[i] === '--max-bytes') maxBytes = Number(args[i+1]);
      else throw Error('Unknown option: ' + args[i]);
    }
    const result = checkInstructionContext(root, maxBytes);
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
  } catch (error) { console.error(error.message); process.exitCode = 2; }
}
