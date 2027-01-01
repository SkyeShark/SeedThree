// The feather leaf of a palm whose leaflets are bodies of their own: every one a tapering strip with its own surface, which leaves the midrib at its angle, bends under its weight and hangs as far as it is long and
// limp. A coconut's hang from the arched midrib like curtains, a queen palm's stand off it on all sides, a Canary Island date palm's stay stiff.
//
// frond-builder.js lays the crown and gives each leaf its curve (frameAt: the place, the way T, the face N, the side L at so many metres from the foot). What a leaf draws of chance it draws in a fixed order, whatever the
// level: farther levels leave out leaflets and make the others broader in proportion, but none stands anywhere else.
//
// The leaflets' surfaces are opaque columns of one picture, a leaflet to a column, foot at the bottom (scripts/texture/palm_leaflets.py): the outline is the mesh's own. Each knows its face (aThickness: how thick it is, the way it
// faces), so the light takes it as it takes any single leaf (leaf-light.js).

import { BufferAttribute, BufferGeometry, Vector3 } from 'three/webgpu';
import { WIND_DIR } from './wind.js';
import { Rng } from './rng.js';

const DEG = Math.PI / 180, DOWN = new Vector3(0, -1, 0), lerp = (a, b, t) => a + (b - a) * t, clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** What `v` is at a place 0..1: a number is the same everywhere, stops [[place, value], ...] are joined by easy curves. */
export function stops(v, s) { if (!Array.isArray(v)) return v; let i = 0; while (i < v.length - 1 && v[i + 1][0] < s) i++; if (i >= v.length - 1 || s <= v[0][0]) return s <= v[0][0] ? v[0][1] : v.at(-1)[1]; return lerp(v[i][1], v[i + 1][1], smooth(v[i][0], v[i + 1][0], s)); }

export const BLADES = {
  perSide: 100,          // leaflets on each side of the midrib
  from: 0.22,            // where they begin (share of the leaf's length: below it the bare stalk)
  long: [[0, 0.62], [0.35, 1], [0.75, 0.66], [1, 0.3]], longest: 0.9, // how long, along the blade (0 the lowest, 1 the last), against the longest (m)
  wide: 0.036,           // how wide the widest are (m); narrower ones in proportion to their length, to this power:
  slim: 0.5,
  angle: [[0, 62], [0.5, 50], [1, 24]], // to the midrib (deg)
  lift: [[0, 12], [1, 6]],              // above the plane of the leaf (deg)
  planes: 0,             // how far they stand out of that plane, above and below by turns and at random (deg)
  bunch: 0,              // so many of them (2 to 7) stand close together, a gap before the next; 0: evenly spaced
  tight: 0.6,            // how close (0..1)
  hang: [[0, 0.55], [0.4, 0.8], [1, 0.9]], // how far one of full length has turned toward straight down by its tip (0..1), by the leaf's age
  bow: 1.35,             // where it bends: 1 evenly, more: toward its tip
  fold: -18,             // how far its halves stand up from its own midrib (deg); below 0 they fall away from it, as a coconut's do
  unlike: 0.1,           // how much they differ
  broken: 0,             // the share that is torn off half way
  shape: [[0, 0.45], [0.2, 1], [0.6, 0.8], [1, 0]], // [place, share of its width] at which the near level has its rows
};

export const bladeAcc = () => ({ pos: [], nrm: [], uv: [], wind: [], anchor: [], face: [], idx: [] });
export function bladeGeometry(a) {
  if (!a.idx.length) return null; const g = new BufferGeometry();
  for (const [name, array, size] of [['position', a.pos, 3], ['normal', a.nrm, 3], ['uv', a.uv, 2], ['aWindVec', a.wind, 3], ['aAnchorPos', a.anchor, 3], ['aThickness', a.face, 4]]) g.setAttribute(name, new BufferAttribute(new Float32Array(array), size));
  g.setIndex(a.idx); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.exportAttributes = ['position', 'normal', 'uv']; return g;
}

const _t = new Vector3(), _n = new Vector3(), _w = new Vector3(), _p = new Vector3(), _q = new Vector3(), _m = new Vector3(), _s = new Vector3();
/** The way `d` turned by the share `k` toward straight down. */
function toward(d, k, out) { const g = Math.acos(clamp(-d.y, -1, 1)); if (g < 1e-3 || k <= 0) return out.copy(d); const s = Math.sin(g); if (s < 1e-4) return out.copy(d); return out.copy(d).multiplyScalar(Math.sin((1 - k) * g) / s).addScaledVector(DOWN, Math.sin(k * g) / s).normalize(); }

/**
 * One leaflet: from `base` along `d`, its face `n`, so long and `half` wide, rows [[place, share of the width]], turned by `hang` toward the ground by its tip. `rect`: its column in the picture.
 * `folded`: its two halves drawn at an angle (`fold`, rad), else one flat strip.
 */
export function leaflet(acc, base, d, n, long, half, rows, rect, { hang = 0, bow = 1.3, fold = 0, folded = false, wind = 0, anchor = base, thick = 0.7, end = 1 }) {
  const [u0, v0, u1, v1] = rect, first = acc.pos.length / 3, cs = Math.cos(fold), sn = Math.sin(fold); _p.copy(base); let was = 0, from = 0, before = 0; const mid = rows.length >> 1; let fx = n.x, fy = n.y, fz = n.z;
  const put = (x, y, z, nx, ny, nz, u, v) => { acc.pos.push(x, y, z); acc.nrm.push(nx, ny, nz); acc.uv.push(u, v); acc.wind.push(WIND_DIR.x * wind, 0, WIND_DIR.z * wind); acc.anchor.push(anchor.x, anchor.y, anchor.z); return acc.pos.length / 3 - 1; };
  for (const [i, [s, share]] of rows.entries()) {
    const at = s * end; if (i) { toward(d, hang * ((at + was) / 2) ** bow, _t); _p.addScaledVector(_t, long * (at - was)); } toward(d, hang * at ** bow, _t); was = at;
    _n.copy(n).addScaledVector(_t, -n.dot(_t)); if (_n.lengthSq() < 1e-6) _n.copy(d).negate().addScaledVector(_t, d.dot(_t)); _n.normalize(); _w.crossVectors(_t, _n).normalize(); if (i === mid) { fx = _n.x; fy = _n.y; fz = _n.z; }
    const w = half * share, v = lerp(v0, v1, at), here = acc.pos.length / 3; let many;
    if (w < 1e-5) { put(_p.x, _p.y, _p.z, _n.x, _n.y, _n.z, (u0 + u1) / 2, v); many = 1; }
    else if (folded) { for (const e of [-1, 0, 1]) { _q.copy(_p); _m.copy(_n); if (e) { _q.addScaledVector(_w, e * w * cs).addScaledVector(_n, w * sn); _m.multiplyScalar(cs).addScaledVector(_w, -e * sn); } put(_q.x, _q.y, _q.z, _m.x, _m.y, _m.z, e < 0 ? u0 : e ? u1 : (u0 + u1) / 2, v); } many = 3; }
    else { for (const e of [-1, 1]) { _q.copy(_p).addScaledVector(_w, e * w); put(_q.x, _q.y, _q.z, _n.x, _n.y, _n.z, e < 0 ? u0 : u1, v); } many = 2; }
    if (i && before === 1) for (let j = 0; j < many - 1; j++) acc.idx.push(from, here + j + 1, here + j); else if (i) for (let j = 0; j < before - 1; j++) { if (many === 1) acc.idx.push(from + j, from + j + 1, here); else acc.idx.push(from + j, from + j + 1, here + j + 1, from + j, here + j + 1, here + j); }
    from = here; before = many;
  }
  for (let k = acc.pos.length / 3 - first; k > 0; k--) acc.face.push(thick, fx, fy, fz);
}

/** Where a leaflet's column is: one of the list, by a number 0..1. */
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

/** How many leaflets each side of a leaf has. */
export const bladesOf = (fr, c) => { const size = fr.scale ?? 1; return Math.max(3, Math.round(c.perSide * (size < 1 ? 0.55 + 0.45 * size : 1))); };

/**
 * All leaflets of one leaf.
 * @param {object} fr    the leaf: { length, age (0 the youngest, 1 the oldest), dead, key, seedKey, scale }
 * @param {object} c     the species' leaflets (BLADES)
 * @param {object} spec  how this level draws them: { keep (the share it keeps), wider (x), folded, rows, through (x the light that comes through one: broad ones shade one another more than the many they stand for) }
 * @param {object} how   { frame(s, out) the leaf's own frame, radius(s) of its midrib, wind(s), columns: { live, young (none of their tips has dried yet), old (fading), dead } }
 */
export function emitLeaflets(fr, c, spec, acc, how) {
  const rng = new Rng(`leaflets:${fr.key}:${fr.seedKey ?? ''}`), size = fr.scale ?? 1, many = bladesOf(fr, c), start = c.from * fr.length, f = { pos: new Vector3(), T: new Vector3(), N: new Vector3(), L: new Vector3() };
  const hangs = stops(c.hang, fr.age) * (fr.dead ? 1.1 : 1), rows = spec.rows ?? c.shape, lists = how.columns, own = fr.dead ? lists.dead ?? lists.live : lists.live, fades = lists.old && !fr.dead ? (c.oldShare ?? 0) * smooth(0.55, 1, fr.age) * rng.next() ** 2 * 2 : 0; let count = 0;
  for (const side of [-1, 1]) {
    let slot = 0, left = 0, gapFrom = 0, group = 1;
    for (let k = 0; k < many; k++) {
      const r = [rng.next(), rng.next(), rng.next(), rng.next(), rng.next(), rng.next(), rng.next(), rng.next(), rng.next()], v = (i) => r[i] * 2 - 1;
      let at = k + 0.5 + 0.35 * v(0); if (c.bunch) { if (!left) { group = left = Math.max(1, Math.round(c.bunch * (0.6 + 0.8 * r[0]))); gapFrom = slot; slot += group; } const i = group - left; at = gapFrom + group / 2 + (i - (group - 1) / 2) * (1 - c.tight) + 0.1 * v(0); left--; }
      const t = clamp(at / many, 0, 0.998); if (r[1] >= spec.keep * (fr.dead ? c.deadKeep ?? 0.7 : 1)) continue;
      how.frame(start + t * (fr.length - start), f);
      const share = stops(c.long, t) * (1 + c.unlike * v(2)), long = c.longest * size * share, a = (stops(c.angle, t) + 5 * v(3)) * DEG, plane = c.planes ? c.planes * ([1, -0.35, 0.45, -1, 0][k % 5] + 0.35 * v(4)) : 3 * v(4), lift = (fr.dead ? -20 : stops(c.lift, t) + plane) * DEG;
      _s.copy(f.T).multiplyScalar(Math.cos(a)).addScaledVector(f.L, side * Math.sin(a)); _s.multiplyScalar(Math.cos(lift)).addScaledVector(f.N, Math.sin(lift)).normalize(); const face = f.N.clone().addScaledVector(_s, -f.N.dot(_s)).normalize();
      const half = 0.5 * c.wide * size * Math.min(1.1, share) ** c.slim * spec.wider * (1 + 0.6 * c.unlike * v(5)), base = f.pos.clone().addScaledVector(f.L, side * how.radius(start + t * (fr.length - start)) * 0.75), hang = clamp(hangs * Math.min(1.15, 0.35 + 0.65 * share) * (1 + 0.14 * v(6)), 0, 0.97);
      const torn = r[7] < c.broken * (0.4 + fr.age), old = r[8] < fades * (0.5 + t), rect = pick(old ? lists.old : !fr.dead && lists.young && r[7] * 0.9 + 0.1 > fr.age ? lists.young : own, r[8] * 7.13 % 1);
      leaflet(acc, base, _s.clone(), face, long, half, rows, rect, { hang, bow: c.bow, fold: c.fold * DEG, folded: spec.folded, wind: how.wind(start + t * (fr.length - start)), anchor: f.pos, thick: Math.min(1, (0.4 + 0.6 * r[5]) * (spec.through ?? 1)), end: torn ? 0.4 + 0.35 * r[4] : 1 }); count++;
    }
  }
  return count;
}

/**
 * The midrib of a leaf, from its clasping foot over the bare stalk to its tip: hollowed above in the stalk, a ridge between the leaflets. `rect`: its strip in the bark's picture (across: once round, the upper side first; up: foot to tip).
 * spec: { ribSides, ribRings, ribPow (1: its rings evenly apart; more: closer at its foot) }
 * r: { foot (half its width where it clasps the trunk, m), footLong (m), stalk (half its width there), tip, flat (how deep it is against its width), hollow }
 */
export function emitMidrib(fr, r, spec, acc, how, rect) {
  const [u0, v0, u1, v1] = rect, sides = spec.ribSides, rings = Math.max(2, fr.dead ? Math.ceil(spec.ribRings * 0.6) : spec.ribRings), size = fr.scale ?? 1, first = acc.pos.length / 3, f = { pos: new Vector3(), T: new Vector3(), N: new Vector3(), L: new Vector3() };
  for (let k = 0; k <= rings; k++) {
    const x = (k / rings) ** (spec.ribPow ?? 1.35), s = x * fr.length; how.frame(s, f); if (!k) f.pos.addScaledVector(f.T, -0.1 * size); const w = how.radius(s), hollow = r.hollow * (1 - smooth(0.12, 0.4, x)), d = w * lerp(r.flat, r.flat * 1.25, smooth(0.15, 0.5, x)), wind = how.wind(s);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), up = q > 0 ? q * (1 - (1 + hollow) * hollowed(a) * hollow) : q; _q.copy(f.pos).addScaledVector(f.L, c * w).addScaledVector(f.N, up * d);
      _m.copy(f.L).multiplyScalar(c / w).addScaledVector(f.N, (q > 0 ? q * (1 - 0.7 * hollow) : q) / d).normalize(); acc.pos.push(_q.x, _q.y, _q.z); acc.nrm.push(_m.x, _m.y, _m.z); acc.uv.push(lerp(u0, u1, j / sides), lerp(v0, v1, x)); acc.wind.push(wind); acc.center.push(f.pos.x, f.pos.y, f.pos.z);
    }
  }
  for (let k = 0; k < rings; k++) for (let j = 0; j < sides; j++) { const a = first + k * (sides + 1) + j, b = a + sides + 1; acc.idx.push(a, a + 1, b, a + 1, b + 1, b); }
}
const hollowed = (a) => Math.max(0, Math.sin(a)) ** 2;

/** Half the width of a midrib at a share x of its length: its clasping foot, the stalk, the long way to the tip. */
export function ribHalf(r, length, x) { const s = x * length, stalk = lerp(r.stalk, r.tip, clamp((x - 0.12) / 0.88) ** 0.85); return stalk + (r.foot - r.stalk) * Math.max(0, 1 - s / r.footLong) ** 1.6; }
