"""Original 3D style frame: a tidal observatory's specimen reading station.

Build a .blend, then use the existing spatial camera study to look at it.
No downloaded geometry, fonts, textures, plug-ins or network access.
"""
import argparse
from math import cos, radians, sin, tau
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from profile_study import lathe, lamp


def material(name, color, roughness=.5, metallic=0, glow=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = roughness
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Emission Color"].default_value = (*color, 1)
    p.inputs["Emission Strength"].default_value = glow
    return m


def mineral_finish(mat, scale, strength, distance):
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale
    position = nodes.new("ShaderNodeTexCoord")
    links.new(position.outputs["Object"], noise.inputs["Vector"])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = distance
    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], nodes.get("Principled BSDF").inputs["Normal"])


def mount(obj, anchor, point, yaw=0):
    """Use the host's local mounting frame, not global offsets or its AABB."""
    obj.parent = anchor
    obj.location = point
    obj.rotation_euler.z = radians(yaw)
    return obj


def empty(name, anchor, point, yaw=0):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    return mount(obj, anchor, point, yaw)


def mesh(name, geometry, material_, anchor, point=(0, 0, 0)):
    vertices, faces = geometry
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material_)
    return mount(obj, anchor, point)


def solid(name, anchor, point, size, material_, edge=.012, yaw=0):
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj = bpy.context.object
    obj.name = name
    # Size actual mesh vertices so parenting does not introduce parent scale.
    for vertex in obj.data.vertices:
        for i in range(3):
            vertex.co[i] *= size[i]
    obj.data.materials.append(material_)
    bevel = obj.modifiers.new("Light-catching edges", "BEVEL")
    bevel.width, bevel.segments = edge, 3
    obj.modifiers.new("Face normals", "WEIGHTED_NORMAL")
    return mount(obj, anchor, point, yaw)


def label(name, text, point, size, mat, anchor, standing=False):
    data = bpy.data.curves.new(name, "FONT")
    data.body, data.size, data.extrude = text, size, .0003
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    data.materials.append(mat)
    mount(obj, anchor, point)
    if standing:
        obj.rotation_euler.x = tau / 4


def aimed(name, data, location, target):
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()
    return obj


def area(name, location, target, energy, color, size):
    d = bpy.data.lights.new(name, "AREA")
    d.energy, d.color, d.shape, d.size = energy, color, "DISK", size
    return aimed(name, d, location, target)


def camera(name, location, target, lens):
    d = bpy.data.cameras.new(name)
    d.lens = lens
    return aimed(name, d, location, target)


def build(direction):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.name = "Tide Archive"
    s.render.engine = "CYCLES"
    s.view_settings.view_transform = "AgX"
    s.cycles.samples, s.cycles.use_denoising = 24, True
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = 1260, 840, 100
    s.world = bpy.data.worlds.new("Coastal blue hour")
    s.world.use_nodes = True
    bg = s.world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (.20, .37, .52, 1)
    bg.inputs[1].default_value = .20

    focused = direction == "reading"
    dark = material("Deep sea vitreous enamel", (.020, .099, .109), .25, .26)
    brass = material("Silicon bronze", (.43, .22, .09), .31, .75)
    black = material("Recesses and gasket", (.015, .027, .032), .62)
    blue_face = material("Matte blued instrument dial", (.025, .049, .060), .89)
    ink = material("Carbon black print", (.004, .008, .010), .88)
    cement = material("Blue mineral render", (.058, .104, .122), .82)
    clay = material("Iron oxide pressed clay", (.255, .064, .033), .60)
    paper = material("Cream chart stock", (.81, .70, .47), .78)
    coral = material("Warm observation lamp", (.86, .40, .12), .42, 0, 2)
    brass_sheen = material("Silhouette accents", (.62, .32, .12), .33, .47)
    ceramic = material("Ivory cast reflector", (.77, .70, .53), .32)
    mineral_finish(cement, 54, .23, .017)
    mineral_finish(clay, 109, .18, .008)

    solid("Floor", None, (0, 0, -.10), (9, 8, .20), cement)
    # A real opening: jamb, apron, lintel and loose framing, no picture over a wall.
    solid("Window apron", None, (0, 2.67, .39), (8, .42, .78), cement)
    solid("Window lintel", None, (0, 2.67, 3.25), (8, .42, .98), cement)
    solid("Left masonry jamb", None, (-3, 2.67, 1.77), (2, .42, 1.98), cement)
    solid("Right masonry jamb", None, (2.49, 2.67, 1.77), (3.02, .42, 1.98), cement)
    solid("Left return", None, (-3.48, .55, 1.85), (.18, 4.3, 3.7), cement)
    solid("Ceiling return", None, (0, 1.13, 3.69), (8, 3.57, .15), cement)
    for x in [-1.97, -.55, .95]:
        solid("Glazing mullion", None, (x, 2.55, 1.77), (.068, .18, 1.97), black)
    for z in [.81, 1.22, 2.73]:
        solid("Glazing rail", None, (-.53, 2.55, z), (2.97, .18, .077), black)
    solid("Interior bronze sill", None, (-.53, 2.54, .80), (3.0, .66, .05), brass, .008)

    # Exterior pushed behind the opening: layered horizontal motifs against vertical ribs.
    sea = material("Sea blue", (.038, .18, .24), .55, 0, .48)
    sky = material("Overcast sea horizon", (.16, .37, .49), .6, 0, .8)
    foam = material("Breaking surf", (.30, .58, .62), .6, 0, .25)
    reef = material("Distant slate islands", (.074, .186, .222), .86, 0, .38)
    solid("Far sky plane", None, (0, 13, 4), (32, .06, 10), sky)
    solid("Sea surface", None, (0, 8, .84), (28, 12, .09), sea)
    for i, (x, y, w) in enumerate([(-2.2, 4.8, 5), (1.7, 5.7, 4),
                                    (-2, 6.7, 4.5), (1.3, 8.0, 4), (0, 10.6, 7)]):
        solid("Low surf band", None, (x, y, .890+i*.0002), (w, .037, .008), foam, .001, -4+i*2)
    mesh("Dark silhouette beyond the glass", (
        [(-10, 11.6, .86), (-10, 11.6, 1.84), (-6, 11.6, 1.7), (-5, 11.6, 1.27),
         (-3.9, 11.6, 1.20), (-2.4, 11.6, .92), (-2, 11.6, .86)],
        [(0, 6, 5, 4, 3, 2, 1)]), reef, None)
    for i in range(7):
        solid("Deep wall ribs", None, (1.38 + i * .29, 2.42, 1.64), (.075, .23, 3.26), cement)
    solid("Mounted station plaque", None, (1.63, 2.26, 2.04), (1.10, .09, .26), black)
    label("Station identification", "TIDAL / 05", (1.16, 2.212, 2.008), .14, paper, None, standing=True)
    solid("Foreground pier sill", None, (-3.10, -.45, .57), (.84, 4.98, 1.14), cement, .05)

    # Work face is the datum for all children. Each group can be repositioned
    # or rotated as a unit without detaching its fitted equipment.
    desk = empty("Reading station · mounting frame", None, (0, .26, .94), -9 if focused else 6)
    solid("Clay table cap", desk, (0, 0, -.044), (3.18, 1.37, .088), clay, .032)
    for x in [-.96, .96]:
        solid("Load bearing pier", desk, (x, .11, -.512), (.46, .92, .856), cement, .047)
        solid("Bronze mounting plate", desk, (x, .11, -.094), (.60, .98, .012), brass)
    stage = empty("Survey instrument · seated base", desk, (-.64, .19, 0), 0)
    body = mesh("Cast circular instrument ashore", lathe([
        (0, 0), (.42, 0), (.44, .016), (.44, .043), (.38, .071), (.34, .15), (0, .15)
    ]), dark, stage)
    for face in body.data.polygons:
        face.use_smooth = True
    body.modifiers.new("Preserve broad seated faces", "WEIGHTED_NORMAL")
    mesh("Bronze dial ring", lathe([(.28, .14), (.335, .14), (.335, .167), (.28, .167)]), brass, stage)
    mesh("Dial inset", lathe([(0, .139), (.28, .139), (.28, .153), (0, .153)]), blue_face, stage)
    for i in range(36):
        phi = i * tau / 36
        solid("Scale tick", stage, (.255*cos(phi), .255*sin(phi), .154),
              (.022 if i % 3 == 0 else .010, .007, .002), paper, .0006, i * 10)
    dial = empty("Adjustable indicator local pivot", stage, (0, 0, .154), -22 if focused else 115)
    solid("Reading needle", dial, (.092, 0, .008), (.24, .013, .013), brass_sheen, .003)
    mesh("Seat for indicator shaft", lathe([(0, 0), (.037, 0), (.035, .031), (0, .031)]), brass, dial)
    label("Reading scale unit", "TIDE", (-.084, -.14, .154), .064, paper, stage)
    label("Reading sample number", "05", (-.041, .093, .154), .047, paper, stage)
    # Bronze and clay are repeated selectively, not a material on every surface.
    ledger = empty("Chart holder · mounting frame", desk, (.61, -.08, 0), -7)
    solid("Recessed chart bed", ledger, (0, 0, .027), (1.04, .75, .054), dark)
    solid("Cream chart sheet", ledger, (0, 0, .057), (.87, .62, .006), paper, .001)
    label("Chart title", "WATER LEVEL / 05", (-.36, .20, .0602), .061, ink, ledger)
    for index, value in enumerate(("0", "1", "2")):
        y = -.16 + .115*index
        label("Metre mark", value, (-.355, y-.011, .0605), .031, ink, ledger)
        solid("Height grid", ledger, (.025, y, .0605), (.647, .003, .001), dark, .0002)
    for x, hour in [(-.30, "06"), (-.08, "09"), (.13, "12"), (.31, "15")]:
        label("Time mark", hour, (x, -.242, .0605), .035, ink, ledger)
    chart_points = [(-.30, -.102), (-.21, -.04), (-.12, .023), (-.02, .055),
                    (.076, .071), (.165, .043), (.26, -.006), (.35, -.056)]
    for (x1, y1), (x2, y2) in zip(chart_points, chart_points[1:]):
        yaw = Vector((x2-x1, y2-y1, 0)).to_track_quat("X", "Z").to_euler().z
        solid("Tidal line on paper", ledger, ((x1+x2)/2, (y1+y2)/2, .0617),
              (Vector((x2-x1, y2-y1)).length + .003, .008, .001), ink, .001, yaw*360/tau)
    solid("Chart retainer", ledger, (.41, 0, .081), (.047, .62, .041), brass)
    lamp_mount = empty("Lamp assembly · base plane", desk, (1.17, .42, 0), 163)
    colors = {"enamel": dark, "brass": brass, "dark": black, "ivory": ceramic}
    for name, material_key, vertices, faces in lamp(True):
        obj = mesh(name, (vertices, faces), coral if name == "Opal light diffuser" else colors[material_key], lamp_mount)
        for polygon in obj.data.polygons:
            polygon.use_smooth = len(polygon.vertices) == 4

    bpy.context.view_layer.update()
    lamp_at = lamp_mount.matrix_world @ Vector((.10, 0, .389))
    chart_at = ledger.matrix_world @ Vector((.13, .015, .055))
    lamp_light = area("Light from the fitted head", lamp_at, chart_at, 22 if focused else 10, (1, .61, .32), .21)
    # Keep the authored light aimed relative to the lamp when its parent is moved.
    light_basis = lamp_light.matrix_basis.copy()
    lamp_light.parent = lamp_mount
    lamp_light.matrix_parent_inverse = lamp_mount.matrix_world.inverted()
    lamp_light.matrix_basis = light_basis
    area("Cool sky from above the opening", (-.78, 2.2, 2.5), (.08, -.2, .74), 370 if focused else 550, (.39, .68, 1), 2)
    area("Warm bounce from the occupied side", (2.0, -1.9, 3.3), (.25, .11, .83), 400 if focused else 95, (1, .72, .46), 3.1)
    area("Subtle opposite fill", (-2.4, -1.0, 2.4), (-.8, .1, .91), 86, (.59, .84, 1), 2.4)
    s.camera = camera("Room", (3.28, -5.38, 2.44), (-.19, .62, 1.34), 45)
    camera("Working view", (1.02, -3.76, 2.93), (.03, .15, .95), 43)
    return s


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path, help="New .blend path in a scratch directory")
    parser.add_argument("--direction", choices=["reading", "lookout"], default="reading")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    out = args.out.resolve()
    if out.suffix.lower() != ".blend" or out.exists():
        parser.error("Choose a new .blend output path")
    out.parent.mkdir(parents=True, exist_ok=True)
    build(args.direction)
    bpy.ops.wm.save_as_mainfile(filepath=str(out))


if __name__ == "__main__":
    main()
