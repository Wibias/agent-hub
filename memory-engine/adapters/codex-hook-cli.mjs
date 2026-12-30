#!/usr/bin/env node
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBoundedMemoryHookProcess } from './codex-hook-process-budget.mjs';

import { GraphRecallShadowStore } from '../graph-recall-shadow-store.mjs';
import {
  parseCodexHookCliOptions as parseCoreCodexHookCliOptions,
  parseCodexMemoryConfig,
  runCodexMemoryHook as runCoreCodexMemoryHook,
} from './codex-hook-cli-core.mjs';
import {
  createCodexMemoryHookAdapter,
  explicitMemoryCommandFailure,
} from './codex-hooks.mjs';

export * from './codex-hook-cli-core.mjs';

export function parseCodexHookCliOptions(argv = []) {
  const options = parseCoreCodexHookCliOptions(argv);
  if (argv.includes('--graph-recall-shadow')) {
    options.graphRecallShadow = true;
  }
  return options;
}

function graphRecallShadowIntent(configOptions, env) {
  return (
    configOptions?.graphRecallShadow === true
    || env?.AGENT_HUB_MEMORY_GRAPH_RECALL_SHADOW === 'true'
  );
}

function graphRecallShadowEnabled(configOptions, env) {
  return (
    configOptions?.graphRecallShadow === true
    || (
      configOptions?.ignoreMemoryEnv !== true
      && env?.AGENT_HUB_MEMORY_GRAPH_RECALL_SHADOW === 'true'
    )
  );
}

export async function runCodexMemoryHook({
  env = process.env,
  configOptions = {},
  createAdapter = createCodexMemoryHookAdapter,
  createGraphRecallShadowStore = (options) => new GraphRecallShadowStore(options),
  ...rest
} = {}) {
  const intent = graphRecallShadowIntent(configOptions, env);
  if (!intent) {
    return runCoreCodexMemoryHook({
      ...rest,
      env,
      configOptions,
      createAdapter,
    });
  }

  const enabled = graphRecallShadowEnabled(configOptions, env);
  let graphRecallShadowStore = null;
  if (enabled) {
    try {
      const config = parseCodexMemoryConfig(env, configOptions);
      graphRecallShadowStore = createGraphRecallShadowStore({
        rootDir: join(dirname(config.dbPath), 'shadow-replay'),
      });
    } catch {
      graphRecallShadowStore = null;
    }
  }
  const effective = enabled && graphRecallShadowStore !== null;

  return runCoreCodexMemoryHook({
    ...rest,
    env,
    configOptions,
    createAdapter(adapterOptions) {
      return createAdapter({
        ...adapterOptions,
        graphRecallShadow: effective,
        graphRecallShadowStore,
      });
    },
  });
}

async function readStdin(stream = process.stdin) {
  stream.setEncoding('utf8');
  let raw = '';
  for await (const chunk of stream) raw += chunk;
  return raw;
}

export function memoryHookProcessFailure(event, options, status) {
  const failure = explicitMemoryCommandFailure(event, {enabled: options.explicitMemoryRequests === true});
  if (failure !== null && ['timeout','failed'].includes(status)) {
    return {decision: 'block', reason: status === 'timeout' ? 'AgentHub Memory command exceeded its time budget. Its outcome is unconfirmed. Inspect Memory state before retrying.' : 'AgentHub Memory command worker failed. Its outcome is unconfirmed. Inspect Memory state before retrying.'};
  }
  if (failure !== null) return failure;
  return status === 'timeout' ? {systemMessage: 'AgentHub Memory recall skipped: internal time budget exceeded.'} : null;
}

async function main() {
  let event = null;
  try {
    const raw = await readStdin();
    event = JSON.parse(raw);
    const args = process.argv.slice(2);
    const worker = args[0] === '--internal-hook-worker';
    const options = parseCodexHookCliOptions(worker ? args.slice(2) : args);
    let response;
    if (!worker && event?.hook_event_name === 'UserPromptSubmit') {
      const result = await runBoundedMemoryHookProcess({event,args});
      response = result.status === 'ok' ? result.output : memoryHookProcessFailure(event, options, result.status);
    } else {
      if (worker) {
        const deadline = Number(args[1]);
        if (!Number.isSafeInteger(deadline) || deadline <= Date.now() || deadline > Date.now() + 22_000) throw Error('Invalid memory hook deadline');
        options.hookDeadlineMs = deadline;
        const { applyDesktopRollout, isSuggestion } = await import('../desktop-rollout.mjs');
        if (isSuggestion(event)) return;
        applyDesktopRollout(event, options);
      }
      response = await runCodexMemoryHook({event,configOptions: options});
    }
    response ??= explicitMemoryCommandFailure(event, {enabled: options.explicitMemoryRequests === true});
    if (response !== null) {
      process.stdout.write(`${JSON.stringify(response)}\n`);
    }
  } catch {
    // Ordinary prompts remain fail-soft. Do not forward admin commands to Codex.
    const response = explicitMemoryCommandFailure(event, {
      enabled: process.argv.includes('--explicit-memory-requests'),
    });
    if (response !== null) {
      process.stdout.write(`${JSON.stringify(response)}\n`);
    }
  }
}

const isMain = process.argv[1]
  && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) await main();
