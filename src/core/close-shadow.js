// The sun's shadow in two maps.
//
// One map over a whole grove has a grain of some centimetres and needs a bias of a hand's breadth. A fern's shadow is a blot on it, and leaves nearer to one
// another than the bias cast none on each other: the twigs inside a closed hedge stand in full sun. So a second, finer map lies round the place that is looked at, as
// wide as the eye is far from it. Its grain stays about a pixel of the picture and its bias a few of its grains, from whatever distance; toward its edge it goes over into
// the wide one, and where that is as fine (from some forty metres on) it is not drawn at all.
//
//   sun.shadow.shadowNode = new CloseShadowNode(sun, (at) => { at.copy(controls.target); return camera.position.distanceTo(at); });
import { Matrix4, NearestFilter, Object3D, ShadowBaseNode, Vector3 } from 'three/webgpu';
import { Fn, If, abs, float, floor, ivec2, max, mix, normalWorld, positionWorld, reference, renderGroup, shadow, smoothstep, step, texture, uniform, vec2, vec4 } from 'three/tsl';

const REACH = 1.15;    // the map's half width over the eye's distance: the eye and the place looked at lie in it
const WIDEST = 42;     // m: no fine map wider than this (its half)
const NEAREST = 1.2;   // m: and none smaller
const AWAY = 100;      // m from the place toward the sun: what stands farther off casts no shadow into the fine map
const BIAS = [0.002, 2.5], LIFT = 1.5; // how far before a surface its shadow begins (m, and grains of the map); how many grains it is looked up off the surface
const UP = new Vector3(0, 1, 0), O = new Vector3(), _d = new Vector3(), _x = new Vector3(), _y = new Vector3(), _z = new Vector3(), _m = new Matrix4();

/** Half the width of the fine map (m) for an eye so far away, in steps of a quarter, or null where the wide map does as well. */
export function closeReach(distance) {
  if (!(distance > 0)) return null;
  const half = 2 ** (Math.ceil(Math.log2(Math.max(NEAREST, distance * REACH)) * 3 - 1e-6) / 3);
  return half <= WIDEST ? half : null;
}

/**
 * The fine map's filter: the sixteen grains round a place, each compared by itself and weighted as three's soft filter weighs them. They are read without a sampler (which a depth texture needs
 * for comparing): a fragment shader may have sixteen of those, and a ground of many pictures has them all.
 */
const grains = Fn(({ depthTexture, shadowCoord, shadow: shade }, builder) => {
  depthTexture.compareFunction = null; depthTexture.minFilter = depthTexture.magFilter = NearestFilter; // (so three binds it without one)
  const at = shadowCoord.xy.mul(reference('mapSize', 'vec2', shade).setGroup(renderGroup)).sub(0.5).toVar(), foot = floor(at).toVar(), f = at.sub(foot).toVar(), z = shadowCoord.z.toVar();
  const wx = [f.x.oneMinus(), 1, 1, f.x], wy = [f.y.oneMinus(), 1, 1, f.y], sum = float(0).toVar();
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const depth = texture(depthTexture).load(ivec2(foot.add(vec2(x - 1, y - 1)))), lit = builder.renderer.reversedDepthBuffer ? step(depth, z) : step(z, depth);
    sum.addAssign(lit.mul(wx[x]).mul(wy[y]));
  }
  return sum.div(9);
});

export class CloseShadowNode extends ShadowBaseNode {
  static get type() { return 'CloseShadowNode'; }

  /**
   * @param {DirectionalLight} light the sun, its own shadow set up for the whole scene
   * @param {(at: Vector3) => number} focus writes the place looked at into `at` and says how far the eye is from it (0 or Infinity: no fine map)
   * @param {{ size?: number }} o the fine map's pixels a side
   */
  constructor(light, focus, { size = 2048 } = {}) {
    super(light);
    this.focus = focus; this.size = size;
    const own = this.closeLight = new Object3D(); // stands for the sun in the fine map; belongs to no scene
    own.name = 'close'; own.castShadow = true; own.target = new Object3D(); own.shadow = light.shadow.clone(); own.shadow.shadowNode = undefined;
    own.shadow.mapSize.set(size, size); own.shadow.filterNode = grains;
    this.wide = shadow(light, light.shadow); this.fine = shadow(own, own.shadow);
    this.toMap = uniform(new Matrix4()).setGroup(renderGroup); this.on = uniform(0).setGroup(renderGroup); this.lift = uniform(0).setGroup(renderGroup);
    this.at = new Vector3();
    // The map is put in place in the moment before it is drawn: three asks a node's children first, and a map moved after them would lie one frame behind the eye.
    const draw = this.fine.updateBefore; this.fine.updateBefore = (frame) => { this.place(); if (this.on.value) draw.call(this.fine, frame); };
  }

  /** Sets a light's shadow up as it is seen from so far away (extent, grain, bias). False, and nothing changed, where the wide map serves. */
  fit(shade, distance) {
    const half = closeReach(distance); if (half === null) return false;
    const grain = (2 * half) / this.size, cam = shade.camera, far = AWAY + Math.min(240, Math.max(20, 8 * half));
    shade.mapSize.set(this.size, this.size);
    if (cam.right !== half || cam.far !== far) { Object.assign(cam, { left: -half, right: half, top: half, bottom: -half, near: 1, far }); cam.updateProjectionMatrix(); }
    shade.bias = -(BIAS[0] + BIAS[1] * grain) / (far - 1); shade.normalBias = LIFT * grain;
    return true;
  }

  /** Puts the fine map round the place that is looked at now. */
  place() {
    const { light, closeLight: own, at } = this, shade = own.shadow, on = this.fit(shade, this.focus(at));
    this.on.value = on ? 1 : 0; shade.autoUpdate = on; shade.needsUpdate = false; shade.intensity = light.shadow.intensity;
    if (!on) return;
    _d.setFromMatrixPosition(light.matrixWorld).sub(_x.setFromMatrixPosition(light.target.matrixWorld)).normalize();
    // the map moves by whole grains, or every edge in it would crawl as the eye goes round
    _m.lookAt(_d, O, UP).extractBasis(_x, _y, _z);
    const grain = (2 * shade.camera.right) / this.size, a = at.dot(_x), b = at.dot(_y);
    at.addScaledVector(_x, Math.round(a / grain) * grain - a).addScaledVector(_y, Math.round(b / grain) * grain - b);
    own.target.position.copy(at); own.position.copy(at).addScaledVector(_d, AWAY); own.updateMatrixWorld(true); own.target.updateMatrixWorld(true);
    shade.updateMatrices(own); this.toMap.value.copy(shade.matrix); this.lift.value = shade.normalBias;
  }

  updateBefore() {}

  setup(builder) {
    return Fn(() => {
      this.setupShadowPosition(builder);
      // (the normal is asked for here, before the branches: what is first read inside one is missing after it)
      const where = builder.material.receivedShadowPositionNode || builder.context.shadowPositionWorld || positionWorld;
      const p = this.toMap.mul(vec4(where.add(normalWorld.mul(this.lift)), 1)).xyz.toVar();
      const edge = max(abs(p.x.sub(0.5)), abs(p.y.sub(0.5))).mul(2);
      const wide = max(smoothstep(0.86, 0.98, edge), p.z.greaterThan(1).select(1, 0), this.on.oneMinus()).toVar();
      const lit = float(1).toVar();
      If(wide.lessThan(1), () => { lit.assign(this.fine); });
      If(wide.greaterThan(0), () => { lit.assign(mix(lit, this.wide, wide)); });
      return lit;
    })();
  }

  dispose() { this.wide.dispose(); this.fine.dispose(); super.dispose(); }
}
