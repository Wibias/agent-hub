#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { connect, current, intake, plan } from './factory/project.mjs';

async function main() {
  const string = { type: 'string' };
  const { positionals, values } = parseArgs({ allowPositionals: true, options: {
    project: string, 'delivery-root': string, base: string, request: string, policy: string, id: string,
    stage: string, 'integration-ref': string, candidate: string, decision: string, help: { type: 'boolean' },
  } });
  const [command] = positionals;
  if (values.help || !command) return { usage: [
    'intake --request <criteria.json> [--base <ref>] [--policy <approved-policy.json>]',
    'plan | run | status | review --decision <qa.json>  --id <intake-id>',
    'gate --id <intake-id> (local candidate runtime evidence only)',
    'metrics', 'Common: --project <checkout> --delivery-root <trusted-github-delivery>',
    'Stages: --stage candidate|staging|replay. Staging needs --integration-ref <ref> [--candidate <approved-ref>].',
  ] };
  if (positionals.length !== 1) throw new Error('one command required');
  const ctx = await connect(values);
  if (command === 'intake') return intake(ctx, values);
  if (command === 'metrics') return (await import('./factory/runner.mjs')).metrics(ctx);
  const target = plan(ctx, values);
  if (command === 'plan') return { ...target.selection, ...target.lineage, id: target.id, stage: target.stage,
    gates: target.gates.map(g => g.id), changed: target.changed };
  if (command === 'gate') {
    if (target.stage !== 'candidate') throw new Error('delivery requires the candidate stage');
    const gate = ctx.api.runtimeGate(target.deliveryInput);
    if (gate.decision === 'ready' && current(ctx.project) !== target.selection.headSha) {
      throw new Error('stale candidate checkout');
    }
    return { ...gate, scope: 'local-runtime-only', result: gate.decision === 'ready' ? 'pass' : 'blocked' };
  }
  const runner = await import('./factory/runner.mjs');
  if (command === 'run') return runner.execute(ctx, target);
  if (command === 'review') return runner.review(ctx, target, values.decision);
  if (command === 'status') return runner.status(ctx, target);
  throw new Error('unknown command');
}

try {
  const result = await main();
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  if (result.result === 'fail') process.exitCode = 1;
  if (result.result === 'blocked') process.exitCode = 2;
} catch (error) {
  process.stderr.write(JSON.stringify({ result: 'blocked', reason: error.message }) + '\n');
  process.exitCode = 2;
}
