// Pictures of a plant's flower heads, for the levels a phone draws (phone-shrub.js): a few of its heads, each from the side and from above, on one sheet. A head that wears them is a hull of a dozen or two triangles
// round where its petals are, the side picture on its flanks and the other on its crown, in place of the hundreds its petals take. Such heads are laid out, lit and moved by the wind like any other piece (blooms.js),
// in a material of their own.

import { BufferAttribute, BufferGeometry, DataTexture, Matrix4, NoColorSpace, OrthographicCamera, Quaternion, RGBAFormat, Vector3 } from 'three/webgpu';
import { buildBlooms, makeBloomMaterial } from './blooms.js';
import { planHeads } from './flower-heads.js';
import { bakeGroupToTextures } from './impostor.js';
import { Rng } from './rng.js';

const GRID = 3, KINDS = 4, CELLS = 48, DENSE = 9, MARGIN = 1.06, TAU = Math.PI * 2;
/** How a head is turned for the camera that looks along -z at the sheet: its side to it, and its top. */
const TURNS = [new Quaternion(), new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2)];
/** The hulls, from near to far: how many sides, and at which heights (shares of what has petals) its rings lie; above the last one it closes in a point, and below the first one too where there is only that one. */
const HULLS = [{ sides: 10, rings: [0.04, 0.42, 0.8] }, { sides: 6, rings: [0.04, 0.42, 0.8] }, { sides: 6, rings: [0.08, 0.62] }, { sides: 4, rings: [0.42] }];

/** What a head looks like, in a few numbers: how far it is through its season, which columns of the picture it wears, how slender it is. */
function looksOf(piece) {
  const g = piece.lods.at(-1), U = g.attributes.uv, { bud = 0, flower = 0, faded = 0, fruit = 0 } = piece.count ?? {}, all = Math.max(1, bud + flower + faded + fruit); let u = 0;
  for (let i = 0; i < U.count; i++) u += U.getX(i) / U.count;
  return [bud / all, flower / all, faded / all, fruit / all, 2 * u, 0.3 * piece.height / Math.max(1e-4, piece.radius)];
}
/** How far out the corners of a shape with so many sides lie, for it to be as large as the circle it stands for. */
const roundOff = (sides) => Math.sqrt(Math.PI / sides / (Math.sin(Math.PI / sides) * Math.cos(Math.PI / sides)));
const unlike = (a, b) => a.reduce((n, v, i) => n + (v - b[i]) ** 2, 0);

/** Where a head has its petals: { low, high, mid, half: of the square that holds it, foot: where they begin above its stalk, at: (y) => [x, z, radius] of it round that height }. */
function bulkOf(piece) {
  const P = piece.lods[0].attributes.position, n = P.count; let low = Infinity, high = -Infinity, out = 1e-4;
  for (let i = 0; i < n; i++) { low = Math.min(low, P.getY(i)); high = Math.max(high, P.getY(i)); out = Math.max(out, Math.hypot(P.getX(i), P.getZ(i))); }
  let foot = high; for (let i = 0; i < n; i++) if (Math.hypot(P.getX(i), P.getZ(i)) > 0.4 * out) foot = Math.min(foot, P.getY(i));
  const reach = 0.2 * (high - foot) + 1e-5, at = (y) => {
    let x = 0, z = 0, m = 0; const near = []; for (let i = 0; i < n; i++) if (Math.abs(P.getY(i) - y) < reach) { x += P.getX(i); z += P.getZ(i); m++; near.push(i); } x /= Math.max(1, m); z /= Math.max(1, m);
    const far = near.map((i) => Math.hypot(P.getX(i) - x, P.getZ(i) - z)).sort((a, b) => a - b); return [x, z, far[Math.floor(0.95 * (far.length - 1))] ?? 0.1 * out];
  };
  return { low, high, mid: (low + high) / 2, half: MARGIN * Math.max(out, (high - low) / 2), foot, at };
}

/** Which of CELLS x CELLS cells of its square a head covers, seen from the side and turned by `az`. */
function sideOf(piece, { half, mid }, az) {
  const g = piece.lods[0], P = g.attributes.position, I = g.index, n = I ? I.count : P.count, out = new Uint8Array(CELLS * CELLS), s = Math.sin(az), c = Math.cos(az), to = CELLS / (2 * half), X = [0, 0, 0], Y = [0, 0, 0];
  for (let t = 0; t < n; t += 3) {
    for (let k = 0; k < 3; k++) { const i = I ? I.getX(t + k) : t + k; X[k] = (P.getX(i) * c - P.getZ(i) * s + half) * to - 0.5; Y[k] = (P.getY(i) - mid + half) * to - 0.5; }
    const area = (X[1] - X[0]) * (Y[2] - Y[0]) - (Y[1] - Y[0]) * (X[2] - X[0]); if (Math.abs(area) < 1e-9) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(...Y))); y <= Math.min(CELLS - 1, Math.max(...Y)); y++) for (let x = Math.max(0, Math.ceil(Math.min(...X))); x <= Math.min(CELLS - 1, Math.max(...X)); x++) {
      const a = ((X[1] - x) * (Y[2] - y) - (Y[1] - y) * (X[2] - x)) / area, b = ((X[2] - x) * (Y[0] - y) - (Y[2] - y) * (X[0] - x)) / area; if (a >= 0 && b >= 0 && a + b <= 1) out[y * CELLS + x] = 1;
    }
  }
  return out;
}

/** How large a hull is drawn, so that it covers as much as its head does: each of its sides shows the middle of the picture, and that is fuller than the rim, where a loose head has gaps between its flowers. */
function coverOf(piece, bulk, { sides, rings }) {
  const { high, mid, half, foot, at } = bulk, tall = high - foot, wide = Math.sin(Math.PI / sides), cell = (2 * half) / CELLS, turned = [0, 1, 2].map((k) => sideOf(piece, bulk, (k * Math.PI) / 3)), line = [...(rings.length > 1 ? [] : [[foot, 0]]), ...rings.map((f) => [foot + f * tall, at(foot + f * tall)[2]]), [high, 0]]; let own = 0, drawn = 0;
  for (let y = 0; y < CELLS; y++) {
    for (const T of turned) for (let x = 0; x < CELLS; x++) own += T[y * CELLS + x] / turned.length;
    const h = mid - half + (y + 0.5) * cell, k = line.findIndex((e, i) => i && line[i - 1][0] <= h && h < e[0]); if (k < 0) continue;
    const r = line[k - 1][1] + ((line[k][1] - line[k - 1][1]) * (h - line[k - 1][0])) / (line[k][0] - line[k - 1][0]), from = Math.max(0, Math.round((half - 0.9 * r * wide) / cell)), to = Math.min(CELLS, Math.max(from + 1, Math.round((half + 0.9 * r * wide) / cell))); let full = 0; for (let x = from; x < to; x++) full += turned[0][y * CELLS + x];
    drawn += ((2 * sides * wide * r * roundOff(sides)) / Math.PI / cell) * (1 - (1 - full / (to - from)) ** 2); // (through its holes the far side shows)
  }
  return Math.min(1, Math.sqrt(own / Math.max(1, drawn)));
}

/** One of a head's hulls; `cell`: where on the sheet its two pictures are, `by`: how large it is drawn (coverOf). Every triangle has the picture of the side it faces, and that side's own way to face: the picture's normals do the rest. */
function hull({ high, mid, half, foot, at }, { sides, rings }, cell, by = 1) {
  const pos = [], nrm = [], uv = [], idx = [], a = new Vector3(), b = new Vector3(), n = new Vector3(), size = roundOff(sides), tall = high - foot; // (as large, seen from above, as the round it stands for)
  const levels = rings.map((f) => { const y = foot + f * tall, [x, z, r] = at(y); return Array.from({ length: sides }, (_, i) => { const t = ((i + 0.5) / sides) * TAU; return Object.assign(new Vector3(x + Math.sin(t) * r * size, y, z + Math.cos(t) * r * size), { seen: new Vector3(x + Math.sin(t) * r * 0.9, y, z + Math.cos(t) * r * 0.9) }); }); }), [tx, tz] = at(high - 0.1 * tall), point = (y) => { const p = new Vector3(tx, y, tz); return Object.assign(p, { seen: p }); }, tip = point(high); // (`seen`: where its place in the picture is, a little within its rim)
  const face = (corners, side) => { // (three or four corners, seen from outside, the other way round than the clock goes)
    a.subVectors(corners[1], corners[0]); b.subVectors(corners[2], corners[0]); n.crossVectors(a, b).normalize(); const top = n.y > 0.72, t = (side / sides) * TAU, s = Math.sin(t), c = Math.cos(t), first = pos.length / 3, k = cell + (top ? 1 : 0), col = k % GRID, row = Math.floor(k / GRID);
    for (const p of corners) { pos.push(p.x, p.y, p.z); nrm.push(...(top ? [0, 1, 0] : [s, 0, c])); const { x, y, z } = p.seen, u = top ? x : x * c - z * s, v = top ? -z : y - mid; uv.push((col + 0.5 + u / (2 * half)) / GRID, (row + 0.5 + v / (2 * half)) / GRID); }
    for (let i = 2; i < corners.length; i++) idx.push(first, first + i - 1, first + i);
  };
  for (let i = 0; i < sides; i++) {
    const before = (i + sides - 1) % sides, last = levels.at(-1); for (let r = 1; r < levels.length; r++) face([levels[r - 1][before], levels[r - 1][i], levels[r][i], levels[r][before]], i);
    face([last[before], last[i], tip], i); if (levels.length === 1) face([last[i], last[before], point(foot)], i);
  }
  const [fx, fz] = at(foot), middle = [fx, foot, fz]; for (let i = 0; i < pos.length; i++) pos[i] = middle[i % 3] + by * (pos[i] - middle[i % 3]);
  const g = new BufferGeometry(); for (const [name, list, k] of [['position', pos, 3], ['normal', nrm, 3], ['uv', uv, 2]]) g.setAttribute(name, new BufferAttribute(new Float32Array(list), k)); g.setIndex(idx); return g;
}

/**
 * @param {object} species, assets  a plant whose heads grow with it (flower-heads.js); { stems, terminalStems }: a skeleton of it
 * @param {number} [o.size=512]  pixels a side of the sheet
 * @returns {Promise<{ material, textures, geometry, faces: (k) => how many triangles a head of the k-th hull takes, wear: (piece) => { piece, scale } }|null>}  wear: the pictured head that is most like a given one, and how much larger than it that one is
 */
export async function bakeHeadCards(renderer, species, assets, { stems, terminalStems, size = 512 }) {
  const grown = assets.blooms.grown, plan = planHeads(terminalStems, stems, species.foliage, new Rng(`${species.name}:cards:heads`), grown), seen = new Map();
  for (const { piece } of plan.values()) if (piece?.lods && !piece.plain) seen.set(piece, (seen.get(piece) ?? 0) + 1);
  const flowers = [...seen].reduce((n, [{ count }, many]) => n + many * Object.values(count ?? {}).reduce((a, b) => a + (+b || 0), 0), 0) / Math.max(1, [...seen.values()].reduce((a, b) => a + b, 0));
  if (!seen.size || flowers < DENSE) return null; // (a few flowers apart from one another make no hull: their simplest shapes are as light)
  // the most frequent, and then whatever is least like those that are there already
  const all = [...seen].map(([piece, n]) => ({ piece, n, looks: looksOf(piece) })).sort((a, b) => b.n - a.n), kinds = [all.shift()];
  while (kinds.length < KINDS && all.length) { const far = (e) => Math.min(...kinds.map((k) => unlike(k.looks, e.looks))) * Math.sqrt(e.n); all.sort((a, b) => far(b) - far(a)); kinds.push(all.shift()); }
  const sheet = new Map();
  for (const [k, kind] of kinds.entries()) {
    kind.bulk = bulkOf(kind.piece);
    for (const [v, turn] of TURNS.entries()) {
      const s = 0.5 / kind.bulk.half, c = (k * 2 + v) % GRID, r = Math.floor((k * 2 + v) / GRID), foot = new Vector3(0, -kind.bulk.mid, 0).applyQuaternion(turn).multiplyScalar(s).add(new Vector3(c + 0.5, r + 0.5, 0));
      sheet.set(k * 2 + v, { name: 'head', piece: kind.piece, matrix: new Matrix4().compose(foot, turn, new Vector3(s, s, s)), wind: 0, centre: foot, rnd: 0.5 });
    }
  }
  const group = buildBlooms(sheet, assets.blooms, assets.bloomMat, 0), N = group.geometry.attributes.normal; for (let i = 0; i < N.count; i++) if (N.getZ(i) < 0) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); // (a petal shows the camera the side that faces it)
  const camera = new OrthographicCamera(0, GRID, GRID, 0, 0.1, 10); camera.position.set(0, 0, 5);
  const { sheet: baked } = await bakeGroupToTextures(renderer, group, [{ name: 'sheet', camera }], { size, supersample: 2 }); group.geometry.dispose(); baked.trans?.dispose(); baked.rough?.dispose();
  // (waxy, and most of the light goes through: what the parts' own picture says of petals)
  const wax = assets.bloomRoughness ? new DataTexture(new Uint8Array([255, 140, 190, 255]), 1, 1, RGBAFormat) : null; if (wax) { wax.colorSpace = NoColorSpace; wax.needsUpdate = true; }
  const pieces = kinds.map(({ piece, bulk, looks }, k) => ({ lods: HULLS.map((how) => hull(bulk, how, k * 2, coverOf(piece, bulk, how))), height: piece.height, radius: piece.radius, looks }));
  const material = makeBloomMaterial({ blooms: { grown: { flesh: grown.flesh } }, bloomTexture: baked.albedo, bloomNormal: baked.normal, bloomRoughness: wax, bloomGrown: true, bloomCut: 0.45 });
  const worn = new Map(), wear = (piece) => { if (!worn.has(piece)) { const looks = looksOf(piece), like = pieces.reduce((a, b) => (unlike(b.looks, looks) < unlike(a.looks, looks) ? b : a)), wide = piece.radius / like.radius; worn.set(piece, { piece: like, scale: new Vector3(wide, wide * Math.min(1.5, Math.max(0.67, piece.height / like.height / wide)), wide) }); } return worn.get(piece); };
  return { material, textures: { albedo: baked.albedo, normal: baked.normal, ...(wax && { wax }) }, geometry: pieces[0].lods[0], faces: (k) => pieces[0].lods[k].index.count / 3, wear };
}
