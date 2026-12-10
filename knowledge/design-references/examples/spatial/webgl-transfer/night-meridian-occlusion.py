"""Bakeable Night Meridian derivative for dense, partially hidden optical storage.

Use from the existing dense Blender source, then run the ordinary partitioned
exporter. No screenshot-specific stand-ins or extra runtime scene graph.
"""
import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix

CHART="chart-hall"
BAY="instrument-bay"
CHART_SOURCE="SPECTRAL DATUM continuous engraved relief"
BAY_SOURCE="FIELD CONTOURS continuous engraved relief"


def mount(scene, obj, zone):
    scene.collection.objects.link(obj)
    obj["dwa_zone"]=zone
    return obj


def opaque_cuboid(scene, name, zone, pos, size, rotation, mat, *, moving=False):
    # Closed, outward, filled faces and vertex positions exactly on the
    # local AABB corners. Rotation remains the authored object transform.
    coords=[(sx*size[0]/2,sy*size[1]/2,sz*size[2]/2)
            for sz in (-1,1) for sy in (-1,1) for sx in (-1,1)]
    faces=((0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5))
    data=bpy.data.meshes.new(name)
    data.from_pydata(coords,[],faces)
    data.update()
    uv=data.uv_layers.new(name="Solid cladding UV")
    for face in data.polygons:
        for index,loop in enumerate(face.loop_indices):
            uv.data[loop].uv=((0,0),(1,0),(1,1),(0,1))[index]
    data.materials.append(bpy.data.materials[mat])
    obj=mount(scene,bpy.data.objects.new(name,data),zone)
    obj.location=pos
    obj.rotation_euler=rotation
    obj["dwa_role"]="dynamic" if moving else "static"
    obj["dwa_occluder"]=True
    obj["dwa_occluder_oriented"]=True
    # The conservative cuboid validator relies on exact coincident corners.
    obj["dwa_geometry_exact"]=True
    if moving:
        obj["dwa_occluder_dynamic"]=True
    return obj


def plate(scene, source, name, zone, origin, size, yaw, depth):
    base=scene.objects[source].data
    mesh=base.copy()
    mesh.name=name
    dims=[max(v.co[i] for v in base.vertices)-min(v.co[i] for v in base.vertices) for i in (0,2)]
    mesh.transform(Matrix.Diagonal((size[0]/dims[0],depth,size[1]/dims[1],1)))
    obj=mount(scene,bpy.data.objects.new(name,mesh),zone)
    obj.location=origin
    obj.rotation_euler.z=yaw
    obj["dwa_visibility_inert"]=True
    obj["dwa_occludee"]=True
    obj["dwa_cast_shadow"]=False
    return obj


def add(scene):
    # A skewed, pitched limestone windbreak defines an inset Chart Hall
    # cabinet; the back-wall inscriptions stay physically behind its depth.
    masonry=opaque_cuboid(scene,"Ledger recess oblique baffle",CHART,(-8.27,1.96,1.48),
        (1.84,.34,2.97),(0,math.radians(4),math.radians(-14)),"lime")
    # These are inert panels: no pick targets, collider proxies, or live light.
    for index,(x,y,z,dx,dz) in enumerate((
        (-8.58,2.88,1.67,.43,.48),(-8.14,2.93,1.67,.37,.45),
        (-8.39,3.05,1.09,.78,.39),(-7.35,2.98,1.24,.58,.76))):
        plate(scene,CHART_SOURCE,"Ledger recess atlas "+str(index+1),CHART,(x,y,z),(dx,dz),-.09,1-index*.08)

    # A genuine animated, single rigid drawer/shutter; its position moves
    # away from the adjacent authored rail. A finite track is the only writer.
    shutter=opaque_cuboid(scene,"Survey store sliding shutter",BAY,(5.97,6.43,1.43),
        (2.08,.29,2.83),(0,0,math.radians(7)),"blue",moving=True)
    for frame,x in ((1,5.97),(16,5.97),(43,4.68),(62,4.68),(89,5.97),(105,5.97)):
        shutter.location.x=x
        shutter.keyframe_insert(data_path="location",frame=frame,group="Horizontal shutter guide")
    shutter.animation_data.action.name="Survey shutter traverse"
    scene.frame_end=max(scene.frame_end,105)
    # Partly exposed fourth insert deliberately crosses the proofer's edge.
    for index,(x,y,z,dx,dz) in enumerate((
        (6.15,7.66,1.77,.34,.48),(6.31,7.33,1.71,.32,.50),
        (6.15,7.48,1.12,.64,.41),(6.77,7.38,1.22,.64,.69))):
        plate(scene,BAY_SOURCE,"Survey recess atlas "+str(index+1),BAY,(x,y,z),(dx,dz),.07,1-index*.09)
    scene.frame_set(1)
    return masonry,shutter


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out",type=Path,help="New .blend inside scratch; input is loaded with --disable-autoexec.")
    args=parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    scene=bpy.context.scene
    dest=args.out.resolve()
    if bpy.app.autoexec_fail or bpy.context.preferences.filepaths.use_scripts_auto_execute:
        parser.error("Use --disable-autoexec.")
    if dest.exists() or dest.suffix.lower()!=".blend":
        parser.error("Choose an unused .blend path.")
    if any(name not in scene.objects for name in (CHART_SOURCE,BAY_SOURCE)):
        parser.error("Open a Night Meridian --dense source first.")
    add(scene)
    dest.parent.mkdir(parents=True,exist_ok=True)
    objects={}
    for obj in scene.objects:
        if not (obj.name.startswith(("Ledger recess ", "Survey recess ", "Survey store "))):
            continue
        obj.data.calc_loop_triangles()
        objects[obj.name]={"triangles":len(obj.data.loop_triangles),"zone":obj["dwa_zone"],
                           "blocker":bool(obj.get("dwa_occluder")),"target":bool(obj.get("dwa_occludee"))}
    dest.with_suffix(".json").write_text(json.dumps(objects,indent=2)+"\n",encoding="utf-8")
    bpy.ops.wm.save_as_mainfile(filepath=str(dest))


if __name__=="__main__":
    main()
