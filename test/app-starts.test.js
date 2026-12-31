// The app itself, src/main.js, from its first line: it starts, grows a plant, changes to a phone's levels and back. Nothing is drawn (test/app/page.js), so what a picture shows is not judged here.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';

test('the app starts, and its levels follow the phone switch', { skip: nodeModule.registerHooks ? false : 'needs Node 22.15 or newer' }, async () => {
  const { startApp } = await import('./app/page.js'), app = await startApp({ species: 'hydrangea' });
  const shown = () => app.tree().levels.filter((l) => !l.object.userData.hiddenInApp).map((l) => [l.object.userData.isBillboard ? 'far' : l.object.userData.lodName, l.distance]), names = () => shown().map(([n]) => n);
  assert.deepEqual(names(), ['LOD0', 'LOD1', 'LOD2', 'far']); assert.equal(shown()[0][1], 0); assert.match(app.hud(), /Hydrangea[\s\S]*LOD0 [\d,]+△/);
  app.options.mobileTarget = true; await app.rebuild();
  assert.deepEqual(names(), ['LOD1', 'LOD2', 'far']); assert.equal(shown()[0][1], 0); assert.equal(shown()[1][1], app.options.lod1Dist);
  app.camera.position.setLength(app.options.lod1Dist * 1.5); app.controls.update(); app.draw(); assert.ok(app.tree().levels.find((l) => l.object.userData.lodName === 'LOD2').object.visible, 'the second level, from there');
  app.options.mobileTarget = false; await app.rebuild(); assert.deepEqual(names(), ['LOD0', 'LOD1', 'LOD2', 'far']);
  app.state.controls.seed = 7; await app.rebuild(); assert.match(app.hud(), /seed 7/);
  // every shader of the app, the meadow's ground and sky among them, within what a graphics card grants unasked: sixteen samplers a stage, eight vertex buffers; and the 32 pictures the app asks for
  assert.ok(app.pipelines.length > 20, `${app.pipelines.length} pipelines`);
  const over = app.pipelines.flatMap((p) => { const code = p.fragment?.module.code ?? '', count = (r) => (code.match(r) ?? []).length, samplers = count(/var \w+ : sampler(_comparison)?;/g), pictures = count(/var \w+ : texture_\w+(<\w+>)?;/g), buffers = p.vertex.buffers?.length ?? 0; return samplers > 16 || pictures > 32 || buffers > 8 ? [{ samplers, pictures, buffers, what: /(?:roughness|colorNode|\w+_texture)/.exec(code)?.[0] }] : []; });
  assert.deepEqual(over, []);
  assert.deepEqual(app.errors, []); setTimeout(() => process.exit(process.exitCode ?? 0), 500).unref();
});
