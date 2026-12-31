// The companions round a plant are copies of its third level. A plain mesh of that level comes along only if its material brings a twin for
// them (src/main.js updateForest): without one the grove left it out in silence, and palms stood there as bare trunks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generate, SPECIES } from '../src/api/seedthree.js';

test('a grove shows whole plants: no part of the third level is left out', () => {
  for (const species of Object.keys(SPECIES)) {
    const { group } = generate({ species, seed: 3 }), far = group.levels.find((l) => l.object.userData.lodName === 'LOD2')?.object;
    assert.ok(far, `${species} has a third level`);
    const { barkMesh } = far.userData;
    for (const part of far.children) {
      if (!part.isMesh || part.isInstancedMesh || !barkMesh || part === barkMesh) continue;
      const name = `${species}: ${part.name || 'a mesh'}`;
      assert.equal(typeof part.material.userData.groveTwin, 'function', `${name} has a twin for the grove`);
      // the twin sways by its plant's wind, each point by its own share of it; the wind's way and the anchor come by the copy
      assert.ok(part.geometry.getAttribute('aWind'), `${name} says how far each point sways`);
    }
  }
});

test('a palm\'s leaflets sway in the grove as far as they do on the plant itself', () => {
  for (const species of ['coconutPalm', 'mexicanFanPalm', 'windmillPalm']) {
    const { group } = generate({ species, seed: 5 }), far = group.levels.find((l) => l.object.userData.lodName === 'LOD2').object;
    const leaves = far.children.find((c) => /_leaves$/.test(c.name)), own = leaves.geometry.getAttribute('aWindVec'), share = leaves.geometry.getAttribute('aWind');
    assert.equal(share.count, own.count); let most = 0;
    for (let i = 0; i < own.count; i += 7) { assert.ok(Math.abs(share.getX(i) - Math.hypot(own.getX(i), own.getY(i), own.getZ(i))) < 1e-5); most = Math.max(most, share.getX(i)); }
    assert.ok(most > 0.05, `${species} sways: ${most}`);
  }
});
