# Plants in other engines

Two buttons at the foot of the app's panel save a plant:

- **Download .glb**: every level of detail in one glTF file.
- **Download engine pack (.zip)**: the same levels with materials that say in plain glTF what the app draws, a far impostor
  baked for engines, its pictures and numbers as files of their own, and a folder per engine with what that engine needs to
  draw it.

In the headless API the pack is `exportEnginePack({ renderer, group, assets, name, frameSize })`
([`src/api/README.md`](../src/api/README.md)), which returns `{ name, files, zip }`.

```
White_Oak_seed1/
  White_Oak_seed1.glb                         every level, the impostor's atlases in the last
  White_Oak_seed1_impostor_albedo.png         the impostor's two atlases
  White_Oak_seed1_impostor_normal_depth.png
  White_Oak_seed1_impostor.json               its layout and numbers
  three/   README.md  index.html  impostor-loader.js
```

## The .glb

One unit is a metre, y is up. The plant's foot is the origin of its root node, which sinks it a little into the ground at
y = 0. The levels are sibling nodes `White_Oak_LOD0`, `_LOD1`, `_LOD2`, `_LOD3`, tied together by the glTF extension
`MSFT_lod`. The last is the impostor: for a reader that knows no better, two crossed cards; for one that does, the atlases
and numbers in the extension `SEEDTHREE_impostor` on the material of the first card (`..._LOD3_front`).

Materials in the pack are named `White_Oak_bark`, `_leaves`, `_twigs` (cards that picture a whole twig, numbered), `_spines`
and `_fruit`. A saguaro has `_skin` and `_cork`: the cork is a thin layer of its own over foot, necks and joints, cut by the
height of its plates and by how far it has come (the alpha of its vertex colours).

- **Leaf normals are the crown's.** The leaves shade by the direction from the crown's foot outward, not by their own faces:
  keep the normals of the file (do not let the importer recompute them), and use them unturned on **both** sides of a leaf. An
  engine that turns the normal round on the back of a double-sided face lights every second leaf from inside the crown, and
  it goes black. (Leaves that are real blades, the Joshua tree's and the yuccas', have no alpha cut and light by their faces.)
- **Light through leaves** is in `KHR_materials_diffuse_transmission`: colour x factor x picture (linear values). Few engines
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
  received shadow never darkens these leaves below that share of the light.
- **Pictures** have the leaf's colour under its transparent rim, for the mipmaps, and a `metallicRoughness` without metal.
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

Everywhere else, blend the three by their weights, or, as the app does, show one of them per pixel, picked by a noise with a chance equal to
its weight. Blending is smoother up close; the pick keeps a thin crown's needles from averaging into a haze.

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
| `distances` | metres from the camera from which each `_LODn` shows, in the order of their numbers (one may be missing); the last is the impostor's. Two equal ones: the first of them is never drawn |
| `coverGain` | what its coverage is multiplied by at its switch, so that it is as dense there as the level it takes over from; eases to 1 by 1.25 x that distance. In the pack 1 or more: the partly covered texels thicken. In the app's own .glb also less, and then whole clumps of 4 x 4 texels drop out |
| `roughness`, `farRoughness` | at mip level 0, and from level 3 on, where a texel averages the normals of many leaves; in between linear in their squares |
| `transmission` | linear RGB; x the atlas' A it is the colour of the light through a leaf |
| `translucency` | `ambient`, `distortion`, `power`, `scale`: that light is `(pow(saturate(dot(V, -normalize(L + N * distortion))), power) * scale + ambient) * transmission * A * sun` |
| `tone` | `cosines`, `values`: a factor on all of its light (base colour, translucency and specular) by the cosine between the camera and the sun, seen from the plant, linear between the values. One surface a pixel shades itself less than layers of leaves do; measured against the real leaves under a sun with its shadow |
| `limbs` | only on plants of few, clear limbs: `true`, or `"bare"` where they carry no leaves (see above) |
| `opacity` | how opaque the crown is, 0 to 1. Where no shadow map reaches, the three.js loader lets the crown's own ball shade its far side by it |
| `shadowFloor` | only on see-through crowns: a received shadow never darkens below this |

The JSON adds `format`, `name`s of the files beside it (`model`, `albedo`, `normalDepth`), `nodes` (the level nodes `distances`
counts) and `views`; the extension adds `albedoTexture` and `normalDepthTexture`.

Files saved before `version` existed hold the atlases upside down (row `j` from the top, each view standing on its head), and
their normals and heights are rounded away wherever little light passes the leaf, on all bark and most of a Joshua tree. The
three.js loader reads them too and guesses what is lost; saving the plant again brings it back.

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

## Adding to an engine's folder

`engines/<engine>/` is copied into the pack as it is, text files only; `<name>` in them becomes the pack's name. The app's build
carries the folder along (`engineFiles` in [`src/core/engine-pack.js`](../src/core/engine-pack.js)); each needs a `README.md`.
