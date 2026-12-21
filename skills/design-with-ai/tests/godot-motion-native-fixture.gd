extends Node3D
const Motion = preload("res://godot-motion.gd")

var rig := Skeleton3D.new()
var simulator := PhysicalBoneSimulator3D.new()
var bones: Array[PhysicalBone3D] = []
var tree := AnimationTree.new()
var playback: AnimationNodeStateMachinePlayback
var tick := 0
var modified_y := 0.0


func box(parent: Node3D, size: Vector3, color: Color) -> void:
	var shape := CollisionShape3D.new()
	var bounds := BoxShape3D.new()
	bounds.size = size
	shape.shape = bounds
	parent.add_child(shape)
	var visual := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = size
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	mesh.material = material
	visual.mesh = mesh
	parent.add_child(visual)


func clip(x: float) -> Animation:
	var a := Animation.new()
	a.loop_mode = Animation.LOOP_LINEAR
	var track := a.add_track(Animation.TYPE_POSITION_3D)
	a.track_set_path(track, ^"Rig:Base")
	a.position_track_insert_key(track, 0.0, Vector3(x, 2, 0))
	return a


func _ready() -> void:
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 5.2
	camera.position = Vector3(0, 2.8, 8)
	add_child(camera)
	camera.look_at(Vector3(0, 1.8, 0))
	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-46, -26, 0)
	light.shadow_enabled = true
	add_child(light)
	var floor_body := StaticBody3D.new()
	floor_body.position.y = -0.15
	box(floor_body, Vector3(9, 0.3, 4), Color("527392"))
	add_child(floor_body)
	rig.name = "Rig"
	rig.add_bone("Base")
	rig.add_bone("Link")
	rig.set_bone_parent(1, 0)
	rig.set_bone_rest(0, Transform3D(Basis.IDENTITY, Vector3(-1.5, 2, 0)))
	rig.set_bone_rest(1, Transform3D(Basis.IDENTITY, Vector3.UP * 0.7))
	rig.reset_bone_poses()
	rig.add_child(simulator)
	simulator.modification_processed.connect(func():
		modified_y = rig.get_bone_global_pose(0).origin.y
	)
	add_child(rig)
	for i in 2:
		var bone := PhysicalBone3D.new()
		bone.set("bone_name", rig.get_bone_name(i))
		bone.body_offset = Transform3D(Basis.IDENTITY, Vector3.UP * 0.35)
		if i == 1:
			bone.joint_type = PhysicalBone3D.JOINT_TYPE_PIN
		box(bone, Vector3(0.42, 0.68, 0.42), Color("ffac42") if i else Color("35e8ce"))
		simulator.add_child(bone)
		bones.append(bone)
	var player := AnimationPlayer.new()
	var lib := AnimationLibrary.new()
	lib.add_animation(&"left", clip(-1.5))
	lib.add_animation(&"right", clip(1.5))
	player.add_animation_library(&"", lib)
	add_child(player)
	tree.active = false
	add_child(tree)
	if Motion.configure(tree, player, &"left", &"missing", 0.5) != null:
		get_tree().quit(2)
		return
	playback = Motion.configure(tree, player, &"left", &"right", 0.5)


func _physics_process(dt: float) -> void:
	tick += 1
	if tick == 12:
		playback.travel(&"To")
	if tick <= 55:
		tree.advance(dt)
	if tick == 56:
		print("RELEASE ", Motion.release(tree, simulator))
		bones[1].apply_central_impulse(Vector3.LEFT * 1.2)
	if tick == 128:
		Motion.reset(tree, simulator)
	var base := bones[0]
	var link := bones[1]
	var sample := {
		"tick": tick, "state": playback.get_current_node(), "fade": playback.get_fading_from_node(),
		"pose": rig.get_bone_pose_position(0).x, "active": tree.active,
		"simulation": simulator.is_simulating_physics(),
		"bound": [base.get_bone_id(), link.get_bone_id()],
		"moving": [base.is_simulating_physics(), link.is_simulating_physics()],
		"modified_y": modified_y, "x": base.global_position.x, "y": base.global_position.y,
		"link_x": link.global_position.x, "link_y": link.global_position.y
	}
	print("FRAME ", JSON.stringify(sample))
	if tick == 144:
		get_tree().quit()
