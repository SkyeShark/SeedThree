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
   adding an env map would help further.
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

## Translucency IMPLEMENTED (uniform-glow fix)

Root cause of "every leaf glows the same lime-green when backlit" (verified in r184
`MeshSSSNodeMaterial` source): the Barré-Brisebois term depends only on V/L/N, so all
camera-facing cards transmit identically unless the **thickness inputs vary spatially**.
Two culprits: `thicknessAmbientNode` is a flat view-independent glow floor (the example's
0.4 is the classic mistake — set **0** for leaves), and a **constant** `thicknessColorNode`.

**Fix (implemented in `leaf-cards.js`):** `thicknessColorNode = perTexelMap × perInstanceRandom × desaturatedGreen`, `ambient=0`, `power=6`, `scale=3`, `distortion=0.3`, transmit color `rgb(0.42,0.62,0.24)`.
- **Per-texel translucency map** (`scripts/texture/derive-translucency.mjs`): whole leaf blade
  transmits (bright), veins/midrib dark (luminance high-pass), soft edge cut at alpha<0.35.
  Derived from the leaf's own texture → perfectly co-registered (do NOT generate a separate
  unaligned map). **Gotcha found:** an early blurred-alpha "rim" version inverted on lobed
  leaves (thin interior tissue lit, perimeter dark) — dropped it for uniform-blade + dark-veins.
- **Per-instance random** thickness attribute `aThickness` (0.4–1, Unreal PerInstanceRandom
  style) — the key lever that makes leaves vary card-to-card instead of glowing identically.
- Still available if needed: shadow-based interior darkening (three folds shadow into lightColor
  before transmission, so `receiveShadow=true` + a shadow-casting sun darkens interior leaves),
  and a full custom `LightingModel` subclass (both `LightingModel`/`PhysicalLightingModel` are
  exported from `three/webgpu`; hook via `setupLightingModel()`).

## Coverage-preserving mips IMPLEMENTED (far foliage keeps its density and colour)

**What GPU-made mips did** (measured on cf2eaad, numbers = share of texels passing the cutoff):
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
atlases with their normal, roughness and translucency maps (weighted by the atlas's alpha) and a
rosette's dry albedos (`main.js` loadSpeciesAssets, `api/seedthree.js` buildAssets), grass,
desert scrub and ground-cover cards (in their builders), and every bake — branch cards, rosette
cards, the billboard — at `BAKE_ALPHA_TEST` (impostor.js), built in the bake worker for the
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
  1.08× → 0.99×, fig (PR #16) 1.45× → 1.23×; far crowns now carry their near colour;
- the density jump does **not** close. LOD2 lost the thickening that had propped it up, so
  billboard / LOD2 pixels go creosote 1.51 → 1.36 and pine 3.0 → 2.8 but white oak 1.37 → 1.45 and
  Douglas fir 2.5 → 2.6. What remains is not the mips: the billboard's side card shows its bake
  mirrored left-right (turned to face its bake camera, its overlap with LOD0 face-on goes
  0.62 → 0.73 for creosote, 0.69 → 0.79 for white oak); the conifer card rungs thin out at range
  (sub-pixel needles: even LOD0 covers a quarter of the billboard at 270 m); and a horizontal
  two-plane bake looks through the whole crown, denser than an elevated camera sees it.

**The chain's tail** (added with the impostors, step 2). A 2×2 or 1×1 level can't hold a share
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
camera-facing quad (2 triangles, the crossed cards were 4) that shows the views nearest the
camera, blended. Code: `core/impostor-layout.js` (the view grid, pure math), `core/impostor.js`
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
- **albedo** RGB: LOD0's own materials under a uniform white sky of intensity π (Lambert returns
  the diffuse albedo exactly), half-float target, sRGB bytes; **A**: coverage, LOD0's own cut.
- **normal + depth + translucency**: the shading normal each LOD0 material really shades with
  (the leaves' canopy dome + relief, the bark's normal map), in the view's space as a
  hemi-octahedral pair (RG); the surface's height above the view's picture plane over ±R (B);
  the luminance of LOD0's thickness colour (A: translucency × per-leaf thickness × transmit, 0 on
  bark). Roughness is one value per species (the foliage roughness map's mean over its coverage):
  it varies little across a crown and would cost a third atlas.
- both atlases get step 1's coverage-preserving chain (the normal atlas averaged by the albedo's
  coverage, its translucency averaged and filled like colour: `alphaIsData`); the push-pull fill
  gives every empty texel the colour, normal and depth of the foliage around it, so no edge halos.
- The worker's copies of LOD0's leaf maps now get the same coverage-preserving mips the viewer's
  have: a view renders a leaf ~8× minified, and without mips the alpha test aliased the crown
  into sparse dots with the bark showing through. Small cards sample the chain's last levels,
  which is why the chain now stops where it can still hold the leaf's share (*The chain's tail*,
  above): before that the Douglas fir's views held no needles at all.

**At runtime** (one draw per plant; the grove is one InstancedMesh):
- the vertex stage builds the quad for **whichever camera renders it**: the view camera, or the
  sun's orthographic shadow camera, so the shadow is cast by the views that look from the sun;
- the view direction, in the tree's own frame (per-instance yaw and scale undone), picks a grid
  cell; the cell is split on its diagonal and the three views of its triangle blend with
  barycentric weights, continuous everywhere: an orbit or a climb never swaps a picture;
- per view, each corner's ray is intersected with that view's picture plane (the frame UV and a
  parallax slope); in the fragment the depth at that UV moves the sample along the ray, so the
  three views line up on the crown's surface instead of ghosting apart;
- **wind**: the pixel's reconstructed surface point is pushed by LOD0's own sway field
  (`wind.js swayAt`, `windStrength × 0.35 × weight`, the foliage weight = the mean twig weight of
  LOD0's terminal stems, the bark ramped by height); grove trees take one phase per tree, as
  their LOD2 does;
- **light**: three's own sun, sky and shadows on the baked shading normals; shadows are
  **received at the surface point** (`receivedShadowPositionNode`) and the **depth written is
  that point's** (`depthNode`), in both passes, so the crown self-shadows like LOD0 against the
  impostor's own sun-view depth (the receiver moves toward the sun by the depth steps its mip
  footprint spans, 2.5 × 2^lod: at a constant bias the far crown self-shadowed more with every
  halving, the white oak's far LOD falling to 0.74 of LOD0's luminance at 6× the switch distance,
  0.84 with the scaled bias); translucency is LOD0's thickness colour (its luminance, re-tinted
  by the species transmit colour) with the leaf SSS constants. The crossed cards dropped
  translucency because a flat card black-crushed; with per-pixel normals and shadowed light it
  behaves like LOD0's leaves (backlit stills: the rim glows and the shadowed interior stays dark,
  as on LOD0, though the impostor's crowns read darker overall; the crossed cards bloomed pale);
- **coverage**: each view votes *covered* where its alpha, read one mip level coarser, passes
  the cutoff its coverage chain holds (0.35); the votes add up by the views' weights (continuous
  as the camera moves), and the alpha test passes a pixel where views of weight ≥ 0.35 /
  `uCoverGain` vote for it (the gain is set per bake, below). Why each part:
  - *per-view votes*: blending the views' raw alpha and alpha-testing the blend with the gain
    moved the effective cutoff off the one the chain holds, so the far LOD's density drifted as it
    shrank. With the white oak's gain at 0.375 its impostor was **gone** at 1.5× the switch
    distance; the creosote's fell to 0.17 of LOD0's pixels at 3×. A vote at the chain's own cutoff
    keeps each view's share at every mip level;
  - *one level coarser*: neighbouring views disagree needle by needle, and at the lower gains only
    what they share passes, so the density swells at each view direction in an orbit. Votes on
    blobs twice the size overlap more: the slow orbit's mean frame-to-frame change fell by a third
    to a half (white oak 4.3 → 2.9, Douglas fir 3.0 → 1.6, creosote 4.1 → 2.6; LOD0's own is
    5.2–5.7 from the camera's motion) and its largest by 19–43 %;
  - tried and dropped, both of which keep the mean coverage the same whichever views the camera
    is between: alpha-to-coverage (the gain became transparency spread over the whole crown, a
    pale see-through tree) and a screen-space dither (a screen-door lattice over the oak's and
    fir's crowns at their gains near 0.6; smoothest of all in motion, but plainly patterned);
- **grove**: per-tree base, uniform scale and yaw (the slot's own), a foliage tint keyed on the
  tree's base position (the forest cards apply the same one, `groveTint`), and past the shadow
  frustum (60–90 m from the centre) the forest cards' analytic sun term; N8AO's receiver mask
  stays 0 as for every baked card.

**Density at the switch (`calibrateImpostorCoverage`).** The views hold LOD0 at about the
switch's scale, but the rung the impostor replaces does not look like LOD0 there: at the switch,
app lens, the white oak's LOD2 covers 0.71 of LOD0's pixels, the Douglas fir's 0.56, the
creosote's 0.95. And how much the three views agree depends on the foliage (thin needles
disagree, broad leaves don't). So after every bake the app renders the last rung the viewer sees
(LOD2, or the mobile ladder's LOD4) and the impostor from six cameras at the switch distance
(four round the horizon at 10°, one at 40°, one at 70°), at the viewer's fov and pixel density:
the pixels the rung at least half covers (4× MSAA, its alpha cut drawn as coverage only) against
the impostor's weighted votes before its alpha test; the gain lets that many impostor pixels
through, within 0.58 to 2.5. The floor is "most of the views agree" (votes ≥ 0.6): thinning past
it leaves only what all three share, and the crown shrinks instead of thinning (at a floor of 0.36
the Douglas fir became a narrow column, the white oak a smaller, darker blob, and the oak's sway
lost its step with LOD0: correlation 0.45 against 0.85 now). The content stays LOD0's; only the
vote threshold moves. Measured (~110 ms per bake, on the main thread):

| | gain | rung pixels | impostor pixels at that gain |
|---|---|---|---|
| white oak (116 m) | 0.58, the floor | 19 659 | 28 498 |
| Douglas fir (272 m) | 0.58, the floor | 3 910 | 6 723 |
| creosote (20 m) | 0.83 | 25 953 | 26 031 |

The white oak's and Douglas fir's LOD2 are sparser than their LOD0 at the switch (0.71 and 0.55
of its pixels); their impostors keep LOD0's (0.97 and 0.71), so they stay denser than the rung
they replace.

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
*Impostor view res*). (The table was measured before the chain's tail cut and the per-view
votes, which move its numbers, the fir's most; it was not re-run.) A 2× supersampled bake was
tried, before the calibration existed, and dropped: it
made the oak denser than LOD0 and the fir sparser, for 3× the bake time.

**At the switch, and past it** (before = step 1's head, the two crossed cards; after = the
impostor. App lens, fov 50, 1280 × 720, at the billboard distance, 13 directions per species from
the horizon to straight down; image error = mean |ΔRGB| over the union of both silhouettes):

| | far / LOD2 pixels | far / LOD2 luminance | silhouette IoU | image error |
|---|---|---|---|---|
| white oak | 0.63 → 1.35 | 1.26 → 0.88 | 0.50 → 0.64 | 86 → 82 |
| Douglas fir | 1.01 → 1.28 | 0.83 → 0.75 | 0.28 → 0.38 | 96 → 97 |
| creosote | 0.58 → 1.02 | 1.00 → 0.84 | 0.44 → 0.59 | 80 → 71 |

(The fir's 1.01 before was a solid green cone the size of LOD2's sparse one: IoU 0.28.)
- **In motion**, the dolly through every switch (the frame-to-frame change at the switch over the
  dolly's median step): white oak 2.7 → 2.9, Douglas fir 3.3 → 1.9, creosote 1.9 → 1.6; the
  LOD0 → LOD1 → LOD2 switches are 0.9–2.9 for reference. The oak's last switch is as visible as
  before: its denser, darker crown replaces LOD2's sparser one.
- **From above** the crossed cards vanished (0.01–0.05 of LOD2's pixels at 89°); the impostor has
  a view straight down.
- **Past the switch** (far LOD / LOD0 pixels at 1–6× the billboard distance, three directions):
  the crossed cards thickened with distance (white oak 1.05 → 2.84, Douglas fir 4.0 → 4.7, creosote
  1.24 → 4.1); the impostor holds its density (white oak 0.85–0.99, Douglas fir 0.72–0.90, creosote
  0.99–1.28 to 3×; at 4–6× the creosote is under 15 px and LOD0's own sub-pixel twigs drop out of
  the count) and its luminance (0.74–0.90 of LOD0's; the crossed cards 1.1–1.9).
- **Orbit** at 1.1× the billboard distance (480 frames for 360°): the views blend continuously,
  nothing swaps; the far LOD's largest frame-to-frame change (white oak 3.5, Douglas fir 3.8,
  creosote 3.5) is about LOD0's own (median 3.4 / 3.3 / 4.3, from the camera's motion), its
  median half that or less.
- **Wind** (the upper crown's motion over 3 s at the switch, correlation with LOD0's; amplitude):
  white oak 0.85 (0.65 px against LOD0's 1.11), Douglas fir 0.93 (0.90 / 0.73), creosote 0.99
  (6.04 / 6.81). The crossed cards did not sway at all.

**Costs** (measured, headless Chrome WebGPU, RTX 5090 laptop):
- **bake**, on the worker (144 views, two readbacks, both coverage chains): white oak 426 ms,
  Douglas fir 377 ms, creosote 418 ms (render 33–47, readback 68–162, chains 204–311). The app's
  whole far-LOD rebake, from the request to the impostor on screen with its calibration: 520–595 ms
  over three runs each, against 437–600 ms for the crossed cards;
- **calibration**: ~110 ms on the main thread, once per bake;
- **memory**: 24 MiB of atlas per species (two 1536² RGBA8 chains) against the crossed cards'
  44.7 MB; the rig's page, three species loaded in turn, tracked 499 MB of GPU textures against
  667 MB before;
- **triangles**: the far rung 4 → 2 for all 20 species, desktop and mobile ladders; every other
  rung unchanged (never higher);
- **frame time** (GPU, median of three runs; white oak / Douglas fir / creosote scenes): grove walk
  0.73 / 0.62 / 0.59 → 0.57 / 0.58 / 0.56 ms, RTS view 0.64 / 0.66 / 0.67 → 0.57 / 0.57 / 0.58 ms,
  hero at its billboard distance 0.68 / 0.65 / 0.62 → 0.59 / 0.53 / 0.58 ms: no worse, within the
  ±0.15 ms one build varies between runs (one quad per tree instead of two, a heavier fragment).
  The grove orbit (white oak, back to back): GPU 0.52–0.59 → 0.53–0.57 ms over eight positions,
  frame interval p95 6.6–6.7 → 6.8–6.9 ms, the grove's far LOD 50 → 25 instances;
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

**Limits.** The density gain is one number per bake, measured at the switch distance: moving the
*Billboard at* slider does not re-measure it. Thin conifer needles stay the hardest case: the views
disagree on them, so even with most views agreeing the Douglas fir's sparse lower branches drop out
and its far LOD is a column, narrower than LOD0's cone and than LOD2's wide, sparse one (darker
when backlit); its density still swells slightly at each view direction in an orbit. The white
oak's far crown is denser and darker than its LOD2 at the switch (+35 % pixels: LOD2 is the sparse
one, 0.71 of LOD0's) and sways at 0.6 of LOD0's amplitude. The far crowns read darker than LOD0
against the light. Not tested: the WebGL2 fallback backend, and `bakeImpostorLevel` under
eidoverse's Deno engine.
