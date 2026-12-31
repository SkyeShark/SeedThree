# `<name>` in Unreal

A script that makes one static mesh out of the files beside this folder: the plant's levels of detail, the last of them an
octahedral impostor, the plant pictured from 256 directions and drawn as one quad that shows the pictures nearest to the
camera, lit by your level; and its materials and textures.

It needs Unreal Engine 5.7 or newer, with Substrate or without.

It was run in Unreal 5.9.0, in a new project as the editor sets one up, without a window and with Windows' software renderer: the
script makes the plant and brings it up to date, both materials compile, the levels change where they should, and the impostor
stands where the plant stands, with its light and its shadow, also turned, leaning, at another size and as foliage instances.
On a graphics card a stand of 216 such trees and shrubs was filmed through all their levels, with 11,955 impostors on the hills
round it. With Lumen only one oak was seen. **Nobody has used it in 5.7 and 5.8 yet**: for these two the calls of the script were
checked against Epic's pages of the Python API.

## Make the plant

1. Python has to be on: open *Edit > Plugins*, tick *Python Editor Script Plugin* (under *Scripting*), and restart the editor.
2. Choose *Tools > Execute Python Script* and pick `make_plant.py` where it lies in this pack: it takes the files beside its
   folder. Or type its path into the console: `py "<path>/unreal/make_plant.py"`. A second path, that of another pack's folder,
   makes the plant of that one.
3. The plant is the static mesh `<name>` in the content folder `SeedThree/<name>`. Drag it into a level, or into the list of the
   *Foliage* mode.

The first plant takes longest, because the shaders of two materials have to compile, `M_SeedThree_Plant` and
`M_SeedThree_Impostor`; those of all plants are instances of them. After that a small plant takes seconds, an oak some minutes. Do
the same again when you have saved the plant anew: everything is updated in its place.

Without a window: `UnrealEditor-Cmd <project> -ExecutePythonScript="<path>/unreal/make_plant.py" -unattended -RenderOffscreen`.
As a commandlet (`-run=pythonscript`) it does not work: that has no tools for static meshes.

## Good to know

- A metre is 100 units. The plant stands at the origin, sunk a little into the ground at z = 0. Every copy can have its own turn,
  lean and size, also an uneven one.
- The levels change where they do in SeedThree, for a lens of 50 degrees, and fade into each other by a dither. Move them in the
  static mesh, under *Screen Size* of each LOD. Nanite is off: it would replace them.
- The plant asks where the sun stands: that is the directional light with *Atmosphere Sun Light* on. Twig cards and impostor shade
  themselves less than the leaves they picture, and how much less depends on it.
- Leaves are lit by Unreal's *Two Sided Foliage*, which sends light through a leaf by a rule of its own. Three rows of numbers at
  the top of the script bring it near to SeedThree's light: the sunlit side of an oak came out 0.85 to 1.15 times as bright as in
  the app. The plant's materials have them as `OneLeaf` and `ManyLeaves`, the impostor's as `Leaves`.
- How much of the sky a crown keeps from its own inside, and what its sunlit leaves throw on the others, is left to Lumen. Without
  Lumen a movable sky light with *Cast Shadows* keeps some of the sky out, but only up to 200 metres from the camera: crowns beyond
  stand lighter than those before (`r.AOMaxViewDistance` moves that limit). With *Cast Shadows* off it reaches every leaf, near and
  far alike: the shade in an oak or a pine was then 1.3 to 1.8 times as bright as in the app, and a weaker sky light helps.
- At its switch the impostor was 0.8 to 1.2 times as bright as the level before it, on an oak, a hydrangea, a loblolly pine and a
  saguaro; the pine's was 1.4 times as bright with the sun behind it. `Tone0` and `Tone1` in its material instance turn it up or
  down.
- The impostor turns toward the camera by World Position Offset. It is on unless you change it: leave *Evaluate World Position
  Offset* on and *World Position Offset Disable Distance* at 0, on the plants and in a foliage type.
- Virtual shadow maps draw anew in every frame whatever a material moves, and the impostor's turns it toward the one who looks.
  The plants themselves stand still: set *Shadow Cache Invalidation Behavior* to *Rigid* on them, and in the settings of a
  foliage type.
- Needles and spines, and the change from one of the impostor's pictures to the next, are drawn by a dither. Temporal
  antialiasing (TSR, TAA) makes them smooth; without it they are grainy.
- *Movie Render Queue* draws every plant in its nearest level, however far away. Add *Game Overrides* to its settings and switch
  *Use LODZero* off there, and the levels change as in the game.
- `Snow` in `M_SeedThree_Impostor` lays snow on every impostor, 0 to 1. The nearer levels do not have it.
- The impostor's two pictures take 6 and 22 MB, four times that with views of 256 texels. The second one is left uncompressed:
  block compression bends the normals in it by several degrees.
- What is not there: wind, collision, lightmaps (use lights that are not static), light through petals, and most of the golden rim
  that a cactus's spines have against the sun. VR, mobile renderers and hardware ray tracing are untried.
