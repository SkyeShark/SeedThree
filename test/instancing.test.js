// Instance matrices travel in a vertex buffer that all meshes of a material share the program for, and reach the card in
// the same draw as the mesh's other attributes (src/core/instancing.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import '../src/core/instancing.js';

function node(count = 4) {
  const matrix = new THREE.InstancedBufferAttribute(new Float32Array(count * 16), 16);
  const n = new THREE.InstanceNode(count, matrix, null);
  n.buffer = new THREE.InstancedInterleavedBuffer(matrix.array, 16, 1); // what setup() makes of it
  return { n, matrix };
}

test('changed matrices are carried over before the draw, with their ranges', () => {
  const { n, matrix } = node();
  assert.equal(n.getUpdateBeforeType(), THREE.NodeUpdateType.RENDER);
  matrix.addUpdateRange(16, 32); matrix.needsUpdate = true;
  assert.notEqual(n.buffer.version, matrix.version);
  n.updateBefore({});
  assert.equal(n.buffer.version, matrix.version);
  assert.deepEqual(n.buffer.updateRanges, [{ start: 16, count: 32 }]);
});

test('unchanged matrices are left alone', () => {
  const { n, matrix } = node();
  matrix.needsUpdate = true; n.updateBefore({});
  n.buffer.clearUpdateRanges(); matrix.addUpdateRange(0, 16); // a range without a new version: nothing to send
  n.updateBefore({});
  assert.deepEqual(n.buffer.updateRanges, []);
});

test('a mesh whose node has no buffer of its own (matrices in storage) is skipped', () => {
  const { n } = node(); n.buffer = null;
  assert.doesNotThrow(() => n.updateBefore({}));
});
