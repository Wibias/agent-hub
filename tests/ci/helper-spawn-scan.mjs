import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const LAUNCHERS = new Set(['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']);
const HELPERS = new Set(['canonicalJson', 'nonEmpty', 'sha256']);

export const HELPER_MODULES = {
  canonicalJson: 'lib/canonical-json.mjs',
  nonEmpty: 'lib/non-empty.mjs',
  sha256: 'lib/sha256.mjs',
};

const SKIP_DIRS = new Set(['node_modules', '.git']);

function walk(root, out = []) {
  for (const name of readdirSync(root)) {
    if (SKIP_DIRS.has(name)) continue;
    const abs = join(root, name);
    if (name === 'internal' && root.endsWith(`${sep}design-with-ai`)) continue;
    const info = statSync(abs);
    if (info.isDirectory()) walk(abs, out);
    else if (/\.(?:mjs|js|cjs)$/.test(name)) out.push(abs);
  }
  return out;
}

function stripCommentsAndStrings(source) {
  let out = '';
  let i = 0;
  let state = 'code';
  while (i < source.length) {
    const two = source.slice(i, i + 2);
    if (state === 'code') {
      if (two === '//' ) { state = 'line'; out += '  '; i += 2; continue; }
      if (two === '/*') { state = 'block'; out += '  '; i += 2; continue; }
      if (source[i] === "'") { state = 'single'; out += ' '; i += 1; continue; }
      if (source[i] === '"') { state = 'double'; out += ' '; i += 1; continue; }
      if (source[i] === '`') { state = 'template'; out += ' '; i += 1; continue; }
      out += source[i];
      i += 1;
      continue;
    }
    if (state === 'line') {
      out += source[i] === '\n' ? '\n' : ' ';
      if (source[i] === '\n') state = 'code';
      i += 1;
      continue;
    }
    if (state === 'block') {
      if (two === '*/') { out += '  '; state = 'code'; i += 2; continue; }
      out += source[i] === '\n' ? '\n' : ' ';
      i += 1;
      continue;
    }
    if (source[i] === '\\') { out += '  '; i += 2; continue; }
    const end = state === 'single' ? "'" : state === 'double' ? '"' : '`';
    if (source[i] === end) { out += ' '; state = 'code'; i += 1; continue; }
    out += source[i] === '\n' ? '\n' : ' ';
    i += 1;
  }
  return out;
}

function namedLaunchers(clause) {
  const names = [];
  for (const part of clause.split(',')) {
    const name = part.trim().split(/\s+as\s+/)[0].trim();
    if (LAUNCHERS.has(name)) names.push(name);
  }
  return names;
}

export function launchImports(source) {
  const names = new Set();
  const named = /(?:import|const|let|var)\s*\{([^}]+)\}\s*(?:from\s*|=\s*(?:await\s+)?import\s*\(\s*|=\s*require\s*\(\s*)['"]node:child_process['"]/g;
  const rest = source.replace(named, (whole, clause) => {
    for (const name of namedLaunchers(clause)) names.add(name);
    return ' '.repeat(whole.length);
  });
  if (/import\s+\*\s+as\s+\w+\s+from\s*['"]node:child_process['"]/.test(rest)
    || /import\s+\w+\s+from\s*['"]node:child_process['"]/.test(rest)
    || /require\s*\(\s*['"]node:child_process['"]\s*\)/.test(rest)
    || /import\s*\(\s*['"]node:child_process['"]\s*\)/.test(rest)) {
    names.add('*');
  }
  return [...names].sort();
}

const FUNCTION_DECL = /^(?:export\s+)?(?:async\s+)?function\s+(canonicalJson|nonEmpty|sha256)\s*\(/;
const BOUND_FUNCTION = /^(?:export\s+)?(?:const|let|var)\s+(canonicalJson|nonEmpty|sha256)\s*=\s*(?:async\s+)?(?:function\b|(?:\([^;\n]*\)|[A-Za-z_$][\w$]*)\s*=>)/;

function definitionText(lines, index) {
  let text = lines[index] ?? '';
  for (let i = index + 1; i < lines.length && !text.includes(';'); i += 1) {
    text += `\n${lines[i]}`;
  }
  return text;
}

// lib/sha256.mjs returns hex. A top-level sha256 arrow or function expression
// that calls .digest() with no encoding returns raw bytes instead, so it is
// not a copy of that module. See memory-engine/evidence-bound-webauthn-verifier.mjs.
function rawBytesSha256(definition) {
  return /\.digest\s*\(\s*\)/.test(definition) && !/\.digest\s*\(\s*['"]hex['"]\s*\)/.test(definition);
}

export function helperDefinitions(source) {
  const names = [];
  const original = source.split('\n');
  const lines = stripCommentsAndStrings(source).split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const declared = line.match(FUNCTION_DECL);
    if (declared && HELPERS.has(declared[1])) {
      names.push(declared[1]);
      continue;
    }
    const bound = line.match(BOUND_FUNCTION);
    if (!bound || !HELPERS.has(bound[1])) continue;
    if (bound[1] === 'sha256' && rawBytesSha256(definitionText(original, i))) continue;
    names.push(bound[1]);
  }
  return names;
}

export function scanRepository(root) {
  const helpers = [];
  const spawn = [];
  for (const abs of walk(root)) {
    const rel = relative(root, abs).split(sep).join('/');
    const source = readFileSync(abs, 'utf8');
    if (!rel.startsWith('lib/')) {
      for (const name of helperDefinitions(source)) helpers.push(`${name} ${rel}`);
    }
    const imported = launchImports(source);
    if (imported.length === 0) continue;
    const hidesWindow = /\bwindowsHide\b/.test(source);
    if (rel === 'lib/spawn.mjs' && hidesWindow) continue;
    spawn.push(rel);
  }
  helpers.sort();
  spawn.sort();
  return { helpers, spawn };
}

export function readList(text) {
  return text.split(/\r?\n/).filter((line) => line.trim() !== '' && !line.startsWith('#'));
}

export function helperErrors(found, baseline) {
  const errors = [];
  const allowed = new Set(baseline);
  const present = new Set(found);
  for (const line of found) {
    if (allowed.has(line)) continue;
    const [name, path] = line.split(' ');
    errors.push(`${path} defines top-level function ${name}. Import it from ${HELPER_MODULES[name]}. Do not add it to scripts/baselines/helper-defs.txt; that allowlist can only shrink.`);
  }
  for (const line of baseline) {
    if (present.has(line)) continue;
    const [name, path] = line.split(' ');
    errors.push(`scripts/baselines/helper-defs.txt lists "${line}", but ${path} no longer defines top-level function ${name}. Remove it so the allowlist can only shrink. Import new copies from ${HELPER_MODULES[name] ?? 'lib/'}.`);
  }
  return errors;
}

export function spawnErrors(found, baseline) {
  const errors = [];
  const allowed = new Set(baseline);
  const present = new Set(found);
  for (const path of found) {
    if (allowed.has(path)) continue;
    const where = path === 'lib/spawn.mjs'
      ? 'lib/spawn.mjs imports spawn, exec, or fork from node:child_process without windowsHide. Keep windowsHide set in lib/spawn.mjs.'
      : `${path} imports spawn, exec, or fork from node:child_process outside lib/spawn.mjs. Import from lib/spawn.mjs so windowsHide stays set. Do not add it to scripts/baselines/direct-spawn.txt; that allowlist can only shrink.`;
    errors.push(where);
  }
  for (const path of baseline) {
    if (present.has(path)) continue;
    errors.push(`scripts/baselines/direct-spawn.txt lists ${path}, which no longer imports spawn, exec, or fork from node:child_process outside lib/spawn.mjs. Remove it so the allowlist can only shrink.`);
  }
  return errors;
}
