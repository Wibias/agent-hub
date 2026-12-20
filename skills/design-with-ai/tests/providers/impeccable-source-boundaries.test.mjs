import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { hasVisualImplementation } from '../../internal/impeccable/scripts/context.mjs';
import { runTextContentAnalyzers } from '../../internal/impeccable/scripts/detector/engines/regex/detect-text.mjs';
import { checkHtmlPatterns } from '../../internal/impeccable/scripts/detector/rules/checks.mjs';
import { isFullPage } from '../../internal/impeccable/scripts/detector/shared/page.mjs';
import { extractOriginal, extractVariant } from '../../internal/impeccable/scripts/live-accept.mjs';
import { buildManualEditEvidence } from '../../internal/impeccable/scripts/live-manual-edit-evidence.mjs';
import { writeBuffer } from '../../internal/impeccable/scripts/live/manual-edits-buffer.mjs';
import { inlineSvelteComponentAccept, parseSvelteComponentFile } from '../../internal/impeccable/scripts/live/svelte-component.mjs';
import { sourceRuleContexts } from '../../scripts/taste-rule-context.mjs';

function workspace(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'dwa-source-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  return cwd;
}

test('manual edit context decodes exactly one layer of HTML entities', t => {
  const cwd = workspace(t);
  writeBuffer(cwd, { entries: [{
    id: 'one',
    ops: [{ ref: 'a', originalText: 'Before', newText: 'After',
      nearbyEditableTexts: ['&amp;lt;tag&amp;gt;', '&lt;tag&gt;', '&quot;one&quot; &amp; &#39;two&apos;'] }],
  }] });
  const { ops } = buildManualEditEvidence({ cwd });
  assert.deepEqual(ops[0].contextHints, ['&lt;tag&gt;', '<tag>', '"one" & \'two\'']);
});

test('static analyzers count visible copy only, including after spaced end tags', () => {
  const copy = 'speed theater ' + '—'.repeat(8);
  for (const body of ['<script>' + copy + '</Script \t>', '<style>' + copy + '</style\n>', '<!--' + copy + '--!>', '<p>' + copy + '</p>']) {
    const html = '<html><body>' + body + '</body></html>';
    const visible = body.startsWith('<p>');
    assert.equal(checkHtmlPatterns(html).some(x => x.id === 'theater-slop-phrase'), visible, body);
    assert.equal(runTextContentAnalyzers(html, 'index.html').some(x => x.antipattern === 'em-dash-overuse'), visible, body);
  }
});

test('the browser bundle carries exactly the reviewed HTML detector function', () => {
  const read = file => readFileSync(new URL('../../internal/impeccable/scripts/detector/' + file, import.meta.url), 'utf8');
  const source = read('rules/checks.mjs');
  const start = source.indexOf('function checkHtmlPatterns(');
  const end = source.indexOf('// ─── Section 4: resolveBackground', start);
  assert.ok(start >= 0 && end > start);
  assert.ok(read('detect-antipatterns-browser.js').includes(source.slice(start, end)));
});

test('comments cannot splice separate fragments into a page or style declaration', t => {
  assert.equal(isFullPage('<ht<!-- note -->ml>'), false);
  assert.equal(isFullPage('<!-- <html> --!>'), false);
  assert.equal(isFullPage('<!-- note --><html>'), true);
  const cwd = workspace(t);
  mkdirSync(join(cwd, 'src'));
  const file = join(cwd, 'src', 'app.css');
  writeFileSync(file, 'a{col/* note */or: red;}'.repeat(5));
  assert.equal(hasVisualImplementation(cwd), false);
  writeFileSync(file, 'a{color: red;}'.repeat(5));
  assert.equal(hasVisualImplementation(cwd), true);
});

test('CSS context excludes the HTML before a style opener', () => {
  const [context] = sourceRuleContexts(['<div>text</div><style>.tab { color: red; }</style>'], 'app.html');
  assert.equal(context.segments[0].blockRefs[0].selector, '.tab');
});

test('Live accepts only a literal variant ID, preserving nested tags and excluding style bodies', () => {
  const lines = [
    '<div data-impeccable-variant="original">keep</div>',
    '<style>fake <div data-impeccable-variant="1">ignore</div></style>',
    '<style scoped />',
    '<section data-impeccable-variant="1"><section>real</section> end</section>',
    '<style>', '<section data-impeccable-variant="2">ignore</section>', '</style >',
    '<section data-impec<style />cable-variant="3">split</section>',
  ];
  const block = { start: 0, end: lines.length - 1 };
  assert.deepEqual(extractOriginal(lines, block), ['keep']);
  assert.deepEqual(extractVariant(lines, block, 1), ['<section>real</section> end']);
  for (const id of ['2', '3', '1.', '.*', '(', 'original']) {
    assert.equal(extractVariant(lines, block, id), null, id);
  }
});

test('Svelte parsing excludes scripts and rejects controls that exist only in comments', t => {
  const parsed = parseSvelteComponentFile('<script>let n = 1;</SCRIPT \n><p>Hello</p><style>p { color: red; }</style >');
  assert.equal(parsed.markup, '<p>Hello</p>');
  assert.deepEqual(parsed.cssLines, ['p { color: red; }']);
  const cwd = workspace(t);
  const manifest = { mode: 'insert', sourceFile: 'App.svelte', componentDir: 'preview', insertLine: 1 };
  mkdirSync(join(cwd, 'preview'));
  writeFileSync(join(cwd, 'App.svelte'), '<main>Existing</main>');
  writeFileSync(join(cwd, 'preview', 'v1.svelte'), '<!-- <button>Hidden</button> -->');
  const result = inlineSvelteComponentAccept(manifest, 1, null, cwd);
  assert.equal(result.handled, false);
  assert.match(result.error, /empty/);
  assert.equal(readFileSync(join(cwd, 'App.svelte'), 'utf8'), '<main>Existing</main>');
});
