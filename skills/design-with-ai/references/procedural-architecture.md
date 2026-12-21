# Procedural architecture with Lived-in Houses

Use a seeded house generator when the scene needs a coherent room program, plausible entrances, and repeatable variants. Model the intended use before selecting a seed. A tavern should offer space to enter, reach a table, and read the stair and forge as distinct destinations. A garden house should make the transition from path to porch to room legible at pedestrian height.

## Generate a matching scene and layout

Use the [reviewed source commit](https://github.com/bandurchencko/lived-in-houses/tree/4405ff040247d1e7469b783d756f52aceb501fca). Supply its extracted directory to `scripts/export-lived-house.py`. The [v0.3.4 tag](https://github.com/bandurchencko/lived-in-houses/tree/v0.3.4) resolves to a different commit. The seven imported generator modules and all twelve output files were byte-identical across those commits in the Windows study.

Run from the skill root with NumPy 2.5.3, Trimesh 4.12.2 and Pillow 12.3.0 available to Python. Generation runs offline after dependencies and source are present.

```sh
python -B scripts/export-lived-house.py --source /path/to/reviewed/source --out evidence tavern 13 7 42
python -B scripts/export-lived-house.py --source /path/to/reviewed/source --out evidence garden 1818 1307 2020
```

The exporter writes `<family>-<seed>.glb` and `<family>-<seed>.layout.json` together. Keep the matching pair. The layout carries the original passport, plan, reflected detail stream, layout checks and exporter triangle summary. A failed layout check prevents that seed from being exported. The tavern family also accepts `--composition galereya`, `pristrojka`, `ugol`, or `naves`. A fixed override changes the asset associated with that seed, so use a separate output directory for variants.

## Review and hand off

- Review an exterior from the actual arrival direction, then step up to an eye-height entrance view. Check the porch rise, clear passage, room sightline, and furniture at human scale. Check how stairs, benches, and tables meet adjacent surfaces. Read the house's use from its layout and contents.
- Keep meters and the original glTF transforms when transferring the asset. The generator's `(u,v,w)` becomes GLB `(x,y,z) = (u,w,v)`. Details are already reflected. Much of the plan remains in its unreflected frame, so check the specific field before applying a reflection.
- Load the exact exported GLB in the destination renderer. Compute vertex normals for meshes that lack them if the renderer needs them for lighting and shadows. The export uses palette materials. Author closer-view finish, practical lighting, and texture treatment in the destination if the scene requires them.
- Use the layout's reachability, dimensions and sightline checks for generation feedback. Exercise traversal independently on collision proxies with the target agent dimensions. See [Navigation and crowds](navigation-and-crowds.md).

Six exports loaded in Three.js on Windows, with 8–16 generator checks and 18,252–19,900 triangles each. Chrome review covered exterior and entrance-interior views of tavern 13 and garden 1818. The evidence covers rendered static meshes, first entry routes, and one crowd scenario. Engine import, player physics, upstairs routes, and gameplay remain outside that evidence.

Upstream runtime and license are documented in the [Lived-in Houses repository](https://github.com/bandurchencko/lived-in-houses/tree/4405ff040247d1e7469b783d756f52aceb501fca). The checked path runs only the local generator and GLB exporter.

## Provisioned Windows runtime

The optional project under `$HOME/AppData/Local/AgentHub/design-tools/field/world` contains the pinned source in houses, Trimesh in python, and the navigation dependencies. Use a disposable shell there with `$env:PYTHONPATH = (Resolve-Path python).Path` and substitute houses for the source path above. Importing the generator executes Python. Review the source before use. Compare script versions with the active skill, use fresh destinations and retain complete pairs only.
