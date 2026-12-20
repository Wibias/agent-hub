# Interactive Godot scenes

Use an existing Godot project or an explicitly selected new game surface.
Keep React UI in its host. For a finished film use video-production.
[Godot](https://godotengine.org/download/windows/) and
[Godot Editor MCP](https://pypi.org/project/godot-editor-mcp/) use MIT.
Verify export template, plugin and asset rights separately.

1. Bind the exact project.godot, scene and engine version. Inspect tool scripts,
   imports, extensions and autoloads before opening a trusted copy. They can
   execute code. Prefer the [CLI](https://docs.godotengine.org/en/stable/tutorials/editor/command_line_tutorial.html)
   for scripted work. Run `godot --headless --path <project> --import` and
   check diagnostics. Use an actual display renderer for visual checks.
2. For live editing with setup authority, install `pip install godot-editor-mcp`
   in an isolated environment. Extract the matching release addon into the
   project and enable Godot Editor MCP in Project Settings → Plugins. Launch
   that environment's godot-editor-mcp over stdio. Keep the WebSocket bridge
   on loopback with only the intended editor connected. No global client edit.
3. Require godot_health_check to report a connected bridge and compatible
   engine and addon. Compare godot_inspection_get_project_info and the active
   scene with the authorized absolute root and scene. Stop on mismatch.
   Query the live schema. For authorized changes enable only the needed
   toolset (scene_edit for node changes), preview with dry_run when supported,
   apply once and read the tree back. Prove persistence by saving and reopening
   the intended scene. For a reversible test undo the marker and check removal.
4. Keep gameplay in reusable scenes. Use an explicit collision shape, physics
   ticks for movement and a camera that preserves the action. Exercise input,
   contact, stop and reset in play mode. Check actual positions and collision
   flags against the visible result. Editor connectivity alone proves none
   of these. Keep programmatic simulations distinct from human input checks.
