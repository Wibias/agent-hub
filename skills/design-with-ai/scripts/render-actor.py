import bpy as b
from pathlib import Path
from math import radians
scene = b.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 6
scene.render.resolution_x = scene.render.resolution_y = 480
scene.render.resolution_percentage = 100
scene.world = b.data.worlds.new("Dusk")
scene.world.color = (.09,.115,.2)
b.ops.object.camera_add(location=(0,-6,1.25),rotation=(radians(90),0,0))
scene.camera = b.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 3
for x, power in [(-3,500),(4,280)]:
    b.ops.object.light_add(type='AREA', location=(x,-4,5))
    light = b.context.object
    light.data.energy = power
    light.data.shape = 'DISK'
    light.data.size = 4
    light.rotation_euler = (-light.location).to_track_quat('-Z','Y').to_euler()
for frame in (1,13,25):
    scene.frame_set(frame)
    scene.render.filepath = str(Path.cwd() / f"source-{frame}.png")
    b.ops.render.render(write_still=True)
