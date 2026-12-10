"""Spatial packages for the existing transfer manifest; no changes to source scenes."""
from collections import defaultdict
from package_material_assets import externalize_material_assets, image_reserve
import json
import math
import re
import shutil
import struct


def slug(value):
    if not isinstance(value, str) or not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,30}",value):
        raise ValueError(f"Invalid room identifier: {value!r}")
    return value


def split(value):
    if not isinstance(value,str):
        raise ValueError("Expected comma-separated authored zone IDs")
    return list(dict.fromkeys(slug(v.strip()) for v in value.split(",") if v.strip()))


def probe_transitions(objects):
    results=[]
    for o in objects:
        if "dwa_probe_between" not in o:
            continue
        pair=split(o["dwa_probe_between"])
        axis=o.get("dwa_probe_axis","x")
        band=o.get("dwa_probe_band",[])
        if o.type!="EMPTY" or len(pair)!=2 or axis not in ("x","y","z") or len(band)!=2 or not all(
                math.isfinite(x) for x in band) or not band[0]<band[1]:
            raise ValueError(f"{o.name}: invalid probe transition (axis and band in runtime world units)")
        results.append({"from":pair[0],"to":pair[1],"axis":axis,"min":band[0],"max":band[1]})
    authored={slug(o["dwa_probe_zone"]) for o in objects if "dwa_probe_zone" in o}
    adjacent=defaultdict(set)
    for row in results:
        a,b=row["from"],row["to"]
        if a not in authored or b not in authored or b in adjacent[a]:
            raise ValueError(f"Unknown or duplicate reflection transition: {a} -> {b}")
        adjacent[a].add(b)
        adjacent[b].add(a)
    visited=set()
    for zone in adjacent:
        if zone in visited:
            continue
        component=set()
        queue=[zone]
        while queue:
            node=queue.pop()
            if node in component:
                continue
            component.add(node)
            queue.extend(adjacent[node]-component)
        if len(component)>4:
            raise ValueError("A reflection blend set supports up to four captures")
        visited.update(component)
    return results


def glb_json(path):
    with path.open("rb") as f:
        header=f.read(20)
        length=struct.unpack_from("<I",header,12)[0]
        return json.loads(f.read(length))


def texture_policy(path,bpy,mobile_limit=None):
    approved={}
    for entry in glb_json(path).get("materials",[]):
        name=entry.get("name")
        material=bpy.data.materials.get(name) if name else None
        if not material or material.get("dwa_ktx") is not True:
            continue
        options={}
        if "dwa_ktx_quality" in material:
            options["quality"]=material["dwa_ktx_quality"]
        maximum=material.get("dwa_ktx_mobile_max",mobile_limit)
        if mobile_limit is not None and maximum is not None:
            options["max_size"]=min(maximum,mobile_limit)
        approved[name]=options
    return approved


def profile_cost(path):
    """Estimate decoded attributes, worst-case RGBA8 textures, and mip reserve."""
    blob=path.read_bytes()
    length=struct.unpack_from("<I",blob,12)[0]
    doc=json.loads(blob[20:20+length])
    scalar={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}
    components={"SCALAR":1,"VEC2":2,"VEC3":3,"VEC4":4,"MAT2":4,"MAT3":9,"MAT4":16}
    geometry=sum(a["count"]*scalar[a["componentType"]]*components[a["type"]] for a in doc.get("accessors",[]))
    views=doc.get("bufferViews",[])
    start=28+length
    texture=0
    for image in doc.get("images",[]):
        if "uri" in image:
            continue
        view=views[image["bufferView"]]
        at=start+view.get("byteOffset",0)
        texture+=image_reserve(image.get("mimeType"),blob[at:at+view["byteLength"]])
    # Each authored instance can need one extra model matrix on CPU and GPU.
    geometry+=64*sum(1 for n in doc.get("nodes",[]) if n.get("extras",{}).get("dwa_instance") is True)
    return dict(geometryBytes=geometry,textureBytes=texture,wireBytes=len(blob))


def camera_rails(scene, views, groups):
    raw=scene.get("dwa_camera_rails")
    if raw is None:
        return []
    def xyz(value):
        if not isinstance(value,list) or len(value)!=3 or not all(isinstance(v,(int,float)) and
                not isinstance(v,bool) and math.isfinite(v) for v in value):
            raise ValueError("A camera rail point needs finite Blender XYZ coordinates")
        return [value[0],value[2],-value[1]]
    rows=json.loads(raw)
    if not isinstance(rows,list):
        raise ValueError("dwa_camera_rails needs a JSON array")
    by_id={row["id"]:row for row in views}
    result=[]
    directions=set()
    for row in rows:
        a,b=row.get("from"),row.get("to")
        seconds=row.get("seconds")
        coverage=[slug(i) for i in row.get("coverage",[])]
        if (a not in by_id or b not in by_id or a==b or any(i not in groups for i in coverage) or
                not isinstance(seconds,(int,float)) or not 0.15<=seconds<=20):
            raise ValueError("Invalid camera rail endpoints, swept coverage or duration")
        start,end=by_id[a]["camera"],by_id[b]["camera"]
        if start["type"]!=end["type"] or start["aspect"]!=end["aspect"]:
            raise ValueError(f"{a} -> {b}: incompatible camera projection")
        reversible=row.get("reversible") is not False
        keys={(a,b),(b,a)} if reversible else {(a,b)}
        if keys & directions:
            raise ValueError(f"{a} -> {b}: duplicate camera rail direction")
        directions.update(keys)
        points=row.get("waypoints",[])
        if not isinstance(points,list) or len(points)>32:
            raise ValueError(f"{a} -> {b}: camera rail needs at most 32 waypoints")
        waypoints=[dict(position=xyz(point["position"]),**(
            {"target":xyz(point["target"])} if "target" in point else {})) for point in points]
        if any(point["position"]==point.get("target") for point in waypoints):
            raise ValueError(f"{a} -> {b}: waypoint target must differ from its position")
        result.append(dict(zip(("from","to"),(a,b)),ms=seconds*1000,coverage=coverage,
                           waypoints=waypoints,reversible=reversible))
    return result


def export_partition(bpy,out,objects,maps,cam,scene,args,camera_data,zone_of):
    groups=defaultdict(list)
    for o in objects:
        is_proxy=o.type=="MESH" and o.get("dwa_lod_level")==1 and o.parent and o.parent.get("dwa_lod",False)
        if o.type not in {"MESH","CURVE","FONT","SURFACE","EMPTY","ARMATURE"} or (
                o.hide_render and not is_proxy):
            continue
        if o.type=="EMPTY" and ("dwa_probe_zone" in o or "dwa_probe_between" in o or o.name=="Reflection Origin"):
            continue
        zone=zone_of(o)
        if o.parent and o.parent.type in {"MESH","EMPTY","ARMATURE"} and zone!=zone_of(o.parent):
            raise ValueError(f"{o.name}: don't split a Blender object hierarchy across packages")
        groups[zone].append(o)
    groups={key:rows for key,rows in groups.items() if any(o.type not in {"EMPTY","ARMATURE"} for o in rows)}
    if not any(k!="shared" for k in groups):
        raise ValueError("--partition needs authored dwa_zone objects")
    if cam.get("dwa_view_zone") not in groups:
        raise ValueError("The chosen camera needs dwa_view_zone matching an authored package")
    common=["shared"] if "shared" in groups else []
    views=[]
    initial=cam["dwa_view_zone"]
    for camera in sorted([o for o in objects if o.type=="CAMERA" and "dwa_view_zone" in o],
                         key=lambda o: (o!=cam,o.name)):
        room=slug(camera["dwa_view_zone"])
        required=list(dict.fromkeys([room,*split(camera.get("dwa_view_visible","")),*common]))
        prefetch=[x for x in split(camera.get("dwa_preview_neighbors","")) if x not in required]
        if room=="shared" or any(v["id"]==room for v in views) or any(k not in groups for k in required+prefetch):
            raise ValueError(f"{camera.name}: duplicate view or unknown package")
        views.append(dict(id=room,label=camera.get("dwa_view_label",room.replace("-"," ").title()),
                          camera=camera_data(camera,scene),required=required,prefetch=prefetch))
    dependency_graph={}
    for zone,members in groups.items():
        edges=list(dict.fromkeys([*([] if zone=="shared" else common),
              *(edge for obj in members for edge in split(obj.get("dwa_package_depends","")))]))
        if any(edge not in groups or edge==zone for edge in edges):
            raise ValueError(f"{zone}: unknown or self-referencing package dependency")
        dependency_graph[zone]=edges
    active=set()
    seen=set()
    def check(zone):
        if zone in active:
            raise ValueError(f"Cyclic package dependency: {zone}")
        if zone in seen:
            return
        active.add(zone)
        for dep in dependency_graph[zone]:
            check(dep)
        active.remove(zone)
        seen.add(zone)
    for zone in groups:
        check(zone)
    rails=camera_rails(scene,views,groups)
    packages=[]
    profiles=[]
    code_options={}
    if args.geometry_compression!="off":
        from compression import blender_geometry_options
        code_options=blender_geometry_options(bpy, mode=args.geometry_compression)
    encoder_options={}
    encode_cache=None
    if args.ktx_profile!="off":
        from compression import EncodingCache
        encode_cache=EncodingCache()
        encoder_options["encode_cache"]=encode_cache
    if args.ktx_cli:
        encoder_options.update(ktx_cli_path=args.ktx_cli,ktx_cli_sha256=args.ktx_cli_sha256,
                               ktx_cli_library_sha256=args.ktx_cli_library_sha256)
    for zone,members in sorted(groups.items()):
        name=f"scene-{zone}.glb"
        filepath=out/name
        bpy.ops.object.select_all(action="DESELECT")
        hidden=[o for o in members if o.hide_render]
        package_options={} if any(o.get("dwa_geometry_exact",False) for o in members) else code_options
        try:
            for o in hidden:
                o.hide_render=False # Proxy is not present in Cycles or baker, only the selectable GLB.
            for o in members:
                if not o.visible_get():
                    raise ValueError(f"{o.name}: package members must be visible to the active view layer")
                o.select_set(True)
            status=bpy.ops.export_scene.gltf(filepath=str(filepath),export_format="GLB",
                use_selection=True,use_renderable=True,export_extras=True,export_apply=True,export_current_frame=True,
                export_lights=False,export_cameras=False,export_animations=True,export_yup=True,export_texcoords=True,
                **package_options)
            if "FINISHED" not in status:
                raise RuntimeError(f"glTF package export failed: {zone}")
        finally:
            for o in hidden:
                o.hide_render=True
        row=dict(id=zone,path=name,depends=dependency_graph[zone],
                maps=[m["id"] for m in maps if m["zone"]==zone])
        approved=texture_policy(filepath,bpy) if args.ktx_profile!="off" else {}
        if approved:
            from compression import compress_glb
            if args.mobile_texture_size:
                mobile=out/f"mobile-{zone}.glb"
                shutil.copyfile(filepath,mobile)
                mobile_result=compress_glb(mobile, texture_profile=args.ktx_profile,
                    quality=args.ktx_quality,materials=texture_policy(mobile,bpy,args.mobile_texture_size),**encoder_options)
            row["compression"]=compress_glb(filepath, texture_profile=args.ktx_profile, quality=args.ktx_quality, materials=approved, **encoder_options)
            if args.mobile_texture_size:
                if mobile.read_bytes()!=filepath.read_bytes():
                    row["mobilePath"]=mobile.name
                    row["mobileCompression"]=mobile_result
                else:
                    mobile.unlink()
        profiles.append((row,filepath,"materialAssets"))
        if row.get("mobilePath"):
            profiles.append((row,out/row["mobilePath"],"mobileMaterialAssets"))
        packages.append(row)
    assets=externalize_material_assets(out,profiles)
    for row in packages:
        lightmap_cost={}
        for m in maps:
            if m["id"] in row["maps"]:
                lightmap_cost[m["path"]]=m.get("width",m["size"])*m.get("height",m["size"])*8
        row["memory"]=profile_cost(out/row["path"])
        row["estimatedBytes"]=row["memory"]["geometryBytes"]+row["memory"]["textureBytes"]+sum(lightmap_cost.values())
        if row.get("mobilePath"):
            row["mobileMemory"]=profile_cost(out/row["mobilePath"])
            row["mobileEstimatedBytes"]=row["mobileMemory"]["geometryBytes"]+row["mobileMemory"]["textureBytes"]+sum(lightmap_cost.values())
    if args.ktx_profile!="off" and not any(p.get(key,{}).get("usesKtx2") for p in packages
                                               for key in ("compression","mobileCompression")):
        raise ValueError("No compatible explicitly opted-in material color textures were encoded")
    return dict(version=1, initial=initial, packages=packages, assets=assets, views=views, rails=rails,
                encodeCacheHits=encode_cache.hits if encode_cache else 0,
                codecs=dict(texture=args.ktx_profile,geometry=args.geometry_compression))
