# Motion dialog regression fixture

From the component-regression package on Windows x64, in a fresh copy, run `npm ci --ignore-scripts --no-audit --no-fund`, then
`npx playwright install --only-shell chromium firefox webkit` and `npm run motion:test`.
Playwright starts its own Vite server on 127.0.0.1:4174. It replaces
`evidence/motion/` on each run. Keep that folder outside source control.

For a separate consumer run `npm run motion:serve` and visit
`http://127.0.0.1:4173/motion/`. Wait for **Open dialog**. Tab focuses it,
Enter opens **Motion settings** and focuses **Close dialog**. Enter or Escape
closes the native dialog and restores focus. By default closing is immediate.
Use `?fault=interrupt` for the reversal test. Escape during entry reverses
the active animation from its current position before returning focus.

| Query | Synthetic defect |
| --- | --- |
| `?fault=midframe` | Lateral excursion peaking at 200 ms |
| `?fault=reverse` | Enters from above |
| `?fault=focus` | Heading receives initial focus |
| `?fault=restore` | Focus returns to the document body |

The Framesheet project seeks Motion’s Web Animation in Chromium. It compares
decoded pixels against the reviewed RGBA SHA-256 at 480 × 320, DPR 1. The ten tiles cover
a 400 ms rise from 64 px below center and a settled tail. The repeat must match.
Only zero-based frame 4 may differ for the lateral fault and frames 0–7 for
reverse. To review a baseline change, inspect the clean sheet, full frames and
report in the test output before changing the digest in sheet.spec.mjs. A missing or
changed baseline fails the test. Browser builds and fonts can affect pixels.

The live projects sample position and focus on real animation frames in Chromium,
Firefox and WebKit. Each checks both clean runs, both motion faults, reduced
motion, interrupted reopening and both focus faults. The reversal test pauses
the entrance mid-flight until Escape reaches the dialog, then resumes it in
the capture phase to keep driver latency out of the measured path.
These synthetic checks
do not establish screen reader speech or product acceptance.
