# `<name>` in Godot

The plant as a scene of Godot: its levels of detail with their materials, each shown at its distance, the last of them an
octahedral impostor, the plant pictured from 256 directions and drawn as one quad that shows the pictures nearest to the camera,
lit by your scene.

It is made for Godot 4.8, for all three of its renderers: Forward+, Mobile and Compatibility.

## Use it

1. Unpack the whole folder `<name>` into your project, anywhere below `res://`, and let Godot import it.
2. Drag `<name>.glb` into a scene.

That is all: `<name>.glb.import` tells Godot to run `godot/plant_import.gd` on the file. If you copy the files by hand, take that
one along, or choose the script yourself: select the `.glb`, and in the *Import* dock set *Import Script > Path* to
`godot/plant_import.gd`, *Meshes > Generate LODs* off and *glTF > Embedded Image Handling* to *Discard All Textures*, then *Reimport*.

The pictures of the plant's materials appear in `godot/textures`, as textures of the project like any other: what you change in their
import settings stays.

## A forest

1. Add a `MultiMeshInstance3D` and let *MultiMesh > Populate Surface* scatter any mesh over your ground, with random turns and sizes.
2. Give the node the script `godot/forest.gd`, and drag `<name>.glb` into its *Plant*.

Or by code:

```gdscript
var forest: Node = preload("res://<name>/godot/forest.gd").new()
forest.plant = preload("res://<name>/<name>.glb")
forest.stand(places) # an Array[Transform3D]: where each foot stands, its turn, lean and size
add_child(forest)
```

Far plants are one draw call for each stretch of the forest; near the camera they are the plant's real levels.

## Good to know

- One unit is a metre. The plant stands at the origin, sunk a little into the ground at y = 0. Every copy can have its own turn, lean
  and size, also an uneven one: its levels change farther away the larger it is.
- The levels change where they do in SeedThree, in metres from the camera, for a lens of 50 degrees; they hand over to each other pixel by
  pixel. `REACH` at the top of `plant_import.gd` moves all of them: set it, then *Reimport* the `.glb`.
- Tell the plant how far the shadows of your sun reach, if it is not Godot's 100 metres (*Directional Shadow > Max Distance* of the
  light): `SHADOW_DISTANCE`, beside `REACH`, 0 for a sun without shadows. Past that no shadow map darkens a crown's far side, and an
  estimate from its shape does.
- The light on the leaves is SeedThree's own, in the `light()` of the shaders: every lamp shines on them and through them.
- Temporal antialiasing (TAA, FSR 2) smooths the dithers that draw needles, the hand-over between levels, and the change from one of the
  impostor's pictures to the next. Without it they stand still, a little grainy. MSAA smooths boughs, but not the edges of leaves.
- In the Compatibility renderer everything that a lamp with shadows shines on is brighter than in the other two, the ground like the
  plants: Godot adds such light in sRGB there. And near leaves shade themselves more, up to a fifth: 6 instead of 2 for the *Normal Bias*
  of the sun's shadow makes them as bright as the rest.
- `snow` in the material of the impostor lays snow on it, 0 to 1. The nearer levels do not have it.
- The impostor's two pictures take 6 and 22 MB of video memory, four times that with views of 256 texels. The second one is left
  uncompressed: block compression bends the normals in it by several degrees.
- What is not there: wind, collision, light through petals.
