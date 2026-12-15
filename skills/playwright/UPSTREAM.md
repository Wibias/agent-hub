# Upstream

- CLI pin: [microsoft/playwright-cli v0.1.26](https://github.com/microsoft/playwright-cli/tree/9d4d8e9a9070b2cb3438e64477b2f2674f52bce0/skills/playwright-cli), commit `9d4d8e9a9070b2cb3438e64477b2f2674f52bce0`. Both Hub wrappers run npm package `@playwright/cli@0.1.26`; only the affected session, video and storage guidance was updated.
- Hub name kept as `playwright` for routing continuity
- Hub extras: `scripts/playwright_cli.ps1` (Windows), `scripts/playwright_cli.sh` (bash)
- Merged: 2026-07-16 - refreshed references from upstream
- Layout-stability diagnostic: selective workflow adaptation from Emil Kowalski's
  [fix-layout-shift](https://github.com/emilkowalski/skills/tree/f2a50de0df80919bea4a498af1c7d2b38bce5ebf/skills/fix-layout-shift)
  (MIT). AgentHub uses a scoped, on-demand Playwright probe; no upstream
  script, dependency, video requirement, or new skill is imported.
