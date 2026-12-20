# Pixel art and sprite animation

Use when the deliverable depends on individual pixels, a shared palette or
aligned animation frames. Agree on the target display scale, direction order,
cell size, pivot, timing and engine before drawing. Keep the editable grids,
palette and packing recipe alongside the exports. Record original authorship
or the source and commercial permissions for every borrowed element.

## Local indexed workflow

A tested Windows route uses Node 24.22 and the MIT package
[@davidkim9/pixel-art-mcp](https://www.npmjs.com/package/@davidkim9/pixel-art-mcp)
pinned to 0.2.0 in a scratch project. Start its local dist/index.js with
Node over MCP stdio, passing --root and --output-dir for the authorized lab.
No hosted model, API key or global registration is required. Record package
lock, server banner and tools/list separately. This package reported 0.1.0
in its banner. Confirm the methods and arguments against the live schema.
If unavailable, retain the grids and mark MCP execution unverified.

1. Choose a readable silhouette and a small set of value ramps. Test one
   contact pose against the busiest and quietest ground at actual scale.
   Give the actor a distinguishing feature visible from behind. Check that
   facing, carried items and directional lighting survive any mirroring.
2. Call load_palette once with ordered hex colors. Index zero is transparent.
   Reuse paletteId for character and terrain. Use create_document and
   draw_grid with an explicit symbol legend. An underscore clears a pixel,
   a period leaves its old value. Author each pose on the same canvas.
3. For a four-way six-phase walk, draw frame zero, then add_frame for each
   remaining pose. One example uses down, left, up, right in row order,
   six 100 ms phases per row and a fixed (16,16) center in a 32×32 cell.
   Balance opposite arm and foot swings. Check planted feet against travel
   speed, passing poses, bob, silhouette breaks and the last-to-first seam.
   Keep the foot collision offset separate from the art pivot.
4. Use export_spritesheet with grid layout, six columns, zero padding and
   zero extrusion for a tightly sliced 192×128 sheet. Keep both PNG and JSON.
   For filtered sampling use suitable gutters and update the importer and
   checks together. Inspect the contact sheet enlarged with nearest sampling
   and play each loop at native size over real terrain.

## Mechanical handoff

From the skill directory on Node 24.22, substitute the actual file paths.

    node scripts/sprite-assets.mjs pip.png pip.json 4 6
    node --test tests/sprite-assets.test.mjs

The arguments give expected rows and columns. Compare reported cell dimensions
and unique frame count with the brief. Investigate duplicate poses and document
intentional holds. The read-only checker expects the MCP writer's unfiltered,
8-bit indexed PNG with PLTE, transparent zero, no extra chunks and at most
16,777,216 pixels. It checks CRCs, indices, geometry, nonempty cutouts,
positive durations and stable integer pivots. Other PNG encodings need their
own decoder. Pixel uniqueness cannot establish facing, gait or visual quality.
Carry the same files into [level verification](tilesets-and-levels.md).
