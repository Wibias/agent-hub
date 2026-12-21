extends Node3D
const Matching = preload("res://godot-motion-matching.gd")

var actor := MMCharacter.new()
var rig := Skeleton3D.new()
var tree := AnimationTree.new()
var tick := 0

func clip(direction: float) -> Animation:
	var a := Animation.new()
	a.length = 1.0
	a.loop_mode = Animation.LOOP_LINEAR
	var track := a.add_track(Animation.TYPE_POSITION_3D)
	a.track_set_path(track, ^"Rig:Root")
	a.position_track_insert_key(track, 0, Vector3.ZERO)
	a.position_track_insert_key(track, 1, Vector3.RIGHT * direction * 2)
	track = a.add_track(Animation.TYPE_POSITION_3D)
	a.track_set_path(track, ^"Rig:Tip")
	a.position_track_insert_key(track, 0, Vector3(direction * 0.3, 1, 0))
	return a

func _ready() -> void:
	actor.is_strafing = true
	actor.check_environment = false
	actor.trajectory_point_count = 1
	actor.history_point_count = 0
	actor.trajectory_delta_time = 0.5
	actor.halflife = 0.05
	actor.synchronizer = MMClampSynchronizer.new()
	actor.synchronizer.clamp_distance = 0.01
	rig.name = "Rig"
	rig.add_bone("Root")
	rig.add_bone("Tip")
	rig.set_bone_parent(1, 0)
	rig.set_bone_rest(1, Transform3D(Basis.IDENTITY, Vector3.UP))
	actor.add_child(rig)
	var player := AnimationPlayer.new()
	player.name = "Player"
	actor.add_child(player)
	var lib := MMAnimationLibrary.new()
	lib.resource_name = "moves"
	lib.add_animation("left", clip(-1))
	lib.add_animation("right", clip(1))
	var feature := MMTrajectoryFeature.new()
	feature.future_frames = 1
	feature.future_delta_time = 0.5
	feature.past_frames = 0
	feature.include_facing = false
	feature.include_height = false
	feature.normalization_mode = 0
	lib.features = [feature]
	# Synthetic single-sample clips. The KD tree has pose zero at its root and pose one on the right.
	lib.motion_data = PackedFloat32Array([-1, 0, 1, 0])
	lib.db_anim_index = PackedInt32Array([0, 1])
	lib.db_time_index = PackedFloat32Array([0, 0])
	lib.node_indices = PackedInt32Array([0, -1, 1, -1, -1])
	if ResourceSaver.save(lib, "res://moves.tres") != OK:
		get_tree().quit(2)
		return
	var restored := ResourceLoader.load("res://moves.tres", "", ResourceLoader.CACHE_MODE_REPLACE)
	player.add_animation_library("moves", restored)
	actor.add_child(tree)
	if Matching.configure(actor, rig, player, tree, &"Missing", &"moves", record):
		get_tree().quit(2)
		return
	if not Matching.configure(actor, rig, player, tree, &"Root", &"moves", record):
		get_tree().quit(2)
		return
	actor.target_velocity = Vector3.LEFT * 2
	add_child(actor)


func record(result: Dictionary) -> void:
	print("MATCH ", JSON.stringify({
		"tick": tick, "animation": result.animation, "time": result.time,
		"feature": result.frame_data[0], "cost": result.total_cost
	}))


func _physics_process(_dt: float) -> void:
	tick += 1
	if tick == 40:
		actor.target_velocity = Vector3.RIGHT * 2
	if tick % 10 == 0:
		print("POSE ", JSON.stringify({
			"tick": tick, "tip": rig.get_bone_pose_position(1).x, "root": rig.global_position.x
		}))
	if tick == 90:
		get_tree().quit()
