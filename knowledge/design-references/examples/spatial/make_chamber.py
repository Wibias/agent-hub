"""Produce an original signal-lantern workbench, not a product template."""
import math
from pathlib import Path
import sys
from shutil import copyfile

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from export_plane import export


def material(name, color, roughness=.5, metallic=0, glow=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    bs = m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = (*color, 1)
    bs.inputs["Roughness"].default_value = roughness
    bs.inputs["Metallic"].default_value = metallic
    bs.inputs["Emission Color"].default_value = (*color, 1)
    bs.inputs["Emission Strength"].default_value = glow
    return m


def finish(obj, name, m, radius=0):
    obj.name = name
    obj.data.materials.append(m)
    if radius:
        bevel = obj.modifiers.new("Edge catches", "BEVEL")
        bevel.width = radius
        bevel.segments = 3
        obj.modifiers.new("Surface normals", "WEIGHTED_NORMAL")
    return obj


def box(name, p, size, m, radius=0, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=p, rotation=rotation)
    obj = bpy.context.object
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, m, radius)


def cylinder(name, p, radius, length, m, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=radius, depth=length, location=p, rotation=rotation)
    return finish(bpy.context.object, name, m, .018)


def quad(name, pts, m):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(pts, [], [(0, 3, 2, 1)])
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return finish(obj, name, m)


def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()


def light(name, p, point, size, power, color):
    data = bpy.data.lights.new(name, "AREA")
    data.energy, data.shape, data.size, data.color = power, "DISK", size, color
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = p
    aim(obj, point)


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if len(args) != 1:
        raise SystemExit("Pass one output directory after --")
    out = Path(args[0]).resolve()
    source = Path(__file__).resolve().parent
    if out == source or source in out.parents:
        raise SystemExit("Render to a scratch directory outside the source example")
    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    basalt = material("Ink enamel", (.017,.038,.045), .34, .25)
    steel = material("Oxidized steel", (.055,.15,.17), .32, .62)
    brass = material("Burnished bronze", (.31,.17,.07), .32, .65)
    plum = material("Purple slate", (.10,.078,.13), .61)
    amber = material("Guide light / amber", (.98,.5,.13), .3, .15, 2)
    haze = material("Cold glass / sky", (.075,.27,.39), .38, .08, .5)
    screen = material("Opaque dark viewing glass", (.012,.026,.032), .36)

    box("Floor", (0, 0, -.19), (23, 24, .38), basalt, .04)
    for x in range(-7, 8):
        box("Floor expansion joint", (x * 1.65, 1, .003), (.032, 18, .008), steel)
    box("Rear wall", (0, 7, 3.5), (21, .5, 7), plum)
    box("Rear observation window", (-1, 6.69, 4.65), (11.8, .13, 2.95), haze, .03)
    for x in [-7, -4, -1, 2, 5]:
        box("Window mullion", (x, 6.55, 4.65), (.12, .28, 3.2), basalt, .03)
    for z in [3.15, 4.65, 6.15]:
        box("Window rail", (-1, 6.55, z), (12.1, .31, .12), basalt, .03)

    for y in [-4.6, -1.6, 1.4, 4.4]:
        box("Right railing upright", (5.5, y, .55), (.15, .16, 1.1), steel, .035)
    box("Right railing handrail", (5.5, -.1, 1.1), (.19, 9.3, .15), brass, .035)

    for x in [-4.5, -2.95]:
        box("Entry rail support", (x, -3.8, .37), (.14, .14, .74), steel, .034)
    box("Entry rail", (-3.72, -3.8, .74), (1.84, .17, .14), brass, .034)
    for x in [-4.5, 4.5]:
        box("Distance guide", (x, .9, .02), (.04, 13.4, .016), amber)
    for x in [-5.5, -4.7, 4.7, 5.5]:
        box("Rear cabinet", (x, 5.2, 1.2), (.89, .78, 2.4), steel, .07)
        box("Cabinet lamp", (x, 4.79, 1.95), (.31, .04, .035), amber, .01)

    for x in [-2.2, 2.2]:
        box("Console support", (x, .62, .83), (.66, 1.05, 1.65), steel, .08, (.16, 0, 0))
    tilt = math.radians(-18)
    z = 2.35
    box("Cast console body", (0, .13, z), (6.34, .36, 2.66), steel, .18, (tilt, 0, 0))
    box("Bronze bezel", (0, -.082, z + .08), (5.91, .095, 2.32), brass, .10, (tilt, 0, 0))
    def face(x, v):
        return (x, -.142 - math.sin(tilt)*v, z+.10+math.cos(tilt)*v)
    plane = quad("Signal glass", [face(-2.78,1.015), face(2.78,1.015), face(2.78,-1.015), face(-2.78,-1.015)], screen)

    cylinder("Beacon pedestal", (-5.4, 2.95, .85), .54, 1.7, basalt)
    cylinder("Beacon socket", (-5.4, 2.95, 1.69), .47, .24, brass)
    cylinder("Beacon core", (-5.4, 2.95, 2.01), .32, .47, amber)
    cylinder("Beacon roof", (-5.4, 2.95, 2.29), .47, .17, brass)
    for i in range(8):
        angle = math.tau*i/8
        cylinder("Beacon guard", (-5.4+.37*math.cos(angle),2.95+.37*math.sin(angle),2), .034, .58, brass)
    light("Beacon spill", (-5.4, 2.56, 2.17), (-2.4, 1.9, 0), 1.2, 95, (1,.41,.13))
    light("Warm key", (-3.2,-4.7,6.6), (0,.4,1.5), 4, 1350, (1,.67,.40))
    light("Cool side", (5.6,3.8,5.5), (0,0,1.1), 5, 1700, (.39,.67,1))
    light("Near bounce", (2.4,-5.7,3), (0,0,2.4), 3.8, 320, (.64,.81,1))

    bpy.ops.object.camera_add(location=(4.1,-11,5.55))
    camera = bpy.context.object
    camera.name = "Workbench"
    camera.data.lens = 39
    aim(camera, (0,.92,2.48))
    scene.camera = camera
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 760
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.quality = 85
    scene.render.filepath = str(out / "chamber.webp")
    scene.world = bpy.data.worlds.new("Dark blue ambient")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (.085,.13,.19,1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = .25
    export(scene, camera, plane, [0,1,2,3], out / "chamber.json")
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "chamber.blend"), compress=True)
    bpy.ops.render.render(write_still=True)
    for name in ("chamber.css", "demo.mjs", "projection.mjs"):
        copyfile(source / name, out / name)
    html = (source / "index.html").read_text(encoding="utf-8")
    (out / "index.html").write_text(html.replace("./chamber.svg", "./chamber.webp"), encoding="utf-8")


if __name__ == "__main__":
    main()
