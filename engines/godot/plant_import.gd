@tool
extends EditorScenePostImport
## Makes the scene of a SeedThree plant out of its .glb: every level of detail with its materials, shown at its distance, the last of
## them the octahedral impostor. Godot runs it whenever it imports the .glb, because <name>.glb.import beside that names it as the
## import script. After a change here, select the .glb and press Reimport in the Import dock.

const REACH := 1.0 ## A factor on the distances at which the levels change: less is faster, more is finer.
const SHADOW_DISTANCE := 100.0 ## How far the shadows of your sun reach, metres: Directional Shadow > Max Distance of the light. 0: it casts none.

const EVEN := {"cosines": [-1.0, -0.75, -0.5, -0.25, 0.5, 1.0], "values": [1.0, 1.0, 1.0, 1.0, 1.0, 1.0]}

var _plant: Dictionary # the numbers of <name>_impostor.json
var _gltf: Dictionary # what the .glb says,
var _file: FileAccess # its file,
var _data: int # and where the numbers and pictures in it begin
var _pack: String # the folder of the pack,
var _home: String # and that of this script


func _post_import(scene: Node) -> Object:
	_pack = get_source_file().get_base_dir()
	_home = (get_script() as Script).resource_path.get_base_dir()
	var beside := get_source_file().get_basename() + "_impostor.json"
	_plant = JSON.parse_string(FileAccess.get_file_as_string(beside)) if FileAccess.file_exists(beside) else {}
	if _plant.get("format") != "seedthree-impostor" or _plant["version"] != 2.0:
		push_error("SeedThree: this needs %s, the numbers of the plant, as its engine pack holds them" % beside)
		return scene
	_file = FileAccess.open(get_source_file(), FileAccess.READ)
	_file.seek(12)
	var length := _file.get_32()
	_file.seek(20)
	_gltf = JSON.parse_string(_file.get_buffer(length).get_string_from_utf8())
	_data = 28 + length

	# the levels, however many; the last is the impostor's. (One whose range is empty is never shown.)
	var levels: Array[Node3D] = []
	var distances := PackedFloat32Array()
	var names: Array = _plant["nodes"]
	var at: Array = _plant["distances"]
	for i in names.size():
		var level := scene.find_child((names[i] as String).validate_node_name(), true, false) as Node3D
		if not level:
			push_error("SeedThree: %s has no level %s" % [get_source_file(), names[i]])
			return scene
		if i + 1 < names.size() and at[i] == at[i + 1]:
			level.free()
			continue
		levels.append(level)
		distances.append((at[i] as float) * REACH)
		level.get_parent().move_child(level, levels.size() - 1)
	var last := levels.size() - 1

	# All levels have the same box about the middle of the plant: from there Godot measures how far away they are.
	var center := _vector(_plant["center"])
	var half := Vector3.ZERO
	for level: Node3D in levels.slice(0, last):
		for part: MeshInstance3D in level.find_children("*", "MeshInstance3D", true, false):
			for corner in 8:
				half = half.max((part.mesh.get_aabb().get_endpoint(corner) - center).abs())
	var box := AABB(center - half, half * 2.0)
	var taken := {} # meshes: each level needs its own, for it has materials of its own
	for i in last:
		var made := {} # the materials of this level
		for part: MeshInstance3D in levels[i].find_children("*", "MeshInstance3D", true, false):
			if taken.has(part.mesh):
				part.mesh = part.mesh.duplicate() as Mesh
			taken[part.mesh] = true
			for surface in part.mesh.get_surface_count():
				var called := part.mesh.surface_get_material(surface).resource_name
				if not made.has(called):
					made[called] = _part_material(called, Vector2(distances[i], distances[i + 1]))
				part.mesh.surface_set_material(surface, made[called] as Material)
			_place(part, box)
	for card in levels[last].get_children():
		card.free()
	var quad := MeshInstance3D.new()
	quad.name = "%s_impostor" % names[-1]
	quad.mesh = _quad(center, _plant["radius"] as float)
	quad.mesh.surface_set_material(0, _impostor_material(distances[last]))
	_place(quad, box)
	levels[last].add_child(quad)
	quad.owner = scene

	var plant := levels[0].get_parent()
	plant.set_script(load(_home.path_join("plant.gd")))
	plant.set("distances", distances)
	plant.call("fit", 1.0)
	scene.name = get_source_file().get_file().get_basename()
	return scene


func _place(part: GeometryInstance3D, box: AABB) -> void:
	part.custom_aabb = box
	part.gi_mode = GeometryInstance3D.GI_MODE_DISABLED # (it takes the light of global illumination, but to that a crown would be a solid block)


## The impostor's quad. Its corners only say which corner they are, the shader puts them in their places.
func _quad(center: Vector3, radius: float) -> ArrayMesh:
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	var spots := PackedVector3Array()
	var corners := PackedVector2Array([Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)])
	for corner in corners:
		spots.append(center + Vector3(corner.x * 2.0 - 1.0, corner.y * 2.0 - 1.0, 0.0) * radius)
	arrays[Mesh.ARRAY_VERTEX] = spots
	arrays[Mesh.ARRAY_NORMAL] = PackedVector3Array([Vector3.BACK, Vector3.BACK, Vector3.BACK, Vector3.BACK])
	arrays[Mesh.ARRAY_TEX_UV] = corners
	arrays[Mesh.ARRAY_INDEX] = PackedInt32Array([0, 2, 1, 0, 3, 2])
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return mesh


# ---- materials ----

func _impostor_material(from: float) -> ShaderMaterial:
	# (block compression would bend the normals in the second picture by several degrees)
	var albedo := _imported(_pack.path_join(_plant["albedo"] as String), {"compress/mode": 2, "compress/high_quality": true})
	var normal_depth := _imported(_pack.path_join(_plant["normalDepth"] as String), {"compress/mode": 0})
	var limbs: Variant = _plant.get("limbs", false) # (true, or "bare")
	return _material("impostor", "%s_impostor" % (_plant["nodes"] as Array)[-1], {
		"center": _vector(_plant["center"]), "radius": _plant["radius"], "range": Vector2(from, 0.0),
		"albedo": albedo, "normal_depth": normal_depth,
		"views": Vector3(_plant["grid"] as float, _plant["frameSize"] as float, _plant["maxMip"] as float),
		"limbs": 2.0 if limbs is String else 1.0 if limbs else 0.0,
		"cover_gain": _plant["coverGain"], "rough": Vector2(_plant["roughness"] as float, _plant["farRoughness"] as float),
		"transmission": _vector(_plant["transmission"]), "shadow_floor": _plant.get("shadowFloor", 0.0), "glow": _glow(_plant.has("crownGlow")),
	}, _plant["translucency"] as Dictionary, _plant["tone"] as Dictionary)


## The material of a part of the nearer levels, by its name in the .glb.
func _part_material(called: String, shown: Vector2) -> ShaderMaterial:
	var index := 0
	while _gltf["materials"][index].get("name") != called:
		index += 1
	var from: Dictionary = _gltf["materials"][index]
	var look: Dictionary = from.get("pbrMetallicRoughness", {})
	var extras: Dictionary = from.get("extras", {})
	var light: Dictionary = from.get("extensions", {}).get("KHR_materials_diffuse_transmission", {})
	var own: Dictionary = extras.get("lightThrough", {}) # (leaves unlike a broad leaf bring numbers of their own)
	var cut: bool = from.get("alphaMode") == "MASK"
	var share: float = extras.get("byShare", 0.0)
	var haze: Dictionary = extras.get("alphaHaze", {"level": 99.0, "low": 1.0, "high": 1.0})
	var cuts := PackedFloat32Array(extras["alphaCutoffs"] as Array if extras.has("alphaCutoffs") and not share else [from.get("alphaCutoff", 0.5)])
	var deepest := cuts.size() - 1
	while cuts.size() < 12:
		cuts.append(cuts[-1])
	# Leaves on cards have the crown's normals. A card that is one leaf is lit by its own lean close by; not where two cross each other for
	# one leaf (the one would be bright, the other dark), nor where a card pictures a whole twig or a tuft of needles.
	var card := cut and not light.is_empty()
	var single := card and own.is_empty() and not share and not extras.has("tone") and not _stand_crossed(index)
	var factor := 0.7 * (light.get("diffuseTransmissionFactor", 0.0) as float) # (0.7: how thick a leaf is on average)

	var numbers := {
		"center": _vector(_plant["center"]), "radius": _plant["radius"], "range": shown,
		"tint": _vector(look.get("baseColorFactor", [1.0, 1.0, 1.0])), "rough": look.get("roughnessFactor", 1.0),
		"transmission": _vector(own["color"]) if own else _vector(light.get("diffuseTransmissionColorFactor", [1.0, 1.0, 1.0])) * factor,
		"cut_out": cut, "cuts": cuts, "deepest": float(deepest), "haze": Vector3(haze["level"] as float, haze["low"] as float, haze["high"] as float),
		"shadow_cut": extras.get("alphaShadow", 1.0), "by_share": share, "card": card, "single": single,
		"shadow_floor": extras.get("shadowFloor", 0.0), "glow": _glow(card and own.is_empty()),
	}
	for picture: Array in [
			["color_picture", "color", look.get("baseColorTexture"), {}], ["relief_picture", "relief", from.get("normalTexture"), {"compress/normal_map": 1}],
			["rough_picture", "roughness", look.get("metallicRoughnessTexture"), {}], ["light_picture", "light", light.get("diffuseTransmissionColorTexture"), {}]]:
		if picture[2] != null:
			var path := _written(picture[2]["index"] as int, "%s_%s" % [called, picture[1]])
			numbers[picture[0]] = _imported(path, {"compress/mode": 2}.merged(picture[3] as Dictionary))
	return _material("plant_two_sided" if from.get("doubleSided", false) else "plant", called, numbers,
			own if own else _plant["translucency"] as Dictionary, extras.get("tone", EVEN) as Dictionary)


func _material(shader: String, called: String, numbers: Dictionary, through: Dictionary, tone: Dictionary) -> ShaderMaterial:
	var material := ShaderMaterial.new()
	material.resource_name = called
	material.shader = load(_home.path_join("shaders/%s.gdshader" % shader))
	for key: String in numbers:
		material.set_shader_parameter(key, numbers[key])
	var at: Array = tone["cosines"]
	var values: Array = tone["values"]
	for i in 3:
		material.set_shader_parameter(["tone_a", "tone_b", "tone_c"][i] as String, Vector4(at[2 * i] as float, values[2 * i] as float, at[2 * i + 1] as float, values[2 * i + 1] as float))
	var mean := 0.0 # over all directions
	for i in 5:
		mean += ((at[i + 1] as float) - (at[i] as float)) * ((values[i] as float) + (values[i + 1] as float)) / 4.0
	material.set_shader_parameter("tone_mean", mean)
	material.set_shader_parameter("translucency", Vector4(through["ambient"] as float, through["distortion"] as float, through["power"] as float, through["scale"] as float))
	material.set_shader_parameter("crown_opacity", 0.0 if _plant.get("limbs", false) else _plant.get("opacity", 0.5)) # (0: no crown, but a few clear limbs)
	material.set_shader_parameter("shadow_distance", SHADOW_DISTANCE)
	return material


func _vector(numbers: Array) -> Vector3:
	return Vector3(numbers[0] as float, numbers[1] as float, numbers[2] as float)


## What the leaves in the sun throw on the others, for leaves lit as many.
func _glow(many: bool) -> Vector4:
	var color := _vector(_plant.get("crownGlow", [0.0, 0.0, 0.0]))
	return Vector4(color.x, color.y, color.z, 1.0) if many else Vector4.ZERO


## Whether the leaves of a material are pairs of cards, the second across the first.
func _stand_crossed(material: int) -> bool:
	for mesh: Dictionary in _gltf["meshes"]:
		for part: Dictionary in mesh["primitives"]:
			if part.get("material", -1) != material:
				continue
			var accessor: Dictionary = _gltf["accessors"][part["attributes"]["POSITION"]]
			var view: Dictionary = _gltf["bufferViews"][accessor["bufferView"]]
			var pairs := mini(floori((accessor["count"] as float) / 8.0), 60)
			_file.seek(_data + (view.get("byteOffset", 0.0) as int) + (accessor.get("byteOffset", 0.0) as int))
			var xyz := _file.get_buffer(pairs * 8 * 12).to_float32_array()
			var crossed := 0
			for i in pairs:
				var p: Array[Vector3] = []
				for k in 8:
					p.append(Vector3(xyz[i * 24 + k * 3], xyz[i * 24 + k * 3 + 1], xyz[i * 24 + k * 3 + 2]))
				var one := (p[2] - p[0]).cross(p[3] - p[1]).normalized()
				var other := (p[6] - p[4]).cross(p[7] - p[5]).normalized()
				var apart := ((p[0] + p[1] + p[2] + p[3]) - (p[4] + p[5] + p[6] + p[7])).length() / 4.0
				crossed += 1 if apart < 0.05 * p[0].distance_to(p[2]) and absf(one.dot(other)) < 0.3 else 0
			return crossed * 2 > pairs
	return false


# ---- pictures ----

## Writes a picture of the .glb into a file of its own, and returns its path.
func _written(texture: int, called: String) -> String:
	var image: Dictionary = _gltf["images"][_gltf["textures"][texture]["source"]]
	var view: Dictionary = _gltf["bufferViews"][image["bufferView"]]
	_file.seek(_data + (view.get("byteOffset", 0.0) as int))
	var bytes := _file.get_buffer(view["byteLength"] as int)
	var path := _home.path_join("textures/%s.%s" % [called, "jpg" if image.get("mimeType") == "image/jpeg" else "png"])
	if not FileAccess.file_exists(path) or FileAccess.get_file_as_bytes(path) != bytes:
		DirAccess.make_dir_recursive_absolute(path.get_base_dir())
		var out := FileAccess.open(path, FileAccess.WRITE)
		out.store_buffer(bytes)
		out.close()
		EditorInterface.get_resource_filesystem().update_file(path)
		if FileAccess.file_exists(path + ".import"):
			_import(path, {}) # (another picture than before, with the settings it had)
	return path


## The texture that Godot makes of a picture. The first time it is imported with these options; what you change in the Import dock stays.
func _imported(path: String, options: Dictionary) -> Texture2D:
	var settings := ConfigFile.new()
	if settings.load(path + ".import") != OK or not settings.get_value("params", "mipmaps/generate", false) or not ResourceLoader.exists(path):
		_import(path, options.merged({
			"mipmaps/generate": true, "detect_3d/compress_to": 0, "compress/normal_map": 2, "roughness/mode": 1, "process/fix_alpha_border": false}))
	return load(path) as Texture2D


func _import(path: String, options: Dictionary) -> void:
	EditorImportPlugin.new().append_import_external_resource(path, options, "texture")
