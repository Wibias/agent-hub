import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { deflateRawSync } from 'node:zlib';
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

test('diagram arrows retain their own grammar and malformed sequence diagnostics',
  { skip: python ? false : 'Python interpreter unavailable' }, () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'agenthub-arrow-'));
    try {
      const run = (language, text) => {
        const source = path.join(folder, language === 'mermaid' ? 'test.mmd' : 'test.puml');
        fs.writeFileSync(source, text);
        return spawnSync(python, [
          path.join(skillRoot, 'scripts', language + '_extract.py'), source, '--json',
        ], { cwd: repoRoot, encoding: 'utf8', timeout: 15000 });
      };
      const flow = run('mermaid', 'flowchart LR\nnode-key -->|go| B -.-> C --- D\n');
      assert.equal(flow.status, 0, flow.stderr || flow.stdout);
      const [diagram] = JSON.parse(flow.stdout).diagrams;
      assert.equal(diagram.edges.length, 3);
      assert.equal(diagram.edges[0].label, 'go');
      assert.equal(diagram.edges[1].style, 'dashed');
      assert.equal(diagram.edges[2].undirected, true);
      assert.notEqual(run('mermaid', 'flowchart LR\nA --!> B\n').status, 0);
      const styled = run('plantuml', '@startuml\nparticipant A\nA -[#red]> B: go\n@enduml\n');
      assert.equal(styled.status, 0, styled.stderr || styled.stdout);
      assert.equal(JSON.parse(styled.stdout).diagrams[0].edges.length, 1);
      for (const [language, text] of [
        ['mermaid', 'sequenceDiagram\nA -->>\n'],
        ['plantuml', '@startuml\nparticipant A\nA <--\n@enduml\n'],
        ['plantuml', '@startuml\nparticipant A\n-[#red]> B\n@enduml\n'],
      ]) {
        const bad = run(language, text);
        assert.notEqual(bad.status, 0);
        assert.match(bad.stderr + bad.stdout, /malformed edge/);
      }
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

function runFixture(prefix, fn) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  try {
    const run = (script, args, env = process.env) => spawnSync(python, [
      path.join(skillRoot, 'scripts', script), ...args,
    ], { cwd: repoRoot, env, encoding: 'utf8', timeout: 15000 });
    fn(folder, run);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

test('geometry checks inherited SVG arrows and respects an explicit inline cancellation',
  { skip: python ? false : 'Python interpreter unavailable' }, () => {
    runFixture('agenthub-marker-', (folder, run) => {
      const file = path.join(folder, 'connectors.html');
      const marker = 'marker-end="url(#arrow)"';
      const line = (attrs = '') => '<line x1="20" y1="20" x2="105" y2="68" stroke="#333" ' + attrs + '/>';
      const check = (body) => {
        fs.writeFileSync(file, '<svg viewBox="0 0 640 360"><defs><marker id="arrow" markerWidth="8" markerHeight="8"><path d="M0 0 L8 4 L0 8 Z"/></marker></defs>' + body + '</svg>');
        return run('verify_geometry.py', [file]);
      };
      const direct = check(line(marker));
      assert.equal(direct.status, 1, direct.stderr || direct.stdout);
      assert.match(direct.stdout, /diagonal segment/);
      const inherited = check('<g ' + marker + '><g>' + line() + '</g></g>');
      assert.equal(inherited.status, 1, inherited.stdout || inherited.stderr);
      assert.match(inherited.stdout, /diagonal segment/);
      const cancelled = check('<g ' + marker + '>' + line('style="marker-end:none"') + '</g>');
      assert.equal(cancelled.status, 0, cancelled.stdout || cancelled.stderr);
    });
  });

test('geometry findings keep the authored label intact and survive an ASCII-only terminal',
  { skip: python ? false : 'Python interpreter unavailable' }, () => {
    runFixture('agenthub-label-', (folder, run) => {
      const file = path.join(folder, 'text.html');
      fs.writeFileSync(file, '<svg viewBox="0 0 640 360">'
        + '<rect x="100" y="60" width="160" height="64" fill="#fff" stroke="#333"/>'
        + '<text data-note="a > b" x="180" y="90" text-anchor="middle"><tspan data-note="c > d">API 🧪</tspan></text>'
        + '<rect x="248" y="60" width="160" height="64" fill="#fff" stroke="#333"/>'
        + '<text x="328" y="90" text-anchor="middle">Cache</text></svg>');
      const result = run('verify_geometry.py', [file], { ...process.env, PYTHONIOENCODING: 'ascii' });
      assert.equal(result.status, 1, result.stderr || result.stdout);
      assert.match(result.stdout, /'API \\U0001f9ea'.*'Cache' overlap/);
      assert.doesNotMatch(result.stdout + result.stderr, /Traceback|b"[^']*API/);
    });
  });

test('SVG export keeps Unicode filename namespaces distinct and supplies only missing intrinsic sizes',
  { skip: python ? false : 'Python interpreter unavailable' }, () => {
    runFixture('agenthub-export-', (folder, run) => {
      const svg = (name, rootAttrs = '') => {
        const input = path.join(folder, name + '.html');
        const output = path.join(folder, name + '.svg');
        fs.writeFileSync(input, '<svg viewBox="-20 15 640 360" ' + rootAttrs + '><rect width="640" height="360"/></svg>');
        const result = run('export_svg.py', [input, output, '--system-fonts'], { ...process.env, PYTHONIOENCODING: 'utf-8' });
        assert.equal(result.status, 0, result.stderr || result.stdout);
        return fs.readFileSync(output, 'utf8').match(/<svg\b[^>]*>/)[0];
      };
      const first = svg('流程');
      const second = svg('架構');
      assert.notEqual(first.match(/\bid="([^"]+)"/)[1], second.match(/\bid="([^"]+)"/)[1]);
      assert.match(first, /\bwidth="640"/);
      assert.match(first, /\bheight="360"/);
      const authored = svg('responsive', 'width="46%"');
      assert.match(authored, /\bwidth="46%"/);
      assert.doesNotMatch(authored, /\bheight=/);
    });
  });

test('draw.io importer reports the malformed compressed page without a stack trace',
  { skip: python ? false : 'Python interpreter unavailable' }, () => {
    runFixture('agenthub-drawio-', (folder, run) => {
      const file = path.join(folder, 'sample.drawio');
      const markup = (xml) => '<mxfile><diagram name="Page A">'
        + deflateRawSync(encodeURIComponent(xml)).toString('base64') + '</diagram></mxfile>';
      fs.writeFileSync(file, markup('<mxGraphModel><root><mxCell id="0"/></root></mxGraphModel>'));
      const good = run('drawio_extract.py', [file, '--json']);
      assert.equal(good.status, 0, good.stderr || good.stdout);
      JSON.parse(good.stdout);
      fs.writeFileSync(file, markup('<mxGraphModel><root>'));
      const bad = run('drawio_extract.py', [file, '--json']);
      assert.notEqual(bad.status, 0);
      assert.match(bad.stderr, /page \d+: malformed XML/);
      assert.doesNotMatch(bad.stderr, /Traceback/);
    });
  });
