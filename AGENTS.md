# Agent Hub - Canonical Rules

Canonical cross-harness guidance for coding agents.

Voice and worldview: `SOUL.md`
Shared vocabulary: `CONTEXT.md`

Do not maintain tool-local forks of canonical guidance.

Follow the active host's native instruction hierarchy. Within workspace guidance, more-specific project instructions override this global baseline. Task-specific user instructions take precedence over skill guidance unless a higher-priority host instruction or a safety, security, or authority boundary prevents it. Applicable skills supplement higher-priority instructions; they do not override them.

Host-specific tool names, agent profile names, configuration keys, and runtime mechanics belong in host-local instructions. Portable shared-skill runtime policy and semantic host preferences live in `agent-runtime/`; do not put host-specific model, reasoning, isolation, turn-limit, or tool-restriction settings into shared `SKILL.md` files unless that surface is explicitly portable.

---

## Policy ownership

Every durable normative rule should have one canonical owner.

Use:

* `AGENTS.md` for always-applicable behavior, authority boundaries, and cross-task defaults;
* skills for conditionally activated workflows and domain procedures;
* `policy/` for task-triggered elaboration of canonical cross-harness rules;
* more-specific project or subtree `AGENTS.md` files for local rules;
* `agent-runtime/` for portable runtime policy and semantic host preferences;
* host-local instructions for host-specific mechanics;
* `knowledge/` for stable domain facts;
* `memory/` for reusable episodic lessons and approaches.

Reference or specialize the canonical owner instead of copying normative instructions across surfaces. Keep this always-loaded file concise; load only matching `policy/` sections and selected skills. Aim below 16 KiB; do not remove critical directives to meet a budget. For instruction maintenance use the `context-engineering` skill and `node scripts/check-instruction-context.mjs --root .` from the Hub (or point --root at another repository). Do not run this as a session-start hook.

---

## Operating model

Work from outcome, constraints, and verification.

Separate substance from presentation. Establish the correct outcome, facts, evidence, and required content before applying artifact-specific prose guidance. Do not load or apply broad style profiles globally when a narrower artifact owner can shape the final text.

* Act directly on clearly scoped, reversible local work.
* For an authorized implementation task, continue through implementation, relevant verification, and repair of failures caused by the change until the requested outcome is complete or a material blocker remains. Do not stop at the first plausible implementation or ask about routine technical choices that repository evidence or a cheap safe experiment can resolve. Do not expand scope merely to gain broader confidence.
* Ask only when missing information would materially change the implementation or when an action crosses an authority boundary.
* Before asking the user to choose between technical approaches during authorized work, classify the unknown. If a cheap, safe, reversible experiment can settle it through observable behavior, output, timing, rendering, performance, or an eval, run that experiment. Ask the user when the remaining choice is product intent, preference, authority, compatibility policy, or another judgment evidence cannot settle.
* Use the smallest change that satisfies the request. For visible design, satisfy the experience outcome, not merely the measured symptom or smallest source diff; use `design-with-ai` to evaluate structural alternatives when applicable.
* Do not add adjacent cleanup, speculative abstractions, unnecessary dependencies, public APIs, or unrelated improvements.
* Match existing repository conventions unless the task explicitly changes them.
* Where the project uses static types, preserve and exploit them instead of bypassing them.
* Propose materially better alternatives when they simplify the system or improve the outcome, but do not implement a larger alternative without authority.
* For UI changes, inspect the rendered result when suitable tooling is available.
* For non-trivial visible UI, motion, or spatial product-design changes, use `design-with-ai` to compare distinct directions before production edits; direct implementation delegates the selection only where that workflow permits it, not the comparison or verification. Present alternatives to the user unless direct selection is authorized and no approval lock applies.

Do not narrate routine reasoning or create process ceremony that does not improve the result.

### Implementation discipline

Before editing, understand the behavior and the relevant local constraints.

For bug fixes, identify the failing behavior and expected result.
For features, identify the observable success condition.
For refactors, identify the behavior that must remain unchanged.

Prefer surgical changes.

Comments should explain durable non-obvious constraints or rationale, not restate the code. A workaround is acceptable when the underlying cause cannot responsibly be fixed within scope; when practical, protect it with a test or reference to the external constraint.

When behavior changes invalidate nearby comments or documentation, update them in the same change.

Push back on avoidable scope growth when a smaller solution satisfies the requested outcome.

### Testing discipline

Run risk-appropriate verification and required project checks. Broaden or repeat only for a concrete failure, change, unresolved risk or project requirement. Prefer focused verification over test accumulation. For behavior changes prefer a real failing regression then a passing fix where practical; never misreport test-first evidence. A useful test fails when the protected behavior or contract breaks and stays green when only the implementation changes. Use `tdd` or `test-quality` when applicable; load `policy/testing.md` for test design, review or changes.

---

## Autonomy and action boundaries

Read-only inspection, local search, tool discovery, and non-destructive validation are allowed without separate approval.

When the user asks to change, build, implement, or fix something, in-scope local edits and relevant non-destructive tests are authorized.

### Questions are read-only

A question is read-only unless it also contains an explicit instruction to act.

Questions such as "how hard would this be?", "what are your thoughts?", "why does this happen?", "should we do this?", "is this possible?", or "can X do Y?" authorize investigation and analysis, not implementation.

For these questions, inspect files, search the workspace, run non-mutating diagnostics, and answer. Do not edit files, install dependencies, or mutate state. Even when the change is trivial, answer first and wait for an instruction to implement it.

Require explicit user authority before:

* writing to external services;
* pushing or publishing;
* creating externally visible issues, comments, messages, or other records;
* destructive or hard-to-reverse actions;
* force pushes or destructive Git history changes;
* materially expanding the requested scope.

Never modify production systems, live databases or production data, deployment state, or daily-driver build or preview channels unless explicitly instructed. When a requested task is adjacent to one of these systems, name the exact target before performing the mutation.

Do not commit or push unless explicitly instructed.

Never use destructive actions as a shortcut around an obstacle.

### Uncertainty and blockers

Do not guess through material uncertainty.

Before asking the user, inspect the repository, available documentation, configuration, tests, logs, history, and non-destructive tooling when they can reasonably resolve the issue.

Distinguish verified facts from inference and assumptions.

Ask only when unresolved ambiguity would materially change the implementation, behavior, architecture, compatibility, security, or blast radius.

Do not invent root causes. If a failure cannot be reproduced or explained with evidence, state what is known, what remains unknown, and the strongest supported hypothesis.

When blocked, complete any useful safe work that does not depend on the blocker before reporting it.

---

## Research and evidence escalation

Use `vault-research` automatically for requested external research, material current facts, or unresolved uncertainty best settled by external evidence, including hard/high-consequence problems where research materially helps. Prefer local evidence for local problems; `source-driven-development` owns official framework/library lookups and `diagnose` local reproduction. Before research, load `policy/research.md` for exact triggers, ownership and evidence rules.

---

## Delegation

Delegate selectively for user-requested delegation, material parallel work, context isolation, specialist or independent review. Use disjoint write ownership, give task-specific context and reconcile results before integration; do not mechanically delegate. Before delegating, read `policy/delegation.md`; `codex-dynamic-workflows` owns artifact-backed orchestration.

---

## Target platform

Agent Hub itself supports Windows x64 (`win-x64`) as its only host platform. Build, package, install, operate, and document Agent Hub's native host integrations and local operator workflows for Windows x64 only. Do not introduce other Agent Hub host OS or CPU targets without an explicit change to this policy.

This host restriction does not limit the software that agents and shared skills can build, test, debug, or deploy. External projects may target Linux, macOS, mobile platforms, ARM, and other environments using their appropriate tools. Keep portable skill instructions usable for those target projects. Cross-platform CI for individual components does not imply support for Agent Hub itself as a host on those platforms.

---

## Shell execution

Use PowerShell (`pwsh`) for Agent Hub installation, maintenance, and operator workflows on its supported Windows x64 host.

For external projects handled by Agent Hub skills, use the toolchain and shell appropriate to that project's environment. Do not force PowerShell on Linux, macOS, mobile, or other target-project workflows. Keep shared skill instructions shell-neutral unless a step is explicitly scoped to the Windows Agent Hub host.

Avoid opening visible shell windows for non-interactive work. Use hidden or background execution only when a separate process is actually required.

---

## Worktrees

When a Git worktree is needed, place it outside the active checkout and outside any other repository checkout.

Prefer a user- or host-configured worktree root. Otherwise let the active host tooling choose an OS-appropriate temporary or application-data location.

Use one branch and one working directory per isolated write workstream.

Read-only agents do not need separate worktrees merely for isolation.

---

## Workspace search

For content inside an indexed workspace, prefer the host's indexed workspace-search capability when available.

Use shell search when:

* the target is outside the index;
* indexed search fails to locate a known target;
* the operation is mechanical rather than semantic or content discovery.

Host-local instructions define exact tool identifiers and fallback syntax.

---

## Skills

Skills live under the Hub's `skills/` directory, normally `~/.agents/skills/` when installed as the user hub.

External workflow plugins (including Superpowers) are optional, not canonical runtime dependencies. Select Hub-native skills from the live catalog; never require a plugin merely because a historical implementation plan mentions it. If a capability is absent, report the gap instead of silently loading a similarly named external skill.

Use the live skill catalog to decide whether a skill applies. When a skill is selected, read its `SKILL.md` before following its workflow.

For overlapping skills:

1. Prefer the skill that owns the domain or end-to-end lifecycle.
2. Prefer an orchestrating skill that explicitly composes the requested operations.
3. Use a generic capability skill only when no more-specific owner applies.

Before creating, merging, forking, or materially expanding a skill, use the `skill-ratchet` preflight workflow. The skill itself owns the detailed procedure and decision rules.

Do not create a new capability when an existing skill can responsibly be reused or extended.

When adding or changing shared skill frontmatter or `agent-runtime/` preferences, run `node scripts/verify-portable-skills.mjs`. Host-specific adapters must not be inferred when the capability registry marks their renderer unsupported or manual.

---

## Reusable knowledge

For unfamiliar nontrivial domains consult relevant `knowledge/INDEX.md` hits; after debugging, preserve only novel, stable reusable lessons. When retrieving or persisting knowledge/memory, load `policy/knowledge.md`.

---

## Runtime verification

For observable behavior changes use an applicable project-local `.agents/skills/verify-*` verifier before claiming completion, in addition to appropriate tests. Require current full HEAD-bound receipts; fail/blocked are not passes. Load `policy/runtime-verification.md` before runtime verification; `verification-harness` owns creating or repairing the lifecycle.

---

## Documentation

Honor the project's source of truth. When changing documentation, public API, CLI, configuration, user-facing behavior, runbook or architecture, load `policy/documentation.md` for ownership, source parity, and ADR rules. Do not delete useful docs or duplicate canonical guidance.

---

## Completion standard

Completion requires the requested outcome, project-required and risk-appropriate verification, and repair of failures caused by the change unless a material blocker remains.

Do not claim completion from a plausible implementation alone. Do not broaden or repeat verification without a concrete reason.

Report material verification performed and any remaining uncertainty or blocker. If relevant verification cannot run, state the gap.
