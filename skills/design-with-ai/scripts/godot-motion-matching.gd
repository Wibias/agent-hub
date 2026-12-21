extends RefCounted
## Pinned debug extension only. Call before the fresh MMCharacter enters the tree.
## Supply a trusted, already baked external library. Never accept arbitrary database bytes.

static func configure(actor: MMCharacter, rig: Skeleton3D, player: AnimationPlayer,
		tree: AnimationTree, root: StringName, library: StringName, report: Callable) -> bool:
	if actor.is_inside_tree() or tree.tree_root != null or not report.is_valid():
		return false
	if rig.get_parent() != actor or player.get_parent() != actor or tree.get_parent() != actor:
		return false
	if rig.find_bone(root) < 0 or not player.has_animation_library(library):
		return false
	var db := player.get_animation_library(library) as MMAnimationLibrary
	if db == null or db.resource_path.get_file().get_basename() != String(library):
		return false
	if db.features.is_empty() or db.db_anim_index.is_empty() or db.node_indices.is_empty():
		return false
	if db.motion_data.is_empty() or db.db_anim_index.size() != db.db_time_index.size():
		return false

	var matcher := MMAnimationNode.new()
	matcher.library = library
	matcher.query_frequency = 5
	matcher.blending_enabled = false
	var graph := AnimationNodeBlendTree.new()
	graph.add_node(&"match", matcher)
	graph.connect_node(&"output", 0, &"match")
	tree.tree_root = graph
	tree.anim_player = tree.get_path_to(player)
	tree.root_motion_track = NodePath(String(rig.name) + ":" + String(root))
	actor.animation_tree = tree
	actor.skeleton = rig
	db.include_cost_results = true
	actor.emit_result_signal = true
	actor.on_query_result.connect(report)
	tree.active = true
	return true
