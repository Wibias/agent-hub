# Tilesets and levels

Start with the traversal contract. Sketch spawn, destination, traversable
routes, blocked edges, turns and the narrowest passage. Distinguish cell size
in pixels from map dimensions in cells. A 32×32 map of 32 px squares occupies
1024×1024 world pixels at unit scale.

## Build and round-trip

- Reuse the [actor palette](pixel-art.md). Draw ground, path, barrier and a
  quiet ground variant in a separate indexed document. For a one-row atlas
  of four 32 px tiles, draw_grid across 128×32 and export_png. Give blocking
  tiles a distinct silhouette. Keep decoration clear of walkable boundaries.
- Repeat each tile in a 3×3 patch and inspect corners, long runs, mixed
  neighbors and transitions. Compare opposite edges for strict repeat tiles.
  Resolve seam warnings on the sliced cells. Inspect the camera in motion
  for texture bleed and unexpected gaps. For connected terrain enumerate the
  supported neighbor masks, including missing diagonals and concave corners.
- Keep an editable Tiled source. For the simple profile below use a finite
  orthogonal map with one tile layer at the origin and one embedded
  tightly packed atlas. Use a boolean solid tile property. Resolve local
  IDs by subtracting firstgid from each occupied global ID. Zero is empty. Skip it before subtracting firstgid and define the gameplay policy for gaps. The validator requires occupied walkable and blocked cells, so empty cells alone cannot supply either.
  Flipped IDs, chunks, offsets, external tilesets and object layers require
  an importer and tests covering those features.
- From the map directory with Tiled 1.12.2 on PATH, export to a separate file.
  Verify exit status, tiledversion, image path relative to the exported map,
  IDs, dimensions, collision properties and layer data after reopening.

    tiled --export-map source.tmj world.tmj
    node <skill>/scripts/sprite-assets.mjs pip.png pip.json 4 6 terrain.png world.tmj

Replace <skill> with the skill directory. Keep both PNGs beside their metadata.
The optional pair checks matching embedded palettes, atlas dimensions, GID
range, layer length and the presence of blocked and walkable cells. Verify
tile and map sizes against the brief. A count cannot establish reachability.

## Exercise the exported map

Load the exported TMJ and referenced PNGs in the target runtime. In Godot 4.8
a small adapter can slice Sprite2D with nearest sampling, build StaticBody2D
shapes from solid cells and move a CharacterBody2D with a foot collider via
move_and_slide in physics ticks. For a production TileMapLayer, exercise the
actual importer, transformations and physics layers used by the game.

Drive isolated input actions through the controller. Check spawn, free travel
in each direction, animation row and phase, approach to a known wall, contact
normal, sustained pressure without penetration, then release and move away.
For a wall at x=576 and half-width 8, expect the body center near x=568,
allowing for the physics margin. Include relevant corner, boundary and goal
paths for the shipped level. Save positions, contact ticks, failures, version,
exit code and rendered views. Check both headless and graphical runs for
errors and a terminal success record. Report simulated input and any untested
paths. A raster export alone cannot verify collisions.

[Tiled allows commercial game use](https://discourse.mapeditor.org/t/tiled-licence-question/453).
Review redistribution terms separately if bundling tools. Include applicable
[Godot notices](https://godotengine.org/license/) when distributing the engine.
Track art and third-party rights independently.
