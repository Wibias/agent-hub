# Documentation

Task-local canonical policy. Read when the corresponding AGENTS.md trigger applies.

## Documentation

Honor any source of truth defined by the project.

Otherwise:

* code, types, tests, and runtime behavior establish what the system currently does;
* requirements, contracts, specifications, and ADRs can define what it is supposed to do;
* ADRs should own durable architectural rationale;
* comments should explain non-obvious constraints or intent;
* navigation documentation should stay concise;
* do not duplicate information across multiple documentation surfaces without a reason.

Do not delete documentation merely because the implementation is self-explanatory. Preserve documentation that serves users, APIs, contracts, operations, onboarding, or architectural decisions.

When a change affects a public API, CLI, configuration, user-facing behavior,
or runbook, check its documentation against the current implementation and
actual validation evidence. Update only the impacted canonical pages, examples
and links; classify old, unchanged, superseded, and not-yet-verified claims.
Do not infer source/doc parity from a passing test that never executed the
documented command. For a major, expensive-to-reverse architecture choice,
use the project's existing ADR convention and record the rationale,
alternatives and consequences. Mark superseded ADRs instead of silently
rewriting history; trivial changes do not need new ADRs.
