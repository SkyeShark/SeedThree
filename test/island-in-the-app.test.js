// The app with a species that lives on the island, on a graphics device that lets a shader read sixteen pictures and no more; and the meadow and the desert after a visit there: nothing of it is left in them.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { createHash } from 'node:crypto';

const hash = (a) => createHash('sha1').update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)).digest('hex').slice(0, 12);

/** What a plant stands in: its light, haze and far end, and every mesh of the surrounding by its numbers. */
function surrounding(app) {
  const { sun, sky, haze } = app.light(), { scene, camera, controls } = app, c = sun.shadow.camera, meshes = [], hidden = [];
  scene.getObjectByName('environment').traverse((o) => { if (o.isMesh || o.isSprite) meshes.push([o.name, o.material.type, o.geometry.attributes.position.count, hash(o.geometry.attributes.position.array), o.isInstancedMesh ? hash(o.instanceMatrix.array) : '', o.receiveShadow, o.castShadow].join(' ')); });
  scene.traverse((o) => { if (o.name === 'clouds') hidden.push(o.visible); });
  return {
    sun: [sun.intensity, ...sun.color.toArray()], sky: [sky.intensity, ...sky.color.toArray(), ...sky.groundColor.toArray()], haze: [haze[0].getHex(), haze[1], haze[2]], fog: [scene.fog.color.getHex(), scene.fog.near, scene.fog.far, !!scene.fogNode], back: scene.background.getHex(),
    frame: [c.left, c.right, c.top, c.bottom, c.near, c.far], far: camera.far, reach: controls.maxDistance, clouds: hidden, page: ['desert', 'island'].map((b) => document.body.classList.contains(`biome-${b}`)), ground: [app.ground().R, app.ground().heightAt(40, 25)], meshes,
  };
}

test('the island in the app, and the other two after it', { skip: nodeModule.registerHooks ? false : 'needs Node 22.15 or newer' }, async () => {
  const { startApp } = await import('./app/page.js'), app = await startApp({ species: 'hydrangea', pictures: 16 }), meadow = surrounding(app); await app.change('lavender'); const desert = surrounding(app);
  assert.deepEqual(meadow.page, [false, false]); assert.deepEqual(desert.page, [true, false]); assert.ok(meadow.meshes.length > 5 && desert.meshes.length > 5); const before = app.pipelines.length;

  await app.change('coconutPalm'); const here = surrounding(app), s = app.ground(), names = (n) => !!app.scene.getObjectByName(n);
  assert.deepEqual(here.page, [false, true]); assert.ok(names('terrain') && names('sea') && names('sky') && names('trade clouds') && names('cay plants') && names('strand')); assert.ok(!names('rocks'), 'no granite on it'); assert.deepEqual(here.clouds, [false], 'its own clouds, not the meadow\'s');
  assert.ok(app.camera.position.y < 4 && app.camera.position.y > 0.5, `one stands on the beach, not ${app.camera.position.y.toFixed(1)} m up`); assert.ok(here.far > 50000, 'as far as the sea');
  // one cannot dive under the sea or into the sand
  const stood = app.camera.position.clone(); for (const [x, z] of [[-90, -70], [6, 5]]) { app.camera.position.set(x, -6, z); app.draw(); assert.ok(app.camera.position.y > Math.max(s.sea, s.heightAt(app.camera.position.x, app.camera.position.z)), `${app.camera.position.y.toFixed(2)} m`); } app.camera.position.copy(stood); app.draw();
  // every companion of the palm on dry land; also when the same species comes with another seed, and so with another island
  const m = app.tree().matrixWorld.clone(), standDry = () => { const ground = app.ground(), at = new Set(); app.scene.getObjectByName('forest').traverse((o) => { if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); const [x, z] = [m.elements[12], m.elements[14]]; if (Math.hypot(x, z) < 1e-6) continue; at.add(`${x.toFixed(1)} ${z.toFixed(1)}`); assert.ok(ground.shoreAt(x, z) > 2, `seed ${ground.seed}: a palm ${ground.shoreAt(x, z).toFixed(1)} m from the water`); } }); assert.ok(at.size >= 12, `${at.size} companions`); };
  standDry(); await app.change('coconutPalm', 23); assert.equal(app.ground().seed, 23); assert.notEqual(app.ground(), s); standDry();
  // the others who live there
  for (const key of ['royalPalm', 'queenPalm', 'cabbagePalmetto', 'hibiscus']) { await app.change(key); assert.ok(names('sea'), `${key} lives on the island`); standDry(); }
  // its shaders among all of them, within what a graphics card grants unasked
  assert.ok(app.pipelines.length > before + 5); assert.deepEqual(app.asksFor().filter(({ samplers, pictures, buffers }) => samplers > 16 || pictures > 16 || buffers > 8), []);

  await app.change('hydrangea'); assert.deepEqual(surrounding(app), meadow); assert.ok(!names('sea') && !names('trade clouds'));
  await app.change('coconutPalm'); await app.change('lavender'); assert.deepEqual(surrounding(app), desert); assert.ok(!names('sea'));
  assert.deepEqual(app.errors, []); setTimeout(() => process.exit(process.exitCode ?? 0), 500).unref();
});
