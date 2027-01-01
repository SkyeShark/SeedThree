// The leaves of an agave: some thirty thick, waxy, guttered blades in one rosette, hooked teeth down their margins, a dark
// spine at the point.
//
// Every leaf is a body of its own. It leaves the short stem on the golden-angle spiral, the young ones upright and rolled round
// one another in the middle, the old ones low outside; it arches under its own weight, and some of the older ones fold over at the middle and
// hang (`folded`). A leaf runs in one upright plane (its angle from the vertical is worked out step by step from foot to point), drifts a
// little to one side and turns a little about itself; its cross-section is a gutter above, a bulge below, thick at the foot, thin at the point.
//
// planAgaveLeaves works a plant out once (no geometry); buildAgaveLeaves draws a rung of it. All rungs draw the same leaves with fewer
// rows and points; the teeth are drawn near by, farther off the margin alone.
//
// Leaf maps: an atlas of 8 columns, one leaf in each, u across, v from foot to point: 0-2 the wild blue-grey leaf, 3-4 the garden form with
// yellow edges, 5-6 withered, 7 the horn of teeth (scripts/texture/recipes/agave_leaf.json).
//
// WIND. The leaves are stiff: each carries the wind attributes of the stem it stands on, a little more toward its point, and the bark's own function
// moves it.

import { Vector3, Color, Mesh, BufferGeometry, BufferAttribute, DoubleSide, MeshSSSNodeMaterial } from 'three/webgpu';
import { texture, uv, attribute, mix, vec2, vec3, uniform, float, varying, clamp } from 'three/tsl';
import { barkWindPosition, instancedBarkWindPosition, inBake } from './wind.js';
import { makeYuccaMaterial } from './yucca-leaves.js';

const GOLDEN = Math.PI * (3 - Math.sqrt(5)), RAD = Math.PI / 180, COLUMNS = 8, GUTTER = 5 / 256;
const lerp = (a, b, t) => a + (b - a) * t, clamp01 = (t) => Math.max(0, Math.min(1, t)), smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const along = (keys, x) => { let i = 0; while (i < keys.length - 2 && x > keys[i + 1][0]) i++; const [a, u] = keys[i], [b, v] = keys[i + 1]; return lerp(u, v, smooth(0, 1, (x - a) / (b - a))); };

const DEFAULTS = {
  leafLen: 1.3,          // of the longest leaves (m)
  leafWidth: 0.135,      // of a leaf's length, where it is widest
  leaves: 34,            // on the old rosette
  lean: 62,              // how far the outermost stand off the upright at their foot (deg)
  arch: 34,              // how far a leaf bends on its way (deg)
  folded: 0.35,          // the share of the older leaves that fold over
  withered: 6,           // dead ones round the foot
  teeth: 0.034,          // from one tooth to the next (m)
  pupSize: [0.16, 0.6],  // the young plants round it, as shares of the old one
  form: 'wild',          // 'wild' blue-grey, or 'edged' with yellow
  ground: 0.05,          // how high the ground lies on the plant (it is sunk in so far; m)
};
const ROWS = [0, 0.05, 0.12, 0.2, 0.29, 0.37, 0.45, 0.53, 0.61, 0.69, 0.77, 0.85, 0.92, 0.972, 1];
const WIDTH = [[0, 0.66], [0.1, 0.5], [0.3, 0.76], [0.54, 1], [0.7, 0.9], [0.86, 0.5], [0.95, 0.17], [0.972, 0.085], [1, 0.012]];   // half as wide, against the widest
const THICK = [[0, 0.5], [0.12, 0.34], [0.45, 0.15], [0.85, 0.085], [0.972, 0.075], [1, 0.012]];                                       // against the widest half width
export const FORMS = { 'Blue-grey (wild)': 'wild', 'Yellow-edged (garden)': 'edged' };

/** Gives every offset its size (the first stem is the old plant) and shrinks the stem it stands on to match, its top still out of the `ground`. */
export function sizeOffsets(stems, cfg, rng, ground = DEFAULTS.ground) {
  const [least, most] = cfg.pupSize ?? DEFAULTS.pupSize;
  for (const [n, stem] of stems.entries()) { const size = stem.size = n ? lerp(least, most, rng.next() ** 1.3) : 1, foot = stem.points[0].clone(); for (const p of stem.points) { p.sub(foot).multiplyScalar(size).add(foot); p.y += ground * (1 - size); } stem.radii = stem.radii.map((r) => r * size); }
}

/**
 * @param {Array} terminals  the short stems, each with a rosette; the first is the old plant, the others its offsets
 * @param {object} cfg       the species' foliage values (see DEFAULTS)
 * @param {Rng} rng
 * @param {Map|null} blooms  stem -> a mast stands on it: its inner leaves lean away
 */
export function planAgaveLeaves(terminals, cfg, rng, blooms = null) {
  const c = { ...DEFAULTS, ...cfg }, leaves = [], out = new Vector3(), side = new Vector3(), up = new Vector3(0, 1, 0), p = new Vector3(), T = new Vector3(), U = new Vector3(), S = new Vector3();
  const live = c.form === 'edged' ? [3, 2] : [0, 3];
  for (const [n, stem] of terminals.entries()) {
    const size = stem.size ?? 1, many = Math.max(6, Math.round(c.leaves * lerp(0.36, 1, size))), P = stem.points, tip = P[P.length - 1], girth = stem.radii[0], wind = stem.winds?.[stem.winds.length - 1] ?? 0.2, turn = rng.range(0, Math.PI * 2), mast = blooms?.has(stem) ? 13 : 0, dead = n ? Math.round(c.withered * 0.3) : c.withered;
    for (let k = 0; k < many + dead; k++) {
      const gone = k >= many, s = gone ? 1 : (k + 0.5) / many, az = turn + k * GOLDEN + rng.vary(0, 0.12), L = c.leafLen * size * (gone ? rng.range(0.55, 0.85) : lerp(0.5, 1, smooth(0, 0.3, s)) * lerp(1, 0.9, smooth(0.8, 1, s))) * (1 + rng.vary(0, 0.1)), W = c.leafLen * c.leafWidth * size * 0.5 * (gone ? 0.62 : lerp(0.55, 1, smooth(0, 0.35, s))) * (1 + rng.vary(0, 0.1));
      let bend = gone ? rng.range(84, 100) : lerp(2 + mast, c.lean, s ** 0.8) + rng.vary(0, 5); // its angle from the upright as it goes
      const arch = gone ? rng.range(-14, 10) : c.arch * lerp(0.12, 1, s) * (1 + rng.vary(0, 0.5)), falls = !gone && rng.next() < c.folded * smooth(0.2, 0.62, s), at = rng.range(0.46, 0.74), fold = falls ? rng.range(48, 112) : 0, drift = rng.vary(0, 0.16), roll = rng.vary(0, gone ? 0.8 : falls ? 0.45 : 0.16), rolled = gone ? 0 : 1 - smooth(0, 0.16, s);
      const leaf = { C: new Float32Array(ROWS.length * 3), S: new Float32Array(ROWS.length * 3), U: new Float32Array(ROWS.length * 3), w: new Float32Array(ROWS.length), h: new Float32Array(ROWS.length), g: new Float32Array(ROWS.length), size, length: L, wind, centre: tip, rnd: rng.next(), dead: gone, seed: rng.next(), column: gone ? 5 + Math.floor(rng.next() * 2) : live[0] + Math.floor(rng.next() * live[1]) };
      out.set(Math.cos(az), 0, Math.sin(az)); p.copy(tip).addScaledVector(out, girth * lerp(0.12, 0.95, s)); p.y += girth * lerp(0.35, -0.55, s) + (gone ? -0.02 : 0);
      const steps = 48; let row = 0;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, a = bend * RAD, turned = az + drift * t * t;
        out.set(Math.cos(turned), 0, Math.sin(turned)); T.copy(out).multiplyScalar(Math.sin(a)).addScaledVector(up, Math.cos(a)); U.copy(out).multiplyScalar(-Math.cos(a)).addScaledVector(up, Math.sin(a));
        while (row < ROWS.length && ROWS[row] <= t + 1e-6) {
          const v = ROWS[row], tw = roll * smooth(0.1, 1, v); side.crossVectors(T, U); S.copy(side).multiplyScalar(Math.cos(tw)).addScaledVector(U, Math.sin(tw)); const face = U.clone().multiplyScalar(Math.cos(tw)).addScaledVector(side, -Math.sin(tw));
          leaf.C.set([p.x, p.y, p.z], row * 3); leaf.S.set([S.x, S.y, S.z], row * 3); leaf.U.set([face.x, face.y, face.z], row * 3);
          leaf.w[row] = W * along(WIDTH, v) * (gone ? 1 + 0.25 * Math.sin(v * 17 + leaf.rnd * 9) : 1); leaf.h[row] = W * along(THICK, v) * (gone ? 0.35 : 1);
          leaf.g[row] = lerp(lerp(0.42, 0.22, smooth(0, 0.35, v)), 0.5, smooth(0.6, 1, v)) + rolled * 1.1 * smooth(0.02, 0.2, v) + (gone ? 0.3 : 0); row++;
        }
        if (i === steps) break;
        const reach = L / steps; p.addScaledVector(T, reach);
        bend += (arch * 1.55 * Math.sqrt(t + 0.5 / steps)) / steps + fold * (smooth(at - 0.13, at + 0.13, t + 1 / steps) - smooth(at - 0.13, at + 0.13, t));
        // where it comes down to the ground it lies on it
        const floor = c.ground + 0.012 + leaf.h[Math.max(0, row - 1)] * 0.8 + (gone ? 0.02 * leaf.rnd : 0); if (p.y < floor && Math.cos(bend * RAD) < 0) { p.y = Math.max(p.y, floor); bend = lerp(bend, 89, 0.45); }
      }
      leaf.shade = gone ? 0.72 : lerp(0.7, 1, smooth(0.05, 0.6, s)); leaves.push(leaf);
    }
  }
  return { leaves, teeth: c.teeth };
}

const LADDER = [ // which rows, and where the points of the cross-section stand: over the gutter, and back under the bulge
  { rows: ROWS.map((_, i) => i), over: [-1, -0.55, 0, 0.55, 1], under: [0.4, -0.4], teeth: true },
  { rows: [0, 2, 4, 6, 8, 10, 12, 14], over: [-1, 0, 1], under: [0], teeth: false },
  { rows: [0, 4, 7, 10, 14], over: [-1, 0, 1], under: [], teeth: false, wide: 1.15 }, // (a sheet: without its bulge it shows less of itself from the side)
  { rows: [0, 7, 14], over: [-1, 0, 1], under: [], teeth: false, wide: 1.25 }, // (a phone's far level)
];

/** One rung of the leaves as a mesh; `reuse`: an earlier one of the same material whose buffers are rewritten. */
export function buildAgaveLeaves(plan, material, { detail = 0, density = 1 } = {}, reuse = null) {
  const pos = [], nrm = [], uvs = [], wind = [], centre = [], blade = [], tint = [], index = [], c = new Vector3(), S = new Vector3(), U = new Vector3(), T = new Vector3(), p = new Vector3(), n = new Vector3(), base = Math.min(LADDER.length - 1, detail);
  const uOf = (column, x) => (column + GUTTER + (1 - 2 * GUTTER) * x) / COLUMNS;
  const put = (leaf, at, normal, u, v, t, shade) => {
    pos.push(at.x, at.y, at.z); const l = normal.length() || 1; nrm.push(normal.x / l, normal.y / l, normal.z / l); uvs.push(u, 0.004 + 0.992 * clamp01(v)); wind.push(leaf.wind * (1 + 0.5 * t)); centre.push(leaf.centre.x, leaf.centre.y, leaf.centre.z);
    blade.push(shade, leaf.rnd, leaf.dead ? 1 : 0, 5 - leaf.column); const own = (1 + 0.2 * (leaf.rnd - 0.5)) * (0.6 + 0.4 * shade); tint.push(...[lerp(1.03, 0.97, leaf.rnd), 1, lerp(0.96, 1.04, leaf.rnd)].map((k) => Math.min(255, Math.round(245 * own * k))), 255); return pos.length / 3 - 1;
  };
  const frame = (leaf, i) => { c.fromArray(leaf.C, i * 3); S.fromArray(leaf.S, i * 3); U.fromArray(leaf.U, i * 3); };
  let drawn = 0;
  for (const [k, leaf] of plan.leaves.entries()) {
    if (density < 0.98 && ((k * 0.618034) % 1) > density && leaf.size < 0.99) continue; // (thinned: offsets lose leaves, the old rosette none)
    drawn++;
    const rung = LADDER[leaf.size < 0.34 && base === 0 ? 1 : base], { rows, over, under } = rung, ring = [...over.map((e) => [e, 1]), ...under.map((e) => [e, -1])], closed = under.length > 0; let before = null;
    for (const [r, i] of rows.entries()) {
      frame(leaf, i); const w = leaf.w[i] * (rung.wide ?? 1), h = leaf.h[i], g = leaf.g[i], t = ROWS[i], a = rows[Math.max(0, r - 1)], b = rows[Math.min(rows.length - 1, r + 1)];
      T.set(leaf.C[b * 3] - leaf.C[a * 3], leaf.C[b * 3 + 1] - leaf.C[a * 3 + 1], leaf.C[b * 3 + 2] - leaf.C[a * 3 + 2]).normalize();
      const shade = leaf.shade * lerp(0.42, 1, smooth(0, 0.42, t)), ids = ring.map(([e, face]) => {
        // the gutter's floor and the bulge beneath it; a rolled leaf's margins close over it
        const lift = g * (e * e - 0.45) * w, close = g > 0.8 ? 1 - 0.42 * (g - 0.8) * e * e : 1, thick = face < 0 ? h * (1 - e * e) ** 0.6 : 0;
        p.copy(c).addScaledVector(S, e * w * close).addScaledVector(U, lift - thick);
        const slope = 2 * g * e; if (Math.abs(e) === 1) n.copy(S).multiplyScalar(e * (closed ? 1 : 0.2)).addScaledVector(U, closed ? 0.35 : 1).addScaledVector(S, closed ? 0 : -slope * 0.8); else if (face > 0) n.copy(U).addScaledVector(S, -slope); else n.copy(U).multiplyScalar(-1).addScaledVector(S, slope + (1.1 * e * h) / Math.max(1e-4, w));
        n.addScaledVector(T, -n.dot(T) * 0.98); return put(leaf, p, n, uOf(leaf.column, (e + 1) / 2), t, t, shade * (face < 0 ? 0.82 : 1));
      });
      if (before) { const m = closed ? ids.length : ids.length - 1; for (let j = 0; j < m; j++) { const q = (j + 1) % ids.length; index.push(before[j], before[q], ids[j], before[q], ids[q], ids[j]); } }
      before = ids;
    }
    if (rung.teeth && !leaf.dead) for (const e of [-1, 1]) {
      const small = leaf.size ** 0.45; let s = 0.05 * leaf.length, x = (leaf.seed * 977 * (e + 2)) % 1; const next = () => (x = (x * 9301 + 0.49297) % 1);
      while (s < leaf.length * 0.9) {
        const t = s / leaf.length; let i = 0; while (i < ROWS.length - 2 && ROWS[i + 1] < t) i++; const f = (t - ROWS[i]) / (ROWS[i + 1] - ROWS[i]), mixed = (A, o) => o.set(lerp(A[i * 3], A[i * 3 + 3], f), lerp(A[i * 3 + 1], A[i * 3 + 4], f), lerp(A[i * 3 + 2], A[i * 3 + 5], f));
        mixed(leaf.C, c); mixed(leaf.S, S); mixed(leaf.U, U); T.set(leaf.C[i * 3 + 3] - leaf.C[i * 3], leaf.C[i * 3 + 4] - leaf.C[i * 3 + 1], leaf.C[i * 3 + 5] - leaf.C[i * 3 + 2]).normalize();
        const w = lerp(leaf.w[i], leaf.w[i + 1], f), g = lerp(leaf.g[i], leaf.g[i + 1], f), close = g > 0.8 ? 1 - 0.42 * (g - 0.8) : 1, big = 0.0085 * small * lerp(0.7, 1.35, next()) * lerp(1.15, 0.7, t), hook = (next() - 0.35) * 0.9 * big, root = big * 0.55, edge = c.addScaledVector(S, e * w * close * 0.992).addScaledVector(U, g * 0.55 * w);
        const shade = leaf.shade * lerp(0.6, 1, smooth(0, 0.3, t)), a = put(leaf, p.copy(edge).addScaledVector(T, -root), U, uOf(7, 0.3), 0.3, t, shade), b = put(leaf, p.copy(edge).addScaledVector(T, root), U, uOf(7, 0.7), 0.3, t, shade), d = put(leaf, p.copy(edge).addScaledVector(S, e * big).addScaledVector(T, hook).addScaledVector(U, big * 0.12), U, uOf(7, 0.5), 0.8, t, shade);
        index.push(...(e > 0 ? [a, d, b] : [a, b, d])); s += plan.teeth * small * lerp(0.6, 1.5, next()) * lerp(0.7, 1.25, smooth(0, 0.6, t));
      }
    }
  }
  const mesh = reuse ?? new Mesh(new BufferGeometry(), material), G = mesh.geometry;
  for (const [name, array, size] of [['position', pos, 3], ['normal', nrm, 3], ['uv', uvs, 2], ['aWind', wind, 1], ['aStemCenter', centre, 3], ['aBlade', blade, 4]]) G.setAttribute(name, new BufferAttribute(new Float32Array(array), size));
  G.setAttribute('color', new BufferAttribute(new Uint8Array(tint), 4, true)); G.setIndex(new BufferAttribute(pos.length / 3 > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1));
  G.userData.exportAttributes = ['position', 'normal', 'uv', 'color']; G.computeBoundingSphere(); G.computeBoundingBox();
  if (!reuse) { mesh.name = 'agave_leaves'; mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.snowSoft = true; }
  mesh.userData.leafCount = drawn;
  return mesh;
}

/** Where snow comes to rest: along the gutters, where they do not run too steep. */
export function agaveSnowSeats(plan) {
  const out = [];
  for (const { C, U, g, w, dead } of plan.leaves) { if (dead) continue; for (let i = 1; i < ROWS.length - 2; i++) for (let f = 0; f < 1; f += 0.2) { const y = lerp(U[i * 3 + 1], U[i * 3 + 4], f); if (y < 0.45) continue; const low = -0.45 * lerp(g[i] * w[i], g[i + 1] * w[i + 1], f) + 0.004; out.push(...[0, 1, 2].map((k) => lerp(C[i * 3 + k], C[i * 3 + 3 + k], f) + lerp(U[i * 3 + k], U[i * 3 + 3 + k], f) * low)); } }
  return new Float32Array(out);
}

/** The leaf material of any plant of heads: an agave's, a yucca's. */
export const makeRosetteMaterial = (assets, foliage) => (foliage?.kind === 'agave' ? makeAgaveMaterial(assets) : makeYuccaMaterial(assets, foliage));

/** Waxy skin under a pale bloom, its light its own faces'; thick, so that only the thin margins let some through. The app's tints and its dryness dial, as for a yucca. */
export function makeAgaveMaterial(assets, { instanced = false, tints = null } = {}) {
  const map = assets.leafTexture ?? null, mat = new MeshSSSNodeMaterial({ map, normalMap: assets.leafNormal ?? null, roughnessMap: assets.leafRoughness ?? null, color: map ? 0xffffff : 0x8fa096, roughness: assets.leafRoughness ? 1 : 0.6, metalness: 0, side: DoubleSide });
  const { greenTint, dryTint, dryestTint, dryness } = tints ?? { greenTint: uniform(new Color(0xffffff)), dryTint: uniform(new Color(0xffffff)), dryestTint: uniform(new Color(0xffffff)), dryness: uniform(0) };
  const own = attribute('aBlade', 'vec4'), shade = varying(own.x), rnd = varying(own.y), dead = varying(own.z);
  if (map) {
    const dry = varying(uv().add(vec2(own.w.div(COLUMNS), 0))), turned = clamp(dryness.mul(1.6).sub(rnd.mul(0.6)), 0, 1).mul(dead.oneMinus()); // (some dry before others)
    const a = texture(map, uv()).rgb.mul(mix(greenTint, dryTint, dead)), b = texture(map, dry).rgb.mul(mix(dryTint, dryestTint, turned));
    mat.colorNode = mix(a, b, turned).mul(rnd.sub(0.5).mul(0.2).add(1)).mul(mix(vec3(1.03, 1, 0.96), vec3(0.97, 1, 1.04), rnd.mul(7.31).fract())).mul(shade.mul(0.28).add(0.72)).mul(mix(float(1), shade.mul(0.45).add(0.55), inBake));
  }
  mat.aoNode = clamp(shade.mul(0.65).add(0.35), 0, 1);
  const through = assets.leafTranslucency ? texture(assets.leafTranslucency).r : float(0.08);
  mat.thicknessColorNode = vec3(0.36, 0.42, 0.2).mul(through).mul(shade); mat.thicknessDistortionNode = float(0.25); mat.thicknessAmbientNode = float(0.02); mat.thicknessAttenuationNode = float(1); mat.thicknessPowerNode = float(4); mat.thicknessScaleNode = float(1.2);
  mat.positionNode = instanced ? instancedBarkWindPosition() : barkWindPosition();
  if (!instanced) mat.userData.groveTwin = () => makeAgaveMaterial(assets, { instanced: true, tints: { greenTint, dryTint, dryestTint, dryness } }).material;
  return { material: mat, greenTint, dryTint, dryestTint, dryness };
}
