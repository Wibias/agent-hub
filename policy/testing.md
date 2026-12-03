# Testing discipline

Load when designing, reviewing or changing tests. The always-applicable completion and verification requirements remain in AGENTS.md.

### Testing discipline

Run verification appropriate to the changed behavior and required project checks. Broaden or repeat testing only when a failure, a new change, unresolved risk, or a project requirement justifies it.

Prefer focused verification over test accumulation.

For a behavior change with a credible, runnable test boundary, prefer observing the intended regression or missing behavior fail before implementing the fix, then pass afterward. The `tdd` skill owns the red-green-refactor workflow when test-first development is requested or materially useful. Do not force a contrived test for configuration, generated content, purely mechanical edits, or behavior that cannot be driven reliably; record the alternative evidence. Never represent a regression test added after a fix as witnessed test-first RED.

Tests should protect meaningful behavior, contracts, invariants, or reproduced defects. Avoid low-value smoke tests, implementation-detail tests, and regression tests that exist only because code was moved, renamed, or deleted.

Prefer tests that call the subject as a real consumer does and assert an observable result against an expected value that is independent of the implementation under test.

A useful test fails when the protected behavior or contract breaks and stays green when only the implementation changes. If a test can stay green while the behavior it claims to protect is broken, or fails merely because internals were rearranged, rewrite or delete it unless it intentionally protects a compile-time contract, invariant, relation across data, or another real non-runtime contract.
