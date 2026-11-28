import { readFileSync } from 'node:fs';
import { createCodexMemoryCandidateJudge } from './judge-memory-candidates.mjs';
import { classifyMemoryCandidatePrompt } from '../memory-engine/memory-capture-policy.mjs';
import { parseMemoryCandidateJudgment } from '../memory-engine/memory-candidate-judge.mjs';

const cases = JSON.parse(readFileSync(new URL('../tests/memory-engine/fixtures/short-capture-v1.json', import.meta.url), 'utf8'))
  .filter(entry => entry.expectedImportance === 'ignore');
const resource = await createCodexMemoryCandidateJudge({
  cwd: process.cwd(), reasoningEffort: 'low', timeoutMs: 20000,
});
try {
  console.log(JSON.stringify({ evaluatorId: resource.evaluatorId, isolation: resource.isolation }));
  for (const entry of cases) {
    try {
      const capture = classifyMemoryCandidatePrompt(entry.source);
      const judgment = parseMemoryCandidateJudgment(await resource.judge({
        id: 'short-replay:' + entry.id,
        project_id: 'synthetic-replay',
        branch: 'main',
        proposed_type: capture.type,
        proposed_value: capture.value,
        source_authority: 'user_direct',
        policy_version: capture.policyVersion,
      }));
      const pass = judgment.decision === entry.expectedImportance;
      if (!pass) process.exitCode = 1;
      console.log(JSON.stringify({
        id: entry.id, expected: entry.expectedImportance,
        decision: judgment.decision, confidence: judgment.confidence, pass,
      }));
    } catch {
      process.exitCode = 1;
      console.log(JSON.stringify({ id: entry.id, error: 'judge_failed', pass: false }));
    }
  }
} finally {
  await resource.close();
}
