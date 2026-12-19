import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'before', 'by', 'do', 'does',
  'for', 'from', 'in', 'into', 'is', 'it', 'of', 'on', 'or', 'the', 'this',
  'to', 'use', 'uses', 'using', 'when', 'with', 'your', 'you', 'any', 'all',
  'only', 'skill', 'skills',
]);

const EXCLUDED_SEGMENTS = new Set([
  'node_modules', '.git', '.sandbox-secrets', 'secret', 'secrets',
  'credential', 'credentials',
  '.github-delivery-backups', '.github-delivery-hotfix-backups',
]);

export function tokenize(text = '') {
  const result = new Set();
  for (const match of text.toLowerCase().matchAll(/[a-z0-9]+/g)) {
    const token = match[0];
    if (token.length > 1 && !STOPWORDS.has(token)) result.add(token);
  }
  return result;
}

export function splitDiscovery(description) {
  const marker = description.match(/\b(?:do not use(?: merely)?(?: as (?:the )?entry[- ]?point)? (?:for|to)|not for)\b\s*:?\s*/i);
  if (!marker) return { positive: description, negative: '' };
  return {
    positive: description.slice(0, marker.index).trim(),
    negative: description.slice(marker.index + marker[0].length).trim(),
  };
}

export function similarity(left, right) {
  if (!left.size || !right.size) return 0;
  let intersection = 0;
  for (const token of left) if (right.has(token)) intersection += 1;
  const union = left.size + right.size - intersection;
  return union ? intersection / union : 0;
}

export function score(queryTokens, surfaceTokens) {
  if (!queryTokens.size || !surfaceTokens.size) return 0;
  let intersection = 0;
  for (const token of queryTokens) if (surfaceTokens.has(token)) intersection += 1;
  const recall = intersection / queryTokens.size;
  return Number(Math.max(similarity(queryTokens, surfaceTokens), recall * 0.85).toFixed(4));
}

export function parseFrontmatter(text = '') {
  const match = text.match(/^---\s*\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const lines = match[1].split(/\r?\n/);
  const result = {};
  for (let index = 0; index < lines.length; index += 1) {
    const field = lines[index].match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (!field) continue;
    const [, key, raw] = field;
    if (/^[>|][+-]?$/.test(raw.trim())) {
      const parts = [];
      for (let child = index + 1; child < lines.length; child += 1) {
        if (/^\S[^:]*:/.test(lines[child])) break;
        const value = lines[child].match(/^\s+(.*)$/);
        if (value) parts.push(value[1].trim());
      }
      result[key] = parts.join(' ').trim();
    } else {
      result[key] = raw.trim().replace(/^(?:"|')|(?:"|')$/g, '');
    }
  }
  return result;
}

export function isExcluded(filePath) {
  return path.resolve(filePath).split(path.sep).some((part) => EXCLUDED_SEGMENTS.has(part.toLowerCase()));
}

export async function pathExists(target) {
  try {
    await stat(target);
    return true;
  } catch {
    return false;
  }
}

export async function readText(target, limit = Infinity) {
  try {
    const text = await readFile(target, 'utf8');
    return text.slice(0, limit);
  } catch {
    return '';
  }
}

// Bound filesystem work even for large plugin trees. Keep result order independent of I/O timing.
export async function mapInventory(items, read) {
  const results = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await read(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, items.length) }, worker));
  return results;
}

export async function walkFiles(root) {
  if (isExcluded(root)) return [];
  const files = [];
  let level = [{ directory: root, output: files }];
  while (level.length) {
    const next = [];
    await mapInventory(level, async ({ directory, output }) => {
      const entries = await readdir(directory, { withFileTypes: true }).catch(() => []);
      entries.sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of entries) {
        if (EXCLUDED_SEGMENTS.has(entry.name.toLowerCase())) continue;
        const full = path.join(directory, entry.name);
        if (entry.isDirectory()) {
          // Reserve the directory's position to preserve depth-first traversal order.
          const children = [];
          output.push(children);
          next.push({ directory: full, output: children });
        } else if (entry.isFile()) output.push(full);
      }
    });
    level = next;
  }
  return files.flat(Infinity);
}

export function isInside(parent, candidate) {
  const parentPath = path.resolve(parent);
  const candidatePath = path.resolve(candidate);
  const relative = path.relative(parentPath, candidatePath);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

export function sha256(value) {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function normalizeSlash(value) {
  return String(value).replaceAll('\\', '/');
}

export function parseJsonLines(text, label, errors) {
  const rows = [];
  const ids = new Set();
  text.split(/\r?\n/).forEach((line, index) => {
    if (!line.trim()) return;
    try {
      const row = JSON.parse(line);
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        errors.push(`${label} line ${index + 1}: expected a case object`);
        return;
      }
      if (ids.has(row.id)) errors.push(`${label} line ${index + 1}: duplicate case '${row.id}'`);
      ids.add(row.id);
      rows.push(row);
    } catch (error) {
      errors.push(`${label} line ${index + 1}: invalid JSON (${error.message})`);
    }
  });
  return rows;
}
