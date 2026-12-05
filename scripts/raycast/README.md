# Optional Raycast commands (Windows)

Add this directory as a Script Commands directory in Raycast Settings >
Extensions, after reviewing the five scripts. Keep them in the trusted
AgentHub checkout (they resolve the repository relative to the script).
Do not copy the files into an unrelated directory or enable cloud sync.
See https://manual.raycast.com/script-commands.

Commands are explicitly invoked, not scheduled or refreshed automatically:

- Runtime Status: reads the selected Codex home's activation/configuration metadata.
- Memory Doctor: existing read-only diagnostic, scoped to this AgentHub repository.
- Open Work: existing read-only GitHub Delivery collector, scoped to this repository.
- Upstream Status: existing offline upstream inspection.
- OpenCodex Status: invokes the installed ocx status command, if available.

The commands do not install hooks, start agents, approve tools, change scopes,
modify GitHub or change settings. Output is local to Raycast; Memory Doctor and
Open Work may show private repository or local-path metadata. Do not copy their
output into external services. These scripts run with the Windows user's
permissions, not in an additional sandbox. Remove the Script Commands directory
from Raycast to disable them. No installer or MCP server is needed.
