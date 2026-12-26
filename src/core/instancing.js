// One shader program per material, not per instanced mesh.
//
// three's InstanceNode puts a small instanced mesh's matrices (up to the uniform buffer's size, about a thousand) in a
// uniform buffer whose generated name is written into the shader, so every InstancedMesh compiled its own program,
// vertex and shadow alike. SeedThree builds new instanced meshes on every rebuild (foliage, fruit, cards, the bakes'
// probes), so each slider step compiled about ten new programs, kept for the session: 143 to 403 over 40 rebuilds of
// the bilberry, the app slowing and stalling as they piled up. Every instanced matrix here goes through per-instance
// vertex attributes instead, the path three takes past the uniform buffer's size, whose shader code meshes share.
// (It costs a pipeline one vertex buffer; the forest's cards, the heaviest, already took this path at their counts.)

// (Newer three releases do not export the node any more; a host app that brings one keeps three's own way.)

import * as THREE from 'three/webgpu';

const proto = THREE['InstanceNode']?.prototype;
if (typeof proto?._createInstanceMatrixNode === 'function' && !proto._sharedInstanceMatrix) {
  const create = proto._createInstanceMatrixNode;
  proto._createInstanceMatrixNode = function createShared(assignBuffer, builder) {
    const own = Object.prototype.hasOwnProperty.call(builder, 'getUniformBufferLimit');
    const prev = builder.getUniformBufferLimit;
    builder.getUniformBufferLimit = () => 0;
    try {
      return create.call(this, assignBuffer, builder);
    } finally {
      if (own) builder.getUniformBufferLimit = prev;
      else delete builder.getUniformBufferLimit;
    }
  };

  // And in step with them: three carries changed matrices over to that vertex buffer in the node's `update`, which runs
  // when the buffers of the draw have already gone to the card. The instances then stood one draw behind their other
  // attributes, and whenever the grove or the forest sorted its near and far trees anew, some of them flashed for one
  // picture, lit as the tree that had stood in their place. The carrying over happens before the draw instead.
  const carry = (to, from) => {
    if (!to || !from || to.version === from.version) return;
    to.clearUpdateRanges();
    to.updateRanges.push(...from.updateRanges);
    to.version = from.version;
  };
  proto.getUpdateBeforeType = () => THREE.NodeUpdateType.RENDER;
  proto.updateBefore = function carryOver() {
    if (this.isStorageMatrix !== true) carry(this.buffer, this.instanceMatrix);
    if (this.isStorageColor !== true) carry(this.bufferColor, this.instanceColor);
  };
  proto._sharedInstanceMatrix = true;
}
