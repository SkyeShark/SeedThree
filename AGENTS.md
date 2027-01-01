# SeedThree for coding agents

Two kinds of work start here: **using plants** (choose one, shape it, look at it, take it along) and **changing the generator or adding a species**. Neither needs a browser.

```bash
npm install          # three, sharp, vite
node scripts/plant.mjs help
```

## Using plants

The seed is the design: every seed is another individual of its species. Try seeds before dials.

```bash
node scripts/plant.mjs list                                  # every species: key, name
node scripts/plant.mjs describe hydrangea                    # what it is; then: describe hydrangea shape
node scripts/plant.mjs stats hydrangea --seed 7              # metres and triangles, every level
node scripts/plant.mjs look hydrangea --seed 7 --view whole,near     # pictures (PNG); open them
node scripts/plant.mjs export hydrangea --seed 7 --as engine --out out/garden
```

- `--set key=value` turns a dial (`describe <species> <folder>` lists them with their ranges), `--preset file.json` takes what the app's *Save* button wrote, `--json` answers in JSON.
- Every branching tree has an `age`, 0 a seedling to 1 full-grown: `--set age=0.2` is the same tree as a sapling, in every command. (The bristlecone pine's and the red cedar's lead from a young tree to a very old one.)
- `look`, `levels` and `export` draw: they need [Deno](https://deno.com) 2.2 or newer beside Node, and a graphics card or `--soft` (a software device: slower, the same picture).
- Look at the pictures you make. `--view whole,near,against,bare,foot,above` are the six that show most faults.
- `describe` says where a species lives: `temperate` (a meadow), `desert` or `island` (a beach). `look` takes that place's light over plain ground; the app builds the place itself.

In code, one call grows a plant with everything it has:

```js
import { createFullTree, exportEnginePack, setSun, setWind } from './src/api/seedthree.js';

const { group, assets, distances } = await createFullTree({
  renderer, scene,                       // a WebGPURenderer after init(), and the scene whose light the plant will stand in
  species: 'whiteOak', seed: 7, controls: { height: 18 },
  loadTexture, loadModel, assetsDir: 'assets', sunLight, // your loaders: (path, { srgb }) => Texture, (path) => glTF
});
scene.add(group);                        // a THREE.LOD: it changes its levels by itself
// setWind({ strength, speed }) moves it; setSun(light) after every move of the sun
```

Without a renderer, `generate({ species, seed, controls })` gives the same plant's geometry and numbers under placeholder materials, in Node. All of it: [`src/api/README.md`](src/api/README.md).

### Levels

| | what | from |
|---|---|---|
| LOD0 | every leaf, twig and flower | 0 m |
| LOD1 | the same leaves in the same places, simpler wood | `lod1Dist` |
| LOD2 | trees: a picture for each twig; other plants: simpler leaves | `lod2Dist` |
| far picture | an octahedral impostor, two triangles: 144 views in the app, 256 in a pack | `billboardDist` |

The distances grow with the plant (`src/core/lod-distances.js`). **For phones** (`phone: true`, `--phone`, the panel's *Mobile performance target*) the same three levels have about 20,000, 10,000 and 4,600 triangles at the most (a tree whose crown would lose its fill up to 30,000 and 12,000), from the same distances on (in `generate()` and `createTree()`, with `lod.mobileTarget: true`, `lod.phoneNear` moves the first, and the others follow): whatever is heavier is drawn anew for that, in the same places (`src/core/phone-tree.js`, `phone-shrub.js`, `FROND_PHONE_SPECS`), and the full plant stays as a hidden level `FULL`, the far picture's model (`fullTriangles` in the stats). `node scripts/plant.mjs levels <species>` measures every change of level; light and cover should stay within a few hundredths of 1.

### Exports

`glb` is one file for anything that reads glTF; `engine` is a folder with the textured `.glb`, the far picture's atlases and numbers, and what each engine (three.js, Unreal, Godot) needs to draw it; `web` is a folder for web pages: copy it into a project or onto any static host, double-click its `<name>.html` to see the plant, and read its own `AGENTS.md` before you write code against it (`loadPlant`, `plantForest`, `closeShadow`, three recipes that run as they stand). What is in the packs and how the impostor is drawn, step by step: [`docs/engine-export.md`](docs/engine-export.md). `glb` and `engine` hold the levels the app shows, numbered from `_LOD0`; read them from `nodes` and `distances` in `<name>_impostor.json`.

## Changing things

| | |
|---|---|
| `npm run dev` | the app |
| `npm test` | all tests, in Node, no browser: a few minutes. `node --test test/<name>.test.js` runs one file |
| `node --test test/app-starts.test.js` | starts the app itself in Node, without a browser, and drives it; nothing is drawn. Run it after every change to `src/main.js` or `src/ui/` (Node 22.15 or newer) |
| `src/species/` | one preset per plant; `index.js` registers them |
| `src/core/` | generators, materials, levels, impostor, exports. Each file says at its top what it does |
| `scripts/texture/` | the tools that make barks and leaves out of photographs and scans; their recipes are in `recipes/` |
| `docs/morphology.md` | how each species grows, with its sources |
| `docs/island.md` | the third surrounding, beach and sea: its parts, and what to know when changing them |
| `docs/mushrooms.md` | how mushrooms grow here, what they grow from, how to add one |

**Adding a species** is a preset and its pictures, seldom new code: [README, *Adding a species*](README.md#adding-a-species-agent-workflow). What decides whether it is good:

1. Put it beside photographs of the real plant, whole and near, every time you look.
2. Leaves at life size, and as many as in life (`foliage.fullness`), not fewer larger ones.
3. Every plant varies with its seed and has its dials; season, flowers and fruit are dials too. A tree also has its youth: look at it at 0.03, 0.1, 0.2, 0.35 and 0.6 of its age, beside photographs of saplings (`params.youth`).
4. No plant is tuned to one scene. It must stand in any light, on any ground, in snow.
5. It passes the tests that run over all species: triangles, crown outline, no leaf through a limb, no picture that nothing wears.

**Things that cost others hours**

- three.js is pinned to r184, WebGPU and TSL. A pipeline takes at most eight vertex buffers: put a new per-leaf number into an attribute that is there already.
- Matching the levels reads the lights of the scene and the height of the renderer's canvas: put the plant's sun and sky into the scene before `createFullTree`.
- An alpha test discards `alpha <= alphaTest`: how leaves are cut, and why their mip levels are made here and not by the graphics card, stands in `src/core/coverage-mips.js`.
- Leaf pictures carry measured light: after any change to one, run `scripts/texture/leaf_optics.py` on it from its original, once, and take over the `transmit` it prints.
