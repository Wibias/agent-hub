# Agent runtime policy

Canonical skill behavior stays in `skills/<name>/SKILL.md`. Host-specific runtime choices such as model class, reasoning effort, isolation, turn budgets, and tool restrictions stay outside shared skills.

This directory is the Hub's source of truth for that separation.

## Files

- `skill-runtime.json` - sparse, host-neutral runtime preferences. Unlisted skills inherit defaults.
- `host-capabilities.json` - evidence-backed statements about what each host currently supports.
- `portable-skill-exceptions.json` - exact reviewed exceptions for legacy/external top-level skill frontmatter.
- `generated/*.md` - deterministic capability reports generated from the registries.
- `generated/codex-runtime/` - deterministic Codex runtime-launch manifest for the verified CLI-override surface.

## Commands

```powershell
node scripts/verify-portable-skills.mjs
node scripts/render-agent-runtime.mjs
node scripts/render-agent-runtime.mjs --check
node scripts/render-agent-runtime.mjs --emit-config codex
node scripts/setup-codex-host.mjs
node scripts/setup-claude-host.mjs
node scripts/setup-claude-host.mjs --apply
```

`verify-portable-skills.mjs` scans only top-level Hub skills (`skills/*/SKILL.md`). Nested vendored/internal skill trees are governed by their own owner unless promoted to the Hub discovery surface.

## Portability contract

Portable shared top-level frontmatter keys are:

- `name`
- `description`
- `license`
- `compatibility`
- `metadata`
- `allowed-tools`

A host/vendor extension at the top level is rejected unless `portable-skill-exceptions.json` permits that exact key for that exact file. Exceptions are migration/ownership facts, not precedent for new skills.

Runtime preferences use semantic values rather than concrete model IDs:

- `reasoning`: `inherit | low | medium | high | xhigh`
- `isolation`: `inherit | none | prefer | required`
- `mutation`: `inherit | read-only | writes-with-authority`

The registry expresses preference, not a claim that every host can enforce it. A host report must show unsupported/manual capabilities honestly.

## Host adapters

Do not generate host configuration until `host-capabilities.json` names a supported renderer backed by current host documentation and tests. A plausible-looking file that the host ignores is worse than no adapter.

When a renderer is eventually added, keep shared skills unchanged and generate the host-local agent/profile resource from this registry.

## Claude Code host setup

Claude Code discovers personal skills at `~/.claude/skills/<name>/SKILL.md` and
documents that each skill entry may be a symlink to a directory elsewhere on
disk. `scripts/setup-claude-host.mjs` links the Hub's top-level skills into that
directory (directory junctions on Windows), writes the standard
`~/.claude/CLAUDE.md` pointer only when the file is missing, and registers the
same memory hook set as Codex: `SessionStart` (embedding worker),
`UserPromptSubmit` (hybrid recall, explicit memory commands, candidate capture),
and `Stop`/`SubagentStop` (agent decision capture plus background pipeline). The
RTK `PreToolUse` hook is removed when present. Details live in
`memory-engine/README.md`.

Dry-run first; `--apply` mutates user-scope Claude configuration:

```powershell
node scripts/setup-claude-host.mjs
node scripts/setup-claude-host.mjs --apply
```

The script prunes only links it manages (links into `skills/` whose target is no
longer a current Hub skill) and leaves conflicting real directories untouched.
General Claude Code configuration rendering remains unsupported in
`host-capabilities.json`; this setup covers skills, the pointer, and the memory
hooks only.


## Codex runtime launch overrides

Codex is the first host with a supported runtime renderer, but the renderer no longer
installs named Codex profile files.

The verified mapping remains:

```text
Agent Hub reasoning -> Codex model_reasoning_effort
```

The activation mechanism is now an ephemeral Codex CLI config override:

```text
-c model_reasoning_effort="<effort>"
```

Codex gives CLI config overrides higher precedence than project, named-profile, and user
configuration. Agent Hub therefore applies the skill reasoning preference for the launched
session without changing the user's selected model or persistent defaults.

This change is deliberate. Current Codex resolves `--profile <name>` by using
`$CODEX_HOME/<name>.config.toml` as the selected user config path. Local TUI settings
write back to that selected user file. In practice, using `/model` inside an Agent Hub
named profile can rewrite the generated reasoning value and add a model choice. Mutable
named profiles are therefore unsuitable as Agent Hub's runtime-policy source of truth.

Generated runtime metadata lives under:

```text
agent-runtime/generated/codex-runtime/manifest.json
```

Inspect a launch without starting Codex:

```powershell
node .\scripts\run-codex-runtime.mjs diagnose --dry-run
```

Start an interactive Codex session with the `diagnose` runtime preference:

```powershell
node .\scripts\run-codex-runtime.mjs diagnose
```

Forward Codex arguments after `--`:

```powershell
node .\scripts\run-codex-runtime.mjs diagnose -- --search
node .\scripts\run-codex-runtime.mjs source-driven-development -- exec "inspect the current change"
```

On Windows the launcher uses `codex.exe`; on other platforms it uses `codex`.
`CODEX_BIN` or `--codex PATH` can override the executable.

The launcher maps only `reasoning`. It deliberately does **not** translate Agent Hub
`isolation` to `sandbox_mode`, or `mutation` to approval/sandbox settings. Those
concepts are not equivalent. Non-inherited values remain visible as unmapped metadata.

### Retiring legacy Agent Hub Codex profiles

Agent Hub versions that used the earlier named-profile renderer may have installed
`agent-hub-*.config.toml` files into `$CODEX_HOME` / `~/.codex`.

Inspect them without mutation:

```powershell
node .\scripts\retire-codex-runtime-profiles.mjs
```

Back up every matching legacy Agent Hub profile and then remove only the original
`agent-hub-*.config.toml` files:

```powershell
node .\scripts\retire-codex-runtime-profiles.mjs --apply
```

The retirement tool does not touch `config.toml` or unrelated profile names and refuses
symlinked managed files.

`install-codex-runtime-profiles.mjs` is retained only as a fail-closed migration notice;
it no longer installs mutable profile files.

Skill activation remains manual because the capability registry still marks
`skillModelRouting` unsupported. The runtime launcher never pins the model; it injects
only `model_reasoning_effort`.

## Frontends and observed activation

The Codex frontend entries in `host-capabilities.json` describe documented or
lab-observed behavior, not separate runtimes or independent authorization
providers. T3 Code v0.1.13 observations are limited to the tested Windows x64
read-only lab, Codex 0.173.0, synthetic hooks and memory, and the managed-policy
conflict tests. Full production hook coverage, streaming interruption and
protected-memory authorization are unverified or unavailable. No T3 renderer,
installer, new policy gate or automatic enrollment is introduced.

Inspect the existing watchdog metadata without starting a runtime:

```powershell
node scripts/inspect-agent-runtime.mjs --frontend t3-code --codex-home C:/path/to/test-home
node scripts/inspect-agent-runtime.mjs --frontend cli --session SESSION_ID --turn TURN_ID
node scripts/inspect-agent-runtime.mjs --frontend desktop --model EXACT_ROUTE_SLUG --catalog opencodex-catalog.json
```

The report exposes only allowlisted counters and status fields. The receipt is
historical; configuration presence or a prior trust assertion is not evidence
of current hook trust or active enforcement. Explicit session and turn IDs
select an existing hashed watchdog state snapshot (not live status). Missing
or invalid evidence is reported as unknown, never as success.

With `--model`, the inspector matches the exact caller-selected slug in the
selected Codex home. It defaults to `models_cache.json`; use
`--catalog opencodex-catalog.json` only if that is the route's known catalog.
It does not infer a live selection or fall back between catalogs. Modalities and
context limits are catalog declarations. `imageInputDeclared` is null for
missing or ambiguous evidence, false for a text-only declaration, and true
for an image declaration. `liveImageDelivery` is always unverified: tool
presence and image-detail flags do not prove that the selected frontend,
provider and agent can perceive an image. Probe the actual route with a
non-sensitive image when live evidence is needed.

## DWA Codex-home state

Turn context, Stop diagnostics, proof-discovery hints and the opt-in hook
installer default to the active `CODEX_HOME` (or the legacy home if unset).
Existing DWA pre-edit project locks remain in the canonical per-user
`~/.codex/design-with-ai/pre-edit` root across frontends and alternate homes.
A different session must not make an armed project look unarmed. No migration,
lock reset, or new approval is implied. Alternate homes still require correctly
configured and trusted hooks. Per-home isolation is not a security sandbox.

Optional read-only Raycast shortcuts: [scripts/raycast](../scripts/raycast/README.md).


### Hosted Dot

Run `node scripts/inspect-agent-runtime.mjs --host dot` for the diagnostic.
The result is not a permission check and never grants writes. Computer
attachment, project registration, and worktree attachment are distinct from
effective write permission for the active session. The diagnostic reports
that workspace authority was not assessed; it does not decide whether the
current platform permits the requested operation. See the [DWA write
authority rules](../skills/design-with-ai/references/hard-invariants.md#write-authority)
for ordinary in-scope work. Codex Stop is not established by this diagnostic.

### Publication guard

`scripts/claude-publication-guard.mjs` is a Claude Code `PreToolUse` hook. In
repositories whose `origin` belongs to `--owner`, it denies direct `git push`
and `gh pr create` and names the `github-delivery` route to use instead. The
broker `skills/github-delivery/scripts/github-mutate.mjs` passes. A command
whose repository cannot be resolved is denied.

`setup-claude-host.mjs` does not register it. Add this group to
`hooks.PreToolUse` in `~/.claude/settings.json`; the part after `||` still
blocks publishing when the script is missing from the current Hub checkout:

```json
{
  "matcher": "Bash|PowerShell|mcp__Windows-MCP__PowerShell|mcp__Desktop_Commander__start_process|mcp__terminal__run_in_terminal",
  "hooks": [
    {
      "type": "command",
      "command": "node \"<hub>/scripts/claude-publication-guard.mjs\" --owner <github-owner> || { ! grep -qE 'push|pr +(create|new)' || { echo 'The publication guard script did not run, so publishing is blocked. Tell the user.' >&2; exit 2; }; }",
      "timeout": 30
    }
  ]
}
```

It cannot see pushes outside Claude Code, inside script files or Git aliases,
through other tools such as GitHub connectors, or typed into an already running
process.
