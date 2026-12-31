// Ground grass: real blades, instanced in patches over the ground round the plant.
// Each patch is some thirty blades (two segments and a tip, tapering, leaning and curving their own ways) authored
// at unit height; an instance scales it to its height, so the wind's sway stays a share of the blade (grassWindPosition).
// The material: the blades' own maps (scripts/texture/grass_blade.py: an atlas of four blades, fresh, darker, browning
// at the tip and dry straw, each with its keeled midrib, fine veins, streaks and lighter margins in colour, normal,
// roughness and translucency); each blade takes one of the four, and per-blade and per-patch variation, the root's
// shading and the light let through the thin upper blade go on top. Normals are pulled toward the sky so the lawn
// lights like the ground it covers, the maps' relief (the midrib's fold, the veins) laid over that. Without the maps
// (or any one of them) the blade falls back to the gradient authored here: green from a dark root to a paler, yellower
// tip, a few dry straw blades. Blades receive the scene's shadows but cast none (the shadow pass stays cheap; the
// root's own darkening stands for the grass shading itself).

import {
  Group, InstancedMesh, InstancedBufferAttribute, BufferGeometry, BufferAttribute,
  MeshSSSNodeMaterial, Matrix4, Quaternion, Vector3, DoubleSide, Color,
  ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter,
} from 'three/webgpu';
import {
  attribute, vec2, vec3, vec4, uv, mix, smoothstep, step, fract, floor, float, clamp, cross, cameraViewMatrix,
  normalize, normalView, faceDirection, texture, uniform, vertexStage,
} from 'three/tsl';
import { Rng } from './rng.js';
import { grassWindPosition } from './wind.js';
import { shineThrough } from './leaf-light.js';

const BLADES = 28;      // blades in a patch
const SEGMENTS = 2;     // segments up a blade below its tip (5 triangles a blade, 140 a patch)
const NEAR = 22;        // m: an even sward out to here, where people stand round a plant
const REACH = 45;       // m: thinning to nothing by here: past it a blade is under a pixel, and the terrain's own
                        // grass carries the ground
// The blade atlas (grass_blade.py): four bands stacked up the maps, each one whole blade root to tip across the full
// uv.x; odd bands run tip-down, so the coarse mips blend tip with tip and root with root.
const BANDS = 4;        // 0 fresh, 1 darker, 2 browning tip, 3 dry straw
const BAND_TEXELS = 512;
const RELIEF = 0.8;     // how much of the maps' relief the lit normal takes, over its 70 % sky / 30 % blade blend

// One patch: BLADES blades rooted in a disc of radius 1 (the patch's height), each a tapering strip of SEGMENTS
// quads and a tip, leaning off the vertical and curving further over toward its tip.
function bladePatch(rng) {
  const pos = [], nrm = [], uvs = [], blade = [], idx = [];
  for (let b = 0; b < BLADES; b++) {
    const a = rng.range(0, Math.PI * 2), rr = Math.sqrt(rng.next()) * 0.9;
    const x0 = Math.cos(a) * rr, z0 = Math.sin(a) * rr;
    const h = rng.range(0.5, 1.0);                       // its height, of the patch's
    const yaw = rng.range(0, Math.PI * 2);
    const lean = rng.range(0.08, 0.45), curve = rng.range(0.1, 0.55);
    const dx = Math.cos(yaw), dz = Math.sin(yaw);       // the way it leans
    const wx = -dz, wz = dx;                            // across it
    const w0 = rng.range(0.018, 0.03);                  // half its width at the root, of the patch's height
    const id = rng.next();
    const base = pos.length / 3;
    for (let s = 0; s <= SEGMENTS; s++) {
      const t = s / (SEGMENTS + 1);
      const off = h * (lean * t + curve * t * t);
      const cx = x0 + dx * off, cy = h * t * (1 - 0.25 * curve * t), cz = z0 + dz * off;
      const w = w0 * (1 - Math.pow(t, 1.4));
      // the blade's face: across it (wx, 0, wz) x along it (tx, ty, tz)
      const ty = h * (1 - 0.5 * curve * t), tx = dx * h * (lean + 2 * curve * t), tz = dz * h * (lean + 2 * curve * t);
      const nx = -wz * ty, ny = wz * tx - wx * tz, nz = wx * ty;
      const nl = Math.hypot(nx, ny, nz) || 1;
      for (const side of [-1, 1]) {
        pos.push(cx + wx * w * side, cy, cz + wz * w * side);
        nrm.push(nx / nl, ny / nl, nz / nl);
        uvs.push(side < 0 ? 0 : 1, t);
        blade.push(id);
      }
    }
    const tipOff = h * (lean + curve);
    pos.push(x0 + dx * tipOff, h * (1 - 0.25 * curve), z0 + dz * tipOff);
    nrm.push(nrm[nrm.length - 3], nrm[nrm.length - 2], nrm[nrm.length - 1]);
    uvs.push(0.5, 1);
    blade.push(id);
    for (let s = 0; s < SEGMENTS; s++) {
      const i = base + s * 2;
      idx.push(i, i + 1, i + 3, i, i + 3, i + 2);
    }
    const last = base + SEGMENTS * 2;
    idx.push(last, last + 1, last + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nrm), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  g.setAttribute('aBlade', new BufferAttribute(new Float32Array(blade), 1));
  g.setIndex(idx);
  return g;
}

// The maps as the blades sample them: clamped (the atlas's bands must not wrap into each other), a full mip chain (the
// veins average out at range instead of shimmering) and 8x anisotropic filtering, as the app's other maps (blades are
// mostly seen edge-on; 16x measured the same and sharpens only blades a pixel or two across).
function bladeMaps(maps) {
  const out = {};
  for (const key of ['albedo', 'normal', 'roughness', 'translucency']) {
    const t = maps?.[key];
    if (!t) continue;
    t.wrapS = t.wrapT = ClampToEdgeWrapping;
    t.generateMipmaps = true;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.anisotropy = 8;
    out[key] = t;
  }
  return out;
}

function bladeMaterial(maps = {}, straw = 0.93) {
  const mat = new MeshSSSNodeMaterial({ side: DoubleSide, roughness: 0.7, metalness: 0 });
  const v = uv().y;
  const id = attribute('aBlade', 'float');
  const tint = attribute('aTint', 'vec3');
  const dry = step(straw, id); // a few dry straw blades (straw: the share that is not)
  // each blade's band of the atlas: the dry ones straw; of the green ones about 12 % browning at the tip, 30 % darker,
  // the rest fresh, picked per blade and per patch so each copy of a patch mixes its blades differently (picked per
  // vertex: a blade's vertices all agree, and the fragment rounds off the interpolation's float error)
  const pick = fract(id.mul(13.17).add(tint.z.mul(31.7)));
  const green = step(pick, 0.12).add(step(pick, 0.42)); // 2 browning tip, 1 darker, 0 fresh
  const band = floor(vertexStage(mix(green, float(3), dry)).add(0.5));
  const along = clamp(v, 0.5 / BAND_TEXELS, 1 - 0.5 / BAND_TEXELS);
  const tipDown = fract(band.mul(0.5)).mul(2);
  const atlasUV = vec2(uv().x, band.add(mix(along, along.oneMinus(), tipDown)).div(BANDS));
  let col;
  if (maps.albedo) col = texture(maps.albedo, atlasUV).rgb;
  else {
    // root to tip: deep green in the sward, a fresher green up the blade, the tip paler and yellower
    const root = vec3(0.018, 0.04, 0.008), mid = vec3(0.055, 0.12, 0.022), tip = vec3(0.13, 0.17, 0.04);
    col = mix(mix(root, mid, smoothstep(0, 0.45, v)), tip, smoothstep(0.45, 1, v));
    col = mix(col, vec3(0.24, 0.19, 0.08).mul(mix(float(0.7), float(1.05), v)), dry);
  }
  // each blade a little lighter or darker than its neighbours, and the sward shading its own roots
  col = col.mul(fract(id.mul(7.31)).mul(0.3).add(0.85)).mul(tint);
  col = col.mul(mix(float(0.4), float(1), smoothstep(0, 0.55, v)));
  mat.colorNode = vec4(col, 1);
  mat.roughnessNode = maps.roughness ? texture(maps.roughness, atlasUV).r : mix(float(0.62), float(0.8), v);
  // light through the thin upper blade (the map: least through the midrib and veins), low sun behind the lawn glowing
  const transmit = uniform(new Color().setRGB(0.13, 0.21, 0.02)); // (what a blade lets through where it is thinnest, of the light that falls on it)
  const through = maps.translucency
    ? texture(maps.translucency, atlasUV).r
    : smoothstep(0.2, 1, v).mul(float(1).sub(dry.mul(0.6)));
  mat.thicknessColorNode = transmit.mul(tint.y).mul(through);
  shineThrough(mat); // blades of every lean, as many leaves
  // normals pulled toward the sky: the lawn lights like the ground, the blades keep a little of their own face
  const upView = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz;
  const lawn = upView.mul(0.7).add(normalView.mul(0.3));
  if (maps.normal) {
    // the map's relief in the blade's own frame: every blade's width lies level (bladePatch builds it so, and an
    // instance only turns and scales it about the vertical), so the sky's direction crossed with the blade's normal
    // runs across it, toward uv.x = 1; on the back face all three axes turn over, as three.js's own normal maps do
    const across = normalize(cross(upView, normalView));
    const up = cross(normalView, across).mul(faceDirection);
    const n = texture(maps.normal, atlasUV).xyz.mul(2).sub(1);
    const relief = normalize(across.mul(n.x).add(up.mul(n.y)).add(normalView.mul(n.z)));
    mat.normalNode = normalize(lawn.add(relief.sub(normalView).mul(RELIEF)));
  } else mat.normalNode = normalize(lawn);
  mat.positionNode = grassWindPosition(1);
  return mat;
}

/**
 * @param {object} opts { sampler: { heightAt, rocknessAt, R }, seed, flatRadius, count (patches),
 *                        maps: { albedo, normal, roughness, translucency } (grass_blade_*.png; any may be null),
 *                        straw: from which share of the blades on they are dry (0.93) }
 * @returns {Group}
 */
export function buildGrass(opts = {}) {
  const rng = new Rng(`grass:${opts.seed ?? 1}`);
  const count = opts.count ?? 16000;
  const heightAt = opts.sampler?.heightAt ?? (() => 0);
  const rocknessAt = opts.sampler?.rocknessAt ?? (() => 0);
  const maxR = Math.min((opts.sampler?.R ?? 75) * 0.8, REACH);
  const mat = bladeMaterial(bladeMaps(opts.maps), opts.straw);
  const variants = [0, 1, 2].map(() => {
    const geo = bladePatch(rng);
    const cap = Math.ceil(count / 3) + 1;
    const mesh = new InstancedMesh(geo, mat, cap);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    return { geo, cap, mesh, tint: new Float32Array(cap * 3), placed: 0 };
  });
  const m = new Matrix4(), q = new Quaternion(), pos = new Vector3(), scl = new Vector3();
  const Y = new Vector3(0, 1, 0);
  let placed = 0, guard = count * 6;
  while (placed < count && guard-- > 0) {
    const variant = variants[Math.floor(rng.next() * 3) % 3];
    if (variant.placed >= variant.cap) continue;
    // even out to NEAR (three in four patches), then a fringe thinning out to the reach; bare where the ground turns
    // to scree, and thinner in the shade right round the plant
    const a = rng.range(0, Math.PI * 2);
    const near = rng.next() < 0.75;
    const r = near ? Math.sqrt(1.2 ** 2 + (NEAR ** 2 - 1.2 ** 2) * rng.next()) : NEAR + (maxR - NEAR) * rng.next() ** 1.5;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const rocky = rocknessAt(x, z);
    if (rocky > rng.range(0.55, 0.9)) continue;
    if (r < 6 && rng.next() > 0.5 + 0.5 * ((r - 1.2) / 4.8)) continue;
    q.setFromAxisAngle(Y, rng.range(0, Math.PI * 2));
    // a short sward, 12-32 cm, lower on rocky ground
    const h = rng.range(0.12, 0.32) * (1 - 0.4 * Math.min(1, rocky));
    pos.set(x, heightAt(x, z) - 0.01, z);
    scl.set(h * rng.range(0.9, 1.3), h, h * rng.range(0.9, 1.3));
    m.compose(pos, q, scl);
    variant.mesh.setMatrixAt(variant.placed, m);
    // per patch: fresh green in the meadow, drier and warmer as the ground turns rocky
    const dryness = Math.min(1, Math.max(0, (rocky - 0.15) * 1.6)) + (rng.next() < 0.08 ? 0.25 : 0);
    variant.tint[variant.placed * 3] = rng.range(0.85, 1.1) + dryness * 0.5;
    variant.tint[variant.placed * 3 + 1] = rng.range(0.85, 1.15) * (1 - dryness * 0.25);
    variant.tint[variant.placed * 3 + 2] = rng.range(0.8, 1.05) * (1 - dryness * 0.5);
    variant.placed++;
    placed++;
  }
  const group = new Group();
  group.name = 'grass';
  for (const v of variants) {
    v.mesh.count = v.placed;
    v.geo.setAttribute('aTint', new InstancedBufferAttribute(v.tint, 3));
    v.mesh.instanceMatrix.needsUpdate = true;
    v.mesh.computeBoundingSphere();
    group.add(v.mesh);
  }
  return group;
}
