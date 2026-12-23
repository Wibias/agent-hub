#!/usr/bin/env node
import { lstatSync, realpathSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gitRoot } from './project-source-snapshot.mjs';
import { checkProof } from './run-iteration-gate.mjs';

const required = ['target', 'receipt', 'baseline', 'ledger', 'proof'];
const allowed = [...required, 'render-evidence'];
const absolute = value => typeof value === 'string' && isAbsolute(value);

export function verifyHostedDotQa(input) {
  const status = { workflow: 'HOSTED_DOT_READ_ONLY_QA', qaStatus: 'NOT_VERIFIED',
    hostMutationAuthority: 'NOT_ESTABLISHED', nativeCodexStop: 'NOT_VERIFIED',
    protectedAcceptance: 'NOT_VERIFIED' };
  const failed = (...issues) => ({ ...status, issues });
  if (!input || Object.keys(input).some(key => !allowed.includes(key)) ||
      required.some(key => !absolute(input[key])) ||
      Object.values(input).some(value => !absolute(value))) {
    return failed('EXPECTED_ABSOLUTE_EVIDENCE_PATHS_WITHOUT_AUTHORITY_CLAIMS');
  }
  try {
    const target = realpathSync.native(input.target);
    const root = gitRoot(target);
    if (!root || realpathSync.native(root) !== target) return failed('EXACT_GIT_ROOT_REQUIRED');
    const ledger = join(target, '.design-with-ai', 'findings-ledger.json');
    if (resolve(input.ledger) !== ledger || !lstatSync(ledger).isFile() ||
        realpathSync.native(ledger) !== ledger) return failed('CANONICAL_PROJECT_LEDGER_REQUIRED');
    const proof = checkProof({ receipt: input.receipt, baseline: input.baseline, ledger,
      renderEvidence: input['render-evidence'] ?? null, checkProof: input.proof,
      sourceRoot: target, workspaceCwd: target, requireStructural: true });
    const qaStatus = !proof.valid ? 'NOT_VERIFIED' :
      proof.completionEligible && proof.acceptanceMode === 'LOCAL' ? 'LOCAL_QA_COMPLETE' : 'INCOMPLETE';
    return { ...status, target, qaStatus, issues: proof.issues, issueCodes: proof.issueCodes };
  } catch {
    return failed('TARGET_OR_EVIDENCE_UNAVAILABLE');
  }
}

function main(argv) {
  const inputs = Object.create(null);
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i], key = flag.slice(2);
    if (!flag.startsWith('--') || !allowed.includes(key) || Object.hasOwn(inputs, key) ||
        !absolute(argv[i + 1])) {
      console.error('Expected unique flags --target --receipt --baseline --ledger --proof [--render-evidence], each with an absolute path.');
      return 2;
    }
    inputs[key] = argv[i + 1];
  }
  const result = verifyHostedDotQa(inputs);
  console.log(JSON.stringify(result, null, 2));
  return result.qaStatus === 'LOCAL_QA_COMPLETE' ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
