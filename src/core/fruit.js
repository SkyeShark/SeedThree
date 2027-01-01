// Fruit instancing: small GLB assets (Orrery/Tripo-generated, retopoed + baked)
// hung from the terminal twigs by the same branch-frame anchoring the leaf
// grammar uses. The GLB is authored "standing" (stem up, body below); its
// geometry is re-origined to the STEM TIP so an identity-rotated instance
// hangs naturally from its anchor point, and wind rides the exact
// foliage sway path (aWindVec/aAnchorPos, no flutter — fruit is heavy).

import {
  InstancedMesh, InstancedBufferAttribute, Matrix4, Quaternion, Vector2, Vector3,
  MeshStandardNodeMaterial, Box3, DoubleSide, BufferGeometry, BufferAttribute, Float32BufferAttribute,
} from 'three/webgpu';
import { foliageWindPosition, WIND_DIR } from './wind.js';

const Y = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);

// Re-origin a fruit geometry so (0,0,0) sits at the TOP-CENTRE of its bounding
// box (the stem tip). Returns the same geometry, translated in place.
export function prepareFruitGeometry(geo) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const cx = (bb.min.x + bb.max.x) / 2;
  const cz = (bb.min.z + bb.max.z) / 2;
  geo.translate(-cx, -bb.max.y, -cz);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * A light copy of a fruit for the levels farther away, so that every fruit can stay: its corners gathered in a grid, in each cell the one that stands out the farthest. The outline and the
 * skin hold; what is thinner than a cell (a stalk) goes. Some eighth of its triangles on the middle rung, 24 to 90, a dozen on the far one; a fruit that has few already is its own copy. `most`: what a phone
 * has for one of them, where that is less, or more than twice as many.
 */
const LIGHT = [null, new WeakMap(), new WeakMap()], LIGHTER = {};
export function lightFruit(geometry, rung = 1, most = Infinity) {
  if (!rung) return geometry; const count = (g) => (g.index?.count ?? g.attributes.position.count) / 3, full = count(geometry), least = rung > 1 ? 12 : Math.min(90, Math.max(24, full * 0.125)), given = most < Infinity && (most < least || most > least * 2), want = given ? [8, 12, 18, 26, 38, 56, 90, 150, 240, 380, 600].findLast((n) => n <= most) ?? 8 : least, kept = given ? (LIGHTER[want] ??= new WeakMap()) : LIGHT[rung]; if (!kept.has(geometry)) kept.set(geometry, full <= want * 1.5 ? geometry : lighter(geometry, want, given)); return kept.get(geometry);
}
/** A shape of about `want` triangles: the corners of `geometry` gathered in the grid that comes nearest to that, in each cell the one that stands out the farthest. `within`: in the finest grid that needs hardly more. */
export function lighter(geometry, want, within = false) {
  const full = (geometry.index?.count ?? geometry.attributes.position.count) / 3;
  const P = geometry.attributes.position, I = geometry.index, corner = I ? (i) => I.getX(i) : (i) => i; geometry.computeBoundingBox(); const { min, max } = geometry.boundingBox, size = Math.max(max.x - min.x, max.y - min.y, max.z - min.z), mid = min.clone().add(max).multiplyScalar(0.5);
  const gather = (cells) => {
    const step = size / cells, home = new Map(), best = new Map(), cellOf = new Int32Array(P.count), at = (v, k) => Math.floor((P.getComponent(v, k) - mid.getComponent(k)) / step + 0.5) + 64;
    for (let v = 0; v < P.count; v++) { const key = at(v, 0) + 128 * (at(v, 1) + 128 * at(v, 2)); if (!home.has(key)) home.set(key, home.size); const c = (cellOf[v] = home.get(key)), far = (P.getX(v) - mid.x) ** 2 + (P.getY(v) - mid.y) ** 2 + (P.getZ(v) - mid.z) ** 2; if (!(best.get(c)?.far >= far)) best.set(c, { v, far }); }
    const seen = new Set(), index = [];
    for (let i = 0; i < full * 3; i += 3) { const t = [0, 1, 2].map((k) => cellOf[corner(i + k)]); if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue; const key = [...t].sort((a, b) => a - b).join(); if (seen.has(key)) continue; seen.add(key); index.push(...t); }
    return { index, best };
  };
  let made = null, off = Infinity; if (within) for (let cells = 1; cells <= 48; cells *= 1.09) { const g = gather(cells), n = g.index.length / 3; if (n > 5 && (!made || n <= want * 1.15)) made = g; if (n > want * 2) break; }
  else for (let cells = 2; cells <= (want > 90 ? 48 : 14); cells += want > 90 ? 2 : 1) { const g = gather(cells), n = g.index.length / 3, much = Math.abs(Math.log(n / want)); if (n && much < off) { made = g; off = much; } if (n > want * 2) break; } // (the grid that comes nearest)
  if (!made) return geometry;
  const light = new BufferGeometry(), from = [...made.best.keys()].sort((a, b) => a - b).map((c) => made.best.get(c).v);
  for (const [name, a] of Object.entries(geometry.attributes)) { const array = new a.array.constructor(from.length * a.itemSize); from.forEach((v, i) => { for (let k = 0; k < a.itemSize; k++) array[i * a.itemSize + k] = a.array[(a.isInterleavedBufferAttribute ? a.offset + v * a.data.stride : v * a.itemSize) + k]; }); light.setAttribute(name, new BufferAttribute(array, a.itemSize, a.normalized)); }
  light.setIndex(made.index); light.computeVertexNormals(); light.computeBoundingBox(); light.computeBoundingSphere(); light.userData = { ...geometry.userData }; return light;
}

/**
 * Fruit hung at given points (a palm's date bunches at its fruit stalks' ends): one instance per
 * { pos, down (unit Vector3, the hang direction), spin (radians about it), scale, wind }. The geometry has its stalk
 * tip at the origin and its body along -Y (as buildFruits expects); wind rides the same foliage sway path.
 * Returns an InstancedMesh named 'fruit', or null when there is nothing to hang.
 */
export function hangFruit(geometry, material, hangs) {
  if (!geometry || !material || !hangs?.length) return null;
  const n = hangs.length;
  const geo = geometry.clone();
  geo.userData.shared = false;
  const mesh = new InstancedMesh(geo, material, n);
  mesh.name = 'fruit';
  const windVec = new Float32Array(n * 3), anchorPos = new Float32Array(n * 3);
  const m = new Matrix4(), q = new Quaternion(), qs = new Quaternion(), qInv = new Quaternion();
  const scl = new Vector3(), wv = new Vector3(), negY = new Vector3(0, -1, 0);
  hangs.forEach((h, i) => {
    q.setFromUnitVectors(negY, h.down).multiply(qs.setFromAxisAngle(Y, h.spin ?? 0));
    const s = h.scale ?? 1, w = h.wind ?? 0.8;
    scl.set(s, s, s);
    qInv.copy(q).invert();
    wv.copy(WIND_DIR).applyQuaternion(qInv);
    windVec[i * 3] = (wv.x / s) * w; windVec[i * 3 + 1] = (wv.y / s) * w; windVec[i * 3 + 2] = (wv.z / s) * w;
    anchorPos[i * 3] = h.pos.x; anchorPos[i * 3 + 1] = h.pos.y; anchorPos[i * 3 + 2] = h.pos.z;
    m.compose(h.pos, q, scl);
    mesh.setMatrixAt(i, m);
  });
  geo.setAttribute('aWindVec', new InstancedBufferAttribute(windVec, 3));
  geo.setAttribute('aAnchorPos', new InstancedBufferAttribute(anchorPos, 3));
  solidPerInstance(geo, anchorPos.length / 3);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Atlas fruit draws with the leaves' material and so with their pipeline, which reads aThickness once an INSTANCE. Kept per
// vertex, as its geometry is made, more fruits than vertices (95 figs of 90) made the whole frame invalid: a black page.
function solidPerInstance(geo, count) {
  if (geo.attributes.aThickness) geo.setAttribute('aThickness', new InstancedBufferAttribute(new Float32Array(count), 1));
}

// Node-material twin of the GLB's baked PBR material with the foliage base
// sway (no flutter). Built explicitly — NodeMaterial.clone() drops maps.
export function makeFruitMaterial(srcMat) {
  const normalMap = srcMat?.normalMap ?? null;
  const mat = new MeshStandardNodeMaterial({
    map: srcMat?.map ?? null,
    normalMap,
    // A glTF normal map (flipY false) on a mesh without tangents reads its green channel downward: GLTFLoader sets
    // normalScale.y = -1 on the material it builds, and the off-thread bake's copy rebuilds it from the bare texture.
    // Without it every bump was lit from the wrong side (a date bunch's packed dates went dark).
    normalScale: srcMat?.normalScale?.clone?.() ?? new Vector2(1, normalMap && normalMap.flipY === false ? -1 : 1),
    roughnessMap: srcMat?.roughnessMap ?? null,
    metalnessMap: srcMat?.metalnessMap ?? null,
    color: srcMat?.color?.clone?.() ?? 0xffffff,
    // Tripo bakes fruit skins mirror-glossy; under the app's bright sun that
    // reads as plastic. Full factor uses the baked map as authored — the map
    // itself gets a matte lift at bake time (bake_fruit.py roughness boost).
    roughness: 1.0,
    metalness: 0.0,
    side: srcMat?.side ?? DoubleSide,
  });
  mat.positionNode = foliageWindPosition(false);
  return mat;
}

const DEFAULTS = {
  perBranch: 1,     // fruits attempted per terminal twig
  chance: 0.55,     // probability each attempt actually bears a fruit
  startFrac: 0.35,  // fruit zone starts this far along the twig
  scale: 1,         // multiplier on the GLB's authored size
  scaleVar: 0.15,
  tiltVar: 12,      // random hang tilt (deg) off straight down
  maxCount: 120,    // hard cap — a big tree has thousands of twigs, not fruits
  rung: 0,          // the level it is drawn on: farther ones wear a light copy (lightFruit), so that none has to go
  outside: 0,       // 0..1: how far the fruit seeks the outside of the crown, where it shows. 0 hangs it anywhere along
                    // the fruiting twigs; above 0 the candidate places are ranked, this share by how little foliage lies
                    // between them and the outside, the rest by chance (planFruit)
  skin: null,       // [u, v]: another skin of the same fruit, so far along its picture (berries green in June, red in September)
  form: null,       // another shape of the fruit, in another month: the name of its mesh in the same file (keepFruitForms)
  sockets: null,    // spray-cluster shrubs: [u, v] points on the twigs pictured on the spray card (u across the card,
                    // v up from its base on the stem); the fruit may hang from those points on every spray (planFruit)
  // Cones and whatever else sits on a shoot instead of hanging from it like an apple (planSeats; needs `outside` above 0):
  seats: null,      // per leaf picture (foliage.pictures) its places [u, v, du, dv]: a point on the pictured wood and the way the shoot runs there
  together: [1],    // how many sit at one place: the shares of one, two, three ...
  gather: null,     // { n: [from, to], within }: so many more places bear within so many metres of one that does (a bough end full of cones, the next one bare)
  lean: [80, 110],  // degrees between the fruit and the shoot's own direction: 90 stands off sideways, more points back toward the trunk
  weight: 0.3,      // 0..1: how far its own weight turns it to the ground; 1 hangs straight down, whatever the shoot does
  high: 0,          // 0..1: the share of the rank given to the height in the crown (a Douglas fir bears in its upper half)
  forms: null,      // { name: share }: several shapes of the file mixed on one tree, by the seed (keepFruitForms)
  // (with `wood: { radius, every, share, form }` that share of them, old ones in the shape `form`, sits on the bark of wood so thick: a loblolly's empty cones)
  light: null,      // { name: its light twin }: what the many wear on the near rung, all but the `fine` best seen ones
  fine: 24,
  far: null,        // { name: its shape for the farther rungs }: those draw every fruit, as this light body, instead of a share of the near ones
};

// A file may hold the fruit in more shapes than one: its first mesh is the fruit, any other a form of it, under its own name.
const FORMS = new WeakMap();
export function keepFruitForms(geometry, scene, first) {
  const forms = {};
  scene.traverse((o) => { if (o.isMesh && o !== first) forms[o.name] = prepareFruitGeometry(o.geometry.clone().applyMatrix4(o.matrixWorld)); });
  FORMS.set(geometry, forms);
  return geometry;
}

/**
 * A species' fruit, cones or bunch of dates out of its .glb, as three's GLTFLoader reads one, for buildTree: { fruitGeo, fruitMat }, and the pictures by the
 * names the bakes know them by. A bunch keeps its own origin, the top of its rachis (`hangLength`: how far it hangs below); fruit hangs from its stalk's tip.
 */
export function fruitFromModel(species, { scene }) {
  scene.updateMatrixWorld(true); let src = null; scene.traverse((o) => { if (o.isMesh && !src) src = o; }); if (!src) return {};
  let fruitGeo = src.geometry.clone().applyMatrix4(src.matrixWorld);
  if (species.fruit?.mesh) fruitGeo = keepFruitForms(prepareFruitGeometry(fruitGeo), scene, src);
  else { fruitGeo.computeBoundingBox(); fruitGeo.computeBoundingSphere(); fruitGeo.userData.hangLength = -fruitGeo.boundingBox.min.y; }
  const { map = null, normalMap = null, roughnessMap = null } = src.material ?? {};
  return { fruitGeo, fruitMat: makeFruitMaterial(src.material), fruitTexture: map, fruitNormal: normalMap, fruitRoughness: roughnessMap };
}
const formOf = (geometry, form) => FORMS.get(geometry)?.[form] ?? geometry;

// A build's own copy of the fruit: the per-instance attributes live on it, and it wears the skin asked for (cfg.skin).
function ownGeometry(geometry, skin) {
  const geo = geometry.clone(), uv = geo.attributes.uv;
  geo.userData.shared = false;
  if (skin) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + skin[0], uv.getY(i) + skin[1]);
  return geo;
}

/**
 * Place fruit instances on terminal stems (same anchoring as buildFoliage).
 * @param {Array} terminalStems  stems with .points/.orients/.winds/.radii
 * @param {object} cfg           species.fruit config (DEFAULTS above)
 * @param {import('./rng.js').Rng} rng
 * @param {BufferGeometry} geometry  prepared (top-origined) fruit geometry
 * @param {Material} material    makeFruitMaterial result (shared per species)
 * @param {Array} [obstacles]    ALL rendered stems — fruit whose body would
 *                               overlap any branch is rejected (no clipping)
 * @param {Array} [foliage]      the level's leaf/spray meshes: with cfg.outside > 0 the fruit is planned against
 *                               them (planFruit), on the sprays' pictured twigs too when cfg.sockets is set
 */
export const hungOn = new WeakMap(); // (such a mesh -> its fruit, as planFruit's entries: core/carried.js)
export function buildFruits(terminalStems, cfg, rng, geometry, material, obstacles = null, foliage = null) {
  const c = { ...DEFAULTS, ...cfg };
  if (!terminalStems.length || c.perBranch <= 0) return null;
  if (c.seats && c.bakeCard) return null; // (a twig's picture stands on every third twig: with cones in it the whole crown would be full of them)
  geometry = formOf(geometry, c.form);
  // (Card bakes keep the plain placement: their exemplar is one straightened twig with nothing round it.)
  if (c.outside > 0 && !c.bakeCard) {
    const plan = planFruit(terminalStems, c, rng, geometry, { foliage, obstacles });
    return placeFruit(plan, geometry, material, { cards: foliage });
  }
  // Thin the per-attempt chance so the expected total respects maxCount.
  const expected = terminalStems.length * c.perBranch * c.chance;
  if (c.maxCount > 0 && expected > c.maxCount) c.chance *= c.maxCount / expected;
  const cap = terminalStems.length * c.perBranch;
  // Fruit body sphere from the prepared geometry (origin at stem tip, body
  // below): centre sits halfway down, radius covers the widest half-extent.
  const bb = geometry.boundingBox;
  const bodyDrop = -bb.min.y * 0.55;
  const bodyR = Math.max((bb.max.x - bb.min.x), (bb.max.z - bb.min.z), -bb.min.y) * 0.5;

  const geo = ownGeometry(lightFruit(geometry, c.rung, c.each), c.skin);
  const m = new Matrix4();
  const q = new Quaternion();
  const qFrame = new Quaternion();
  const qTilt = new Quaternion();
  const pos = new Vector3();
  const scl = new Vector3();
  const wv = new Vector3();
  const qInv = new Quaternion();
  const _tan = new Vector3();
  const _body = new Vector3();
  const windVec = new Float32Array(cap * 3);
  const anchorPos = new Float32Array(cap * 3);
  const mesh = new InstancedMesh(geo, material, cap);
  mesh.name = 'fruit';
  // Bodies already placed: a fruit never interpenetrates its neighbour.
  const placed = [], hung = [];
  const minGap2 = (bodyR * 1.9) ** 2;

  let idx = 0;
  for (const stem of terminalStems) {
    const pts = stem.points, oris = stem.orients;
    const segN = pts.length - 1;
    for (let i = 0; i < c.perBranch; i++) {
      if (rng.next() > c.chance) continue;
      const frac = c.startFrac + (1 - c.startFrac) * ((i + rng.next()) / c.perBranch);
      const fseg = Math.min(segN - 1, Math.floor(frac * segN));
      const ft = frac * segN - fseg;
      pos.copy(pts[fseg]).lerp(pts[fseg + 1], ft);
      // Steep wood: fruit hanging off a near-vertical run dangles alongside
      // the branch and clips straight through it — only fruiting wood that
      // presents an underside gets fruit. (Card bakes exempt: their exemplar
      // twigs are STRAIGHTENED vertical, and the whole card rotates at place
      // time anyway, so the gate would reject every baked fruit.)
      _tan.subVectors(pts[fseg + 1], pts[fseg]).normalize();
      if (!c.bakeCard && Math.abs(_tan.y) > 0.72) continue;
      qFrame.copy(oris[fseg]).slerp(oris[fseg + 1], ft);
      // drop the anchor to the twig's UNDERSIDE (full radius; tiny bite keeps
      // contact) so the stem tip meets bark instead of centreline air
      const twigR = stem.radii
        ? stem.radii[fseg] * (1 - ft) + stem.radii[fseg + 1] * ft : 0.01;
      pos.y -= twigR * 0.95;
      if (placed.some((p) => p.distanceToSquared(pos) < minGap2)) continue;
      // Anti-clip: reject anchors whose fruit BODY sphere would overlap any
      // rendered branch (obstacles = all mesh stems, their own twig excluded
      // by the fruit hanging below it).
      if (obstacles) {
        _body.copy(pos); _body.y -= bodyDrop;
        let hit = false;
        for (const ob of obstacles) {
          const opts = ob.points, orad = ob.radii;
          for (let k = 0; k < opts.length && !hit; k++) {
            const rr = (orad ? orad[k] : 0.01) + bodyR * 0.85;
            if (_body.distanceToSquared(opts[k]) < rr * rr && opts[k] !== pts[fseg]) {
              // skip the anchor's own neighbourhood (the twig it hangs from)
              if (opts[k].distanceToSquared(pos) > (twigR + bodyR) ** 2 * 0.9) hit = true;
            }
          }
          if (hit) break;
        }
        if (hit) continue;
      }
      // hang straight down with a small random tilt + free yaw. The fruit's own
      // frame is world-aligned (NOT the twig frame) — gravity owns fruit.
      const tilt = (rng.vary(0, c.tiltVar) * Math.PI) / 180, yaw = rng.range(0, Math.PI * 2);
      qTilt.setFromAxisAngle(X, tilt);
      q.setFromAxisAngle(Y, yaw).multiply(qTilt);

      const s = c.scale * (1 + rng.vary(0, c.scaleVar));
      scl.set(s, s, s);
      const windBase = stem.winds
        ? stem.winds[fseg] * (1 - ft) + stem.winds[fseg + 1] * ft : 0.8;
      qInv.copy(q).invert();
      wv.copy(WIND_DIR).applyQuaternion(qInv);
      windVec[idx * 3] = (wv.x / s) * windBase;
      windVec[idx * 3 + 1] = (wv.y / s) * windBase;
      windVec[idx * 3 + 2] = (wv.z / s) * windBase;
      anchorPos[idx * 3] = pos.x;
      anchorPos[idx * 3 + 1] = pos.y;
      anchorPos[idx * 3 + 2] = pos.z;
      m.compose(pos, q, scl);
      mesh.setMatrixAt(idx++, m);
      placed.push(pos.clone()); hung.push({ stem, frac, yaw, tilt, s });
    }
  }
  if (idx === 0) return null;
  geo.setAttribute('aWindVec', new InstancedBufferAttribute(windVec, 3));
  geo.setAttribute('aAnchorPos', new InstancedBufferAttribute(anchorPos, 3));
  solidPerInstance(geo, anchorPos.length / 3);
  mesh.count = idx;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  hungOn.set(mesh, hung);
  return mesh;
}

// ---- fruit where it shows: planned on the foliage ----------------------------
// A real crown hides most of its fruit; what an eye sees is the fruit on the outer shoots. With cfg.outside > 0 the
// candidate places are scored by how open the way out of the crown is from each, and the best are taken:
//  - on the real fruiting twigs (perBranch x 3 tries along each twig's fruit zone, hung from its underside, steep
//    runs skipped as in buildFruits);
//  - on the twigs pictured in spray cards (cfg.sockets). A shrub's sprays are pictures of its leafy shoots, their
//    bases on the real stems: those pictured shoots are the plant's outer twigs, and a berry hung from a point on one
//    hangs from that shoot, among its leaves, in the card's own plane (two sockets tried on each card).
// The score is the light reaching the fruit through the foliage, Beer-Lambert through the leaf area the cards put in
// each cell of a coarse grid, averaged over a fan of directions out from the plant's axis (side and below as much as
// above: berries hang under the leaves, and a shrub is seen from the side as much as from above).

const FAN = [];
for (const az of [-80, -40, 0, 40, 80]) for (const el of [-30, 0, 30]) FAN.push([az * Math.PI / 180, el * Math.PI / 180]);
const LIGHT_K = 0.6; // extinction per unit of card area crossed (cards are half leaf, half gaps, at every angle)

export function foliageMeshes(groups) {
  const out = [];
  for (const g of groups ?? []) g?.traverse?.((o) => { if (o.isInstancedMesh && o.count && o.name !== 'fruit') out.push(o); });
  return out;
}

// Card area per unit volume on a grid over the foliage (each card triangle spread over sub-triangle centroids).
export function foliageDensity(meshes, cells = 32) {
  if (!meshes.length) return null;
  const box = new Box3(), tb = new Box3(), m = new Matrix4();
  for (const o of meshes) {
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); box.union(tb.copy(o.geometry.boundingBox).applyMatrix4(m)); }
  }
  const size = box.getSize(new Vector3());
  const cell = Math.max(size.x, size.y, size.z, 1e-3) / cells;
  const nx = Math.ceil(size.x / cell) + 1, ny = Math.ceil(size.y / cell) + 1, nz = Math.ceil(size.z / cell) + 1;
  const grid = new Float32Array(nx * ny * nz);
  const min = box.min.clone();
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), p = new Vector3(), ab = new Vector3(), ac = new Vector3(), cr = new Vector3();
  const splat = (f1, f2, w) => {
    p.copy(a).addScaledVector(ab, f1).addScaledVector(ac, f2);
    const ix = Math.min(nx - 1, Math.max(0, Math.floor((p.x - min.x) / cell)));
    const iy = Math.min(ny - 1, Math.max(0, Math.floor((p.y - min.y) / cell)));
    const iz = Math.min(nz - 1, Math.max(0, Math.floor((p.z - min.z) / cell)));
    grid[(iz * ny + iy) * nx + ix] += w;
  };
  for (const o of meshes) {
    const pa = o.geometry.attributes.position, idx = o.geometry.index;
    const nt = (idx ? idx.count : pa.count) / 3;
    const vi = (t, k) => (idx ? idx.getX(t * 3 + k) : t * 3 + k);
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m);
      for (let t = 0; t < nt; t++) {
        a.fromBufferAttribute(pa, vi(t, 0)).applyMatrix4(m);
        b.fromBufferAttribute(pa, vi(t, 1)).applyMatrix4(m);
        c.fromBufferAttribute(pa, vi(t, 2)).applyMatrix4(m);
        ab.subVectors(b, a); ac.subVectors(c, a);
        const area = 0.5 * cr.crossVectors(ab, ac).length();
        // split into n per edge (n^2 sub-triangles, about two per cell along the longest edge): the area lands in
        // every cell the card crosses, not only at its middle
        const n = Math.min(8, Math.max(1, Math.ceil((2 * Math.max(ab.length(), ac.length(), b.distanceTo(c))) / cell)));
        const w = area / (n * n);
        for (let r = 0; r < n; r++) for (let s = 0; s < n - r; s++) {
          splat((r + 1 / 3) / n, (s + 1 / 3) / n, w);
          if (s < n - r - 1) splat((r + 2 / 3) / n, (s + 2 / 3) / n, w);
        }
      }
    }
  }
  const vol = cell ** 3;
  for (let k = 0; k < grid.length; k++) grid[k] /= vol;
  return { grid, nx, ny, nz, cell, min };
}

// Mean light reaching p from outside the crown over the fan (0 = buried, 1 = in the open).
function exposure(field, p) {
  if (!field) return 1;
  const { grid, nx, ny, nz, cell, min } = field;
  const az0 = Math.hypot(p.x, p.z) > 1e-4 ? Math.atan2(p.z, p.x) : 0;
  const step = cell * 0.5;
  let sum = 0;
  for (const [az, el] of FAN) {
    const dx = Math.cos(az0 + az) * Math.cos(el), dy = Math.sin(el), dz = Math.sin(az0 + az) * Math.cos(el);
    let tau = 0;
    for (let t = step; ; t += step) {
      const ix = Math.floor((p.x + dx * t - min.x) / cell), iy = Math.floor((p.y + dy * t - min.y) / cell), iz = Math.floor((p.z + dz * t - min.z) / cell);
      if (ix < 0 || iy < 0 || iz < 0 || ix >= nx || iy >= ny || iz >= nz) break;
      tau += grid[(iz * ny + iy) * nx + ix] * step;
    }
    sum += Math.exp(-LIGHT_K * tau);
  }
  return sum / FAN.length;
}

// A point on a stem's underside at `frac` along it, with the twig radius, wind weight and steepness there.
const _st = new Vector3();
function stemPoint(stem, frac) {
  const pts = stem.points, segN = pts.length - 1;
  const fseg = Math.min(segN - 1, Math.floor(frac * segN)), ft = frac * segN - fseg;
  const pos = pts[fseg].clone().lerp(pts[fseg + 1], ft);
  const twigR = stem.radii ? stem.radii[fseg] * (1 - ft) + stem.radii[fseg + 1] * ft : 0.01;
  pos.y -= twigR * 0.95; // the stalk tip meets the bark underneath, as in buildFruits
  return {
    pos, twigR, hub: pts[fseg],
    steep: Math.abs(_st.subVectors(pts[fseg + 1], pts[fseg]).normalize().y) > 0.72,
    windBase: stem.winds ? stem.winds[fseg] * (1 - ft) + stem.winds[fseg + 1] * ft : 0.8,
  };
}

// The point (u across, v up from the base) on plane `k` of instance `i` of a base-anchored card mesh (leaf-cards
// makeLeafGeometry: each plane's four corners in order base-left, base-right, top-right, top-left), in tree space.
const _cm = new Matrix4(), _c0 = new Vector3(), _c1 = new Vector3(), _c3 = new Vector3();
function cardPoint(mesh, i, k, u, v, out) {
  const pa = mesh.geometry.attributes.position, idx = mesh.geometry.index;
  _c0.fromBufferAttribute(pa, idx.getX(k * 6)); _c1.fromBufferAttribute(pa, idx.getX(k * 6 + 1)); _c3.fromBufferAttribute(pa, idx.getX(k * 6 + 5));
  out.copy(_c0).addScaledVector(_c1.sub(_c0), u).addScaledVector(_c3.sub(_c0), v);
  mesh.getMatrixAt(i, _cm);
  return out.applyMatrix4(_cm);
}
const cardAnchor = (mesh, i, out) => {
  const a = mesh.geometry.attributes.aAnchorPos;
  if (a) return out.set(a.getX(i), a.getY(i), a.getZ(i));
  mesh.getMatrixAt(i, _cm); return out.setFromMatrixPosition(_cm);
};

/**
 * Rank the places a species' fruit could hang and keep the best (cfg.outside: the share of the rank given to how
 * open the place is; see the notes above). Returns a plan: entries in rank order, each a stem point { stem, frac } or a
 * card socket { card: { r, i, k, u, v, n } } with its hang (yaw, tilt, scale). placeFruit draws it on any rung.
 * @param {Array} stems   the fruiting twigs
 * @param {object} o      { foliage: [groups] the leaves/sprays to rank against (and carry sockets), obstacles: stems
 *                        a fruit body must not overlap, floor: the ground's height in tree space }
 */
export function planFruit(stems, cfg, rng, geometry, { foliage = null, obstacles = null, floor = -Infinity } = {}) {
  const c = { ...DEFAULTS, ...cfg };
  if (c.seats) return planSeats(c, rng, geometry, { foliage, obstacles, floor, bark: c.wood ? stems : [] });
  geometry = formOf(geometry, c.form);
  const bb = geometry.boundingBox;
  const sc = c.scale;
  const bodyDrop = -bb.min.y * 0.55 * sc;
  const bodyR = Math.max((bb.max.x - bb.min.x), (bb.max.z - bb.min.z), -bb.min.y) * 0.5 * sc;
  const cards = foliageMeshes(foliage);
  const field = foliageDensity(cards);
  const cands = [];
  const tries = Math.max(1, Math.round(c.perBranch * 3));
  for (const stem of stems) {
    if (stem.points.length < 2) continue;
    for (let i = 0; i < tries; i++) {
      if (rng.next() > c.chance) continue;
      const frac = c.startFrac + (1 - c.startFrac) * ((i + rng.next()) / tries);
      const at = stemPoint(stem, frac);
      if (at.steep) continue; // it would hang alongside its own twig, through it
      cands.push({ stem, frac, pos: at.pos, twigR: at.twigR, hub: at.hub });
    }
  }
  if (c.sockets?.length) {
    cards.forEach((mesh, r) => {
      const planes = mesh.geometry.index ? mesh.geometry.index.count / 6 : 0;
      if (!(planes >= 1)) return;
      for (let i = 0; i < mesh.count; i++) for (let t = 0; t < 2; t++) {
        const [u, v] = c.sockets[Math.floor(rng.next() * c.sockets.length) % c.sockets.length];
        const k = Math.floor(rng.next() * planes) % planes;
        cands.push({ card: { r, i, k, u, v, n: mesh.count }, pos: cardPoint(mesh, i, k, u, v, new Vector3()) });
      }
    });
  }
  // A big crown offers thousands of places for a hundred or so fruit: a random dozen per fruit wanted is plenty to
  // rank, and keeps the ranking cheap on every rebuild.
  const pool = Math.max(1, c.maxCount) * 12;
  if (cands.length > pool) {
    for (let k = 0; k < pool; k++) { const j = k + Math.floor(rng.next() * (cands.length - k)); [cands[k], cands[j]] = [cands[j], cands[k]]; }
    cands.length = pool;
  }
  const body = new Vector3();
  for (const cd of cands) {
    body.copy(cd.pos); body.y -= bodyDrop;
    cd.score = c.outside * exposure(field, body) + (1 - c.outside) * rng.next();
  }
  cands.sort((a, b) => b.score - a.score);
  const entries = [];
  const minGap2 = (bodyR * 1.9) ** 2;
  const hang = -bb.min.y * sc * (1 + c.scaleVar);
  for (const cd of cands) {
    if (entries.length >= c.maxCount) break;
    if (cd.pos.y - hang < floor) continue; // a low spray's fruit would hang in the ground
    if (entries.some((e) => e.pos.distanceToSquared(cd.pos) < minGap2)) continue;
    if (obstacles) {
      body.copy(cd.pos); body.y -= bodyDrop;
      let hit = false;
      for (const ob of obstacles) {
        const opts = ob.points, orad = ob.radii;
        for (let k = 0; k < opts.length && !hit; k++) {
          const rr = (orad ? orad[k] : 0.01) + bodyR * 0.85;
          if (body.distanceToSquared(opts[k]) >= rr * rr || opts[k] === cd.hub) continue;
          // a stem point's own twig is the one it hangs from; a pictured twig's fruit has no wood of its own
          if (!cd.stem || opts[k].distanceToSquared(cd.pos) > (cd.twigR + bodyR) ** 2 * 0.9) hit = true;
        }
        if (hit) break;
      }
      if (hit) continue;
    }
    entries.push({
      ...cd, yaw: rng.range(0, Math.PI * 2), tilt: (rng.vary(0, c.tiltVar) * Math.PI) / 180, s: sc * (1 + rng.vary(0, c.scaleVar)),
    });
  }
  return { entries, skin: c.skin, form: c.form };
}

// ---- fruit that sits on the shoots: cones ------------------------------------
// The leaves of a pine are pictures of whole bough ends, so the shoots a cone grows on are pictured ones: cfg.seats says for every picture where on
// its wood a cone can sit (the ring below a year's shoot) and which way the shoot runs there. Places are drawn from all cards of the near rung, ranked by
// how well they are seen from outside, how high, and by chance; at each one, two or three stand off the shoot to its open side, leaned back or hanging as the species has
// them, clear of the wood and of one another. A cone keeps its place, turn and size on every rung and sways with the card it sits on.
const _p = new Vector3(), _t = new Vector3(), _n = new Vector3(), _b = new Vector3(), _e = new Vector3(), _sp = new Quaternion(), NEG_Y = new Vector3(0, -1, 0);

// the nearest two stretches a0-a1 and b0-b1 come to one another
const _u = new Vector3(), _v = new Vector3(), _w = new Vector3();
function apart(a0, a1, b0, b1) {
  _u.subVectors(a1, a0); _v.subVectors(b1, b0); _w.subVectors(a0, b0);
  const a = _u.dot(_u), b = _u.dot(_v), c = _v.dot(_v), d = _u.dot(_w), e = _v.dot(_w), D = a * c - b * b, clamp = (x) => Math.min(1, Math.max(0, x));
  let s = D > 1e-12 ? clamp((b * e - c * d) / D) : 0; const t = c > 1e-12 ? clamp((b * s + e) / c) : 0; s = a > 1e-12 ? clamp((b * t - d) / a) : 0;
  return _w.addScaledVector(_u, s).addScaledVector(_v, -t).length();
}

/**
 * What stands round a point in the crown. `open(point, every)`, 0..1: how well it can be seen from outside, by twelve looks or, `every` 3, by four of them: the leaf cards
 * between it and somebody on the ground or level with it, on that side of the trunk, over the two and a half metres that matter; each hides `HIDES` of
 * what lies behind it. `lone(point, face)`: a card seen on its edge fades away, and what sits on it would hang in the air, if from there nothing else stood
 * before or behind it. Of a crown of many thousand cards every few are asked, and count for the others.
 */
const LOOKS = [], HIDES = 0.3, FAR = 2.5;
for (const az of [-70, -25, 25, 70]) for (const el of [-42, -14, 12]) LOOKS.push([az * Math.PI / 180, el * Math.PI / 180]);
function sightOf(cards) {
  const all = cards.reduce((n, o) => n + o.count, 0), step = Math.max(1, Math.ceil(all / 6000)), room = 0.5, cells = new Map(), key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
  const Q = new Float32Array((Math.ceil(all / step) + cards.length) * 12); let count = 0, turn = 0;
  for (const o of cards) {
    const M = o.instanceMatrix.array;
    for (let i = turn; i < o.count; i += step) {
      // a card: its foot, the way it faces, across it and along it, both over their length squared (so that a dot product gives the place on it)
      const e = i * 16, q = count * 12, z = 1 / (Math.hypot(M[e + 8], M[e + 9], M[e + 10]) || 1), xx = 1 / (M[e] ** 2 + M[e + 1] ** 2 + M[e + 2] ** 2 || 1), yy = 1 / (M[e + 4] ** 2 + M[e + 5] ** 2 + M[e + 6] ** 2 || 1), lo = [0, 0, 0], hi = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const foot = M[e + 12 + k], along = M[e + 4 + k], half = Math.abs(M[e + k]) / 2; Q[q + k] = foot; Q[q + 3 + k] = M[e + 8 + k] * z; Q[q + 6 + k] = M[e + k] * xx; Q[q + 9 + k] = along * yy;
        lo[k] = Math.floor((foot + Math.min(0, along) - half) / room); hi[k] = Math.floor((foot + Math.max(0, along) + half) / room);
      }
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let w = lo[2]; w <= hi[2]; w++) { const k = key(x, y, w), list = cells.get(k); if (list) list.push(count); else cells.set(k, [count]); }
      count++;
    }
    turn = (turn + step - (o.count % step)) % step;
  }
  const asked = new Int32Array(count); let ask = 0;
  const met = (p, dx, dy, dz, reach) => { // how many cards stand along this way
    let hits = 0, last = null; ask++;
    for (let t = 0; t < reach && hits * step < 9; t += room * 0.5) {
      const list = cells.get(key(Math.floor((p.x + dx * t) / room), Math.floor((p.y + dy * t) / room), Math.floor((p.z + dz * t) / room))); if (!list || list === last) continue; last = list;
      for (let n = 0; n < list.length; n++) {
        const id = list[n]; if (asked[id] === ask) continue; asked[id] = ask;
        const q = id * 12, down = dx * Q[q + 3] + dy * Q[q + 4] + dz * Q[q + 5]; if (Math.abs(down) < 0.12) continue; // (seen on its edge a card is nothing)
        const x = p.x - Q[q], y = p.y - Q[q + 1], z = p.z - Q[q + 2], far = -(x * Q[q + 3] + y * Q[q + 4] + z * Q[q + 5]) / down; if (far < 0.02 || far > reach) continue;
        const hx = x + dx * far, hy = y + dy * far, hz = z + dz * far; if (Math.abs(hx * Q[q + 6] + hy * Q[q + 7] + hz * Q[q + 8]) > 0.4) continue;
        const v = hx * Q[q + 9] + hy * Q[q + 10] + hz * Q[q + 11]; if (v > 0.15 && v < 0.92) hits++;
      }
    }
    return hits * step;
  };
  return {
    open(p, every = 1) {
      const az0 = Math.hypot(p.x, p.z) > 1e-4 ? Math.atan2(p.z, p.x) : 0; let sum = 0, looks = 0;
      for (let k = every >> 1; k < LOOKS.length; k += every, looks++) { const [az, el] = LOOKS[k]; sum += (1 - HIDES) ** met(p, Math.cos(az0 + az) * Math.cos(el), Math.sin(el), Math.sin(az0 + az) * Math.cos(el), FAR); }
      return sum / looks;
    },
    lone(p, face) {
      const flat = Math.hypot(face.x, face.z) || 1, hx = face.z / flat, hz = -face.x / flat, ux = -face.y * hz, uy = face.x * hz - face.z * hx, uz = face.y * hx; // the card's level line, and the one across it
      const bare = [-1.1, -0.5, 0.05, 0.6, 1.2].filter((a) => { const c = Math.cos(a), s = Math.sin(a), dx = hx * c + ux * s, dy = uy * s, dz = hz * c + uz * s; return met(p, dx, dy, dz, 1.2) + met(p, -dx, -dy, -dz, 1.2) < 1; }).length;
      return bare >= (step > 1 ? 3 : 1); // (of a thinned crown two lines of five may miss what is there)
    },
  };
}

function planSeats(c, rng, geometry, { foliage, obstacles, floor, bark = [] }) {
  const cards = foliageMeshes(foliage), all = cards.reduce((n, o) => n + o.count, 0), names = Object.keys(c.forms ?? { [c.form ?? '']: 1 }), shares = names.map((k) => c.forms?.[k] ?? 1), sum = shares.reduce((a, b) => a + b, 0);
  const size = names.map((k) => { const { min, max } = formOf(geometry, k).boundingBox; return { long: -min.y, wide: Math.max(max.x - min.x, max.z - min.z) / 2 }; }), plan = { seated: true, entries: [], names, light: c.light, fine: c.fine, far: c.far, skin: c.skin };
  if (!all || !(c.maxCount > 0)) return plan;
  const sight = sightOf(cards), cands = [], pool = Math.min(all * 2, Math.max(1600, c.maxCount * 16)), drawn = new Set();
  const seatsOf = (r, i) => { const { picture } = cards[r].geometry.userData; return c.seats[picture ? picture[i] : r % c.seats.length] ?? []; };
  const place = (mesh, i, [u, v, du, dv]) => { // a seat as it lies in the tree
    const pos = cardPoint(mesh, i, 0, u, v, new Vector3()), along = cardPoint(mesh, i, 0, u + du, v + dv, new Vector3()).sub(pos).normalize(), face = new Vector3().setFromMatrixColumn(_cm, 2).normalize();
    return { pos, along, face, anchor: cardAnchor(mesh, i, new Vector3()), wind: mesh.geometry.userData.windWeights?.[i] ?? 0.8, open: 0, leaf: i };
  };
  const around = (cd) => { // other places on the same bough end
    const out = [], n = Math.round(rng.range(...c.gather.n)), reach = (c.gather.within + 0.8) ** 2, from = Math.floor(rng.next() * all);
    for (let k = 0; k < all && out.length < n; k++) {
      let i = (from + k * 7919) % all, r = 0; while (i >= cards[r].count) i -= cards[r++].count;
      const M = cards[r].instanceMatrix.array, e = i * 16 + 12; if ((M[e] - cd.pos.x) ** 2 + (M[e + 1] - cd.pos.y) ** 2 + (M[e + 2] - cd.pos.z) ** 2 > reach) continue;
      const own = seatsOf(r, i); if (!own.length) continue;
      const it = place(cards[r], i, own[Math.floor(rng.next() * own.length)]); if (it.pos.distanceTo(cd.pos) < c.gather.within) out.push(it);
    }
    return out;
  };
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < pool; k++) {
    let i = Math.floor(rng.next() * all), r = 0; const lot = rng.next(); while (i >= cards[r].count) i -= cards[r++].count;
    const mesh = cards[r], own = seatsOf(r, i), j = Math.floor(lot * own.length), key = `${r}:${i}:${j}`;
    if (!own.length || drawn.has(key)) continue;
    drawn.add(key);
    const cd = place(mesh, i, own[j]); cd.lot = rng.next(); lo = Math.min(lo, cd.pos.y); hi = Math.max(hi, cd.pos.y); cands.push(cd);
  }
  const up = (cd) => (cd.pos.y - lo) / Math.max(1e-6, hi - lo);
  // (one quick look round for all of them, a thorough one for the better part)
  if (c.outside > 0) { for (const cd of cands) cd.score = c.outside * sight.open(cd.pos, 3) + c.high * up(cd); cands.sort((a, b) => b.score - a.score || a.lot - b.lot); cands.length = Math.min(cands.length, Math.max(300, c.maxCount * 5)); for (const cd of cands) cd.open = sight.open(cd.pos); }
  const chance = Math.max(0, 1 - c.outside - c.high); for (const cd of cands) cd.score = c.outside * cd.open + c.high * up(cd) + chance * cd.lot;
  cands.sort((a, b) => b.score - a.score);
  // places on the bark, the best seen first; they get their share of the number as it grows
  const share = bark.length ? c.wood.share ?? 0.3 : 0, old = Math.max(0, names.indexOf(c.wood?.form ?? names[0])), limbs = [];
  for (let k = 0; k < Math.min(600, bark.length * 2) && share > 0; k++) {
    const s = bark[Math.floor(rng.next() * bark.length)], along = new Vector3().subVectors(s.points[1], s.points[0]).normalize(), pos = s.points[0].clone();
    limbs.push({ pos, along, face: new Vector3(0, -1, 0).addScaledVector(along, along.y).normalize(), anchor: pos, wind: s.winds[0], radius: s.radii[0], of: s.of, score: sight.open(pos, 3) + 0.3 * rng.next() });
  }
  limbs.sort((a, b) => b.score - a.score);
  const wood = (obstacles ?? []).map((o) => { const m = o.points[Math.floor(o.points.length / 2)]; return { o, m, far: Math.max(...o.points.map((p) => p.distanceTo(m))) + Math.max(...(o.radii ?? [0.01])) }; });
  const many = c.together.reduce((a, b) => a + b, 0), D = Math.PI / 180;
  const bear = (cd) => { // cones at this place, if it can hold any
    const had = plan.entries.length; if (had >= c.maxCount || (!cd.of && sight.lone(cd.pos, cd.face))) return false;
    let n = 1, lot = rng.next() * many; while (n < c.together.length && (lot -= c.together[n - 1]) >= 0) n++;
    _b.crossVectors(cd.along, cd.face).normalize();
    let first = 0, best = -1; // on which side of the shoot is it best seen?
    for (let k = 0, a = rng.range(0, Math.PI * 2); k < 3; k++, a += (Math.PI * 2) / 3) { const open = sight.open(_p.copy(cd.pos).addScaledVector(cd.face, Math.cos(a) * 0.06).addScaledVector(_b, Math.sin(a) * 0.06)); if (open > best) { best = open; first = a; } }
    for (let k = 0; k < n && plan.entries.length < c.maxCount; k++) for (let tries = 0; tries < 5; tries++) {
      let f = 0, pick = rng.next() * sum; while (f < names.length - 1 && (pick -= shares[f]) >= 0) f++;
      if (cd.of) f = old;
      const s = c.scale * (1 + rng.vary(0, c.scaleVar)), long = size[f].long * s, wide = size[f].wide * s, th = rng.range(c.lean[0], c.lean[1]) * D, az = first + ((k + tries * 0.37) * Math.PI * 2) / Math.max(2, n) + rng.vary(0, 0.35);
      // off the shoot, and rather out of the card than along it, so that its flat picture does not run through the cone
      _n.copy(cd.face).multiplyScalar(Math.cos(az) * 1.6).addScaledVector(_b, Math.sin(az)).normalize();
      const dir = new Vector3().copy(cd.along).multiplyScalar(Math.cos(th)).addScaledVector(_n, Math.sin(th));
      dir.multiplyScalar(1 - c.weight).addScaledVector(NEG_Y, c.weight * 1.2); if (dir.lengthSq() < 1e-6) continue; dir.normalize();
      if (c.tiltVar) dir.add(_t.set(rng.vary(0, 1), rng.vary(0, 1), rng.vary(0, 1)).multiplyScalar(Math.sin(c.tiltVar * D))).normalize();
      const pos = cd.of ? cd.pos.clone().addScaledVector(_t.copy(_n).addScaledVector(cd.along, -_n.dot(cd.along)).normalize(), cd.radius * 0.94) : cd.pos, tip = pos.clone().addScaledVector(dir, long), from = _p.copy(pos).addScaledVector(dir, Math.min(0.3 * long, wide)).clone(), mid = _e.copy(from).lerp(tip, 0.5).clone();
      if (Math.min(tip.y, pos.y) - wide < floor) continue;
      if (plan.entries.some((e) => e.mid.distanceTo(mid) < long + e.long && apart(from, tip, e.from, e.tip) < (wide + e.wide) * 0.68)) continue; // (at one ring they press against each other)
      if (wood.some(({ o, m, far }) => o !== cd.of && m.distanceTo(mid) < far + long && o.points.some((p, i) => i && apart(from, tip, o.points[i - 1], p) < wide * 0.9 + (o.radii ? Math.max(o.radii[i - 1], o.radii[i]) : 0.01)))) continue;
      const q = new Quaternion().setFromUnitVectors(NEG_Y, dir).multiply(_sp.setFromAxisAngle(Y, rng.range(0, Math.PI * 2)));
      plan.entries.push({ pos, q, s, form: f, anchor: cd.anchor, wind: cd.wind, from, tip, mid, long, wide, leaf: cd.leaf, of: cd.of }); break;
    }
    return plan.entries.length > had;
  };
  let barked = 0;
  for (const cd of cands) {
    if (plan.entries.length >= c.maxCount) break;
    while (limbs.length && barked < share * (plan.entries.length + 1)) { const had = plan.entries.length; bear(limbs.shift()); barked += plan.entries.length - had; if (plan.entries.length >= c.maxCount) break; }
    if (bear(cd) && c.gather) around(cd).forEach(bear);
  }
  return plan;
}

// One instanced mesh for every form, the largest pile first and the others its children, so that whoever adds, walks over or exports a level finds them all.
function placeSeated(plan, geometry, material, near, rung = 0, each = Infinity) {
  const piles = new Map();
  plan.entries.forEach((e, i) => { // (they stand in the order of their rank, the best seen first)
    const own = plan.names[e.form], name = !near ? plan.far[own] ?? plan.far['*'] ?? own : i < plan.fine ? own : plan.light?.[own] ?? own, pile = piles.get(name);
    if (pile) pile.push(e); else piles.set(name, [e]);
  });
  const m = new Matrix4(), scl = new Vector3(), wv = new Vector3(), qInv = new Quaternion(), meshes = [...piles].sort((a, b) => b[1].length - a[1].length).map(([name, list]) => {
    const n = list.length, geo = ownGeometry(lightFruit(formOf(geometry, name), plan.far && each === Infinity ? 0 : rung, each), plan.skin), windVec = new Float32Array(n * 3), anchorPos = new Float32Array(n * 3), mesh = new InstancedMesh(geo, material, n);
    list.forEach((e, i) => {
      wv.copy(WIND_DIR).applyQuaternion(qInv.copy(e.q).invert()).multiplyScalar(e.wind / e.s).toArray(windVec, i * 3); e.anchor.toArray(anchorPos, i * 3);
      mesh.setMatrixAt(i, m.compose(e.pos, e.q, scl.setScalar(e.s)));
    });
    geo.setAttribute('aWindVec', new InstancedBufferAttribute(windVec, 3)); geo.setAttribute('aAnchorPos', new InstancedBufferAttribute(anchorPos, 3)); solidPerInstance(geo, n);
    mesh.name = 'fruit'; mesh.userData.form = name; mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  });
  const [head, ...rest] = meshes; if (rest.length) head.add(...rest);
  return head;
}

/** Triangles and pieces of a fruit mesh with all its forms (buildFruits, placeFruit). */
export function countFruit(fruit) {
  let triangles = 0, count = 0;
  fruit?.traverse((o) => { if (o.name === 'fruit') { count += o.count; triangles += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * o.count; } });
  return { triangles, count };
}

/**
 * Draw a plan (planFruit) on one rung. keep < 1 takes that share of it from the top of the rank, so a farther rung
 * shows the most exposed fruit exactly where the nearer one hangs it. `cards` = this rung's own spray groups: a socket
 * fruit rides its card there (the same card by index, or the nearest like it when the rung thinned its sprays) and is
 * dropped with it; `stemView` maps a twig to the stem view this rung meshes; `stems` = the twigs this rung keeps; `room` = so many triangles for all of it.
 */
export function placeFruit(plan, geometry, material, { keep = 1, cards = null, stemView = null, stems = null, rung = 0, room = Infinity } = {}) {
  if (!plan?.entries.length) return null; const each = room / plan.entries.length; if (each < 8) keep = Math.min(keep, each / 8);
  if (plan.seated) return placeSeated(plan.far || keep >= 1 ? plan : { ...plan, entries: plan.entries.slice(0, Math.max(1, Math.round(plan.entries.length * keep))) }, geometry, material, !rung || !plan.far, rung, each);
  const want = keep >= 1 ? plan.entries.length : Math.max(1, Math.round(plan.entries.length * keep));
  const meshes = foliageMeshes(cards);
  const allowed = stems ? new Set(stems) : null;
  const geo = ownGeometry(lightFruit(formOf(geometry, plan.form), rung, each), plan.skin);
  const windVec = new Float32Array(want * 3), anchorPos = new Float32Array(want * 3);
  const mesh = new InstancedMesh(geo, material, want);
  mesh.name = 'fruit';
  const m = new Matrix4(), q = new Quaternion(), qTilt = new Quaternion(), qInv = new Quaternion();
  const pos = new Vector3(), anchor = new Vector3(), scl = new Vector3(), wv = new Vector3();
  let idx = 0;
  for (const e of plan.entries) {
    if (idx >= want) break;
    let windBase;
    if (e.card) {
      const cm = meshes[e.card.r];
      if (!cm) continue;
      const j = cm.count === e.card.n ? e.card.i : matchCard(cm, e);
      if (j < 0) continue;
      cardPoint(cm, j, e.card.k, e.card.u, e.card.v, pos);
      cardAnchor(cm, j, anchor); // the card's own base: the fruit sways exactly as the spray it hangs on
      windBase = cm.geometry.userData.windWeights?.[j] ?? 0.8;
    } else {
      if (allowed && !allowed.has(e.stem)) continue;
      const at = stemPoint(stemView ? stemView(e.stem) : e.stem, e.frac);
      pos.copy(at.pos); anchor.copy(at.pos);
      windBase = at.windBase;
    }
    qTilt.setFromAxisAngle(X, e.tilt);
    q.setFromAxisAngle(Y, e.yaw).multiply(qTilt);
    scl.set(e.s, e.s, e.s);
    qInv.copy(q).invert();
    wv.copy(WIND_DIR).applyQuaternion(qInv);
    windVec[idx * 3] = (wv.x / e.s) * windBase; windVec[idx * 3 + 1] = (wv.y / e.s) * windBase; windVec[idx * 3 + 2] = (wv.z / e.s) * windBase;
    anchorPos[idx * 3] = anchor.x; anchorPos[idx * 3 + 1] = anchor.y; anchorPos[idx * 3 + 2] = anchor.z;
    m.compose(pos, q, scl);
    mesh.setMatrixAt(idx++, m);
  }
  if (idx === 0) { geo.dispose(); return null; }
  geo.setAttribute('aWindVec', new InstancedBufferAttribute(windVec, 3));
  geo.setAttribute('aAnchorPos', new InstancedBufferAttribute(anchorPos, 3));
  solidPerInstance(geo, anchorPos.length / 3);
  mesh.count = idx;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// A rung that thinned its sprays keeps a subset of the nearest rung's cards, each where it was give or take the
// rung's simpler stem: the planned card's twin is the one whose base sits closest to where the socket's card stood.
const _ma = new Vector3(), _mb = new Vector3();
function matchCard(mesh, e) {
  let best = -1, bestD = Infinity;
  for (let j = 0; j < mesh.count; j++) {
    const d = cardPoint(mesh, j, e.card.k, e.card.u, e.card.v, _ma).distanceToSquared(e.pos);
    if (d < bestD) { bestD = d; best = j; }
  }
  // the same card moves by millimetres between rungs; another card's socket lies centimetres away
  return bestD < (0.15 * cardSize(mesh, best, _mb)) ** 2 ? best : -1;
}
function cardSize(mesh, j, tmp) {
  if (j < 0) return 0;
  mesh.getMatrixAt(j, _cm);
  return tmp.setFromMatrixScale(_cm).y;
}

// ---- atlas fruit: procedural, leaf-slot geometry ---------------------------
// An alternative to orchard GLB fruit (which carries its own material) for
// species that keep fruit on the leaf texture: a small lathe mesh UV-mapped
// into regions of the species' LEAF ATLAS (a seamless skin swatch wrapped once
// around, a darker swatch copy for the calyx/neck), rendered with the leaf
// material itself, so the tree keeps two materials (bark + leaves). It carries a per-vertex
// aThickness of 0: the leaf material (cfg.atlasFruit) reads that as "solid" →
// true geometric normals, no SSS glow, no flutter. See docs/foliage-materials.md.
//
// cfg: { shape: 'pomegranate' | 'fig', radius (m), segments, atlas: { skin, calyx|neck } }
// The geometry is authored stem-up and re-origined to the stem tip
// (prepareFruitGeometry), exactly like a GLB fruit, so buildFruits hangs it.

// profile: [[y, r, rectKey], …] top (stem) → bottom; y down is negative.
function latheParts(profile, segs, atlas, pos, nrm, uvs, idx) {
  // Arc length along the profile per part → v, so the swatch isn't smeared.
  const rings = [];
  for (let i = 0; i < profile.length; i++) {
    const [y, r, key] = profile[i];
    // Duplicate a ring where the rect changes (hard UV seam between parts).
    if (i > 0 && profile[i - 1][2] !== key) rings.push({ y, r, key: profile[i - 1][2] });
    rings.push({ y, r, key });
  }
  // per-part v extents
  const parts = new Map();
  for (let i = 0; i < rings.length; i++) {
    const k = rings[i].key;
    const prev = i > 0 && rings[i - 1].key === k ? rings[i - 1] : null;
    const e = parts.get(k) ?? { len: 0 };
    rings[i].s = e.len + (prev ? Math.hypot(rings[i].y - prev.y, rings[i].r - prev.r) : 0);
    e.len = rings[i].s;
    parts.set(k, e);
  }
  const base = pos.length / 3;
  for (let i = 0; i < rings.length; i++) {
    const { y, r, key, s } = rings[i];
    const [u0, v0, u1, v1] = atlas[key];
    const len = parts.get(key).len || 1;
    // profile normal from neighbouring rings (same part)
    const a = rings[Math.max(0, i - 1)], b = rings[Math.min(rings.length - 1, i + 1)];
    // perpendicular to the profile tangent (dr, dy): (-dy, dr) in (r, y), flipped outward below
    let nr = -(b.y - a.y), ny = (b.r - a.r);
    const nl = Math.hypot(nr, ny) || 1; nr /= nl; ny /= nl;
    if (nr < 0) { nr = -nr; ny = -ny; }
    for (let j = 0; j <= segs; j++) {
      const t = (j / segs) * Math.PI * 2;
      const c = Math.cos(t), sn = Math.sin(t);
      pos.push(r * c, y, r * sn);
      nrm.push(nr * c, ny, nr * sn);
      uvs.push(u0 + (j / segs) * (u1 - u0), v1 - (s / len) * (v1 - v0));
    }
  }
  const row = segs + 1;
  for (let i = 0; i < rings.length - 1; i++) {
    if (rings[i].key !== rings[i + 1].key) continue; // seam duplicate: no strip
    for (let j = 0; j < segs; j++) {
      const a = base + i * row + j, b = a + row;
      // skip degenerate strips at a closed pole
      if (rings[i].r > 1e-5) idx.push(a, a + 1, b);
      if (rings[i + 1].r > 1e-5) idx.push(a + 1, b + 1, b);
    }
  }
}

// Far-rung twin (LOD1/LOD2): fewer sides and rings, no stalk/neck tube.
export function makeAtlasFruitGeometryLow(cfg) {
  return makeAtlasFruitGeometry({ ...cfg, segments: 6, rings: 4, lowPoly: true });
}

export function makeAtlasFruitGeometry(cfg) {
  const R = cfg.radius ?? 0.045;
  const segs = cfg.segments ?? 10;
  const atlas = cfg.atlas;
  const pos = [], nrm = [], uvs = [], idx = [];
  if (cfg.shape === 'fig') {
    // Pear/teardrop: narrow green neck at the stem, bulbous body, flattened
    // bottom (ostiole). Length ≈ 2.4 R.
    const H = 2.4 * R;
    // (seven rings: the outline of a fig a few centimetres long, ~105 triangles, so a tree can carry a crop of them)
    const prof = [
      [0, 0.12, 'neck'], [-0.16, 0.34, 'neck'], [-0.3, 0.6, 'skin'],
      [-0.5, 0.92, 'skin'], [-0.72, 1.0, 'skin'], [-0.92, 0.72, 'skin'], [-1.0, 0.0, 'skin'],
    ].map(([y, r, k]) => [y * H, r * R, k]);
    latheParts(prof, segs, atlas, pos, nrm, uvs, idx);
    // short stalk on top (neck swatch; hero only)
    if (!cfg.lowPoly) latheParts([[0.012, 0.0, 'neck'], [0.012, 0.1 * R, 'neck'], [0, 0.12 * R, 'neck']], 5, atlas, pos, nrm, uvs, idx);
  } else {
    // Pomegranate: slightly oblate globe + a crown-like calyx at the blossom
    // end (bottom): a short neck flaring into 6 pointed sepal teeth.
    const prof = [];
    const rings = cfg.rings ?? 7;
    for (let i = 0; i <= rings; i++) {
      const th = (i / rings) * Math.PI; // 0 top → π bottom
      prof.push([-(1 - Math.cos(th)) * R * 0.93, Math.sin(th) * R, 'skin']);
    }
    // stem stub at the top (hero only)
    if (!cfg.lowPoly) latheParts([[0.01, 0.0, 'calyx'], [0.01, 0.07 * R, 'calyx'], [0, 0.09 * R, 'calyx']], 5, atlas, pos, nrm, uvs, idx);
    latheParts(prof, segs, atlas, pos, nrm, uvs, idx);
    const yb = -1.86 * R; // bottom pole
    // The crown is small beside the fruit: about a third of its width across the teeth, standing out 15-20 % of its
    // height (to yb - 0.34 R). Calyx neck (open tube) below the globe (hero only).
    if (!cfg.lowPoly) latheParts([[yb + 0.1 * R, 0.24 * R, 'calyx'], [yb - 0.1 * R, 0.19 * R, 'calyx'], [yb - 0.18 * R, 0.23 * R, 'calyx']], 6, atlas, pos, nrm, uvs, idx);
    // sepal teeth: 6 flared triangles (two-sided by the DoubleSide material); without the neck they start on the
    // globe and reach the same tips
    const [u0, v0, u1, v1] = atlas.calyx;
    const teeth = 6;
    for (let t = 0; t < teeth; t++) {
      const a0 = ((t - 0.4) / teeth) * Math.PI * 2, a1 = ((t + 0.4) / teeth) * Math.PI * 2, am = (t / teeth) * Math.PI * 2;
      const b = pos.length / 3;
      const yr = cfg.lowPoly ? yb + 0.02 * R : yb - 0.18 * R, rr = cfg.lowPoly ? 0.21 * R : 0.23 * R;
      pos.push(rr * Math.cos(a0), yr, rr * Math.sin(a0), rr * Math.cos(a1), yr, rr * Math.sin(a1),
        0.32 * R * Math.cos(am), yb - 0.34 * R, 0.32 * R * Math.sin(am));
      for (let k = 0; k < 3; k++) nrm.push(Math.cos(am) * 0.6, -0.8, Math.sin(am) * 0.6);
      uvs.push(u0, v0, u1, v0, (u0 + u1) / 2, v1);
      idx.push(b, b + 1, b + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  g.setAttribute('aThickness', new Float32BufferAttribute(new Float32Array(pos.length / 3), 1));
  g.setIndex(idx);
  return prepareFruitGeometry(g);
}
