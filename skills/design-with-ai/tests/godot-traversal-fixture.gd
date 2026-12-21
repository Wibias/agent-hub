extends Node3D

const Traversal := preload("res://godot-traversal.gd")
var body := CharacterBody3D.new()
var rig: Skeleton3D
var control: MMCharacterController
var tick := 0


func _ready() -> void:
	var model: Node3D = load("res://KinemIQ_Mannequin.glb").instantiate()
	body.add_child(model)
	rig = model.find_child("Skeleton3D", true, false)
	var player: AnimationPlayer = model.get_node("AnimationPlayer")
	player.remove_animation_library("")
	if "--bake" in OS.get_cmdline_user_args():
		var ok := prepare(model, player)
		body.free()
		get_tree().quit(0 if ok else 1)
		return
	player.add_animation_library("", load("res://clips.res"))
	var db: MMDatabase = load("res://gaits.res")
	control = Traversal.bind_actor(body, rig, player, db)
	if not control:
		body.free()
		get_tree().quit(1)
		return
	var ground := StaticBody3D.new()
	box(ground, Vector3(8, 1, 80), -0.5)
	add_child(ground)
	box(body, Vector3(0.5, 1.8, 0.5), 0.9)
	add_child(body)
	control.jumped.connect(func(): print("JUMP ", tick))
	control.landed.connect(func(speed, height, reaction): print("LAND ", tick, " ", speed, " ", height, " ", reaction))
	var feet: MMFootIK = MMSetup.find_by_script(rig, MMFootIK)
	feet.modification_processed.connect(sample)
	print("BUILD ", OS.has_feature("editor"), " ", OS.has_feature("release"))


func prepare(model: Node3D, player: AnimationPlayer) -> bool:
	var library := AnimationLibrary.new()
	for key in Traversal.GAITS + Traversal.ACTIONS:
		var source: Node3D = load("res://%s.glb" % key).instantiate()
		var clip := Traversal.convert(source, key, rig, model.get_path_to(rig))
		var matched := clip != null and verify_pose(source, key, clip)
		source.free()
		if not matched or library.add_animation(key, clip) != OK:
			print("REJECT ", key)
			return false
	player.add_animation_library("", library)
	var db := Traversal.bake(model, rig, player)
	if not db:
		return false
	print("BAKE ", db.frame_count, " ", db.feature_dim)
	for seg in db.seg_anim.size():
		var left := 0
		var right := 0
		for i in range(db.seg_start[seg], db.seg_start[seg] + db.seg_count[seg]):
			left += int(bool(db.frame_flags[i] & MMDatabase.FLAG_CONTACT_L))
			right += int(bool(db.frame_flags[i] & MMDatabase.FLAG_CONTACT_R))
		var raw := db.denormalize_frame(db.seg_start[seg])
		print("SEG ", db.seg_anim[seg], " ", db.seg_count[seg], " ", raw[-3], " ", left, " ", right)
	return ResourceSaver.save(library, "res://clips.res") == OK and ResourceSaver.save(db, "res://gaits.res") == OK


func verify_pose(source: Node3D, key: String, clip: Animation) -> bool:
	add_child(source)
	var player: AnimationPlayer = source.get_node("AnimationPlayer")
	var sampler := MMPoseSampler.new()
	sampler.setup(rig, &"root", Transform3D.IDENTITY)
	var pos := PackedVector3Array()
	var rot: Array[Quaternion] = []
	pos.resize(66)
	rot.resize(66)
	var joints := []
	for i in 66:
		joints.append(source.find_child(rig.get_bone_name(i), true, false))
	player.play(key)
	var worst := 0.0
	var distance := {"Walk_forwards": 1.355641, "Run_jog_forwards": 5.216944}
	for frame in range(roundi(clip.length * 30) + 1):
		var t := minf(frame / 30.0, clip.length)
		player.seek(t, true)
		sampler.sample_local(clip, t, pos, rot)
		for i in 66:
			var joint: Node3D = joints[i]
			var expected := joint.position
			if i == 0:
				expected = Vector3.BACK * float(distance.get(key, 0.0)) * t / clip.length
			elif i == 1:
				expected -= joints[0].basis.inverse() * pos[0]
			worst = maxf(worst, pos[i].distance_to(expected))
			if absf(joint.quaternion.dot(rot[i])) < 0.99999:
				return false
	print("CHECK ", key, " ", worst)
	return worst < 0.0001


func box(parent: PhysicsBody3D, size: Vector3, y: float) -> void:
	var shape := CollisionShape3D.new()
	var bounds := BoxShape3D.new()
	bounds.size = size
	shape.shape = bounds
	shape.position.y = y
	parent.add_child(shape)


func _physics_process(_delta: float) -> void:
	tick += 1
	match tick:
		60: control.set_desired_velocity(Vector3.BACK * 1.04)
		240: control.set_desired_velocity(Vector3.BACK * 6.02)
		360: control.set_desired_velocity(Vector3.ZERO)
		480: control.jump()
		640: get_tree().quit()


func sample() -> void:
	var mm := control.matcher
	var values := [tick, str(mm.cur_anim_name), body.position.z, body.position.y, body.is_on_floor(),
		mm.contact_left, mm.contact_right, mm.last_match_frame, mm.last_cost]
	for bone in ["pelvis", "foot_l", "foot_r"]:
		var p := rig.global_transform * rig.get_bone_global_pose(rig.find_bone(bone)).origin
		values.append_array([p.x, p.y, p.z])
	print("POSE ", JSON.stringify(values))
