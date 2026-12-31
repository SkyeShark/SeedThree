@tool
extends Node3D
## The levels of detail of a SeedThree plant. Each shows from its distance on, and the distances grow with the plant: a copy twice as
## large keeps its leaves twice as far.

## Metres from the camera from which each level shows, for a plant of size 1.
@export var distances: PackedFloat32Array

var _size := 1.0


func _notification(what: int) -> void:
	if what == NOTIFICATION_ENTER_TREE:
		set_notify_transform(true)
	if what == NOTIFICATION_ENTER_TREE or what == NOTIFICATION_TRANSFORM_CHANGED:
		var size := pow(absf(global_basis.determinant()), 1.0 / 3.0)
		if not is_equal_approx(size, _size):
			fit(size)


## Shows the levels as a plant of this size needs them. (Around each distance both levels are there: their shaders hand over pixel by
## pixel, over a tenth of the way.)
func fit(size: float) -> void:
	_size = size
	for i in mini(get_child_count(), distances.size()):
		for part: GeometryInstance3D in get_child(i).find_children("*", "GeometryInstance3D", true, false):
			part.visibility_range_begin = distances[i] * size * 0.95
			part.visibility_range_end = distances[i + 1] * size * 1.05 if i + 1 < distances.size() else 0.0
