# <plant>, for the web

A plant out of SeedThree that stands in any three.js page: <height> m high, <spread> m across, with every level of detail, an octahedral
impostor for far off, and the wind, on desks and phones.

**Look at it:** double-click `<name>.html`. (`index.html` is the same page out of its parts. Put this folder on any static web host,
or run `npx http-server .` in it.)

**Use it:** copy `<name>.glb` and `plant.js` into your project. They need three.js r184 or newer and nothing else.

```js
import { loadPlant, plantForest } from './plant.js';

const plant = await loadPlant('./<name>.glb');  // a THREE.LOD; y = 0 is the ground
scene.add(plant);
scene.add(plantForest(plant, [{ x: 12, z: -7, turn: 2, size: 0.9 }, { x: -9, z: 4 }])); // as many as you like
```

The renderer is three's `WebGPURenderer`; where a browser has no WebGPU it draws through WebGL 2 by itself. The levels change with the
distance, as through a lens of 50 degrees:

- on a desk: <full>
- on a phone: <phone>

| file | |
|---|---|
| `<name>.glb` | the plant, all levels and pictures, <size> MB |
| `plant.js` | the module that draws it; its head says what each function takes and gives (`plant.d.ts`: the types, for TypeScript) |
| `AGENTS.md` | the same for coding agents, with three complete recipes: a tree, a wood on a terrain, a page for phones |
| `index.html`, `lib/` | the example, and the files of three.js it needs |
| `<name>.html` | the example in one file |
