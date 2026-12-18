import assert from "node:assert/strict";

/**
 * Execute an owner-defined handoff in its native test runner. Expected values
 * come from the task contract, not from either observation or a success toast.
 * The two readers normalize actual product and visible state to the same shape.
 */
export async function assertWorkflowHandoff({
  before, after, readProduct, readView, performAction, returnToWork,
}) {
  for (const [name, callback] of Object.entries({ readProduct, readView, performAction, returnToWork })) {
    assert.equal(typeof callback, "function", `${name} must be a live test callback`);
  }
  for (const [phase, snapshot] of Object.entries({ before, after })) {
    assert.ok(snapshot && typeof snapshot === "object" && !Array.isArray(snapshot) &&
      Object.keys(snapshot).length > 0, `${phase} needs an expected state object`);
  }
  const expectedBefore = structuredClone(before);
  const expectedAfter = structuredClone(after);
  assert.notDeepEqual(expectedBefore, expectedAfter, "a handoff must assert a changed state");

  async function check(phase, expected) {
    assert.deepEqual(await readProduct(), expected, `${phase}: product state differs`);
    assert.deepEqual(await readView(), expected, `${phase}: visible state differs`);
  }

  await check("before action", expectedBefore);
  await performAction();
  await returnToWork();
  await check("after return", expectedAfter);
}
