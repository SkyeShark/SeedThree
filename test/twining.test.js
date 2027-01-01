// Stems that wind (src/core/twining.js): every one of them lies on what bears it, or hangs in the arc that its own weight and stiffness allow; none is in the wood; all go round the same way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { generate, SPECIES } from '../src/api/seedthree.js';
import { bow, generateTwiner, placeAt, steepness, WINDS } from '../src/core/twining.js';
import { Rng } from '../src/core/rng.js';
import { japaneseHoneysuckle } from '../src/species/japanese-honeysuckle.js';
import { orientalBittersweet } from '../src/species/oriental-bittersweet.js';
import { applySpeciesControls, controlsFromSpecies } from '../src/ui/controls.js';

const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1), WHERE = ['tree', 'rails', 'wires'], G = 9.81;
const grown = (seed, climb = {}) => generateTwiner({ climb: { ways: 'winds', ...climb }, radialSegs: 4 }, new Rng(`Winding:${seed}`));

// ---- measuring ----
const _ab = new Vector3(), _ap = new Vector3();
/** From a point to the skin of a line of round wood (below 0: inside it). */
function toSkin(p, points, radii) {
  let best = Infinity; for (let i = 1; i < points.length; i++) { _ab.subVectors(points[i], points[i - 1]); _ap.subVectors(p, points[i - 1]); const t = Math.max(0, Math.min(1, _ap.dot(_ab) / Math.max(1e-12, _ab.lengthSq()))), d = _ap.addScaledVector(_ab, -t).length() - (radii[i - 1] + (radii[i] - radii[i - 1]) * t); if (d < best) best = d; }
  return best;
}
/** All wood of a plant, each piece with the box it stands in, so that far ones are passed over. */
const boxed = (name, points, radii) => { const lo = points[0].clone(), hi = lo.clone(); for (const p of points) { lo.min(p); hi.max(p); } const r = Math.max(...radii); return { name, points, radii, lo: lo.subScalar(r + 0.05), hi: hi.addScalar(r + 0.05) }; };
const inside = (b, p) => p.x > b.lo.x && p.y > b.lo.y && p.z > b.lo.z && p.x < b.hi.x && p.y < b.hi.y && p.z < b.hi.z;
/** So near counts as touching: a millimetre and a half, and what the rings of a thin stem stand off on purpose (WINDS.proud, a share of `cuts`; 0 where it is not asked for). */
const touch = (plant) => { const c = plant.strands[0]?.strand.c; return 0.0015 + (c ? c.proud * c.cuts : 0); };

/**
 * Every point of every stem of a plant: { g, i, borne: how far its skin is from the nearest other wood's (or the ground), deep: how far it is inside the wood of tree or fence (below 0: clear), on: what the plant says bears it,
 * back: how far along the stem it is to the nearest place that is held }
 */
function measured(plant) {
  const wood = plant.poles.map((q) => boxed(q.name, q.points, q.radii)), vines = plant.strands.map((g) => boxed(g.strand.key, g.points, g.radii)), out = [];
  for (const g of plant.strands) {
    const own = g.points.map((p, i) => {
      const r = g.radii[i]; let near = p.y - r, deep = -Infinity; for (const w of wood) if (inside(w, p)) { const d = toSkin(p, w.points, w.radii) - r; near = Math.min(near, d); deep = Math.max(deep, -d); }
      for (const v of vines) if (v.name !== g.strand.key && inside(v, p)) near = Math.min(near, toSkin(p, v.points, v.radii) - r);
      const bark = g.on[i]?.swell; if (bark && g.strand.level > 1) { const [s, a] = placeAt(g.on[i], p, g.out[i]), R = g.on[i].thick(s), skin = toSkin(p, g.on[i].points, g.on[i].radii) - r - R * (bark(s, a) - 1); near = Math.min(near, Math.abs(skin)); } // (a young one lies on the bark as it has swollen over the old)
      return { g, i, borne: near, deep, on: g.on[i], r };
    });
    const held = own.filter((m) => m.borne < touch(plant)).map((m) => g.u[m.i]); for (const m of own) m.back = held.reduce((least, u) => Math.min(least, Math.abs(u - g.u[m.i])), Infinity); out.push(...own);
    for (let i = 1; i < g.points.length; i++) if (!g.on[i] && !g.on[i - 1]) { const p = g.points[i].clone().lerp(g.points[i - 1], 0.5), r = g.radii[i]; let deep = -Infinity; for (const w of wood) if (inside(w, p)) deep = Math.max(deep, r - toSkin(p, w.points, w.radii)); out.push({ g, i, borne: 0, back: 0, deep, on: null, r }); } // (and the middle of every piece that goes through the open)
  }
  return out;
}

test('a shoot bows as a beam does: little where it is short and stout, down to the plumb line where it is long and thin', () => {
  const E = 3.4e9, beam = (long, r, rise = 0, n = 40) => { const h = long / n, stiff = Array(n).fill((E * Math.PI * r ** 4) / 4), load = Array(n).fill(G * h * 950 * Math.PI * r * r); return { th: bow(rise, h, stiff, load, Array(n).fill(0)), h, stiff, load }; };
  // a little bent, it is the beam of the textbook: w L^4 / 8 E I at its end
  { const long = 0.4, r = 0.003, { th, h } = beam(long, r), sag = -th.reduce((s, a) => s + Math.sin(a) * h, 0), book = (G * 950 * Math.PI * r * r * long ** 4) / (8 * E * Math.PI * r ** 4 / 4); assert.ok(Math.abs(sag / book - 1) < 0.04, `${(sag * 1000).toFixed(2)} mm, by the book ${(book * 1000).toFixed(2)}`); }
  // much bent, the moment at every joint is that of all that hangs beyond it
  for (const [long, r, rise] of [[1.5, 0.0015, 0.6], [2.5, 0.0012, 1.2], [1, 0.0025, -0.3], [0.6, 0.001, 1.4]]) {
    const { th, h, stiff, load } = beam(long, r, rise), x = [0]; for (const a of th) x.push(x.at(-1) + Math.cos(a) * h);
    for (let i = 1; i < th.length; i++) { let moment = 0; for (let j = i; j < th.length; j++) moment += load[j] * (x[j + 1] - x[i]); assert.ok(Math.abs((stiff[i] * (th[i] - th[i - 1])) / h + moment) < 0.02 * Math.max(moment, 1e-4) + 2e-5, `joint ${i} of a shoot of ${long} m`); }
    if (long > 2) assert.ok(th.at(-1) < -1.4, 'its end hangs');
  }
});

test('the thicker a stem is against what it winds round, the steeper it goes', () => {
  const deg = (R, r) => (steepness(R, r) * 180) / Math.PI; assert.ok(deg(0.06, 0.01) > 43 && deg(0.06, 0.01) < 53, 'as on the photographs: 2 cm round 12'); assert.ok(deg(0.02, 0.0015) > 20 && deg(0.02, 0.0015) < 40); assert.ok(deg(0.003, 0.003) > 60 && deg(0.003, 0.003) < 70);
  assert.ok(deg(0.05, 0.002) < deg(0.05, 0.005) && deg(0.05, 0.005) < deg(0.05, 0.02));
});

/**
 * Every stem but its own foot: how far it is inside what tree or fence is made of, on places that something bears how far off that, and how far from its nearest hold. Returns what share of those places lies right on what bears it.
 * Where the old stems are nearly as thick as the tree itself, a rope of them, the bridges from one to the next are as long and as high as they are thick.
 */
function lies(plant, on, name) {
  const thick = Math.max(...plant.strands.filter((g) => g.strand.level === 1).map((g) => g.radii[0]), 0), high = Math.max(0.013, 1.9 * thick), long = Math.max(0.14, 18 * thick); let places = 0, close = 0; for (const m of measured(plant)) {
    const { g, i, r } = m, at = () => `${name}: ${g.strand.key} at ${g.u[i].toFixed(2)} m`; if (g.u[i] < 0.03 || g.points[i].y < r + 0.01) continue;
    assert.ok(m.deep < (on === 'tree' ? 0.62 * r : 0) + 0.0055, `${at()}: ${(m.deep * 1000).toFixed(1)} mm in the wood (it is ${(r * 2000).toFixed(1)} thick)`); // (into living bark it sinks with the years)
    if (!m.on?.points) continue; places++; if (m.borne < touch(plant)) { close++; continue; }
    // where it goes over another it bridges a little way before and behind that, as a taut stem does: a finger's breadth, and no more of it than there is to cross
    assert.ok(m.back < long && m.borne < high, `${at()}: ${(m.borne * 1000).toFixed(1)} mm off everything, ${(m.back * 100).toFixed(0)} cm from its nearest hold`);
  }
  return places ? close / places : 1;
}

// every dial at its two ends, as the app sets them (src/species/twiner-controls.js), one after the other
const dials = (s) => [...s.controls, ...s.advancedControls].filter((d) => d.min !== undefined && !/^(leafLong|leafEvery|fruit|fruitSize|flowers|headSize)$/.test(d.key)), ends = (s) => WHERE.flatMap((on) => dials(s).filter((d) => !d.only || d.only.climbs.includes(on)).flatMap((d) => [d.min, d.max].map((v) => ({ on, key: d.key, v }))));
for (const species of [orientalBittersweet, japaneseHoneysuckle]) test(`${species.name}: at every end of every dial the stems still lie on what they wind round, and none is in the wood`, () => {
  let looked = 0; for (const [n, { on, key, v }] of ends(species).entries()) {
    const T = applySpeciesControls(species, { ...controlsFromSpecies(species), climbs: on, [key]: v }), seed = 1 + (n % 5), plant = generateTwiner(T.params, new Rng(`Winding:${seed}`)), share = lies(plant, on, `${on} ${seed}, ${key} ${v}`); if (plant.strands.length) looked++;
    assert.ok(share > (key === 'thick' ? 0.7 : 0.86), /* (at its upper end an arm's thickness round a sapling or a wire) */ `${on} ${seed}, ${key} ${v}: ${(100 * share).toFixed(1)} % of the places lie on what bears them`);
  }
  assert.ok(looked > 40, `${looked} plants looked at`);
});

for (const species of [orientalBittersweet, japaneseHoneysuckle]) test(`${species.name}: between its rings, too, a stem is to be seen all along what it winds round`, () => {
  for (const on of WHERE) for (const seed of [1, 2, 3]) {
    const T = applySpeciesControls(species, { ...controlsFromSpecies(species), climbs: on }), plant = generateTwiner(T.params, new Rng(`${T.name}:${seed}`)); let all = 0, gone = 0; for (const g of plant.strands) for (let i = 1; i < g.points.length; i++) {
      const pole = g.on[i]; if (!pole?.points || pole !== g.on[i - 1]) continue; const r = (g.radii[i] + g.radii[i - 1]) / 2, stands = toSkin(g.points[i].clone().lerp(g.points[i - 1], 0.5), pole.points, pole.radii); all++; if (stands < -0.3 * r) gone++; // (a slight one has three sides, and a flat one is half its radius from its middle)
    }
    assert.ok(all > 100 && gone < 0.02 * all, `${on} ${seed}: of ${all} pieces ${gone} are out of sight in the wood`);
  }
});

test('Japanese Honeysuckle: no shoot in the open goes through tree or fence, wherever along it one looks', () => { // (WINDS.wary)
  const species = japaneseHoneysuckle; for (const on of WHERE) for (const seed of [1, 2, 3]) {
    const T = applySpeciesControls(species, { ...controlsFromSpecies(species), climbs: on }), plant = generateTwiner(T.params, new Rng(`${T.name}:${seed}`)), wood = plant.poles.map((q) => boxed(q.name, q.points, q.radii)); let all = 0, through = 0, most = 0;
    for (const g of plant.strands) for (let i = 1; i < g.points.length; i++) { if (g.on[i] || g.on[i - 1] || g.u[i] < 0.05) continue; all++; let deep = -Infinity; for (let k = 0; k <= 10; k++) { const p = g.points[i - 1].clone().lerp(g.points[i], k / 10); for (const w of wood) if (inside(w, p)) deep = Math.max(deep, g.radii[i] - toSkin(p, w.points, w.radii)); } if (deep > 0.002) through++; most = Math.max(most, deep); }
    assert.ok(all > 1000 && through < 0.002 * all && most < 0.009, `${on} ${seed}: ${through} of ${all} pieces, the deepest ${(most * 1000).toFixed(1)} mm`);
  }
});

for (const species of ['orientalBittersweet', 'japaneseHoneysuckle']) test(`${SPECIES[species].name}: farther off its leaves thin evenly: the middle of a fence or a trunk keeps its share as the two ends do`, () => {
  for (const [climbs, axis] of [['rails', 0], ['wires', 0], ['tree', 1]]) {
    const lod = generate({ species, seed: 2, controls: { climbs } }).group.getObjectByProperty('isLOD', true), places = lod.levels.slice(0, 3).map(({ object }) => { const at = []; object.traverse((m) => { if (m.isInstancedMesh && m.name === 'foliage') for (let i = 0; i < m.count; i++) at.push(m.instanceMatrix.array[i * 16 + 12 + axis]); }); return at.sort((a, b) => a - b); });
    const near = places[0], lo = near[Math.floor(0.03 * near.length)], hi = near[Math.floor(0.97 * near.length)], share = (at, k) => at.filter((v) => v >= lo + (k * (hi - lo)) / 5 && v < lo + ((k + 1) * (hi - lo)) / 5).length / at.length; assert.ok(near.length > 1000);
    for (const [i, far] of places.entries()) for (let k = 0; i && k < 5; k++) assert.ok(Math.abs(share(far, k) / share(near, k) - 1) < 0.2, `${climbs}, level ${i}, fifth ${k + 1} of it: ${(100 * share(far, k)).toFixed(0)} % of its leaves, near by ${(100 * share(near, k)).toFixed(0)}`);
  }
});

for (const on of ['thicket', 'ground']) test(`${on}: ten vines that find nothing to climb: none is in the ground, their canes and hoops are borne at their feet, and whatever lies on one of its kind goes round it`, () => {
  for (const seed of SEEDS) for (const age of [0.4, 1]) {
    const plant = grown(seed, { on, age, width: 2.4, starts: 12 }), all = plant.strands; assert.ok(all.length > 8, `${on} ${seed} at ${age}: ${all.length} stems`);
    for (const g of all) {
      for (const [i, p] of g.points.entries()) if (g.u[i] > 0.05) assert.ok(p.y > 0.55 * g.radii[i], /* (a stem of years has sunk a little into the litter it lies on) */ `${on} ${seed} at ${age}: ${g.strand.key} is ${((g.radii[i] - p.y) * 1000).toFixed(1)} mm in the ground at ${g.u[i].toFixed(2)} m`);
      for (let i = 1; i < g.points.length; i++) assert.ok(g.points[i].distanceTo(g.points[i - 1]) < 0.16, `${on} ${seed}: ${g.strand.key} has a gap`);
      if (g.strand.parent) { const host = all.find((h) => h.strand === g.strand.parent); assert.ok(host, `${g.strand.key} hangs on nothing`); assert.ok(toSkin(g.points[0], host.points, host.radii) < 0.004 + g.radii[0], `${on} ${seed} at ${age}: ${g.strand.key} begins off the stem that bears it`); }
    }
    for (const m of measured(plant)) if (m.on?.points && m.g.u[m.i] > 0.05) assert.ok(m.borne < 0.006 || m.back < 0.14, `${on} ${seed} at ${age}: ${m.g.strand.key} hangs ${(m.borne * 1000).toFixed(1)} mm off what it goes round`);
  }
});

for (const on of WHERE) {
  test(`${on}: ten vines, young and old: every stem lies on what it winds round, and none is in the wood`, () => {
    const shares = []; for (const seed of SEEDS) for (const age of [0.3, 0.7, 1]) { const plant = grown(seed, { on, age }); assert.ok(plant.strands.length >= 3, `${on} ${seed} at ${age}: ${plant.strands.length} stems`); shares.push(lies(plant, on, `${on} ${seed} at ${age}`)); }
    const mean = shares.reduce((a, b) => a + b) / shares.length; assert.ok(mean > 0.92, `${(100 * mean).toFixed(1)} % of the places lie on what bears them`);
  });

  test(`${on}: what stands free hangs as its weight and stiffness say`, () => {
    let free = 0; for (const seed of SEEDS) for (const age of [0.4, 0.8, 1]) { const plant = grown(seed, { on, age }), wood = [...plant.poles.map((q) => boxed(q.name, q.points, q.radii)), ...plant.strands.map((g) => ({ ...boxed(g.strand.key, g.points, g.radii), of: g.strand }))]; for (const g of plant.strands) {
      const leg = g.strand.legs.find((l) => l.kind === 'free' && l.u0 < g.reach); if (!leg) continue; let from = 0; while (from < g.u.length && g.u[from] < leg.u0 - 1e-6) from++; if (g.on.slice(from).some((b) => b)) continue; // (its end lies on the ground)
      if (g.points.some((p, i) => g.u[i] > leg.u0 + 0.06 && wood.some((w) => w.name !== g.strand.key && w.of?.parent !== g.strand && inside(w, p) && toSkin(p, w.points, w.radii) - g.radii[i] < 0.03))) continue; // (it leans on something on its way, or is pushed aside by it)
      const P = g.points.slice(Math.max(0, from - 1)), R = g.radii.slice(Math.max(0, from - 1)), n = P.length - 1; if (n < 4) continue; const leaves = WINDS.leaf.weight / WINDS.leaf.every; free++;
      const seg = P.slice(1).map((p, i) => p.clone().sub(P[i])), th = seg.map((s) => Math.asin(Math.max(-1, Math.min(1, s.y / s.length())))), end = seg.reduce((s, v) => s + v.length(), 0); let gone = seg[0].length();
      for (let i = 1; i < n; i++) {
        const ahead = seg[i].clone().setY(0).normalize(); let moment = 0; for (let j = i; j < n; j++) moment += G * seg[j].length() * (950 * Math.PI * R[j] ** 2 + leaves) * P[j + 1].clone().sub(P[i]).dot(ahead);
        const h = (seg[i].length() + seg[i - 1].length()) / 2, bends = (th[i] - th[i - 1]) / h, should = -moment / ((WINDS.stiff * Math.PI * R[i] ** 4) / 4), left = end - gone; gone += seg[i].length();
        if (end - left > 0.11 && Math.abs(th[i]) < 1.35) assert.ok( /* (in its first hand's breadth it comes out from among the others) */Math.abs(bends - should) < 1.6 + 0.25 * Math.abs(should) + (left < 0.24 ? 5.5 : 0), `${on} ${seed} at ${age}: ${g.strand.key}, ${left.toFixed(2)} m from its tip, bends ${bends.toFixed(1)} a metre where its load asks for ${should.toFixed(1)}`);
      }
    } }
    assert.ok(free > 60, `${free} free shoots looked at`);
  });

  test(`${on}: all of them go round the same way, to the right or to the left`, () => {
    for (const hand of [1, -1]) for (const seed of SEEDS.slice(0, 4)) for (const { strand } of grown(seed, { on, hand, age: 1 }).strands) for (const leg of strand.legs) if (leg.kind === 'wind') {
      const a = leg.at[0], b = leg.at.at(-1); if (Math.abs(b.s - a.s) < 0.12) continue; assert.ok(((b.a - a.a) / (b.s - a.s)) * hand > 0, `${on} ${seed}: ${strand.key} goes the other way`);
    }
  });

  test(`${on}: one and the same vine grows: what stands stays where it is, new wood comes at the tips`, () => {
    for (const seed of SEEDS.slice(0, 5)) {
      let before = null; for (let age = 0.2; age <= 1.0001; age += 0.04) {
        const now = new Map(grown(seed, { on, age }).strands.map((g) => [g.strand.key, g])); if (before) for (const [key, g] of before) {
          const h = now.get(key); assert.ok(h, `${on} ${seed} at ${age.toFixed(2)}: ${key} has gone`); assert.ok(h.reach >= g.reach - 1e-6, `${key} has got shorter`);
          for (let i = 0; i < g.points.length; i += 3) { if (!g.on[i]?.points || before.has(g.on[i].name)) continue; /* (what goes round a shoot in the open bows with it) */ let k = 0; while (k < h.u.length - 2 && h.u[k + 1] < g.u[i]) k++; const f = Math.max(0, Math.min(1, (g.u[i] - h.u[k]) / Math.max(1e-9, h.u[k + 1] - h.u[k]))), p = h.points[k].clone().lerp(h.points[k + 1], f); assert.ok(p.distanceTo(g.points[i]) < 0.02, `${on} ${seed} at ${age.toFixed(2)}: ${key} at ${g.u[i].toFixed(2)} m moved by ${(p.distanceTo(g.points[i]) * 1000).toFixed(0)} mm`); assert.ok(h.radii[k] > g.radii[i] - 4e-4, `${key} has got thinner`); }
        } before = now;
      }
    }
  });
}
