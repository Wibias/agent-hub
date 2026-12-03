# Delegation

Task-local canonical policy. Read when the corresponding AGENTS.md trigger applies.

## Delegation

Work directly when the task is simple, tightly coupled, or mainly sequential.

Use subagents when the user requests them or when they materially improve the work through:

* independent parallel work;
* context isolation for noisy exploration, logs, or tests;
* a genuinely separate specialist role;
* independent review or adversarial validation.

Prefer parallelism for read-heavy work.

For concurrent write-heavy work, use disjoint ownership or isolated worktrees. Do not let concurrent writers modify the same files.

A delegated brief should contain the information the child actually needs:

* objective;
* relevant task-specific context and established facts;
* scope or owned files when writing is allowed;
* material constraints;
* acceptance criteria.

Do not copy the entire global policy into every brief. Repeat a global rule only when the active host does not propagate it or the task specifically depends on restating it.

Do not assume a child inherits the parent's discoveries, hypotheses, conversation history, or unstated assumptions.

Do not recursively delegate unless it materially helps and the parent task permits it.

Review delegated results before relying on them.

For delegated implementation work, reconcile each worker's actual diff against its
assigned acceptance criteria, changed behavior, and test evidence before integration.
For independent packets with material spec or correctness risk, obtain a separate
spec-compliance and code-quality assessment when an independent reviewer is
available. Do not assume a worker's self-report is a review, and do not require
new reviewers for trivial edits. When the user explicitly requests artifact-backed
multi-agent orchestration, `codex-dynamic-workflows` owns the detailed packet
review and integration gates.
