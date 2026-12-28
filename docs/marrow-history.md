# Search approved Codex history with Blood Marrow

This local fallback for Windows x64 requires Python 3.14, NTFS with EFS, and
[Blood Marrow 0.4.0](https://github.com/austeane/blood-marrow/releases/tag/v0.4.0).
It is opt-in. No startup hook, background indexer or network service is required.

The adapter sends follow-up searches and passage lookups to native Marrow
batches over stdin. Each batch stays within one filtered project view and one
group of questions. Missing, out-of-order or failed replies abort the request.
The adapter rechecks the approved view before returning results.

## Set up one project

Extract the Windows x64 release into a temporary directory. Verify the executable
before installing it. The adapter checks this SHA-256 on every start. Run the
following in PowerShell from the Agent Hub checkout. The example creates a new
configuration. If you already use Marrow, preserve your existing settings and
review the steps before adding the project manually.

```powershell
$ErrorActionPreference = 'Stop'
$source = Read-Host 'Full path to extracted marrow.exe'
$expected = '08e2a92aa42e2e40bd56668383486534f76475948783da0256f92bc3ce1b46d7'
if ((Get-FileHash -LiteralPath $source).Hash -ne $expected) { throw 'Unexpected executable' }
$base = Join-Path $HOME '.marrow'
$bin = Join-Path $HOME '.local/bin'
if ((Test-Path $base) -or (Test-Path "$bin/marrow.exe")) { throw 'Review existing installation' }
$project = Get-Item -LiteralPath (Read-Host 'Exact approved working directory')
if (-not $project.PSIsContainer) { throw 'Expected a directory' }
New-Item -ItemType Directory -Path $bin -Force | Out-Null
[IO.File]::Copy($source, "$bin/marrow.exe", $false)
New-Item -ItemType Directory -Path $base | Out-Null
cipher.exe /e $base
if ($LASTEXITCODE -ne 0 -or !((Get-Item $base).Attributes -band [IO.FileAttributes]::Encrypted)) {
    throw 'EFS required'
}
New-Item -ItemType Directory -Path "$base/pilot" | Out-Null
New-Item -ItemType File -Path "$base/pilot/allowed" | Out-Null
@{ demo = @{ roots = @($project.FullName); since = [DateTime]::UtcNow.ToString('o') } } |
    ConvertTo-Json -Depth 4 | Set-Content "$base/pilot/projects.json" -Encoding utf8
python -I -B scripts/test-marrow-search.py
```

Keep these files outside version control under the encrypted Marrow directory.
Use a dedicated local account or restrict access to its owner. Keep the EFS
recovery key safe. Avoid pointing global Marrow roots at raw Codex history.

- Each key in `pilot/projects.json` is a project alias. Use 1–64 ASCII letters,
  digits, underscores, dots or hyphens, starting with a letter or digit.
  Give each project its own exact absolute working directories in `roots`.
  The first is the display root. Subdirectories and worktrees need separate
  approval. Use a timezone-aware ISO timestamp in `since`.
- At search time, matching new sessions are admitted from the cutoff onward.
  Older sessions need their UUID on a separate line in `pilot/allowed` and
  must still match an approved working directory. Keep this file empty to
  exclude older sessions. The encrypted `forgotten` list takes precedence.
- To revoke access, remove the alias or a root, remove an older ID from
  `allowed`, or add a UUID to `forgotten`. A project configuration change
  during a search aborts that request. Restart with the intended scope.

## Query and verify

```powershell
python -I -B scripts/marrow-search.py demo --once "build failure"
python -I -B scripts/marrow-search.py demo "first question" "second question"
python -I -B scripts/marrow-search.py demo --interactive
```

For interactive use, send one JSON array of strings per line on stdin, for
example `["build failure", "test coverage"]`. Read one JSON response per
line. Close stdin when finished. Prefer this mode for sensitive queries
because command arguments may be visible to local process monitors.

Use `combined` for up to five ranked passages per question and `results` for
the original search. Line numbers refer to the filtered view. German and English
terms can match related concepts. Optional memory references expose line numbers
only when the project and source sessions match. Tool labels identify attempted
command families and cannot establish success.

The adapter filters live Codex JSONL and Zstandard sessions. It exports user and
assistant text to a temporary EFS directory, excluding tool output, command
arguments and developer messages. The filtered text can still contain secrets.
Marrow masking is imperfect. Treat results as private. Session discovery may
read headers to determine eligibility. No other project is added on a miss.

A normal call in a Codex thread uses an authenticated local named pipe and
reuses the same project view for up to 30 seconds of inactivity. It caches up
to 32 results in memory and checks permissions and source changes before
returning results. Outside a thread or with `--once`, the view is discarded
on exit. After a forced termination check for orphaned `search-*` directories
and verify ownership and inactivity before removing anything.
