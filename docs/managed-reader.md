# Managed Codex memory reader

This opt-in Windows x64 setup runs the read-only global asynchronous reader with a 2 MiB V8 semi-space setting and size optimization. These flags affect only this MCP server. They do not cap total memory. Existing workers keep their loaded release.

Use PowerShell 7, Node 24, Git for Windows and Windows tar. Use a trusted checkout at `~/.agents` with origin set to `https://github.com/Wibias/agent-hub.git`. Only enable this if you trust maintainers of main to run code and tests under your Windows account.

1. Sync local main and origin/main with GitHub. From the repository run `pwsh -NoProfile -File scripts/async-reader/install.ps1`. Installation requires interactive sign-in to Windows and existing Git access. The initial validation runs before task registration.
2. Save the original command and args from `[mcp_servers.agenthub-memory-read]` in your Codex config. Replace only those two lines with the printed settings. Preserve the existing scope and approvals. Start a new reader and verify recall in an approved project. Avoid running two update tasks if migrating from a local pilot.
3. Check `Get-ScheduledTaskInfo AgentHub-ManagedReader-Update`. The user task checks at login and hourly. It never pulls or changes your checkout. New revisions require matching local, tracking and GitHub main refs, forward ancestry, seven suites with at least 42 passing tests and no skipped tests, and a compatible async entry point.

In `$env:LOCALAPPDATA\agent-hub\managed-reader`, inspect active.json and the commit logs. The launcher tries the previous and initial versions on module load failure. It never replays requests. Keep old releases available to running processes. Run `node scripts/async-reader/update.mjs rollback` between scheduled runs to restore the previous release and pause updates. Run `node scripts/async-reader/update.mjs resume` to re-enable checks. The installed launcher and updater themselves stay fixed.

To uninstall, unregister the task, restore the saved Codex settings and wait for old readers to exit before retiring the managed-reader directory. For a failed initial install, inspect the error and move the incomplete directory aside before retrying.
