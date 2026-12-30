# Blood skill catalog audit pilot

This standalone Windows x64 CLI compares against [the Node audit](../../scripts/audit-skill-catalog.mjs). Hooks, CI and production scripts still use their existing commands. Run from the AgentHub root in PowerShell 7.

```powershell
& .\experiments\blood-skill-audit\build-pilot.ps1
.\experiments\blood-skill-audit\build\skill-audit.exe
node experiments/blood-skill-audit/verify-pilot.mjs --no-benchmark
node experiments/blood-skill-audit/verify-pilot.mjs --samples 20
```

The build requires Blood on PATH, LLVM with clang and lld-link in C:\Program Files\LLVM\bin or BLOOD_LLVM_BIN, and the MSVC toolchain. The script prioritizes LLVM during the build and restores PATH afterward. The executable is a local build artifact. Node is needed for comparison only. The help output retains the original Node usage line for parity.

## Verified PowerShell entry point

After building, run these commands from the AgentHub root in an existing PowerShell 7 session.

```powershell
node experiments/blood-skill-audit/verify-pilot.mjs --qualify --no-benchmark
& .\experiments\blood-skill-audit\test-launcher.ps1
& .\scripts\audit-skill-catalog.ps1 --strict
```

Qualification saves a local receipt in the ignored build directory after 15 comparisons. The launcher checks the checkout path, input inventory, file contents, executable and expected stdout. It accepts the default invocation or one of `--strict`, `--json`, `--overlap-report`, `--review-prompt`. Other options, drift, missing artifacts, unexpected diagnostics or an unsuccessful native run fall back to Node. Requalify after changes. Use Node directly for the original raw CLI streams. The launcher emits PowerShell text lines. The receipt detects local drift and assumes a trusted checkout and build directory.

On the local Windows x64 checkout at `ced7c1f360d79ab2adc57407e0144815c1ab40cc` with these changes, ten alternating strict pairs after warmup measured a 98 ms median through the verified launcher and 130 ms through Node. An earlier wrapper iteration measured 143.5 and 147.5 ms. The difference depends on filesystem and process startup costs. The launcher remains opt-in.

## Initial local results before the launcher

Reference HEAD `ced7c1f360d79ab2adc57407e0144815c1ab40cc` with the uncommitted pilot, Node v24.22.1 and Blood 0.0.26 (#2be6ca2d), default build. The real catalog contained 41 skills and 29 routing cases, with zero findings or failed routes.

| CLI mode | Node median / p95 (ms) | Blood median / p95 (ms) | Median reduction |
|---|---:|---:|---:|
| Default | 154.4 / 352.4 | 59.0 / 109.7 | 61.8% |
| --json | 306.3 / 513.3 | 104.5 / 227.9 | 65.9% |
| --overlap-report | 204.9 / 461.3 | 88.7 / 243.6 | 56.7% |
| --review-prompt | 131.1 / 203.5 | 52.2 / 66.4 | 60.2% |
| --strict | 153.4 / 252.7 | 60.0 / 122.0 | 60.9% |

All 15 comparisons matched byte for byte on stdout and stderr with expected exit codes. Eight used the checkout or help and seven used synthetic fixtures, including exclusions, duplicate names, redirects, ambiguous routes and strict failures. The harness expects a clean default strict run and routing failures at the higher test threshold. Revisit those assumptions if the catalog changes.

Each mode uses two warmups per implementation and 20 pairs of fresh processes with alternating order. Wall time includes startup, file access, output capture and exit. Each run must match the initial Node result. The speed check requires lower medians in all five modes. p95 uses nearest rank. Machine load was uncontrolled and caches were warm. An earlier 15-pair run had a higher Blood JSON p95. Tail improvement remains uncertain.

A separate 20-pair help-only probe gave medians of 71.5 ms for Node and 10.3 ms for Blood. Startup and module loading likely explain part of the observed difference. The comparison does not isolate parser speed or measure an agent session.

## Adoption limits

Keep Node as the reference. The standalone executable resolves paths from the working directory. It assumes string case IDs and uses custom text matching, ASCII case handling and byte ordering where the reference uses JavaScript regexes and locale-aware sorting. The header limit is 16,384 UTF-16 units with complete code points only. Invalid input diagnostics can differ. To stop using the pilot, use the original Node command.
