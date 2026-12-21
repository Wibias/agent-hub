# Navigation and crowds on generated houses

Bake navigation from traversable surfaces and relevant obstructions. Keep the collision input tied to the same seed and coordinate system as the visible GLB. A route search can return a useful partial result when the intended destination is unreachable.

## Build from the layout

The Windows study uses [navcat 0.4.1](https://www.npmjs.com/package/navcat/v/0.4.1), its [mathcat 0.0.12 dependency](https://www.npmjs.com/package/mathcat/v/0.0.12), and [Three.js 0.187.0](https://www.npmjs.com/package/three/v/0.187.0). Resolve these packages from a local dependency directory accessible to the skill scripts.

`scripts/house-navigation.mjs` takes the layout emitted by [the house exporter](procedural-architecture.md). It cuts the wall boxes around their actual door and window openings, keeps structural and furniture boxes, adds selected cylindrical furniture and tree trunks, and builds a ground plane from the lot dimensions. Detail data supplies the reflected positions. The front-door query anchor alone reflects the relevant plan field using the passport's slot width and orientation.

```js
import { approach, buildHouseNavMesh, collisionProxies, route } from './scripts/house-navigation.mjs';

const { start, end } = approach(layout);
const open = route(buildHouseNavMesh(collisionProxies(layout)), start, end);
const closed = route(
  buildHouseNavMesh(collisionProxies(layout, { closeFront: true })), start, end,
);
```

The boxes returned by `collisionProxies` keep their generator bounds in `[u0, u1, v0, v1, w0, w1]` order, including the door blocker. During mesh construction, `boxMesh` maps these bounds to GLB world axes `(x, y, z) = (u, w, v)`. Cylinder centers already use world axes. Use `buildHouseNavMesh` on the returned proxies directly to avoid swapping axes twice.

The study uses a 0.18 m radius, 1.65 m clearance height, 0.30 m maximum climb, 38° slope threshold, and a 0.075 m horizontal by 0.025 m vertical voxel grid. The climb suits these generated porch steps. Recheck intended steps, window sills, low overheads, and door widths when changing these values. Inspect an overlay near choke points before treating the proxies as production collision.

## Verify the route and occupancy

1. Query the actual exterior and interior anchors with tight projection extents. Require the complete-path flag, an end point near the intended target, and a crossing within the authored door opening. Check that the end is on the raised floor.
2. Add a solid door proxy across the same opening and rebuild for the closed state. Keep both query endpoints on their respective walkable surfaces. When an alternate route exists, check that it bypasses the closed portal. The six test seeds returned partial routes before the door. A target far above the mesh was rejected by the same query helper.
3. Drive crowd agents at a fixed timestep with distinct destinations and active avoidance. Log doorway crossings, neighbor encounters, minimum planar center separation, and final distance to the intended targets. Test loading and operation separately in the receiving runtime.

From the skill root, run `node --test tests/verify-house-world.mjs` with the six matching exports under `evidence/`. The `WORLD_ARTIFACTS` environment variable can point at an alternate directory. The crowd case uses garden 1818 and thirty updates per second for sixty simulated seconds. All ten agents encountered neighbors, crossed inside the door margins, and ended within 0.173 m of their individual targets. The minimum measured center separation was 0.3605 m for two 0.18 m discs. These figures describe just that test arrangement.

The proxies omit roofs, most beams, door leaves and decorative geometry. The closed-door test uses a rebuilt solo mesh with a solid opening blocker. Production door animation must synchronize visible leaf state, physics and routing. A path test does not certify collider contact, render-mesh clearance, multiplayer or crowd performance under load.

The navmesh and crowd APIs are documented by [navcat](https://navcat.dev/docs/). The Three.js adapter uses world-space triangle extraction through [navcat/three](https://navcat.dev/docs/modules/navcat_three.html).

For a playable controller, a removable load and a single parcel owner see [gameplay orchestration](gameplay-orchestration.md).
