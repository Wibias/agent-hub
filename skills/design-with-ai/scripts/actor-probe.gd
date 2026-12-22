extends SceneTree

func _initialize():
    call_deferred("probe")

func probe():
    OS.low_processor_usage_mode = false
    var args = OS.get_cmdline_user_args()
    var spec = JSON.parse_string(FileAccess.get_file_as_string(args[1]))
    var doc = GLTFDocument.new()
    var state = GLTFState.new()
    if doc.append_from_file(args[0], state) != OK:
        quit(2)
        return
    var actor = doc.generate_scene(state, 24.0)
    var stage = SubViewport.new()
    stage.size = Vector2i(480,480)
    stage.own_world_3d = true
    stage.render_target_update_mode = SubViewport.UPDATE_ALWAYS
    root.add_child(stage)
    stage.add_child(actor)

    var player = actor.find_children("*","AnimationPlayer",true,false)[0]
    var sk = actor.find_children("*","Skeleton3D",true,false)[0]
    for src in actor.find_children("*","ImporterMeshInstance3D",true,false):
        var dst = MeshInstance3D.new()
        dst.mesh = src.mesh.get_mesh()
        dst.skin = src.skin
        dst.transform = src.transform
        var label = src.name
        src.replace_by(dst)
        dst.name = label
        dst.skeleton = NodePath("..")
        src.free()
    var meshes = actor.find_children("*","MeshInstance3D",true,false)
    var mesh = meshes[0]
    if spec.has("surface"):
        var mapped = false
        var names = []
        for item in meshes:
            names.append(str(item.name))
            if item.mesh.get_blend_shape_count() > 0 and item.find_blend_shape_by_name(spec.morph) >= 0:
                mesh = item
            for index in item.mesh.get_surface_count():
                var surface = item.get_active_material(index)
                if surface.resource_name == spec.surface:
                    mapped = surface.albedo_texture != null and surface.normal_enabled and surface.normal_texture != null
        names.sort()
        if not mapped or names != spec.inventory.meshNodes:
            printerr("Godot surface or mesh mismatch ", mapped, names)
            quit(5)
            return
    var bone = sk.find_bone(spec.bone)
    var morph = mesh.find_blend_shape_by_name(spec.morph)

    if bone < 0 or morph < 0 or not player.has_animation(spec.clip) or mesh.get_node(mesh.skeleton) != sk:
        quit(3)
        return
    var result = {"samples":[], "linear":[], "version":Engine.get_version_info().string}
    for i in mesh.mesh.get_surface_count():
        var mat = mesh.get_active_material(i)
        if mat.resource_name == spec.material:
            var c = mat.albedo_color.srgb_to_linear()
            result.linear = [c.r,c.g,c.b,c.a,mat.roughness,mat.metallic]
    if args.size() > 2:
        var camera = Camera3D.new()
        camera.projection = Camera3D.PROJECTION_ORTHOGONAL
        camera.size = 3.0
        camera.position = Vector3(0,1.25,6) if spec.has("surface") else Vector3(0,1.25,5)
        stage.add_child(camera)
        camera.current = true
        var sun = DirectionalLight3D.new()
        sun.rotation_degrees = Vector3(-28, -25, 0)
        sun.light_energy = 0.65 if spec.has("surface") else 2.0
        stage.add_child(sun)
        var env = Environment.new()
        env.background_mode = Environment.BG_COLOR
        env.background_color = Color("192238")
        env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
        env.ambient_light_color = Color.WHITE
        env.ambient_light_energy = 0.25 if spec.has("surface") else 0.45
        camera.environment = env
    player.play(spec.clip)
    player.pause()
    for row in spec.samples:
        player.seek(row[0], true)
        if args.size() > 2:
            sk.force_update_all_bone_transforms()
            RenderingServer.force_draw()
            await RenderingServer.frame_post_draw
            var image = stage.get_texture().get_image()
            if image.save_png(args[2].path_join("pod-%d.png" % result.samples.size())) != OK:
                quit(4)
                return
        var q = sk.get_bone_pose_rotation(bone)
        result.samples.append([row[0],q.x,q.y,q.z,q.w,mesh.get_blend_shape_value(morph)])
    print("ACTOR=",JSON.stringify(result))
    quit()
