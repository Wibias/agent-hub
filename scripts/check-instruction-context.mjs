#!/usr/bin/env node
// Opt-in instruction maintenance check; no model calls, hooks or writes.
import { readFileSync, lstatSync, realpathSync } from 'node:fs';
import { resolve, relative, isAbsolute, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Only skip per-file diagnostics when Git confirms the complete batch.
function allReferencesVerified(root, refs, requireTracked) {
  if (refs.length < 2 || refs.some(ref => ref.split('/').some(part => !part || part === '.' || part === '..'))) return false;
  const options = { windowsHide: true, encoding: 'utf8' };
  const ignored = spawnSync('git', ['-C', root, 'check-ignore', '--stdin', '-z'], {
    ...options, input: refs.join('\0') + '\0',
  });
  if (ignored.status !== 1 || ignored.stdout !== '') return false;
  if (!requireTracked) return true;
  const tracked = spawnSync('git', ['--literal-pathspecs', '-C', root, 'ls-files', '-z', '--error-unmatch', '--', ...refs], options);
  if (tracked.status !== 0) return false;
  const files = new Set(tracked.stdout.split('\0'));
  return refs.every(ref => files.has(ref));
}

export function checkInstructionContext(root, maxBytes = 16384, { requireTracked = false } = {}) {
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
  const verified = inGit && allReferencesVerified(root, references, requireTracked);
  if (requireTracked && !inGit) problems.push('REFERENCE_TRACKING_UNAVAILABLE');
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
      if (inGit && !verified) {
        const ignored = spawnSync('git', ['-C', root, 'check-ignore', '--quiet', '--', ref], { windowsHide: true });
        if (ignored.status === 0) problems.push('REFERENCE_IGNORED: ' + ref);
        else if (ignored.status !== 1) problems.push('REFERENCE_TRACKING_UNVERIFIED: ' + ref);
        else if (requireTracked) {
          const tracked = spawnSync('git', ['--literal-pathspecs', '-C', root, 'ls-files', '--error-unmatch', '--', ref], { windowsHide: true });
          if (tracked.status === 1) problems.push('REFERENCE_UNTRACKED: ' + ref);
          else if (tracked.status !== 0) problems.push('REFERENCE_TRACKING_UNVERIFIED: ' + ref);
        }
      }
    } catch (error) {
      problems.push('REFERENCE_INVALID: ' + ref + ' (' + error.message + ')');
    }
  }
  return { ok: !problems.length, root, bytes: bytes.length, maxBytes, headroomBytes: maxBytes - bytes.length, references: references.length, gitIgnoreChecked: inGit, problems };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    let root = process.cwd(), maxBytes = 16384, requireTracked = false;
    const args = process.argv.slice(2);
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === '--require-tracked') {
        requireTracked = true;
      } else if (arg === '--root' || arg === '--max-bytes') {
        const value = args[++i];
        if (!value || value.startsWith('--')) throw Error('Expected value for ' + arg);
        if (arg === '--root') root = value;
        else maxBytes = Number(value);
      } else {
        throw Error('Unknown option: ' + arg);
      }
    }
    const result = checkInstructionContext(root, maxBytes, { requireTracked });
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
  } catch (error) { console.error(error.message); process.exitCode = 2; }
}
