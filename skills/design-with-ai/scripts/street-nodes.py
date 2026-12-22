"""Import a trusted street plan into a fresh Blender file with editable sill instancing."""
import bpy
import json
from pathlib import Path
import sys


def material(name, rgb):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Roughness"].default_value = .82
    return mat


def array_group(trim):
    tree = bpy.data.node_groups.new("Facade ledges", "GeometryNodeTree")
    for mode in ("INPUT", "OUTPUT"):
        tree.interface.new_socket(name="Geometry", in_out=mode, socket_type="NodeSocketGeometry")
    source = tree.nodes.new("NodeGroupInput")
    cube = tree.nodes.new("GeometryNodeMeshCube")
    cube.inputs["Size"].default_value = (1.38, .36, .12)
    repeat = tree.nodes.new("GeometryNodeInstanceOnPoints")
    realize = tree.nodes.new("GeometryNodeRealizeInstances")
    paint = tree.nodes.new("GeometryNodeSetMaterial")
    paint.inputs["Material"].default_value = trim
    output = tree.nodes.new("NodeGroupOutput")
    for index, node in enumerate((source, cube, repeat, realize, paint, output)):
        node.location = (index*220, -240 if node == cube else 0)
    link = tree.links.new
    link(source.outputs[0], repeat.inputs["Points"])
    link(cube.outputs[0], repeat.inputs["Instance"])
    link(repeat.outputs[0], realize.inputs[0])
    link(realize.outputs[0], paint.inputs[0])
    link(paint.outputs[0], output.inputs[0])
    return tree


def assemble(houses):
    if bpy.context.scene.objects or not houses:
        raise ValueError("Use an empty scene and a populated plan")
    palette = [material("Lime", (.83,.64,.38)), material("Clay", (.63,.22,.12)),
               material("Sage", (.23,.47,.42))]
    trim = material("Ivory", (.95,.84,.61))
    roof = material("Slate", (.08,.14,.21))
    group = array_group(trim)
    for i, h in enumerate(houses):
        def place(label, vertices, faces, mat):
            mesh = bpy.data.meshes.new(f"{label}-{i}")
            mesh.from_pydata(vertices, [], faces)
            if mesh.validate():
                raise ValueError("Unexpected mesh repair")
            mesh.update()
            obj = bpy.data.objects.new(mesh.name, mesh)
            bpy.context.collection.objects.link(obj)
            obj.location = (h["x"], 4*h["side"], 0)
            obj.rotation_euler.z = 0 if h["side"] == 1 else 3.141592653589793
            mesh.materials.append(mat)
            return obj

        place("House", h["vertices"], h["faces"], palette[h["style"]])
        ledges = place("Ledges", h["sills"], [], trim)
        ledges.modifiers.new("Repeat", "NODES").node_group = group
        w, d, z = h["width"]/2+.25, h["depth"], h["height"]
        ends = [(x,y,z+rise) for y in (-.3,d+.3) for x,rise in ((-w,0),(w,0),(0,1.3))]
        place("Roof", ends, [(0,1,2),(5,4,3),(0,3,4,1),(1,4,5,2),(2,5,3,0)], roof)


if __name__ == "__main__":
    source, target = sys.argv[sys.argv.index("--")+1:]
    path = Path(target).resolve()
    if path.exists() or path.suffix != ".blend":
        raise ValueError("Choose a fresh .blend")
    assemble(json.loads(Path(source).read_text()))
    bpy.ops.wm.save_as_mainfile(filepath=str(path))
