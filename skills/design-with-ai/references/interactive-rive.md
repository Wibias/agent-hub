# Interactive Rive

Use for an existing Rive file or a graphic whose authored states respond
to product events. Keep linear exports in `video-production`. A status
icon with one simple transition can stay in CSS or Motion.

## Decide what changes

Keep the product's actual status, action and keyboard focus authoritative.
Map each event to the graphic, including interruption, retry, failure and
return to rest. Define a useful static representation. For an existing
`.riv`, inspect its artboard, machine and bindings with the installed
runtime. Preserve its public contract. A compiled asset alone does not
supply an editable project.

For local authoring work on an approved copy of the `rive.yaml` project.
The Windows adapter and provisioned files are described in [UPSTREAM](../UPSTREAM.md#interactive-graphics-and-repeat-use).
Use the adjacent `agent-guide.md`, `docs/` and versioned CLI schema as
technical references. Review source scripts, fonts and other assets first.
Keep untrusted code, URLs, credentials and private data out of the preview.
The adapter restricts CLI flags and uses a separate analytics-off profile.
It is not a security sandbox or a guarantee against version checks.

- Give the artboard a default state machine, a view model, a default
  instance and initial values. Prefer stable named properties over new
  legacy inputs. Keep time and layout in the asset where appropriate.
- For nested art, check the parent's data context and the child machine
  binding separately. A contained leaf can fit the viewport while showing
  only the child's initial pose. Inspect the final pixels and label after
  changing an input. Test a real narrow viewport, not a rescaled image.
- Route reduced motion to a steady equivalent. Preserve text or another
  independent cue for every meaningful state. In the actual host, avoid
  duplicate announcements and keep actions available if the asset fails.

## Exercise the project

PowerShell from a disposable output directory. Set `$project` to the local
folder. Use relative paths or full drive paths such as `C:\Shots\Local Scene`
for the project and files. Reject URLs, UNC shares and drive-relative paths.
Replace the illustrative `phase` and `reduced` paths with the actual
view-model properties. Give each capture fresh output paths.

```powershell
$tool = Join-Path $HOME '.agents\skills\design-with-ai\scripts\local-design.mjs'
node $tool status rive
node $tool rive $project --verify --format=json
node $tool rive $project --data=phase=1 --advance=2 --data=phase=2 --advance=10 --viewport=640x216 "--screenshot=$PWD\live.png" "--semantics=$PWD\live.json" "--data-dump=$PWD\state.json"
node $tool rive $project --data=phase=2 --data=reduced=true --advance=10 --viewport=320x108 "--screenshot=$PWD\still.png"
```

Check each exit code. Use `--test` separately for reviewed project tests.
Verify the expected bound values, semantic label, visibility and distinct
states. Compare multiple times at the same viewport for normal and reduced
motion. Reverse during a change and confirm the last input wins. Apply
[motion review](motion-build.md#7-verify-the-actual-motion) in the actual
product when a product integration was requested. Report CLI-only coverage
separately from React, keyboard, screen reader and device results.

Local verification does not produce a signed web asset. Keep login,
publishing, push, cloud generation and editor synchronization outside
this route. Check current [terms](https://rive.app/docs/legal/terms-of-service)
and [signing and allowances](https://rive.app/docs/cli/monthly-allowance)
before any separately authorized delivery. If no eligible artifact exists,
hand off the editable project and captures and name what remains blocked.

## React host

Use an already cleared compiled file. The Windows test used the [local
component study](component-catalog.md), React 19 and @rive-app/react-webgl2
4.45.0. Configure this only in an isolated host or through the project's
existing app-wide loader policy, before creating any Rive instances.

```js
import { RuntimeLoader } from '@rive-app/react-webgl2'
import wasm from '@rive-app/webgl2/rive.wasm?url'
RuntimeLoader.setWasmUrl(wasm)
RuntimeLoader.setWasmFallbackUrl(null)
RuntimeLoader.setScriptFetch(false)
RuntimeLoader.setCloud(null)
```

Match the WASM to the locked runtime. Use a same-origin file, disable
enableRiveAssetCDN and automaticallyHandleEvents in useRive, and inspect
all requests. Keep links and actions in React. Drive the matching view model,
or use useStateMachineInput for a confirmed legacy input. Verify the default
frame before binding and the actual pixels after a change and reset.
Render a usable status and native controls outside decorative canvas content.
Use Motion's useReducedMotion to choose a static equivalent before mounting.
Test missing assets and keyboard operation with the same controls. This
runtime test does not sign a file or verify assistive technology output.
