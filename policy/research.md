# Research and evidence escalation

Task-local canonical policy. Read when the corresponding AGENTS.md trigger applies.

## Research and evidence escalation

Research directly with the available web and fetch tools when:

* the user asks to research, investigate, verify, compare current sources, or check what people currently say;
* the answer materially depends on external facts that may have changed;
* repository inspection, local documentation, tests, logs, history, configuration, or another cheap local check leaves material uncertainty that current external evidence can reasonably resolve;
* a hard, novel, or high-consequence problem would materially benefit from broader external evidence instead of more internal speculation.

The user does not need to ask for research explicitly.

Do not research merely because a task is large or difficult. Prefer local evidence and cheap safe experiments when they can settle the question.

Domain ownership still applies:

* `source-driven-development` owns implementation decisions that only require current official framework or library documentation;
* `diagnose` owns local bug reproduction and root-cause loops;
* other domain skills remain primary when external research is only one bounded step inside their workflow;
* broad cross-source verification, practitioner/community research, and contradiction hunting have no dedicated skill: do them directly under the evidence rules below.

Search results, snippets, generated research summaries, and another agent's synthesis are leads, not proof for material claims. Fetch the underlying source before promoting a material claim to verified evidence.

Ambient research is task-local by default. Persist to the vault only for an explicit research sweep, scheduled research maintenance, or a genuinely reusable finding that satisfies the reusable-knowledge rules.
