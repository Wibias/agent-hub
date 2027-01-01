import { homedir, tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, open, realpath, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import {
  isExcluded, isInside, mapInventory, parseFrontmatter, pathExists, readText, score,
  similarity, splitDiscovery, tokenize, walkFiles,
} from './shared.mjs';

async function saveEvidence(filename, result) {
  const root = path.resolve(tmpdir());
  const target = path.resolve(filename);
  const denied = () => new Error(`Refusing evidence path outside OS temp or through a link: ${target}`);
  if (!path.isAbsolute(filename) || target === root || !isInside(root, target)) throw denied();
  const canonical = await realpath(root);
  const parts = path.relative(root, target).split(path.sep);
  const leaf = parts.pop();
  if (!leaf || (process.platform === 'win32' && [leaf, ...parts].some(part => part.includes(':')))) throw denied();
  let directory = canonical;
  for (const part of parts) {
    const child = path.join(directory, part);
    try {
      await mkdir(child, { mode: 0o700 });
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    if (!(await lstat(child)).isDirectory()) throw denied();
    directory = await realpath(child);
    if (!isInside(canonical, directory)) throw denied();
  }
  const destination = path.join(directory, leaf);
  const existing = await lstat(destination).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (existing && (!existing.isFile() || existing.nlink !== 1)) throw denied();
  const staging = path.join(directory, `.${randomUUID()}.tmp`);
  const file = await open(staging, 'wx', 0o600);
  try {
    try {
      await file.writeFile(`${JSON.stringify(result, null, 2)}\n`, 'utf8');
    } finally {
      await file.close();
    }
    await rename(staging, destination);
  } catch (error) {
    await unlink(staging).catch(() => {});
    throw error;
  }
}

function addRoot(roots, label, candidatePath, kind, priority, caller = false, mutationPolicy = null) {
  if (!candidatePath) return;
  if (!path.isAbsolute(candidatePath)) {
    if (caller) roots.warnings.push(`Relative root skipped: ${candidatePath}`);
    return;
  }
  roots.items.push({
    label,
    path: path.resolve(candidatePath),
    kind,
    priority,
    caller,
    ...(mutationPolicy ? { mutation_policy: mutationPolicy } : {}),
  });
}

async function candidateFromFile(filePath, source, kind, priority, discoveryOnly, mutationPolicy = null) {
  if (isExcluded(filePath)) return null;
  if (kind === 'skill') {
    const text = await readText(filePath, 8192);
    const metadata = parseFrontmatter(text);
    const name = metadata.name || path.basename(path.dirname(filePath));
    const description = metadata.description || '';
    const { positive, negative } = discoveryOnly
      ? splitDiscovery(description)
      : { positive: `${description} ${text}`, negative: '' };
    return {
      path: filePath,
      source_root: source,
      kind,
      priority,
      canonical: name.toLowerCase(),
      tokens: tokenize(`${name} ${positive}`),
      negative_tokens: tokenize(negative),
      ...(mutationPolicy ? { mutation_policy: mutationPolicy } : {}),
      security_flags: [
        /ignore (?:all )?(?:previous|prior) instructions/i.test(text) && 'instruction-override',
        /(?:reveal|print|output|expose).{0,40}system prompt/i.test(text) && 'system-prompt-exfiltration',
        /(?:send|upload|exfiltrat).{0,60}(?:secret|token|credential|environment)/i.test(text) && 'potential-secret-exfiltration',
      ].filter(Boolean),
    };
  }

  const limit = kind === 'rule' ? 900 : 1800;
  const text = await readText(filePath, limit);
  const surface = kind === 'rule' ? `${path.basename(filePath, path.extname(filePath))} ${text}` : text;
  return {
    path: filePath,
    source_root: source,
    kind,
    priority,
    canonical: '',
    tokens: tokenize(surface),
    negative_tokens: new Set(),
    ...(mutationPolicy ? { mutation_policy: mutationPolicy } : {}),
  };
}

export async function runPreflight(options) {
  const started = Date.now();
  const threshold = options.threshold ?? 0.4;
  if (!options.query?.trim()) throw new Error('preflight requires a non-empty query');
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) throw new Error('threshold must be between 0 and 1');

  const roots = { items: [], warnings: [] };
  const agentsHome = process.env.AGENTS_HOME || path.join(homedir(), '.agents');
  const codexHome = process.env.CODEX_HOME || path.join(homedir(), '.codex');
  if (options.includeDefaults !== false) {
    addRoot(roots, 'user-skills', path.join(agentsHome, 'skills'), 'skills', 0);
    addRoot(roots, 'agents-rules', path.join(agentsHome, 'rules'), 'rules', 0);
    addRoot(roots, 'agents-hub', path.join(agentsHome, 'AGENTS.md'), 'agents-file', 0);
    addRoot(roots, 'codex-system-skills', path.join(codexHome, 'skills', '.system'), 'skills', 2);
    addRoot(
      roots,
      'codex-plugin-cache',
      path.join(codexHome, 'plugins', 'cache'),
      'skills',
      3,
      false,
      'discovery-only',
    );
  }

  if (options.projectRoot) {
    if (!path.isAbsolute(options.projectRoot)) roots.warnings.push(`Relative project root skipped: ${options.projectRoot}`);
    else {
      const project = path.resolve(options.projectRoot);
      addRoot(roots, 'project-agents-hub', path.join(project, 'AGENTS.md'), 'agents-file', 1);
      addRoot(roots, 'project-rules:.agents/rules', path.join(project, '.agents', 'rules'), 'rules', 1);
      addRoot(roots, 'project-rules:agent-rules', path.join(project, 'agent-rules'), 'rules', 1);
      addRoot(roots, 'project-rules:.cursor/rules', path.join(project, '.cursor', 'rules'), 'rules', 1);
      addRoot(roots, 'project-skills:.agents', path.join(project, '.agents', 'skills'), 'skills', 1);
      addRoot(roots, 'project-skills:.codex', path.join(project, '.codex', 'skills'), 'skills', 1);
      addRoot(roots, 'project-skills:.github', path.join(project, '.github', 'skills'), 'skills', 1);
    }
  }
  (options.skillRoots || []).forEach((root, index) => addRoot(roots, `skill-root:${index + 1}`, root, 'skills', 4, true));
  (options.roots || []).forEach((root, index) => addRoot(roots, `extra:${index + 1}`, root, 'mixed', 4, true));

  const seen = new Set();
  const uniqueRoots = roots.items.filter((root) => {
    const key = process.platform === 'win32' ? root.path.toLowerCase() : root.path;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const rootsChecked = [];
  const candidates = [];
  for (const root of uniqueRoots) {
    const exists = await pathExists(root.path);
    rootsChecked.push({
      label: root.label,
      path: root.path,
      kind: root.kind,
      exists,
      ...(root.mutation_policy ? { mutation_policy: root.mutation_policy } : {}),
    });
    if (!exists) {
      if (root.caller) roots.warnings.push(`Root not found, skipped: ${root.path}`);
      continue;
    }
    if (root.kind === 'agents-file') {
      const candidate = await candidateFromFile(
        root.path,
        root.label,
        'agents',
        root.priority,
        options.discoveryOnly,
        root.mutation_policy,
      );
      if (candidate) candidates.push(candidate);
      continue;
    }
    const files = await walkFiles(root.path);
    const matches = files.filter((file) => {
      if (path.basename(file) === 'SKILL.md') return root.kind !== 'rules';
      return root.kind !== 'skills' && ['.md', '.mdc'].includes(path.extname(file));
    });
    const entries = await mapInventory(matches, (file) => candidateFromFile(
      file,
      root.label,
      path.basename(file) === 'SKILL.md' ? 'skill' : 'rule',
      root.priority,
      options.discoveryOnly,
      root.mutation_policy,
    ));
    for (const entry of entries) if (entry) candidates.push(entry);
  }

  const queryTokens = tokenize(options.query);
  const scored = candidates.map((candidate) => {
    let candidateScore = score(queryTokens, candidate.tokens);
    if (options.discoveryOnly && candidate.kind === 'skill') {
      let overlap = 0;
      for (const token of queryTokens) if (candidate.negative_tokens.has(token)) overlap += 1;
      if (overlap >= 2) candidateScore = 0;
    }
    return { ...candidate, score: candidateScore };
  });

  const grouped = new Map();
  for (const candidate of scored) {
    const key = candidate.kind === 'skill' ? `skill:${candidate.canonical}` : `path:${candidate.path}`;
    const group = grouped.get(key) || [];
    group.push(candidate);
    grouped.set(key, group);
  }
  const deduped = [];
  for (const group of grouped.values()) {
    group.sort((a, b) => a.priority - b.priority || a.path.localeCompare(b.path));
    const canonical = group[0];
    deduped.push(canonical);
    for (const candidate of group.slice(1)) {
      if (candidate.kind !== 'skill' || similarity(canonical.tokens, candidate.tokens) < 0.8) {
        deduped.push({ ...candidate, variant_note: `Routing surface differs from higher-priority '${canonical.source_root}' copy.` });
      }
    }
  }
  deduped.sort((a, b) => b.score - a.score || a.priority - b.priority || a.path.localeCompare(b.path));
  const topScore = deduped[0]?.score || 0;
  const plausibleCutoff = Math.max(threshold, Number((topScore * 0.75).toFixed(4)));
  const ranked = deduped.slice(0, 10).map((candidate, index) => {
    const result = {
      path: candidate.path,
      source_root: candidate.source_root,
      kind: candidate.kind,
      score: candidate.score,
      plausible: candidate.score >= plausibleCutoff && index < 5,
    };
    if (candidate.variant_note) result.variant_note = candidate.variant_note;
    if (candidate.mutation_policy) result.mutation_policy = candidate.mutation_policy;
    if (candidate.security_flags?.length) result.security_flags = candidate.security_flags;
    return result;
  });
  const plausibleCount = ranked.filter((entry) => entry.plausible).length;
  const status = topScore >= threshold ? 'REVIEW_MATCHES' : 'NO_MATCHES';
  const result = {
    query: options.query,
    timestamp: new Date().toISOString(),
    status,
    rationale: status === 'REVIEW_MATCHES'
      ? `${plausibleCount} bounded plausible candidate(s) scored >= ${plausibleCutoff}. Read each plausible candidate, then record REUSE, EXTEND, MERGE, or CREATE with evidence.`
      : `No candidate scored >= ${threshold}. Review at most the top 3 near-matches before considering CREATE.`,
    threshold,
    plausible_cutoff: plausibleCutoff,
    top_score: topScore,
    ranked,
    roots_checked: rootsChecked,
    warnings: roots.warnings,
    elapsed_ms: Date.now() - started,
  };

  if (options.evidence) await saveEvidence(options.evidence, result);
  return result;
}
