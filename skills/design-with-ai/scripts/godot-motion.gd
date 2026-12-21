extends RefCounted
## Attach to a fresh, inactive AnimationTree and a sibling AnimationPlayer.
## Advance the returned graph manually on physics ticks.

static func configure(tree: AnimationTree, player: AnimationPlayer,
		first: StringName, second: StringName, seconds: float) -> AnimationNodeStateMachinePlayback:
	if tree.active or tree.tree_root != null or tree.get_parent() != player.get_parent():
		return null
	if not player.has_animation(first) or not player.has_animation(second) or first == second:
		return null
	if not is_finite(seconds) or seconds <= 0.0:
		return null
	var graph := AnimationNodeStateMachine.new()
	var a := AnimationNodeAnimation.new()
	var b := AnimationNodeAnimation.new()
	a.animation = first
	b.animation = second
	graph.add_node(&"From", a)
	graph.add_node(&"To", b)
	var edge := AnimationNodeStateMachineTransition.new()
	edge.xfade_time = seconds
	graph.add_transition(&"From", &"To", edge)
	tree.anim_player = tree.get_path_to(player)
	tree.tree_root = graph
	tree.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	tree.active = true
	var playback: AnimationNodeStateMachinePlayback = tree.get("parameters/playback")
	playback.start(&"From")
	return playback


static func release(tree: AnimationTree, simulator: PhysicalBoneSimulator3D) -> bool:
	if not tree.active or not simulator.active or simulator.is_simulating_physics():
		return false
	var count := 0
	for child in simulator.get_children():
		if child is PhysicalBone3D:
			if child.get_bone_id() < 0:
				return false
			count += 1
	if count == 0:
		return false
	tree.active = false
	simulator.physical_bones_start_simulation()
	if not simulator.is_simulating_physics():
		tree.active = true
		return false
	return true


static func reset(tree: AnimationTree, simulator: PhysicalBoneSimulator3D) -> void:
	simulator.physical_bones_stop_simulation()
	tree.active = true
	var playback: AnimationNodeStateMachinePlayback = tree.get("parameters/playback")
	playback.start(&"From")
	tree.advance(0.0)
