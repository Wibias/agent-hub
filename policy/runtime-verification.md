# Runtime verification

Task-local canonical policy. Read when the corresponding AGENTS.md trigger applies.

## Runtime verification

When a project-local `.agents/skills/verify-*` skill exists and a task changes
observable runtime behavior, use that verifier before claiming completion when it
covers the affected surface.

- Unit tests, type checks, builds, and CI remain separate evidence and still run as applicable.
- A positive runtime receipt must name the exact current full Git HEAD. Any later HEAD change makes that positive receipt stale.
- `fail` means the driven behavior is wrong. `blocked` means required runtime coverage is incomplete. Neither is a pass.
- Do not require runtime driving for docs-only, type-only, or clearly internal behavior-preserving changes unless the change has material runtime risk.
- If no project verifier exists, do not silently invent one during unrelated work. Route creation or repair to `verification-harness` when the task needs that lifecycle.

For projects opting into `verification/factory.json`, freeze observable acceptance criteria independently before implementation. Match the planned actions, checks, stage, run and cleanup to the current commit. Missing or contradictory proof blocks the affected decision. Use a fresh verifier with the acceptance brief and evidence locations. Keep implementation claims out of its input.
