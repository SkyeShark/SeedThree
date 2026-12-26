// What the flat proxies (branch cards, forest cards, impostors) add to a scene pass with several outputs: their bent
// normal, and 0 in N8AO's receiver mask, for they show neither its darkening nor creases where two of them cross.
//
// three hands a material's own outputs to every render target, also when the renderer draws into a single one, and finds
// them there by the NAME of the target's texture. In a host without such a pass nothing matched, and the pipeline came
// out without a colour. So without a scene pass of several outputs these materials simply draw their colour.

import { MRTNode } from 'three/webgpu';
import { output, normalView, float } from 'three/tsl';

class CardOutputs extends MRTNode {
  static get type() { return 'CardOutputs'; }
  setup(builder) {
    if (builder.renderer.getMRT() !== null) return super.setup(builder);
    this.members = [output.convert(builder.getOutputType?.(0) ?? 'vec4')]; // (r184 knows only vec4 targets)
    return Object.getPrototypeOf(MRTNode.prototype).setup.call(this, builder);
  }
}

export const cardOutputs = () => new CardOutputs({ output, normal: normalView, aomask: float(0) });
