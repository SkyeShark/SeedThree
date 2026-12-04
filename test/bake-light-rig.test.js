import test from 'node:test';
import assert from 'node:assert/strict';

import { Scene, Group, Box3, Sphere, Vector3, Mesh, BoxGeometry, HemisphereLight, DirectionalLight } from 'three/webgpu';
import { BAKE_LIGHT_PRESET, makeBakeLights } from '../src/core/impostor.js';
import { windStrength } from '../src/core/wind.js';

const rootOf = (size, at) => {
  const root = new Group();
  const mesh = new Mesh(new BoxGeometry(size, size, size));
  mesh.position.set(...at);
  root.add(mesh);
  root.updateMatrixWorld(true);
  return root;
};

test('the rig preset carries the flat white bake light sum, so exposure does not jump', () => {
  const sum = BAKE_LIGHT_PRESET.hemi + BAKE_LIGHT_PRESET.sunInt + BAKE_LIGHT_PRESET.fillInt;
  assert.ok(Math.abs(sum / Math.PI - 1) < 0.02, `light sum is ${sum / Math.PI} x PI`);
});

test('sun direction follows the azimuth/elevation convention used by the demo sun', () => {
  const scene = new Scene();
  const overhead = makeBakeLights(scene, rootOf(1, [0, 0, 0]), { sunAz: 0, sunEl: 90, shadowMap: 0 });
  assert.ok(Math.abs(overhead.dir.y - 1) < 1e-9, 'elevation 90 is straight up');
  assert.ok(Math.abs(overhead.dir.length() - 1) < 1e-9, 'the direction is a unit vector for any angles');
  const low = makeBakeLights(scene, rootOf(1, [0, 0, 0]), { sunAz: 0, sunEl: 0, shadowMap: 0 });
  assert.ok(Math.abs(low.dir.z - 1) < 1e-9, 'azimuth 0, elevation 0 shines along +z');
  const side = makeBakeLights(scene, rootOf(1, [0, 0, 0]), { sunAz: 90, sunEl: 0, shadowMap: 0 });
  assert.ok(Math.abs(side.dir.x - 1) < 1e-9 && Math.abs(side.dir.z) < 1e-9, 'azimuth 90 turns it to +x');
});

test('the rig lands in the scene and matches the spec: colours, intensities, exposure', () => {
  const scene = new Scene();
  const root = rootOf(4, [0, 2, 0]);
  const rig = makeBakeLights(scene, root, { sky: 0xff0000, ground: 0x00ff00, sun: 0x0000ff, hemi: 2, sunInt: 3, fillInt: 1, exposure: 0.5 });
  assert.equal(scene.children.length, 1, 'one node holds the whole rig');
  const lights = [];
  rig.node.traverse((o) => { if (o.isLight) lights.push(o); });
  assert.equal(lights.length, 3, 'hemi + sun + fill');
  const hemi = lights.find((l) => l.isHemisphereLight);
  const sun = lights.find((l) => l.isDirectionalLight && l.castShadow);
  const fill = lights.find((l) => l.isDirectionalLight && !l.castShadow);
  assert.equal(hemi.color.getHex(), 0xff0000);
  assert.equal(hemi.groundColor.getHex(), 0x00ff00);
  assert.equal(sun.color.getHex(), 0x0000ff);
  assert.equal(hemi.intensity, 1);
  assert.equal(sun.intensity, 1.5);
  assert.equal(fill.intensity, 0.5);
  // a DirectionalLight shines from its position to its target: the fill must shine from
  // the plant's other side, otherwise it is a second sun, not a fill
  const dirOf = (l) => l.target.position.clone().sub(l.position).normalize();
  assert.ok(dirOf(sun).dot(dirOf(fill)) < -0.99, 'fill shines along the sun axis, from the other side');
  assert.ok(rig.budget > 0);
});

test('the sun shadow frustum is fitted to the plant, not to the demo scene it was baked from', () => {
  const scene = new Scene();
  const root = rootOf(4, [0, 2, 0]); // box: y 0..4, radius of the bounding sphere
  const rig = makeBakeLights(scene, root, { sunAz: 30, sunEl: 40 });
  const box = new Box3().setFromObject(root);
  const radius = box.getBoundingSphere(new Sphere()).radius;
  assert.ok(rig.sun.castShadow);
  assert.deepEqual(rig.sun.shadow.mapSize.toArray(), [BAKE_LIGHT_PRESET.shadowMap, BAKE_LIGHT_PRESET.shadowMap]);
  const cam = rig.sun.shadow.camera;
  assert.ok(Math.abs(cam.left + radius * 1.06) < 1e-6, `half-width ${-cam.left} covers the plant's sphere`);
  assert.ok(cam.far > 2 * radius, 'the plant fits between near and far along the sun axis');
  const dist = rig.sun.position.distanceTo(rig.sun.target.position);
  assert.ok(dist > radius && dist <= cam.far, `sun stands at ${dist}, far is ${cam.far}`);
  const center = box.getCenter(new Vector3());
  assert.ok(rig.sun.target.position.distanceTo(center) < 1e-9, 'the shadow looks at the plant, not at the origin');
});

test('shadowMap: 0 bakes without a shadow map at all', () => {
  const scene = new Scene();
  const rig = makeBakeLights(scene, rootOf(4, [0, 2, 0]), { shadowMap: 0 });
  assert.equal(rig.sun.castShadow, false);
  assert.ok(rig.sun.position.length() < 2, 'unfitted: the sun keeps its bare direction as its position');
});

test('the rig is opt-in and touches nothing else: the flat bake and the wind stay as they were', () => {
  const before = windStrength.value;
  const scene = new Scene();
  const root = rootOf(2, [0, 1, 0]);
  const mats = [];
  root.traverse((o) => { if (o.isMesh) mats.push(o.material); });
  makeBakeLights(scene, root, {});
  assert.equal(windStrength.value, before, 'making the rig never touches the wind');
  root.traverse((o) => { if (o.isMesh) assert.ok(mats.indexOf(o.material) >= 0); });
});
