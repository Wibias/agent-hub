extends RefCounted

const GAITS := ["Idle_relaxed", "Walk_forwards", "Run_jog_forwards"]
const ACTIONS := ["Jump_take_off", "Jump_in_the_air", "Jump_landing"]


static func convert(source: Node3D, key: String, rig: Skeleton3D, path: NodePath) -> Animation:
	var player := source.get_node_or_null("AnimationPlayer") as AnimationPlayer
	var root := source.find_child("root", true, false) as Node3D
	if not player or not player.has_animation(key) or not root or rig.get_bone_count() != 66:
		return null
	var clip := player.get_animation(key).duplicate() as Animation
	var nodes := root.find_children("*", "Node3D", true, false)
	nodes.push_front(root)
	if nodes.size() != rig.get_bone_count():
		return null
	var seen := {}
	for node: Node3D in nodes:
		var b := rig.find_bone(node.name)
		if b < 0 or seen.has(b) or not node.scale.is_equal_approx(Vector3.ONE):
			return null
		seen[b] = true
		var parent := rig.get_bone_parent(b)
		if parent >= 0 and rig.get_bone_name(parent) != node.get_parent().name:
			return null
		var src := source.get_path_to(node)
		for kind in [Animation.TYPE_POSITION_3D, Animation.TYPE_ROTATION_3D]:
			var t := clip.find_track(src, kind)
			if t < 0:
				t = clip.add_track(kind)
				clip.track_insert_key(t, 0, node.position if kind == Animation.TYPE_POSITION_3D else node.quaternion)
			clip.track_set_path(t, NodePath("%s:%s" % [path, node.name]))
	if clip.get_track_count() != 2 * nodes.size():
		return null
	var hips := clip.find_track(NodePath("%s:pelvis" % path), Animation.TYPE_POSITION_3D)
	var travel := clip.find_track(NodePath("%s:root" % path), Animation.TYPE_POSITION_3D)
	if hips < 0 or travel < 0 or clip.track_get_key_count(travel) != 1:
		return null
	if key in GAITS:
		# The static root maps local -Y to model +Z. Leave sway and lift on the pelvis.
		var distance := clip.position_track_interpolate(hips, 0).y - clip.position_track_interpolate(hips, clip.length).y
		if key != GAITS[0]:
			if distance <= 0.1:
				return null
			clip.position_track_insert_key(travel, clip.length, Vector3.BACK * distance)
			for i in clip.track_get_key_count(hips):
				var pos: Vector3 = clip.track_get_key_value(hips, i)
				pos.y += distance * clip.track_get_key_time(hips, i) / clip.length
				clip.track_set_key_value(hips, i, pos)
		clip.loop_mode = Animation.LOOP_LINEAR
	return clip


static func bake(model: Node3D, rig: Skeleton3D, player: AnimationPlayer) -> MMDatabase:
	var db := MMDatabase.new()
	db.schema = MMSchema.new()
	db.schema.root_bone = &"root"
	db.schema.hips_bone = &"pelvis"
	db.schema.left_foot_bone = &"foot_l"
	db.schema.right_foot_bone = &"foot_r"
	db.schema.pose_bones = PackedStringArray(["foot_l", "foot_r"])
	for key in GAITS:
		db.clips.append(MMClip.new(key))
	var error := db.bake(rig, player, model)
	if error != "" or not db.is_baked() or db.seg_anim != PackedStringArray(GAITS):
		return null
	return db


static func bind_actor(body: CharacterBody3D, rig: Skeleton3D, player: AnimationPlayer,
		db: MMDatabase) -> MMCharacterController:
	if body.is_inside_tree() or not db or not db.is_baked() or not body.is_ancestor_of(rig):
		return null
	for key in GAITS + ACTIONS:
		if not player.has_animation(key):
			return null
	var control := MMCharacterController.new()
	control.input_mode = MMCharacterController.InputMode.MANUAL
	control.jump_start_animation = ACTIONS[0]
	control.jump_air_animation = ACTIONS[1]
	control.jump_land_animation = ACTIONS[2]
	body.add_child(control)
	var mm := MotionMatcher.new()
	mm.auto_bake_at_runtime = false
	mm.databases.append(db)
	rig.add_child(mm)
	mm.animation_player = mm.get_path_to(player)
	mm.trajectory_source = mm.get_path_to(control)
	var feet := MMFootIK.new()
	feet.left_thigh = &"thigh_l"
	feet.left_calf = &"calf_l"
	feet.left_foot = &"foot_l"
	feet.right_thigh = &"thigh_r"
	feet.right_calf = &"calf_r"
	feet.right_foot = &"foot_r"
	feet.hips_bone = &"pelvis"
	rig.add_child(feet)
	rig.modifier_callback_mode_process = Skeleton3D.MODIFIER_CALLBACK_MODE_PROCESS_PHYSICS
	return control
