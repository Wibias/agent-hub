# Capability Preflight

The preflight inventories routing surfaces before a skill is created, merged,
forked, or substantially expanded. It ranks candidates; the agent makes the
semantic decision after reading plausible matches.

## Default inventory

The cross-platform CLI checks existing locations when present:

- `$AGENTS_HOME/skills` or `~/.agents/skills`;
- `$AGENTS_HOME/rules` and `$AGENTS_HOME/AGENTS.md`;
- `$CODEX_HOME/skills/.system` and `$CODEX_HOME/plugins/cache`;
- optional project `AGENTS.md`, `.agents/rules`, `agent-rules`,
  `.cursor/rules`, `.agents/skills`, `.codex/skills`, and `.github/skills`;
- repeatable caller-supplied `--root` paths.

`$CODEX_HOME/plugins/cache` is discovery evidence only, not an authoring root.
Preflight results mark that root and candidates discovered from it with
`mutation_policy: "discovery-only"`. Never mutate the plugin cache directly.
If a cached skill needs an authorized change, choose a persistent writable skill
destination outside the cache first, copy the skill there, and edit only the
persistent copy. Use the active harness's canonical writable root instead of
assuming a vendor-specific destination path.

Missing optional roots are reported but are not fatal. Secret, credential,
VCS, dependency, and sandbox-secret directories are never inventoried.

## Ranking

Tokenize the query and routing surface, remove common stopwords, then compute:

```text
score = max(jaccard(query, surface), query_recall * 0.85)
```

Each distinct token counts once. In `--discovery-only` mode, rank skills by
name and description. The catalog and preflight share the same boundaries
for exclusions such as `Not for`, `Do not use for:` and `Do not use merely to`.
Exclude that clause from positive matches. Two or more query tokens in the
negative clause set the preflight score to zero.

The plausible cutoff is the greater of the configured threshold and 75% of the
top score. At most five near-best entries are marked plausible. Return the top
ten ranked entries.

## Duplicate handling

For skills with the same canonical name:

1. Keep the highest-priority copy.
2. Drop lower-priority copies with routing-token similarity of at least 0.80.
3. Keep materially different copies and add `variant_note`.

Rules and agent instruction files are never deduplicated by skill name.

## Classification

After `REVIEW_MATCHES`, read every `plausible: true` candidate and record:

- `REUSE`: complete coverage;
- `EXTEND`: correct owner, additive delta;
- `MERGE`: overlapping owners; human approval required;
- `CREATE`: all plausible candidates rejected with reasons.

After `NO_MATCHES`, inspect at most the top three near-matches before `CREATE`.

## Evidence safety

`--evidence` may write only inside the operating system temporary directory.
Containment is canonical and separator-aware: a sibling such as `/tmp-evil`
does not count as a child of `/tmp`.
Use an absolute path in a private directory. The writer checks each directory
before descending, refuses linked destinations and replaces regular files
with a complete JSON document. Keep the directory exclusive for the run.

Output ordering is deterministic: score descending, priority ascending, then
path ascending.
