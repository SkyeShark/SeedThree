# SeedThree headless API

Design and grow SeedThree plants **programmatically — no dev server, no browser,
and (for pure geometry) no GPU**. This is a thin adapter over the exact code the
app runs (same species presets, same control→param mapping, same `buildTree`), so
a tree grown here is identical to one grown in the UI.

It is **purely additive**: nothing in the app is modified and the Vite bundle
never imports it. It is **runtime-agnostic** — Node and Deno, unchanged.

Entry point: [`src/api/seedthree.js`](./seedthree.js). From the command line the same code answers to
`node scripts/plant.mjs` (list, describe, stats, look, levels, export; `help` shows it all).

**Proven end-to-end:** a textured white oak + saguaro grown through this API were
rendered by eidoverse's Deno WebGPU engine (`eido.py render --probe`) — see
[`example-eidoverse-scene.js`](./example-eidoverse-scene.js).

---

## Agent quick start — the seed IS the design

Don't start from the eighty dials. Start from the seed:

```js
import { generate, describe } from './seedthree.js';

const { group, stats } = generate({ species: 'whiteOak', seed: 1737 });
// stats.summary → { lod0Triangles, heightMeters, widthMeters, ... }
```

Every seed is a different individual of the species. Iterating the seed and
reading the returned stats is usually the whole design loop. The granular knobs
exist, but they're behind **text folders** you open on demand — the same
progressive disclosure as the app's collapsed panel, so first contact is one
decision, not eighty:

```js
describe()                        // species menu + this quick-start
describe('joshuaTree')            // that species' one-paragraph brief + folder index
describe('joshuaTree', 'shape')   // open ONE folder: each dial with range/default
// folders: shape · advanced · global · material · lod · textures · impostor
```

Then set only what the shot needs:

```js
generate({ species: 'whiteOak', seed: 1737, controls: { height: 22 } });
generate({ species: 'whiteOak', seed: 1737, controls: { height: 22, age: 0.2 } }); // the same oak as a sapling (0 a seedling .. 1 full-grown)
```

(`getSchema(key)` still returns the full vocabulary as JSON for tooling that
wants everything at once.)

---

## Why it exists — eidoverse integration

eidoverse renders three.js videos headlessly in Deno on the GPU (WebGPU +
NodeMaterial/TSL). SeedThree is the **same stack** — three@0.184, the same bare
specifiers (`three/webgpu`, `three/tsl`) eidoverse's import map already resolves
— so a SeedThree `THREE.Group` **is** an eidoverse `THREE.*` object and drops
straight into a scene:

```js
// Inside an eidoverse scene script (engine eval()s it → import by absolute file URL):
const SEEDTHREE_URL = new URL('../SeedThree/', `file:///${Deno.cwd().replaceAll('\\', '/')}/`).href;
const st = await import(`${SEEDTHREE_URL}src/api/seedthree.js`);

const loadTexture = async (path, { srgb }) =>
    globalThis.loadImageTexture(await Deno.readFile(path), { srgb });

const { object, stats } = await st.createTree({
    species: 'whiteOak', seed: 42,
    loadTexture, assetsDir: '../SeedThree/assets',
    sunLight: sun, level: 'LOD0',
});
scene.add(object);
```

### Verified eidoverse gotchas

- **Set `globalThis._noAutoFixPlacement = true` in `setup()`.** The engine's
  post-setup clipping audit auto-separates "intersecting" meshes; a tree is
  intentionally-overlapping geometry, so the audit dismembers it (scattered
  limbs/rosettes). Warn-only mode leaves the plants whole.
- **Import by absolute file URL** (above) — the engine eval()s scene scripts, so
  a relative dynamic `import()` resolves against the engine's URL, not your work
  folder. `Deno.readFile` keeps plain relative paths (cwd = repo root).
- **Shadows work — but never judge them from frame 1.** A modified shadow-camera
  frustum settles one frame late (known eidoverse first-frame wonk), so a
  single-frame `--probe` of a shadowed scene shows all receivers black while
  frame 2+ of a real render is perfect (verified: full canopy shadows +
  self-shadowing at frame 45 with the app's 4096-map/bias config). Evaluate
  shadowed scenes from a later frame.
- **Trees sway by default** (`windStrength` 0.5). `st.setWind({ strength, speed })`
  tunes or stills them.

---

## The whole plant in one call

`createFullTree()` grows what the app shows: leaves, wood, flowers and fruit in their materials, the twig cards
pictured from the plant's own twigs, the octahedral far picture, each level matched in cover and brightness to the
one it takes over from, and the app's own distances. It needs a live `WebGPURenderer`:

```js
const { group, assets, distances, stats } = await st.createFullTree({
    renderer, scene,            // initialised; the scene's lights set the brightness of the far levels
    species: 'hydrangea', seed: 7, controls: {},
    loadTexture,                // (path, { srgb }) => Promise<Texture>
    loadModel,                  // (path) => Promise<{ scene }>: GLTFLoader's answer; apples, berries, cones, dates, some flowers
    assetsDir: '../SeedThree/assets', sunLight: sun,
});
scene.add(group);               // a THREE.LOD; three.js switches its levels with the camera
// when your sun moves: st.setSun(sun)
```

Stop your render loop while it runs (it draws into its own targets), and give `assets` back for the next seed of the
same species: then nothing is loaded twice. `phone: true` grows it for phones: LOD0, LOD1 and LOD2 with about 20,000,
10,000 and 4,600 triangles at the most (a large crown up to 30,000 and 12,000), from the same distances on, the same plant in the same places (`lod.phoneNear` moves the
first limit, and the others with it, in `generate()` and `createTree()`, with `lod.mobileTarget: true`).

Shadows on leaves want a fine shadow map near by. The app's `CloseShadowNode` keeps one round the place you look at,
beside the wide one:

```js
sun.shadow.shadowNode = new st.CloseShadowNode(sun, (at) => { at.copy(controls.target); return camera.position.distanceTo(at); });
```

---

## Two tiers

| | needs | gives |
|---|---|---|
| **Geometry** — `generate()` | nothing (Node or Deno, no GPU) | a `THREE.LOD` of the FULL plant — canopy, rosettes, spines — over placeholder materials; stats **identical to the app** |
| **Textured** — `createTree({ loadTexture, loadModel })` | a live THREE device (e.g. inside an eidoverse scene) | the app's real bark/leaf/rosette/spine materials from the species' PBR maps; with `loadModel` its modelled fruit and flowers too |

Headless `generate()` self-supplies **placeholder 1×1 textures** through the real
material factories, so the whole plant grows and headless stats/bounds match the
app exactly (bare `{}` used to grow a leafless skeleton — misleading numbers).
Pass `placeholders: false` for a branches-only skeleton. The GPU-baked far-LODs
(branch cards, the impostor) render-to-texture and are skipped by `generate()`;
real-geometry LOD0/1/2 are always present. With a renderer, `createFullTree()`
makes them all, or `bakeImpostorLevel()` adds the far LOD alone (below).

The textured tier gives the leaf / frond / spine maps **coverage-preserving mips**
(`core/coverage-mips.js`, the `textures` folder of `describe()`): each level keeps
the share of texels that passes the material's alpha test, so a distant canopy
keeps its density instead of thickening into a blob or eroding away. They replace
whatever mips your loader made (eidoverse's `loadImageTexture` box chain included)
and need readable pixels — a `DataTexture`, or a browser image. Opt out with
`createTree({ …, coverageMips: false })`.

## The far LOD: a multi-view impostor

The app's last rung is an impostor baked from the tree's own LOD0: 144 views over
the sky above the plant (a 12 × 12 hemi-octahedral grid: the horizon round its
edge, straight down in its middle), two atlases (albedo + coverage; shading normal
+ depth + translucency) with box-filtered coverage mips, drawn as one camera-facing
quad (2 triangles) that shows the three nearest views, one picked per pixel by
weight, alpha-tested texel by texel like LOD0's leaves. It is lit by your
scene's own lights and shadows, casts and receives shadows, and sways with the same
wind uniforms as the near rungs. Baking needs a renderer (render-to-texture), so it
is a separate call after `createTree()`:

```js
const res = await st.createTree({ species: 'whiteOak', seed: 42, loadTexture, assetsDir: '../SeedThree/assets' });
// pause your render loop while it runs: it re-targets the renderer
const { level, stats } = await st.bakeImpostorLevel({
    renderer, group: res.group, assets: res.assets,   // assets: its foliage roughness map
    grid: 12, frameSize: 128, distance: 120,         // describe(species, 'impostor')
    scene,                                           // optional: its lights set the impostor's tone
});
scene.add(res.group); // a THREE.LOD: LOD0 … LOD2, then the impostor from 120 m
```

`stats` reports the bake (`renderMs`, `mipsMs`, `totalMs`), its GPU bytes and the
density match against the rung it replaces (`calibration.gain`: the impostor's
summed coverage made equal to that rung's at the switch distance). Pass the
`scene` the tree is lit in and the impostor's lit colour is matched to that rung's
too, under the scene's own lights, as a curve in the angle between the viewer and
the sun (`stats.tone`; without a scene the tone stays 1). A second call replaces the
first impostor. In the app's `.glb`, and in the one `scripts/plant.mjs export
--as glb` writes, the far LOD is two crossed cards (the impostor's own +z and +x
views); the plain `exportGLB()` leaves it out.

It runs in the browser and in Deno with three's own renderer
(`scripts/plant/studio.mjs` does all of it); *not yet run under eidoverse's engine*.

## A forest to the horizon

A species mix (`FOREST_MIXES`: `broadleaf`, `conifer`, `eastern`, `riverside`, `european`, `northern`) planted out to a rim kilometres
away and drawn in bands by distance from the camera: each species' LOD2 near, its
impostor, a sparse widening subset, then a canopy shell on the terrain under the forest
(raised to the canopy height, wearing crowns seen from above baked from the mix's own
impostors). It is the app's *Forest to the horizon* (notes in
[`docs/horizon-forest.md`](../../docs/horizon-forest.md)), built by the same functions:

```js
// pause your render loop: every species bakes its cards, impostor and calibration (~1.4 s each)
const f = await st.buildHorizonForest({ renderer, mix: 'conifer', seed: 1, loadTexture, assetsDir: '../SeedThree/assets',
    bands: { sparseKeep: 0.3 },                     // describe(species, 'forest')
    groundTextures: { grass, grassNormal, rock, rockNormal } });
scene.add(f.forest.group, f.far);                   // the trees; the far terrain rings wearing the shell
// every frame (the bands read the VIEW camera; the shadow pass sees the same trees)
f.forest.update(camera);
// your own terrain (at the origin, unrotated) can wear the shell too:
st.applyCanopyShell(myTerrainMaterial, f.shell);
```

The terrain it plants on is `makeHorizonSampler(seed)` (the app's hills, extended; pass
your own `sampler` with `heightAt`, `forestAt`, `rocknessAt`, `standsAt` and `slopeAt` to
plant on another). Planning needs no GPU: `horizonGrids(sampler)` (the drawn surface's
exact heights and the forest cover), `scatterForest({...})` (every tree: position, scale,
yaw, species, rank, per tile), `canopyField(...)` (canopy coverage, height and species
shares per 16 m cell, from those trees) and `bandState(d, rank)` (which trees the bands
draw at a distance).

*Not yet run under eidoverse's Deno engine*; run in headless Chrome (WebGPU) through the
app, and its pure parts in Node (`test/horizon-forest.test.js`).

## Stats

```js
stats.summary   // { lodCount, widthMeters, heightMeters, depthMeters, lod0Triangles }, and fullTriangles where a phone's LOD0 is lighter than the full plant
stats.perLod    // [{ name, distance, meshes, instances, triangles, verts }]
stats.boundingBox
```

## Presets — round-trip with the app

`toPreset`/`fromPreset` speak the exact `seedthree-preset/1` JSON the app's
**Save / Load** panel uses — a headless-designed tree opens in the UI (📂 Load):

```js
const preset = toPreset({ species: 'joshuaTree', seed: 7, controls: { forkGenerations: 6 } });
await Deno.writeTextFile('tree.seedthree.json', JSON.stringify(preset, null, 2));
```

## GLB export (geometry)

Materials are swapped to plain standard materials so the GLB opens anywhere (the
TSL/textured look is a live-render feature): one colour for leaves, one for wood.
It holds the levels the app shows, each a group of its own, numbered from `_LOD0`.
With its pictures: `node scripts/plant.mjs export whiteOak --as glb`, which writes
the app's own file. Node resolves the exporter itself; a Deno import map
without `three/addons/` has no name for it, so pass the class:

```js
// Node:
const buf = await exportGLB(group);
// Deno:
import { GLTFExporter } from 'npm:three@0.184.0/addons/exporters/GLTFExporter.js';
const buf = await exportGLB(group, { exporter: GLTFExporter });
await Deno.writeFile('tree.glb', new Uint8Array(buf));
```

## The web pack

With a renderer, `exportWebPack()` writes what the app's *Download web pack* does: a folder that works on any static host and in
any three.js project. It takes and returns what `exportEnginePack()` does. From the command line:
`node scripts/plant.mjs export whiteOak --as web`.

```js
const { files, zip, name } = await st.exportWebPack({
    renderer, group: res.group, assets: res.assets, // from createFullTree() or createTree(); stop your render loop meanwhile
    name: 'White_Oak', scene,                       // the lit scene the tree stands in: its light sets the levels' tones
});
for (const [path, bytes] of Object.entries(files)) await write(`out/${name}/${path}`, bytes);
// White_Oak.glb  plant.js  index.html  lib/  White_Oak.html (double-click it)  README.md  AGENTS.md
```

In a page: `import { loadPlant, plantForest } from './plant.js'`; the pack's `AGENTS.md` says the rest. From this repository
the same module is [`plant.js`](./plant.js), in parts. The levels the pack holds (a phone's beside a desk's) and the twigs' pictures that the
farther ones wear it makes itself if they are missing. `npm install` brings what it needs beside: three.js for `lib/` (or name another folder as
`three`) and, outside a browser, `sharp`, which writes the pictures as WebP (or give `encode`; without either they are PNG, four times as heavy).
What is in it: [`docs/engine-export.md`](../../docs/engine-export.md#the-web-pack).

## The engine pack

With a renderer, `exportEnginePack()` writes what the app's *Download engine pack* does: the
textured `.glb` with its impostor, the impostor's two atlases as PNG, its numbers as JSON, and
a folder per engine, three.js, Unreal and Godot (what is in it and how to draw it:
[`docs/engine-export.md`](../../docs/engine-export.md)). Give it a plant of `createFullTree()`.

```js
const { files, zip, name } = await st.exportEnginePack({
    renderer, group: res.group, assets: res.assets, // from createFullTree(); stop your render loop meanwhile
    name: 'White_Oak', frameSize: 128,              // 256: a 4096 atlas
});
files['White_Oak.glb'];                             // Uint8Array, by path in the pack; zip holds them all
```

It bakes an impostor of its own (16 x 16 views) and needs a tree that stands in a lit scene, or
`scene`, to match its brightness. The engine folders are read from this repository's `engines/`
(by Vite in a built app, from disk in Node and Deno). On the command line:
`node scripts/plant.mjs export whiteOak --as engine`.

---

## API reference

| export | returns |
|---|---|
| `describe(species?, folder?)` | **text menu** — start here (progressive disclosure) |
| `generate({species,seed,controls,lod,assets,placeholders})` | `{ group, stats, preset, shaped }` |
| `createTree({…,loadTexture,loadModel,assetsDir,sunLight,level,coverageMips})` | `{ object, group, stats, assets }` (async) |
| `createFullTree({renderer,scene,species,seed,controls,loadTexture,loadModel,assetsDir,sunLight,phone,farPicture,cardSize,assets})` | `{ group, object, stats, assets, distances, farStats }` — **the plant as the app shows it**, every level (async; needs a renderer) |
| `setWind({strength,speed})` | current wind values |
| `setSun(light or direction)` | tells the twig cards, the far picture and the forest where the sun stands; again whenever it moves |
| `CloseShadowNode` | the app's fine shadow map round the place one looks at |
| `listSpecies()` | species descriptors (JSON) |
| `getSchema(key)` | full knob vocabulary (JSON) |
| `defaultControls(key)` | default control object |
| `skeleton({species,seed,controls})` | stem/tip counts (no meshing) |
| `placeholderAssets(key,{sunLight})` | placeholder material bag |
| `buildAssets({species,loadTexture,loadModel,assetsDir,sunLight,coverageMips})` | textured material bag (async) |
| `bakeImpostorLevel({renderer,group,assets,grid,frameSize,distance})` | `{ level, stats }` — adds the far LOD (async; needs a renderer) |
| `buildHorizonForest({renderer,mix,seed,loadTexture,assetsDir,sampler,bands,extent,nearMax,groundTextures})` | `{ forest, far, shell, scatter, field, canopy, grids, timings, dispose }` (async; needs a renderer) |
| `makeHorizonSampler(seed)`, `horizonGrids(sampler)`, `scatterForest({...})`, `canopyField(...)`, `bandState(d,rank)` | forest planning, no GPU |
| `growForestSpecies`, `assembleHorizonForest`, `createHorizonForest`, `bakeCanopyTexture`, `makeCanopyShell`, `applyCanopyShell` | the forest's parts, as `buildHorizonForest` chains them |
| `statsOf(group)` | per-LOD + summary stats |
| `toPreset(...)` / `fromPreset(preset)` | preset ⇄ design |
| `exportGLB(object,{binary,exporter})` | glb ArrayBuffer (async) |
| `exportWebPack({renderer,group,assets,name,frameSize,scene,encode,three})` | `{ name, files, zip }` — the tree as a folder for a web page (async; needs a renderer) |
| `exportEnginePack({renderer,group,assets,name,frameSize,scene})` | `{ name, files, zip }` — the tree for other engines (async; needs a renderer) |
| `SPECIES`, `DEFAULT_SPECIES`, `CROWN_SHAPES`, `LOD_OPTIONS`, `TEXTURE_OPTIONS`, `IMPOSTOR_OPTIONS`, `FOREST_OPTIONS`, `FOREST_MIXES`, `FOREST_BANDS`, `HORIZON_TERRAIN` | constants |

The `loadTexture` contract is `(path, { srgb }) => Promise<THREE.Texture|null>`;
return `null` for a missing optional map (the material factories handle it).
`loadModel` is `(path) => Promise<{ scene }>`, as `GLTFLoader.loadAsync` answers; without
it fruit and modelled flowers stay away.
