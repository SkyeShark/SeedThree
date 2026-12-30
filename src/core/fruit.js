// Fruit instancing: small GLB assets (Orrery/Tripo-generated, retopoed + baked)
// hung from the terminal twigs by the same branch-frame anchoring the leaf
// grammar uses. The GLB is authored "standing" (stem up, body below); its
// geometry is re-origined to the STEM TIP so an identity-rotated instance
// hangs naturally from its anchor point, and wind rides the exact
// foliage sway path (aWindVec/aAnchorPos, no flutter — fruit is heavy).

import {
  InstancedMesh, InstancedBufferAttribute, Matrix4, Quaternion, Vector2, Vector3,
  MeshStandardNodeMaterial, Box3, DoubleSide, BufferGeometry, Float32BufferAttribute,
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
  outside: 0,       // 0..1: how far the fruit seeks the outside of the crown, where it shows. 0 hangs it anywhere along
                    // the fruiting twigs; above 0 the candidate places are ranked, this share by how little foliage lies
                    // between them and the outside, the rest by chance (planFruit)
  skin: null,       // [u, v]: another skin of the same fruit, so far along its picture (berries green in June, red in September)
  form: null,       // another shape of the fruit, in another month: the name of its mesh in the same file (keepFruitForms)
  sockets: null,    // spray-cluster shrubs: [u, v] points on the twigs pictured on the spray card (u across the card,
                    // v up from its base on the stem); the fruit may hang from those points on every spray (planFruit)
};

// A file may hold the fruit in more shapes than one: its first mesh is the fruit, any other a form of it, under its own name.
const FORMS = new WeakMap();
export function keepFruitForms(geometry, scene, first) {
  const forms = {};
  scene.traverse((o) => { if (o.isMesh && o !== first) forms[o.name] = prepareFruitGeometry(o.geometry.clone().applyMatrix4(o.matrixWorld)); });
  FORMS.set(geometry, forms);
  return geometry;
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
export function buildFruits(terminalStems, cfg, rng, geometry, material, obstacles = null, foliage = null) {
  const c = { ...DEFAULTS, ...cfg };
  if (!terminalStems.length || c.perBranch <= 0) return null;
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

  const geo = ownGeometry(geometry, c.skin);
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
  const placed = [];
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
      qTilt.setFromAxisAngle(X, (rng.vary(0, c.tiltVar) * Math.PI) / 180);
      q.setFromAxisAngle(Y, rng.range(0, Math.PI * 2)).multiply(qTilt);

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
      placed.push(pos.clone());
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

function foliageMeshes(groups) {
  const out = [];
  for (const g of groups ?? []) g?.traverse?.((o) => { if (o.isInstancedMesh && o.count && o.name !== 'fruit') out.push(o); });
  return out;
}

// Card area per unit volume on a grid over the foliage (each card triangle spread over sub-triangle centroids).
function foliageDensity(meshes, cells = 32) {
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

/**
 * Draw a plan (planFruit) on one rung. keep < 1 takes that share of it from the top of the rank, so a farther rung
 * shows the most exposed fruit exactly where the nearer one hangs it. `cards` = this rung's own spray groups: a socket
 * fruit rides its card there (the same card by index, or the nearest like it when the rung thinned its sprays) and is
 * dropped with it; `stemView` maps a twig to the stem view this rung meshes; `stems` = the twigs this rung keeps.
 */
export function placeFruit(plan, geometry, material, { keep = 1, cards = null, stemView = null, stems = null } = {}) {
  if (!plan?.entries.length) return null;
  const want = keep >= 1 ? plan.entries.length : Math.max(1, Math.round(plan.entries.length * keep));
  const meshes = foliageMeshes(cards);
  const allowed = stems ? new Set(stems) : null;
  const geo = ownGeometry(formOf(geometry, plan.form), plan.skin);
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
