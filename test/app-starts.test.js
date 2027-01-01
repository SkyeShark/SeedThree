// The app itself, src/main.js, from its first line: it starts, grows a plant, changes to a phone's levels and back. Nothing is drawn (test/app/page.js), so what a picture shows is not judged here.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { FULL, trianglesOf } from '../src/core/lod-distances.js';

test('the app starts, and its levels follow the phone switch', { skip: nodeModule.registerHooks ? false : 'needs Node 22.15 or newer' }, async () => {
  const { startApp } = await import('./app/page.js'), app = await startApp({ species: 'hydrangea' });
  const shown = () => app.tree().levels.filter((l) => !l.object.userData.hiddenInApp).map((l) => [l.object.userData.isBillboard ? 'far' : l.object.userData.lodName, l.distance]), names = () => shown().map(([n]) => n);
  const level = (name) => app.tree().levels.find((l) => l.object.userData.lodName === name)?.object, weights = () => ['LOD0', 'LOD1', 'LOD2'].map((name) => trianglesOf(level(name)));
  assert.deepEqual(names(), ['LOD0', 'LOD1', 'LOD2', 'far']); assert.equal(shown()[0][1], 0); assert.match(app.hud(), /Hydrangea[\s\S]*LOD0 [\d,]+△/); const grove = () => { let n = 0; app.scene.getObjectByName('forest').traverse((m) => { if (m.isInstancedMesh && m.geometry.userData.forestClone) n += (m.geometry.index.count / 3) * m.instanceMatrix.count; }); return n; }, woods = grove(), desk = weights(), far = shown().map(([, d]) => d);
  app.options.mobileTarget = true; await app.rebuild(); const phone = weights();
  assert.deepEqual(names(), ['LOD0', 'LOD1', 'LOD2', 'far']); assert.deepEqual(shown().map(([, d]) => d), far, 'from the same distances'); assert.match(app.hud(), /LOD0 [\d,]+△.*LOD1 [\d,]+△.*LOD2 [\d,]+△.*BB /);
  assert.ok(phone.every((n, i) => n < desk[i] && (!i || n < phone[i - 1])), `${phone} on a phone, ${desk} on a desk`); assert.equal(level(FULL).visible, false); assert.equal(trianglesOf(level(FULL)), desk[0], 'the full plant out of sight');
  assert.ok(grove() > 0 && grove() < woods * 0.6, `the grove wears the lighter level: ${grove()} triangles, ${woods} on a desk`);
  app.camera.position.setLength(app.options.lod1Dist * 1.5); app.controls.update(); app.draw(); assert.ok(level('LOD1').visible, 'the second level, from there');
  app.options.mobileTarget = false; await app.rebuild(); assert.deepEqual(names(), ['LOD0', 'LOD1', 'LOD2', 'far']); assert.deepEqual(weights(), desk); assert.ok(!level(FULL));
  app.state.controls.seed = 7; await app.rebuild(); assert.match(app.hud(), /seed 7/);
  // every shader of the app, the meadow's ground and sky among them, within what a graphics card grants unasked: sixteen samplers a stage, eight vertex buffers; and the 32 pictures the app asks for
  assert.ok(app.pipelines.length > 20, `${app.pipelines.length} pipelines`);
  const over = app.asksFor().filter(({ samplers, pictures, buffers }) => samplers > 16 || pictures > 32 || buffers > 8);
  assert.deepEqual(over, []);
  assert.deepEqual(app.errors, []); setTimeout(() => process.exit(process.exitCode ?? 0), 500).unref();
});
