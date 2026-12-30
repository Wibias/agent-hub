import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCodexAgentPipelineHook } from '../../scripts/codex-agent-memory-pipeline-hook.mjs';
import { desktopOptions, isSuggestion } from '../../memory-engine/desktop-rollout.mjs';

test('agent Stop resolves the same desktop workspace for capture, scope and Git', async t => {
  const local = mkdtempSync(join(tmpdir(), 'hub-stop-'));
  const previous = process.env.LOCALAPPDATA;
  t.after(() => {
    if (previous === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = previous;
    rmSync(local, { recursive: true, force: true });
  });
  process.env.LOCALAPPDATA = local;
  const workspace = join(local, 'chat');
  mkdirSync(workspace);
  mkdirSync(join(local, 'agent-hub'));
  writeFileSync(join(local, 'agent-hub', 'desktop-memory.json'),
    JSON.stringify({ phase: 4, agentHubWorkspace: workspace }));
  const repo = fileURLToPath(new URL('../../', import.meta.url)).slice(0, -1);
  const event = { hook_event_name: 'Stop', session_id: 's', turn_id: 't', cwd: workspace, last_assistant_message: 'test' };
  for (const root of [repo, workspace]) {
    if (root === workspace) mkdirSync(join(workspace, '.git'));
    const seen = [];
    await runCodexAgentPipelineHook({
      event, configOptions: { ignoreMemoryEnv: true },
      captureDecision: ({event}) => seen.push(event.cwd),
      resolveProjectScope: ({event}) => { seen.push(event.cwd); return { projectId: 'p' }; },
      resolveGit: ({cwd}) => { seen.push(cwd); return { branch: 'main' }; },
      inspectQueue: () => 'empty',
    });
    assert.deepEqual(seen, [root, root, root]);
    assert.equal(event.cwd, workspace);
  }
});

test('Desktop suggestion generation is not a user instruction', () => {
  const prompt = 'This is an app-generated request for a suggested next user message. The user did not write this message.';
  assert.equal(isSuggestion({hook_event_name:'UserPromptSubmit',prompt}), true);
  assert.equal(isSuggestion({hook_event_name:'UserPromptSubmit',prompt:'Explain ' + prompt}), false);
  assert.equal(isSuggestion({hook_event_name:'Stop'}), false);
});

const settings = { phase: 4, agentHubWorkspace: 'C:/chat/Hub', calibratedShadow: true };
const hook = { recallRelevance: true, recallFastPathShadowReplay: true };
test('only the asynchronous fallback drains if the watcher disappears', () => {
  for (const queueReceipt of [true,false]) {
    const base = {queueReceipt, judgeTimeoutMs:120000};
    const {options} = desktopOptions('C:/hub',base,{phase:4,queueReceipt:true},'C:/hub',false);
    assert.equal(options.durableStop,true);
    assert.equal(!!options.drainOnce,!queueReceipt);
  }
});
test('only the exact configured workspace uses the Hub checkout and history', () => {
  const local = desktopOptions('C:/chat/Hub', hook, settings, 'C:/hub', false);
  assert.equal(local.cwd, 'C:/hub');
  assert.equal(local.options.marrowProject, 'AgentHub');
  assert.equal(local.options.historyRoot, 'C:/chat/Hub');
  assert.equal(local.options.calibratedShadow, true);
  assert.equal(local.options.recallFastPath, undefined);
  const child = desktopOptions('C:/chat/Hub/other', hook, settings, 'C:/hub', false);
  assert.equal(child.cwd, 'C:/chat/Hub/other');
  assert.equal(child.options.marrowProject, undefined);
  assert.equal(child.options.decisionCache, true);
});
test('phases preserve old behavior on rollback and without a live worker', () => {
  for (const phase of [0,1,2,3,4,5]) {
    const {options} = desktopOptions('C:/hub', hook, {phase}, 'C:/hub', true);
    assert.equal(!!options.durableStop, phase >= 1 && phase <= 4);
    assert.equal(!!options.warmRecall, phase >= 2 && phase <= 4);
    assert.equal(!!options.decisionCache, phase >= 3 && phase <= 4);
    assert.equal(!!options.marrowProject, phase === 4);
    assert.equal(options.calibratedShadow, undefined);
  }
  assert.equal(desktopOptions('C:/hub', {}, settings, 'C:/hub', false).options.durableStop, undefined);
});
