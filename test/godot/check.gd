extends SceneTree
## What Godot has made of the plants in res://plants, as JSON: for test/engine-godot.test.js, which holds it against the files.
##   godot --headless --path <project> -s res://check.gd -- <out.json>


func _initialize() -> void:
	check()


func check() -> void:
	await process_frame # (before that nothing is in the tree)
	var told := {}
	for plant in DirAccess.get_directories_at("res://plants"):
		var scene := load("res://plants/%s/%s.glb" % [plant, plant]) as PackedScene
		var one := scene.instantiate() as Node3D
		root.add_child(one)
		var levels := one.find_children("*", "Node3D", true, false).filter(func(node: Node) -> bool: return "distances" in node)[0] as Node3D
		var tells := {"name": one.name, "stands": plain(levels.transform.origin), "distances": plain(levels.get("distances")), "levels": levels.get_children().map(level)}
		one.scale = Vector3.ONE * 2.0
		one.rotation = Vector3(0.3, 1.0, 0.0)
		one.force_update_transform()
		await process_frame
		tells["doubled"] = levels.get_children().map(func(node: Node) -> Array: return shows(parts(node)[0]))
		one.free()
		tells["forest"] = forest(scene)
		told[plant] = tells
	var out := FileAccess.open(OS.get_cmdline_user_args()[0], FileAccess.WRITE)
	out.store_string(JSON.stringify(told))
	out.close()
	quit()


func parts(node: Node) -> Array[MeshInstance3D]:
	var found: Array[MeshInstance3D] = []
	for part: MeshInstance3D in node.find_children("*", "MeshInstance3D", true, false):
		found.append(part)
	return found


func shows(part: GeometryInstance3D) -> Array:
	return [part.visibility_range_begin, part.visibility_range_end]


func level(node: Node) -> Dictionary:
	return {"name": node.name, "parts": parts(node).map(func(part: MeshInstance3D) -> Dictionary:
		var box := part.custom_aabb
		var surfaces := []
		for i in part.mesh.get_surface_count():
			var index: PackedInt32Array = part.mesh.surface_get_arrays(i)[Mesh.ARRAY_INDEX]
			var material := part.mesh.surface_get_material(i) as ShaderMaterial
			var numbers := {}
			for uniform: Dictionary in material.shader.get_shader_uniform_list():
				numbers[uniform["name"]] = plain(material.get_shader_parameter(uniform["name"] as StringName))
			surfaces.append({"material": material.resource_name, "shader": material.shader.resource_path.get_file(), "numbers": numbers, "corners": index.size(), "index": Array(index.slice(0, 600))})
		return {"name": part.name, "shows": shows(part), "box": [plain(box.position), plain(box.end)], "gi": part.gi_mode, "surfaces": surfaces})}


func plain(value: Variant) -> Variant:
	if value is Vector2 or value is Vector3 or value is Vector4 or value is Color:
		var numbers := []
		for i in {TYPE_VECTOR2: 2, TYPE_VECTOR3: 3, TYPE_VECTOR4: 4, TYPE_COLOR: 4}[typeof(value)] as int:
			numbers.append(value[i])
		return numbers
	if value is PackedFloat32Array:
		return Array(value as PackedFloat32Array)
	if value is Texture2D:
		var path := (value as Texture2D).resource_path
		var settings := ConfigFile.new()
		settings.load(path + ".import")
		var image := (value as Texture2D).get_image()
		return {"file": path, "size": [image.get_width(), image.get_height()], "mipmaps": image.has_mipmaps(), "mode": settings.get_value("params", "compress/mode"),
			"high": settings.get_value("params", "compress/high_quality"), "normal": settings.get_value("params", "compress/normal_map"), "detect": settings.get_value("params", "detect_3d/compress_to")}
	return value


## A forest of 300 plants of three sizes in a row, and a camera at its beginning: of each plant how far away it is, for a plant of size 1, its size, and which of the
## nearer levels are handed out for it; and of all that draws them the distance from which that level shows, and how many plants it draws.
func forest(plant: PackedScene) -> Dictionary:
	var script := load(plant.resource_path.get_base_dir().path_join("godot/forest.gd")) as Script
	var trees := script.new() as Node3D
	trees.set("plant", plant)
	var sample := plant.instantiate()
	var last := (sample.find_children("*", "Node3D", true, false).filter(func(node: Node) -> bool: return "distances" in node)[0].get("distances") as PackedFloat32Array)[-1]
	sample.free()
	var places: Array[Transform3D] = []
	for i in 300:
		places.append(Transform3D(Basis(Vector3.UP, i * 1.0).scaled(Vector3.ONE * (0.5 + 0.5 * (i % 3))), Vector3(i * last / 100.0, 0.0, 0.0)))
	trees.call("stand", places)
	root.add_child(trees)
	var camera := Camera3D.new()
	camera.position = Vector3(0.0, 2.0, 0.0)
	root.add_child(camera)
	camera.current = true
	trees.call("_process", 0.0)
	var plants := []
	for cell: Object in trees.get("_cells"):
		var sizes: PackedFloat32Array = cell.get("sizes")
		var levels := range((trees.get("_distances") as PackedFloat32Array).size() - 1).map(func(k: int) -> PackedInt32Array: return trees.call("shown", cell, k, camera.position) as PackedInt32Array)
		for i in sizes.size():
			plants.append([camera.position.distance_to((cell.get("middles") as PackedVector3Array)[i]) / sizes[i], sizes[i], range(levels.size()).filter(func(k: int) -> bool: return i in levels[k])])
	var drawn := []
	for many: MultiMeshInstance3D in trees.get_children(true):
		var material := many.multimesh.mesh.surface_get_material(0) as ShaderMaterial
		drawn.append([(material.get_shader_parameter("range") as Vector2).x, many.multimesh.mesh.get_rid().get_id(), many.multimesh.visible_instance_count if many.multimesh.visible_instance_count >= 0 else many.multimesh.instance_count, many.visible])
	var slack: float = trees.call("_slack")
	trees.free()
	camera.free()
	return {"slack": slack, "plants": plants, "drawn": drawn}
