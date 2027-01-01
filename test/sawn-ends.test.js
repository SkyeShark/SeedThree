// The ends of dead wood (felled-wood.js): what a saw has cut is closed by a sheet that has the wood's own corners, on every level, and nothing stands on it; where a trunk has broken off it ends along an edge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';

import { generate, SPECIES } from '../src/api/seedthree.js';
import { buildBranchGeometry } from '../src/core/branch-mesh.js';
import { FELLED, drawEnds } from '../src/core/felled-wood.js';
import { generateBed } from '../src/core/mushroom-bed.js';
import { rimOf } from '../src/core/old-wood.js';
import { Rng } from '../src/core/rng.js';

const WOODEN = Object.keys(SPECIES).filter((k) => SPECIES[k].params?.bed && SPECIES[k].deadBark), ON_THE_GROUND = Object.keys(SPECIES).filter((k) => SPECIES[k].params?.bed && !SPECIES[k].deadBark);
const placesOf = (key) => Object.entries(SPECIES[key].controls.find((d) => d.key === 'growsFrom')?.dropdown ?? {}), dial = (key, name) => [...SPECIES[key].controls, ...(SPECIES[key].advancedControls ?? [])].find((d) => d.key === name);

/** Every edge of a mesh by the places of its two corners, as the card gets them (two corners with the same numbers are one place): [name, how high it lies]. `only`: of corners that have one of these x. */
function* edgesOf(g, only = null) {
  const P = g.attributes.position, I = g.index, at = (i) => `${P.getX(i)},${P.getY(i)},${P.getZ(i)}`;
  for (let t = 0; t < I.count; t += 3) for (let k = 0; k < 3; k++) { const i = I.getX(t + k), j = I.getX(t + ((k + 1) % 3)); if (only && !(only.has(P.getX(i)) && only.has(P.getX(j)))) continue; const a = at(i), b = at(j); if (a !== b) yield [a < b ? `${a} ${b}` : `${b} ${a}`, Math.max(P.getY(i), P.getY(j))]; }
}
/** How many edges of a level's wood are open: a single triangle of the wood has them, and nothing that is laid on a cut goes on from there. (What lies under the ground is not seen.) */
function openOn(level) {
  const wood = level.userData.barkMesh, had = new Map(); if (!wood) return { rim: 0, open: 0 }; for (const [e, high] of edgesOf(wood.geometry)) had.set(e, had.has(e) ? null : high);
  const rim = [...had].filter(([, high]) => high !== null && high > 0).map(([e]) => e), laid = new Map(rim.map((e) => [e, 0])), only = new Set(rim.flatMap((e) => e.split(' ').map((p) => +p.split(',')[0])));
  if (rim.length) level.traverse((o) => { if (o.isMesh && o !== wood && o.userData.pieces) for (const [e] of edgesOf(o.geometry, only)) if (laid.has(e)) laid.set(e, laid.get(e) + 1); });
  return { rim: rim.length, open: rim.filter((e) => laid.get(e) < 2).length }; // (two: the sheet over the cut, and what goes on from it under the bark)
}

test('no end of dead wood is open: a log, a stump, a dead trunk, whatever their dials say, on every level and every level for phones', () => {
  assert.ok(WOODEN.length >= 6); let rims = 0, turn = 0;
  for (const species of WOODEN) for (const [place, growsFrom] of placesOf(species)) {
    const ends = (name) => { const d = dial(species, name); return d ? (d.dropdown ? Object.values(d.dropdown) : [d.min, d.max]).map((v) => ({ [name]: v })) : []; }, bare = { showLeaves: false }; // (the wood alone: what grows on it changes nothing about its ends)
    const look = (controls, mobileTarget = false) => {
      const seed = 1 + (turn++ % 7), { group } = generate({ species, seed, controls: { growsFrom, ...controls }, lod: { mobileTarget } });
      for (const { object } of group.levels) { const { rim, open } = openOn(object); rims += rim; assert.equal(open, 0, `${species}, ${place}, seed ${seed}, ${JSON.stringify(controls)}${mobileTarget ? ', for a phone' : ''}, ${object.userData.lodName}: ${open} of ${rim} edges open`); }
    };
    look({ amount: 2, litter: 0 }); for (const more of [...['bark', 'rot', 'thick', 'long', 'high', 'tall', 'snapped'].flatMap(ends), { bark: 0.4, rot: 1 }, { wood: turn % 16, bark: 0.4 }, { thick: 0.35, bark: 0, rot: 1 }]) for (let k = 0; k < 3; k++) look({ ...bare, ...more });
    for (const more of [{}, { rot: 1 }]) look(more, true);
  }
  assert.ok(rims > 20000, `${rims} edges of cuts looked at`);
});

test('however many grow on it, a phone leaves out or thins some of them, never the cut itself, and never moves it', () => {
  for (const species of WOODEN) for (const [place, growsFrom] of placesOf(species)) {
    if (/trunk/i.test(place)) continue; const crowd = { growsFrom, amount: dial(species, 'amount').max, mixedAges: 0, ...(dial(species, 'headForm') ? { headForm: 1 } : {}) };
    for (const phoneNear of [20000, 5000]) { const { group } = generate({ species, seed: 3, controls: crowd, lod: { mobileTarget: true, phoneNear } }); for (const { object } of group.levels) { const { rim, open } = openOn(object); assert.ok(rim > 0); assert.equal(open, 0, `${species}, ${place}, ${phoneNear} triangles, ${object.userData.lodName}: ${open} of ${rim} edges open`); } }
  }
});

test('the dead twigs on the ground are shut at both ends', () => {
  for (const species of ON_THE_GROUND) for (const mobileTarget of [false, true]) { const { group } = generate({ species, seed: 3, controls: { twigs: 14 }, lod: { mobileTarget } }); for (const { object } of group.levels) { const { open } = openOn(object); assert.equal(open, 0, `${species}${mobileTarget ? ', for a phone' : ''}, ${object.userData.lodName}: ${open} edges open`); } }
});

const stumpOf = (key, seed, bed) => { const s = SPECIES[key], { stems } = generateBed({ ...s.params, bed: { ...s.params.bed, on: 'stump', ...bed } }, new Rng(`${s.name}:${seed}`)); return { stems, trunk: stems[0], ends: drawEnds(stems, { pieces: s.bloomStalks.pieces, colours: s.bloomStalks.colours }) }; };

test('nothing stands on a cut or a break: no splinter, and no root of a stump that is low for its girth', () => {
  const v = new Vector3(); let looked = 0;
  for (const key of WOODEN) {
    const [thin, thick] = ['min', 'max'].map((k) => dial(key, 'thick')[k]), [low, high] = ['min', 'max'].map((k) => dial(key, 'high')?.[k] ?? SPECIES[key].params.bed.high ?? 0.36);
    for (const bed of [{}, { thick: thin, high }, { thick, high: low }, { thick, high }, { thick, high: low, rot: 1 }, { thick: (thin + thick) / 2, high: low, rot: 0.5 }]) for (let seed = 1; seed <= 12; seed++) {
      const { stems, trunk, ends: [{ lods }] } = stumpOf(key, seed, bed), top = trunk.points.at(-1), out = top.clone().sub(trunk.points.at(-2)).normalize(), others = stems.filter((s) => s !== trunk), what = `${key} ${seed}, ${JSON.stringify(bed)}`, wide = 1.2 * Math.max(...rimOf(trunk, FELLED[0], true).map(({ p }) => p.distanceTo(top))); assert.ok(others.length && others.every((s) => s.root), `${what}: something but roots`);
      for (const [rung, how] of FELLED.entries()) for (const [name, g, most] of [['a root', buildBranchGeometry(others, { tileWorldSize: 1.5, ...how }), 0], ['the cut', lods[rung], 0.001]]) { const P = g.attributes.position; let over = -9; for (let i = 0; i < P.count; i++) { const up = v.fromBufferAttribute(P, i).sub(top).dot(out); if (v.addScaledVector(out, -up).length() < wide) over = Math.max(over, up); } looked++; /* (a root's far end lies lower than the plane of a cut that leans) */ assert.ok(over < most, `${what}, level ${rung}: ${name} stands ${(1000 * over).toFixed(1)} mm over the cut`); }
    }
    for (const broken of [{ on: 'stump', snapped: true }, { on: 'trunk' }]) for (let seed = 1; seed <= 6; seed++) { const s = SPECIES[key], { stems } = generateBed({ ...s.params, bed: { ...s.params.bed, ...broken } }, new Rng(`${s.name}:${seed}`)); assert.ok(!stems.some((q) => q.wood && q.level > 1), `${key} ${seed}: splinters on a break`); }
  }
  assert.ok(looked > 2000, `${looked}`);
});

test('the roots that run out over the ground and the stubs of limbs are round where they may be seen from near by, and no wedges', () => {
  let roots = 0;
  for (const key of ['enoki', 'turkeyTail', 'oysterMushroom']) for (const on of ['stump', 'trunk', 'log']) for (let seed = 1; seed <= 4; seed++) {
    const s = SPECIES[key], { stems } = generateBed({ ...s.params, bed: { ...s.params.bed, on } }, new Rng(`${s.name}:${seed}`));
    for (const root of stems.filter((q) => q.wood && q.level === 1)) { roots++; const sides = FELLED.map((how) => rimOf(root, how, false).length); assert.ok(sides[1] >= 7 && sides[2] >= 4, `${key} on a ${on}, ${seed}: ${sides}`); }
  }
  assert.ok(roots > 40, `${roots} roots`);
});

test('a dead trunk, and a stump whose tree snapped, has broken off along an edge: no level of it runs to a point, and its bark side and its wood side meet all along', () => {
  const v = new Vector3(); let looked = 0;
  for (const key of ['oysterMushroom', 'chickenOfTheWoods', 'lionsMane']) for (const broken of [{ on: 'trunk' }, { on: 'stump', snapped: true }]) for (const thick of [0.1, 0.22, 0.35]) for (let seed = 1; seed <= 8; seed++) {
    const s = SPECIES[key], { stems: [trunk] } = generateBed({ ...s.params, bed: { ...s.params.bed, ...broken, thick } }, new Rng(`${s.name}:${seed}`)), top = trunk.points.at(-1), R = trunk.radii.at(-1);
    for (const [rung, how] of FELLED.entries()) {
      const g = buildBranchGeometry([trunk], { tileWorldSize: 1.5, ...how }), P = g.attributes.position, had = new Map(), what = `${key} ${seed}, ${broken.on}, ${thick} m, level ${rung}`; for (const [e, high] of edgesOf(g)) had.set(e, had.has(e) ? null : high); assert.ok(![...had.values()].some((high) => high !== null && high > 0), `${what}: open`); looked++;
      const near = []; for (let i = 0; i < P.count; i++) if (v.fromBufferAttribute(P, i).y > top.y - 0.45 * R) near.push(v.clone()); const wide = near.reduce((m, a) => near.reduce((n, b) => Math.max(n, a.distanceTo(b)), m), 0) / R; if (rung < 2) assert.ok(wide > 0.6, `${what}: ${wide.toFixed(2)} of its radius wide at the top`);
    }
  }
  assert.equal(looked, 432);
});

test('the picture on a cut shows wood and bark, nothing of what the scan has beside them; and every triangle faces the way its light does', () => {
  const [a, b, c, n, m] = Array.from({ length: 5 }, () => new Vector3());
  for (const key of WOODEN) for (const rot of [0, 1]) {
    const { ends } = stumpOf(key, 2, { rot }), { uv: [u0, v0, u1, v1] } = SPECIES[key].bloomStalks.pieces.end.all.at(-1);
    for (const { lods } of ends) for (const g of lods) {
      const { position: P, normal: N, uv: U } = g.attributes, I = g.index; for (let i = 0; i < U.count; i++) { const far = Math.hypot((U.getX(i) - u0) / (u1 - u0) - 0.5, (U.getY(i) - v0) / (v1 - v0) - 0.5); assert.ok(far < 0.476, `${key}: ${far.toFixed(3)} of its width from its middle`); }
      for (let t = 0; t < I.count; t += 3) { const [x, y, z] = [0, 1, 2].map((k) => I.getX(t + k)); a.fromBufferAttribute(P, x); n.subVectors(b.fromBufferAttribute(P, y), a).cross(c.fromBufferAttribute(P, z).sub(a)); m.fromBufferAttribute(N, x).add(a.fromBufferAttribute(N, y)).add(a.fromBufferAttribute(N, z)); assert.ok(n.dot(m) >= 0 || n.lengthSq() < 1e-16, `${key}: a triangle turned away from its light`); }
    }
  }
});
