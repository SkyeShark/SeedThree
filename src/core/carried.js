// What a young tree wears (its wood: grow-up.js).
//
// Every end shoot of a young tree is one of the grown tree's, set where it stands now. So leaves, flowers and fruit are dealt out once, on the grown tree, exactly as they are for the full-grown one, and whatever a shoot got
// there goes with it: moved, turned, and as large as the shoot is by now. A shoot therefore keeps its leaves from the day it opens to the day it falls, and nothing is dealt anew on the last step to the full-grown tree.
//
// What is dealt and planned on the grown tree is kept with it (grow-up.js onceOf) and only read: from one notch of the dial to the next nothing but the carrying is done again.
//
// Flowers and fruit wait until the tree is old enough (params.youth.flowers); from then on more and more of them show, each from an age of its own on.

import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3 } from 'three/webgpu';
import { WIND_DIR } from './wind.js';
import { onceOf, spraySize } from './grow-up.js';
import { buildAccentCards, buildFoliage, onFartherCards, standsOn, thickWood } from './leaf-cards.js';
import { buildFruits, hungOn, placeFruit, planFruit } from './fruit.js';
import { planHeads, shootTips } from './flower-heads.js';
import { woodPieces } from './on-wood.js';
import { vinesOf } from './willow-curtains.js';
import { LOOSE_PLATES, planPlates } from './bark-plates.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
/** 0..1 for a thing on a shoot, always the same: by the two numbers. */
const lot = (a, b) => { let h = Math.imul((a + 1) | 0, 0x9e3779b1) ^ Math.imul((b + 7) | 0, 0x85ebca6b); h ^= h >>> 15; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2f); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
/** The section of a line, by the arc lengths of its points, in which a place falls, and how far through it. */
const section = (arc, a) => { let i = 0; while (i < arc.length - 2 && arc[i + 1] < a) i++; return [i, clamp((a - arc[i]) / Math.max(1e-9, arc[i + 1] - arc[i]))]; };
/** The sway of something on a shoot: it was `w` where the shoot swayed from a[0] at its foot to a.at(-1) at its tip, and the shoot sways from b[0] to b.at(-1) now. */
const swayNow = (w, a, b) => { const from = a[0], to = a.at(-1); return to - from > 1e-6 ? lerp(b[0], b.at(-1), clamp((w - from) / (to - from))) : b[0]; };

// A name for a thing that has none, a model or a kind of flower: what is planned with it is planned anew with another.
const names = new WeakMap(); let named = 0;
const nameOf = (thing) => { if (!thing) return 0; if (!names.has(thing)) names.set(thing, ++named); return names.get(thing); };

/**
 * Room for n cards of a pile, copied one by one. frame(turn, from, by, to): where the next ones go, turned, what was at `from` now at `to` and all distances from it `by` times as large;
 * set(k, which of the old ones, how much larger, how much wider besides, its sway, which stem it stands on).
 */
function pile(mesh, n) {
  const old = mesh.geometry, geo = new BufferGeometry(), to = new InstancedMesh(geo, mesh.material, n), M = mesh.instanceMatrix.array, T = old.attributes.aThickness.array, D = to.instanceMatrix.array;
  const thick = new Float32Array(n * 4), wind = new Float32Array(n * 3), anchor = new Float32Array(n * 3), windWeights = new Float32Array(n), stemOf = new Int32Array(n), R = new Float64Array(9); let a = null, b = null, far = 1;
  return {
    frame({ x, y, z, w }, from, by, to) {
      a = from; b = to; far = by; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y + z * w); R[2] = 2 * (x * z - y * w); R[3] = 2 * (x * y - z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z + x * w); R[6] = 2 * (x * z + y * w); R[7] = 2 * (y * z - x * w); R[8] = 1 - 2 * (x * x + y * y);
    },
    set(k, i, size, wide, sway, stem) {
      const o = i * 16 + 12, ox = (M[o] - a.x) * far, oy = (M[o + 1] - a.y) * far, oz = (M[o + 2] - a.z) * far;
      for (let c = 0; c < 3; c++) {
        const s = i * 16 + c * 4, d = k * 16 + c * 4, by = c ? size : size * wide, x = (R[0] * M[s] + R[3] * M[s + 1] + R[6] * M[s + 2]) * by, y = (R[1] * M[s] + R[4] * M[s + 1] + R[7] * M[s + 2]) * by, z = (R[2] * M[s] + R[5] * M[s + 1] + R[8] * M[s + 2]) * by;
        D[d] = x; D[d + 1] = y; D[d + 2] = z; wind[k * 3 + c] = ((x * WIND_DIR.x + y * WIND_DIR.y + z * WIND_DIR.z) / Math.max(1e-12, x * x + y * y + z * z)) * sway;
        thick[k * 4 + 1 + c] = R[c] * T[i * 4 + 1] + R[3 + c] * T[i * 4 + 2] + R[6 + c] * T[i * 4 + 3];
      }
      D[k * 16 + 12] = anchor[k * 3] = b.x + R[0] * ox + R[3] * oy + R[6] * oz; D[k * 16 + 13] = anchor[k * 3 + 1] = b.y + R[1] * ox + R[4] * oy + R[7] * oz; D[k * 16 + 14] = anchor[k * 3 + 2] = b.z + R[2] * ox + R[5] * oy + R[8] * oz; D[k * 16 + 15] = 1; thick[k * 4] = T[i * 4]; windWeights[k] = sway; stemOf[k] = stem;
    },
    done(more) {
      for (const [name, a] of Object.entries(old.attributes)) if (!a.isInstancedBufferAttribute) geo.setAttribute(name, a.clone());
      geo.setIndex(old.index.clone()); geo.setAttribute('aThickness', new InstancedBufferAttribute(thick, 4)); geo.setAttribute('aWindVec', new InstancedBufferAttribute(wind, 3)); geo.setAttribute('aAnchorPos', new InstancedBufferAttribute(anchor, 3));
      Object.assign(geo.userData, old.userData, { windWeights, stemOf }, more); to.name = mesh.name; Object.assign(to.userData, mesh.userData); to.castShadow = mesh.castShadow; to.receiveShadow = mesh.receiveShadow; to.instanceMatrix.needsUpdate = true; if (!more?.picture) to.computeBoundingSphere(); return to; // (of several pictures it is still to be split: splitPictures)
    },
  };
}

/**
 * What tree.js asks the builders of leaves, flowers and fruit for, for a young tree: each function takes what the builder takes, and the young tree's end shoots.
 * @param {object} youth    what growUp returned
 * @param {Array} grown     the grown tree's stems
 * @param {object} species  with its dials set
 * @param {number} floor    the ground's height in the tree's own space
 */
export function carried({ now, ends, woods, bears, tall, girth }, grown, species, floor) {
  const foliage = species.foliage, pictures = foliage?.pictures ?? [], leafy = pictures.map((p, i) => (p.flower ? -1 : i)).filter((i) => i >= 0), endAt = new Map(ends.map((s, i) => [s, i]));
  const worn = (shoots) => { const of = ends.map(() => []); for (const s of shoots) of[s.shoot.from].push(s); return of; }; // (which shoots are which of the grown tree's)
  /** Where a point of a shoot is now that was at x, y, z on the grown tree. */
  const move = (s, x, y, z, out = new Vector3()) => out.set(x, y, z).sub(ends[s.shoot.from].points[0]).multiplyScalar(s.shoot.k).applyQuaternion(s.shoot.turn).add(s.shoot.foot);

  // A young shoot ends in its outermost leaf. The bare rest of its stalk, which nobody sees on a large tree, comes with the years. far: how far out on each of the grown tree's shoots something sits, 0..1
  const far = new Float64Array(ends.length), seen = new WeakSet(), cut = new Map(), late = clamp((now - 0.5) / 0.4), arcs = (points) => { const out = [0]; for (let i = 1; i < points.length; i++) out.push(out[i - 1] + points[i].distanceTo(points[i - 1])); return out; };
  function sits(from, x, y, z) {
    if (late === 1) return;
    const P = ends[from].points; let best = Infinity, at = 0, run = 0;
    for (let i = 0; i < P.length - 1; i++) { const a = P[i], dx = P[i + 1].x - a.x, dy = P[i + 1].y - a.y, dz = P[i + 1].z - a.z, long = Math.hypot(dx, dy, dz), t = clamp(((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / Math.max(1e-12, long * long)), off = Math.hypot(a.x + dx * t - x, a.y + dy * t - y, a.z + dz * t - z); if (off < best - 1e-9) { best = off; at = run + t * long; } run += long; }
    far[from] = Math.max(far[from], at / Math.max(1e-9, run));
  }
  /** The same for the one of n cards in a row that is farthest from the shoot's foot. */
  function outermost(from, first, n, M) {
    const { x, y, z } = ends[from].points[0]; let best = -1, m = 0;
    for (let i = first * 16 + 12, k = 0; k < n; k++, i += 16) { const d = (M[i] - x) ** 2 + (M[i + 1] - y) ** 2 + (M[i + 2] - z) ** 2; if (d > best) { best = d; m = i; } } sits(from, M[m], M[m + 1], M[m + 2]);
  }
  /** An end shoot's wood as it is drawn. */
  function stalk(s) {
    const share = late < 1 && s.shoot && far[s.shoot.from] > 0 ? lerp(Math.min(1, far[s.shoot.from] + 0.03), 1, late) : 1; if (share > 0.97) return s;
    if (!cut.has(s)) { const arc = arcs(s.points), on = (i, list, mix) => { const [j, t] = section(arc, share * arc[i]); return mix(list[j], list[j + 1], t); }; cut.set(s, { ...s, points: s.points.map((_, i) => on(i, s.points, (a, b, t) => a.clone().lerp(b, t))), orients: s.orients.map((_, i) => on(i, s.orients, (a, b, t) => a.clone().slerp(b, t))), winds: s.winds.map((_, i) => on(i, s.winds, lerp)), length: s.length * share }); }
    return cut.get(s);
  }

  // Which leaves a shoot has when it has not all of them yet: always the same ones first, the outermost, one half way down, and then ever closer between them.
  const turns = new Map(), halves = (j) => { let v = 0; for (let f = 0.5; j; j >>= 1, f /= 2) v += f * (j & 1); return v; }, order = (from, n, M, first) => {
    let list = turns.get(from); if (list?.length === n) return list; const { x, y, z } = ends[from].points[0], far = Array.from({ length: n }, (_, i) => { const a = (first + i) * 16 + 12; return Math.hypot(M[a] - x, M[a + 1] - y, M[a + 2] - z); }), inward = far.map((_, i) => i).sort((a, b) => far[b] - far[a] || a - b);
    list = []; for (let j = 0, there = new Set(); list.length < n; j++) { const i = inward[Math.floor(halves(j) * n)]; if (!there.has(i)) { there.add(i); list.push(i); } } turns.set(from, list); return list;
  };

  /** Leaves, or cards that stand on shoots as leaves do, dealt to `ends` or to those of them in `on`. flowers: that is what they are; sprays: they picture whole shoots, for a far level. */
  function leaves(mesh, shoots, { on = null, flowers = foliage?.flowers === true, sprays = false } = {}) {
    if (!mesh?.isInstancedMesh) return mesh;
    const { stemOf, windWeights, picture } = mesh.geometry.userData, M = mesh.instanceMatrix.array, first = new Int32Array(ends.length).fill(-1), many = new Int32Array(ends.length);
    for (let i = 0; i < mesh.count; i++) { const e = on ? endAt.get(on[stemOf[i]]) : stemOf[i]; if (first[e] < 0) first[e] = i; many[e]++; }
    const look = late < 1 && !seen.has(mesh) && new Uint8Array(ends.length); let most = 0; seen.add(mesh); for (const s of shoots) { const e = s.shoot.from; most += many[e]; if (look && many[e] && !look[e]) { look[e] = 1; outermost(e, first[e], many[e], M); } }
    const which = new Int32Array(most), whose = new Int32Array(most), part = new Float64Array(most); let n = 0; // (each card: which of the old ones, on which shoot, how much of it there is room for)
    shoots.forEach((s, j) => {
      const { from, turn: { x, y, z, w }, keep, k: size, foot } = s.shoot, leaf = sprays ? spraySize(s) : s.shoot.leaf, all = many[from]; if (!all || (flowers && lot(s.id, 11) >= bears)) return;
      const has = keep < 1 && !on ? Math.max(1, Math.round(all * keep)) : all, list = has < all ? order(from, all, M, first[from]) : null, a = ends[from].points[0], up0 = 2 * (x * y + z * w), up1 = 1 - 2 * (x * x + z * z), up2 = 2 * (y * z - x * w), low = foot.y - floor - 0.01;
      for (let k = 0; k < has; k++) { // (what would reach into the ground is shorter, or not there)
        const i = first[from] + (list ? list[k] : k), m = i * 16, above = low + size * (up0 * (M[m + 12] - a.x) + up1 * (M[m + 13] - a.y) + up2 * (M[m + 14] - a.z)), sinks = -leaf * (up0 * M[m + 4] + up1 * M[m + 5] + up2 * M[m + 6]), by = sinks > above ? above / Math.max(1e-6, sinks) : 1;
        if (by >= 0.3 || s.points[0].y <= floor) { which[n] = i; whose[n] = j; part[n++] = by > 0 ? by : 1; }
      }
    });
    if (!n) return null; const to = pile(mesh, n), wears = picture ? new Uint8Array(n) : null; let at = -1, s, leaf, w0, w1, v0, v1;
    for (let k = 0; k < n; k++) {
      const i = which[k], j = whose[k]; if (j !== at) { at = j; s = shoots[j]; const grew = ends[s.shoot.from]; leaf = sprays ? spraySize(s) : s.shoot.leaf; w0 = grew.winds[0]; w1 = grew.winds.at(-1); v0 = s.winds[0]; v1 = s.winds.at(-1); to.frame(s.shoot.turn, grew.points[0], s.shoot.k, s.shoot.foot); }
      let size = leaf * part[k], wide = 1;
      if (picture) { // (a shoot too young to flower wears a leafy picture instead)
        wears[k] = picture[i]; const was = pictures[picture[i]];
        if (was?.flower && lot(s.id, i) >= bears && leafy.length) { const is = pictures[(wears[k] = leafy[Math.floor(lot(i, 5) * leafy.length)])]; size *= (is.size ?? 1) / (was.size ?? 1); wide = (is.widthRatio ?? 1) / (was.widthRatio ?? 1); }
      }
      to.set(k, i, size, wide, w1 - w0 > 1e-6 ? lerp(v0, v1, clamp((windWeights[i] - w0) / (w1 - w0))) : v0, j); // (swayNow)
    }
    return to.done(wears && { picture: wears });
  }

  /** Where on a stem that is there now a place of the grown tree lies: { r, wind, dir }, or null where it has not come so far yet. */
  function nowAt({ own, place }, at) {
    const now = place(at), P = own.points, d = new Vector3(), v = new Vector3(); let best = 1e-4, out = null;
    for (let i = 0; i < P.length - 1; i++) { d.subVectors(P[i + 1], P[i]); const t = clamp(v.subVectors(now, P[i]).dot(d) / Math.max(1e-12, d.lengthSq())), far = v.copy(P[i]).addScaledVector(d, t).distanceToSquared(now); if (far < best) { best = far; out = { r: lerp(own.radii[i], own.radii[i + 1], t), wind: lerp(own.winds[i], own.winds[i + 1], t), dir: d.clone().normalize() }; } }
    return out;
  }

  /** Cards on the bark of older wood (foliage.accents with `wood`): there as soon as that wood is there and stout enough. `drawn`: the numbers of the stems this level draws. */
  function onBark(mesh, { radius: [least] = [0] }, drawn = null) {
    const on = standsOn.get(mesh), { stemOf } = mesh.geometry.userData, M = mesh.instanceMatrix.array, kept = [];
    for (let i = 0; i < mesh.count; i++) {
      const piece = on[stemOf[i]], w = woods.get(piece.of.id), now = w && (!drawn || drawn.has(piece.of.id)) ? nowAt(w, piece.points[0]) : null; if (!now || now.r < least) continue;
      const at = new Vector3(M[i * 16 + 12], M[i * 16 + 13], M[i * 16 + 14]).sub(piece.points[0]).applyQuaternion(w.turn), along = now.dir.clone().multiplyScalar(at.dot(now.dir)); // (as far from the wood's middle as its bark is by now)
      kept.push({ i, turn: w.turn, sway: now.wind, at: at.sub(along).multiplyScalar(now.r / Math.max(1e-6, piece.radii[0])).add(along).add(w.place(piece.points[0])) });
    }
    if (!kept.length) return null; const to = pile(mesh, kept.length), was = new Vector3(); kept.forEach(({ i, turn, at, sway }, k) => { to.frame(turn, was.fromArray(M, i * 16 + 12), 1, at); to.set(k, i, 1, 1, sway, stemOf[i]); }); return to.done();
  }

  /** Fruit, as fruit.js planned it or hung it on the grown tree: { stem, frac ... } on a shoot or a piece of older wood; a cone's { pos, q, leaf ... } with the leaf that pictures its shoot, one of `leavesOf`. */
  function fruit(entries, shoots, leavesOf) {
    const of = worn(shoots), out = [], all = leavesOf?.geometry.userData.stemOf, M = leavesOf?.instanceMatrix?.array;
    entries.forEach((e, rank) => {
      const piece = e.of ? { of: e.of, at: e.anchor } : e.stem?.of ? { of: e.stem.of, at: e.stem.points[0] } : null;
      if (piece) {
        const w = woods.get(piece.of.id), now = w && lot(rank, 3) < bears ? nowAt(w, piece.at) : null; if (!now) return;
        out.push(e.of ? { ...e, pos: w.place(e.pos), q: w.turn.clone().multiply(e.q), anchor: w.place(e.anchor), wind: now.wind } : { ...e, stem: { ...e.stem, points: e.stem.points.map(w.place), radii: e.stem.radii.map(() => now.r), winds: e.stem.winds.map(() => now.wind) } }); return;
      }
      const from = e.leaf != null ? all[e.leaf] : endAt.get(e.stem), foot = e.leaf != null ? new Vector3().fromArray(M, e.leaf * 16 + 12) : null; if (!foot && of[from]?.length) far[from] = Math.max(far[from], e.frac);
      for (const s of of[from] ?? []) {
        if (lot(s.id, rank) >= bears || s.shoot.k < 0.5) continue; if (!foot) { if (s.points[0].y > floor + 0.25) out.push({ ...e, stem: s }); continue; }
        const to = move(s, foot.x, foot.y, foot.z), on = (v) => v.clone().sub(foot).multiplyScalar(s.shoot.leaf).applyQuaternion(s.shoot.turn).add(to), pos = on(e.pos); if (pos.y - e.long > floor) out.push({ ...e, pos, q: s.shoot.turn.clone().multiply(e.q), anchor: on(e.anchor), wind: swayNow(e.wind, ends[from].winds, s.winds) });
      }
    });
    return out;
  }

  /** Flower heads (flower-heads.js planHeads), planned on `ends` or on the shoots that the leaves picture (`tips`, one for each of `leavesOf`). */
  function heads(plan, shoots, tips, leavesOf) {
    const of = worn(shoots), at = tips ? new Map(tips.map((s, i) => [s, i])) : endAt, out = new Map(), one = new Vector3(1, 1, 1), size = new Vector3(), all = leavesOf?.geometry.userData.stemOf, M = leavesOf?.instanceMatrix?.array; let nth = 0;
    for (const [key, e] of plan) {
      const i = at.get(key.stem), from = tips ? all[i] : i, foot = new Vector3(), turn = new Quaternion(), leaf = tips ? new Vector3().fromArray(M, i * 16 + 12) : null; nth++; e.matrix.decompose(foot, turn, size); if (!leaf && of[from].length) sits(from, foot.x, foot.y, foot.z);
      for (const s of of[from]) {
        if (lot(s.id, nth) >= bears || s.shoot.k < 0.5) continue;
        const to = leaf ? foot.clone().sub(leaf).multiplyScalar(s.shoot.leaf).applyQuaternion(s.shoot.turn).add(move(s, leaf.x, leaf.y, leaf.z)) : move(s, foot.x, foot.y, foot.z);
        out.set({ stem: s, i: key.i, nth }, { ...e, matrix: new Matrix4().compose(to, s.shoot.turn.clone().multiply(turn), one), wind: swayNow(e.wind, ends[from].winds, s.winds), centre: to });
      }
    }
    return out.size ? out : null;
  }

  /** A willow's curtains (willow-curtains.js): every vine hangs from the same place of its feeder, as long as the tree is high enough for; a shorter one is the end of the same shoot, and on a small tree its leaves are small. `draw`: as there. */
  function vines(mesh, shoots, draw = null) {
    const plan = vinesOf.get(mesh); if (!plan) return mesh; const { feeder, points: per, rows } = plan, of = worn(shoots), A = Object.fromEntries(Object.entries(mesh.geometry.attributes).map(([k, a]) => [k, a.array])), whole = { rows: Array.from({ length: rows }, (_, i) => i), sheets: per / (rows * 2) };
    const most = 0.12 + 0.45 * tall, fine = Math.min(1, 0.16 + 0.17 * tall), bushy = lerp(0.45, 0.12, clamp(tall / 4)), hung = [], front = new Vector3(), arcs = new Map(), deep = (arc, down, g) => { const [i, t] = section(arc, g); return -lerp(down[i], down[i + 1], t); };
    for (let v = 0; v < feeder.length; v++) for (const s of of[feeder[v]]) {
      if (lot(s.id, v) > Math.min(1, bushy + 1.1 * s.shoot.k)) continue; const c = A.aAnchorPos, c0 = v * per * 3;
      let line = arcs.get(v); if (!line) { const arc = [0], down = [0]; for (let i = 1; i < rows; i++) { const a = c0 + (i - 1) * 6, b = a + 6; arc.push(arc[i - 1] + fine * Math.hypot(c[b] - c[a], c[b + 1] - c[a + 1], c[b + 2] - c[a + 2])); down.push(fine * (c[b + 1] - c[c0 + 1])); } arcs.set(v, (line = { arc, down })); }
      const { arc, down } = line, to = move(s, c[c0], c[c0 + 1], c[c0 + 2]), long = arc.at(-1), room = to.y - floor - 0.12; let share = Math.min(1, (most * (0.75 + 0.5 * lot(s.id, v + 3))) / long); while (share > 0.05 && deep(arc, down, share * long) > room) share *= 0.93; if (share * long < 0.12) continue;
      front.set(0, 0, 1).applyQuaternion(s.shoot.turn); const flat = Math.atan2(front.x, front.z); hung.push({ v, s, to, arc, share, long, cos: Math.cos(flat), sin: Math.sin(flat) }); // (it hangs plumb, whichever way its feeder has turned)
    }
    /** Where the middle of one is at the i-th point of its curve; the section of the old vine it lies in. */
    const middle = ({ v, to, arc, share, cos, sin }, i, at) => { const c = A.aAnchorPos, c0 = v * per * 3, g = arc[i] * share; let j = 0; while (j < rows - 2 && arc[j + 1] < g) j++; const t = clamp((g - arc[j]) / Math.max(1e-9, arc[j + 1] - arc[j])), a = c0 + j * 6, b = a + 6, on = (o) => fine * (c[a + o] + (c[b + o] - c[a + o]) * t - c[c0 + o]), dx = on(0), dz = on(2); at.set(to.x + dx * cos + dz * sin, to.y + on(1), to.z + dz * cos - dx * sin); return j; };
    const drawn = hung.flatMap((one, nth) => { const how = draw ? draw(whole.rows.map((i) => { const at = new Vector3(); middle(one, i, at); return at; }), nth) : whole; return how ? [{ ...one, how }] : []; }); if (!drawn.length) return null;
    const count = (of) => drawn.reduce((n, { how }) => n + how.sheets * of(how.rows.length), 0), n = count((r) => r * 2), P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), T = new Float32Array(n), W = new Float32Array(n * 3), C = new Float32Array(n * 3), X = new Uint32Array(count((r) => (r - 1) * 6)), at = new Vector3(); let k = 0, x0 = 0;
    for (const one of drawn) {
      const { v, s, arc, share, long, cos, sin, how } = one, v0 = v * per, c0 = v0 * 3, w0 = swayNow(Math.hypot(A.aWindVec[c0], A.aWindVec[c0 + 1], A.aWindVec[c0 + 2]), ends[feeder[v]].winds, s.winds), w1 = Math.min(1, w0 + 0.45 * share);
      for (let sheet = v0, last = v0 + how.sheets * rows * 2; sheet < last; sheet += rows * 2) {
        const q = A.position, p0 = sheet * 3, half = 0.5 * fine * (how.wide ?? 1), x = half * (q[p0 + 3] - q[p0]), z = half * (q[p0 + 5] - q[p0 + 2]), sideX = x * cos + z * sin, sideZ = z * cos - x * sin;
        for (let i = 0; i < how.rows.length - 1; i++) for (const e of [0, 1, 3, 0, 3, 2]) X[x0++] = k + i * 2 + e;
        for (const i of how.rows) {
          const g = arc[i] * share, m = (sheet + middle(one, i, at) * 2) * 3, { x: cx, y: cy, z: cz } = at, nx = A.normal[m], nz = A.normal[m + 2], w = lerp(w0, w1, g / (share * long)), narrow = lerp(1, clamp(0.06 + 2.4 * (g / (share * long))), clamp(2 * (1 - share))); // (cut short, its shoots still part from one place)
          for (let u = -1; u < 2; u += 2, k++) { P[k * 3] = cx + sideX * u * narrow; P[k * 3 + 1] = cy; P[k * 3 + 2] = cz + sideZ * u * narrow; N[k * 3] = nx * cos + nz * sin; N[k * 3 + 1] = A.normal[m + 1]; N[k * 3 + 2] = nz * cos - nx * sin; U[k * 2] = (u + 1) / 2; U[k * 2 + 1] = share - g / long; T[k] = A.aThickness[v0]; W[k * 3] = WIND_DIR.x * w; W[k * 3 + 1] = WIND_DIR.y * w; W[k * 3 + 2] = WIND_DIR.z * w; C[k * 3] = cx; C[k * 3 + 1] = cy; C[k * 3 + 2] = cz; }
        }
      }
    }
    const geo = new BufferGeometry(), out = new Mesh(geo, mesh.material); for (const [name, array, size] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['aThickness', T, 1], ['aWindVec', W, 3], ['aAnchorPos', C, 3]]) geo.setAttribute(name, new BufferAttribute(array, size));
    geo.setIndex(new BufferAttribute(X, 1)); geo.computeBoundingBox(); geo.computeBoundingSphere(); out.name = mesh.name; Object.assign(out.userData, mesh.userData, { vineCount: drawn.length }); return out;
  }

  // ---- the builders' counterparts ----
  const once = (what, of, make) => onceOf(grown, `${what} ${JSON.stringify(of)}`, make), deal = (cfg, rng, material) => once('leaves', [rng.key, !!material?.userData?.byShare, cfg], () => buildFoliage(ends, { ...cfg, wood: once('boughs', 0, () => thickWood(grown)) }, rng, material, null));
  let dealt = null, by = null, crop = null, near = null; // (dealt: the near level's leaves on the grown tree, and `by` what they were dealt; near: its shoots and a copy of what they wear, for the next level)
  return {
    /** The stems as branch-mesh.js draws them, once their leaves are dealt. */
    wood: (stems) => stems.map(stalk),
    /** Whether a limb is nearly as long as it will be: the picture of a grown one can stand for it (phone-tree.js). */
    longEnough(s) { const w = woods.get(s.id); return !!w && s.length > 0.8 * w.grown.length; },
    /** leaf-cards.js buildFoliage. The near level's are kept: cones and candles are planned on them, and the next level wears the same, on its own cards where they are bent. */
    foliage(shoots, cfg, rng, material, centre, rung) {
      const again = rung > 0 && rng.key === by?.[0] && dealt?.isInstancedMesh, taken = again && near?.shoots === shoots ? near.worn : null, mesh = taken ? null : !again ? deal(cfg, rng, material) : cfg.blade ? onFartherCards(dealt, cfg) : dealt; if (rung === 0) { dealt = mesh; by = [rng.key, cfg]; } else near = null;
      if (centre && shoots.length) { // (the crown's light comes from below its middle, as in buildFoliage)
        let x = 0, y = 0, z = 0, low = Infinity; const n = shoots.length; for (const { points: P } of shoots) { const end = P[P.length - 1]; x += end.x / n; y += end.y / n; z += end.z / n; for (let i = 0; i < P.length; i++) if (P[i].y < low) low = P[i].y; } centre.value.set(x, Math.min(low - 0.5, y - 1), z);
      }
      const worn = taken ? (cfg.blade ? onFartherCards(taken, cfg) : taken) : cfg.mode === 'willowCurtains' ? mesh && vines(mesh, shoots) : leaves(mesh, shoots, { sprays: cfg.mode === 'clusters' }); if (worn) worn.material = material;
      if (rung === 0 && worn?.isInstancedMesh) near = { shoots, worn: onFartherCards(worn, cfg) }; return worn;
    },
    /** A willow's curtains once more, for a level that spends less on them (willow-curtains.js `draw`). */
    vines(shoots, draw, material) { const own = vines(dealt, shoots, draw); if (own) own.material = material; return own; },
    /** fruit.js: planned once, on the near level. `drawn`: the numbers of the stems this level draws; `room`: so many triangles for all of it. */
    fruit(shoots, cfg, rng, geometry, material, rung, keep, drawn, room = Infinity) {
      if (!crop) {
        const plan = once('fruit', [rng.key, cfg, nameOf(geometry), floor, by], () => {
          const on = cfg.wood ? woodPieces(grown, cfg.wood) : ends; return cfg.outside > 0 ? planFruit(on, cfg, rng, geometry, { foliage: dealt ? [dealt] : null, obstacles: grown, floor }) : { entries: hungOn.get(buildFruits(on, cfg, rng, geometry, material, grown)) ?? [] };
        });
        crop = { ...plan, skin: cfg.skin, form: cfg.form, entries: fruit(plan.entries, shoots, dealt) };
      }
      const entries = crop.entries.filter((e) => !e.stem?.of || drawn.has(e.stem.of.id)); return placeFruit({ ...crop, entries }, geometry, material, { rung, keep, room: cfg.outside > 0 ? room : Math.max(room, 8 * entries.length) }); // (only fruit that is ranked is thinned out)
    },
    /** leaf-cards.js buildAccentCards. */
    accents: (shoots, cfg, rng, material, { tag, rung, drawn }) => once('accents', [rng.key, tag, rung, !!material?.userData?.byShare, cfg], () => buildAccentCards(ends, cfg, rng, material, { stems: grown, tag, rung })).flatMap((mesh) => {
      const a = cfg.accents[Number(mesh.name.slice(6))], worn = a.wood ? onBark(mesh, a.wood, drawn) : leaves(mesh, shoots, { on: standsOn.get(mesh), flowers: !a.leafy }); if (!worn) return []; worn.material = material; if (!a.wood) Object.defineProperty(worn.userData, 'bearers', { value: shoots }); return worn; // (as buildAccentCards says it)
    }),
    /** flower-heads.js planHeads. */
    heads(shoots, rng, spec) { const { tips, plan } = once('heads', [rng.key, nameOf(spec), foliage, by], () => { const tips = spec.at === 'shoots' ? shootTips(dealt, ends) : null; return { tips, plan: planHeads(tips ?? ends, grown, foliage ?? {}, rng, spec) }; }); return heads(plan, shoots, tips, dealt); },
    /** The dials for the mushrooms on its trunk (guests.js): on a slight one there are none. */
    guests: (dials) => ({ ...dials, amount: dials.amount * clamp((girth - 0.3) / 0.5) }),
    /** bark-plates.js planPlates: the loose plates of the grown trunk, each of which comes when the wood under it is stout enough to shed, small at first. */
    plates(cfg, tag) {
      const out = new Map(), [thin, stout] = { ...LOOSE_PLATES, ...cfg }.girth;
      for (const [id, list] of once('plates', [cfg, tag, floor], () => planPlates(grown, cfg, tag, floor))) {
        const w = woods.get(id); if (!w) continue; const arc = [0]; for (let i = 1; i < w.own.points.length; i++) arc.push(arc[i - 1] + w.own.points[i].distanceTo(w.own.points[i - 1]));
        const own = list.flatMap((plate, k) => {
          if (plate.a + (1 - plate.hold) * plate.shape.long * plate.scale > arc.at(-1)) return []; const [i, t] = section(arc, plate.a), r = lerp(w.own.radii[i], w.own.radii[i + 1], t), by = clamp(Math.sqrt(r / Math.max(1e-6, plate.r)), 0.4, 1);
          return lot(id, k) < clamp((r - thin) / (stout - thin)) ? [{ ...plate, r, height: lerp(w.own.points[i].y, w.own.points[i + 1].y, t), to: plate.to.clone().applyQuaternion(w.turn), scale: plate.scale * by, thick: plate.thick * by, lift: plate.lift * by, off: plate.off * by, forms: [] }] : [];
        });
        if (own.length) out.set(id, own);
      }
      return out;
    },
  };
}
