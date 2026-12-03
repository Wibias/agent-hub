# Trusted DWA observer: open the original scene, never execute a recipe.
import bpy, json, hashlib
from pathlib import Path
source = Path(bpy.data.filepath)
with source.open("rb") as f:
    digest = hashlib.file_digest(f, "sha256").hexdigest()
objects = []
for scene in bpy.data.scenes:
    for obj in scene.objects:
        objects.append({"scene": scene.name, "name": obj.name, "type": obj.type})
print("DWA_SOURCE_OBSERVATION=" + json.dumps({
    "sha256": digest,
    "scenes": [s.name for s in bpy.data.scenes],
    "objects": objects,
    "linkedLibraries": [lib.name for lib in bpy.data.libraries],
}, ensure_ascii=True, separators=(",", ":")))
