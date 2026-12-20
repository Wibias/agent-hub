# Optional Unity project

Only for an existing Unity target or an explicit Unity choice. Keep web
projects in their current stack. Confirm [tier eligibility](https://unity.com/legal/editor-terms-of-service/software),
activation, asset rights and package licenses with the owner. Never accept
terms, sign in, enable an AI trial or upgrade a project on their behalf.
[Unity Skills](https://github.com/Unity-Technologies/skills) are governed by
the Unity Companion License for Unity-dependent projects. Inspect the
relevant workflow without importing the entire skills registry.

Use the [official CLI](https://docs.unity.com/en-us/unity-cli/use-unity-cli)
(Windows setup with permission: `winget install Unity.CLI`). Review
[telemetry controls](https://docs.unity.com/en-us/unity-cli/data-collection-privacy-controls/turn-off-data-collection)
before launch. CLI privacy settings do not cover the Hub, Editor or packages.
Treat C# editor hooks, downloaded assets and package scripts as executable.

1. Check `unity editors --installed --json`, ProjectSettings/ProjectVersion.txt
   and Packages/manifest.json. Require the exact trusted project and a matching
   activated Editor. Never silently migrate or install another Editor.
2. Use the project's Pipeline package. Only with package-change authority,
   run `unity pipeline install` in the project per the
   [official setup](https://docs.unity.com/en-us/unity-cli/replace-mcp-server-unity-cli).
   Keep the server local. Start `unity mcp --project-path <absolute-project>`
   over stdio for this session. Verify the responding editor and active scene.
   A status-only response without a reachable Pipeline blocks editor work.
3. In a disposable scene, inspect the hierarchy, apply a reversible change,
   wait through compilation, read it back and exercise the intended play-mode
   input and visible state. Stop Play mode and verify intended persistence.
   Check the Console and restore the probe. For a film hand the saved scene,
   camera and timing to video-production.
