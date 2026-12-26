# `<name>` in three.js

- `../<name>.glb`: the plant with all its levels of detail. The last one is an octahedral impostor: the plant pictured from
  256 directions, drawn as one quad that shows the pictures nearest to the camera, lit by your scene.
- `impostor-loader.js`: the plugin for three's GLTFLoader that draws it. One file, no other dependency than three.js.
- `index.html`: an example. It loads the plant, flies round it from near to far and shows a small forest.

It needs three.js r184 or newer with the `WebGPURenderer`, and a browser with WebGPU.

## See the example

Modules and models load over http only, so serve the folder that holds `<name>.glb`, for example with
`npx http-server .` or `python3 -m http.server`, and open `three/index.html` there. The page takes three.js from a CDN.

## In your project

Copy `impostor-loader.js` next to your code:

```js
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { impostorPlugin, impostorForest } from './impostor-loader.js';

const loader = new GLTFLoader();
loader.register(impostorPlugin);
const { scene: plant } = await loader.loadAsync('<name>.glb');
scene.add(plant);
```

`plant` holds a `THREE.LOD`: it shows one level at a time by its distance to the camera, all by itself. The switch distances
are the ones the plant was made with; change them in `lod.levels[i].distance`.

A forest is one draw call, however many plants:

```js
const forest = impostorForest(plant, 2000); // a THREE.InstancedMesh
for (let i = 0; i < 2000; i++) forest.setMatrixAt(i, matrix); // where its foot stands, a turn, one size
scene.add(forest);
```

It is not culled: to draw only the plants in view, write their matrices first, set `forest.count` and
`forest.instanceMatrix.needsUpdate = true`. Near the camera put real plants in their place.

## Good to know

- One unit is a metre, y is up. The plant stands at the origin, sunk a little into the ground at y = 0.
- Give the scene a `DirectionalLight` with a shadow map that covers the plant, and some light from the sky (a
  `HemisphereLight` or an environment map). The impostor's brightness is matched to the real leaves under such light.
- Give that shadow a bias of about ten centimetres, `shadow.bias = -0.1 / (shadow.camera.far - shadow.camera.near)`. With
  less, leaves shade themselves and the near levels are darker than the impostor.
- Keep `antialias: true` on the renderer, or the samples of your scene pass: leaf edges are drawn through them. Temporal
  antialiasing (three's `traa`) works as well.
- All meshes of the plant cast and receive shadows. Turn it off per mesh if you don't want it.
- `impostorSnow.value = 0.7` (import it from the loader) lays snow on every impostor, 0 to 1, if your weather has some.
