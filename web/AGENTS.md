# Using this folder in code

`<name>.glb` is a <plant> (<height> m high, <spread> m across). `plant.js` is one ES module that draws it with three.js r184 or newer. Copy
these two files (and `plant.d.ts` for TypeScript). Everything else here is an example.

```js
import * as THREE from 'three/webgpu';                      // the WebGPURenderer is needed, not the WebGLRenderer
import { loadPlant, plantForest, closeShadow } from './plant.js'; // it imports three/webgpu, three/tsl and two files of three/addons/
```

With a bundler (Vite, React Three Fiber, Next) these names resolve to your installed `three`. Without one, map them in the page, as `index.html` does.

## Functions

`await loadPlant(source, { phone = 'auto', loader } = {})` returns a plant.
- `source`: the .glb's address, or its bytes (`ArrayBuffer`, `Uint8Array`).
- `phone`: `true` as for a phone (some 20,000 triangles near by, 10,000 and 4,600 farther off; fewer in a wood, too), `false` as for a desk, `'auto'` as the device is.
- `loader`: a `GLTFLoader` of your own, if it needs settings.

A plant is a `THREE.LOD`: `scene.add(plant)`, then `plant.position`, `.rotation`, `.scale` as ever. y = 0 is the ground, one unit is a metre. It
picks its level by itself whenever it is drawn. `plant.clone()` is another one of the same data.
- `plant.wind = { strength: 0..1 (0.5), speed (1), heading: THREE.Vector3 }`, whole or in part; its clones and woods follow.
- `plant.height`, `plant.spread` (metres), `plant.phone` (boolean), `plant.levels` (`[{ distance, object }]`, the last is the impostor).
- `plant.dispose()` frees the data, of its clones and woods too.

`plantForest(plant, places, { budget } = {})` returns a wood, an `Object3D` to add to the scene.
- `places`: an array, one item a tree: `{ x, z, y = 0, turn = 0, size = 1 }` (metres, radians) or a `THREE.Matrix4` (one size for all axes).
- `budget`: at most so many triangles for the nearer trees (1,500,000; 500,000 for a phone). In a dense wood the levels then change nearer.
- `wood.setPlaces(places)`, `wood.count`, `wood.stats` (`{ levels: [trees at each level, the last: impostors], triangles }`), `wood.wind`, `wood.dispose()`.

It needs no call each frame. Each mesh of a level is one draw call however many trees it shows, and so are all impostors together. Trees out of view
are drawn as impostors, so that their shadows stay.

`closeShadow(sun, camera, lookAt = null, { size = 2048 } = {})` gives a `DirectionalLight` that casts shadows a second, finer map round the place that is
looked at. `lookAt`: a `THREE.Vector3` you keep moving (OrbitControls' `target`); without it, ten metres before the camera. Returns the shadow node it sets.

This plant's levels: <full>. On a phone: <phone>.

## One tree

```js
import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadPlant, closeShadow } from './plant.js';

async function showTree() {
  const renderer = new THREE.WebGPURenderer({ antialias: true });
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  document.body.append(renderer.domElement);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 2000);
  scene.background = new THREE.Color(0xb9c8d6);
  const plant = await loadPlant('./<name>.glb'), size = Math.max(plant.height, plant.spread);
  scene.add(plant);

  const sun = new THREE.DirectionalLight(0xffecd2, 3.5);
  sun.position.set(1, 1.2, 1).multiplyScalar(size * 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 0.1, far: size * 9 });
  sun.shadow.bias = -Math.min(0.1, size * 0.02) / (size * 9);
  scene.add(sun, new THREE.HemisphereLight(0xaac0e8, 0x486432, 1.2));
  const ground = new THREE.Mesh(new THREE.CircleGeometry(500, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: <ground> }));
  ground.receiveShadow = true;
  scene.add(ground);

  camera.position.set(size, size * 0.6, size * 1.2);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, plant.height / 2, 0);
  closeShadow(sun, camera, controls.target);
  renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
}
showTree();
```

## A wood on a terrain

Put into a page that has `scene`, `camera`, `renderer`, a sun and a loop as above. `heightAt` stands for your terrain.

```js
import * as THREE from 'three/webgpu';
import { loadPlant, plantForest } from './plant.js';

export async function plantWood(scene, heightAt, { half = 200, count = 2000 } = {}) {
  const plant = await loadPlant('./<name>.glb'), places = []; // (not added to the scene: it only lends its data)
  const apart = Math.max(plant.spread * 0.7, half / Math.sqrt(count));
  for (let tries = 0; places.length < count && tries < count * 20; tries++) {
    const x = (Math.random() * 2 - 1) * half, z = (Math.random() * 2 - 1) * half;
    if (places.some((p) => Math.hypot(p.x - x, p.z - z) < apart)) continue;
    places.push({ x, y: heightAt(x, z), z, turn: Math.random() * Math.PI * 2, size: 0.7 + Math.random() * 0.6 });
  }
  const wood = plantForest(plant, places);
  scene.add(wood);
  return wood;
}
```

## A page for phones

```js
import * as THREE from 'three/webgpu';
import { loadPlant, plantForest } from './plant.js';

async function showWood() {
  const renderer = new THREE.WebGPURenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  document.body.append(renderer.domElement);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1000);
  scene.background = new THREE.Color(0xb9c8d6);
  scene.add(new THREE.HemisphereLight(0xaac0e8, 0x486432, 1.2));
  const sun = new THREE.DirectionalLight(0xffecd2, 3.5); // it casts no shadow map: the crowns shade their far side by themselves
  sun.position.set(1, 1.2, 1);
  scene.add(sun);

  const plant = await loadPlant('./<name>.glb', { phone: true });
  const places = Array.from({ length: 150 }, (_, i) => ({ x: Math.cos(i * 2.4) * plant.spread * Math.sqrt(i + 2), z: Math.sin(i * 2.4) * plant.spread * Math.sqrt(i + 2), turn: i }));
  scene.add(plantForest(plant, places, { budget: 200000 }));

  camera.position.set(0, 1.6, 0);
  renderer.setAnimationLoop((t) => { camera.rotation.y = t * 0.0001; renderer.render(scene, camera); });
}
showWood();
```

## Pitfalls

- `WebGLRenderer` cannot draw it. `WebGPURenderer` does without WebGPU too: it falls back to WebGL 2.
- Keep `antialias: true` on the renderer, or samples on your scene pass (`pass(scene, camera, { samples: 4 })`): leaf edges are drawn through them.
- Without a shadow bias of some centimetres (`shadow.bias = -0.1 / (shadow.camera.far - shadow.camera.near)`) leaves shade themselves and look dark.
- Light it with a `DirectionalLight` and a `HemisphereLight` or an environment map. The brightest directional light counts as the sun.
- `loadPlant` fetches: from `file://` a browser refuses that. Hand it the bytes instead, as `<name>.html` does.
- With Vite put `<name>.glb` into `public/`, and keep every `await` inside an `async` function: its builds refuse one outside (or set `build.target: 'esnext'`).
- The levels are the plant's own; do not add or remove any. To see one alone, set `plant.autoUpdate = false` and the levels' `object.visible`.
- React Three Fiber: `<primitive object={plant} />`, with a `WebGPURenderer` as the canvas' `gl`.
