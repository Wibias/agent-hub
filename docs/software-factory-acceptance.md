# Bounds of the factory approval check

A positive review must cover both independent observations and match the
current brief, reviewer boundary, commit, stage and attempt. A false pass
could release an unreviewed candidate based on an unrelated observation.

The generated real-code check in
`tests/skill-catalog/software-factory-acceptance.test.mjs` calls
`buildBrief` and `approveReview` in `scripts/factory/contract.mjs`.
The last source comparison was against
`3ea3c2dddad98c446e6d81f82d0db588accab141`. Run from the project root on
Node 24 (verified with 24.22.1).

```text
node --test tests/skill-catalog/software-factory-acceptance.test.mjs
```

For each of three stages, vary six binary decisions independently. They are
reviewer identity, commit, run, stage, brief digest and verdict. Combine the
64 states with 17 explicit check lists for a two-criterion task. Only the two
complete permutations with all six conditions satisfied may pass. This gives
3,264 inputs with six positive controls. It assumes the trusted coordinator
has constructed a valid request and brief, as checked at intake. It does
not certify reviewer identity, arbitrary JavaScript values, scheduling,
filesystem integrity, actual browser behavior or an external merge.

## Reproduce the failure

In a disposable copy remove only the two identifier checks in
`approveReview`. The two malformed list variants with a single-element
array instead of a string must now be incorrectly accepted in each stage.
The check must report variants 13 and 14. Restore the original and rerun.
The pre-fix implementation also reproduces these six counterexamples.
The Delivery consumer separately checks malformed sealed decisions in
`tests/unit/runtime-gate.test.mjs` of the upstream repository.

When a covered function or caller contract changes, compare it with the
sync commit above. Reassess the input space and oracle, replay any failure,
repeat the mutation check and record whether the model still matches.
Missing runs, stale coverage and unexplained discrepancies leave the
verification open.
