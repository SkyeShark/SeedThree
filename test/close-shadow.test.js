// The fine map of the sun's shadow (core/close-shadow.js): as wide as the eye is far, its grain about a pixel, moving by whole grains.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DirectionalLight, Vector3 } from 'three/webgpu';
import { CloseShadowNode, closeReach } from '../src/core/close-shadow.js';

function sunOf(focus, size) {
  const sun = new DirectionalLight(0xffffff, 3); sun.position.set(65, 53, 54); sun.target.position.set(0, 7, 0); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -74, right: 74, top: 76, bottom: -30, near: 1, far: 340 }); sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
  return { sun, node: new CloseShadowNode(sun, focus, size ? { size } : {}) };
}

test('the eye and the place it looks at lie in the map, and its grain is about a pixel, from two metres to thirty-odd', () => {
  for (let d = 2; d <= 33; d += 0.5) {
    const half = closeReach(d); assert.ok(half >= d * 1.15 - 1e-6 && half < d * 1.15 * 1.27, `${d} m: half ${half}`);
    const grain = (2 * half) / 2048, pixel = (2 * d * Math.tan((25 * Math.PI) / 180)) / 1080;
    assert.ok(grain / pixel < 1.7, `${d} m: a grain of ${(grain / pixel).toFixed(2)} pixels`);
  }
  for (const d of [40, 300, Infinity, 0, NaN]) assert.equal(closeReach(d), null, `${d} m: the wide map alone`);
});

test('its bias is a few of its grains, not a hand\'s breadth', () => {
  const { sun, node } = sunOf(() => 3), shade = sun.shadow.clone(); assert.equal(node.fit(shade, 3), true);
  const metres = -shade.bias * (shade.camera.far - shade.camera.near), grain = (2 * shade.camera.right) / shade.mapSize.x;
  assert.ok(metres > 2 * grain && metres < 0.02, `${(metres * 1000).toFixed(1)} mm`); assert.ok(shade.normalBias < 0.01);
  assert.equal(sun.shadow.bias, -0.0003); assert.equal(sun.shadow.camera.right, 74); // the wide one stays as it was set
  const far = sun.shadow.clone(); assert.equal(node.fit(far, 120), false); assert.equal(far.camera.right, 74);
});

test('it lies round the place looked at, moves by whole grains, and rests where the wide one serves', () => {
  const place = new Vector3(1.234, 0.5, -2.345); let distance = 3; const { node } = sunOf((at) => { at.copy(place); return distance; });
  node.place(); assert.equal(node.on.value, 1); assert.equal(node.closeLight.shadow.autoUpdate, true);
  const half = closeReach(3), grain = (2 * half) / 2048, inMap = (p) => p.clone().applyMatrix4(node.toMap.value);
  const c = inMap(place); assert.ok(Math.abs(c.x - 0.5) * 2 * half <= grain && Math.abs(c.y - 0.5) * 2 * half <= grain, 'the place in the middle');
  const mark = new Vector3(0.3, 0.2, -1.9), before = inMap(mark).multiplyScalar(2048);
  for (const by of [[0.0004, 0, 0.0002], [0.013, 0.002, -0.007], [0.4, 0.1, 0.3]]) {
    place.add(new Vector3(...by)); node.place(); const now = inMap(mark).multiplyScalar(2048), dx = now.x - before.x, dy = now.y - before.y;
    assert.ok(Math.abs(dx - Math.round(dx)) < 0.02 && Math.abs(dy - Math.round(dy)) < 0.02, `moved by ${dx.toFixed(3)}, ${dy.toFixed(3)} grains`);
  }
  distance = 90; node.place(); assert.equal(node.on.value, 0); assert.equal(node.closeLight.shadow.autoUpdate, false);
});

test('it is in its place before it is drawn, not a frame later', () => {
  const place = new Vector3(); let drawn = null; const { node } = sunOf((at) => { at.copy(place); return 3; });
  node.fine.updateShadow = function () { drawn = this.light.target.position.clone(); }; node.fine.shadowMap = { depthTexture: { version: 0 } };
  for (const x of [0, 5, -3]) { place.set(x, 1, 0); node.fine.updateBefore({ camera: {}, frameId: x }); assert.ok(drawn && Math.abs(drawn.x - x) < 0.02, `drawn at ${drawn?.x}, looked at ${x}`); drawn = null; }
});

test('the app wears it, and the far rungs are matched to the leaves under the shadow they are seen in', () => {
  const app = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), far = readFileSync(new URL('../src/core/impostor.js', import.meta.url), 'utf8');
  assert.match(app, /sunLight\.shadow\.shadowNode = new CloseShadowNode\(sunLight/); assert.match(far, /shadowNode\?\.fit\?\.\(c\.shadow, distance\)/);
});
