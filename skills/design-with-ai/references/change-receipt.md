# Change receipt and Claude Code push check

A receipt says what a visible change was checked against. It is bound to the
Git content of every changed UI file on the branch: a commit keeps it valid, an
edit ends it. It is a declaration with evidence files. It does not replace the
iteration gate of standard/deep work, an independent review, or judgement.

## Record

`change-receipt.mjs files` lists the UI files the receipt will cover. Evidence
paths are relative to the input file, and pictures must be newer than the last
UI edit.

```json
{
  "workflow": "improve-existing",
  "risk": {
    "visualImpact": "VISIBLE",
    "affectedScope": {"status": "COMPLETE", "targets": ["settings/streaming"], "evidenceRef": "branch diff"},
    "baseline": {"status": "INSPECTED", "composition": "SOUND", "evidenceRef": "before.png"},
    "observations": [{"kind": "ISOLATED_MECHANICAL", "evidenceRef": "branch diff"}]
  },
  "views": [
    {"view": "Settings", "state": "dark, default", "size": "1280x880", "evidence": "after.png"},
    {"view": "Settings", "state": "light, long text", "size": "1024x700", "evidence": "after-small.png"}
  ],
  "findings": [{"id": "APP-12", "disposition": "RESOLVED", "reason": "Label no longer clips"}],
  "open": ["Keyboard focus not checked"]
}
```

- `risk` is the input of `classify-design-risk.mjs`; see `premise-challenge.md`.
- Findings use ledger IDs and dispositions. Without any, `noFindings` says why.
- MEDIUM and HIGH also need `decision` and `independentReview`, the files the
  structural workflow already produces.
- Exception: with `"workflow": "compact"`, MEDIUM may leave them out. Without
  `independentReview` the receipt adds that gap to `open` and is `PARTIAL`.
  HIGH has no exception.
- `visualImpact` `NONE`, for a refactor for example, needs only `risk` and `reason`.
- Open points or findings make the verdict `PARTIAL`. Report them to the user.

Receipts stay in the repository's Git folder and are never committed.
Record one at a time; of two parallel records one can get lost, and the push is
then refused. `change-receipt.mjs check` lists changed UI files without a valid
receipt.

## Claude Code push check

`scripts/claude-push-check.mjs` is an optional PreToolUse hook. Register it once
in the user's `~/.claude/settings.json`, only when the user asks for it; it then
covers every repository without a project setting:

```json
{
  "matcher": "Bash|PowerShell|mcp__Windows-MCP__PowerShell|mcp__Desktop_Commander__start_process|mcp__terminal__run_in_terminal",
  "hooks": [{"type": "command", "command": "node \"<skill-root>/scripts/claude-push-check.mjs\"", "timeout": 60}]
}
```

It acts on `git push`, `gh pr create` and the pushes `github-delivery` makes in
`github-mutate.mjs`. When UI files of the branch would leave the computer, it
requires a receipt for their exact content and a full read, in this session, of
`hard-invariants.md`, `premise-challenge.md` and `verification-contract.md`.
Excerpts (`head`, `grep`, cut-off output) do not count as a read.

Limits: it checks the branch checked out in that folder, recognises UI files by
type and folder, does nothing without an `origin` branch, and cannot see pushes
made outside Claude Code or inside other scripts. A folder given through a shell
variable is not resolved; it then checks the current folder. It cannot tell
whether someone looked carefully. Codex has its own hooks in
`codex-stop-enforcement.md`; its Stop hook accepts a current compact receipt.
