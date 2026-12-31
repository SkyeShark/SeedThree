@tool
extends MultiMeshInstance3D
## A forest of one SeedThree plant. It stands where the instances of this node's MultiMesh stand, each with its own turn, lean and size:
## fill that with the editor's MultiMesh > Populate Surface (any mesh will do, it is not drawn). Or plant it by code, with stand().
##
## Every plant shows the level that its distance asks for. The impostors stand in cells that never change; the nearer levels are handed
## out anew when the camera has moved on.

## The plant: its .glb.
@export var plant: PackedScene:
	set(value):
		plant = value
		_levels.clear()
		set_process(true)


class Part: # of a level: a mesh, where it stands in the plant, and its box
	var mesh: Mesh
	var stands: Transform3D
	var box: AABB


class Cell: # plants that stand together, and what draws them
	var places: Array[Transform3D] = []
	var middles := PackedVector3Array() # of the plants, in the world
	var sizes := PackedFloat32Array()
	var box := AABB() # about the middles
	var near := {} # level -> what draws its parts


var _places: Array[Transform3D] = []
var _of: MultiMesh # what they were read from
var _levels: Array[Array] = [] # of Part; the impostor last
var _distances := PackedFloat32Array()
var _cells: Array[Cell] = []
var _stood: Transform3D # where this node stood when the cells were made,
var _seen := Vector3.INF # and from where the nearer levels were handed out


## Plants the forest at these places: where each foot stands, its turn, lean and size.
func stand(places: Array[Transform3D]) -> void:
	_places = places
	_of = multimesh
	_levels.clear()


func _process(_delta: float) -> void:
	if multimesh != _of:
		_of = multimesh
		_places = []
		for i in multimesh.instance_count if multimesh else 0:
			_places.append(multimesh.get_instance_transform(i))
		_levels.clear()
	if not plant or not _places or not is_visible_in_tree():
		return
	if not _levels or global_transform != _stood:
		_grow()
	var viewport := get_viewport()
	if Engine.is_editor_hint():
		viewport = Engine.get_singleton(&"EditorInterface").call("get_editor_viewport_3d") as Viewport
	var camera := viewport.get_camera_3d()
	if camera and _levels and camera.global_position.distance_to(_seen) > _slack():
		_seen = camera.global_position
		for cell in _cells:
			for level in _levels.size() - 1:
				_hand_out(cell, level, shown(cell, level, _seen))


## How far the camera may move before the nearer levels are handed out anew: so much more of them are there than it sees.
func _slack() -> float:
	return _distances[1] * 0.15 if _distances.size() > 1 else INF


func _grow() -> void:
	_stood = global_transform
	_seen = Vector3.INF
	_cells.clear()
	_levels.clear()
	for child in get_children(true):
		if child.has_meta(&"seedthree"):
			child.free()
	layers = 0 # (this node's own mesh is not drawn)

	var one := plant.instantiate() as Node3D
	var levels: Node = null
	for node: Node in [one] + one.find_children("*", "Node3D", true, false):
		levels = node if not levels and "distances" in node else levels
	if not levels:
		push_error("SeedThree: %s is no plant of an engine pack" % plant.resource_path)
		one.free()
		set_process(false) # (until it is given another)
		return
	_distances = levels.get("distances")
	for i in _distances.size():
		var parts: Array[Part] = []
		for from: MeshInstance3D in levels.get_child(i).find_children("*", "MeshInstance3D", true, false):
			var part := Part.new()
			part.mesh = from.mesh
			part.box = from.custom_aabb
			var node: Node3D = from
			while node != one:
				part.stands = node.transform * part.stands
				node = node.get_parent() as Node3D
			parts.append(part)
		_levels.append(parts)
	one.free()

	var impostor: Part = _levels[-1][0]
	var wide := maxf(_distances[-1] * 0.5, 1.0)
	var cells := {}
	for place in _places:
		var stands := global_transform * place * impostor.stands
		var middle := stands * impostor.box.get_center()
		var key := Vector3i((middle / wide).floor())
		if not cells.has(key):
			cells[key] = Cell.new()
			_cells.append(cells[key] as Cell)
		var cell: Cell = cells[key]
		cell.box = cell.box.expand(middle) if cell.places else AABB(middle, Vector3.ZERO)
		cell.places.append(place)
		cell.middles.append(middle)
		cell.sizes.append(pow(absf(stands.basis.determinant()), 1.0 / 3.0))
	for cell in _cells:
		var drawn := _drawn(cell, impostor)
		for i in cell.places.size():
			drawn.multimesh.set_instance_transform(i, cell.places[i] * impostor.stands)


## What draws a part of the plants of a cell.
func _drawn(cell: Cell, part: Part) -> MultiMeshInstance3D:
	var made := MultiMeshInstance3D.new()
	made.multimesh = MultiMesh.new()
	made.multimesh.transform_format = MultiMesh.TRANSFORM_3D
	made.multimesh.mesh = part.mesh
	made.multimesh.instance_count = cell.places.size()
	made.custom_aabb = cell.places[0] * part.stands * part.box
	for place in cell.places:
		made.custom_aabb = made.custom_aabb.merge(place * part.stands * part.box)
	made.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	made.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF # (another plant in an instance's place has not moved there)
	made.cast_shadow = cast_shadow
	made.set_meta(&"seedthree", true)
	add_child(made, false, Node.INTERNAL_MODE_BACK)
	return made


## Those of a cell's plants whose nearer level (0 the nearest) may be seen from within _slack() of a place. (Which of them are, the shaders know.)
func shown(cell: Cell, level: int, from: Vector3) -> PackedInt32Array:
	var found := PackedInt32Array()
	var slack := _slack()
	var largest := 0.0
	for size in cell.sizes:
		largest = maxf(largest, size)
	if from.distance_to(from.clamp(cell.box.position, cell.box.end)) < _distances[level + 1] * 1.05 * largest + slack:
		for i in cell.places.size():
			var away := from.distance_to(cell.middles[i])
			if away < _distances[level + 1] * 1.05 * cell.sizes[i] + slack and away > _distances[level] * 0.95 * cell.sizes[i] - slack:
				found.append(i)
	return found


func _hand_out(cell: Cell, level: int, plants: PackedInt32Array) -> void:
	if plants and not cell.near.has(level):
		cell.near[level] = _levels[level].map(func(part: Part) -> MultiMeshInstance3D: return _drawn(cell, part))
	for k in _levels[level].size() if cell.near.has(level) else 0:
		var drawn: MultiMeshInstance3D = cell.near[level][k]
		var part: Part = _levels[level][k]
		drawn.visible = not plants.is_empty()
		drawn.multimesh.visible_instance_count = plants.size()
		for i in plants.size():
			drawn.multimesh.set_instance_transform(i, cell.places[plants[i]] * part.stands)
