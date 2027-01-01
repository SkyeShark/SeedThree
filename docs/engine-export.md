# Plants in other engines

Three buttons at the foot of the app's panel save a plant:

- **Download .glb**: every level of detail in one glTF file.
- **Download engine pack (.zip)**: the same levels with materials that say in plain glTF what the app draws, a far impostor
  baked for engines, its pictures and numbers as files of their own, and a folder per engine with what that engine needs to
  draw it.
- **Download web pack (.zip)**: a folder for a web page, with all it takes to show the plant there ([below](#the-web-pack)).

In the headless API the packs are `exportEnginePack({ renderer, group, assets, name, frameSize })` and `exportWebPack()` with the same
arguments ([`src/api/README.md`](../src/api/README.md)); both return `{ name, files, zip }`. The engine pack:

```
White_Oak_seed1/
  White_Oak_seed1.glb                         every level, the impostor's atlases in the last
  White_Oak_seed1_impostor_albedo.png         the impostor's two atlases
  White_Oak_seed1_impostor_normal_depth.png
  White_Oak_seed1_impostor.json               its layout and numbers
  three/   README.md  index.html  impostor-loader.js
  unreal/  README.md  make_plant.py  Shaders/
  godot/   README.md  plant_import.gd  plant.gd  forest.gd  shaders/
  White_Oak_seed1.glb.import                  tells Godot how to import the .glb
```

## The .glb

One unit is a metre, y is up. The plant's foot is the origin of its root node, which sinks it a little into the ground at
y = 0 (by its `matrix`, the way three's exporter writes it). The levels are sibling nodes `White_Oak_LOD0`, `_LOD1`, `_LOD2`,
`_LOD3`, tied together by the glTF extension `MSFT_lod`. The last is the impostor: for a reader that knows no better, two crossed
cards; for one that does, the atlases and numbers in the extension `SEEDTHREE_impostor` on the material of the first card
(`..._LOD3_front`).

Materials in the pack are named `White_Oak_bark`, `_leaves`, `_twigs` (cards that picture a whole twig, numbered), `_spines`
and `_fruit`. A saguaro has `_skin` and `_cork`: the cork is a thin layer of its own over foot, necks and joints, cut by the
height of its plates and by how far it has come (the alpha of its vertex colours). Its third level, whose mesh leaves the ribs
out, wears `_skin_far`, a picture that has them.

- **Leaf normals are the crown's.** The leaves shade by the direction from the crown's foot outward, not by their own faces:
  keep the normals of the file (do not let the importer recompute them), and use them unturned on **both** sides of a leaf. An
  engine that turns the normal round on the back of a double-sided face lights every second leaf from inside the crown, and
  it goes black. (Leaves that are real blades, the Joshua tree's and the yuccas', have no alpha cut and light by their faces.)
- **Light through leaves** is in `KHR_materials_diffuse_transmission`: colour x factor x picture (linear values), as shares of the light that falls on the
  leaf; 0.7 of it on average, as leaves differ in thickness. The factor is a quarter for most, so that a
  program that keeps the extension's rules (what goes through is not thrown back) still draws the leaf's front. Few engines
  read it; without it a crown against the sun is dark.
- **Leaves far away.** A texel of a mipmap is a share of leaf and gap, and under one alpha cut dense cards close up with
  distance and sparse ones vanish. An engine that can keep the coverage while it makes its mipmaps should. For one that can't,
  the material's `extras` hold the cut for each mip level, `alphaCutoffs` (level 0 first; do not read levels deeper than the
  list is long).
- **What else the `extras` hold**, for a closer match. `alphaShadow`: the share of that cut above which a texel casts a shadow.
  `alphaHaze`, on crowns of thread-thin twigs: from mip `level` on, all of it one level later, each pixel cuts at a random share
  of that cut, between `low` and `high`, and the crown is a haze. `tone`, on cards that picture whole twigs: they shade each
  other less than the leaves they stand for. The mean of that is in the base colour factor; this is what it changes with the
  sun, in the form of the impostor's `tone` below, a factor on base colour and light through the leaf. `shadowFloor`: a
  received shadow never darkens these leaves below that share of the light. `sheet`, on a date palm's fronds and a willow's curtains:
  their leaflets are lit as many, by the crown's normals and their own relief, near by as far off, never each by its own lean.
  `lightThrough`, on leaves unlike a broad leaf (a cactus's spines, a Joshua tree's blades): `color`, `ambient`, `distortion`,
  `power` and `scale` of the light that comes through them, in the terms of the impostor's `translucency` below, `color` in the
  place of its `transmission`, times the picture of `KHR_materials_diffuse_transmission` and the vertex colour.
  `byShare`, on needles and spines, which are thinner than a pixel from a few steps away: from where two texels of their picture
  fall into a pixel, do not cut them. Draw them by the share of the pixel they cover, the alpha of a plainly averaged mipmap times
  this number: alpha to coverage, or a dither. A cut makes solid lobes of a fir's sprays and drops a cactus's spines. (Each card
  should lay a dither of its own, or the gaps of one lie over the gaps of the next, and a crown never closes.)
- **Pictures** have the leaf's colour under its transparent rim, for the mipmaps, and a `metallicRoughness` without metal. They are PNG
  files; those of fruit, cones and flowers can be JPEG (their `mimeType` says so).
- **Snow**, for a scene that has some: the extension `SEEDTHREE_snow` on a mesh's node says where it comes to rest: `seats`, an
  accessor of points (x y z, in the node's space), and `soft`, true on leaves. A mesh with the extension but without `seats` holds
  none of its own: its neighbours' points tell all of it. Meshes without the extension say nothing (leaf cards are told by their
  alpha cut).
- What stays behind: the wind, and the layers that break up a bark's tile in the app (drift of tone, grime at the foot, moss).

The file of the first button is written the way three's exporter does it, with the app's own material settings in the
`extras`; its impostor extension has the same fields.

## The impostor

The plant photographed, unlit, from `grid x grid` directions over the hemisphere above it. The app bakes 12 x 12 views of 128
texels; the pack bakes 16 x 16, so that its atlas is a power of two wide: 2048, or 4096 with views of 256 texels. It draws each
view 256 pixels wide, whatever its texels, so that leaves finer than a texel land as the share of it they fill.

**Where the views are.** The directions lie on a square, hemi-octahedral: the horizon along the edge, straight up in the
middle. For a unit vector `d` from the middle of the plant toward the camera, in the plant's own frame (y up, its turn and size
undone; below the horizon counts as on it):

```
s = |d.x| + |d.z| + max(d.y, 0)
e = ((d.x + d.z) / s, (d.x - d.z) / s)              in [-1, 1]
g = (e * 0.5 + 0.5) * (grid - 1)                    the place on the grid of views
```

and back, for view `(i, j)`:

```
e = (2 i / (grid - 1) - 1, 2 j / (grid - 1) - 1)
x = (e.x + e.y) / 2,  z = (e.x - e.y) / 2,  y = 1 - |x| - |z|
F = normalize(x, y, z)                              from the plant toward where the view was taken
Right = normalize(F.z, 0, -F.x)                     (1, 0, 0) straight from above
Up = cross(F, Right)
```

`views` in the JSON lists every `F`, view `(i, j)` at `j * grid + i`, to check a shader against.
[`src/core/impostor-layout.js`](../src/core/impostor-layout.js) is the reference.

**Which three to use.** With `cell = min(floor(g), grid - 2)` and `f = g - cell`:

| | views | weights |
|---|---|---|
| `f.x + f.y <= 1` | cell, cell + (1, 0), cell + (0, 1) | 1 - f.x - f.y, f.x, f.y |
| else | cell + (1, 1), cell + (0, 1), cell + (1, 0) | f.x + f.y - 1, 1 - f.x, 1 - f.y |

The weights change without a step wherever the camera goes.

**The atlases.** View `(i, j)` is the square in column `i` from the left and row `j` **from the bottom**, standing upright; it
frames the sphere of `radius` about `center` exactly. Where an engine's v runs upward (Unity), `uv = (cell + in view) / grid`;
where it runs down from the first row (glTF, Unreal), turn v round: `1 - v`.

- `albedo`: RGB base colour (sRGB), A coverage: how much of the texel the plant fills, 0 to 1.
- `normal_depth` (linear data, no sRGB): R, G the normal in the plant's own frame, in the same square as the directions above
  (`e = RG * 2 - 1`, then back to a vector as for a view); B the height of the surface over the view's plane through the
  centre, `B * 2 - 1` in radii toward the camera; A how much light the leaf lets through (0 to 1 of `transmission`).

Mipmaps: a plain box filter is right, because a texel of level n averages 2^n x 2^n texels of one view, as long as those are no
more than a view is wide. Never read below `maxMip`, and stay half a texel of the level read inside the view's edge, or
the neighbour bleeds in. Keep other filters (sharpening, Kaiser) off these two pictures.

**Drawing it.** A quad about the centre, 1.02 radii to each side, facing the camera (also the sun's, when it draws its shadow map).
For each of the views, with `V` toward the camera:

1. Where the pixel's ray meets the view's plane through the centre, `q`:
   `uv = (dot(q, Right), dot(q, Up)) / (2 radius) + 0.5`.
2. Read the height `h` (-1 to 1) there and move along the ray: `uv += (dot(V, Right), dot(V, Up)) / dot(V, F) * h / 2`.
3. Read everything at the new `uv`. The surface stands at
   `centre + (Right * (2 u - 1) + Up * (2 v - 1) + F * h) * radius`: that point's depth, and its place in the shadow map.

**Few, clear limbs.** On a plant whose file says `limbs` (a Joshua tree, a cactus) step 2 is not enough: a limb a few texels wide
that stands off the view's plane is walked past, and between the views the limbs dissolve. There, follow the ray through the
heights instead: for `t` from 0.5 down to -0.5 in twelve steps, at `uv + (dot(V, Right), dot(V, Up)) / dot(V, F) * t`, stop at
the first texel with a coverage over 0.25 whose own height `h / 2` lies within half a step of `t`, or up to 0.03 above it.
Then let the three views vote: with `w` their weights to the 6th power, coverage, colour and normal are the means by
`w * coverage`, depth and place those of the view with the most. The coverage itself is then the opacity.

Everywhere else, blend the three by their weights, or, as the app does, show one of them per pixel, picked by a noise with a chance in
proportion to the cube of its weight. Blending is smoother up close; the pick keeps a thin crown's needles from averaging into a haze.

**Bark** (a translucency under 0.02) is drawn by its coverage itself, `saturate((coverage - 0.12) * 1.3)`, not by the threshold that
follows: a trunk one or two texels wide would come apart into dots.

Coverage is a share, not an opacity. The app keeps a texel where its coverage beats a threshold hashed from the texel's place in
the atlas (between 1/16 and 15/16), so a far crown stays a speckle of the right density at every distance. A fixed cut works near
the switch; far out it closes dense crowns up and thins sparse ones away.

**The numbers** (`impostorFields` in [`src/core/export-glb.js`](../src/core/export-glb.js) writes them, the extension and the
JSON alike):

| field | |
|---|---|
| `version` | 2 |
| `layout`, `grid`, `frameSize` | `"hemi-octahedral"`, views a side, texels a view |
| `maxMip` | the deepest mip level to read |
| `center`, `radius` | the sphere every view frames, in the plant's frame, metres |
| `distances` | metres from the camera from which each `_LODn` shows, in the order of their numbers; the last is the impostor's. As many as the plant shows: four, or three where it leaves one out (a weeping willow) |
| `coverGain` | what its coverage is multiplied by at its switch, so that it is as dense there as the level it takes over from; eases to 1 by 1.25 x that distance. In the pack 1 or more: the partly covered texels thicken. In the app's own .glb also less, and then whole clumps of 4 x 4 texels drop out |
| `roughness`, `farRoughness` | at mip level 0, and from level 3 on, where a texel averages the normals of many leaves; in between linear in their squares |
| `transmission` | linear RGB; x the atlas' A it is the colour of the light through a leaf |
| `translucency` | `ambient`, `distortion`, `power`, `scale`: that light is `(pow(saturate(dot(V, -normalize(L + N * distortion))), power) * scale + ambient) * transmission * A * sun`, where a white surface that faces the same sun sends back `sun / pi`. (An engine whose lights leave that pi out, as Unity's do, multiplies this by it) |
| `crownGlow` | linear RGB, for the leaves alone (a common leaf's: 0.07 0.05 0.02): with 0.43 of the leaf's own base colour added, what the sunlit leaves throw on the others from every side, as a share of the sun's light before any shadow. Where it is given, the leaves' mirror light is no GGX round the crown's normal but spread evenly, for they lean every way: the sun's light times `(0.04 + 0.96 * (1 - sqrt((dot(V, L) + 1) / 2))^5) / (4 pi)`, on the lit side of the crown (`SeedThreeMany`). Plants with a leaf light of their own (the Joshua tree, the saguaro) have none |
| `tone` | `cosines`, `values`: a factor on all of its light (base colour, translucency and specular) by the cosine between the camera and the sun, seen from the plant, linear between the values. One surface a pixel shades itself less than layers of leaves do; measured against the real leaves under a sun with its shadow |
| `limbs` | only on plants of few, clear limbs: `true`, or `"bare"` where they carry no leaves (see above) |
| `opacity` | how opaque the crown is, 0 to 1. Where no shadow map reaches, the three.js loader (in a forest) and the Unity shaders let the crown's own ball shade its far side by it |
| `shadowFloor` | only on see-through crowns: a received shadow never darkens below this, nor should the shade that stands in for one |

The JSON adds `format`, `name`s of the files beside it (`model`, `albedo`, `normalDepth`), `nodes` (the level nodes `distances`
counts) and `views`; the extension adds `albedoTexture` and `normalDepthTexture`.

Files saved before `version` existed hold the atlases upside down (row `j` from the top, each view standing on its head), and
their normals and heights are rounded away wherever little light passes the leaf, on all bark and most of a Joshua tree. The
three.js loader reads them too and guesses what is lost; saving the plant again brings it back.

**As HLSL.** [`engines/shared/seedthree_impostor.hlsl`](../engines/shared/seedthree_impostor.hlsl) is all of this chapter in plain
functions, for every engine whose shaders are written in that language; there is nothing of an engine in it, and textures come in
as arguments. It works in the plant's own frame, in radii from the centre of the sphere, so an engine's shader does four things
around it:

1. bring the camera into that frame, `eye`: its place with `w = 1`, or for a parallel view, and for the sun that draws its shadow
   map, the direction toward it with `w = 0`;
2. put the corners of the quad where `SeedThreeQuad` says;
3. ask `SeedThreeSurfaceAt` at each pixel what is seen there: colour, opacity, normal, light through the leaf, position;
4. bring position and normal back into the world, for the depth, the shadow map and the light.

It works out the ray of every pixel; between rays worked out at the quad's corners alone, the picture is up to a texel off. A copy
goes into each folder of the pack that `SHARED_IN` names ([`src/core/engine-pack.js`](../src/core/engine-pack.js)).

## three.js

[`src/api/impostor-loader.js`](../src/api/impostor-loader.js) is a plugin for three's GLTFLoader, one file that imports nothing
but three.js (`three/webgpu`, `three/tsl`). The pack carries it with an example page and
[instructions](../engines/three/README.md).

```js
loader.register(impostorPlugin);
const { scene: plant } = await loader.loadAsync('White_Oak_seed1.glb');
scene.add(plant);                             // a THREE.LOD, the impostor its last level
const forest = impostorForest(plant, 2000);   // a THREE.InstancedMesh of it
```

It puts the impostor in the place of the crossed cards, the levels into a `THREE.LOD` at the file's distances, and gives the
nearer levels' leaves their light and their unturned normals. The impostor is lit by the scene's lights, casts and receives
shadows at its real surface and writes its real depth, also with a logarithmic or reversed depth buffer. A forest is one draw
call; each plant has its own place, turn (any rotation) and size.

For whole plants on a web page, nearer levels of a wood and the wind included, take the web pack below.

## Unity

[`engines/unity/`](../engines/unity/README.md) holds two shaders and an editor script for Unity 2022.3 and newer. Its shaders compile against Unity's own libraries, but nobody has opened
it in a Unity editor, so it is not in the pack.

## Unreal

[`engines/unreal/`](../engines/unreal/README.md) is a script for the editor's Python, `make_plant.py`, and the code of its materials'
Custom nodes. It makes the pack's files into one static mesh with every level of the .glb, the last of them the impostor, and into
its materials and textures. It needs Unreal Engine 5.7, the first that lets a script connect the depth an impostor writes.

Seen in Unreal 5.9.0, in a new project as the editor sets one up (with Substrate), without a window, with Windows' software renderer
and, where it says so, on a graphics card:

- The script makes a mayapple in seven seconds and an oak in four to five minutes (on five busy cores). Run again it brings the
  plant up to date. Both go without an error. The mesh has the levels and screen sizes, and the materials have the numbers and
  pictures, that the pack says.
- Both materials compile.
- The impostor stands on the mesh it stands for: on a hydrangea, an oak, a loblolly pine and a saguaro they share 0.89 to 0.97 of
  their outline, from four sides, from above, and in copies that are turned, leaning or doubled. Its shadow on the ground is the
  mesh's, by virtual shadow maps and by ordinary ones, and the sun reaches as much of its trunk: from five sides 0.64 of an oak's,
  on the mesh 0.65. It works in foliage instances.
- At the switch the impostors of those four are 0.80 to 1.18 times as bright as the level before them, with the sun beside, behind
  the camera and behind the plant; only the pine's is 1.4 times as bright with the sun behind it.
- Beside three.js, with the same view, sun and sky: at their switches the meshes of those four share 0.94 to 0.98 of their outline.
  The sunlit side is 0.85 to 1.15 times as bright on the oak, 0.89 to 1.26 times on the pine, 0.72 to 0.98 times on the saguaro.
- On a graphics card (a laptop's RTX 5090, Direct3D 12), without Lumen: 216 tulip poplars, white oaks, paper birches and
  rhododendrons, each in the level its distance asks for, and 11,955 impostors of the three trees as foliage instances on the hills
  round them, filmed by Movie Render Queue while the camera draws back from the first tree for ten seconds. Each level hands over to
  the next where it should: in a view that colours the levels the next one has none of the pixels at 0.9 times its distance, about half
  at 0.95, all from 1 times on. Meanwhile a tree flickers, at its worst, 1.4 times as much as before and after, in the mean of 23 trees.
  Where Unreal goes from LOD to LOD nothing shows: the picture changes there as much as in the ones around it, 1.0 times in the middle,
  1.2 at the most. The same stand set as foliage or as instanced meshes looks the same, and so do six multiflora roses close to the
  camera, which are wide for their distances. The sun reaches as much of the oak's trunk as with the software renderer.
- There too, with nothing averaged (FXAA, one drawing a picture): a tree half way between two levels shows no dots. It is 1.04 times as
  grainy as before and after, in the mean of six trees, and its greatest change from one picture to the next is 1.25 times the usual
  one, in the mean of two; if it changed at once that would be 4.2 times. And in a view without perspective that zooms out over the
  stand, each plant hands over by how large it stands in the picture.
- With Lumen on that card, by its software ray tracing, one oak from five sides: the shade inside its crown is about half as bright as
  without, on the mesh and on the impostor. The impostor's sunlit leaves are as bright as the mesh's, its shade 0.57 to 0.90 times,
  the whole plant 0.91 to 0.98 times, and the sun reaches as much of its trunk.
- What does not fit: at its switch the impostor is softer than the level it takes over from. On a tulip poplar, an oak and a birch, in
  pictures 1080 lines high, it has 0.69 of the finest detail. Most of that is the shade it throws on itself, from its grid of 16 x 16:
  where Unreal still keeps the mesh's shadow it has 0.87. A switch farther away makes it hardly better. Where neither Lumen nor the sky
  light's own shadows keep the sky from the inside of a crown, the shade of oak and pine was 1.3 to 1.8 times as bright as in three.js,
  whose light has that built in. Those shadows come from distance fields and end 200 metres from the camera: crowns beyond stand lighter
  than those before. And the golden rim that a cactus's spines have against the sun is nearly missing: Unreal's light through foliage is
  a broad, weaker lobe.

**Not seen yet**: other plants than that oak with Lumen, or a whole stand; how fast it runs in a game; 5.7 and 5.8, though every name
that the script uses is on Epic's pages of the Python API for both; VR, the mobile performance target, hardware ray tracing.

What else it was checked against:

- The script runs from end to end against a stand-in for the editor that knows the names and types of 5.7 and no others, and records
  what is made ([`test/engine-unreal.test.js`](../test/engine-unreal.test.js)).
- Both materials, their graphs written as HLSL the way Unreal does it, compile without a warning with Microsoft's `dxc` and `fxc`:
  vertices and pixels, picture and shadow map, and what a ray hits.
- Compiled like that, they were drawn outside of Unreal under a sun with its shadow map and a sky, by the formulas of Unreal's light:
  that of two-sided foliage is the one in the shaders of 5.9, with Substrate and without. The impostor stands where the level before
  it stands, turned the same way, also in copies that are turned, leaning, stretched or mirrored; and leaves are 0.86 to 1.06 times as
  bright as SeedThree's own light ([`src/core/leaf-light.js`](../src/core/leaf-light.js)) makes them on the same surface.
- What does not fit there: the impostors of two saguaros and two Joshua trees came out 1.2 to 1.3 times as bright as the level before
  them. Their normals lean upward in the picture, in every engine: it holds none that point below the horizon, and those that a texel
  averages tilt up, so a high sun lights them too much. The leaves of a crown lean upward anyway: on five trees and bushes that made
  2 to 9 percent.

The script hands Unreal's importer a .glb of the geometry alone: the levels, already sunk into the ground, and for the impostor a
quad of 16 x 16 cells and a strip for the trunk's shadow, whose vertices the material moves (in the file it stands small, within the
nearest level: Unreal measures foliage by a sphere around all LODs). Then it puts the levels into one static mesh, and turns the
distances into screen sizes. Of two materials, `M_SeedThree_Plant` and `M_SeedThree_Impostor`, every plant's are instances.

**How one level hands over to the next.** Unreal's own fade between two LODs (*Dithered LOD Transition*) is off, for three reasons. It
goes by where the camera was up to a second ago, so a small plant changes long after its distance. It cuts both LODs by dots that stand
still on the screen, and where the camera moves they flicker. And with temporal antialiasing its first picture shows the next LOD
whole, which flashes wherever that is darker or lighter. So the plant's materials hand over, pixel by pixel, between 0.9 and 1 times
the distance, and the mesh holds both levels meanwhile:

| LOD | holds | from, as shares of the distances |
|---|---|---|
| 0 | the nearest level | the camera |
| 1 | that and the second | well before 0.9 x the second's distance, by the size of the plant |
| 2 | the second and the third | 1.02 to 1.14 x the second's distance |
| 3 | the third and the impostor | 1.02 to 1.14 x the third's |
| 4 | the impostor | 1.02 to 1.14 x its own |

Unreal changes from LOD to LOD where both look alike: one of the two levels has all pixels there. `steps_of` in the script says where,
and the test holds it against the three ways in which Unreal measures: a single plant by the sphere of its points, an instanced mesh by
the larger one around its box (1.0 to 1.6 times as far away), and the Foliage mode by the near side of a copy's box and the average size
of all. A plant that is wide for its distances leaves no room for that, and keeps a level somewhat longer: of 109 species at three seeds
that moves 19 of 327 plants by more than a twentieth, a fig and a multiflora rose by a fifth. Every vertex carries the two distances of
its level in a second pair of texture coordinates, and `HandOver.hlsl` reckons from them which share of the pixels the level has, by the
plant's own size and the lens (in a view without perspective by how large the plant stands in the picture). A mesh without them, made by
an older script, shows its levels whole.

Which pixels those are, an even pattern over the screen says, the same for both levels, so that none is empty and none is drawn twice:
in a shadow map too, where a plant's shadow thus keeps its density. Where several drawings are averaged into one picture, by temporal
antialiasing or by the spatial samples of Movie Render Queue, the pattern takes another turn in each, and with it the pick among the
impostor's pictures and the dither of needles and spines: evenly, so that after 8 or 16 drawings every pixel has its right share. Where
nothing is averaged (FXAA, MSAA, none, a scene capture) the pattern would stand in the plant as dots. There it is a smooth noise that
lies on the plant: clump after clump goes over, and a plant that the camera stands still before looks whole. (Without perspective it goes
over at once.) Where two levels have a leaf in the very same place, Unreal paints the later level's, whichever of the two is shown: its
base pass asks for the depth, no more for the mask. Both wear the same picture there; whoever tints the levels to tell them apart will
notice.

| file in `Shaders/` | |
|---|---|
| `PlantSurface.hlsl` | bark, leaves, twig cards, needles: the cuts, the dithers, the normals, and the light through a leaf shared out for Unreal |
| `HandOver.hlsl`, `HandOverPixel.hlsl`, `Aside.hlsl` | how much of the plant a level has, and which pixels those are; the turn that all dithers take |
| `ImpostorQuad.hlsl` | the vertices of the impostor: toward the camera, or, for a shadow map, the shape of the plant as the light sees it, its trunk on a strip of its own |
| `ImpostorSurface.hlsl` | what a pixel of it shows, and how deep it lies |
| `seedthree_impostor.hlsl` | the shared core; the script makes its functions those of a struct, for a Custom node holds no others |

Unreal's glTF importer swaps y and z. The impostor's numbers stay in the file's frame, and its material knows where the file's axes
point; the script compares each import with the file, and takes another way of turning it if that is what fits. What a crown's leaves
throw on each other (`crownGlow`), and how much of the sky they keep from each other, is left to Unreal's own light, to Lumen.

## Godot

[`engines/godot/`](../engines/godot/README.md) makes a pack that is unpacked into a project of Godot 4.8 a scene of that project. Nobody has
to run anything: beside the .glb lies `<name>.glb.import`, where Godot looks for how to import a file, and that names `plant_import.gd`
as the script for it. The script reads the JSON and the .glb, gives every level its materials, puts a quad with the impostor's into the
place of the crossed cards, and shows each level at its distance.

Seen in Godot 4.8 itself, in its editor and in all three renderers, with devices that need no graphics card: Forward+ and Mobile over
Direct3D 12 and Vulkan, Compatibility over OpenGL ES. And Forward+ on a card: an island of 156 palms and bushes by `forest.gd`, at
3840 x 2160 with four shadow maps of 4096, took a laptop's RTX 5090 10 ms a picture. **Not seen yet**: the other two renderers on a
card; other versions of Godot; phones and VR. Beside the same views by three.js, from the same packs under the same light:

- An oak, a pine, a hydrangea, a fern and a mayapple cover what they cover there, every level to 1 percent and the impostor to 3; a saguaro
  5 percent more. So do an oak's impostor from four sides, from above, against the sun, and a copy that is turned, leaning and doubled.
  Its shadow on the ground lies where the shadow of the leaves lies.
- An oak's leaves are 0.95 to 1.06 times as bright as the app draws them, a royal palm's 1.01 to 1.03, a coconut palm's 0.87 to 0.97, a
  mayapple's 1.03 and a fern's 1.13 up close. (The three.js loader is a fifth darker: it leaves out the sky's light that comes through a
  leaf.)
- At its switch the oak's impostor is 0.92 to 1.03 times as bright as the level before it, 0.90 to 1.07 from all sides, and the saguaro's
  0.90 to 1.08, much as in three.js; a royal palm's 1.02 to 1.12, a coconut palm's 1.13 to 1.21. The mesh levels of these palms follow one
  another at 0.98 to 1.03.
- Mobile draws what Forward+ draws. So does Compatibility without shadows; it adds the light of a lamp with shadows in sRGB, like all of
  Godot's in that renderer, and near leaves shade themselves more there (by up to a fifth, with a light's usual *Normal Bias*).
- What does not fit: the pine's impostor is 1.6 times as bright as its twig cards against the sun (in three.js 1.5), and those of low plants
  with flat leaves up to 1.5 times as bright as theirs under a sun beside them (1.2 to 1.5 in three.js, 1.1 to 1.2 in the app itself). Past
  the sun's shadow map, where the crown is shaded as a ball in both levels, the oak's is 0.83 to 0.86 times as bright.

[`test/engine-godot.test.js`](../test/engine-godot.test.js) holds the scripts and shaders against the pack. Where `GODOT` names the
engine's program, it lets that import two plants, without a window, and reads back what has become of them.

| file | |
|---|---|
| `plant_import.gd` | the import script. It writes the pictures it needs out of the .glb into `godot/textures`, as textures of the project |
| `plant.gd` | on the node that holds the levels: a larger copy keeps them farther |
| `forest.gd` | many plants as MultiMeshes: the impostors in cells, the nearer levels handed out as the camera moves |
| `shaders/seedthree_impostor.gdshaderinc` | the shared core in Godot's language, function by function under the same names; the test holds the one text against the other |
| `shaders/plant_light.gdshaderinc` | what all levels share: how one hands over to the next, and their light |
| `shaders/plant.gdshaderinc` | bark, leaves, twig cards, needles; `plant.gdshader` draws them from one side, `plant_two_sided.gdshader` from both |
| `shaders/impostor.gdshader` | the impostor's quad, its surface with its depth, its shadow |

- The levels hand over pixel by pixel, over a tenth of the distance, by a pattern in their shaders. Godot's own fade of a visibility range
  works in one of its three renderers, and there it draws a whole crown as one transparent thing. The ranges are in metres and know nothing
  of a plant's size: `plant.gd` sets them for each copy, the shaders read the size from its matrix.
- The light is a `light()`, for every lamp: the rules of [`src/core/leaf-light.js`](../src/core/leaf-light.js) with the file's numbers. `ALBEDO` is
  what a leaf makes of the sky's light, from both of its sides, and so not the picture's colour alone. The tone goes by the angle to each
  lamp; for the sky's light, which has none, by its mean. Where the sun's shadows end, a crown is shaded as a ball, by its `opacity`,
  and of few, clear limbs each its own far side.
- The Compatibility renderer differs in two things, and the shaders ask for it (`CURRENT_RENDERER`). It hands a shader the colours of a picture
  undecoded, in sRGB, and takes `ALBEDO` like that. And it looks shadows up between the places of the vertices, not at the surface that a
  pixel finds: there the impostor's quad stands before the plant for them, and the plant shades itself, near and far, as where shadows end.
- Godot averages mipmaps in sRGB. That darkens the atlas of a tree by less than 1 percent, by 3 where thin leaves lie against pale stalks.

## The web pack

```
White_Oak_seed1/
  White_Oak_seed1.html     the plant and a small wood, everything in one file: a double click shows it
  index.html  lib/         the same page out of its parts, with the files of three.js it needs
  White_Oak_seed1.glb      every level, lighter ones for phones beside them, the far impostor, the wind
  plant.js                 the module that draws it (plant.d.ts: its types)
  README.md  AGENTS.md     how to use it, for people and for coding agents
```

It goes on any static host as it is: nothing to install, nothing from elsewhere. In a project, `White_Oak_seed1.glb` and `plant.js` are all
one needs:

```js
const plant = await loadPlant('./White_Oak_seed1.glb', { phone: 'auto' }); // a THREE.LOD, the impostor its last level
const wood = plantForest(plant, places);                                    // each tree at the level its distance asks for, instanced
```

**`plant.js`** is [`src/api/plant.js`](../src/api/plant.js) with the modules it takes whole put behind it: the impostor
([`impostor-loader.js`](../src/api/impostor-loader.js)) and the app's own rules for the light on leaves, bark, needles and close shadows
([`leaf-light.js`](../src/core/leaf-light.js), [`bark-layers.js`](../src/core/bark-layers.js), [`bare-wood.js`](../src/core/bare-wood.js),
[`by-share.js`](../src/core/by-share.js), [`close-shadow.js`](../src/core/close-shadow.js)), so that every level looks as it does in the app. `joined` in
[`src/core/web-pack.js`](../src/core/web-pack.js) makes one file of them.

**The .glb** ([`src/core/web-glb.js`](../src/core/web-glb.js)) is plain glTF, but written for a browser: leaves and flowers as instances
(`EXT_mesh_gpu_instancing`), numbers in 8 and 16 bits (`KHR_mesh_quantization`) and packed (`EXT_meshopt_compression`), pictures as WebP
(`EXT_texture_webp`), nothing in it twice. Its scene holds the finest level alone, so any viewer that knows these extensions shows a plant. The other levels
are nodes that only `SEEDTHREE_plant`, at the root of the file, and `MSFT_lod` know of. The ground is y = 0. Materials are the engine pack's; the head of the
writer lists what is added: how far the wind carries each vertex and each leaf, how much sky the wood sees and how stout it is, where a limb wears its
bough's bark, and what the app's shaders know of a leaf (how much they differ, how pale they are beneath) and of a species' bark.

**For a phone** the plant is the one of the app's *Mobile performance target*: LOD0, LOD1 and LOD2 from the same distances as on a desk, with about 20,000, 10,000
and 4,600 triangles at the most (a large crown up to 30,000 and 12,000). The exporter grows it out of the same seed beside the plant that is shown, writes the levels that differ beside the
others, and lets it go. A level that is light enough anyway is one and the same for both. (The `.glb` and the engine pack hold the levels that the app
shows: a desk's, or a phone's with the switch on.)

**A dense wood.** `plantForest` keeps the near trees under a number of triangles: when they ask for more, all levels change at a smaller
share of their distances. What is out of view is drawn as an impostor, for its shadow's sake.

Snow stays behind.

The pages and texts of the pack lie in [`web/`](../web/). `<name>` in them is the file's name, `<plant>` the plant's; `wordsOf` in `web-pack.js` lists the rest.

## Adding to an engine's folder

`engines/<engine>/` is copied into the pack as it is, text files only; `<name>` in them becomes the pack's name. The app's build
carries the folder along (`engineFiles` in [`src/core/engine-pack.js`](../src/core/engine-pack.js)); each needs a `README.md`.
What several engines' shaders include lies in `engines/shared/`.
