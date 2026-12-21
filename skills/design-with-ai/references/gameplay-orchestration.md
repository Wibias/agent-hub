# A playable house entrance

For a ledge above the mover’s step limit use [character traversal](character-traversal.md). Transform static boxes into the launch frame first. Keep routine collisions authoritative outside the accepted action. Recheck occupancy before playback and resume at the verified support.

For a skinned visual follower, map accepted travel to [gait and gesture](animation-blending.md). Keep the collision body authoritative and resolve grip after posing.

Use this fixed-step example when a player, NPC decisions, navigation and collisions must agree on one door and one parcel. Start with the matching Garden 1818 GLB and layout from [procedural architecture](procedural-architecture.md). Keep [house navigation](navigation-and-crowds.md) next to the adapter. The example uses its axes, proxy shapes and entrance anchors.

## Run locally

Resolve the following exact npm packages from an isolated project containing the scripts. Use the same versions for replay.

- MIT runtime packages include [XState 5.33.5](https://www.npmjs.com/package/xstate/v/5.33.5), [Mistreevous 4.3.1](https://www.npmjs.com/package/mistreevous/v/4.3.1), [navcat 0.4.1](https://www.npmjs.com/package/navcat/v/0.4.1), [mathcat 0.0.12](https://www.npmjs.com/package/mathcat/v/0.0.12) and [Three.js 0.187.0](https://www.npmjs.com/package/three/v/0.187.0).
- [Rapier deterministic compat 0.21.0](https://www.npmjs.com/package/@dimforge/rapier3d-deterministic-compat/v/0.21.0) is Apache-2.0. Await WASM initialization before driving input.
- The optional browser check used [Playwright Core 1.66.1](https://www.npmjs.com/package/playwright-core/v/1.66.1) (Apache-2.0), [Threejs DevTools MCP 0.5.0](https://www.npmjs.com/package/threejs-devtools-mcp/v/0.5.0) and [esbuild 0.27.3](https://www.npmjs.com/package/esbuild/v/0.27.3) (both MIT). Local assets came from [Lived-in Houses](https://github.com/bandurchencko/lived-in-houses/tree/4405ff040247d1e7469b783d756f52aceb501fca) (MIT) and the [KinemIQ v1.0 GLB pack](https://github.com/Kinemiq/free-game-animations/releases/tag/v1.0) (Quaternius mannequin, idle and forward walk, CC0). Preserve applicable notices when redistributing.

Place `garden-1818.layout.json` in `evidence/` or set `WORLD_ARTIFACTS` to its directory. Run `node --test tests/verify-gameplay-world.mjs` from the skill root.

```js
import { createGameplayWorld, tickRate } from './scripts/gameplay-world.mjs';

const world = await createGameplayWorld(layout, { obstructed: true });
try {
  for (const input of recordedTicks) {
    const frame = world.step(input);
    render(frame, 1 / tickRate);
  }
} finally {
  world.dispose();
}
```

Record one input per 30 Hz tick. Supply axes `x` and `z` in [-1, 1] and boolean pulses `open`, `give`, `clear`. XState owns door phase, poses and parcel owner. Mistreevous selects intent in order of delivery, exterior meeting, diversion, guard duty and waiting. Only complete navcat paths drive NPCs. Rapier moves four 0.18 m radius, 1.65 m tall cylinders with a 0.30 m maximum step. Drive the visible roots from their resulting poses and strip forward root motion from the walk clip.

Keep the throat blocked during the 30 opening ticks. If a load remains, the courier approaches outside and the other two divert. Give once within 0.92 m horizontally and 0.25 m vertically, at least half a metre outside the facade. Reparent one prop on owner change. Clear the load to let the courier enter. Use `obstructed: false` for direct player entry.

## Verify the receiving scene

Use a fresh Playwright context for a trusted local page. The optional helper calls `attachDevtools(context, { connect: false })` before navigation and `threeCall` on named objects without opening an MCP socket.

```js
import { inspectGameplay } from './tests/inspect-gameplay.mjs';
const inspect = await inspectGameplay(context);
const page = await context.newPage();
await page.goto(localURL);
const objects = await inspect(page, ['player', 'courier', 'Shutter', 'Load', 'Parcel']);
```

Compare world positions, the single parcel and its owner before and after transfer. Check the actual frames too. The local visibility flag alone cannot establish screen visibility.

Windows 11 x64 build 26300, Node 24.22.1 and Chrome 159.0.8154.113 produced two identical 260-tick state histories. Minimum planar separation was 0.756 m. The player stopped at z 3.550 m closed and 3.750 m obstructed, then reached 4.819 m in the clear-entry trial. The courier reached 4.847 m after the exchange. These measurements cover one seed and input sequence. The shutter uses a conservative travel blocker and a predefined removable load. Recheck other layouts, moving obstacles, hand contact, full mesh clearance, crowd contention and replay across builds separately.

## Optional MCP transport

The Playwright helper is sufficient for direct inspection. The Windows study
also exercised the package's stdio server with a real loopback page, 69
advertised tools and an `object_details` query on Parcel. No permanent server
or browser profile is required. Version 0.5.0 starts an HTTP/WebSocket proxy
even over stdio. Its default listener does not constrain the host. Require
loopback-only binding, a private trusted page, explicit local dev target and
an isolated browser. Otherwise use the socket-free helper above. Avoid remote
URLs and public debugging ports. Scripts and scene tools can change a running
page. Inspect changes separately before adopting them in source.
