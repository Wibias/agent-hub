import { cleanupOrphanedWorkflowRuns } from "../skills/github-delivery/scripts/cleanup-orphaned-workflows.mjs";

const repository = "Wibias/agent-hub";
const maxDeletions = 25;
const runPath = /^https:\/\/api\.github\.com\/repos\/Wibias\/agent-hub\/actions\/runs\/(\d+)$/;

export function createPreviewFetch(runIds, fetchImpl = fetch) {
  return async (url, init) => {
    const method = init?.method ?? "GET";
    if (method === "GET") return fetchImpl(url, init);

    const match = runPath.exec(url);
    if (method !== "DELETE" || !match) {
      throw new Error("Unexpected request in AgentHub cleanup preview");
    }
    runIds.push(match[1]);
    return new Response(null, { status: 204 });
  };
}

async function main(mode, env) {
  if (env.GITHUB_REPOSITORY !== repository || !["preview", "apply"].includes(mode)) {
    throw new Error("Expected Wibias/agent-hub and mode preview or apply");
  }
  if (mode === "apply"
      && (env.GITHUB_REF !== "refs/heads/main" || env.GITHUB_EVENT_NAME !== "workflow_dispatch")) {
    throw new Error("Cleanup apply requires a manual dispatch from main");
  }

  const options = { token: env.GITHUB_TOKEN, repository, maxDeletions };
  if (mode === "apply") {
    await cleanupOrphanedWorkflowRuns(options);
    return;
  }

  const runIds = [];
  const { approvedWorkflows, plannedRuns, capped, defaultBranchGeneration } =
    await cleanupOrphanedWorkflowRuns({
      ...options,
      fetchImpl: createPreviewFetch(runIds),
      log: () => {},
    });
  console.log(JSON.stringify({
    mode, approvedWorkflows, plannedRuns, nextBatchRunIds: runIds, capped,
    defaultBranchGeneration, deletedRuns: 0,
  }, null, 2));
}

if (import.meta.main) {
  await main(process.argv[2], process.env);
}
