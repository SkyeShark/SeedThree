// Modelled pieces that stand on a plant: the flower and fruit clusters of a Joshua tree (yucca-blooms.js), the buds, flowers,
// fruit and woodpecker holes of a saguaro (cactus-body.js).
//
// They come from one file per species (scripts/bake_joshua_panicles.py, scripts/bake_saguaro_blooms.py): a node per piece
// and rung, <name>_lod0 to _lod2, one material for all; Y up and away from the plant, the origin where the piece leaves it.
// A plan says which piece stands where: a Map of { name, matrix, wind, centre, rnd }. Each rung of the plant gets all its
// pieces as ONE merged mesh.
//
// WIND. A piece is rigid, and it carries the wind attributes of the spot it stands on, so the bark's own function moves it:
// its foot stays where it is whatever the wind does. Higher up it swings a little farther, by its height above the foot
// alone, so nothing within it can come apart.

import { Mesh, BufferGeometry, BufferAttribute, MeshSSSNodeMaterial, Vector3, Quaternion, Vector2, DoubleSide, FrontSide } from 'three/webgpu';
import { attribute, texture, float, vec3, varying, mix, fract, floor, max, min, smoothstep, dot, normalView, positionViewDirection } from 'three/tsl';
import { shineThrough, letThrough, mirrorSky, lowSky, throughFlesh, underDrops, soaked, mirrorGaps } from './leaf-light.js';
import { applyCoverageMipSet, rectsIn } from './coverage-mips.js';
import { barkWindPosition, instancedBarkWindPosition } from './wind.js';
import { readInside } from './inside.js';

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
    let x = 0, z = 0, n = 0; for (let i = 0; i < P.count; i++) if (P.getY(i) > height * 0.75) { x += P.getX(i); z += P.getZ(i); n++; }
    (blooms[m[1]] ??= { lods: [], height, radius, top: [x / Math.max(1, n), z / Math.max(1, n)] }).lods[+m[2]] = g;
    source ??= o.material;
  });
  for (const [name, b] of Object.entries(blooms)) if (!b.lods[0]) delete blooms[name]; else for (let i = 1; i < RUNGS; i++) b.lods[i] ??= b.lods[i - 1];
  if (!source || !Object.keys(blooms).length) throw new Error('no modelled pieces in the file');
  const assets = { blooms, bloomTexture: source.map ?? null, bloomNormal: source.normalMap ?? null, bloomRoughness: source.roughnessMap ?? null };
  assets.bloomMat = makeBloomMaterial(assets);
  return assets;
}

/**
 * The asset bag of flower stalks that every plant grows for itself (flower-stalk.js, placed by yucca-blooms.js) instead of
 * modelled ones: a plan's entries bring their own `piece`. `maps`: the picture of their parts, { albedo, normal, orm }, each a texture or null.
 */
export function grownBlooms(spec, maps = {}) {
  const assets = { blooms: { grown: spec }, bloomTexture: maps.albedo ?? null, bloomNormal: maps.normal ?? null, bloomRoughness: maps.orm ?? null, bloomGrown: true, bloomCut: spec.cut ?? 0 };
  bloomSheetMips(maps.albedo, [maps.normal, maps.orm], assets.bloomCut, rectsIn(spec.pieces));
  assets.bloomMat = makeBloomMaterial(assets);
  return assets;
}

/** The smaller copies of such a sheet: its pictures stay apart (coverage-mips.js levelsApart), and of those with an outline of their own (flower-spikes.js) as much stays far away as close by. */
export function bloomSheetMips(albedo, companions, cut, rects) {
  if (albedo && (cut || rects?.length > 1)) applyCoverageMipSet(albedo, companions, { cutoff: cut || 0.5, rects, ...(cut ? {} : { preserveCoverage: false }) });
}

/** One material for all pieces: waxy petals, leathery pods, dry stalks, cork (glTF: roughness in green, occlusion in red; in blue,
 * where glTF keeps the metal none of them is, how much light passes: all of it through a white petal, none through a fruit). */
export function makeBloomMaterial(assets, { instanced = false } = {}) {
  const mat = new MeshSSSNodeMaterial({ map: assets.bloomTexture ?? null, normalMap: assets.bloomNormal ?? null, side: assets.bloomGrown ? DoubleSide : FrontSide, normalScale: new Vector2(1, assets.bloomNormal?.flipY === false && !assets.bloomGrown ? -1 : 1), roughnessMap: assets.bloomRoughness ?? null, roughness: assets.bloomRoughness ? 1 : 0.7, metalness: 0, color: assets.bloomTexture ? 0xffffff : 0xd8d6b0 });
  readInside(mat); // (thin gills and petals keep to their own picture)
  // no two pieces quite the same; and how much of the sky a flower sees past its neighbours (fifteen steps of it, before the point)
  const { flesh, juice } = assets.blooms?.grown ?? {}, packed = attribute('aBloom', juice ? 'vec4' : 'float'), kept = juice ? packed.x : packed, rnd = varying(fract(kept)), shade = varying(floor(kept).div(15)), away = juice ? varying(packed.yzw) : null, film = away && soaked(away); // (away: where the drop of juice stands that a place lies by, buildBlooms)
  if (assets.bloomTexture) {
    mat.colorNode = texture(assets.bloomTexture).rgb.mul(mix(vec3(1.04, 1, 0.94), vec3(0.94, 0.97, 0.98), rnd)).mul(shade.mul(0.35).add(0.65)).mul(shade.mul(2).min(1).mul(0.7).add(0.3));
  }
  if (film && mat.colorNode) mat.colorNode = mat.colorNode.mul(mix(vec3(1), vec3(...juice), film));
  if (assets.bloomRoughness && assets.bloomTexture) {
    const own = texture(assets.bloomRoughness); mat.aoNode = own.r.mul(shade.mul(0.6).add(0.4));
    const petal = texture(assets.bloomTexture).rgb.mul(own.b).mul(shade); mat.thicknessColorNode = petal;
    shineThrough(mat, { ambient: 0, distortion: 0.4, power: 3, scale: 0.12 }, null); // (petals and fruit in the round: normals of their own; the haze about the sun behind a petal)
    // (what is as smooth as water is clear juice: dark where one looks into it, but the light that has gone in comes out on its far side in its full hue)
    const rgb = texture(assets.bloomTexture).rgb, full = rgb.div(max(rgb.r, max(rgb.g, rgb.b)).max(0.002)), clear = smoothstep(0.08, 0.12, own.g).oneMinus(), into = dot(normalView, positionViewDirection).abs();
    letThrough(mat, mix(petal.mul(0.6), full.mul(full).mul(own.b).mul(shade).mul(into.mul(-0.6).add(0.9)), clear), shade); mirrorSky(mat, shade); lowSky(mat, shade); if (flesh) throughFlesh(mat, flesh); if (away) { if (!instanced) underDrops(mat, away, vec3(...juice)); mirrorGaps(mat, clear); mat.roughnessNode = mix(own.g, min(own.g, 0.28), film); }
  }
  if (assets.bloomCut && assets.bloomTexture) { mat.alphaTest = assets.bloomCut; mat.opacityNode = texture(assets.bloomTexture).a; }
  Object.defineProperty(mat.userData, 'drawn', { value: { petals: !!(assets.bloomRoughness && assets.bloomTexture), flesh: assets.blooms?.grown?.flesh } }); // (for a web page: web-glb.js)
  mat.metalnessNode = float(0);
  mat.positionNode = instanced ? instancedBarkWindPosition() : barkWindPosition();
  if (!instanced) mat.userData.groveTwin = () => makeBloomMaterial(assets, { instanced: true });
  return mat;
}

/** Where snow comes to rest on the pieces (snow.js snowSeats): a small round cap on top of each; a bare stalk and a hole hold none. */
export function bloomSnowSeats(plan, blooms) {
  const out = [], p = new Vector3();
  for (const b of plan?.values() ?? []) {
    if (b.name.startsWith('dry') || b.hole || b.piece) continue; // (nor a spire of hanging bells)
    const { height, radius, top: [x, z] } = blooms[b.name], R = radius * 0.62, many = Math.max(5, Math.min(70, Math.round(7000 * R * R)));
    for (let k = 0; k < many; k++) {
      const f = Math.sqrt((k + 0.5) / many), a = k * 2.39996;
      p.set(x + Math.cos(a) * R * f, height * (0.97 - 0.2 * f * f), z + Math.sin(a) * R * f).applyMatrix4(b.matrix); out.push(p.x, p.y, p.z);
    }
  }
  return new Float32Array(out);
}

/** Where the heads need more triangles than there is room for, those deepest in the plant are drawn a step simpler, as many as it takes. */
function fitRoom(all, shape, room, simpler) {
  const count = (g) => (g.index ?? g.attributes.position).count / 3; let sum = all.reduce((n, b) => n + count(shape(b, 0)), 0); if (sum <= room) return;
  const at = (b) => new Vector3().setFromMatrixPosition(b.matrix), mid = all.reduce((m, b) => m.add(at(b)), new Vector3()).divideScalar(all.length);
  for (const { b } of all.map((b) => ({ b, out: at(b).distanceToSquared(mid) })).sort((x, y) => x.out - y.out)) { if (sum <= room) break; sum -= count(shape(b, 0)) - count(shape(b, 1)); simpler.add(b); }
}

/** How red the flesh is where a drop of juice stands by it, as leaf-light.js soaked draws it, for the plain colours of a file. p: from the drop's middle, in its radii (0: no drop) */
const stained = (p) => { const l = p.length(), less = (from, to, v) => { const t = Math.max(0, Math.min(1, (v - from) / (to - from))); return 1 - t * t * (3 - 2 * t); }; return l ? 0.93 * less(1.08, 1.6, l) * (0.15 + 0.85 * less(-0.35, 0.6, p.y / l)) : 0; };

/** One rung of all pieces as a mesh; null if there are none (and nothing to reuse). */
export function buildBlooms(plan, blooms, material, rung = 0, reuse = null, room = Infinity) {
  const all = [...(plan?.values() ?? [])];
  if (!all.length) { if (reuse) reuse.visible = false; return reuse; }
  let verts = 0, idx = 0;
  const simpler = new Set(), pieceOf = (b) => b.piece ?? blooms[b.name], shape = (b, more = simpler.has(b) ? 1 : 0) => { const { lods } = pieceOf(b); return lods[Math.min(lods.length - 1, rung + (b.coarser ?? 0) + more)]; };
  if (room < Infinity) fitRoom(all, shape, room, simpler);
  for (const b of all) { const g = shape(b); verts += g.attributes.position.count; idx += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(verts * 3), nrm = new Float32Array(verts * 3), uvs = new Float32Array(verts * 2), wind = new Float32Array(verts), centre = new Float32Array(verts * 3), each = blooms.grown?.juice ? 4 : 1, own = new Float32Array(verts * each), index = verts > 65535 ? new Uint32Array(idx) : new Uint16Array(idx);
  const p = new Vector3(), n = new Vector3(), turn = new Quaternion(), at = new Vector3(), size = new Vector3();
  let v = 0, q = 0, grey = null; // grey: that share of light as plain vertex colours, for a file
  for (const b of all) {
    const g = shape(b), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, A = g.attributes.aShade, D = g.attributes.aDrop, base = v, sway = b.piece ? 0.12 : 0.35;
    b.matrix.decompose(at, turn, size);
    for (let i = 0; i < P.count; i++, v++) {
      const h = Math.max(0, P.getY(i)) * size.y;
      p.fromBufferAttribute(P, i).applyMatrix4(b.matrix); n.fromBufferAttribute(N, i).applyQuaternion(turn);
      pos[v * 3] = p.x; pos[v * 3 + 1] = p.y; pos[v * 3 + 2] = p.z; nrm[v * 3] = n.x; nrm[v * 3 + 1] = n.y; nrm[v * 3 + 2] = n.z;
      if (U) { uvs[v * 2] = U.getX(i); uvs[v * 2 + 1] = U.getY(i); }
      wind[v] = b.wind * (1 + sway * h * h); centre[v * 3] = b.centre.x; centre[v * 3 + 1] = b.centre.y; centre[v * 3 + 2] = b.centre.z; own[v * each] = Math.round(15 * (A ? A.getX(i) : 1)) + b.rnd * 0.999; let red = 0;
      if (D && each > 1) { red = stained(p.fromBufferAttribute(D, i).applyQuaternion(turn)); own[v * 4 + 1] = p.x; own[v * 4 + 2] = p.y; own[v * 4 + 3] = p.z; }
      if (A) { grey ??= new Uint8Array(verts * 4).fill(255); const c = Math.round(255 * (0.5 + 0.5 * A.getX(i)) * (0.3 + 0.7 * Math.min(1, 2 * A.getX(i)))); grey[v * 4] = c; grey[v * 4 + 1] = grey[v * 4 + 2] = Math.round(c * (1 - red)); }
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) index[q++] = base + g.index.getX(i); else for (let i = 0; i < P.count; i++) index[q++] = base + i;
  }
  const mesh = reuse ?? new Mesh(new BufferGeometry(), material), g = mesh.geometry;
  for (const [name, array, s] of [['position', pos, 3], ['normal', nrm, 3], ['uv', uvs, 2], ['aWind', wind, 1], ['aStemCenter', centre, 3], ['aBloom', own, each]]) g.setAttribute(name, new BufferAttribute(array, s));
  g.setIndex(new BufferAttribute(index, 1)); g.userData.exportAttributes = ['position', 'normal', 'uv'];
  if (grey) { g.setAttribute('color', new BufferAttribute(grey, 4, true)); g.userData.exportAttributes.push('color'); }
  g.computeBoundingSphere(); g.computeBoundingBox();
  Object.defineProperty(mesh.userData, 'pieces', { configurable: true, value: all.map((b) => ({ geometry: shape(b), matrix: b.matrix, wind: b.wind, climb: b.piece ? 0.12 : 0.35, rnd: b.rnd })) }); // (each kind once and where it stands, for a small file: web-glb.js)
  if (!reuse) mesh.name = 'blooms';
  mesh.visible = true; mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.snowSoft = true; mesh.userData.snowSeats = () => bloomSnowSeats(plan, blooms);
  return mesh;
}
