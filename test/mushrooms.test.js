import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3, Ray } from 'three/webgpu';

import { generate, SPECIES, fromPreset, toPreset } from '../src/api/seedthree.js';
import { BODY, comeUp, crowded, growMushroom, planCap } from '../src/core/mushrooms.js';
import { generateBed } from '../src/core/mushroom-bed.js';
import { planMorel } from '../src/core/morel-fungi.js';
import { drawShelf } from '../src/core/shelf-fungi.js';
import { Rng } from '../src/core/rng.js';

const MUSHROOMS = Object.keys(SPECIES).filter((k) => SPECIES[k].params?.bed), UP = new Vector3(0, 1, 0), level = (group, i) => group.levels[i].object, part = (object, name) => { let found = null; object.traverse((o) => { if (o.isMesh && o.name.includes(name)) found = o; }); return found; };
const grow = (species, seed, controls) => generate({ species, seed, controls }).group, triangles = (object) => { let n = 0; object.traverse((o) => { if (o.isMesh) n += o.geometry.index.count / 3; }); return n; };
const places = (species, seed, bed) => { const s = SPECIES[species]; return generateBed({ ...s.params, bed: { ...s.params.bed, ...bed } }, new Rng(`${s.name}:${seed}`)).terminalStems.map((q) => q.spot); };

test('there are mushrooms', () => { assert.ok(MUSHROOMS.includes('flyAgaric')); });

test('a cap unrolls: from a ball shut round its stalk to a plate that turns up, always wider, on a stalk always longer', () => {
  const b = { ...BODY, ...SPECIES.flyAgaric.bloomStalks.head }; let before = null;
  for (const age of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
    const m = planCap({ seed: 'one', age, size: 1, n: UP, colour: 0 }, b), now = { wide: m.wide, high: m.high, turn: m.g.turn };
    if (before) { assert.ok(now.wide > before.wide, `${age}: ${now.wide} mm`); assert.ok(now.high > before.high); assert.ok(now.turn < before.turn); } before = now;
  }
  assert.ok(before.wide > 60 && before.wide < 100 && before.turn < 0, 'a hand wide in the end');
});

test('its surfaces look outward, and nothing in them is broken, at every age and rung', () => {
  const spec = SPECIES.flyAgaric.bloomStalks, map = { pieces: spec.pieces, colours: spec.colours };
  for (const age of [0, 0.3, 0.6, 1]) for (const seed of ['a', 'b', 'c']) {
    const piece = growMushroom({ seed, age, size: 1, n: UP, colour: 0 }, { ...BODY, ...spec.head }, map), [near, middle, far] = piece.lods.map((g) => g.index.count / 3); assert.ok(near > 2 * middle && middle > 1.8 * far, `${near} / ${middle} / ${far}`);
    for (const g of piece.lods) {
      const P = g.attributes.position, N = g.attributes.normal, I = g.index, a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3(), m = new Vector3(); let wrong = 0;
      for (const v of P.array) assert.ok(Number.isFinite(v)); for (const v of N.array) assert.ok(Number.isFinite(v));
      for (let i = 0; i < I.count; i += 3) { const [x, y, z] = [0, 1, 2].map((k) => I.getX(i + k)); a.fromBufferAttribute(P, x); b.fromBufferAttribute(P, y); c.fromBufferAttribute(P, z); n.subVectors(b, a).cross(c.sub(a)); m.fromBufferAttribute(N, x).add(new Vector3().fromBufferAttribute(N, y)).add(new Vector3().fromBufferAttribute(N, z)); if (n.lengthSq() > 1e-16 && n.dot(m) < 0) wrong++; }
      assert.equal(wrong, 0, `${wrong} triangles turned away from their light`);
    }
  }
});

for (const key of MUSHROOMS) {
  test(`${key}: every seed another group, every one of them on what it grows from`, () => {
    const seen = new Set();
    for (let seed = 1; seed <= 8; seed++) {
      const group = grow(key, seed, {}), box = new Box3().setFromObject(level(group, 0)), many = triangles(level(group, 0)); seen.add([box.min, box.max].map((v) => v.toArray().map((x) => x.toFixed(3)).join()).join());
      assert.ok(box.min.y > (['stump', 'trunk'].includes(SPECIES[key].params.bed.on) ? -0.3 : -0.12) && box.min.y < 0.02, `seed ${seed}: its lowest point ${box.min.y}`); assert.ok(many < 45000, `seed ${seed}: ${many} triangles`);
      assert.ok(triangles(level(group, 1)) < many * 0.55 && triangles(level(group, 2)) < triangles(level(group, 1)) * 0.6);
    }
    assert.equal(seen.size, 8);
  });

  test(`${key}: its dials move it`, () => {
    const now = (controls) => { const o = level(grow(key, 3, controls), 0), g = part(o, 'blooms').geometry, P = g.attributes.position, I = g.index, [x, y, z] = [0, 1, 2].map(() => new Vector3()); let skin = 0; for (let i = 0; i < I.count; i += 3) { x.fromBufferAttribute(P, I.getX(i)); y.fromBufferAttribute(P, I.getX(i + 1)).sub(x); z.fromBufferAttribute(P, I.getX(i + 2)).sub(x); skin += y.cross(z).length() / 2; } return { skin, corners: P.count }; }; // (square metres of them)
    const young = now({ growth: 0.1, mixedAges: 0 }), old = now({ growth: 0.95, mixedAges: 0 }), few = now({ amount: 2 }), many = now({ amount: 12 }), small = now({ headSize: 0.6, mixedAges: 0 }), large = now({ headSize: 1.4, mixedAges: 0 });
    assert.ok(old.skin > young.skin * 1.5, `${young.skin} to ${old.skin} square metres`); assert.ok(many.corners > few.corners * 2.5); assert.ok(large.skin > small.skin * 1.5);
  });

  test(`${key}: more of them leave the first ones where they are`, () => {
    const five = places(key, 5, { amount: 5 }), nine = places(key, 5, { amount: 9 });
    assert.ok(nine.length > five.length); five.slice(0, 4).forEach((s, i) => { assert.equal(s.key, nine[i].key); assert.ok(s.p.distanceTo(nine[i].p) < 1e-9); });
  });
}

test('a ring stands round its middle, a tuft close together', () => {
  const at = (stand, spread) => places('flyAgaric', 2, { on: 'ground', stand, amount: 18, spread }).map((s) => s.p), ring = at('ring', 1.2).map((p) => Math.hypot(p.x, p.z));
  assert.ok(Math.min(...ring) > 0.95 && Math.max(...ring) < 1.45, `${Math.min(...ring)} to ${Math.max(...ring)}`);
  const near = (pts) => pts.map((p) => Math.min(...pts.filter((q) => q !== p).map((q) => q.distanceTo(p)))).reduce((a, b) => a + b, 0) / pts.length; assert.ok(near(at('tufts', 1.2)) < near(at('scattered', 1.2)) * 0.6);
});

test('no cap has come off its stalk: at every age, seed and rung the stalk ends inside the cap, and the gills begin at it', () => {
  for (const key of MUSHROOMS) {
    const spec = SPECIES[key].bloomStalks, b = { ...BODY, ...spec.head }; if (b.kind !== 'cap') continue; const map = { pieces: spec.pieces, colours: spec.colours }, within = (q, u, v) => u >= q.uv[0] - 1e-6 && u <= q.uv[2] + 1e-6 && v >= q.uv[1] - 1e-6 && v <= q.uv[3] + 1e-6;
    for (let age = 0; age <= 1.001; age += 0.1) for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const k = { seed, age: Math.min(1, age), size: 1, n: UP, colour: 0 }, m = planCap(k, b), piece = growMushroom(k, b, map);
      for (const [rung, g] of piece.lods.entries()) {
        const P = g.attributes.position, U = g.attributes.uv, along = (i) => new Vector3().fromBufferAttribute(P, i).multiplyScalar(1000).sub(m.O), stalk = Object.values(spec.pieces.stalk).flat(), under = Object.values(spec.pieces.under).flat(); let top = -Infinity, inner = Infinity, low = Infinity;
        for (let i = 0; i < P.count; i++) { const p = along(i), h = p.dot(m.axis), r = p.addScaledVector(m.axis, -h).length(), u = U.getX(i), v = U.getY(i); if (stalk.some((q) => within(q, u, v)) && r < 2.5 * m.thin) top = Math.max(top, h); else if (under.some((q) => within(q, u, v)) && r < inner) { inner = r; low = h; } }
        assert.ok(top > -m.depth, `${key} ${seed} at ${age.toFixed(1)}, rung ${rung}: its stalk ends ${(-m.depth - top).toFixed(1)} mm below the cap`);
        if (inner < Infinity) { assert.ok(inner < 1.25 * m.thin, `${key} ${seed} at ${age.toFixed(1)}, rung ${rung}: a gap of ${(inner - m.thin).toFixed(1)} mm round the stalk`); assert.ok(top > low - 0.5, `${key} ${seed} at ${age.toFixed(1)}, rung ${rung}: the gills begin ${(low - top).toFixed(1)} mm above the stalk`); }
      }
    }
  }
});

test('the dead leaves lie on the ground, and no stalk comes up through one', () => {
  for (const key of MUSHROOMS) for (const seed of [1, 2, 3, 8]) {
    const group = grow(key, seed, {}), leaves = part(level(group, 0), 'leaves'); if (!leaves || SPECIES[key].foliage.kind !== 'litter' || !SPECIES[key].foliage.litter) continue; const P = leaves.geometry.attributes.position, box = new Box3().setFromBufferAttribute(P); assert.ok(box.min.y > 0 && box.max.y < 0.09, `${key} ${seed}: ${box.min.y} to ${box.max.y}`);
    const A = leaves.geometry.attributes.aAnchorPos, feet = places(key, seed, {}).filter((s) => s.p.y < 0.02).map((s) => s.p); for (let i = 0; i < A.count; i += 30) for (const f of feet) assert.ok(Math.hypot(A.getX(i) - f.x, A.getZ(i) - f.z) > 0.02, `${key} ${seed}`);
  }
});

// ---- forms of their own: neither a cap nor a bracket ----
const FORMS = MUSHROOMS.filter((k) => !['cap', 'shelf', undefined].includes(SPECIES[k].bloomStalks.head.kind)), bodyOf = (key, k, more) => { const spec = SPECIES[key].bloomStalks; return growMushroom({ size: 1, n: UP, colour: 0, ...k }, { ...BODY, ...spec.head, dials: {}, ...more }, { pieces: spec.pieces, colours: spec.colours }); };
/** corners, and triangles that face away from the light their corners take */
function sound(g, what) {
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, I = g.index, [a, b, c, n, m] = Array.from({ length: 5 }, () => new Vector3()); let wrong = 0;
  for (const v of [...P.array, ...N.array, ...U.array]) assert.ok(Number.isFinite(v), what); for (const v of U.array) assert.ok(v >= 0 && v <= 1, `${what}: ${v} is outside the picture`);
  for (let i = 0; i < I.count; i += 3) { const [x, y, z] = [0, 1, 2].map((k) => I.getX(i + k)); a.fromBufferAttribute(P, x); n.subVectors(b.fromBufferAttribute(P, y), a).cross(c.fromBufferAttribute(P, z).sub(a)); m.fromBufferAttribute(N, x).add(a.fromBufferAttribute(N, y)).add(a.fromBufferAttribute(N, z)); if (n.lengthSq() > 1e-16 && n.dot(m) < 0) wrong++; }
  assert.equal(wrong, 0, `${what}: ${wrong} triangles turned away from their light`); return I.count / 3;
}

for (const key of FORMS) test(`${key}: whole at every age and rung, and every rung simpler than the one before`, () => {
  for (const age of [0, 0.25, 0.5, 0.75, 1]) for (const seed of ['a', 'b', 'c']) { const [near, middle, far] = bodyOf(key, { seed, age }).lods.map((g, i) => sound(g, `age ${age}, ${seed}, rung ${i}`)); assert.ok(near > 2 * middle && middle > 1.8 * far, `age ${age}: ${near} / ${middle} / ${far}`); assert.ok(near < 9500, `${near} triangles for one`); }
});

test('the bleeding tooth bleeds while it is young, as much as its dial says, and is dry when old', () => {
  const count = (age, dials) => [1, 2, 3, 4].reduce((s, seed) => s + bodyOf('bleedingTooth', { seed, age }, { dials: { needles: 0, ...dials } }).lods[0].index.count / 3, 0), drops = (age, d) => count(age, { drops: d }) - count(age, { drops: 0 });
  assert.ok(drops(0.4, 1) > 1000); assert.ok(drops(0.4, 1.5) > drops(0.4, 1) && drops(0.4, 1) > drops(0.4, 0.4)); assert.ok(drops(0.8, 1) < drops(0.4, 1) * 0.5); assert.equal(drops(1, 1), 0);
});

test('round its drops the flesh knows where they stand, each triangle one of them, so that the light through them falls red on it; an old one and other plants carry nothing of it', () => {
  const g = bodyOf('bleedingTooth', { seed: 'a', age: 0.4 }).lods[0], { position: P, aDrop: D } = g.attributes, I = g.index, at = (A, i) => new Vector3().fromBufferAttribute(A, i); let near = 0, whole = 0; assert.equal(D.count, P.count);
  for (let t = 0; t < I.count; t += 3) {
    const c = [0, 1, 2].map((e) => I.getX(t + e)), away = c.map((i) => at(D, i)); if (away.every((v) => !v.length())) continue; near++; assert.ok(away.every((v) => v.length() > 0.2 && v.length() < 12));
    const wide = [[0, 1], [1, 2], [2, 0]].map(([i, j]) => (1000 * at(P, c[i]).distanceTo(at(P, c[j]))) / away[i].distanceTo(away[j])); if (wide.every((r) => r > 0.8 && r < 9 && Math.abs(r / wide[0] - 1) < 0.02)) whole++; // (one drop, one radius; but where the triangles of two meet, their red runs together)
  }
  assert.ok(near > 300 && near < I.count / 3 / 2 && whole > near * 0.4, `${near} triangles, ${whole} of them whole`); assert.ok(bodyOf('bleedingTooth', { seed: 'a', age: 1 }).lods[0].attributes.aDrop.array.every((v) => !v));
  const each = (key) => part(level(grow(key, 1, {}), 0), 'blooms').geometry.attributes.aBloom.itemSize; assert.equal(each('bleedingTooth'), 4); assert.equal(each('flyAgaric'), 1);
});

test("a lion's mane hangs: its spines reach below its flesh, the farther the older it is and the longer the dial says, and stay in front of the bark", () => {
  const n = new Vector3(1, 0, 0), reach = (age, dials = {}) => [1, 2, 3, 4, 5].reduce((s, seed) => { const P = bodyOf('lionsMane', { seed, age, n }, { dials }).lods[0].attributes.position; let low = 0, back = 0; for (let i = 0; i < P.count; i++) { low = Math.min(low, P.getY(i)); back = Math.min(back, P.getX(i)); } assert.ok(back > -0.07, `${back} m into the wood`); return s - low / 5; }, 0);
  assert.ok(reach(1) > reach(0.6) * 1.2 && reach(0.6) > reach(0.25) * 1.6, `${reach(0.25)}, ${reach(0.6)}, ${reach(1)}`); assert.ok(reach(0.8, { spineLength: 1.8 }) > reach(0.8, { spineLength: 0.4 }) * 1.15);
});

test("a morel's pits neither fold over nor break through into one another, and the head is closed", () => {
  const pits = Object.values(SPECIES.morel.bloomStalks.pieces.pit).flat().map((q) => q.uv), ray = new Ray(), hit = new Vector3(), d = new Vector3();
  for (const [seed, age] of [['a', 0.18], ['b', 0.28], ['c', 0.6], ['d', 1]]) {
    const g = bodyOf('morel', { seed, age }).lods[0], P = g.attributes.position, U = g.attributes.uv, names = new Map(), T = [], edges = new Map(), grid = new Map();
    const vertex = (i) => { const p = new Vector3().fromBufferAttribute(P, i).multiplyScalar(1000), k = p.toArray().map((v) => Math.round(v * 1e3)).join(); if (!names.has(k)) names.set(k, names.size); return { p, k: names.get(k) }; };
    for (let i = 0; i < g.index.count; i += 3) { const [a, b, c] = [0, 1, 2].map((e) => g.index.getX(i + e)); if (!pits.some(([x, y, z, w]) => U.getX(a) >= x - 1e-6 && U.getX(a) <= z + 1e-6 && U.getY(a) >= y - 1e-6 && U.getY(a) <= w + 1e-6)) continue; const v = [a, b, c].map(vertex), n = new Vector3().crossVectors(d.subVectors(v[1].p, v[0].p), hit.subVectors(v[2].p, v[0].p)); T.push({ v, n: n.clone().normalize(), area: n.length() / 2 }); }
    T.forEach((t, i) => { for (let e = 0; e < 3; e++) { const k = [t.v[e].k, t.v[(e + 1) % 3].k].sort((x, y) => x - y).join(); if (!edges.has(k)) edges.set(k, []); edges.get(k).push(t); } const lo = t.v[0].p.clone().min(t.v[1].p).min(t.v[2].p).divideScalar(1.5).floor(), hi = t.v[0].p.clone().max(t.v[1].p).max(t.v[2].p).divideScalar(1.5).floor(); for (let x = lo.x; x <= hi.x; x++) for (let y = lo.y; y <= hi.y; y++) for (let z = lo.z; z <= hi.z; z++) { const k = `${x},${y},${z}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } });
    const folded = [...edges.values()].filter(([a, b]) => b && a.area > 1e-3 && b.area > 1e-3 && a.n.dot(b.n) < -0.5).length, open = [...edges.values()].filter((l) => l.length === 1).length;
    assert.ok(folded < edges.size * 0.003, `${seed}, growth ${age}: ${folded} of ${edges.size} edges folded`); assert.ok(open <= 16, `${seed}, growth ${age}: ${open} open edges`); // (the collar's inner rim, in the stalk)
    const through = (A, B) => A.v.some(({ p }, e) => { const l = d.subVectors(A.v[(e + 1) % 3].p, p).length(); if (l < 1e-6) return false; ray.origin.copy(p); ray.direction.copy(d).divideScalar(l); const s = ray.intersectTriangle(B.v[0].p, B.v[1].p, B.v[2].p, false, hit) ? hit.distanceTo(p) : 0; return s > 1e-3 && s < l - 1e-3; }), bad = new Set();
    for (const list of grid.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const A = T[list[i]], B = T[list[j]]; if (!A.v.some((a) => B.v.some((b) => a.k === b.k)) && (through(A, B) || through(B, A))) bad.add(list[i]).add(list[j]); }
    assert.ok(bad.size < T.length * 0.001, `${seed}, growth ${age}: ${bad.size} of ${T.length} triangles go through another`);
  }
});

test("a morel's pits are there from the beginning and only grow: the same net at every age, and the dial for their depth deepens them", () => {
  for (const seed of ['a', 'b', 'c']) { const at = [0.1, 0.5, 1].map((age) => planMorel({ seed, age, size: 1, n: UP }, SPECIES.morel.bloomStalks.head)); assert.equal(new Set(at.map((m) => m.corners.map((f) => f.c.join()).join(' '))).size, 1); assert.ok(at[0].half < at[1].half && at[1].half < at[2].half && at[0].deep < at[1].deep); }
  const b = SPECIES.morel.bloomStalks.head, k = { seed: 'a', age: 0.6, size: 1, n: UP }, aim = new Vector3(7, 0, -4); assert.ok(planMorel({ ...k, aim }, b).end.sub(planMorel(k, b).end).distanceTo(aim) < 0.01, 'its head goes where it is told, so that neighbours can make room for one another');
  const inside = (dials) => { const g = bodyOf('morel', { seed: 'a', age: 0.7 }, { dials }).lods[0], P = g.attributes.position, box = new Box3().setFromBufferAttribute(P), y = box.min.y * 0.35 + box.max.y * 0.65; let sum = 0, n = 0, far = 0; for (let i = 0; i < P.count; i++) if (Math.abs(P.getY(i) - y) < 0.012) { const r = Math.hypot(P.getX(i), P.getZ(i)); far = Math.max(far, r); sum += r; n++; } return sum / n / far; };
  assert.ok(inside({ pitDepth: 1.4 }) < inside({ pitDepth: 0.5 }) - 0.03);
});

// ---- the capped ones with gills in the round (core/mushroom-gills.js), and the cow pat
const wearing = (g, q) => { const U = g.attributes.uv, out = []; for (let i = 0; i < U.count; i++) if (U.getX(i) >= q.uv[0] - 1e-6 && U.getX(i) <= q.uv[2] + 1e-6 && U.getY(i) >= q.uv[1] - 1e-6 && U.getY(i) <= q.uv[3] + 1e-6) out.push(i); return out; };
const one = (key, seed, age, more = {}) => { const spec = SPECIES[key].bloomStalks, b = { ...BODY, ...spec.head, ...more }, k = { seed, age, size: 1, n: UP, colour: 0 }; return { spec, b, m: planCap(k, b), piece: growMushroom(k, b, { pieces: spec.pieces, colours: spec.colours }) }; };

test('every corner of a mushroom wears a piece of its picture and nothing beside it', () => {
  for (const key of MUSHROOMS) { const { spec } = one('flyAgaric', 'a', 0.5), of = SPECIES[key].bloomStalks; if ((of.head.kind ?? 'cap') !== 'cap') continue; const all = Object.values(of.pieces).flatMap((p) => Object.values(p).flat()); assert.ok(spec);
    for (const age of [0, 0.25, 0.5, 0.75, 1]) for (const seed of ['a', 'b', 'c']) for (const g of one(key, seed, age).piece.lods) { const seen = new Set(all.flatMap((q) => wearing(g, q))); assert.equal(seen.size, g.attributes.uv.count, `${key} ${seed} at ${age}: ${g.attributes.uv.count - seen.size} corners beside their picture`); } }
});

test('gills in the round hang between the stalk and the margin, under the skin of the cap, and grow darker with age', () => {
  for (const age of [0.45, 0.7, 1]) for (const seed of ['a', 'b', 'c', 'd']) {
    const { spec, m, piece } = one('cubensis', seed, age), g = piece.lods[0], P = g.attributes.position, gills = Object.values(spec.pieces.gill).flat().flatMap((q) => wearing(g, q)); assert.ok(gills.length > 600, `${gills.length} corners of gills`);
    for (const i of gills) { const p = new Vector3().fromBufferAttribute(P, i).multiplyScalar(1000).sub(m.O), h = p.dot(m.axis), r = p.addScaledVector(m.axis, -h).length(); assert.ok(r < m.wide * 1.25, `a gill ${(r - m.wide).toFixed(1)} mm outside the cap`); assert.ok(h < 4.5, `a gill ${h.toFixed(1)} mm above the cap`); }
  }
  const worn = (age) => Object.entries(SPECIES.cubensis.bloomStalks.pieces.gill).filter(([, set]) => set.some((q) => wearing(one('cubensis', 'a', age).piece.lods[0], q).length)).map(([kind]) => kind).join(); assert.deepEqual([0.45, 0.68, 1].map(worn), ['young', 'all', 'old']);
});

test('the ridges of a chanterelle run far down its stalk and into it without a step', () => {
  for (const age of [0.5, 0.8, 1]) for (const seed of ['a', 'b', 'c', 'd']) {
    const { spec, m, piece } = one('chanterelle', seed, age), g = piece.lods[0], P = g.attributes.position; let low = Infinity, at = null; for (const i of wearing(g, spec.pieces.under.all[0])) { const p = new Vector3().fromBufferAttribute(P, i).multiplyScalar(1000); if (p.y < low) { low = p.y; at = p; } }
    assert.ok(low < m.high * 0.66, `they end at ${(low / m.high).toFixed(2)} of its height`); let near = Infinity; for (let t = 0.2; t <= 1; t += 0.01) near = Math.min(near, at.distanceTo(m.stem(t)) - m.girth(t)); assert.ok(near < 0.6, `they end ${near.toFixed(1)} mm off the stalk`);
  }
});

test('on a cow pat they stand in the pat, or in the ground beside it', () => {
  for (const seed of [1, 2, 3, 4]) {
    const s = SPECIES.cubensis, { stems, terminalStems } = generateBed({ ...s.params, bed: { ...s.params.bed, on: 'dung', amount: 24 } }, new Rng(`${s.name}:${seed}`)), pat = stems.find((q) => q.pat)?.pat; assert.ok(pat); let within = 0;
    for (const { spot } of terminalStems) { const l = Math.hypot(spot.p.x, spot.p.z), g = Math.atan2(spot.p.z, spot.p.x), o = l / pat.rim(g); if (spot.on === 'dung') { within++; assert.ok(o < 1 && Math.abs(spot.p.y - pat.lie(o, g)) < 0.004, `${spot.p.y} m where the pat lies at ${pat.lie(o, g)}`); } else assert.ok(Math.abs(spot.p.y) < 0.004); }
    assert.ok(within >= terminalStems.length * 0.3, `${within} of ${terminalStems.length}`);
  }
  const mesh = part(level(grow('cubensis', 2, { growsFrom: 1 }), 0), 'blooms'), low = new Box3().setFromObject(mesh).min.y; assert.ok(low > -0.02 && low < 0.001);
});

test('bruises: none, or all of them', () => {
  const blue = SPECIES.cubensis.bloomStalks.pieces.stalk.blue, count = (bruised) => { const g = part(level(grow('cubensis', 4, { bruised, mixedAges: 0.2 }), 0), 'blooms').geometry; return blue.reduce((n, q) => n + wearing(g, q).length, 0); }; assert.equal(count(0), 0); assert.ok(count(1) > 200);
});

test('enoki: tufts of broad caps in the light, bundles of long thin white ones in the dark, from the same dials', () => {
  const s = SPECIES.enoki.bloomStalks, dark = { ...BODY, ...s.head, ...s.forms.dark }, light = { ...BODY, ...s.head };
  for (const age of [0.3, 0.6, 1]) for (const seed of ['a', 'b', 'c']) { const k = { seed, age, size: 1, n: UP, colour: 0 }, l = planCap(k, light), d = planCap(k, dark); assert.ok(d.high > 6 * d.wide, `${d.high} mm on caps ${2 * d.wide} mm wide`); assert.ok(l.high < 4.5 * l.wide, `${l.high} mm on caps ${2 * l.wide} mm wide`); assert.ok(d.thin < l.thin); }
  const blooms = (controls) => part(level(grow('enoki', 3, controls), 0), 'blooms').geometry, white = s.pieces.cap.white, wild = s.pieces.cap.wild, worn = (g, set) => set.reduce((n, q) => n + wearing(g, q).length, 0), a = blooms({}), b = blooms({ headForm: 1 });
  assert.ok(worn(a, wild) > 1000 && worn(a, white) === 0); assert.ok(worn(b, white) > 1000 && worn(b, wild) === 0); assert.ok(triangles(level(grow('enoki', 3, { headForm: 1 }), 0)) < 45000);
});

test('a puffball loses its cones as it ripens, from the top down, then its pore opens, and at the end it has sunk in', () => {
  const count = (age, cones) => [1, 2, 3].reduce((s, seed) => s + bodyOf('puffball', { seed, age }, { dials: { cones } }).lods[0].index.count / 3, 0), cones = (age) => count(age, 1) - count(age, 0), tall = (age) => bodyOf('puffball', { seed: 1, age }).height;
  assert.ok(cones(0.6) > 1500 && cones(0.75) < cones(0.6) * 0.85 && cones(0.9) < cones(0.6) * 0.7 && cones(1) === 0, `${cones(0.6)}, ${cones(0.75)}, ${cones(0.9)}, ${cones(1)}`); assert.ok(count(0.9, 0) > count(0.6, 0), 'its pore'); assert.ok(tall(1) < tall(0.75) && tall(0.75) > tall(0.3));
});

test('shiitake: whole skins, or split by drought, as its dial says, never the young ones; in rows on a drilled log each has a hole of its own', () => {
  const s = SPECIES.shiitake.bloomStalks, kinds = (split, age) => { const seen = new Set(); for (const seed of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) { const g = one('shiitake', seed, age, { split }).piece.lods[0]; for (const [kind, set] of Object.entries(s.pieces.cap)) if (set.some((q) => wearing(g, q).length)) seen.add(kind); } return [...seen].sort().join(); };
  assert.equal(kinds(0, 0.9), 'brown'); assert.equal(kinds(1, 0.9), 'brown_split'); assert.equal(kinds(1, 0.1), 'brown'); assert.ok(kinds(0.5, 0.9).split(',').length > 1);
  for (const seed of [1, 2, 3]) { const at = places('shiitake', seed, { rows: 3, amount: 9, tufts: 0 }).map((q) => q.p), near = Math.min(...at.flatMap((p, i) => at.slice(i + 1).map((q) => p.distanceTo(q)))); assert.equal(at.length, 9); assert.ok(near > 0.03, `${seed}: ${near} m apart`); }
});

test('no cap grows into another and no stalk through a cap; in a dense tuft those without room stay young', () => {
  for (const key of MUSHROOMS) for (const growth of [SPECIES[key].foliage.growth, 1]) {
    const s = SPECIES[key]; if ({ ...BODY, ...s.bloomStalks.head }.kind !== 'cap') continue; let all = 0, left = 0;
    for (const seed of [1, 2, 3, 4]) { const { up, b } = comeUp(generateBed(s.params, new Rng(`${s.name}:${seed}`)).terminalStems, { ...s.foliage, growth }, s.bloomStalks); all += up.length; left += crowded(up, b).length; }
    assert.ok(left <= 0.12 * all, `${key} at ${growth}: ${left} of ${all} stand in each other`);
  }
});

test('nobody looks into a shelf: from beneath, from above and from the side one meets a skin that looks back, at every age and rung', () => {
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3();
  for (const key of ['turkeyTail', 'chickenOfTheWoods', 'oysterMushroom']) {
    const spec = SPECIES[key].bloomStalks, map = { pieces: spec.pieces, colours: spec.colours };
    for (const age of [0.2, 0.55, 0.9]) for (const rung of [0, 1, 2]) for (const seed of ['a', 'b', 'c']) {
      const { S, m } = drawShelf({ seed, age, size: 1, n: new Vector3(1, 0, 0), colour: 0 }, { ...BODY, ...spec.head }, map, rung), at = (v, i) => v.fromArray(S.pos, i * 3), rng = new Rng(`${key}${age}${rung}${seed}`), size = m.long / 1000; let met = 0, inside = 0;
      for (let k = 0; k < 160; k++) { // (from outside the wood, at a point within its outline)
        const aim = m.point(rng.range(0.35, 1), rng.range(-0.55, 0.55), rng.next()).multiplyScalar(0.001); if (aim.x < 0.15 * size) continue;
        const from = new Vector3(rng.range(0.1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize().multiplyScalar(6 * size).add(aim), ray = new Ray(from, aim.clone().sub(from).normalize()); let first = Infinity, looks = 0;
        for (let i = 0; i < S.idx.length; i += 3) { at(a, S.idx[i]); at(b, S.idx[i + 1]); at(c, S.idx[i + 2]); if (!ray.intersectTriangle(a, b, c, false, hit)) continue; const d = hit.distanceTo(from); if (d < first - 1e-7) { first = d; looks = -b.clone().sub(a).cross(c.clone().sub(a)).dot(ray.direction); } }
        if (first < Infinity) { met++; if (looks < 0) inside++; }
      }
      assert.ok(met > 24, `${key} ${age} ${rung} ${seed}: ${met} rays met it`); assert.ok(inside <= 1, `${key}, age ${age}, rung ${rung}, ${seed}: ${inside} of ${met} rays look into it`);
    }
  }
});

test('a plant saved with a dial that its species no longer has opens all the same, with everything else as it was', () => {
  const preset = toPreset({ species: 'enoki', seed: 7, controls: { high: 0.5, rot: 0.8 } }); preset.controls.lichen = true; // (none has had such a one)
  const back = fromPreset(JSON.parse(JSON.stringify(preset))); assert.ok(!('lichen' in back.controls)); assert.deepEqual([back.seed, back.controls.high, back.controls.rot], [7, 0.5, 0.8]); assert.ok(generate(back).stats.summary.lod0Triangles > 0);
});
