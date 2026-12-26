// The clusters a Joshua tree carries on the tips of some of its heads: dense cones of waxy flowers in spring, bunches of
// green pods in early summer, the empty stalk for a year or two after.
//
// They are modelled (scripts/bake_joshua_panicles.py writes assets/fruits/joshua_panicles.glb: a node per cluster and
// rung, <name>_lod0 to _lod2, one material for all; Y up along the stalk, the origin where it leaves the head, 8 cm of
// it below that). Each rung of the tree gets all its clusters as ONE merged mesh.
//
// WIND. A cluster is one piece, and it carries the wind attributes of the shoot's tip it stands on, so the bark's own
// function moves it: its foot stays in the head whatever the wind does. Higher up it swings a little farther, by its
// height above the foot alone, so nothing within it can come apart.

import { Mesh, BufferGeometry, BufferAttribute, MeshStandardNodeMaterial, Vector3, Quaternion, Matrix4 } from 'three/webgpu';
import { attribute, texture, float, vec3, varying, mix } from 'three/tsl';
import { barkWindPosition, instancedBarkWindPosition } from './wind.js';

/** What the species' "Blooms" control offers, and which clusters each choice draws from: [name, share]. */
export const BLOOMS = { None: 'none', 'Bare stalks': 'stalks', Flowers: 'flowers', 'Flowers and fruit': 'fruit' };
const MIX = {
  stalks: [['dry_a', 0.5], ['dry_b', 0.5]],
  flowers: [['flowers_a', 0.46], ['flowers_b', 0.44], ['dry_a', 0.1]],
  fruit: [['flowers_a', 0.24], ['flowers_b', 0.2], ['fruit_a', 0.2], ['fruit_b', 0.18], ['both_a', 0.12], ['dry_b', 0.06]],
};
const RUNGS = 3;

/** The loaded file as { blooms, bloomMat, bloomTexture ... } for the species' asset bag. */
export function prepareBlooms(gltf) {
  const blooms = {}; let source = null;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    const m = o.isMesh && /^(.+)_lod(\d)$/.exec(o.name || o.parent?.name || '');
    if (!m) return;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld), P = g.attributes.position;
    let height = 0, radius = 0;
    for (let i = 0; i < P.count; i++) { height = Math.max(height, P.getY(i)); radius = Math.max(radius, Math.hypot(P.getX(i), P.getZ(i))); }
    (blooms[m[1]] ??= { lods: [], height, radius }).lods[+m[2]] = g;
    source ??= o.material;
  });
  for (const [name, b] of Object.entries(blooms)) if (!b.lods[0]) delete blooms[name]; else for (let i = 1; i < RUNGS; i++) b.lods[i] ??= b.lods[i - 1];
  if (!source || !Object.keys(blooms).length) throw new Error('no clusters in the file');
  const assets = { blooms, bloomTexture: source.map ?? null, bloomNormal: source.normalMap ?? null, bloomRoughness: source.roughnessMap ?? null };
  assets.bloomMat = makeBloomMaterial(assets);
  return assets;
}

/** One material for all clusters: waxy petals, leathery pods, dry stalks (glTF: roughness in green, occlusion in red). */
export function makeBloomMaterial(assets, { instanced = false } = {}) {
  const mat = new MeshStandardNodeMaterial({ map: assets.bloomTexture ?? null, normalMap: assets.bloomNormal ?? null, roughnessMap: assets.bloomRoughness ?? null, roughness: assets.bloomRoughness ? 1 : 0.7, metalness: 0, color: assets.bloomTexture ? 0xffffff : 0xd8d6b0 });
  if (assets.bloomTexture) {
    const rnd = varying(attribute('aBloom', 'float')); // no two clusters quite the same
    mat.colorNode = texture(assets.bloomTexture).rgb.mul(mix(vec3(1.04, 1, 0.94), vec3(0.94, 0.97, 0.98), rnd));
  }
  if (assets.bloomRoughness) mat.aoNode = texture(assets.bloomRoughness).r;
  mat.metalnessNode = float(0);
  mat.positionNode = instanced ? instancedBarkWindPosition() : barkWindPosition();
  if (!instanced) mat.userData.groveTwin = () => makeBloomMaterial(assets, { instanced: true });
  return mat;
}

/**
 * Which heads carry a cluster, and which. A head that points up and stands clear is likelier to; a cluster never
 * reaches into another branch or its neighbour's head.
 * @returns {Map} stem -> { name, matrix, wind, centre, clear, rnd }  clear: degrees the head's leaves lean away from it
 */
export function planBlooms(terminals, stems, cfg, rng, blooms) {
  const plan = new Map(), choice = MIX[cfg.blooms ?? 'fruit'], share = cfg.bloomShare ?? 0.45;
  if (!choice || !(share > 0)) return plan;
  const offered = choice.filter(([name]) => blooms[name]), sum = offered.reduce((a, [, w]) => a + w, 0);
  if (!offered.length) return plan;
  const Y = new Vector3(0, 1, 0), dir = new Vector3(), top = new Vector3(), q = new Quaternion(), turn = new Quaternion(), scale = new Vector3(), reach = cfg.leafLen ?? 0.5;
  for (const stem of terminals) {
    const wanted = rng.next(), which = rng.next() * sum, spin = rng.range(0, Math.PI * 2), size = rng.range(0.88, 1.12) * (reach / 0.42), rnd = rng.next();
    const P = stem.points, tip = P[P.length - 1], r = stem.radii[stem.radii.length - 1];
    dir.subVectors(tip, P[P.length - 2]).normalize();
    if (wanted > share * (0.75 + 0.5 * Math.max(0, dir.y))) continue;
    let left = which, name = offered[offered.length - 1][0];
    for (const [n, w] of offered) { if (left < w) { name = n; break; } left -= w; }
    const b = blooms[name], foot = tip.clone().addScaledVector(dir, r * 0.38);  // on the dome that closes the shoot, which narrows to its tip (yucca-leaves.js taper)
    top.copy(foot).addScaledVector(dir, b.height * size * 0.6);
    const near = Math.max(0.25, b.radius * size + 0.12);
    if (terminals.some((o) => o !== stem && o.points[o.points.length - 1].distanceTo(top) < near + reach * 0.4)) continue;
    if (stems.some((o) => o !== stem && o.points.some((p, i) => p.distanceTo(top) < near + o.radii[i]))) continue;
    q.setFromUnitVectors(Y, dir).multiply(turn.setFromAxisAngle(Y, spin)); scale.setScalar(size);
    // the innermost leaves stand round the cluster: they lean away as far as it is wide where they would meet it
    const wide = name.startsWith('dry') ? 0.45 * b.radius : b.radius, clear = Math.min(58, 6 + Math.atan2(wide * size, reach * 0.42) * 180 / Math.PI);
    plan.set(stem, { name, matrix: new Matrix4().compose(foot, q, scale), wind: stem.winds?.[stem.winds.length - 1] ?? 0.5, centre: tip.clone(), clear, rnd });
  }
  return plan;
}

/** Where snow comes to rest on the clusters (snow.js snowSeats): a small round cap on top of each; a bare stalk holds none. */
export function bloomSnowSeats(plan, blooms) {
  const out = [], p = new Vector3();
  for (const b of plan?.values() ?? []) {
    if (b.name.startsWith('dry')) continue;
    const { height, radius } = blooms[b.name], R = radius * 0.62, many = 70;
    for (let k = 0; k < many; k++) {
      const f = Math.sqrt((k + 0.5) / many), a = k * 2.39996;
      p.set(Math.cos(a) * R * f, height * (0.97 - 0.2 * f * f), Math.sin(a) * R * f).applyMatrix4(b.matrix); out.push(p.x, p.y, p.z);
    }
  }
  return new Float32Array(out);
}

/** One rung of all clusters as a mesh; null if there are none (and nothing to reuse). */
export function buildBlooms(plan, blooms, material, rung = 0, reuse = null) {
  const all = [...(plan?.values() ?? [])];
  if (!all.length) { if (reuse) reuse.visible = false; return reuse; }
  let verts = 0, idx = 0;
  for (const b of all) { const g = blooms[b.name].lods[rung]; verts += g.attributes.position.count; idx += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(verts * 3), nrm = new Float32Array(verts * 3), uvs = new Float32Array(verts * 2), wind = new Float32Array(verts), centre = new Float32Array(verts * 3), own = new Float32Array(verts), index = verts > 65535 ? new Uint32Array(idx) : new Uint16Array(idx);
  const p = new Vector3(), n = new Vector3(), turn = new Quaternion(), at = new Vector3(), size = new Vector3();
  let v = 0, q = 0;
  for (const b of all) {
    const g = blooms[b.name].lods[rung], P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = v;
    b.matrix.decompose(at, turn, size);
    for (let i = 0; i < P.count; i++, v++) {
      const h = Math.max(0, P.getY(i)) * size.y;
      p.fromBufferAttribute(P, i).applyMatrix4(b.matrix); n.fromBufferAttribute(N, i).applyQuaternion(turn);
      pos[v * 3] = p.x; pos[v * 3 + 1] = p.y; pos[v * 3 + 2] = p.z; nrm[v * 3] = n.x; nrm[v * 3 + 1] = n.y; nrm[v * 3 + 2] = n.z;
      if (U) { uvs[v * 2] = U.getX(i); uvs[v * 2 + 1] = U.getY(i); }
      wind[v] = b.wind * (1 + 0.35 * h * h); centre[v * 3] = b.centre.x; centre[v * 3 + 1] = b.centre.y; centre[v * 3 + 2] = b.centre.z; own[v] = b.rnd;
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) index[q++] = base + g.index.getX(i); else for (let i = 0; i < P.count; i++) index[q++] = base + i;
  }
  const mesh = reuse ?? new Mesh(new BufferGeometry(), material), g = mesh.geometry;
  for (const [name, array, s] of [['position', pos, 3], ['normal', nrm, 3], ['uv', uvs, 2], ['aWind', wind, 1], ['aStemCenter', centre, 3], ['aBloom', own, 1]]) g.setAttribute(name, new BufferAttribute(array, s));
  g.setIndex(new BufferAttribute(index, 1)); g.userData.exportAttributes = ['position', 'normal', 'uv'];
  g.computeBoundingSphere(); g.computeBoundingBox();
  if (!reuse) mesh.name = 'yucca_blooms';
  mesh.visible = true; mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.snowSoft = true; mesh.userData.snowSeats = () => bloomSnowSeats(plan, blooms);
  return mesh;
}
