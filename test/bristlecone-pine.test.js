// The bristlecone pine: a Weber-Penn tree that deadwood.js weathers, from a young cone to an ancient ruin; its old wood is drawn by old-wood.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three/webgpu';
import { generate } from '../src/api/seedthree.js';
import { buildBranchGeometry, estimateBranchTriangles } from '../src/core/branch-mesh.js';
import { woodTint } from '../src/core/bare-wood.js';
import { curlOf, deadLayers, weather, bareAt } from '../src/core/deadwood.js';
import { around, barkOn, lineAt, lineOf, mixAt, oldWoodTriangles, reachOf, turnAt } from '../src/core/old-wood.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { SPECIES } from '../src/species/index.js';

const root = fileURLToPath(new URL('../', import.meta.url)), S = SPECIES.bristleconePine;
const grown = (age, seed = 3, wear = {}) => { const s = S.resolve({ ...S, age, wear: { ...S.wear, ...wear } }), { stems } = generateSkeleton(s.params, new Rng(`b:${seed}`)), all = stems.length, out = weather(stems, s.params.weather, new Rng(`w:${seed}`)); for (const x of out) if (x.foot) x.foot.sink = S.plantSink; return { all, s, stems: out, trunk: out[0] }; };
const near = { tileWorldSize: S.tileWorldSize, radialScale: 1, foot: 0, joints: { least: 0.045, rings: 4 } };
const limbs = (t) => t.stems.filter((s) => s.level === 1 && s.parentId === t.trunk.id && !s.root && s.radii.length > 3);
const under = (t, y = 1.2) => { let n = 0; for (let k = 0; k < 72; k++) n += 1 - bareAt(t.trunk, y, (k / 72) * Math.PI * 2, mixAt(t.trunk.radii, lineAt(lineOf(t.trunk.points, true), y))); return n / 72; };

test('its pictures are there, bark and bare wood from CC0 scans with measured relief', () => {
  for (const f of [`leaves/${S.leaf}`, ...['albedo', 'normal', 'roughness'].flatMap((m) => [`bark/bristlecone_${m}.png`, `bark/bristlecone_wood_${m}.png`])]) assert.ok(existsSync(`${root}assets/${f}`), f);
  for (const r of ['bristlecone_bark', 'bristlecone_wood']) assert.equal(JSON.parse(readFileSync(`${root}scripts/texture/recipes/${r}.json`, 'utf8')).scan.license, 'CC0', r);
  const wood = JSON.parse(readFileSync(`${root}scripts/texture/recipes/bristlecone_wood.json`, 'utf8')); assert.ok(Math.abs(S.barkLayers.deadTile * S.tileWorldSize - wood.metres) < 1e-6, 'the wood lies on the tree at its true size');
});

test('a young tree is whole; with age limbs die, the trunk thickens and loses its top, and the living bark shrinks to a strip', () => {
  const young = grown(0), old = grown(0.75), ruin = grown(1), dead = (t) => { const l = limbs(t); return l.filter((s) => s.bare === 1).length / l.length; };
  assert.equal(young.stems.length, young.all); assert.ok(young.stems.every((s) => !s.bare && !s.wood)); assert.ok(dead(old) > 0.35 && dead(ruin) > dead(old), `${dead(old)} and ${dead(ruin)} of the limbs are dead`);
  const girth = (t) => t.trunk.radii[Math.round(t.trunk.radii.length * 0.15)] / t.trunk.length; assert.ok(girth(ruin) > girth(young) * 2.5);
  assert.ok(old.trunk.radii.at(-1) > 0.08 && old.trunk.wood.end.torn, 'its top has torn off');
  const [some, few, least] = [0.35, 0.75, 1].map((age) => [1, 2, 3, 4, 5, 6].reduce((n, seed) => { const t = grown(age, seed); return n + (under(t, 1) + under(t, 2)) / 12; }, 0)); assert.ok(some > few * 1.5 && few < 0.3 && least < few, `${some.toFixed(2)}, ${few.toFixed(2)}, ${least.toFixed(2)} of its girth under bark`);
});

test('dead wood carries no needles, and nobody hangs beside the wood it grew from', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const t = grown(0.8, seed), by = new Map(t.stems.map((s) => [s.id, s])), alive = (s) => { for (let p = s; p; p = by.get(p.parentId)) if (p.bare === 1) return false; return true; };
    assert.equal(by.size, t.stems.length, 'every stem its own number'); const shoots = t.stems.filter((s) => s.level === s.maxLevel); assert.ok(shoots.filter(alive).length > 20, `${shoots.filter(alive).length} living shoots`); assert.ok(shoots.every((s) => alive(s) || s.bare === 1), 'no living shoot on a dead limb');
    for (const s of t.stems.filter((x) => x.level > 0)) {
      const p = by.get(s.parentId), line = lineOf(p.points, p.wood?.upright), q = s.points[0]; let far = Infinity, at = 0; for (let k = 0; k <= 200; k++) { const d = lineAt(line, (k / 200) * line.long).p.distanceTo(q); if (d < far) { far = d; at = (k / 200) * line.long; } }
      const r = mixAt(p.radii, lineAt(line, at)), foot = p.foot ? 1 + p.foot.spread * 1.6 * Math.max(0, 1 - at / p.foot.height) : 1; assert.ok(far < 0.03 + r * 1.45 * foot, `seed ${seed}: a stem begins ${far.toFixed(2)} m from the middle of wood ${r.toFixed(2)} m thick`);
    }
  }
});

test('the trunk is a bundle of cords that turn with the grain, deep hollows between them, and its mesh runs along them', () => {
  const t = grown(0.85), w = t.trunk.wood, line = lineOf(t.trunk.points, true); assert.ok(w.cords.length >= 7); assert.ok(Math.abs(w.turn) > 0.3);
  const s = line.long * 0.4, r = mixAt(t.trunk.radii, lineAt(line, s)), out = w.columns.map((c) => reachOf(w, c.cord, c.x, s, r)[0] / r); assert.ok(Math.max(...out) - Math.min(...out) > 0.35, `${(Math.max(...out) - Math.min(...out)).toFixed(2)} of its radius between crest and hollow`);
  assert.ok(w.columns.filter((c) => c.crease).length > w.cords.length); assert.ok(Math.abs(turnAt(w, 4)) > Math.abs(turnAt(w, 1)));
  const flat = grown(0.85, 3, { flutes: 0 }).trunk.wood, plain = flat.columns.map((c) => reachOf(flat, c.cord, c.x, s, r)[0] / r); assert.ok(Math.max(...plain) - Math.min(...plain) < 0.25, 'the dial takes them away');
  assert.ok(Math.abs(grown(0.85, 3, { twist: 2 }).trunk.wood.turn) > Math.abs(w.turn) * 1.8);
});

/** How whole a stem's mesh is above the ground: { open: edges with one side only, across, along: folds of more than 60 degrees across the grain and along it, edges, foot: [folds, edges] of a trunk's lowest half metre }. */
function wholeness(stem) {
  const g = buildBranchGeometry([stem], { tileWorldSize: S.tileWorldSize, radialScale: 1, foot: 0 }), P = g.attributes.position.array, I = g.index.array, key = new Map(), id = [], at = [], edges = new Map(), out = { open: 0, across: 0, along: 0, edges: 0, foot: [0, 0] }, a = new Vector3(), b = new Vector3(), line = lineOf(stem.points, stem.wood.upright);
  for (let i = 0; i < P.length / 3; i++) { const k = `${P[i * 3].toFixed(4)},${P[i * 3 + 1].toFixed(4)},${P[i * 3 + 2].toFixed(4)}`; if (!key.has(k)) { key.set(k, at.length); at.push(new Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); } id.push(key.get(k)); }
  for (let t = 0; t < I.length; t += 3) { const v = [id[I[t]], id[I[t + 1]], id[I[t + 2]]]; if (new Set(v).size < 3) continue; const n = new Vector3().crossVectors(a.subVectors(at[v[1]], at[v[0]]), b.subVectors(at[v[2]], at[v[0]])).normalize(); for (const [x, y] of [[0, 1], [1, 2], [2, 0]]) { const k = [v[x], v[y]].sort((p, q) => p - q).join('|'); if (!edges.has(k)) edges.set(k, []); edges.get(k).push(n); } }
  for (const [k, n] of edges) {
    const [p, q] = k.split('|').map((i) => at[+i]); if (Math.max(p.y, q.y) < S.plantSink) continue; if (n.length === 1) { out.open++; continue; } out.edges++; const low = stem.wood.upright && Math.max(p.y, q.y) < S.plantSink + 0.5; if (low) out.foot[1]++; if (n[0].dot(n[1]) > 0.5) continue; if (low) out.foot[0]++;
    const m = p.clone().add(q).multiplyScalar(0.5); let i = 0; for (let j = 1; j < line.points.length; j++) if (line.points[j].distanceToSquared(m) < line.points[i].distanceToSquared(m)) i = j; const out1 = m.sub(line.points[i]); out1.addScaledVector(line.T[i], -out1.dot(line.T[i])); const round = new Vector3().crossVectors(line.T[i], out1).normalize(); if (Math.abs(q.clone().sub(p).normalize().dot(round)) > 0.75) out.across++; else out.along++;
  }
  return out;
}

test('old wood is whole at every age: nothing open, no fold across the grain, no curl, roots that go into the ground', () => {
  for (const age of [0.3, 0.5, 0.75, 1]) {
    const sum = { across: 0, edges: 0, foot: [0, 0] };
    for (const seed of [1, 2, 3, 4, 5]) for (const s of grown(age, seed).stems) {
      if (!s.wood || Math.max(...s.radii) < 0.05) continue; const w = wholeness(s), who = `age ${age}, seed ${seed}, ${s.root ? 'root' : s.wood.upright ? 'trunk' : 'limb'} ${s.id}`;
      assert.equal(w.open, 0, `${who}: ${w.open} open edges`); if (!s.wood.upright) assert.ok(curlOf(s) < 1.75, `${who} turns ${(curlOf(s) * 57.3).toFixed(0)} degrees within three of its thicknesses`);
      if (s.root) assert.ok(s.points.at(-1).y + s.radii.at(-1) < S.plantSink, `${who} ends above the ground`); if (s.wood.upright) assert.ok(s.points[0].y < -0.1, 'the trunk goes on below the ground');
      sum.across += w.across; sum.edges += w.edges; sum.foot[0] += w.foot[0]; sum.foot[1] += w.foot[1];
    }
    assert.ok(sum.across < sum.edges * 0.006, `age ${age}: ${sum.across} of ${sum.edges} edges are sharp folds across the grain`); assert.ok(sum.foot[0] < sum.foot[1] * 0.06, `age ${age}: ${sum.foot[0]} of ${sum.foot[1]} edges of the foot are sharp folds`);
  }
});

test('what is broken has torn along its grain, over more than its thickness, or has been worn to a point', () => {
  const t = grown(0.8), broken = t.stems.filter((s) => s.bare === 1 && s.wood?.end), torn = broken.filter((s) => s.wood.end.torn); assert.ok(broken.length > 15 && torn.length > 5, `${broken.length}, ${torn.length}`);
  for (const s of broken) { const end = lineOf(s.points).long - s.wood.end.from, r = mixAt(s.radii, lineAt(lineOf(s.points), s.wood.end.from)); assert.ok(end > (r > 0.03 ? 3 : 0.9) * r, `${end.toFixed(2)} m for a radius of ${r.toFixed(3)}`); }
});

/** Whether a place lies inside a closed mesh: the solid angle all its triangles fill, seen from there. */
function within({ P, I }, q) {
  let w = 0; const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3();
  for (let t = 0; t < I.length; t += 3) { a.fromArray(P, I[t] * 3).sub(q); b.fromArray(P, I[t + 1] * 3).sub(q); c.fromArray(P, I[t + 2] * 3).sub(q); const x = a.length(), y = b.length(), z = c.length(); w += Math.atan2(a.dot(n.crossVectors(b, c)), x * y * z + a.dot(b) * z + b.dot(c) * x + c.dot(a) * y); }
  return Math.abs(w) > Math.PI;
}
test('every stem stands in the wood it grew from, by the meshes themselves, and comes out of it at its full width', () => {
  const opts = { tileWorldSize: S.tileWorldSize, radialScale: 1, foot: 0 };
  for (const [age, seed] of [[0.3, 3], [0.45, 3], [0.75, 5], [0.75, 8], [0.9, 6], [1, 6], [1, 9]]) {
    const { stems } = grown(age, seed), by = new Map(stems.map((s) => [s.id, s])), meshes = new Map(), hung = [], thin = [];
    for (const s of stems) {
      const on = by.get(s.parentId); if (!on) continue; if (!meshes.has(on.id)) { const g = buildBranchGeometry([on], opts); meshes.set(on.id, { P: g.attributes.position.array, I: g.index.array }); }
      const mesh = meshes.get(on.id), line = lineOf(s.points), first = [0.02, 0.05, 0.1, 0.16, 0.24, 0.34, 0].find((f) => within(mesh, lineAt(line, f * line.long).p)); if (first === undefined) hung.push(s.id);
      if (!s.wood || !on.wood) continue; let out = 0; for (let k = 0; k <= 24; k++) { const at = (k / 24) * Math.min(line.long, line.arc[1] * 1.5); if (within(mesh, lineAt(line, at).p)) out = at; } // (its mesh begins as a point: that has to stay inside)
      const wide = mixAt([0, ...s.radii.slice(1)], lineAt(line, out)) / Math.max(...s.radii); if (wide < 0.5) thin.push(`${s.id}: ${wide.toFixed(2)}`);
    }
    assert.deepEqual(hung, [], `age ${age}, seed ${seed}: stems that hang beside their wood`); assert.ok(thin.length < 3, `age ${age}, seed ${seed}: they come out of the wood as a thin point, not as thick as they are: ${thin.join(', ')}`);
  }
});

test('farther off no limb is lost and none grows thin', () => {
  for (const seed of [1, 3, 5]) {
    const stems = grown(0.75, seed).stems.filter((s) => s.wood && !s.wood.upright);
    for (const [foot, ringStride, radialScale] of [[1, 1, 0.5], [2, 2, 0.5], [2, 3, 0.2]]) for (const s of stems) assert.ok(oldWoodTriangles(s, { foot, ringStride, radialScale }) >= 6, `level ${foot}: stem ${s.id} with ${s.points.length} rings is not drawn`);
    for (const s of stems.filter((x) => Math.max(...x.radii) > 0.04)) { const w = s.wood, few = w.order.slice(0, 3).map((j) => w.columns[j].phi).sort((a, b) => a - b), gap = Math.max(few[1] - few[0], few[2] - few[1], few[0] + 2 * Math.PI - few[2]); assert.ok(gap < 1.35 * Math.PI, `three corners of stem ${s.id} lie on one side of it: ${(gap * 57.3).toFixed(0)} degrees are open`); }
  }
});

test('living bark thins out over the wood, it does not end in a line', () => {
  const t = grown(0.6), w = t.trunk.wood, s = 1.4, r = 0.5, on = Array.from({ length: 720 }, (_, k) => barkOn(w, (k / 720) * Math.PI * 2, s, r)), wide = on.filter((x) => x > 0.08 && x < 0.92).length / 720 * Math.PI * 2 * r;
  assert.ok(Math.max(...on) > 0.6 && Math.min(...on) < 0.05); assert.ok(wide > 0.2, `the edges are ${wide.toFixed(2)} m wide together`); assert.ok(Math.max(...on.map((x, k) => Math.abs(x - on[(k + 1) % 720]))) < 0.05);
});

test('every level: finite, as many triangles as reckoned, near within its budget; the same seed the same tree', () => {
  for (const seed of [2, 6]) {
    const t = grown(0.75, seed), count = {};
    for (const opts of [near, { ...near, foot: 1, radialScale: 0.6 }, { ...near, foot: 2, radialScale: 0.3, ringStride: 2 }]) {
      const g = buildBranchGeometry(t.stems, opts), n = g.index.count / 3; assert.equal(n, estimateBranchTriangles(t.stems, opts)); for (const a of ['position', 'normal', 'uv', 'aDead']) assert.ok(g.attributes[a].array.every(Number.isFinite), a); assert.equal(g.attributes.aDead.itemSize, 3); count[opts.foot] = n;
      const N = g.attributes.normal, v = new Vector3(); let odd = 0; for (let i = 0; i < N.count; i++) if (Math.abs(v.fromBufferAttribute(N, i).length() - 1) > 0.01) odd++; assert.ok(odd < N.count * 0.002, `${odd} normals without length`);
    }
    assert.ok(count[0] < 52000 && count[1] < count[0] * 0.5 && count[2] < count[1] * 0.6, JSON.stringify(count));
    const again = grown(0.75, seed); assert.deepEqual(again.trunk.points.at(-1).toArray(), t.trunk.points.at(-1).toArray()); assert.equal(again.stems.length, t.stems.length);
  }
  assert.notEqual(grown(0.75, 2).trunk.wood.cords[0].at, grown(0.75, 6).trunk.wood.cords[0].at);
});

test('age and the other dials do not overrule one another', () => {
  const high = (controls) => generate({ species: 'bristleconePine', seed: 3, controls }).stats.summary.heightMeters, height = S.controls.find((c) => /height/i.test(c.name));
  assert.ok(high({ age: 0 }) < high({ age: 0.5 })); assert.ok(high({ age: 0.4, [height.key]: height.get(S) * 1.5 }) > high({ age: 0.4 }) * 1.25);
  assert.ok(under(grown(0.75, 3, { bark: 2.5 })) > under(grown(0.75)) * 1.5);
});

test('an exported tree brings its bare wood as a mesh of its own, no triangle lost, its colours at its corners', () => {
  const { group } = generate({ species: 'bristleconePine', seed: 3 }); let bark = null; group.levels[0].object.traverse((o) => { if (o.isMesh && o.geometry.attributes.aDead) bark = o; });
  const layers = bark.userData.exportLayers(); assert.equal(layers.length, 2); assert.ok(/bare_wood/.test(layers[1].name)); assert.equal(layers.reduce((n, m) => n + m.geometry.index.count, 0), bark.geometry.index.count); assert.equal(deadLayers.length, 4);
  const c = layers[1].geometry.attributes.color; assert.ok(c && c.array.every((x) => x >= 0 && x <= 1)); const [skin, silver, gold, deep] = [woodTint(0, 0), woodTint(0.5, 0), woodTint(1, 0.4), woodTint(1, 1)], sum = (x) => x[0] + x[1] + x[2];
  assert.ok(sum(skin) < sum(silver) && gold[0] / gold[2] > silver[0] / silver[2] && sum(deep) < sum(gold) * 0.5);
});

test('the Age dial ages one tree: its strip of bark stays where it is, limbs die and fall for good, and what is left hardly moves from step to step', () => {
  const tree = (age, seed) => { const s = S.resolve({ ...S, age, wear: { ...S.wear } }), stems = weather(generateSkeleton(s.params, new Rng(`${S.name}:${seed}`)).stems, s.params.weather, new Rng(`${S.name}:${seed}:weather`)), trunk = stems.find((x) => x.level === 0); return { trunk, limbs: new Map(stems.filter((x) => x.level === 1 && x.key).map((x) => [x.key, x])) }; };
  const middle = (limb) => { const l = lineOf(limb.points); return lineAt(l, l.long / 2).p; };
  for (const seed of [1, 2, 3, 7]) {
    const dead = new Set(), moved = []; let was = null, risen = 0;
    for (let age = 0.3; age <= 1.0001; age += 0.02) {
      const now = tree(age, seed); assert.ok(now.limbs.size > 15, `seed ${seed}, age ${age.toFixed(2)}: ${now.limbs.size} limbs`);
      if (was) {
        assert.ok(Math.abs(around(now.trunk.wood.bark.strips[0].at - was.trunk.wood.bark.strips[0].at)) < 0.05, `seed ${seed}: at age ${age.toFixed(2)} the bark has changed sides`);
        const both = [...now.limbs].filter(([k]) => was.limbs.has(k)); moved.push(...both.map(([k, l]) => middle(l).distanceTo(middle(was.limbs.get(k))))); assert.ok(both.length >= was.limbs.size - 6, `seed ${seed}: ${was.limbs.size - both.length} limbs fell at once`);
      }
      for (const [k, l] of now.limbs) if (l.bare === 1) dead.add(k); else if (dead.has(k)) risen++;
      was = now;
    }
    moved.sort((a, b) => a - b); assert.ok(moved[Math.floor(moved.length * 0.95)] < 0.45, `seed ${seed}: a step moves limbs by ${moved[Math.floor(moved.length * 0.95)].toFixed(2)} m`); assert.ok(risen <= 3, `seed ${seed}: ${risen} limbs rose from the dead`);
  }
});
