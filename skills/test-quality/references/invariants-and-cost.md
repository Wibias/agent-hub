# Choosing tests for automation

Start with the invariant and an independent oracle. For a finite boundary
such as feature × requested receipt, enumerate the cross-product. For a
large input space, generate edge cases with a reproducible seed. Keep the
smallest failing example and its seed as a fast regression. Preserve
positive controls so a blanket rejection fails too. Separate malformed
inputs from valid edge cases. Keep at least one integration test at the
actual consumer boundary.

Change one credible fault at a time in a disposable copy or in-memory
fixture. For example, drop a required observation, swap two identifiers,
reuse an older run or remove the cleanup result. Confirm that the test
fails for the intended reason and passes again on the original. A
non-compiling mutant, crashed tool or skipped check proves nothing.
Report surviving mutations, equivalent or untried cases and what the
experiment cannot show. Never weaken a live gate to run the experiment.

Measure elapsed time, repeat failures and distinct coverage before moving
a slow check. Keep fast invariants per change. Place expensive integration
or formal checks with the risk they protect after measuring coverage in
parallel. A shadow suggestion cannot disable a required check. If ordering,
retries or concurrency make a finite protocol hard to cover, route its
state and safety properties to `formal-verification` and preserve the
runtime checks at its boundaries.
