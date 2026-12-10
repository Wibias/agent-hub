import assert from "node:assert/strict";
import test from "node:test";
import { createPreviewFetch } from "../../scripts/cleanup-agenthub-workflows.mjs";

test("preview records the exact run ID without forwarding any write", async () => {
  const calls = [];
  const runIds = [];
  const fetchPreview = createPreviewFetch(runIds, async (...request) => {
    calls.push(request);
    return new Response("read");
  });
  const repository = "https://api.github.com/repos/Wibias/agent-hub";

  assert.equal(await (await fetchPreview(repository)).text(), "read");
  assert.equal((await fetchPreview(repository + "/actions/runs/42", { method: "DELETE" })).status, 204);
  await assert.rejects(fetchPreview(repository + "/issues/42", { method: "DELETE" }));
  await assert.rejects(fetchPreview(repository.replace("agent-hub", "other") + "/actions/runs/42", { method: "DELETE" }));
  await assert.rejects(fetchPreview(repository, { method: "POST" }));

  assert.deepEqual(runIds, ["42"]);
  assert.deepEqual(calls, [[repository, undefined]]);
});
