# Porting Existing Code to Blood

Guidance for migrating functions, libraries, CLIs, services, or desktop apps (especially from Rust, C/C++, Python, or TypeScript) to Blood while preserving observable behavior.

## 1. Baseline and feasibility first

- **Keep the original runnable:** work in a separate port directory or workspace. Record the source revision, target triple, build flags, and currently working commands before changing anything.
- **Check the toolchain:** run `blood --version` and `blood guide` on the target OS. Probe the riskiest platform/FFI/UI dependency with a tiny compile-and-run check before porting leaf modules.
- **Honest scope:** never count an inventory, stub, or FFI bridge as a completed rewrite. Mark unbuildable platform features explicitly as blocked rather than hiding them behind silent fallbacks.

## 2. Differential verification loop

Port one observable vertical slice at a time:

1. **Record the reference:** capture exact outputs (stdout, stderr, exit code, status/headers/body, or rendered state) of the original on ordinary inputs, boundary values, empty inputs, and known regressions. Use synthetic fixtures when real inputs contain secrets; never replay side-effecting live mutations (payments, writes, outbound messages).
2. **Implement in Blood:** keep core logic pure and place OS/network/IO boundaries behind Blood `service` + `layer` pairs so unit and `std.Tape` property tests run without touching the host OS.
3. **Compare and shrink:** run `blood check --all-errors`, `blood lint`, `blood test`, and a native build, then compare candidate outputs against the recorded baseline. Isolate the smallest failing input and fix the port — never delete or weaken a baseline case to hide a mismatch. Document any intentional behavior change separately.
4. **Track parity in a capability table:** for multi-module ports, keep one row per capability:

| Capability | Reference path | Blood package / test | Status | Remaining original dep | Rollback |
|---|---|---|---|---|---|
| Example | `src/parser.rs` | `app_parser` (`blood test`) | Verified | None | Keep old binary |

## 3. Benchmarking discipline

- **Compare equivalent work:** measure the same workload on both implementations and report setup costs separately from steady-state work.
- **Separate startup from hot loops:** CLI wall-clock timings include process startup; GPU desktop UIs (`pkg/ui`) include D3D12/Metal/Vulkan driver initialization and Working Set overhead. Use an in-process harness for hot loops and report binary size, cold vs. warm startup, Working Set vs. Private Memory, and idle/active CPU separately.
- **Batch FFI crossings:** when calling Blood from another language (or C from Blood), batch arrays/buffers across the boundary rather than making per-element FFI calls.

## 4. Rust -> Blood porting checklist

- **Ownership and borrows:** map bare borrows, `mut`, and `move` from call-site requirements. Do not reflexively `.clone()` every slice or `str` to silence a borrow error; check whether a slice view (`[T]`, `view str`) or `std.mem.take` fits.
- **Errors vs. traps:** keep unrecoverable traps separate from recoverable `fails { E }` errors. Preserve enum exhaustiveness and the distinction between `.None`, empty values, and explicit errors.
- **Numbers and text:** specify wrapping math explicitly with `@overflow(wrap)` only where intended; verify float-to-int casts and UTF-8 byte vs. character-boundary indexing (`.chars()`, `.floor_char_boundary()`, `.is_char_boundary()`).
- **Platform security boundaries:** Blood's `pkg/tls` and `std.crypto` are unaudited pre-alpha. For production HTTPS, credential storage, or signatures on Windows/macOS/Linux, bind audited OS libraries via `extern service` (e.g. WinHTTP/Schannel and `advapi32.dll` Credential Manager on Windows) and expose them through a mockable `service` + `layer` (`layer` declares `needs { ExternService }`).
- **Async / cancellation:** probe blocking IO, timeouts, and shutdown/cancellation behavior on the target OS early when replacing async runtimes.

## 5. Idiomatic Blood architecture patterns

Adopted from production Blood codebases (`crypt`, `casket`, `bpack`):

- **Testable view state (Crypt pattern):** keep scroll anchors, selection indices, layout geometry, and filtering in pure structs/functions decoupled from `pkg/ui` drawing. Test UI state transitions with pure unit/`std.Tape` tests and `ui.Window.headless(.Dark)` before GPU verification.
- **Validate before effects (Casket pattern):** run deterministic validation on plain values before calling functions with `needs { std.sys.Fs, std.sys.Stdio, ... }`. Propagate errors with `?` up to the CLI/UI boundary that formats user-facing diagnostics.
- **Preserve source locations (Bpack pattern):** in parsers (playlists, configs, protocols), track physical line numbers and input order before trimming or filtering comments so error variants carry exact locations.
