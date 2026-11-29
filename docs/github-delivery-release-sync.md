# Managed GitHub Delivery release

**Owner:** Wibias/github-delivery. AgentHub vendors its published distribution, not its source tree. All GitHub Delivery improvements must be submitted to the canonical repository first. Do not edit `skills/github-delivery/` in AgentHub.

The release pin lives in `upstream-managed-releases.json` under `managedReleases.github-delivery`. The separate file complements the existing `upstream-sources.json` registry of selectively adapted HEAD sources; stable release imports do not update external HEAD-review decisions or trigger their volatile online integration check. The existing scheduled upstream monitor remains unchanged. The initial pin preserves the reviewed AgentHub snapshot (1.10.0 with local adaptations); the first eligible update is 1.10.2, which is intended to include those adaptations. Review the first import PR before merge.

The workflow runs every six hours and supports manual dispatch. It verifies the existing pin, downloads the newest eligible stable release, checks the archive and embedded/external manifests, verifies GitHub artifact provenance against the canonical repository, release workflow, exact tag and source commit, and imports only the verified payload. The AgentHub knowledge index is regenerated and staged before opening the PR; a second generation must produce no unstaged changes. The sync creates a normal PR; it does not auto-merge or edit the installed skill. The PR check independently verifies the pinned distribution. Changes to the sync verifier, workflow and registry require review as trusted infrastructure.

## One-time setup

Install a dedicated GitHub App on AgentHub only, with repository Contents and Pull requests read/write permissions and no other write permissions. Set repository variable `DELIVERY_SYNC_APP_ID` and Actions secret `DELIVERY_SYNC_APP_PRIVATE_KEY`. The App token is requested only after a newer release is verified. No cross-repository write credential is needed; the canonical repository is public. Manual workflow dispatch can accelerate the scheduled poll. Without App configuration, verification works but automatic PR publication fails visibly when an eligible release exists.

If the release is missing, invalid, downgraded, or the vendor tree has drifted, the job must not publish a PR. An existing open version-specific PR is reused; an unexpected conflicting remote branch requires manual reconciliation.
