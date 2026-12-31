// Where wood leaves wood, on every tree with bark, in ten seeds and on every level: no limb's first ring stands open, no fork narrows in a step, and wherever a limb wears its bough's bark that bark is
// drawn out by no more than half as much again. Laid on by projection, as it was, it ran out into streaks in the upper corner of every steep limb.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { buildBranchGeometry, estimateBranchTriangles } from '../src/core/branch-mesh.js';
import { shrunk } from '../src/core/wood-joints.js';
import { jointsOf } from '../src/core/tree.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { SPECIES } from '../src/species/index.js';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], LEVELS = [{ radialScale: 1, ringStride: 1, bows: true }, { radialScale: 0.5, ringStride: 1 }, { radialScale: 0.3, ringStride: 2 }], TAU = Math.PI * 2;
const trees = Object.entries(SPECIES).filter(([, s]) => s.params?.length && !s.foliageType && !s.params.weather), a = new Vector3(), b = new Vector3();
/** One tree's wood as a level draws it: { geo, opts, drawn: stem id -> what buildBranchGeometry says of it, stems }. */
function woodOf(s, seed, level) {
  const stems = generateSkeleton((s.resolve ? s.resolve(s) : s).params, new Rng(`${s.name}:${seed}`)).stems, wood = stems.filter((q) => q.level < q.maxLevel); for (const q of stems) if (q.foot) q.foot.sink = s.plantSink ?? 0.2;
  const drawn = new Map(), opts = { tileWorldSize: s.tileWorldSize ?? 1.5, tileThin: s.tileThin, ...LEVELS[level], foot: level, joints: jointsOf(stems, level), drawn }; return { stems: wood, opts, drawn, geo: buildBranchGeometry(wood, opts) };
}

test('no joint stands open, no fork narrows in a step, and a bough\'s bark goes over its limbs at its own scale', () => {
  assert.ok(trees.length > 40, `${trees.length} trees`); let sides = 0, forks = 0, shown = 0, lines = 0, over = 0;
  for (const [key, s] of trees) for (const seed of SEEDS) for (const level of [0, 1, 2]) {
    const { stems, opts, drawn, geo } = woodOf(s, seed, level), P = geo.attributes.position, J = geo.attributes.aJoin, at = (i) => new Vector3().fromBufferAttribute(P, i), to = {}, where = (q) => `${key}, seed ${seed}, level ${level}, stem ${q.id}`;
    if (seed === 1) assert.equal(estimateBranchTriangles(stems, opts), geo.index.count / 3, `${key}, level ${level}: the estimate`);
    for (const q of stems) {
      const d = drawn.get(q.id); if (!d?.joint) continue; const { joint, first, ringAt, arcs, radii } = d;
      if (joint.fork) { // (a stub shorter than it is thick has no length to narrow over)
        forks++; if (q.length > joint.R) for (let i = 1; i < arcs.length && arcs[i - 1] < joint.long; i++) { const steep = Math.abs(radii[i] - radii[i - 1]) / (arcs[i] - arcs[i - 1]); assert.ok(steep < 0.53, `${where(q)}: its girth changes by ${steep.toFixed(2)} m a metre`); }
        continue;
      }
      sides++; const { skin } = drawn.get(q.parentId), n = ringAt[1] - 1, off = (p) => { skin.of(p, to); return to.out - skin.radius(to.s, to.a, to.i); };
      for (let j = 0; j < n; j++) { const open = off(at(first + j)); assert.ok(open < 0, `${where(q)}: it stands ${(open * 1000).toFixed(1)} mm open`); }
      for (let j = 0; j < n; j++) for (const corners of [[0, 1, 2], [2, 1, 3]]) {
        const ids = corners.map((k) => first + ringAt[k & 1] + j + (k >> 1)); if (Math.max(...ids.map((i) => J.getZ(i))) < 0.3) continue; // (under that no plate of it shows)
        const p = ids.map(at), outs = p.map(off), stands = Math.max(...outs); if (stands < 0.001) continue;
        const area = a.subVectors(p[1], p[0]).cross(b.subVectors(p[2], p[0])).length() / 2, wide = (((2 * area) / Math.max(p[0].distanceTo(p[1]), p[1].distanceTo(p[2]), p[2].distanceTo(p[0]))) * stands) / (stands - Math.min(0, ...outs)); shown += area;
        if (wide < 0.12 * joint.r) { lines += area; continue; } // in the very corner between the two, where there is less room on the bough than on the limb, the one bark ends in a line
        skin.of(p[0], to); const round = (TAU * skin.radius(to.s, to.a, to.i)) / skin.bark.uScale, along = 1 / skin.bark_(to.s)[1], out = 1 / Math.max(1e-6, shrunk(...p, ...ids.map((i) => [J.getX(i) * round, J.getY(i) * along])));
        assert.ok(out < 1.85, `${where(q)}: its bough's bark is drawn out ${out.toFixed(2)} times on side ${j} of ${n}`); if (out > 1.5) over += area;
      }
    }
  }
  assert.ok(sides > 9000 && forks > 9000, `${sides} limbs at a side, ${forks} at a fork`); assert.ok(over < 0.002 * shown, `${((over / shown) * 100).toFixed(2)} % of it is drawn out by more than half as much again`); assert.ok(lines < 0.16 * shown, `${((lines / shown) * 100).toFixed(0)} % of it ends in lines`);
});

test('at the seam a limb shows the very place of the bark that its bough shows there', () => {
  for (const key of ['whiteOak', 'cherry', 'princessTree', 'americanSycamore', 'boxElder']) for (const level of [0, 1]) {
    const beside = []; for (const seed of [1, 2, 3]) {
      const { stems, drawn, geo } = woodOf(SPECIES[key], seed, level), P = geo.attributes.position, J = geo.attributes.aJoin, to = {}, p = new Vector3();
      for (const q of stems) {
        const d = drawn.get(q.id); if (!d?.joint || d.joint.fork) continue; const { skin } = drawn.get(q.parentId), n = d.ringAt[1] - 1;
        for (let j = 0; j < n; j++) { const i = d.first + j; if (J.getZ(i) < 1) continue; skin.of(p.fromBufferAttribute(P, i), to); const turn = J.getX(i) / skin.bark.uScale - to.a / TAU, [v, rate] = skin.bark_(to.s); beside.push(Math.hypot((turn - Math.round(turn)) * TAU * to.out, (J.getY(i) - v) / rate) / d.joint.r); }
      }
    }
    beside.sort((x, y) => x - y); const at = (share) => beside[Math.floor((beside.length - 1) * share)]; assert.ok(beside.length > 40, `${key}: ${beside.length} corners`);
    assert.ok(at(0.5) < 0.05 && at(0.95) < 0.12 && at(1) < 0.65, `${key}, level ${level}: ${[0.5, 0.95, 1].map((k) => at(k).toFixed(3)).join(' / ')} of the limb's radius beside it`); // (a single corner farther off where the bough itself bends)
  }
});

test('in the wind a limb\'s first ring moves with the skin it stands in', () => {
  const amp = 0.35, sway = (c, t) => { const phase = c.x * 0.35 + c.z * 0.27; return Math.sin(t * 1.15 + phase) * 0.72 + Math.sin(t * 2.63 + phase * 1.9) * 0.28; }; // (wind.js, at its strongest)
  for (const key of ['whiteOak', 'cherry', 'princessTree', 'weepingWillow', 'pine']) for (const level of [0, 1]) {
    const { stems, drawn, geo } = woodOf(SPECIES[key], 4, level), P = geo.attributes.position, W = geo.attributes.aWind, C = geo.attributes.aStemCenter, to = {}, p = new Vector3(), c = new Vector3(); let seen = 0;
    for (const q of stems) {
      const d = drawn.get(q.id); if (!d?.joint || d.joint.fork) continue; const { skin } = drawn.get(q.parentId), n = d.ringAt[1] - 1;
      for (let j = 0; j < n; j++) {
        const i = d.first + j, { i: k, t, s } = skin.of(p.fromBufferAttribute(P, i), to), x = Math.max(0, Math.min(1, t)), wind = skin.winds[k] * (1 - x) + skin.winds[k + 1] * x, middle = skin.points[k].clone().lerp(skin.points[k + 1], x); c.fromBufferAttribute(C, i); seen++;
        for (const at of [0, 1, 2, 3, 4, 5]) assert.ok(Math.abs(W.getX(i) * sway(c, at) - wind * sway(middle, at)) * amp < 0.0015, `${key}, level ${level}, limb ${q.id}, ${s.toFixed(2)} m along`);
      }
    }
    assert.ok(seen >= 8, `${key}, level ${level}: ${seen} corners`);
  }
});

test('a trunk that gives off one limb after another grows slimmer without teeth', () => {
  let seen = 0; for (const [key, s] of trees) if (s.params.parting) for (const seed of SEEDS) {
    const { points, radii } = generateSkeleton((s.resolve ? s.resolve(s) : s).params, new Rng(`${s.name}:${seed}`)).stems[0]; // (its first four rings are the foot's)
    for (let i = 4; i < radii.length; i++) { const steep = Math.abs(radii[i] - radii[i - 1]) / points[i].distanceTo(points[i - 1]); assert.ok(steep < 0.42, `${key}, seed ${seed}: ${steep.toFixed(2)} m a metre at ring ${i}`); seen++; }
    for (let i = 4; i + 1 < radii.length; i++) { const deep = Math.min(radii[i - 1], radii[i + 1]) / radii[i] - 1, apart = points[i + 1].distanceTo(points[i - 1]) / radii[i]; assert.ok(deep < 0.02 + 0.02 * apart * apart, `${key}, seed ${seed}: ${(deep * 100).toFixed(0)} % slimmer between two limbs ${apart.toFixed(1)} of its radii apart`); }
  }
  assert.ok(seen > 1500, `${seen} rings`);
});

test('its dials: which limbs get rings of their own, and how many', () => {
  const { stems } = woodOf(SPECIES.whiteOak, 2, 0), count = (joints) => { const drawn = new Map(); buildBranchGeometry(stems, { tileWorldSize: 1, joints, drawn }); return [...drawn.values()].filter((d) => d.joint && !d.joint.fork).map((d) => d.slanted); };
  assert.ok(count({ least: 0.03, rings: 4 }).length > count({ least: 0.09, rings: 4 }).length); assert.equal(count({ least: 0.045, rings: 0 }).length, 0); assert.ok(count({ least: 0.045, rings: 2 }).every((n) => n === 3) && count({ least: 0.045, rings: 4 }).some((n) => n === 5));
});
