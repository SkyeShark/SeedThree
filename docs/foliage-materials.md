# Foliage / Leaf-Card Material — Design Brief

How to make instanced leaf cards look like soft translucent foliage instead of flat
dark cutouts, in Three.js WebGPU/TSL. Priority order below; steps 1–3 do ~80%.

## Diagnosis (two different root causes)
- **Flat / self-shadowed / half go dark** → *shading-normal* problem. A flat quad has one
  constant normal, so cards facing away from the sun go uniformly dark. Fix = bend normals
  into a dome/sphere so cards shade like a rounded canopy.
- **Black undersides / no glow** → *fill-light + translucency* problem, NOT normals.
  Three.js already flips back-face normals on `DoubleSide`. Fix = ambient/sky fill + a
  light-transmission term.

## Fix priority
1. **Fill light first** (cheapest, biggest win): `HemisphereLight` (sky/ground) + environment
   irradiance (PMREM/IBL). Resolves most "dark undersides." We already have HemisphereLight;
   adding an env map would help further. Take its two colours from the scene, never from the plant:
   sunlit sand throws back about a quarter of the sun, warm, snow nearly all of it, a forest floor
   almost nothing. The app's desert reads them off its own sky dome and ground picture
   (`buildEnvironment`'s `openLight`); a host does the same with its ground, and the plants follow.
2. **Dome / spherical normals** (the flat-card fix) — SpeedTree "Global Smoothing" =
   `normalize(leafPos − treeCenter)`. In TSL: override `material.normalNode`:
   ```js
   const domeWorld = normalize(positionWorld.sub(treeCenter));      // uniform vec3 = canopy centre
   mat.normalNode = normalize(mix(normalView, transformNormalToView(domeWorld), 0.7));
   ```
   Same normal on both faces (don't `negateOnBackSide`) keeps undersides lit. **IMPLEMENTED**
   in `core/leaf-cards.js` (domeStrength default 0.7).
3. **Translucency / backlight glow** — Barré-Brisebois model. Three.js r184 ships
   **`MeshSSSNodeMaterial`** (extends MeshPhysicalNodeMaterial) implementing exactly this; set
   `thicknessColorNode` (subsurface tint), `thicknessDistortionNode≈0.1`, `thicknessPowerNode≈2`,
   `thicknessScaleNode≈12`. Or copy its `direct()` into a custom `LightingModel`. **NOT yet done**
   — next foliage upgrade. (Marked experimental; cheap O(1) term, fine for instanced cards.)
4. **Wrap / half-Lambert diffuse** to soften the terminator: `NdotL*0.5+0.5` (optionally `^2`).
   Needs a custom `LightingModel.direct()` (not a material property).
5. **Alpha + shadows**: `alphaTest` for cutout (flows to shadow map). **`alphaToCoverage` does
   NOT reach three.js shadow maps** (issue #30462) → use alphaTest or an alphaHash customDepth.
   For soft shadows use PCFSoft/VSM + shadow bias; engines also reduce foliage self-shadow
   strength. Coverage-preserving mips stop distant foliage from thinning away (or, below a 0.5
   cutoff, filling in). **IMPLEMENTED** — see the last section.

## TSL API notes (verified)
- `material.normalNode` expects a **view-space** vector; convert world normals with
  `transformNormalToView()`. Accessors: `positionWorld`, `normalView`, `normalWorld`.
- Deprecated aliases: `transformedNormalView/World` → `normalView/World`;
  `directionToFaceDirection` → `negateOnBackSide`.
- `material.lightingModel` is NOT a real property — use a `LightingModel` subclass via
  `setupLightingModel()` override or `lightsNode.context({ lightingModel })`
  (see `webgpu_lights_custom` example).
- Per-instance dome centres via `instancedBufferAttribute`/`attribute('name')` if a single
  tree-centre uniform isn't enough (we use a single canopy-centroid uniform per tree).
- Overdraw (overlapping alpha), not triangle count, is the foliage perf bottleneck.

Refs: SpeedTree leaf_generator (Global/Local/Card Smoothing, Puffiness), Barré-Brisebois GDC2011
translucency, three.js `MeshSSSNodeMaterial` source + `webgpu_materials_sss`/`webgpu_lights_custom`
examples, bgolus alpha-to-coverage, Valve Half-Lambert.

## The light on leaves (`core/leaf-light.js`)

One set of rules lights every rung of every tree: its leaves, its twig cards, its impostor, the far forest, the grass and the ground
plants, and the files other programs draw them from. The amounts come from the pictures, point by point, and they are real ones.

**What a leaf does with light.** Of the light that falls on it (linear red, green, blue; the mean of green tissue):

| | thrown back (R) | let through (T) |
|---|---|---|
| a maple's thin leaf | 0.04 0.08 0.00 | 0.10 0.14 0.01 |
| an oak's | 0.03 0.07 0.00 | 0.09 0.13 0.02 |
| a rhododendron's leather | 0.02 0.05 0.00 | 0.02 0.05 0.00 |
| a holly's | 0.03 0.05 0.00 | 0.02 0.04 0.00 |

So a thin leaf before the sun is about twice as bright as one in the sun, and yellower; a holly's is darker. (Earlier numbers let three
to ten times as much through, the same for all: every backlit crown glowed lime green.) On top comes the wax: it mirrors 4 % of
everything around, white, from wherever the leaf happens to mirror it: sun, sky or ground.

**The pictures** (`scripts/texture/leaf_optics.py`, `recipes/leaf_optics.json`). A photograph of a leaf holds both lights, what comes out of
its tissue and what its wax mirrored that day. The second is taken off (leaf green swallows blue, so the blue in the picture is the wax's), or a leaf is
greyed from every side by a sheen that never moves. From the colour that remains follows, point by point, the light through it: a leaf is a pile
of thin plates, and one number for its kind, how many (1.3 a maple, 1.9 a holly), ties the two together; held against the
spectra of 620 leaves it is right within 0.01 to 0.02. Ribs are more plates, wood lets nothing through. `_translucency.png` holds that light in colour, as a
share of the brightest; `foliage.transmit` is that brightest over 0.7 (the mean of the thickness each leaf draws, `aThickness`). `_roughness.png`
holds the wax: 0.38 a holly's blade, 0.45 to 0.55 most leaves, 0.65 to 0.75 downy ones. `test/material-values.test.js` keeps every species inside the measured ranges.

**Single leaves** (`lightLeaves`, the near rung). Each takes the light by its own lean: the instance attribute `aThickness` carries, beside the thickness,
its blade's normal (`yzw`; a bent blade has its own surface), turned to the side the viewer sees, the veins' relief on it. A sun on
that side shows R and the wax's glint; a sun on the far side shows T, evenly to every side. (No leaf is flat: its bending, some twenty degrees, spreads the
glint, or whole cards flash like paper.) Each side has the sky it faces past the leaves around it, `smoothstep(-0.7, 0.7, dot(side, out))` of it and a
quarter in any case, `out` being the way out of the crown; and what the far side sees comes through as T. From 8 to 40 m, where a leaf becomes a pixel, this turns into:

**Many leaves at once** (`shineThrough`: twig cards, tufts of needles, impostors, the far forest, grass). Leaves of every lean, averaged. Of a sun
at the angle g from the viewer they pass on `T * 2 (sin g - g cos g) / 3 pi^2`; three's own light through thin things says it as `pow(saturate(dot(V, -L)), 0.6) * 0.165 +
0.028` (`LEAF_LIGHT`), within a tenth from side light to full back light. What they throw back keeps the crown's round normal: a ball of
leaves and a dull ball shade alike. Their mirror light is no GGX round that normal (it gathered in one white patch at the rim) but
spread evenly over the lit side, `F(theta) / 4 pi`, theta half the angle between sun and viewer (`mirrorOfMany`).

**The sky in the wax.** three's hemisphere light colours a surface, but nothing mirrors it, so in the shade a waxy leaf was dull green paper, though much of what one
sees of it there is the sky. Both rungs add it: `F(roughness, angle) * sky or ground / pi`, by where the mirrored ray goes; where it goes back into the crown,
other leaves are in the way. A scene with an environment picture mirrors that instead, and this stays out.

**The light inside a crown** (`GLOW`). A leaf's neighbours, half of them in the sun, throw what they reflect and let through at it from every side: an
eighth of the sun's light times `R + 0.04 + T`; the leaf passes on `R + T` of it. Without it a crown's shaded side has the blue sky alone and
turns a cold black. It comes from the sun as it is before any shadow (`lightNode.baseColorNode`). For the engines it is
written as `crownGlow` in the form `(0.43 R + crownGlow) R / pi` (docs/engine-export.md).

**Petals** (`letThrough`, `mirrorSky`). A petal is a thin sheet as well: sun and sky on its far side come through in its own colour (the blue of
its `_orm` picture says how much), and it mirrors the sky. With three's glow alone, which shows only where one looks into the sun, a flower seen from behind was brown.

**Thickness** also sets how much a leaf differs in lightness and hue (`foliage.vary`), and seen from beneath it is paler and duller (`foliage.underside`).

## Wood among leaves (`core/inner-light.js`)

A sky light falls on every surface alike, on a bough deep in a crown as on a fence post, and under a blue sky the shaded trunks stood slate blue. In life the leaves round them have taken
most of that light and throw some of the sun's, greenish, in its place. So the leaf area of the near level is counted on a grid of 16 cells, and from every cell on it the way out is
followed to the sky (`exp(-1.2 x cover x card area met)`, eighteen ways). The wood of every level carries the result beside the weight of its sway: `aWind` is (weight, sky). `woodInLeaves`
(`leaf-light.js`) gives it half of the sky's light in the middle of a crown and all of it in the open, and the leaves' own light for the rest. It costs 10 to 40 ms when a plant is grown,
nothing in a frame. Plants whose leaves are one mesh (yuccas, ferns, palms) and cacti go without.

## The sun's shadow in two maps (`core/close-shadow.js`)

One shadow map over the whole grove (148 m, 4096 pixels) has a grain of 3.6 cm and needs a bias of 10 cm. On it a fern's shadow is a blot, and leaves nearer to one another than that
bias cast none on each other: the twigs inside a closed box hedge stood in full sun. So the app's sun carries a second map (`CloseShadowNode`, set as `sun.shadow.shadowNode`), laid
round the place the camera looks at and as wide as the eye is far from it. Its grain stays about a pixel of the picture, its bias a few of its grains (6 mm from two metres), whatever
the distance; over its outer seventh it goes over into the wide map, it moves by whole grains, so that no edge crawls, and past some 35 m, where it would be no finer, it is not drawn.
On a phone both maps have 2048 pixels: together half of what one of 4096 costs, and the leaves keep their shadows on one another. The tone of the twig cards and of the far picture is measured under the shadow they are seen in (`fit`, in `syncToneLights`).

In a scene of your own: `sun.shadow.shadowNode = new CloseShadowNode(sun, (at) => { at.copy(controls.target); return camera.position.distanceTo(at); })`: the function writes the
place looked at and says how far the eye is from it.

## Coverage-preserving mips IMPLEMENTED (far foliage keeps its density and colour)

**What GPU-made mips did** (measured; numbers = share of texels passing the cutoff):
- *Alpha drifts.* A box filter averages alpha and the alpha test thresholds that average. Below
  a 0.5 cutoff (SeedThree cuts at 0.35–0.42) a half-covered 2×2 block passes, so foliage thickens
  level by level: pine needles 21.4 % → 32 % at 16 px; the Douglas fir billboard 22.5 % →
  29.3 %; the creosote billboard 31.3 % → 36.5 %. Small isolated leaves go the other way once
  their averages sink under the cutoff, and erode away entirely.
- *Colour bleeds.* The box filter also averages the transparent texels' colour into the leaf.
  The shipped atlases hold black there (white oak, aspen, half of the grass) or a darkened
  magenta chroma key (creosote, Douglas fir, pine), and the bakes were worse: they went through
  a 2D canvas, whose premultiplied storage turns every transparent texel black, so the 12-pass
  edge dilation never reached the GPU. Far foliage went dark or purple-tinged, the billboard most.

**The fix** — `core/coverage-mips.js` builds the whole chain on the CPU (Castaño 2010,
*Computing Alpha Mipmaps*; NVTT's `scaleAlphaToCoverage`; the foliage atlas of
[vuyp/horizon-drive](https://github.com/vuyp/horizon-drive), MIT):
1. colour averaged **weighted by alpha**, in linear light for sRGB maps;
2. a **push-pull fill**: texels without coverage take their colour from the next coarser level,
   coarse to fine, so no level holds black or a key colour anywhere (this replaces dilation);
3. each level's alpha **scaled** so the share of texels passing the *material's own cutoff*
   equals level 0's — solved directly from the level's (1 − coverage) alpha quantile.

Every alpha-cut foliage texture gets it: the species leaf / spray / needle / frond / spine
atlases with their normal, roughness and translucency maps, weighted by the atlas's alpha
(`main.js` loadSpeciesAssets, `api/seedthree.js` buildAssets), grass, desert scrub and
ground-cover cards (in their builders), and every bake — branch cards, the billboard — at `BAKE_ALPHA_TEST` (impostor.js), built in the bake worker for the
billboard. The leaf atlas follows the live *Leaf alpha test* slider (re-solved on change).

**How three takes it** (r184, WebGPU and WebGL2): with `generateMipmaps = false` and
`texture.mipmaps` filled, every level is uploaded as given — a `DataTexture`'s through
`queue.writeTexture` (exact bytes; all bakes are DataTextures now), an image texture's through
`copyExternalImageToTexture` (level 0 stays the `<img>`, levels 1+ are `ImageData`, straight
alpha kept). Verified on the GPU: a chain of solid-colour levels samples back level *k* both with
`.level(k)` and by hardware LOD; a loaded leaf PNG's levels 0–6 and a worker-baked billboard's
levels read back texel for texel (alpha exact, RGB within 0.001 linear).

**At the LOD2 → billboard switch** (app camera at the switch distance, fov 50):
- the billboard's blob shrinks toward its crown: billboard / LOD0 pixels, face-on, creosote
  1.43 → 1.28, white oak 1.11 → 1.07, Douglas fir 4.3 → 3.9, pine 5.2 → 4.0; its rim is see-through
  and the dark edge pixels are gone;
- the brightness jump shrinks: LOD2 → billboard luminance, white oak 1.73× → 1.20×, creosote
  1.08× → 0.99×, fig 1.45× → 1.23×; far crowns now carry their near colour;
- the density jump does **not** close. LOD2 lost the thickening that had propped it up, so
  billboard / LOD2 pixels go creosote 1.51 → 1.36 and pine 3.0 → 2.8 but white oak 1.37 → 1.45 and
  Douglas fir 2.5 → 2.6. What remains is not the mips: the billboard's side card shows its bake
  mirrored left-right (turned to face its bake camera, its overlap with LOD0 face-on goes
  0.62 → 0.73 for creosote, 0.69 → 0.79 for white oak); the conifer card rungs thin out at range
  (sub-pixel needles: even LOD0 covers a quarter of the billboard at 270 m); and a horizontal
  two-plane bake looks through the whole crown, denser than an elevated camera sees it.

**The chain's tail.** A 2×2 or 1×1 level can't hold a share
like a needle atlas's 31 %: rounding to its few texels, it passes none of them (or all). At a 0.4
cutoff every one of the 26 foliage atlases ends that way: most drop to nothing at 2×2 / 1×1
(white oak 0.34 → 0, Douglas fir 0.31 → 0, creosote 0.11 → 0), the rosettes and the dogwood turn
solid (→ 1.0). A card a pixel or two across samples exactly those levels, so it vanished: the
impostor bake renders LOD0 at the switch's scale, where the fir's 0.6 m needle cards are ~2 texels,
and every one of its 144 views held only bark (the far fir read brown, and black when backlit);
the viewer's own LOD1 loses needles the same way near its far end. `applyCoverageMips` now ends
the chain at the last level whose share stays within half of level 0's (`heldLevels`); three
allocates `texture.mipmaps.length` levels and the sampler clamps there, so a tiny card keeps its
share as a speckle of the right density. Companion maps follow their albedo's level count.

**Costs** (measured): GPU texture memory unchanged (same format; the tail cut above drops the
last one or two levels, a few bytes). The CPU
chain takes 31–56 ms per 1024² atlas in the browser, 145–180 ms for a species' four maps at load;
per bake channel it costs about what the dilation it replaces did, and the app's billboard and
card bakes timed −17 % to +10 % against before (run-to-run noise). Grove frame time unchanged.
The baked pixels now live in JS arrays instead of canvases, plus their levels (+⅓): +29 MB of
process memory in the measured creosote scene, +14 MB for each further billboard bake.

## Multi-view impostors IMPLEMENTED (the far LOD, baked from LOD0 from 144 directions)

The two crossed cards are gone. The last rung of every plant, and every grove tree past the
billboard distance, is now an impostor: LOD0 photographed from 144 directions, drawn as one
camera-facing quad (2 triangles, the crossed cards were 4) that shows the three views nearest the
camera, one picked per pixel by weight. Code: `core/impostor-layout.js` (the view grid, pure math), `core/impostor.js`
(bake, assembly, calibration, glTF fallback), `core/impostor-material.js` (the TSL material).

**What the crossed cards got wrong** (measured at the switch, app lens): the side card showed its
bake mirrored; seen from above both cards vanished (far-LOD / LOD2 pixels 0.01–0.05 at 89°
elevation); at the horizon the union of two flat pictures was a solid blob (white oak 1.17–1.44×
LOD2's pixels, Douglas fir 2.0×, creosote 1.2–1.35×) and its flat dome shading had no
self-shadowing (white oak 1.17–1.44× LOD2's luminance).

**The views.** A hemi-octahedral grid (the octahedral-impostor layout; Cigolle et al.'s
hemi-octahedral unit-vector map, y up), 12 × 12: the square's edge is the horizon (44 views,
~8° apart), its centre the zenith (rings ~16° apart up to ~84°), so ground cameras, raised ones
and eidoverse fly-overs straight down are all within a few degrees of a view. Each view is an
orthographic picture of the plant's bounding sphere (centred on the trunk axis), 128 × 128
texels, into a 1536² atlas. Bake (`bakeImpostorAtlas`, on the bake worker): all 144 views of
a channel render into one target through per-view viewports, then one readback per channel.
- **albedo** RGB: the colour LOD0's surfaces have of themselves, unlit (`ownColour` in
  `impostor.js`; under a white sky the leaves' wax and the light through their blades came along,
  a grey cast that was then lit a second time), half-float target, sRGB bytes; **A**: coverage, LOD0's own cut.
- **normal + depth + translucency**: the shading normal each LOD0 material really shades with
  (the leaves' canopy dome + relief, the bark's normal map: `ShadingNormalCapture`), in the tree's
  own frame as a hemi-octahedral pair about +y (RG); the surface's height above the view's picture
  plane over ±R (B); the luminance of LOD0's thickness colour (A: translucency × per-leaf thickness
  × transmit, 0 on bark). Roughness is one value per species (the foliage roughness map's mean over
  its coverage): it varies little across a crown and would cost a third atlas. (A plain
  `MeshBasicNodeMaterial` can't capture it: its `normalView` is the face-flipped *geometric*
  normal whatever `normalNode` says; see *Matching LOD0*, below.)
- both atlases get the coverage-preserving chain (`coverage-mips.js`): the albedo's alpha **box-filtered** (a level's alpha is
  the share of its footprint LOD0 covers, which the runtime alpha-tests texel by texel), the
  normal atlas averaged by the albedo's coverage, its translucency averaged and filled like colour
  (`alphaIsData`); the push-pull fill gives every empty texel the colour, normal and depth of the
  foliage around it, so no edge halos.
- The worker's copies of LOD0's leaf maps now get the same coverage-preserving mips the viewer's
  have: a view renders a leaf ~8× minified, and without mips the alpha test aliased the crown
  into sparse dots with the bark showing through. Small cards sample the chain's last levels,
  which is why the chain now stops where it can still hold the leaf's share (*The chain's tail*,
  above): before that the Douglas fir's views held no needles at all.

**At runtime** (one draw per plant; the grove is one InstancedMesh):
- the vertex stage builds the quad for **whichever camera renders it**: the view camera, or the
  sun's orthographic shadow camera, so the shadow is cast by the views that look from the sun;
- the view direction, in the tree's own frame (per-instance yaw and scale undone), picks a grid
  cell; the cell is split on its diagonal into the three views of its triangle with barycentric
  weights, and each pixel draws **one** of them, picked with probability = its weight (the views
  take their shares of a per-pixel noise in a fixed order, by atlas index, so the shares follow
  the camera continuously and crossing into the next triangle moves no pixel's pick): an orbit or a
  climb never swaps a picture;
- per view, each corner's ray is intersected with that view's picture plane (the frame UV and a
  parallax slope); in the fragment the depth at that UV moves the sample along the ray, so the
  view lands on the crown's surface;
- **wind**: the pixel's reconstructed surface point is pushed by LOD0's own sway field
  (`wind.js swayAt`, `windStrength × 0.35 × weight`, the foliage weight = the mean twig weight of
  LOD0's terminal stems, the bark ramped by height); grove trees take one phase per tree, as
  their LOD2 does;
- **light**: three's own sun, sky and shadows on the baked shading normals, at the species'
  roughness widened for the normals a texel averages, Toksvig-style, by the level read: none at
  level 0, where a texel holds about one leaf's normal, `sqrt(r² + 0.45)` from level 3 on (at the
  leaves' own roughness the smooth averaged crown tops of the far forest caught the sun as one
  sheet of grazing specular, white toward the sun). Widened at every level, the impostor at its
  switch, read a level finer, lost the glints LOD0's and the cards' sunlit leaves catch (their
  roughness maps, per texel): the hornbeam's with the sun behind the viewer 0 % of its crown's
  pixels near white against LOD0's 15 % and the cards' 16 %, the tulip poplar's against the sun
  1.6 % against 9.1 %, and the crown's hue a step greener; by the level, 13.1 % and 9.3 %, and
  the hue the cards' (the grove toward the sun unchanged). Some crowns at their leaves' roughness
  catch the sun as a sheet against it, which the rung doesn't: the light the tone does not scale
  outshines the rung by itself (the pine's, the ash's, a camera's tone below 0). When the tone's
  probe finds a camera against the sun under the curve's floor (0.5), the crown widens the
  roughness it keeps there by the least share of the full widening (a half, three quarters, all
  of it) that brings every camera against the sun over the floor, the tone measured again at each
  (`uLeafRoughness`; the forest's bands take it): six of the 38 species take half (cherry, common
  lime, horse chestnut, London plane, sycamore maple) or three quarters (European ash), the two
  pines (ponderosa, loblolly) all of it. Over all 38, the impostor's hue against its rung's at the
  switch (green over blue, the worst of three views) went from 37 % off at the median to 13 %, more
  than 25 % off for 7 species against 24 (the tulip poplar's from 87 % to its rung's), the share of
  near-white pixels from 6.6 points apart at the median to 1.9; shadows are **received at the surface point**
  (`receivedShadowPositionNode`) and the **depth written is that point's** (`depthNode`), in both
  passes, so the crown self-shadows like LOD0 against the impostor's own sun-view depth (the
  receiver moves toward the sun by one depth step per mip footprint, 2^lod: at a constant bias
  the far crown self-shadowed more with every halving; 2.5 steps, the bias before the shadow was
  drawn through the texels the crown shows, now shades the crowns 1–4 % brighter than one step,
  away from LOD0); translucency is LOD0's
  thickness colour (its luminance, re-tinted by the species transmit colour) with the leaf SSS
  constants;
- **past the shadow map** (`FarLitSSSMaterial`; the grove's trees 60–90 m from the centre, the
  horizon forest's past its sun camera) no shadow reaches a crown, so its sun term, direct light
  and translucency alike, the sky untouched, is scaled by the share of the crown the sun reaches
  (`farSunShare`): on a sphere about the crown's centre, 0.8 on the sun's side falling to a floor
  on the far side, the floor and the fall set by the crown's opacity measured in the bake
  (`crownOpacity`, the mean coverage of the horizon views; the floor 0.08 for the densest crowns,
  0.25 for the sparsest). The horizon forest's near LOD2 cards, the grove's cards and the canopy
  shell take the same sphere and numbers (`farCrown`), so a tree changing rung changes no light;
- **coverage**: the picked view's alpha at the pixel's mip level is the share of the pixel LOD0
  covers in that view (the chain is box-filtered); the pixel keeps the texel where that share beats
  the texel's own threshold, hashed per atlas texel in [1/16, 15/16], so a far crown is a speckle of
  whole pixels at LOD0's density, as LOD0's own alpha-tested leaves are (a band 1/8 wide about the
  threshold rides alpha to coverage, so edges that cross it stay antialiased). Magnified (a texel
  wider than a pixel) the share is sharpened about 0.38, the coverage at which a bilinear tent over
  one covered texel holds that texel's area, so close up the edges stay as crisp as the texels. The
  shadow map takes the same test, its one sample a texel: the texels the viewer sees are the ones
  that cast, and the crown passes the light its gaps pass;
- **at the switch** the impostor is thinned to the density of the rung it replaces (the gain,
  below), whole 4 × 4-texel clumps at a time (texel by texel the crown turned to a pale dust; LOD2's
  sparseness is gaps between clusters), easing back to LOD0's density by 1.25× the switch distance;
  a gain over 1 (an impostor thinner than its rung) thickens the part-covered texels instead. The
  shadow camera always draws gain 1, or the switch would thin the tree's shadow. Over the same
  window the mip level read eases from one level finer than the pixel's footprint to the
  footprint's own (`uLodBias`, 1; the main view only): LOD0 and the cards draw a far crown a few
  point samples a pixel, each one leaf lit or in shadow, a fine mottle, where the footprint's own
  level averaged dozens of leaves a texel, and the olive's impostor at its switch (about 200 m)
  read as a smooth pale lit half and a dark half, its limbs solid shapes between them;
- tried and dropped (*Matching LOD0*, below): votes per view at the chain's
  cutoff, one mip level coarser, added up by weight (kept the trunk-near core, the fir a column);
  alpha to coverage on the share itself (a pale see-through crown); a screen-space dither (a
  screen-door lattice);
- **grove**: per-tree base, uniform scale and yaw (the slot's own), a foliage tint keyed on the
  tree's base position (the forest cards apply the same one, `groveTint`), and past the shadow
  frustum the crown-sphere sun share above; N8AO's receiver mask stays 0 as for every baked card.

**Density at the switch (`calibrateImpostorCoverage`).** The views hold LOD0 at about the
switch's scale, but the rung the impostor replaces does not look like LOD0 there: at the switch,
app lens, the white oak's LOD2 covers 0.69 of LOD0's pixels, the Douglas fir's 0.54, the
creosote's 0.94, the red maple's 0.56, the pine's 0.69. So after every bake the app renders the
last rung the viewer sees (LOD2) and the impostor from six cameras at
the switch distance (four round the horizon at 10°, one at 40°, one at 70°), at the viewer's fov
and pixel density: the share of each pixel that the rung covers, summed (4× MSAA, its alpha cut
drawn as coverage only), against the impostor's covered share summed over its pixels (its alpha
before the test, which is what the test keeps on average). To count every pixel the rung at least
half covers as a whole one, as was done at first, made far pictures of fine foliage too dense, since
few of its pixels are ever full: cover past the switch against before it, New York fern 1.26 and now
1.07, oleander 1.18 and 1.08, date palm 1.15 and 1.08; crowns of broad leaves stay as they were
(white oak 0.98). The gain is their ratio, within 0.5 to 1.5; it
applies just past the switch and eases to 1 (LOD0's density) by 1.25× the switch distance, so the
far crowns are LOD0's and only the switch is matched to the rung. The content stays LOD0's.
Measured (125–150 ms per bake, on the main thread):

| | gain | rung pixels | impostor pixels at gain 1 |
|---|---|---|---|
| white oak (116 m) | 0.70 | 19 659 | 28 280 |
| Douglas fir (272 m) | 0.51 | 3 910 | 7 689 |
| creosote (20 m) | 1.04 | 25 953 | 25 006 |
| red maple (127 m) | 0.58 | 8 132 | 14 076 |
| pine (261 m) | 0.58 | 3 254 | 5 596 |

(A gain that moved a vote threshold between the views, floored at 0.58, was tried first: every
species but the creosote sat on the floor, so the impostors stayed 1.4–1.7× as dense as the rung
they replaced, and thinning past that floor shrank the crown instead of thinning it.)

**Tone at the switch (`calibrateImpostorTone`).** With the density matched, the impostor still
read brighter than the rung it replaced for most broadleaves (the crown's mean colour at the
switch, from the hero camera: walnut 1.24× LOD2's, ash 1.23, hornbeam 1.22, horse chestnut 1.19,
London plane 1.17, pine 1.13) and darker for a few (olive 0.92, date palm 0.93). Term by term
(tele lens, 4 directions, front / back lit) it is the shadow the crown casts on itself: LOD0 lit
under the impostor's shadow map reads 1.10 / 1.13× its own luminance (horse chestnut) and 1.25 /
1.72× (pine), the impostor lit under LOD0's map 0.95 / 1.00 and 0.83 / 1.03. One reconstructed
surface per pixel casts and receives less of it than LOD0's layers of leaves; the receiver's
bias, the roughness and the density gain each move it by under 5 %. So after the density, the
app draws the rung and then the impostor lit by copies of the scene's own lights (the sun aimed
through the crown, its shadow map the scene's own size, bias and frustum), and each white
through its own alpha, from thirteen cameras at the switch distance with the viewer's fov and pixel
density: eight 12° up at 0, 60, 120, 150, 180, 210, 240 and 300° from the sun's azimuth, four 24° up
at 0, 150, 180 and 210° (the same cosine to the sun seen from higher shows more of the crown's lit
top), one 50° up beside it. Per camera the tone that matches puts the impostor's mean lit colour at
the rung's (the part of its light the tone does not scale stands: *The part the tone does not
scale*, below), and it depends on where the viewer stands against the sun: flat from the sun behind
the viewer to well past beside it, then climbing steeply against it, where the rung's cards glow
(the ash: 0.76–0.83, then 1.53). So the tone is a piecewise-linear curve in the cosine between
the sun and the viewer seen from the crown's centre, through the cameras' values (knots at −1,
−0.75, −0.5, −0.25, 0.5 and 1, within 0.35 to 2.5: four against the sun, where it climbs; with
five evenly spaced the straight line from −1 to −0.5 missed the cameras between by 6–8 % at the
median, `TONE_KNOTS`), and scales the impostor's albedo and translucency per
tree, at every distance. The forest's far variant past the shadow map keeps tone 1: its
crown-sphere sun share is matched to LOD0 on its own. The crown's mean colour, LOD2 → impostor,
all 38 species, the viewer with the sun behind / beside / against them: 0.94–1.09 / 0.97–1.06 /
0.94–1.08, against 0.92–1.24 from one camera before, sixteen species then more than 8 % off. Now
none is more than 8 % off with the sun behind or beside the viewer, and against it the sycamore
maple reads 1.08 and the weeping willow, whose vines now hand over to the impostor directly (*The
weeping willow's ladder*, below), 0.91 (the coppiced hornbeam, whose impostor takes over at 20 m, 0.96). Cost: 0.5–2 s the first time
a species bakes (the probe's lighting builds each material's pipeline once), under 1 s after; the
heaviest crowns (walnut, London plane, horse chestnut, olive) more, every pass of theirs 1–2 s.

**Card coverage at the switch (`calibrateCardCoverage`).** A card pictures its twig's leaves on
one plane, and against LOD0's leaves the card rungs covered 0.80–1.47 of the crown at their
switch: some thinned (apple 0.81, American sycamore 0.83, dogwood 0.85, sweetgum 0.89, red maple
and fig 0.90, their limbs showing through), the conifers' needle sprays thickened into solid
blades (ponderosa pine 1.47, loblolly 1.22; ash 1.22, cherry 1.10). Each card set now carries one
coverage gain, shared by its materials and the forest's copies (the drawn cut falls or rises by
it, and so does a see-through set's dithered far cut; a species' `lod2CoverGain` is where it
starts, and what stays without a bake). Before the tones and the impostor's density, the bake
draws LOD0 and the card rung white through their own cuts from six cameras round the plant and
two above it, at the card switch's distance with the viewer's fov and pixel density, and bisects
the gain (0.4–8) until the cards' coverage matches LOD0's: every set now 0.97–1.02 (the apple
the lowest, at a gain near 8; the tamarisk's haze, 0.80 before its dithered cut took the gain,
1.01). Cost: 0.3–4.0 s (median 0.6 s) a bake, the most for a species' first, whose white pipelines
it builds for the tone's probe after it.

**Card tone at the switch (`calibrateCardTone`).** The card rung read brighter than the leaves it
replaces, most against the sun, where its cards glow evenly over their whole area while LOD0's
back-lit crown is a few bright leaves over a shaded inside. LOD1 → LOD2 at the card rung's switch,
the sun behind / beside / against the viewer, same cameras: weeping willow 1.31 / 1.24 / 1.50, ash
1.22 / 1.10 / 1.11, horse chestnut 1.21 / 1.09 / 1.12, olive 1.16 / 1.10 / 1.28, apple 1.12 / 1.12 /
1.28. The impostor's probe now first measures LOD0's leaves against the card rung, at the card
rung's switch distance from the same nine cameras round the sun, and fits the same curve in the
cosine between the sun and the viewer; the card materials (each set's, its forest twin's and the
forest's merged cards') scale their albedo and translucency by it, per tree, fading to 1 with the
cards' far fade. The impostor's tone is then measured against the rung as it now draws.

Against the sun that left the card rung up to 1.21× its leaves, and colour on the pixels both
rungs cover up to 1.48×: its crown went unshadowed. The cards cast at the cut they are drawn
with, and a card, its twig's leaves on one plane, seen aslant from the sun covers less than
LOD0's leaves do in their clusters: the rung threw a pale shadow, on the ground and on its own
crown, where LOD0's leaves threw a dense one (the olive's LOD2 shadow was its branches), and the
side a viewer sees against the sun is the crown's shaded side. The cards now cast through a lower
cut than they draw with (0.12 against 0.35): three's shadow pass reads a material's plain
`alphaTest`, never its `alphaTestNode`, so the number is the shadow's cut and the drawn cut rides
the node (an exported card keeps the drawn one as its `alphaCutoff`). Those five now, with the
coverage matched, the tone solved for the part it does not scale (below) and the curve's knots
four against the sun: 0.92 / 0.96 / 1.04 (the willow's sheets, which the app no longer draws), 0.99 / 1.00 / 1.00, 1.04 / 1.00 / 1.00, 0.97 / 0.99 /
1.03, 1.01 / 1.00 / 1.05; all 38 species 0.92–1.07 / 0.96–1.06 / 0.98–1.07: none more than 8 %
off from any side (the fig against the sun the most, 1.07; the weeping willow's sheets need a
tone of 0.44 exactly against the sun, under the curve's old floor of 0.5, now 0.35), against
twelve against the sun before the shadow. Cost: 0.8–2 s the first time a species with cards bakes (median 2.0 s), on top
of the impostor's: the probe lights LOD0's leaves and the cards under its own copies of the
scene's lights, building their pipelines; the heaviest crowns, every pass of theirs 1–2 s, up to
9 s.

**The part the tone does not scale.** Both probes solved a tone as if all of a rung's light
scaled with it. Not all of it does: the specular, and whatever else a tone does not multiply,
stands. Drawn once more with its tone at 0 (one synchronous render a camera, the tone put back
before the app's next frame, which draws the same uniforms), that part was, against the sun,
18–63 % of a card rung's light (the Norway maple's 47 %, the apple's 36 %, the quaking aspen's 63 %)
and up to 26 % of an impostor's (the coppiced hornbeam's); with the sun behind the viewer 4–29 %
of the cards' (the loblolly's needles the most) and 3–14 % of an impostor's.
Solved as if it scaled, a tone that had to fall fell too little: the Norway maple's cards at their
tone 0.83 drew 1.09× LOD0's leaves against the sun, the apple's at 0.72 1.14×, as the survey
measured them (1.08 and 1.13); and a tone that had to rise rose too little. Each camera's tone now
puts the part that stands plus the scaled rest at the reference's colour. Against the sun, LOD1 →
LOD2: Norway maple 1.08 → 1.05, apple 1.09 → 1.06, weeping willow 1.12 → 1.08; LOD2 → impostor:
sweetgum 0.91 → 0.95, hornbeam 0.85 → 0.88; no step of the 38 species' further from 1 by more than
3 points. Cost: a fifth pass on top of the probe's four (median 83 ms for the cards, 54 ms for the
impostor).

**The weeping willow's ladder.** The willow's card rung pictures each feeder's curtain on one
crossed pair of gravity-aligned sheets. From every side, at eye level as from above, it read as
separate smooth curtain strips with gaps between them, against LOD0's and LOD1's one veil of
fine streaks: the curtains gather at their feeders, where the vines of neighbouring feeders
interleave. Neither more vines a sheet, a darker shadow on it, a finer mip, an alpha dither nor a
second pair turned 45° closed it (the coverage match thinned each denser variant back), so the
app draws no grouped-sheet rung for the willow (`foliage.groupedCardsInApp: false`: the rung is
built and kept out of range, `setLodDistances`): LOD1's vines hold until the impostor, baked from LOD0,
which keeps the veil. The forest's willows still draw the sheets. At the
impostor's switch LOD1's vines are under a pixel, their cover a haze over every pixel they cross,
two thirds of the impostor's in total; matched to that, the impostor thinned in clumps and the
veil turned to holes, so the willow's impostor never thins (`impostorMinGain: 1`). LOD1 →
impostor, the sun behind / beside / against the viewer: 1.05 / 0.97 / 0.91. LOD1 costs 34,240
triangles against the sheets' 8,976, on the one tree in view, from LOD2's switch to the impostor's.

**The layout, chosen by measurement** (LOD0 against the impostor over 36 directions between
views, at the billboard distance; image error = mean |ΔRGB| over the union of both silhouettes,
app lens):

| views × texels | GPU MB | bake ms (oak / fir / creosote) | error oak / fir / creosote | IoU oak / fir / creosote |
|---|---|---|---|---|
| 8 × 128 | 10.7 | 186 / 207 / 284 | 66.9 / 82.6 / 75.9 | 0.71 / 0.38 / 0.62 |
| 12 × 64 | 6.0 | 147 / 142 / 243 | 95.6 / 86.7 / 77.6 | 0.47 / 0.38 / 0.59 |
| **12 × 128** | **24** | **333 / 304 / 399** | **63.9 / 82.4 / 73.7** | **0.74 / 0.41 / 0.64** |
| 16 × 64 | 10.7 | 198 / 209 / 301 | 95.4 / 88.0 / 76.7 | 0.47 / 0.39 / 0.59 |
| 16 × 128 | 42.7 | 504 / 487 / 613 | 62.9 / 82.8 / 72.8 | 0.75 / 0.43 / 0.65 |
| 8 × 256 | 42.7 | 462 / 461 / 570 | 61.2 / 70.0 / 75.5 | 0.77 / 0.39 / 0.63 |
| 12 × 256 | 96 | 988 / 952 / 1088 | 57.8 / 67.7 / 73.6 | 0.79 / 0.41 / 0.65 |

View resolution matters more than the view count at the switch (64-texel views lose the oak's
crown), and past 12 × 12 views the gain is small; 12 × 128 costs about half the crossed cards'
44.7 MB (2 views × 4 channels × 1024², mipped). Both are panel options (*Impostor views*,
*Impostor view res*). (The table was measured on an earlier version of the coverage chain and the
view pick, which move its numbers, the fir's most; it has not been re-run.) A 2× supersampled bake
was tried and dropped while a card was one large leaf: it made the oak denser than LOD0 and the fir sparser, for 3× the bake time. With whole
shoots on the cards (leaves at life size, half a bake texel wide) it is the rule (`bakeSamples`): with one sample a texel the oak's far
picture kept 0.56 of the pixels its twig cards cover, with two 1.1, which the density calibration then evens out.

**Against the crossed cards it replaces** (app lens, fov 50, 1280 × 720):
- **from above** the crossed cards vanished (0.01–0.05 of LOD2's pixels at 89°); the impostor has
  a view straight down;
- **past the switch** the crossed cards thickened with distance (far LOD / LOD0 pixels at 1–6× the
  billboard distance: white oak 1.05 → 2.84, Douglas fir 4.0 → 4.7, creosote 1.24 → 4.1); the
  impostor keeps LOD0's density (*Matching LOD0*, below);
- **in an orbit** the views blend continuously and nothing swaps;
- **wind**: the crossed cards did not sway; the impostor sways with LOD0's own sway field
  (correlation with LOD0's motion at the switch 0.85–0.99).

**Matching LOD0.** Whether the impostor reads as the same tree as LOD0 from the same camera came
down to four things, each found by switching one term at a time, LOD0 against the impostor from
the same camera, front- and back-lit:
- *dark crowns and blotches: the baked normals were the cards'.* The capture material was a plain
  `MeshBasicNodeMaterial`, whose `normalView` is the face-flipped geometric normal whatever
  `normalNode` says, so the atlas held each leaf card's flat orientation instead of the canopy dome
  and relief LOD0 shades with: 65° from LOD0's shading normal on average (18° now). Cards turned
  from the light shaded dark in patches; under the sky alone 0.41 of the white oak's impostor was
  blotched against 0.0003 of LOD0. `ShadingNormalCapture` takes the material's own shading normal,
  and the normals are kept in the tree's frame rather than each view's, so neighbouring views
  agree on them (the back-lit oak 0.62 of LOD0's luminance with the card normals, 0.88 with view-
  space shading normals, ~1.0 in the tree's frame).
- *the column: the votes.* Each view voted *covered* at the 0.35 cut one mip level coarser, on a
  chain that keeps its share by filling it with the densest texels first, and the gain asked most
  views to agree: at range only the trunk-near core passed (the fir's coverage 0.62 of LOD0's at
  1.5× the switch, the pine's 0.40). Box-filtered alpha, one view per pixel and the per-texel test
  draw the share LOD0 covers (0.97 and 0.92). Blending three views that disagree needle by needle
  had also made a pale haze: three speckles at a third of their coverage each.
- *the white flash: sun terms with nothing to shade them past the shadow map.* The near bucket's
  LOD2 cards out there had their albedo dimmed by the old analytic term but neither their
  translucency nor their specular, so crowns toward the sun glowed white: with the impostors (and
  their grow-in) hidden the near crowns still flashed; with the near bucket hidden nothing did;
  its translucency off took out most of it. Once the normals were right, the impostors' smooth
  averaged crowns also caught grazing specular toward the sun (roughness 1 removed it). The
  sun-share material (`FarLitSSSMaterial`: the sun's diffuse, specular and translucency scaled
  together, the sky untouched) and the widened roughness took out both: the pan's last frames
  are green.
- *far crowns against the light*: the crown-sphere share was calibrated against LOD0 under its
  real shadow (the tree moved 130 m out past the map, the same camera; impostor / LOD0, front /
  back-lit): white oak 0.92 / 1.21, red maple 0.95 / 1.17, Douglas fir 0.93 / 1.04, pine 0.98 /
  1.05. The old analytic term on the corrected normals gave 1.25 / 1.82 (oak) and 1.18 / 1.30
  (fir); LOD0 itself out there, unshadowed, 1.20 / 2.00.

LOD0 against the impostor, the same camera, 13 directions (8 round the horizon at 8°, 4 at 35°,
one at 80°) at 1.5× the switch distance, each front- and back-lit, tele lens (the plant ~500 px
tall) and the app's (fov 50). Luminance: the impostor's over LOD0's, display luma over the pixels
each covers. Shape IoU: the two coverage maps box-blurred over 4 % of the plant's height (where
the silhouette and its density agree); pixel IoU counts whether two speckles land on the same
pixel, which two speckled crowns of the same density mostly don't. Blotches: pixels whose 3 × 3
mean falls under 0.65 of LOD0's local mean (LOD0's own share by the same test in brackets).

| tele lens | luminance, all (front / back) | shape IoU | pixel IoU | coverage | blotches |
|---|---|---|---|---|---|
| white oak | 1.05 (1.03 / 1.07) | 0.92 | 0.80 | 1.05 | 0.10 (0.21) |
| Douglas fir | 1.01 (0.95 / 1.08) | 0.92 | 0.66 | 0.97 | 0.14 (0.24) |
| creosote | 1.01 (1.00 / 1.01) | 0.80 | 0.60 | 0.81 | 0.06 (0.04) |
| red maple | 1.05 (1.02 / 1.08) | 0.92 | 0.77 | 1.06 | 0.08 (0.20) |
| pine | 1.20 (1.05 / 1.34) | 0.76 | 0.64 | 0.76 | 0.08 (0.28) |

| app lens | luminance, all (front / back) | shape IoU | pixel IoU | coverage | blotches |
|---|---|---|---|---|---|
| white oak | 1.03 (1.04 / 1.02) | 0.90 | 0.78 | 1.00 | 0.07 (0.07) |
| Douglas fir | 1.00 (1.02 / 0.98) | 0.80 | 0.56 | 1.02 | 0.10 (0.05) |
| creosote | 1.07 (1.11 / 1.04) | 0.77 | 0.47 | 1.11 | 0.02 (0.04) |
| red maple | 1.00 (1.00 / 1.00) | 0.85 | 0.72 | 0.99 | 0.05 (0.03) |
| pine | 1.44 (1.50 / 1.39) | 0.72 | 0.41 | 1.31 | 0.03 (0.21) |

(The pine at the app lens: there LOD0's needles thin out under their alpha cut, which the
impostor, baked close up, does not, so it covers 1.31× LOD0's pixels and reads brighter with them.)

**At the switch** (1.02× the switch distance, app lens, 8 directions round the horizon 8° up, the
app's sun, on a plain background) the impostor has the rung's density and its tone, and the card
rung sits within 5 % of LOD0's luminance for the broadleaves:

| | impostor / LOD2 luminance | impostor / LOD2 pixels | LOD2 / LOD0 luminance, pixels | impostor / LOD0 luminance |
|---|---|---|---|---|
| white oak | 1.04 | 1.01 | 1.05, 0.91 | 1.09 |
| Douglas fir | 1.08 | 1.05 | 0.97, 0.73 | 1.05 |
| creosote | 1.02 | 1.04 | 1.01, 0.95 | 1.03 |
| red maple | 1.05 | 1.02 | 1.03, 0.86 | 1.08 |
| pine | 1.20 | 0.91 | 1.23, 1.79 | 1.46 |

(Before the tone: 1.07, 1.16, 0.98, 1.07, 1.42. Against the plain background the pine's sparse
needles leave it 1.20; over its crown in the scene, its ground showing through, the step is 1.01
from the hero camera, 1.01 beside it and 0.98 against the sun.)

(The pine's card rung covers 1.79× LOD0's pixels there: at that range LOD0's needles thin out
under their alpha cut, while its twig cards keep theirs.)

- **In motion.** A dolly through every switch (the change at each switch over the dolly's own
  median frame-to-frame change): LOD2 → impostor, white oak 2.9, Douglas fir 2.3, creosote 1.7
  (LOD1 → LOD2 2.2 / 1.5 / 1.6): still each dolly's largest step, now for the pattern rather
  than the tone (the oak's card rung draws its leaves in clusters a few pixels across, the
  impostor in a fine speckle).
  A slow orbit at 1.3× the switch (480 frames for 360°; the mean change between frames over the
  plant, median / max): white oak 20.6 / 25.8 (LOD0 24.3 / 28.0), Douglas fir 29.6 / 36.3 (LOD0
  32.0 / 33.4), creosote 24.9 / 33.4 (LOD0 35.9 / 42.1): the speckle moves about as LOD0's
  leaves do.
- **Tried and dropped**: the pick's noise per texel-sized cell of the quad instead of
  per pixel (magnified, the texel grid showed as square blocks), thinning at the switch texel by
  texel (a pale dust; whole 4 × 4 clumps now).

**Costs** (measured, headless Chrome WebGPU, RTX 5090 laptop):
- **bake**, on the worker (144 views, two readbacks, both coverage chains): white oak 378–445 ms,
  Douglas fir 363–379 ms, creosote 445–461 ms over three runs (render 33–47, readback 68–162,
  chains 204–311). The app's whole far-LOD rebake, from the request to the impostor on screen
  with its density calibration: about 0.65–0.77 s, and the tone's after it;
- **calibration**: the density 125–150 ms on the main thread, once per bake; the tone 0.4–1.6 s
  the first time a species bakes (its materials' pipelines under the probe's light), about 0.5 s
  after (nine cameras, four shots each, one shadow map per lit object);
- **memory**: 24 MiB of atlas per species (two 1536² RGBA8 chains) against the crossed cards'
  44.7 MB; a page with three species loaded in turn tracked 499 MB of GPU textures against 667 MB
  with the crossed cards;
- **triangles**: the far rung 4 → 2 for all 20 species; every other
  rung unchanged (never higher);
- **frame time** (GPU, median of three runs; white oak / Douglas fir / creosote scenes): grove walk
  0.73 / 0.62 / 0.59 → 0.57 / 0.58 / 0.56 ms, RTS view 0.64 / 0.66 / 0.67 → 0.57 / 0.57 / 0.58 ms,
  hero at its billboard distance 0.68 / 0.65 / 0.62 → 0.59 / 0.53 / 0.58 ms: no worse, within the
  ±0.15 ms one build varies between runs (one quad per tree instead of two, a heavier fragment).
  The grove orbit (white oak, back to back): GPU 0.52–0.59 → 0.53–0.57 ms over eight positions,
  frame interval p95 6.6–6.7 → 6.8–6.9 ms, the grove's far LOD 50 → 25 instances. The fragment
  fetches one view (three fetches), where blending three views with their votes took twelve, 5–18 %
  more in the horizon forest (`horizon-forest.md`, *Costs*);
- **glTF**: white oak 18.7 → 20.1 MB, Douglas fir 18.1 → 18.5 MB, creosote 12.7 → 13.3 MB (the
  atlas extension's two images).

**What the glTF export carries.** Engines without the shader get the far LOD as two crossed
cards (`<Species>_LOD3`: `billboard_front` / `billboard_side`, 4 triangles), cut from the
impostor's own +z and +x views (the side card the right way round): base colour + coverage
(alpha mask 0.35), a tangent-space normal map (a view's own space is the card's tangent space),
`KHR_materials_diffuse_transmission` from its translucency, roughness as a factor. The front
card's material also carries the whole atlas in a `SEEDTHREE_impostor` extension (layout, grid,
view size, sphere centre and radius, the albedo and normal-depth images) for engines that run an
octahedral-impostor shader; loaders that don't know it ignore it.

**Limits.** The cards' coverage, the impostor's density and the two tones are measured once per bake, at the switch distances
and under the sun of that moment: moving the *Billboard at* or *LOD2 at* slider or the sun does not
re-measure them. Past the card switch the card rung holds the crown's brightness with distance, as
a lit crown does; LOD0, never drawn out there, darkens as its leaves go under a pixel (with the sun
behind the viewer, the leaves' own colour at the far switch against at the card switch: sycamore
maple 0.64×, weeping willow 0.59×, common lime 0.72×, London plane 0.76×; the rung's 0.89–0.97×),
so against LOD0 at the far switch the rung reads up to 1.27× (median of the 38: 1.01). The rungs
are matched where they meet, so this is no step. Against the sun the card rung stays up to 7 % brighter than its leaves (the fig,
the card tone above), and the impostor up to 8 % brighter than its rung (the sycamore maple) and
9 % darker (the weeping willow's, against its vines): the tones match colour on
a black background, while against the sun a bright one shows through whatever a rung leaves
uncovered, and the cosine to the sun alone does not hold everything that changes against it (the
tones two cameras at the same cosine find on either side of the crown differ by 3 % at the median
for the cards and 6 % for the impostor, up to 22 % for the pine's cards and 31 % for the olive's
impostor). The tone matches the crown's mean colour, not
its pattern: the impostor's self-shadow still
lies on one surface per pixel, so its crown is evener than LOD0's, whose interior, seen through
the gaps, is darker; and the crowns that widen their roughness (*light*, above) glint less than
LOD0's sunlit leaves, the two that widen it all the way not at all: the ponderosa pine's hue at the
switch 47 % off its rung's against the sun, the loblolly's 45 % from the side, the ash's (three
quarters) 31 %. Past the shadow map the back-lit broadleaf
crowns read ~1.2× LOD0 under its real
shadow (white oak 1.21, red maple 1.17; front-lit 0.92–0.95): one sphere stands in for the crown's
own shadow. The per-pixel IoU fell for the speckled crowns at the app lens (their speckle lands on
other pixels than LOD0's) while the shape IoU rose for every species. Magnified past ~2× the
speckle is texel-sized squares. The pick's noise is per screen pixel: in motion the views' shares
move across the crown, measured as about LOD0's own frame-to-frame change. The far crown still
sways at ~0.6 of LOD0's amplitude. Not tested: MSAA off (the soft band
about each texel's threshold then has no samples), the WebGL2 fallback backend, and
`bakeImpostorLevel` under eidoverse's Deno engine.
## Leafy shoots: leaves at life size

One leaf a card is not enough for a crown: a tree of 15 m has some hundred thousand leaves, a model some ten to twenty thousand cards, so
single leaves had to be three to four times too large, and the whole tree looked like a small one. A card that carries a shoot of six to
thirteen leaves closes the crown with the leaves at their real size, in about the same triangles.

- **The pictures** (`scripts/texture/compose_shoots.py`): each leaf is a photographed one, bent along its midrib and down to its tip, set on a
  drawn twig by the species' arrangement (alternate or opposite, stalks, how the last leaves fan out, how far each leans over: `face`), seen from above through a
  depth buffer at three samples a texel each way. Upper leaves cover the lower ones and take light from them (ambient occlusion out to
  3 cm, in the colour, because the card is lit as one surface). The normal map holds each leaf's own lean and relief, so the leaves of a card catch the
  light differently. Four shoots an atlas, 2048², each foot at the middle of its rectangle's lower edge.
- **On the tree** (`foliage.pictures`, `splitPictures` in `core/leaf-cards.js`): every card draws one picture by its `share`, every second
  one turned half about its own length, which mirrors it. While a level still thins its leaves they are one mesh, so whichever stay
  keep their picture; then it is parted into one mesh a picture, all with the one leaf material. The export merges them again.
- **Branchlets in two steps.** A shoot of ten small leaves covers too little to fill a crown. One recipe grows the shoots (`<name>_twigs.json`) into the
  git-ignored `assets/leaves/sources/`, a second one takes those as its leaves and grows branchlets of half a metre to a metre (`<name>_shoots.json`).
  Loose ones, with gaps between the shoots: a branchlet without gaps reads as one large leaf from afar.
- **Single leaves** come from a photograph (`leaf_card_from_photo.py`) or out of the picture of a whole shoot (`cut_leaves.py`: hornbeam, beech).
- **How many** (`core/fullness.js`): the species gives the layers of leaf its crown holds (`foliage.fullness`); the count follows from the area the
  crown's shoots cover seen from the side and what one card covers of it. Published crowns, measured between their leaves from eye height, showed 8 to 40 % sky;
  these show 6 to 19 %, in most species with fewer triangles.
- **Twigs.** The shoots need fine twigs to sit on: one more level of 0.45 to 0.95 m, 5 to 12 shoots each. From LOD1 on a twig thinner than half a pixel at
  the level's distance is not drawn (its shoots bring their own), and what it cost goes to the leaves: LOD1 keeps up to nine tenths of them.
- **On edge.** A flat card seen from its side draws a whole shoot as one long streak. Turning there its alpha cut rises until nothing passes
  (between 14 and 3 degrees), so it thins out instead. Single leaves keep theirs: they are thin on edge in life as well.
- **How many.** About three layers of leaves over the crown's area look like a summer crown: cards x length² x width / length x the covered
  share of the picture (the tool prints it), divided by the area the crown covers.

### Needle shoots

The conifers had one flat feather a card, the right length and still wrong: its tidy outline read as a leaf from eight metres on. What
photographs show is depth. A pine's tuft is a ball, open for its outer half and dark at its heart; a fir's twigs are slender brushes,
swept forward, that fork and hang.

- **The pictures** (`scripts/texture/compose_needles.py`): each needle is a round strip in space, 1.3 to 1.6 mm thick, bent a little toward the
  twig's end, in threes with their brown sleeve on the pines. A pine's stand off the twig evenly over the ball, from 100 degrees at the back of the
  tuft to straight ahead. Those that point at the viewer come out short, near ones cover those behind, and their feet lie in
  shade (`inner`, `shade`).
- **Half as many needles a card, more cards a tuft.** With all of a tuft's needles in every picture its middle closed into a solid patch with lobes.
  With a quarter, and eight cards that lean 46 degrees outward at the tuft's back and 14 at its tip, it stays open at the
  edge from every side.
- **`fine` is 2 for them** (2.2 for the fir): a picture holds a quarter of its tuft, so far away two stand behind one another where it
  shows one.
- They thin out on edge like the shoots of leaves, by their share instead of a cut.
- **Alpha.** What is drawn by its share writes that share into the picture's alpha, and on a canvas with an alpha of its own (three's default) the page
  shone through every needle: pale ghosts. The app never showed it, its picture passing through a post chain. `keepsAlpha` (`by-share.js`, and in the
  loader) blends the alpha alone by its maximum, so whatever solid stands behind stays solid.

## Leaf atlas + atlas fruit (pomegranate, fig, tamarisk)

An optional second way to carry fruit and flowers, beside the orchard path
(apple/cherry hang real GLB fruit with its own material): put every foliage
picture — leaf card, flower card, fruit skin — on ONE leaf texture, a LEAF
ATLAS, so the tree keeps two materials (bark + leaves). Pomegranate, fig and
tamarisk are built this way:

- **Atlas** — for pomegranate and fig `compose_shoots.py` grows the shoots from
  photographed leaves, `leaf_optics.py` sets their light, and
  `scripts/texture/fruit_skin.py` then lays the photographed skin of the fruit into
  its corner. For the tamarisk `scripts/texture/compose-leaf-atlas.mjs` packs chroma-keyed
  cutouts (`fit`: cropped, base at the slot bottom, `rot180` for sprigs
  authored hanging) and opaque swatches (`fill`, e.g. a seamless fruit skin;
  `mul=` for a darker calyx/neck copy) into one texture and prints each
  piece's UV rect + aspect. Then `dilate-alpha --fill --fill-rect <leaf rect>`
  → `derive-pbr` → `derive-translucency`, and grade the fruit/flower rects of
  the translucency map to ~0 (`grade-atlas-rect --gain 0`) so they never glow.
- **Leaf cards** — `foliage.leafUV` maps every leaf/cluster card onto its
  rect (`makeLeafGeometry` in `core/leaf-cards.js`); null = whole texture.
- **Accent cards** — `foliage.accents[]` (`{ uv, chance, perBranch, size,
  widthRatio, startFrac, downAngle, droop, enabled, cardBake }`) place extra
  card sets (flowers) on a fraction of the twigs with the leaf grammar, on the
  SAME leaf material (`buildAccentCards`). LOD0/LOD1 mesh them (LOD1 at half
  chance); the LOD2 card bake includes them unless `cardBake: false`.
- **Atlas fruit** — `fruit.atlas: { skin, calyx|neck }` + `fruit.shape`
  ('pomegranate' | 'fig') builds a small lathe mesh (`core/fruit.js
  makeAtlasFruitGeometry`) UV-mapped into the atlas, hung by `buildFruits` and
  drawn with the leaf material. With `fruit.outside` it is planned like any
  fruit that seeks the crown's outside (`planFruit`, ranked against LOD0's
  leaves; the fig's closed mound of big leaves hid every fig hung anywhere along
  its shoots), and the lighter rungs keep their share of that plan as the
  low-poly twin. It carries a per-vertex `aThickness = 0`;
  with `foliage.atlasFruit: true` the leaf material reads that as SOLID (true
  geometric normal instead of the canopy dome, no SSS, no flutter). Fruit
  rides LOD0 (hero mesh), LOD1 (½, low-poly twin) and the LOD2 card rung (¼,
  low-poly) as real geometry — a card bake can only fruit ¼/½/all of its few
  exemplar variants, which over-fruits the whole rung.
- **Export** — fruit is exported without dome-bent normals (it is solid).
  With `foliage.mergeExportPiles` (opt-in; the four garden species set it)
  `export-glb.js` merges the instanced piles that share a material before
  grouping, so leaves + fruit + accents write ONE leaves primitive per LOD;
  without it every pile keeps its own primitive, as before.
  With `foliage.singleSidedExport` (opt-in; the three leaf-atlas species) the
  dome-bent card piles are written with BOTH windings and the same outward
  normals, and the leaf material exports `doubleSided: false` (fruit is left
  as is) — see "Dome normals in other engines" below.
- **See-through crowns (tamarisk)** — a haze of thread-thin branchlets is
  built from MANY small cards on invisible guide twigs
  (`terminalStemsAreGuides`), plus three opt-in leaf-material knobs
  (`core/leaf-cards.js`; all default off, so other species are unchanged):
  `selfShadowFloor` (received shadow never darkens below it — no opaque dark
  cores), `shadowAlphaCut` (only texels at least this opaque cast shadow —
  speckled, not solid card shadows) and `alphaDitherMip` + `alphaDitherRange`
  (past that texture mip the alpha test fades into a screen-space dither, so a
  card covers ≈ its mean alpha at range instead of the solid lobed silhouette
  its averaged far mips pass at a fixed cutoff). The dither is render-only:
  `alphaTest` stays the exported glTF MASK cutoff, so an engine needs its own
  dithered/TAA opacity mask to get the same far haze. The LOD2 card material
  inherits `transmit` + `selfShadowFloor` when the floor is set, and the dither
  whenever a species sets it. The olive sets the dither alone (mip 6, range
  0.02-0.6): its shoot card is 12 % narrow leaf, and once filtered its far mips'
  isolated leaf texels fell under the fixed cut, on the shoots and on the card
  rung's twigs alike, so from about 100 m its crown read as bare grey wood until
  the impostor (baked up close) turned it green again at the switch.
  Tamarisk atlas recipe: branchlet + flower panicle keyed with `chroma-key`,
  `compose-leaf-atlas` (plume `fit:rot180:mul=0.74,0.73,0.62`, flower
  `fit:rot180:mul=1.12,1.02,0.95`), `grade-atlas-rect` on the plume rect
  (`--hue 70 --pull 0.55 --sat 0.85 --gamma 0.95 --gain 0.97`), then
  `dilate-alpha --fill --fill-rect <plume>` → `derive-pbr` →
  `derive-translucency` with the flower rect at `--gain 0.8` (pale petals do
  transmit; zeroing them rendered the spikes dark brown).
- **Needles (`foliage.fine`)**: a fir's needle is 2 mm wide, thinner than a pixel from a few steps
  away. Cut at a fixed alpha, a spray closes into a lobed leaf (the Douglas fir looked like an oak, the
  loblolly like a maple). With `fine` the picture's mipmaps hold plain means and each card is drawn by
  the share of a pixel it covers (`src/core/by-share.js`): alpha to coverage, and in a pass with one
  sample a pixel (bakes, shadow map) a dither. Every card shifts that share by a pattern of its own, so
  that cards one behind the other add up; with one pattern for all they covered the same samples, and a
  crown stayed see-through however deep. `fine: 2` says that two needles stand one behind the other where
  the picture shows one: a shoot carries them all round. The twig cards are pictured three times as
  large and hold the share too; the exported files say `byShare` (`docs/engine-export.md`).
- **Brightness** — an atlas species keeps `tint: 0xffffff` (a tint would grey its
  fruit and flowers too), so its leaf rect is graded into the library's range
  instead: the other broadleaves' effective leaf albedo (texture × tint, linear,
  over the alpha) runs 0.07–0.22 luminance at hue 81–93°. The pomegranate's
  spray is graded to 0.083 (`--hue 90 --pull 0.5 --sat 1.05 --gain 0.78`, just
  darker than the apple, as its glossy foliage is), the fig's leaf to 0.104
  (`--gain 0.85`), the tamarisk's plume to a greyer green, hue 60° → 79°
  (`--hue 92 --pull 0.6 --sat 0.9 --gain 0.88`). Then `derive-translucency`
  again, and the fruit/flower rects re-zeroed.

## Cones that sit on the shoots (`fruit.seats`)

A pine's leaves are pictures of whole bough ends, so the wood a cone grows on is pictured too. `fruit.seats` gives for every picture the places on that wood where a cone
can sit, `[u, v, du, dv]`: the point, and which way the shoot runs there. (They are read off the needle sheet; a sheet drawn anew needs them read again.)

- **Where they go.** `planSeats` (`core/fruit.js`) draws places from all cards of the near level and ranks them by how well they are seen from outside (`outside`: the leaf
  cards between a place and somebody on the ground, on that side of the trunk, are counted), by height (`high`) and by chance. `together` holds the shares of one, two, three
  at a place; `gather` lets a bough end fill up and leaves the next bare.
- **How they stand.** `lean` is the angle to the shoot (more than 90 points back toward the trunk), `weight` how far their own weight turns them down. They keep clear of the
  wood, of the ground and of one another, stand out of the card they sit on, and sway with it.
- **Forms.** `forms` mixes several shapes of one file by the seed. On the near level the `fine` best seen cones (24) are drawn in full, the others as their light twins
  (`light`); the middle level keeps every cone as a light body of some 36 triangles (`far`), so none vanishes at the switch; the far level has none.
- **On bare wood.** `wood: { radius, every, share, form }` puts a share of them on old limbs in one form: a loblolly's empty grey cones.
- **The cones themselves** are grown by `scripts/make_cones.py` from a recipe per species: scale after scale at 137.5 degrees, open or closed, their surfaces from scales marked in free
  photographs with the light taken out, their relief built in millimetres. No Blender, no graphics card, about a minute each.

## Dome normals in other engines

The canopy look depends on the exported dome-bent normals (every card shades by
the outward canopy sphere, not its own face). Two things undo that when a GLB is
imported elsewhere: an importer that **recomputes normals** replaces them with
flat per-face normals (keep "import normals" on), and a **`doubleSided`** glTF
material makes the renderer flip the normal on each card's back face, so half
the card faces shade as if they faced into the canopy (dark interiors and
undersides). The opt-in single-sided export (`foliage.singleSidedExport`)
exists for the second case: both windings, one outward normal, single-sided
material.
