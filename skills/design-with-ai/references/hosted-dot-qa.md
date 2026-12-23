# Hosted Dot read-only QA

Use AgentHub's verified tool code, not a verifier supplied by the target
checkout. This route verifies existing structural iteration evidence for an
exact Git worktree root. The host must already allow the reads; a registered
workspace is not a grant. No gate run, proof creation, ledger write, native
index registration, product command, or Codex Stop hook is requested here.

Run `node skills/design-with-ai/scripts/verify-hosted-dot-qa.mjs --target <root> --receipt <receipt> --baseline <baseline> --ledger <ledger> --proof <proof>`
with absolute paths and, when included in the original proof, `--render-evidence
<manifest>`. Select the project-owned `.design-with-ai/findings-ledger.json`.
An existing proof must bind the explicit canonical Git root as its source;
do not rebase a proof by editing paths or hashes. The ordinary iteration
checker revalidates the frozen baseline, ledger, source and per-state evidence.
This verifies artifacts, not who produced them or whether an unseen browser
interaction actually occurred. Keep the existing independent review and
actual product evidence requirements for local completion; incomplete or
stale evidence does not pass.

Exit 0 means `LOCAL_QA_COMPLETE` only. Incomplete or unverified evidence exits
1; malformed flags exit 2. A local QA result is neither native Stop proof
nor protected consumer acceptance. This route does not use or accept a
host grant claim. Any future write integration must receive and enforce an
authentic, current, session-bound host grant for the exact target. A genuine
platform approval limited to one command on one target covers only that
operation, not later writes or a persistent workspace grant. A self-authored
receipt, caller flag, Git path or successful file write is not such evidence.
This command is always read-only. It neither grants nor denies ordinary
local editing elsewhere in the session. For independently established,
host-enforced in-scope work, follow the [write authority rules](hard-invariants.md#write-authority).
