// The ferns that cover the ground from a creeping root (core/fern-patch.js): patches of fronds that rise one by one or a few together, every leaflet its own, none through its neighbour.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { SPECIES, generate } from '../src/api/seedthree.js';
import { featherAt } from '../src/core/fern-patch.js';

const root = fileURLToPath(new URL('../', import.meta.url)), DEG = 180 / Math.PI;
// what each of them promises: fronds that rise together, how long (m), how high the patch stands, pairs of leaflets, how short its lowest leaflets are against its longest
const FERNS = {
  newYorkFern: { recipe: 'new_york_fern_leaflets', tuft: [1, 6], long: [0.25, 0.8], high: [0.25, 0.75], pairs: [14, 32], lowest: [0, 0.2] },
  sensitiveFern: { recipe: 'sensitive_fern_leaflets', tuft: [1, 2], long: [0.3, 1], high: [0.4, 1], pairs: [6, 10], lowest: [0.7, 1] },
  hayScentedFern: { recipe: 'hay_scented_fern_leaflets', tuft: [1, 2], long: [0.35, 1.1], high: [0.4, 1], pairs: [14, 32], lowest: [0.6, 1] },
};
const leaves = (level) => { let m = null; level.object.traverse((o) => { if (o.isMesh && /_leaves$/.test(o.name)) m = o; }); return m; };
const patch = (species, seed, controls = {}, lod = {}) => { const made = generate({ species, seed, controls, lod }), meshes = made.group.levels.map(leaves); return { ...made, meshes, plan: meshes[0].userData.plan, ground: SPECIES[species].plantSink }; };
const tris = (m) => m.geometry.index.count / 3, mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, ends = (key, k) => { const c = [...SPECIES[key].controls, ...SPECIES[key].advancedControls].find((d) => d.key === k); return [c.min, c.max]; };

for (const [key, want] of Object.entries(FERNS)) {
  const name = SPECIES[key].name;

  test(`${name}: its pictures are there and come from CC0 photographs`, () => {
    for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/${want.recipe}_${map}.png`), map);
    const { photos } = JSON.parse(readFileSync(`${root}scripts/texture/recipes/${want.recipe}.json`, 'utf8')); assert.ok(Object.values(photos).length >= 3 && Object.values(photos).every((p) => p.license === 'CC0' && /observations\/\d{4,}/.test(p.page)));
  });

  test(`${name}: a patch out of a creeping root, as many fronds as its dial says, each node clear of the next, no two alike`, () => {
    const sums = new Set();
    for (const seed of [1, 2, 3, 4, 5]) {
      const { plan, group } = patch(key, seed), { wide, dense } = SPECIES[key].foliage.patch, size = plan.fronds.length / (dense * Math.PI * (wide / 2) ** 2); assert.ok(size > 0.7 && size < 1.35, `seed ${seed}: ${plan.fronds.length} fronds`);
      const near = plan.nodes.map((a, i) => Math.min(...plan.nodes.filter((_, j) => j !== i).map((b) => Math.hypot(a.x - b.x, a.z - b.z)))); assert.ok(Math.min(...near) > 0.04, `two nodes ${Math.min(...near).toFixed(3)} m apart`);
      for (const n of plan.nodes) assert.ok(n.many >= want.tuft[0] && n.many <= want.tuft[1], `${n.many} at a node`);
      const long = plan.fronds.map((f) => f.L); assert.ok(Math.min(...long) > want.long[0] && Math.max(...long) < want.long[1], `${Math.min(...long).toFixed(2)} to ${Math.max(...long).toFixed(2)} m`); assert.equal(new Set(long.map((l) => l.toFixed(5))).size, long.length);
      const p = leaves(group.levels[0]).geometry.attributes.position; let high = 0; for (let i = 0; i < p.count; i++) high = Math.max(high, p.getY(i)); assert.ok(high > want.high[0] && high < want.high[1], `${high.toFixed(2)} m high`); sums.add(long.join());
    }
    assert.equal(sums.size, 5, 'another seed, another patch');
  });

  test(`${name}: every leaflet stands on its midrib, and the lowest are as short as they should be`, () => {
    for (const seed of [2, 6]) {
      const { plan } = patch(key, seed);
      for (const [i, f] of plan.fronds.entries()) {
        const mine = plan.leaflets.filter((l) => l.frond === i && !l.tip), pairs = 1 + Math.max(...mine.map((l) => l.k)), longest = Math.max(...mine.map((l) => l.size)); assert.ok(pairs >= want.pairs[0] && pairs <= want.pairs[1], `${pairs} pairs`);
        const low = mean(mine.filter((l) => l.k === 0).map((l) => l.size)) / longest; assert.ok(low >= want.lowest[0] && low <= want.lowest[1], `the lowest are ${low.toFixed(2)} of the longest`);
        for (const l of mine) { // its foot against the midrib as the near level draws it, straight from ring to ring
          let off = Infinity; for (let k = 1; k < f.rings.length; k++) { const [a, b] = [f.rings[k - 1], f.rings[k]].map((s) => { const x = Math.min(29.999, (s / f.L) * 30), j = Math.floor(x); return f.P[j].clone().lerp(f.P[j + 1], x - j); }), d = b.clone().sub(a), t = Math.max(0, Math.min(1, ((l.foot[0] - a.x) * d.x + (l.foot[1] - a.y) * d.y + (l.foot[2] - a.z) * d.z) / d.lengthSq())); off = Math.min(off, Math.hypot(a.x + d.x * t - l.foot[0], a.y + d.y * t - l.foot[1], a.z + d.z * t - l.foot[2])); }
          assert.ok(off < 0.0025, `seed ${seed}: a leaflet ${(off * 1000).toFixed(1)} mm beside its stalk`);
        }
      }
    }
  });

  test(`${name}: nothing but the stalks' feet goes into the ground, for fifteen seeds, in every season, at the ends of every dial`, () => {
    const look = (seed, controls = {}) => { const { meshes, plan, ground } = patch(key, seed, controls); for (const [k, m] of meshes.entries()) { const p = m.geometry.attributes.position; let low = Infinity, deep = Infinity; for (let i = 0; i < p.count; i++) { const y = p.getY(i) - ground; deep = Math.min(deep, y); if (y < 0) { const x = p.getX(i), z = p.getZ(i); if (Math.min(...[...plan.fronds.map((f) => f.foot), ...plan.crooks.map((c) => c.rings[0].p), ...plan.spikes.map((k) => ({ x: k.foot[0], z: k.foot[2] }))].map((f) => Math.hypot(f.x - x, f.z - z))) > 0.02) low = Math.min(low, y); } } assert.ok(low === Infinity, `seed ${seed}, level ${k}, ${JSON.stringify(controls)}: ${(low * 1000).toFixed(1)} mm`); assert.ok(deep > -0.03 && deep < 0, `a foot ${(deep * 1000).toFixed(0)} mm deep`); } };
    for (let seed = 1; seed <= 15; seed++) look(seed); for (const season of [0, 2, 3]) look(3, { season });
    for (const c of [...SPECIES[key].controls, ...SPECIES[key].advancedControls]) if (!c.dropdown && c.key !== 'patch') for (const v of [c.min, c.max]) look(4, { [c.key]: v }); look(5, { patch: ends(key, 'patch')[0] });
  });

  test(`${name}: hardly a leaflet runs through another frond`, () => {
    const shares = [1, 2, 3, 7, 9].map((seed) => {                             // midrib by midrib against the other fronds' sheets, counted afresh from the drawn leaflets
      const { plan } = patch(key, seed), P = (l, v, u) => Array.from(featherAt(l, v, u, 1, new Float64Array(6)).slice(0, 3)), all = plan.leaflets.map((l) => { const [[, a0, b0], [v1, a1, b1]] = l.cell.hull, q = [P(l, l.fv, a0 * 0.8 + l.fu * 0.2), P(l, l.fv, b0 * 0.8 + l.fu * 0.2), P(l, v1, a1 * 0.8 + l.fu * 0.2), P(l, v1, b1 * 0.8 + l.fu * 0.2), P(l, 1, l.fu)], r = [P(l, l.fv + 0.04, l.fu), P(l, v1, l.fu), P(l, 1, l.fu)], c = [...q, ...r]; return { l, q, r, lo: [0, 1, 2].map((k) => Math.min(...c.map((p) => p[k]))), hi: [0, 1, 2].map((k) => Math.max(...c.map((p) => p[k]))) }; });
      const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const through = (p, q, a, b, c) => { const n = cross(sub(b, a), sub(c, a)), s = dot(sub(p, a), n), t = dot(sub(q, a), n); if (s * t >= 0) return false; const m = s / (s - t), x = [0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * m); return [[a, b], [b, c], [c, a]].every(([u, v]) => dot(cross(sub(v, u), sub(x, u)), n) >= 0); };
      let cut = 0; for (const A of all) if (all.some((B) => B.l.frond !== A.l.frond && [0, 1, 2].every((k) => A.lo[k] <= B.hi[k] && A.hi[k] >= B.lo[k]) && [[0, 1, 3], [0, 3, 2], [2, 3, 4]].some(([i, j, k]) => [0, 1].some((e) => through(A.r[e], A.r[e + 1], B.q[i], B.q[j], B.q[k]))))) cut++;
      return cut / all.length;
    });
    assert.ok(mean(shares) < 0.012 && Math.max(...shares) < 0.03, shares.map((s) => `${(s * 100).toFixed(1)} %`).join(', '));
  });

  test(`${name}: three levels, the same fronds with fewer triangles, inside the budget`, () => {
    const n = [0, 1, 2].map((k) => mean([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => tris(patch(key, seed).meshes[k])))); assert.ok(n[0] <= 12000 && n[1] <= 6000 && n[2] <= 2000 && n[2] > 300, n.map(Math.round).join(' / '));
    const { meshes, plan } = patch(key, 3), box = meshes.map((m) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox; }); for (const k of [1, 2]) for (const e of ['min', 'max']) for (const a of ['x', 'y', 'z']) assert.ok(Math.abs(box[k][e][a] - box[0][e][a]) < 0.035, `level ${k}: ${e} ${a} ${box[k][e][a].toFixed(3)} against ${box[0][e][a].toFixed(3)}`);
    const leaf = plan.leaflets.filter((l) => !l.tip), sheet = (m) => { const p = m.geometry.attributes.position.array, i = m.geometry.index.array; let s = 0; for (let q = 0; q < i.length; q += 3) { const [a, b, c] = [i[q] * 3, i[q + 1] * 3, i[q + 2] * 3], u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]]; s += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; } return s; };
    assert.ok(leaf.length > 200 && sheet(meshes[1]) > sheet(meshes[0]) * 0.8 && sheet(meshes[2]) > sheet(meshes[0]) * 0.75, meshes.map((m) => sheet(m).toFixed(3)).join(' / '));
  });

  test(`${name}: its year: coils in April, green in June, fading in September, and in November dead and down`, () => {
    const at = (season) => patch(key, 4, { season }), S = SPECIES[key].foliage.leaflets, april = at(0).plan, june = at(1).plan, autumn = at(2).plan, late = at(3), green = new Set([...S.green, ...(S.low ?? []), ...(S.small ?? []), ...(S.tiny ?? []), S.tips[0]]);
    assert.ok(april.crooks.length > june.fronds.length * 0.7 && june.crooks.length === 0); for (const { rings } of april.crooks) { const coil = rings.filter((r) => r.coiled); assert.ok(coil[0].r > coil.at(-1).r * 2 && coil[0].p.distanceTo(coil.at(-1).p) < 0.04, 'a coil that narrows to its middle'); }
    assert.ok(june.leaflets.every((l) => green.has(l.cell)), 'all green'); assert.equal(june.fronds.length, autumn.fronds.length); assert.ok(autumn.fronds.some((f) => f.state === 0) && autumn.fronds.some((f) => f.state === 1) && autumn.fronds.some((f) => f.state === 2));
    const dead = late.plan.fronds.filter((f) => f.state === 2), top = (f) => Math.max(...f.P.map((p) => p.y)); assert.ok(dead.length > late.plan.fronds.length * 0.75); assert.ok(mean(dead.map(top)) < mean(june.fronds.map(top)) * 0.7, 'the dead ones have sunk down');
  });

  test(`${name}: its dials do what they say, and in the wind each frond sways from a foot that stands still`, () => {
    const reach = (p) => Math.max(...p.nodes.map((n) => Math.hypot(n.x, n.z))), at = (c) => patch(key, 5, c).plan; assert.ok(reach(at({ patch: 1.6 })) > reach(at({ patch: 0.6 })) * 1.6); const [thin, thick] = [12, 90].map((dense) => at({ dense }).fronds.length); assert.ok(thick > thin * 5, `${thin}, ${thick}`);
    assert.ok(mean(at({ frondLength: 0.7 }).fronds.map((f) => f.L)) > mean(at({ frondLength: 0.35 }).fronds.map((f) => f.L)) * 1.6); const bend = (p) => mean(p.fronds.map((f) => f.T[0].angleTo(f.T.at(-1)) * DEG)); assert.ok(bend(at({ arching: 120 })) > bend(at({ arching: 20 })) + 30);
    const { fronds, leaflets } = at({}); for (const f of fronds) assert.ok(f.sway(0) < 1e-6); assert.ok(leaflets.filter((l) => l.tip && fronds[l.frond].touch === 1).every((l) => l.sway > 0.04 && l.sway < 0.4)); assert.ok(new Set(leaflets.map((l) => l.anchor.map((v) => v.toFixed(2)).join())).size >= fronds.length - 1, 'out of step');
  });
}

test('Sensitive Fern: its upper leaflets are joined to one piece that bends with its midrib, and its bead stalks stand stiff through the winter', () => {
  const at = (controls) => patch('sensitiveFern', 6, controls).plan, june = at({}), S = SPECIES.sensitiveFern.foliage.leaflets;
  for (const [i, f] of june.fronds.entries()) {
    const top = june.leaflets.find((l) => l.frond === i && l.tip), foot = featherAt(top, top.fv, top.fu, 1, new Float64Array(6)), end = featherAt(top, 1, top.fu, 1, new Float64Array(6)); assert.equal(top.cell, S.tips[0]); assert.ok(top.w > f.L * 0.2, 'as broad as a hand');
    const on = f.P[Math.round(((f.L - f.tip) / f.L) * 30)]; assert.ok(Math.hypot(foot[0] - on.x, foot[1] - on.y, foot[2] - on.z) < 0.03, 'it begins where the free leaflets end'); assert.ok(Math.hypot(end[0] - f.P.at(-1).x, end[1] - f.P.at(-1).y, end[2] - f.P.at(-1).z) < 0.004, 'and ends with the frond');
  }
  assert.equal(at({ beads: 0 }).spikes.length, 0); assert.ok(at({ beads: 0.6 }).spikes.length > june.spikes.length * 3); const winter = at({ season: 3 }); assert.ok(winter.spikes.length >= 5 && winter.fronds.every((f) => f.state === 2));
  for (const k of winter.spikes) { assert.ok(k.high > 0.18 && k.high < 0.55 && Math.hypot(...k.dir) < 0.15, 'upright'); assert.ok(k.branches.length >= 10 && k.branches.every((b) => b.g > 0.6 && b.long > 0.012 && b.long < 0.06)); assert.ok(k.high > Math.max(...winter.fronds.map((f) => f.P.at(-1).y)) * 0.6, 'above the fallen leaves'); }
});

// ---- the maidenhair, a half-ring of fingers on a black stalk (core/fern-fan.js)
const FAN = 'maidenhairFern', near = (points, p) => { let best = Infinity; for (let k = 1; k < points.length; k++) { const a = points[k - 1], d = points[k].clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(d) / d.lengthSq())); best = Math.min(best, a.clone().addScaledVector(d, t).distanceTo(p)); } return best; };

test('Maidenhair Fern: its pictures are there and come from CC0 photographs', () => {
  for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/maidenhair_fern_leaflets_${map}.png`), map);
  assert.ok(Object.values(JSON.parse(readFileSync(`${root}scripts/texture/recipes/maidenhair_fern_leaflets.json`, 'utf8')).photos).every((p) => p.license === 'CC0' && /observations\/\d{4,}/.test(p.page)));
});

test('Maidenhair Fern: every fan is a stalk, two arms and a half-ring of fingers held out level, the longest in front; every finger grows from an arm, every leaflet from a finger', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const { plan } = patch(FAN, seed), { wide, dense } = SPECIES[FAN].foliage.patch, share = plan.fans / (dense * Math.PI * (wide / 2) ** 2); assert.ok(share > 0.6 && share < 1.4, `seed ${seed}: ${plan.fans} fans`); assert.equal(plan.stems.length, plan.fans * 3);
    let first = 0; for (let n = 0; n < plan.fans; n++) {
      const [stalk, right, left] = plan.stems.slice(n * 3, n * 3 + 3), top = stalk.points.at(-1), mine = []; while (first < plan.fronds.length && Math.min(near(right.points, plan.fronds[first].P[0]), near(left.points, plan.fronds[first].P[0])) < 0.0015) mine.push(plan.fronds[first++]);
      assert.ok(mine.length >= 5 && mine.length <= 16, `${mine.length} fingers`); assert.ok(right.points[0].distanceTo(top) < 1e-9 && left.points[0].distanceTo(top) < 1e-9, 'the arms leave the stalk where it ends');
      const turns = mine.map((f) => Math.atan2(f.T[0].z, f.T[0].x)).sort((a, b) => a - b), gaps = turns.map((t, k) => (k ? t - turns[k - 1] : t + 2 * Math.PI - turns.at(-1))); assert.ok(2 * Math.PI - Math.max(...gaps) > 3.4, 'more than half a ring');
      const rise = mean(mine.map((f) => Math.abs(90 - f.T[0].angleTo({ x: 0, y: 1, z: 0, dot: (v) => v.y, lengthSq: () => 1 }) * DEG || 0))); assert.ok(!(rise > 30), `${rise.toFixed(0)} degrees off the level`); assert.ok(Math.max(...mine.map((f) => f.L)) > Math.min(...mine.map((f) => f.L)) * 1.5);
    }
    assert.equal(first, plan.fronds.length, 'no finger without an arm');
    for (const l of plan.leaflets) { const f = plan.fronds[l.frond], at = f.rings.map((s) => { const x = Math.min(29.999, (s / f.L) * 30), j = Math.floor(x); return f.P[j].clone().lerp(f.P[j + 1], x - j); }); assert.ok(near(at, f.P[0].clone().set(...l.foot)) < 0.002, 'a leaflet beside its finger'); }
  }
});

test('Maidenhair Fern: no finger runs through another fan, and nothing but the stalks\' feet goes into the ground', () => {
  let cut = 0, all = 0; for (let seed = 1; seed <= 15; seed++) { const { plan } = patch(FAN, seed); cut += plan.fronds.filter((f) => f.cut).length; all += plan.fronds.length; } assert.ok(cut / all < 0.02, `${cut} of ${all}`);
  const look = (seed, controls = {}) => { const { meshes, plan, ground } = patch(FAN, seed, controls), feet = [...plan.stems.filter((_, k) => k % 3 === 0).map((s) => s.points[0]), ...plan.crooks.map((c) => c.rings[0].p)]; for (const [k, m] of meshes.entries()) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) - ground; if (y < 0) assert.ok(y > -0.03 && Math.min(...feet.map((f) => Math.hypot(f.x - p.getX(i), f.z - p.getZ(i)))) < 0.02, `seed ${seed}, level ${k}, ${JSON.stringify(controls)}: ${(y * 1000).toFixed(1)} mm`); } } };
  for (let seed = 1; seed <= 12; seed++) look(seed); for (const season of [0, 2, 3]) look(3, { season }); for (const c of [...SPECIES[FAN].controls, ...SPECIES[FAN].advancedControls]) if (!c.dropdown && c.key !== 'patch') for (const v of [c.min, c.max]) look(4, { [c.key]: v });
});

test('Maidenhair Fern: three levels inside the budget that cover the same ground, and a year of its own', () => {
  const n = [0, 1, 2].map((k) => mean([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => tris(patch(FAN, seed).meshes[k])))); assert.ok(n[0] <= 12000 && n[1] <= 6000 && n[2] <= 2000 && n[2] > 300, n.map(Math.round).join(' / '));
  const { meshes } = patch(FAN, 3), box = meshes.map((m) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox; }); for (const k of [1, 2]) for (const e of ['min', 'max']) for (const a of ['x', 'y', 'z']) assert.ok(Math.abs(box[k][e][a] - box[0][e][a]) < 0.03, `level ${k}: ${e} ${a}`);
  const at = (controls) => patch(FAN, 4, controls).plan, april = at({ season: 0 }), june = at({}), late = at({ season: 3 }), S = SPECIES[FAN].foliage.leaflets; assert.ok(april.crooks.length > 15 && june.crooks.length === 0); assert.ok(june.leaflets.every((l) => l.cell === S.tips[0] || S.green.includes(l.cell))); assert.ok(at({ season: 2 }).leaflets.some((l) => S.fading.includes(l.cell)));
  const high = (p) => mean(p.stems.filter((_, k) => k % 3 === 0).map((s) => s.points.at(-1).y)); assert.ok(high(late) < high(june) * 0.6, 'withered, they have sunk down'); assert.ok(high(at({ tall: 0.5 })) > high(at({ tall: 0.2 })) * 1.8); assert.ok(at({ fingers: 8 }).fronds.length > at({ fingers: 3 }).fronds.length * 1.8);
});

test('the sliders for the farther levels thin every one of them, and leave its fronds where they are', () => {
  for (const key of [...Object.keys(FERNS), FAN]) { const full = patch(key, 3), thin = patch(key, 3, {}, { lod1Density: 0.5, lod2Density: 0.5 }); assert.equal(tris(thin.meshes[0]), tris(full.meshes[0])); for (const k of [1, 2]) assert.ok(tris(thin.meshes[k]) < tris(full.meshes[k]) * 0.8, `${key}, level ${k}: ${tris(thin.meshes[k])} of ${tris(full.meshes[k])}`); }
});

test('the season changes what becomes of a frond, not where it stands or how long it is; those that need not give way to a fallen neighbour are June\'s, leaflet for leaflet', () => {
  for (const key of Object.keys(FERNS)) for (const seed of [2, 5]) {
    const june = patch(key, seed).plan, late = patch(key, seed, { season: 2 }).plan, place = (f) => f.foot.toArray().map((v) => v.toFixed(5)).join(), whole = (p, i) => p.leaflets.filter((l) => l.frond === i).map((l) => [...l.foot, ...l.lean].map((v) => v.toFixed(5)).join()).join(), then = new Map(june.fronds.map((f, i) => [place(f), whole(june, i)]));
    assert.deepEqual(late.nodes.map((n) => [n.x, n.z, n.many]), june.nodes.map((n) => [n.x, n.z, n.many])); const green = late.fronds.map((f, i) => [f, i]).filter(([f]) => f.state === 0), same = green.filter(([f, i]) => then.get(place(f)) === whole(late, i)).length; assert.ok(same >= green.length * 0.3, `${key} ${seed}: ${same} of ${green.length}`); const long = new Map(june.fronds.map((f) => [place(f), f.L])); for (const f of late.fronds) assert.ok(Math.abs(long.get(place(f)) - f.L) < 1e-9, 'another frond');
  }
});

test('no leaflet shows a piece of its neighbour in the atlas, and none has a loose piece of its own', async () => {
  for (const key of [...Object.keys(FERNS), FAN]) {
    const S = SPECIES[key], { data, info: { width: W, height: H } } = await sharp(`${root}assets/leaves/${S.leaf}`).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), solid = (x, y) => x >= 0 && y >= 0 && x < W && y < H && data[(y * W + x) * 4 + 3] > 107;
    for (const [name, c] of Object.entries(S.foliage.leaflets).flatMap(([n, v]) => (Array.isArray(v) ? v.flat() : [v]).map((one, i) => [`${key} ${n} ${i}`, one]))) {
      const [x0, x1] = [c.uv[0] * W, c.uv[2] * W].map(Math.round), [y0, y1] = [(1 - c.uv[3]) * H, (1 - c.uv[1]) * H].map(Math.round), w = x1 - x0, h = y1 - y0; let strange = 0;
      for (const rows of [c.rim, c.hull]) if (rows) { const pts = [...rows, [1, c.foot[0], c.foot[0]]]; for (let y = y0; y < y1; y++) { const v = (y1 - y - 0.5) / h; let i = 1; while (i < pts.length - 1 && pts[i][0] < v) i++; const g = (v - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]), [a, b] = [1, 2].map((k) => x0 + (pts[i - 1][k] + (pts[i][k] - pts[i - 1][k]) * g) * w); for (let x = Math.floor(a); x < x0 - 1; x++) strange += solid(x, y); for (let x = x1 + 1; x <= b; x++) strange += solid(x, y); } }
      assert.equal(strange, 0, `${name}: ${strange} pixels of another picture`); if (!c.widthRatio || /beads/.test(name)) continue;
      const seen = new Uint8Array(w * h), sizes = []; for (let s = 0; s < w * h; s++) { if (seen[s] || !solid(x0 + (s % w), y0 + Math.floor(s / w))) continue; const stack = [s]; let n = 0; seen[s] = 1; while (stack.length) { const q = stack.pop(), X = q % w, Y = Math.floor(q / w); n++; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const a = X + dx, b = Y + dy, t = b * w + a; if (a >= 0 && b >= 0 && a < w && b < h && !seen[t] && solid(x0 + a, y0 + b)) { seen[t] = 1; stack.push(t); } } } sizes.push(n); }
      assert.ok(sizes.sort((a, b) => b - a).slice(1).every((n) => n < 6), `${name}: loose pieces of ${sizes.slice(1)} pixels`);
    }
  }
});
