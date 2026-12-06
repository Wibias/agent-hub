import { existsSync, globSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const NODE_VERSION_FILE = '.node-version';

const versionSpec = /^\d+(?:\.\d+){0,2}$/;
const mjsToken = /(?:^|[\s"'=])((?:\.\/)?(?:[\w.@*-]+\/)*[\w.@*-]+\.mjs)\b/g;

export function readCanonicalNodeVersion(root) {
  const text = readFileSync(resolve(root, NODE_VERSION_FILE), 'utf8').replace(/\r\n/g, '\n').trim();
  if (!versionSpec.test(text)) {
    throw new Error(`${NODE_VERSION_FILE} must contain one Node version spec such as 24`);
  }
  return text;
}

function unquote(value) {
  const quoted = value.match(/^(['"])(.*)\1$/);
  return quoted ? quoted[2] : value;
}

export function checkWorkflowNodeVersions(files, canonical) {
  const problems = [];
  for (const file of files) {
    const lines = file.text.replace(/\r\n/g, '\n').split('\n');
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const where = `${file.path}:${index + 1}`;
      const fileRef = line.match(/^\s*node-version-file:\s*(\S+)\s*$/);
      if (fileRef) {
        if (unquote(fileRef[1]) !== '.node-version') {
          problems.push(`${where}: node-version-file: ${fileRef[1]} — point actions/setup-node at node-version-file: .node-version (canonical Node ${canonical})`);
        }
        continue;
      }
      const literal = line.match(/^\s*node-version:\s*(\S.*?)\s*$/);
      if (literal) {
        problems.push(`${where}: node-version: ${literal[1]} — delete this literal and set node-version-file: .node-version (canonical Node ${canonical})`);
      }
      const matrix = line.match(/^\s*node:\s*\[([^\]]+)\]\s*$/);
      if (matrix && /\d/.test(matrix[1])) {
        problems.push(`${where}: node: [${matrix[1]}] — do not list Node versions in a workflow matrix; setup-node must use node-version-file: .node-version (canonical Node ${canonical})`);
      }
    }
  }
  return problems;
}

function logicalLines(body, folded) {
  if (folded) return [{ line: body[0]?.n ?? 1, text: body.map(entry => entry.text).join(' ') }];
  const lines = [];
  let pending = '';
  let start = 0;
  for (const entry of body) {
    if (!pending) start = entry.n;
    const continued = entry.text.endsWith('\\');
    pending += `${pending ? ' ' : ''}${continued ? entry.text.slice(0, -1).trimEnd() : entry.text}`;
    if (!continued) {
      lines.push({ line: start, text: pending });
      pending = '';
    }
  }
  if (pending) lines.push({ line: start, text: pending });
  return lines;
}

function runBodies(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const bodies = [];
  for (let index = 0; index < lines.length; index += 1) {
    const header = lines[index].match(/^(\s*)run:\s*(.*)$/);
    if (!header) continue;
    const indent = header[1].length;
    const rest = header[2].trim();
    if (rest === '|' || rest === '|-' || rest === '|+' || rest === '>' || rest === '>-' || rest === '>+') {
      const body = [];
      let next = index + 1;
      for (; next < lines.length; next += 1) {
        if (lines[next].trim() === '') {
          body.push({ n: next + 1, text: '' });
          continue;
        }
        const width = lines[next].match(/^\s*/)[0].length;
        if (width <= indent) break;
        body.push({ n: next + 1, text: lines[next].trim() });
      }
      if (body.length) bodies.push({ folded: rest.startsWith('>'), body });
      index = next - 1;
    } else if (rest) {
      bodies.push({ folded: false, body: [{ n: index + 1, text: rest }] });
    }
  }
  return bodies;
}

function nodeInvokesScript(text) {
  return /\bnode(?:\.exe)?\s+(?!-e\b)(?!-p\b)/.test(text);
}

function repoMjs(token) {
  if (token.includes('$') || token.includes('..')) return '';
  const path = token.replace(/^\.\//, '');
  if (!path.endsWith('.mjs') || path.startsWith('/') || /^[A-Z][A-Z0-9_]*\//.test(path)) return '';
  return path;
}

export function checkWorkflowScripts(files, root) {
  const problems = [];
  for (const file of files) {
    for (const script of runBodies(file.text)) {
      for (const logical of logicalLines(script.body, script.folded)) {
        if (!nodeInvokesScript(logical.text)) continue;
        mjsToken.lastIndex = 0;
        for (const match of logical.text.matchAll(mjsToken)) {
          const path = repoMjs(match[1]);
          if (!path) continue;
          const where = `${file.path}:${logical.line}`;
          if (path.includes('*') || path.includes('?')) {
            const matches = globSync(path, { cwd: root });
            if (!matches.length) {
              problems.push(`${where}: node references ${path}, which matches no file. Pass a path that exists in the repo.`);
            }
            continue;
          }
          const absolute = resolve(root, path);
          const fromRoot = relative(root, absolute);
          const outside = fromRoot === '..' || fromRoot.startsWith(`..${sep}`) || isAbsolute(fromRoot);
          if (outside || !existsSync(absolute)) {
            const hint = path.includes('skill-ratchet')
              ? ' scripts/skill-ratchet.mjs re-exports skills/skill-ratchet/scripts/skill-ratchet.mjs; use one of those two files.'
              : ' Pass a .mjs file that exists in this repo.';
            problems.push(`${where}: node references ${path}, which is not a file in this repo.${hint}`);
          }
        }
      }
    }
  }
  return problems;
}

export function checkEnginesNode(spec, canonical) {
  const range = String(spec ?? '').trim();
  const floor = range.match(/^>=(\d+)(?:\.\d+){0,2}$/);
  if (!floor) {
    return [`memory-engine/package.json engines.node is ${JSON.stringify(range)} — use a >= major range that accepts .node-version (${canonical})`];
  }
  const major = Number(canonical.split('.')[0]);
  if (major < Number(floor[1])) {
    return [`memory-engine/package.json engines.node (${range}) rejects .node-version (${canonical}). Change .node-version, the only CI Node pin.`];
  }
  return [];
}

export function workflowFiles(root) {
  const dir = resolve(root, '.github/workflows');
  return readdirSync(dir)
    .filter(name => name.endsWith('.yml') || name.endsWith('.yaml'))
    .sort()
    .map(name => ({ path: `.github/workflows/${name}`, text: readFileSync(resolve(dir, name), 'utf8') }));
}

export function checkRepo(root) {
  const canonical = readCanonicalNodeVersion(root);
  const files = workflowFiles(root);
  const engines = JSON.parse(readFileSync(resolve(root, 'memory-engine/package.json'), 'utf8')).engines?.node;
  return [
    ...checkWorkflowNodeVersions(files, canonical),
    ...checkWorkflowScripts(files, root),
    ...checkEnginesNode(engines, canonical),
  ];
}

export function checkWorkflowText(path, text, canonical, root) {
  const files = [{ path, text }];
  return [
    ...checkWorkflowNodeVersions(files, canonical),
    ...(root ? checkWorkflowScripts(files, root) : []),
  ];
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const problems = checkRepo(root);
  if (!problems.length) {
    console.log(`CI Node version is ${readCanonicalNodeVersion(root)} from ${NODE_VERSION_FILE}; workflow script paths exist.`);
    return;
  }
  console.error(problems.join('\n'));
  process.exitCode = 1;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main();
