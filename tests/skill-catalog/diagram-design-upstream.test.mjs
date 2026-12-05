import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const skillRoot = path.join(repoRoot, 'skills/diagram-design');
const python = (process.platform === 'win32' ? ['py', 'python'] : ['python3', 'python'])
  .find((cmd) => spawnSync(cmd, ['--version'], { encoding: 'utf8' }).status === 0);

test('the vendored PlantUML extractor parses sequence data without rendering or executing it',
  { skip: python ? false : 'Python interpreter unavailable' }, () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'agenthub-puml-'));
    try {
      const source = path.join(folder, 'flow.puml');
      fs.writeFileSync(source,
        '@startuml\nparticipant Client\nparticipant Server\nClient -> Server: ping\n@enduml\n');
      const result = spawnSync(python, [
        path.join(skillRoot, 'scripts/plantuml_extract.py'), source, '--json',
      ], { cwd: repoRoot, encoding: 'utf8', timeout: 15000 });
      assert.equal(result.status, 0, result.stderr || result.stdout);
      const data = JSON.parse(result.stdout);
      assert.equal(data.diagrams_total, 1);
      assert.equal(data.diagrams.length, 1);
      assert.equal(data.diagrams[0].kind, 'sequence');
      assert.equal(data.diagrams[0].edges.length, 1);
      assert.equal(data.diagrams[0].nodes.length, 2);
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });

test('the AgentHub ownership layer exposes new types without replacing upstream provenance', () => {
  const skill = fs.readFileSync(path.join(skillRoot, 'SKILL.md'), 'utf8');
  const upstream = fs.readFileSync(path.join(skillRoot, 'UPSTREAM.md'), 'utf8');
  for (const relative of [
    'references/import-plantuml.md',
    'references/type-event-modeling.md',
    'references/type-git-graph.md',
    'references/type-requirement-traceability.md',
    'references/type-sbgn.md',
    'references/type-steps.md',
    'references/type-unit-grid.md',
  ]) {
    assert.ok(fs.existsSync(path.join(skillRoot, relative)), relative);
    assert.ok(skill.includes(relative), relative + ' must be an explicit route');
  }
  assert.match(upstream, /f6db0decea96de66b901331a0f79a8d4b147ebae/);
  assert.match(upstream, /8a6398c954b61fd98e0a7cfbd4f384ec10e1b7d6/);
  assert.match(skill, /project's existing design authority first/);
});

test('Mermaid imports only the selected block without losing relative quadrant semantics',
  { skip: python ? false : 'Python interpreter unavailable' }, () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'agenthub-mermaid-'));
    try {
      const source = path.join(folder, 'collection.md');
      fs.writeFileSync(source, [
        '```mermaid', 'pie', '"Unsupported": 2', '```',
        '```mermaid', 'flowchart', 'A[Ready] --> B[Done]', '```',
        '```mermaid', 'quadrantChart', 'x-axis Unclear --> Clear',
        'y-axis Light --> Heavy', 'quadrant-1 Prioritize',
        'On axis: [0.5, 0.8] radius: 5', '```', '',
      ].join('\n'));
      const run = (index) => spawnSync(python, [
        path.join(skillRoot, 'scripts/mermaid_extract.py'), source, '--diagram', index, '--json',
      ], { cwd: repoRoot, encoding: 'utf8', timeout: 15000 });
      const flow = run('1');
      assert.equal(flow.status, 0, flow.stderr || flow.stdout);
      const chart = run('2');
      assert.equal(chart.status, 0, chart.stderr || chart.stdout);
      const data = JSON.parse(chart.stdout);
      assert.equal(data.diagrams_total, 3);
      assert.equal(data.diagrams.length, 1);
      const [diagram] = data.diagrams;
      assert.deepEqual(diagram.x_axis, { low: 'Unclear', high: 'Clear' });
      assert.equal(diagram.quadrants[1], 'Prioritize');
      assert.deepEqual(diagram.points, [{ label: 'On axis', x: 0.5, y: 0.8 }]);
      assert.equal(diagram.discarded.style_directives, 1);
      const [flowDiagram] = JSON.parse(flow.stdout).diagrams;
      assert.equal(flowDiagram.direction, 'TB');
      assert.deepEqual(flowDiagram.edges.map(({ source, target }) => [source, target]), [['A', 'B']]);
      assert.equal(run('0').status, 2);
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });

test('geometry check names colliding nodes, measures the overlap, and clears after repair',
  { skip: python ? false : 'Python interpreter unavailable' }, () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'agenthub-diagram-overlap-'));
    try {
      const source = path.join(folder, 'diagram.html');
      const box = (x, label) =>
        `<rect x="${x}" y="60" width="160" height="64" fill="#fff" stroke="#333"/>`
        + `<text x="${x + 80}" y="90" text-anchor="middle">${label}</text>`;
      const run = (x) => {
        fs.writeFileSync(source, `<!doctype html><svg viewBox="0 0 640 360">${box(100, 'API')}${box(x, 'Cache')}</svg>`);
        return spawnSync(python, [
          path.join(skillRoot, 'scripts/verify_geometry.py'), source,
        ], { cwd: repoRoot, encoding: 'utf8', timeout: 15000 });
      };
      const overlap = run(248);
      assert.equal(overlap.status, 1, overlap.stderr || overlap.stdout);
      assert.match(overlap.stdout, /'API'.*'Cache' overlap by 12x64px.*move 'Cache' right 36px/);
      const repaired = run(284);
      assert.equal(repaired.status, 0, repaired.stderr || repaired.stdout);
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });
