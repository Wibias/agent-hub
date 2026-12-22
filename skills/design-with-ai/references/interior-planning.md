# Furnish a walkable room

Use [parametric worlds](parametric-worlds.md) for the shell. Measure the actual inner floor from a consistent corner. Reserve the entire swept door area, an accessible aisle, and service space before optimizing furniture. Represent angled objects by conservative axis-aligned envelopes. Include chair pullback and any moving parts in their footprint.

In a private CPython 3.11 environment install `python -m pip install ortools==9.15.6755 shapely==2.2.0`. [OR-Tools](https://github.com/google/or-tools) uses Apache-2.0 and [Shapely](https://github.com/shapely/shapely) uses BSD-3-Clause with LGPL GEOS in the wheel. Keep protobuf dependencies isolated. Solve locally on CPU.

From the skill root, use integer centimetres in floor X,Z. Each clear rectangle is [x,z,width,depth]. Each near point attracts the minimum corner. The solver minimizes total Manhattan displacement. A five-second feasible result can be suboptimal. Report infeasibility or timeout and revisit constraints with the user before relaxing access.

```python
import runpy

planner = runpy.run_path("scripts/plan-interior.py")
spec = {"room": [800, 700], "clear": [[500, 0, 180, 700], [480, 600, 200, 100]],
        "items": {"table": {"size": [120, 90], "near": [240, 305]},
                  "chair": {"size": [66, 60], "near": [171, 320]}}}
positions = planner["plan"](spec)
planner["check"](spec, positions)
```

Check projected bounds after import. A centred Three mesh goes at ((x+w/2)/100, floorHeight, (z+d/2)/100) in metres after correcting its pivot. Shapely permits edge contact. Add all needed margins in the input. Convert the final solid proxies to [navigation boxes](navigation-and-crowds.md) in metres and test each intended route with navcat and a swept Rapier capsule. Verify a blocked control too. A rectangular packing alone cannot certify reachability.

## Optional furniture

Keep [AlltagJS](https://github.com/maxliebscher/AlltagJS/tree/9866b1f56572d27fef1ef18699b199734b22a22c) (MIT) in a separate trusted directory. Use `npm install --ignore-scripts --no-audit --no-fund three@0.185.1 https://github.com/maxliebscher/AlltagJS/archive/9866b1f56572d27fef1ef18699b199734b22a22c.tar.gz`. Import planObject from alltagjs/plan and loadObject from alltagjs/lazy. Await `loadObject(planObject('foldingChair', {seed: 1981}), {lod: 'near'})`. Measure its group at the intended fold. Transfer a static GLB through GLTFExporter and remeasure in the receiving Three version. Use a browser for canvas textures. The Windows Node check used a Blob-to-ArrayBuffer FileReader adapter and omitted texture maps. It proved geometry only. Review asset rights separately and retain attribution.
