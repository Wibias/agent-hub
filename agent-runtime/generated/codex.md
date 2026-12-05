# OpenAI Codex runtime capability report

Generated from `agent-runtime/host-capabilities.json` and `agent-runtime/skill-runtime.json`. Do not hand edit.

- reviewed: 2026-10-03
- agentsRoot: supported
- skillModelRouting: unsupported
- config renderer: supported
- lifecycle hooks: supported
- command hooks: supported
- plugin-bundled hooks: supported
- hook events: SessionStart, PreToolUse, PermissionRequest, PostToolUse, PreCompact, PostCompact, UserPromptSubmit, SubagentStart, SubagentStop, Stop, Interrupt, SessionEnd
- shared skill root: `~/.agents/skills`
- agent profiles: manual
- note: Codex runtime rendering is supported only as an ephemeral CLI override for the verified 1:1 mapping reasoning -> model_reasoning_effort. Agent Hub no longer installs named profile files because current Codex treats the selected profile as the active user config path for local TUI writes; interactive settings can therefore mutate it. Skill routing remains manual. Isolation and mutation remain unmapped Hub semantics.

## Sources

- https://developers.openai.com/docs/config-file/config-reference
- https://developers.openai.com/docs/config-file/config-basic
- https://github.com/openai/codex/blob/main/codex-rs/cli/src/main.rs
- https://github.com/openai/codex/blob/main/codex-rs/tui/src/local_settings_tests.rs
- https://developers.openai.com/docs/hooks
- https://developers.openai.com/plugins/build/plugins

## Frontends (runtime capability is not activation)

- **Codex CLI** (cli): runtime codex; evidence documented; hooks conditional; stream conditional.
  - source: https://github.com/openai/codex/tree/main/codex-rs/cli
- **Codex Desktop** (desktop): runtime codex; evidence documented; hooks conditional; stream unverified.
  - source: https://developers.openai.com/codex/app
- **T3 Code** (t3-code): runtime codex; evidence lab-observed; hooks conditional; stream unverified.
  - frontend version: 0.1.13; runtime version: 0.173.0; reviewed: 2026-12-05.
  - scope: Windows x64; isolated read-only app-server and synthetic hooks/MCP; managed policy conflict tests. Not production authorization.
  - source: https://github.com/pingdotgg/t3code/tree/v0.1.13
  - managed policy: lab-observed; protected memory: not-authorized; renderer: unsupported.

## Semantic runtime preferences

| skill | reasoning | isolation | mutation |
|---|---|---|---|
| (default) | inherit | inherit | inherit |
| code-simplification | medium | inherit | inherit |
| codebase-design | high | inherit | inherit |
| codex-dynamic-workflows | high | prefer | inherit |
| design-with-ai | high | inherit | inherit |
| diagnose | high | prefer | inherit |
| improve-codebase-architecture | high | prefer | inherit |
| source-driven-development | medium | inherit | inherit |
| writing-ticks | low | inherit | inherit |

These are Hub preferences, not claims that this host can enforce each field. Host capability state above is authoritative.
