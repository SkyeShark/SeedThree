// A material that works its whole colour out in one place.
//
// three's own materials ask for colour, roughness, normal and glow in slots, and build each slot by itself: a ground whose slots all come out of the same dozen pictures would read them twice. Here one function
// gets what the scene's lamps shed on the spot, shadows and all, and returns the colour that is seen. The sand and the sea of the island are painted so (island-ground.js, sea.js).

import { LightingModel, NodeMaterial } from 'three/webgpu';
import { diffuseColor, vec3 } from 'three/tsl';

class PaintedLight extends LightingModel {
  constructor(paint) { super(); this.paint = paint; }
  start(builder) {
    this.sun = vec3(0).toVar('paintedSun'); this.at = this.paint.place?.() ?? {};
    if (this.at.lit) builder.context.shadowPositionWorld = this.at.lit;
    super.start(builder);
  }
  direct({ lightColor }) { this.sun.addAssign(lightColor); }
  finish(builder) {
    const domes = builder.lightsNode.getLightNodes(builder).filter((n) => n.groundColorNode), sum = (k) => (domes.length ? domes.map((n) => n[k]).reduce((a, b) => a.add(b)) : vec3(0));
    const seen = this.paint.colour(this.at, { sun: this.sun, sky: sum('colorNode'), ground: sum('groundColorNode') }).toVar('painted');
    builder.context.outgoingLight.assign(seen.rgb); diffuseColor.a.assign(seen.a);
  }
}

export class PaintedMaterial extends NodeMaterial {
  static get type() { return 'PaintedMaterial'; }
  /**
   * @param {object} paint
   * @param {(at: object, light: { sun, sky, ground }) => Node<vec4>} paint.colour  sun: the lamp's light with its shadow, for a surface straight toward it; sky, ground: the hemisphere light's two colours. All as three
   *        counts them: a white matt surface shows them over pi
   * @param {() => object} [paint.place]  worked out before the lamps are asked and handed to `colour`; its `lit` (vec3, world) is the place whose shadow counts, where that is not the surface itself
   */
  constructor(paint, parameters) { super(); this.paint = paint; this.lights = true; if (parameters) this.setValues(parameters); }
  setupLightingModel() { return new PaintedLight(this.paint); }
}
