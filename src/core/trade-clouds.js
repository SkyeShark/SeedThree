// Fair-weather clouds over the sea, as the trade wind drives them: flat bases all at one height, few near by, ever closer rows toward the horizon, where the haze takes them.
//
// Each is a picture of a cloud grown as a body of droplets (scripts/texture/cumulus.py), standing upright at its place some kilometres off, all of them in one draw call. The pictures hold how bright every
// point is under a sun at the right, at the left, above, in front and behind; mixed by where the sun really stands seen from that cloud, they are lit anew at any hour, for two reads a pixel. None stands so near
// that one would have to see it from below.

import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NodeMaterial, Sphere, Vector3 } from 'three/webgpu';
import { attribute, cameraPosition, dot, exp, float, length, max, mix, normalize, positionLocal, positionWorld, pow, smoothstep, texture, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { Rng } from './rng.js';

const SHEET = 4, BASE = 620, WIDE = 1740;                 // clouds on a side of the sheet; m above the sea: their bases; m: how wide a cell of the sheet is in life (cumulus.py: NX * METRE)
const NEAR = 2300, FAR = 30000;                           // m
const FOOT = 24 / 870;                                    // where the base lies in a cell (cumulus.py: base over NY * METRE)

/**
 * @param {object} o  { seed, sides, depth: the two pictures, sky: OpenSky, sun: the way to it (a node), light: { sun, sky } the lamp's colour and the sky's light (nodes, vec3), count }
 * @returns {Mesh}
 */
export function buildTradeClouds({ seed = 1, sides, depth, sky, sun, light, count = 210 }) {
  for (const t of [sides, depth]) { t.wrapS = t.wrapT = ClampToEdgeWrapping; t.anisotropy = 4; }
  const rng = new Rng(`clouds:${seed}`), list = [], rows = rng.range(0, Math.PI);
  while (list.length < count) {
    // evenly over the sea, so ever more of them the farther out; in loose streets along the wind
    const r = Math.sqrt(NEAR ** 2 + (FAR ** 2 - NEAR ** 2) * rng.next() ** 1.25), a = rng.next() * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, street = Math.sin((x * Math.cos(rows) + z * Math.sin(rows)) / 900 + Math.sin(x / 5200) * 1.4);
    if (rng.next() > 0.30 + 0.70 * Math.max(0, street)) continue;
    const size = rng.range(0.45, 1.05) * (r < 5000 ? 0.75 : 1); list.push({ x, z, r, size, tall: size * rng.range(0.8, 1.15), cell: rng.int(0, SHEET * SHEET - 1), turned: rng.chance(0.5) ? -1 : 1, base: BASE + rng.vary(0, 45) });
  }
  list.sort((a, b) => b.r - a.r); // (the farthest first: nearer ones lie over them)
  const g = new InstancedBufferGeometry(), quad = new BufferGeometry(); quad.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)); quad.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = list.length;
  g.setAttribute('aCloud', new InstancedBufferAttribute(Float32Array.from(list.flatMap((c) => [c.x, c.base - FOOT * c.tall * WIDE / 2, c.z, c.size * WIDE])), 4)); g.setAttribute('aSheet', new InstancedBufferAttribute(Float32Array.from(list.flatMap((c) => [c.cell % SHEET, SHEET - 1 - Math.floor(c.cell / SHEET), c.turned, c.tall * WIDE / 2])), 4));
  g.boundingSphere = new Sphere(new Vector3(), FAR * 1.1);

  const at = attribute('aCloud', 'vec4'), look = attribute('aSheet', 'vec4'), away = normalize(vec3(at.x, 0, at.z)), right = vec3(away.z.negate(), 0, away.x); // (seen from the island: `away` into the picture, `right` to its right)
  const mat = new NodeMaterial(); mat.name = 'trade clouds'; mat.transparent = true; mat.depthWrite = false; mat.fog = false; mat.lights = false;
  mat.positionNode = vec3(at.x, at.y, at.z).add(right.mul(positionLocal.x.mul(at.w))).add(vec3(0, positionLocal.y.mul(look.w), 0));
  const side = varying(dot(sun, right).mul(look.z)), behind = varying(dot(sun, away)), cell = varying(look.xy), turned = varying(look.z), q = vec2(uv().x.sub(0.5).mul(turned).add(0.5), uv().y).add(cell).div(SHEET);
  const S = texture(sides, q), D = texture(depth, q), cover = smoothstep(0.03, 1, D.b).mul(smoothstep(0, 0.06, uv().y.sub(FOOT).add(D.r.sub(0.45).mul(0.07)))).toVar(); // (a flat base, but one of vapour: it thins out, here sooner, there later)
  const up = max(sun.y, 0), w = vec3(side.mul(side), up.mul(up), behind.mul(behind)), ray = normalize(positionWorld.sub(cameraPosition)), toSun = dot(ray, sun).clamp(0, 1);
  const lit = side.greaterThan(0).select(S.r, S.g).mul(w.x).add(S.b.mul(w.y)).add(behind.greaterThan(0).select(D.g.mul(pow(toSun, 6).mul(2.2).add(0.75)), D.r).mul(w.z)).div(w.x.add(w.y).add(w.z).add(1e-3)); // (against the sun its rims glow)
  const open = S.r.add(S.g).add(S.b).add(D.r).mul(0.25), low = smoothstep(0.02, 0.30, uv().y).mul(0.45).add(0.55);
  const colour = light.sun.mul(pow(lit.max(0.001), 1.3)).mul(1.4 / Math.PI).add(light.sky.mul(open).mul(low).mul(0.60 / Math.PI)).add(sky.low.mul(0.13)), far = length(positionWorld.sub(cameraPosition)), left = exp(far.div(-16000));
  mat.colorNode = vec4(mix(sky.at(normalize(vec3(ray.x, max(ray.y, 0.004), ray.z))), colour, left), cover.mul(smoothstep(FAR, FAR * 0.55, far)).mul(float(0.97)));
  const mesh = new Mesh(g, mat); mesh.name = 'trade clouds'; mesh.frustumCulled = false; mesh.renderOrder = 0.5; return mesh;
}
