// The app on a graphics device that lets a shader read sixteen pictures and no more, as the standard's least and some phones do.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';

test('the app starts on a device of sixteen pictures a shader, its ground with one kind of rock less', { skip: nodeModule.registerHooks ? false : 'needs Node 22.15 or newer' }, async () => {
  const { startApp } = await import('./app/page.js'), app = await startApp({ species: 'mayapple', pictures: 16 });
  assert.ok(app.asksFor().length > 20); assert.deepEqual(app.asksFor().filter(({ samplers, pictures, buffers }) => samplers > 16 || pictures > 16 || buffers > 8), []);
  assert.deepEqual(app.errors, []); setTimeout(() => process.exit(process.exitCode ?? 0), 500).unref();
});
