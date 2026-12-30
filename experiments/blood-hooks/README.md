# Windows hook classification experiment

Run in this directory with Blood and MSVC installed. The PATH change below lasts only for the child PowerShell process.

```powershell
pwsh -NoProfile -Command '$env:PATH="C:\Program Files\LLVM\bin;$env:PATH"; New-Item -ItemType Directory -Force build | Out-Null; blood check --all-errors && blood lint && blood build -o build/hook-probe.exe && node verify.mjs'
```

The offline probe compares the GitHub Delivery watchdog's tool-name classification and Design with AI's iteration gate command recognition on synthetic inputs. It reports the receipt, proof and structural flag for simple gate commands. Complex commands and unsupported tool names can return `fallback`. The verifier checks 19 cases including three fallbacks against the existing modules or the expected delegation signal.

Keep real hook input out of the probe. It accepts command-line arguments and has no access to the live state protocol. The existing hooks retain all locking, quarantine, approval, rewriting and persistence decisions. No hook points to this binary.

A single synthetic gate invocation measured 29 ms for the probe and 124 ms for a fresh Node process importing both reference modules, over 11 pairs after warmup on local Windows x64 at `ced7c1f360d79ab2adc57407e0144815c1ab40cc` plus local changes. This only measures the two classification functions and startup. Running a probe in front of the unchanged hooks would add work.
