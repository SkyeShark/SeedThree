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

**Costs** (measured): GPU texture memory unchanged (same format, same level count). The CPU
chain takes 31–56 ms per 1024² atlas in the browser, 145–180 ms for a species' four maps at load;
per bake channel it costs about what the dilation it replaces did, and the app's billboard and
card bakes timed −17 % to +10 % against before (run-to-run noise). Grove frame time unchanged.
The baked pixels now live in JS arrays instead of canvases, plus their levels (+⅓): +29 MB of
process memory in the measured creosote scene, +14 MB for each further billboard bake.
