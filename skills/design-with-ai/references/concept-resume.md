# Resume a frozen concept or protected review

Use only for an existing, actually armed concept phase, same task and
target, no new brief/scope/authority decision. Do not start a new design
exploration when the user asks to repair an existing independent finding.

1. Load root SKILL.md and hard-invariants.md. Run the read-only local
   status/continuation command from the project:
   `node <skill-root>/scripts/codex-preedit-guard.mjs handoff --project <git-root>`.
   It checks phase, source, packet, evidence and protected receipt identity.
   The host's production lock remains the authority. Missing/invalid
   evidence or source drift is a blocker; do not infer approval.
2. Follow the actual nextAction:
   - PREPARE_CONCEPTS / START_EXPLORATION: normal risk-driven workflow.
   - REPAIR_CONCEPT: read the reported findings and exact affected files,
     and the relevant contract reference (scene-composition for scene
     integration, design-decision-lineage for structural/reveal evidence).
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
     Load design-decision-lineage.md for decision/checkpoint construction.
     If no real selection/delegation exists, wait for the owner. Never
     manufacture authorityRef or treat an independent recommendation as
     consent. A user asking to continue skill development is not approval.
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
