"""Run only in a fresh background Blender process in a disposable output folder."""
import sys
import bpy as b
from pathlib import Path

assert b.app.background
b.ops.wm.read_factory_settings(use_empty=True)
scene = b.context.scene
scene.render.fps = 24
scene.frame_end = 25
parts = []
walk = "--walk" in sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else False
shoes = []


def paint(name, rgb):
    m = b.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    m.roughness = .45
    m.use_nodes = True
    shader = m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Roughness"].default_value = .45
    return m


jade = paint("Jade", (.04, .52, .43))
ink = paint("Ink", (.01, .022, .05))
gold = paint("Honey", (1, .41, .04))
white = paint("Pearl", (.96, .92, .8))


def textile(material):
    tree = material.node_tree
    shader = tree.nodes.get("Principled BSDF")
    for normal in (False, True):
        image = b.data.images.new("Weave" if normal else "Check", width=64, height=64)
        if normal:
            image.colorspace_settings.name = 'Non-Color'
        pixels = []
        for i in range(4096):
            alt = (i // 8 + i // 512) % 2
            color = (.46 + .08 * alt, .5, 1) if normal else (.08, .53 + .22 * alt, .55)
            pixels.extend((*color, 1))
        image.pixels[:] = pixels
        image.pack()
        tex = tree.nodes.new("ShaderNodeTexImage")
        tex.image = image
        if normal:
            mapping = tree.nodes.new("ShaderNodeNormalMap")
            tree.links.new(tex.outputs["Color"], mapping.inputs["Color"])
            tree.links.new(mapping.outputs["Normal"], shader.inputs["Normal"])
        else:
            tree.links.new(tex.outputs["Color"], shader.inputs["Base Color"])


if walk:
    textile(jade)


def oval(pos, scale, material, bone="Crown"):
    b.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, location=pos)
    obj = b.context.object
    obj.scale = scale
    b.ops.object.transform_apply(location=True, rotation=True, scale=True)
    b.ops.object.shade_smooth()
    obj.data.materials.append(material)
    obj.vertex_groups.new(name=bone).add(list(range(len(obj.data.vertices))), 1, 'REPLACE')
    parts.append(obj)


oval((0, 0, .58), (.51, .42, .53), jade, "Base")
oval((0, -.33, .53), (.32, .12, .32), white, "Base")
oval((0, 0, 1.37), (.71, .51, .51), jade)
oval((0, -.34, 1.35), (.61, .22, .36), ink)
oval((0, -.56, 1.26), (.08, .045, .05), gold)
for side in [-1, 1]:
    foot = "Left" if side == -1 else "Right"
    oval((side*.31, -.12, .14), (.24, .33, .14), ink, foot if walk else "Base")
    if walk:
        shoes.append(parts.pop())
        shoes[-1].name = foot + "Shoe"
    oval((side*.5, 0, .63), (.15, .2, .28), gold, "Base")
    oval((side*.24, -.54, 1.4), (.083, .045, .122), white)
    oval((side*.42, 0, 1.85), (.16, .15, .27), gold)

b.ops.object.select_all(action='SELECT')
for shoe in shoes:
    shoe.select_set(False)
b.ops.object.join()
mesh = b.context.object
mesh.name = "Pod"
mesh.shape_key_add(name="Basis")
ears = mesh.shape_key_add(name="Perk")
for v in ears.data:
    v.co.z += max(0, v.co.z - 1.88)*1.5

b.ops.object.armature_add(enter_editmode=True)
rig = b.context.object
bones = rig.data.edit_bones
base = bones[0]
base.name = "Base"
head = bones.new("Crown")
head.head, head.tail, head.parent = (0, 0, 1), (0, 0, 2), base
for shoe in shoes:
    foot = bones.new(shoe.name[:-4])
    foot.head, foot.tail, foot.parent = (0, 0, 0), (0, 0, .3), base
b.ops.object.mode_set(mode='OBJECT')
for shoe in shoes:
    shoe.parent = rig
    shoe.modifiers.new("Bind", 'ARMATURE').object = rig
    foot = rig.pose.bones[shoe.name[:-4]]
    sign = 1 if shoe.name == "LeftShoe" else -1
    for frame, forward, lift in [(1, 0, 1), (7, 1, 0), (13, 0, -1), (19, -1, 0), (25, 0, 1)]:
        foot.location = (0, max(0, sign * lift) * .17, sign * forward * .23)
        foot.keyframe_insert("location", frame=frame)
mesh.parent = rig
mesh.modifiers.new("Bind", 'ARMATURE').object = rig
pose = rig.pose.bones["Crown"]
pose.rotation_mode = 'XYZ'
for frame, angle, weight in [(1, 0, 0), (13, .38, 1), (25, -.22, .25)]:
    pose.rotation_euler.z = angle
    pose.keyframe_insert("rotation_euler", frame=frame)
    ears.value = weight
    ears.keyframe_insert("value", frame=frame)
if walk:
    b.ops.object.camera_add(location=(0, -6, 1.25), rotation=(1.570796327, 0, 0))
    scene.camera = b.context.object
    scene.camera.data.type = 'ORTHO'
    scene.camera.data.ortho_scale = 3
    scene.render.resolution_x = scene.render.resolution_y = 480
scene.frame_set(1)
b.ops.wm.save_as_mainfile(filepath=str(Path.cwd() / "actor.blend"))
b.ops.export_scene.gltf(filepath=str(Path.cwd() / "actor.glb"), export_animation_mode="SCENE",
                          export_cameras=walk, export_tangents=walk,
                          export_anim_scene_split_object=False, export_force_sampling=True)
