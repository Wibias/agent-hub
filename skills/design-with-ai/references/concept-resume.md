# Resume a frozen concept or protected review

The armed handoff below applies only to an existing, actually armed concept
phase, same task and target, with no new brief/scope/authority decision.
For an already implemented, unarmed PARTIAL, use the post-edit section below.
Do not start a new exploration merely to repair an existing finding.

1. Load root SKILL.md and hard-invariants.md. Run the read-only local
   status/continuation command from the armed agent shell: `dwa-handoff`
   (exact command, no arguments). The trusted hook routes this read-only
   operation outside the restricted sandbox, where Git and the complete
   source fingerprint are available. An external operator can use
   `node <skill-root>/scripts/codex-preedit-guard.mjs handoff --project <git-root>`.
   It checks phase, source, packet, evidence and protected receipt identity.
   The host's production lock remains the authority. Missing/invalid
   evidence or source drift is a blocker; do not infer approval.
2. Follow the actual nextAction:
   - PREPARE_CONCEPTS / START_EXPLORATION: normal risk-driven workflow.
   - REPAIR_CONCEPT: read the reported findings and exact affected files,
     and the relevant contract reference (scene-composition for scene
     integration, design-decision-lineage for structural/reveal evidence).
     Scope failures are mechanical: align the draft with the canonical
     frozen findings baseline before requesting another reviewer. Do not
     mutate an already approved packet to hide a historical mismatch.
     Preserve prior valid artifacts, unchanged capture bytes and labels,
     source identity, locked requirements and remaining product obligations.
     Reopen prior PASS only for changed dependencies or contradictory
     observations. Do not repeat research, generation, unrelated captures
     or tests for the unchanged parts of the same approved scope.
   - REVIEW_NEW_PACKET: stop exploration at the verified packet; trusted
     external operator runs advance (or review) outside the agent sandbox.
   - REVIEW_RUNNING / EXTERNAL_RETRY_REQUIRED: report actual status/blocker;
     do not duplicate calls or bypass the review.
   - PREPARE_APPROVAL_RECORD: use the exact returned protected resultPath
     and conceptReview, selected direction and real authority reference.
     For an owner-attested turn, use the compact record recipe below; load
     design-decision-lineage.md only if deeper slice/refinement or a changed
     design choice requires it.
     If no real selection/delegation exists, wait for the owner. Never
     manufacture authorityRef or treat an independent recommendation as
     consent. A user asking to continue skill development is not approval.
   - OWNER_TURN_APPROVAL_READY: when ownerRecordMode is HOST_CREATE, the
     adapter constructs the validated record from the protected receipt.
     Do not read the full packet or lineage merely to transcribe metadata.
     Use the exact shell command `dwa-continue` and
     implement the original approved task in this same turn.
   - EXTERNAL_APPROVAL_REQUIRED: operator must explicitly approve the
     exact record. No production edits or further concept generation.
   - RESUME_APPROVED_SESSION: use the approved direction in the same
     session; read the applicable implementation and verification contracts.
   - IMPLEMENTATION_IN_PROGRESS: use the normal implementation/repair loop.
3. For any actual changed design choice, affected state, source identity,
   evidence quality or authority, reapply the relevant full contracts.
   New or widened scope, new direction, unresolved structural risk or
   missing baseline returns to normal risk classification and workflow.
   This continuation route does not waive pre-edit review or any final gate.


## Same task after compaction

Use the existing host plan, running summary, contract ledger or scratch
checkpoint already carrying the work; do not start a parallel state file.
When work changes, keep the current outcome and fixed constraints, direction
and rationale, evidence and its limits (including the active review path),
and next discriminating step together in that one record. Link sources and
current draft artifacts instead of copying them.

On resume, reconcile the record with the actual task and changed inputs.
Continue the recorded next step if its inputs still hold. Reopen only an
unresolved decision, a changed source, or normative guidance needed for that
step and no longer retained. A previously denied visual path is not a new
unknown after compaction. If tool output was truncated or denied, do not call
it a completed read: fetch the missing applicable section on its own rather
than repeat the entire bundle.

This recovers work facts, not instruction text, authority, or verification.
Keep the full applicable reads and protected handoff where they are required;
do not infer approval from a summary or change a watchdog's state.

## Already implemented, unarmed PARTIAL

1. **Checkpoint-first triage (read-only).** Open the current resume record, last
   receipt/proof, and the relevant ledger entries. Establish the exact same
   target, approved direction, source/evidence identity, and remaining finding
   or formal blocker. For structural work, use the existing assembler's
   read-only `--preflight` against the original decision and frozen scope before
   any new final captures. When authenticated acceptance is requested, inspect
   the actual base policy and enrolled authority via `protected-consumer-gate`
   before costly tests or review. Use the previously recorded, still applicable
   read-only command inputs; if those inputs or their meaning are unclear, load
   the owning contract before executing. A missing policy or protected pre-edit
   checkpoint is a blocker only for explicitly required protected acceptance,
   not a local design defect. Ordinary local completion follows the current
   evidence contract without enrollment. Do not try to
   reconstruct or sign historical approval. If the next action is only to
   report read-only status or an authority blocker, do not load the full
   `references/verification-contract.md` just to restate it. Do not claim completion.
2. **Applicable action.** If authorized local repair remains, keep going even
   when formal acceptance is blocked. Before editing or acquiring new completion
   evidence, load the applicable implementation and verification contracts.
   Load extra references only for this action (e.g. web runtime evidence for a
   needed browser capture); preserve valid byte-identical artifacts and use the
   affected-state checks. A genuinely changed scope or decision returns to the
   proper owner/independent review route. For a canonical ID-only correction
   or consumer authority setup, use `references/post-edit-acceptance.md`.
   Reuse the confirmed scope correction directly in the assembler as
   documented in post-edit-acceptance.md. Reuse the mechanical reconciliation
   and compact review instead of bespoke hash, artifact or ledger probes. Do not restart concept exploration for
   an unchanged decision, rehash old captures under new source, or repeat
   unrelated tests merely to change an authority-blocked verdict.
3. **Closure.** The complete applicable verification contract and existing gates
   are mandatory. Reuse an unchanged complete read only under hard invariants;
   keep local design completion and any explicitly required protected
   acceptance separate. Resolve mechanical evidence errors in the same task;
   if the actual missing observation cannot be acquired, identify it once
   with its effect on confidence. Do not ask for another continuation or
   change the product just to obtain a PASS.

## One owner message, one implementation turn (Windows Codex)

Newly armed phases use `host-prompt` mode by default. This is a local,
trusted-host approval route, not agent self-approval. The installed
trusted UserPromptSubmit turn-context hook must observe an actual,
unambiguous owner message in the already-bound session, after the
independent review is ready. Supported forms include:

- `DWA approve B <exact-artifact-id> and implement`
- `Nutze design-with-ai. Ich genehmige Variante B des geprüften v4-Konzepts. Setze sie um und verifiziere das Ergebnis.`
- `Use design-with-ai. I approve option B of the reviewed v4 concept. Implement it and verify the result.`

The version form must match the unique active reviewed artifact's
version suffix; the direction must match the independently accepted
direction. Exact artifact IDs are preferred if a version is ambiguous.
Do not infer authority from a quote, a pasted log, an ambiguous request,
a rejected/changed packet or a different turn/session. Unrecognized
wording requires the external approval path; do not claim approval.
The hook stores the minimum structured identity, never raw prompt text.

On an owner-approved implementation turn:

1. Run `dwa-handoff`. Its `ownerApproval.ownerResponseRef` comes from the
   actual trusted prompt event. Use that exact value in a HUMAN_OWNER
   decision and its checkpoint when record preparation is required. If
   ownerRecordMode is HOST_CREATE, skip manual record construction. The
   adapter creates both missing records through the existing restricted
   sandbox only for quick/standard packets
   without downstream slice/refinement artifacts. It never replaces existing
   records. Deep and partial record cases retain the full contract. Never
   invent this reference.
2. On `OWNER_TURN_APPROVAL_READY`, call the single exact shell command
   `dwa-continue`. The trusted PreToolUse hook dispatches the fixed
   external approval adapter, which revalidates the frozen source,
   images, decision, owner event, selected direction and independent
   review. It can only approve the recorded user turn. No arbitrary
   parameters, new user message or additional operator action is needed.
3. On `CONTINUE_CURRENT_TURN`, immediately implement the already
   requested task and run all applicable verification. The first
   subsequent non-read-only tool rechecks the approved inputs before
   opening the one implementation turn. Do not stop or ask the owner
   to say "continue". A Stop before implementation requests at most one
   bounded continuation, never claims completion.
4. If the hook, authority or evidence cannot be verified, stay locked
   and report the exact blocker. The external operator may use the
   ordinary `approve` path. A turn that has already ended cannot be
   retroactively reopened by a hook; do not launch a second builder
   against a live interactive session or silently extend authority.

Use `arm --owner-turn-approval external` for installations requiring
an explicitly separate operator action. Existing legacy phases and
corruption recovery retain external approval; requalification preserves
the chosen mode. The local trusted hook and external adapter are not a
cryptographic signature or a boundary against unrestricted same-user
processes.

### Compact owner-record repair (when required)
For an unchanged quick/standard reviewed packet, use the existing decision
and checkpoint if valid apart from the owner reference. Set decision.actorKind
to HUMAN_OWNER, remove delegationRef, and set decision.ownerResponseRef and
checkpoint.authorityRef to the exact handoff ownerResponseRef. Recompute
checkpoint.decisionHash with hashArtifact from validate-design-decision.mjs.
Preserve selectedDirectionId, packet/brief/baseline/source hashes, captureRef,
protected conceptReview and rationale. Never modify the packet or review to
fit the record. If the records are missing in a HOST_CREATE case, use
dwa-continue instead. If other fields are invalid, downstream artifacts
exist, or the scope is deep, load the applicable full lineage contract.
No source edit before approval. Read the applicable implementation and
verification contract before implementation/closure; do not load unrelated
workflow references during approval bookkeeping.

## Opt-in review coordination

An operator may delegate only independent review invocation for this
specific armed phase, with a bounded budget (one to three new packet
review attempts). This is separate from design selection and production
approval. From a trusted external shell:

```powershell
node $guard delegate-review --project $project --max-reviews 2 --blender $blenderExe
```

Omit --blender for non-Blender work. The designer may now issue the
single exact shell command `dwa-review` (no arguments, prefix, or chained
commands). The installed trusted PreToolUse hook rewrites it to the
fixed external request adapter. It validates phase/session/turn and
the current verified concept packet. It consumes one attempt
atomically when a new review starts, then returns the same nextAction
as handoff. An already reviewed, rejected, or running packet does not
spend another attempt. The model cannot select an executable, review
root, arbitrary path or authority through this command. A review can
invoke up to three reviewer sessions (including a changed-winner
recheck); the budget counts packet review attempts, not tokens.
No review starts automatically from Stop. The existing actual sandbox
continues to protect every ordinary command, production file and
operator state. The reviewer itself remains a separately launched
read-only runtime. If the host cannot execute the protected adapter,
keep the phase locked and use external advance.

After a REPAIR_CONCEPT, repair only affected findings, then request
another review if budget remains. On REVIEW_READY prepare the actual
approval record; do not ask for a new review or approve yourself.
A failed attempt counts against the budget; do not retry an uncertain
active process or silently replenish it. Enrollment is explicit and
one-time per phase. The operator may deliberately use external review
after verifying the earlier process is finished, or establish a new
authorized phase. A request never grants implementation rights.
The external operator chooses whether the configured service may
receive the scoped source and concept evidence. This local adapter
is not a signed authority or a security boundary against arbitrary
unrestricted processes running as the same user.

Operator: `node <skill-root>/scripts/codex-preedit-guard.mjs advance --project <git-root> --blender <absolute-exe>`
performs at most one bounded external review operation for a new packet.
Blender is optional for non-Blender tasks; actual source evidence rules
still apply. It returns a concise handoff; an identical rejected packet
does not automatically buy another review, and a ready packet does not
automatically approve. Use explicit review for an intentional retry,
review policy change or a transport failure. See codex-stop-enforcement.md
for setup, diagnostics, recovery and authority boundaries.

## Review cost and craft

Compare the strongest viable candidate against incumbent product quality,
not just weaker alternatives. The independent assessment must state a
specific visual/craft advantage and meaningful remaining weakness in
its existing rationale/summary. Judge hierarchy, proportions, rhythm,
typography, color/material coherence, interaction clarity, responsive
fit and actual project identity. Distinctiveness serves the task; an
elaborate layout, scene or animation is not inherently better. A material
visual defect is a real finding, not merely a preference. Do not reopen
a satisfactory concept for speculative cosmetic alternatives.

The reviewer packs a complete neutral packet plus raw scan item tables
with named columns; the original included/excluded mappings remain in
packet.structuralEvidence.sceneScans. Source binding groups retain
exact raw IDs, node references and kinds. This avoids duplicate
metadata, not evidence. Supporting recipe frames are labeled by proof
owner; they may depict another comparison direction. The final
receipt records reviewTextBytes and actual host-reported modelUsage
when present. A zero-call exact reuse reports zero new tokens. Missing
host counters are incomplete, not estimates; do not claim proportional
token savings from fewer bytes or images alone. Reviewer policy/input
changes invalidate exact verdict reuse; the existing independently
verified images may still qualify for the unchanged visual cache.

For final implementation, the complete applicable verification contract
and bound production obligations still apply. The resume route is context
economy, not a reduced quality standard.
