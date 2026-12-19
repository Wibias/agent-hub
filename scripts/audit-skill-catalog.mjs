#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  mapInventory, normalizeSlash, parseFrontmatter, readText, score, similarity, splitDiscovery, tokenize, walkFiles,
} from '../skills/skill-ratchet/scripts/shared.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');

function parseArgs(argv) {
  const options = {
    skillsRoot: path.join(repoRoot, 'skills'),
    cases: path.join(repoRoot, 'tests', 'skill-catalog', 'catalog-routing.jsonl'),
    json: false,
    strict: false,
    reviewPrompt: false,
    threshold: 0.4,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--skills-root') options.skillsRoot = path.resolve(argv[++i]);
    else if (arg === '--cases') options.cases = path.resolve(argv[++i]);
    else if (arg === '--json') options.json = true;
    else if (arg === '--strict') options.strict = true;
    else if (arg === '--review-prompt') options.reviewPrompt = true;
    else if (arg === '--overlap-report') options.overlapReport = true;
    else if (arg === '--threshold') options.threshold = Number(argv[++i]?.trim() || NaN);
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!(options.threshold >= 0 && options.threshold <= 1)) throw new Error('--threshold must be between 0 and 1');
  return options;
}

function classification(filePath, metadata, description) {
  const normalized = normalizeSlash(filePath).toLowerCase();
  const status = String(metadata.status ?? '').toLowerCase();
  if (['inactive', 'retired', 'disabled'].includes(status) || String(metadata.deprecated).toLowerCase() === 'true') return 'inactive';
  if (normalized.includes('/skills/superpowers/')) return 'vendored';
  if (/\bredirect\b/i.test(description)) return 'redirect';
  return 'active';
}

function invocationMatcher(name, kind, description) {
  const redirect = kind === 'redirect';
  if (!redirect && !/\bexplicit(?:-only|\s+only)\b|\buse only when\b/i.test(description)) return null;

  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const exact = '(?<![\\w-])' + escaped + '(?![\\w-])';
  const verb = '\\b(?:use|run|invoke|apply|trigger)\\s+(?:the\\s+)?[/$]?';
  const negated = new RegExp(
    "(?:\\b(?:do not|don['’]t|never)\\s+" + verb + '|\\b(?:avoid|skip|without)\\s+(?:(?:using|running|invoking)\\s+)?[/$]?)' + exact, 'i',
  );
  const explicit = '(?:' + verb + '|(?:^|\\s)[/$])' + exact;
  const named = redirect ? '^\\s*(?:please\\s+)?' + exact : exact + '\\s+(?:skill|specialist|workflow)\\b';
  const invoked = new RegExp(explicit + '|' + named, 'i');
  return (prompt) => !negated.test(prompt) && invoked.test(prompt);
}

async function loadCatalog(skillsRoot) {
  const files = (await walkFiles(skillsRoot)).filter((file) => path.basename(file) === 'SKILL.md');
  const catalog = await mapInventory(files, async (file) => {
    const text = await readText(file, 16384);
    const metadata = parseFrontmatter(text);
    const description = metadata.description ?? '';
    const name = metadata.name || path.basename(path.dirname(file));
    const split = splitDiscovery(description);
    const kind = classification(file, metadata, description);
    const negatives = tokenize(split.negative);
    for (const token of tokenize(name)) negatives.delete(token);
    return {
      name,
      path: normalizeSlash(path.relative(repoRoot, file) || file),
      root_relative: normalizeSlash(path.relative(skillsRoot, file)),
      description,
      classification: kind,
      invocation: invocationMatcher(name, kind, description),
      positive_tokens: tokenize(`${name} ${split.positive}`),
      negative_tokens: negatives,
    };
  });

  const grouped = new Map();
  for (const entry of catalog) {
    const key = entry.name.toLowerCase();
    const group = grouped.get(key) ?? [];
    group.push(entry);
    grouped.set(key, group);
  }
  const deduped = [];
  for (const group of grouped.values()) {
    group.sort((a, b) => {
      const aDepth = a.root_relative.split('/').length;
      const bDepth = b.root_relative.split('/').length;
      return aDepth - bDepth || a.root_relative.localeCompare(b.root_relative);
    });
    const [{ root_relative, ...canonical }, ...variants] = group;
    canonical.variant_count = variants.length;
    deduped.push(canonical);
  }
  deduped.sort((a, b) => a.name.localeCompare(b.name) || a.path.localeCompare(b.path));
  return deduped;
}

function workflowLeak(description) {
  return /\b(?:must|always)\s+(?:run|load|read|execute|call|invoke)\b/i.test(description)
    || /\b(?:do not|don't|never)\s+(?:run|load|read|execute|call|invoke)\b/i.test(description)
    || /(?:^|[\s`])(?:scripts\/|scripts\\)[^\s`]+/i.test(description)
    || /\bnode\s+[^.\s]+\.m?js\b/i.test(description);
}

function broadTrigger(description) {
  return /\buse when (?:working with|writing|building|fixing|debugging|testing|finishing|committing)\b/i.test(description);
}

function sharedTokenCount(left, right) {
  let count = 0;
  for (const token of left) if (right.has(token)) count += 1;
  return count;
}

function findingsFor(catalog) {
  const findings = [];
  for (const entry of catalog) {
    if (entry.classification === 'inactive') continue;
    if (workflowLeak(entry.description)) findings.push({
      code: 'WORKFLOW_LEAK', severity: 'warning', skill: entry.name,
      message: 'Discovery description contains execution procedure that belongs in the skill workflow.',
    });
    if (broadTrigger(entry.description)) findings.push({
      code: 'BROAD_TRIGGER', severity: 'warning', skill: entry.name,
      message: 'Discovery description uses a broad activity trigger that can absorb unrelated requests.',
    });
  }

  const routable = catalog.filter((entry) => entry.classification === 'active');
  for (let i = 0; i < routable.length; i += 1) {
    for (let j = i + 1; j < routable.length; j += 1) {
      const left = routable[i];
      const right = routable[j];
      const overlap = similarity(left.positive_tokens, right.positive_tokens);
      if (overlap < 0.42 || sharedTokenCount(left.positive_tokens, right.positive_tokens) < 4) continue;
      findings.push({
        code: 'DISCOVERY_OVERLAP', severity: 'info', skills: [left.name, right.name],
        score: Number(overlap.toFixed(4)),
        message: 'Active discovery surfaces overlap enough to merit semantic review.',
      });
    }
  }
  return findings;
}

async function loadCases(casesPath, strict) {
  const text = await readFile(casesPath, 'utf8');
  const ids = new Set();
  const cases = [];
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    try {
      const row = JSON.parse(line);
      if (!row.id || typeof row.prompt !== 'string' || !Object.hasOwn(row, 'expected_skill')) throw new Error('requires id, prompt, and expected_skill');
      if (row.expected_skill !== null && typeof row.expected_skill !== 'string') throw new Error('expected_skill must be string or null');
      if (strict) {
        if (typeof row.id !== 'string' || !row.id.trim() || !row.prompt.trim()) throw new Error('requires non-empty id and prompt');
        if (row.expected_skill !== null && !row.expected_skill.trim()) throw new Error('expected_skill must be a non-empty name or null');
        if (ids.has(row.id)) throw new Error(`duplicate case ID ${row.id}`);
        ids.add(row.id);
      }
      cases.push(row);
    } catch (error) {
      throw new Error(`${casesPath}:${index + 1}: ${error.message}`);
    }
  }
  if (strict && !cases.length) throw new Error(`${casesPath}: no routing cases`);
  return cases;
}

function routeCase(row, catalog, threshold) {
  const queryTokens = tokenize(row.prompt);
  const candidates = [];
  for (const entry of catalog) {
    if (entry.classification === 'inactive' || entry.classification === 'vendored') continue;
    let candidateScore = score(queryTokens, entry.positive_tokens);
    if (sharedTokenCount(queryTokens, entry.negative_tokens) >= 2) candidateScore = 0;
    if (entry.invocation) {
      candidateScore = entry.invocation(row.prompt) ? Math.max(candidateScore, 0.95) : 0;
    }
    candidates.push({ name: entry.name, classification: entry.classification, score: candidateScore });
  }
  candidates.sort((a, b) => b.score - a.score
    || Number(b.classification === 'active') - Number(a.classification === 'active')
    || a.name.localeCompare(b.name));
  const top = candidates[0];
  const second = candidates[1];
  const actualSkill = top?.score > 0 && top.score >= threshold ? top.name : null;
  const ambiguous = actualSkill !== null && second?.score >= threshold && second.score >= top.score * 0.9;
  return {
    id: row.id,
    prompt: row.prompt,
    expected_skill: row.expected_skill,
    actual_skill: actualSkill,
    top_score: top?.score ?? 0,
    ambiguous: Boolean(ambiguous),
    candidates: candidates.slice(0, 5),
    pass: actualSkill === row.expected_skill && !ambiguous,
  };
}

function reviewPrompt(result) {
  const catalogLines = result.catalog
    .filter((entry) => entry.classification !== 'inactive')
    .map((entry) => `- ${entry.name} [${entry.classification}]: ${entry.description}`)
    .join('\n');
  const caseLines = result.cases.map((row) => `- ${row.id}: ${row.prompt} -> ${JSON.stringify(row.expected_skill)}`).join('\n');
  return `Review this Agent Skill discovery catalog as discovery metadata only.\n\nRules:\n- Judge routing from name + description first.\n- A generic request may correctly route to no skill.\n- Prefer canonical active owners over redirects unless the user explicitly invokes the redirect alias.\n- Open a full SKILL.md only when name + description remain genuinely ambiguous.\n- Report broad triggers, workflow leakage, and collisions. Do not rewrite skills in this review.\n\nCatalog:\n${catalogLines}\n\nCases:\n${caseLines}\n`;
}

export async function auditCatalog(options) {
  const rawCases = await loadCases(options.cases, options.strict);
  const catalog = await loadCatalog(options.skillsRoot);
  if (options.strict && !catalog.some((entry) => ['active', 'redirect'].includes(entry.classification))) {
    throw new Error(`${options.skillsRoot}: no routable skills`);
  }
  const cases = rawCases.map((row) => routeCase(row, catalog, options.threshold));
  const findings = findingsFor(catalog);
  return {
    catalog: catalog.map(({ positive_tokens, negative_tokens, invocation, ...entry }) => entry),
    findings,
    cases,
    summary: {
      skills: catalog.length,
      active: catalog.filter((entry) => entry.classification === 'active').length,
      redirects: catalog.filter((entry) => entry.classification === 'redirect').length,
      vendored: catalog.filter((entry) => entry.classification === 'vendored').length,
      inactive: catalog.filter((entry) => entry.classification === 'inactive').length,
      findings: findings.length,
      case_failures: cases.filter((row) => !row.pass).length,
    },
  };
}

function overlapReport(result) {
  const code = (value) => '`' + value + '`';
  const { summary, findings, cases } = result;
  const overlaps = findings.filter((row) => row.code === 'DISCOVERY_OVERLAP');
  const metadata = findings.filter((row) => row.code !== 'DISCOVERY_OVERLAP');
  const mismatches = cases.filter((row) => !row.pass);
  const section = (rows, format) => rows.length ? rows.map(format) : ['None.'];
  return [
    '# Skill catalog overlap report',
    '',
    'Generated from live SKILL.md frontmatter by `node scripts/audit-skill-catalog.mjs --overlap-report`.',
    'This is a lexical screen, not proof of actual model routing or absence of semantic overlap.',
    '',
    `Catalog: ${summary.skills} entries (${summary.active} active, ${summary.redirects} redirects, ${summary.vendored} vendored, ${summary.inactive} inactive).`,
    '',
    '## Active description overlaps',
    '',
    ...section(overlaps, (row) => `- ${row.skills.map(code).join(' ↔ ')} (${row.score.toFixed(4)})`),
    '',
    '## Other discovery findings',
    '',
    ...section(metadata, (row) => `- ${code(row.skill)}: ${row.code}. ${row.message}`),
    '',
    `## Routing-case mismatches (${mismatches.length}/${cases.length})`,
    '',
    ...section(mismatches, (row) => `- ${code(row.id)}: expected ${code(row.expected_skill ?? 'no route')}; got ${code(row.actual_skill ?? 'no route')}${row.ambiguous ? ' (ambiguous)' : ''}.`),
    '',
  ].join('\n');
}

function help() {
  return `Usage: node scripts/audit-skill-catalog.mjs [options]\n\nOptions:\n  --skills-root <path>  Skill tree to inspect (default: skills/)\n  --cases <path>        JSONL routing cases\n  --threshold <0..1>    Minimum deterministic route score (default: 0.4)\n  --json                Emit machine-readable result\n  --review-prompt       Print bounded model-review prompt\n  --overlap-report      Print the live Markdown overlap report\n  --strict              Exit non-zero on routing-case failures\n`;
}

const options = parseArgs(process.argv.slice(2));
if (options.help) {
  process.stdout.write(help());
  process.exit(0);
}
const result = await auditCatalog(options);
if (options.overlapReport) process.stdout.write(overlapReport(result));
else if (options.reviewPrompt) process.stdout.write(reviewPrompt(result));
else if (options.json) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
else {
  process.stdout.write(`Skill catalog audit: ${result.summary.skills} skills, ${result.summary.findings} finding(s), ${result.summary.case_failures} routing-case failure(s).\n`);
  for (const finding of result.findings) process.stdout.write(`- ${finding.code}: ${finding.skill ?? finding.skills?.join(' <-> ')}: ${finding.message}\n`);
  for (const row of result.cases.filter((entry) => !entry.pass)) process.stdout.write(`- ROUTING_CASE ${row.id}: expected ${JSON.stringify(row.expected_skill)}, got ${JSON.stringify(row.actual_skill)}${row.ambiguous ? ' (ambiguous)' : ''}\n`);
}
if (options.strict && result.cases.some((row) => !row.pass)) process.exitCode = 1;
