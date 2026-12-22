"""Run inside a fresh background Blender process."""
import json
import os
from pathlib import Path
import sys
import bpy

folder = Path(sys.argv[sys.argv.index("--") + 1])
job = json.loads((folder / "edit.json").read_text(encoding="utf8"))
bpy.context.preferences.filepaths.file_preview_type = "NONE"
scene = bpy.context.scene
render = scene.render
render.resolution_x, render.resolution_y = job["size"]
render.resolution_percentage = 100
render.fps = job["fps"]
render.fps_base = 1
render.use_sequencer = True
scene.view_settings.view_transform = "Standard"
render.image_settings.file_format = "PNG"
render.image_settings.color_mode = "RGB"
render.filepath = "//frames/frame_"
strips = scene.sequence_editor_create().strips
cursor = 1
for name, path, length in job["shots"]:
    strip = strips.new_movie(name, path, 1, cursor)
    if strip.content_duration != length:
        raise ValueError(f"VSE duration mismatch for {name}")
    if Path(path).drive == folder.drive:
        strip.filepath = "//" + os.path.relpath(path, folder)
    fade = job.get("dip", 0)
    if fade:
        strip.blend_type = "ALPHA_OVER"
        for frame, opacity in [(cursor, 0), (cursor+fade-1, 1),
                               (cursor+length-fade, 1), (cursor+length-1, 0)]:
            strip.blend_alpha = opacity
            strip.keyframe_insert(data_path="blend_alpha", frame=frame)
    scene.timeline_markers.new(name, frame=cursor)
    cursor += length
scene.frame_start = 1
scene.frame_end = cursor - 1
audio = strips.new_sound("Normalized mix", str(folder / "mix.wav"), 2, 1)
audio.sound.filepath = "//mix.wav"
area = max(bpy.context.screen.areas, key=lambda a: a.width * a.height)
area.type = "SEQUENCE_EDITOR"
area.spaces.active.view_type = "SEQUENCER_PREVIEW"
project = str(folder / "edit.blend")
bpy.ops.wm.save_as_mainfile(filepath=project, relative_remap=False)
bpy.ops.wm.open_mainfile(filepath=project, load_ui=False)
saved = bpy.context.scene.sequence_editor.strips
movies = sorted((s for s in saved if s.type == "MOVIE"), key=lambda s: s.left_handle)
cursor = 1
for strip, (name, path, length) in zip(movies, job["shots"], strict=True):
    if (strip.left_handle != cursor or strip.right_handle != cursor + length
            or not Path(bpy.path.abspath(strip.filepath)).samefile(path)):
        raise ValueError(f"Saved strip mismatch for {name}")
    cursor += length
sound, = [s for s in saved if s.type == "SOUND"]
if sound.left_handle != 1 or not Path(bpy.path.abspath(sound.sound.filepath)).samefile(folder / "mix.wav"):
    raise ValueError("Saved audio mismatch")
bpy.ops.render.render(animation=True)
