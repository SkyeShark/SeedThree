import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three/webgpu';

import { generate, SPECIES } from '../src/api/seedthree.js';
import { BODY, growMushroom, planCap } from '../src/core/mushrooms.js';
import { generateBed } from '../src/core/mushroom-bed.js';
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
      assert.ok(box.min.y > -0.12 && box.min.y < 0.02, `seed ${seed}: its lowest point ${box.min.y}`); assert.ok(many < 45000, `seed ${seed}: ${many} triangles`);
      assert.ok(triangles(level(group, 1)) < many * 0.55 && triangles(level(group, 2)) < triangles(level(group, 1)) * 0.6);
    }
    assert.equal(seen.size, 8);
  });

  test(`${key}: its dials move it`, () => {
    const now = (controls) => { const o = level(grow(key, 3, controls), 0), blooms = part(o, 'blooms'), b = new Box3().setFromObject(blooms); return { tall: b.max.y, corners: blooms.geometry.attributes.position.count }; };
    const young = now({ growth: 0.1, mixedAges: 0 }), old = now({ growth: 0.95, mixedAges: 0 }), few = now({ amount: 2 }), many = now({ amount: 12 }), small = now({ headSize: 0.6, mixedAges: 0 }), large = now({ headSize: 1.4, mixedAges: 0 });
    assert.ok(old.tall > young.tall * 1.1, `${young.tall} m to ${old.tall} m`); assert.ok(many.corners > few.corners * 2.5); assert.ok(large.tall > small.tall * 1.1);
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
