// Japanese honeysuckle: thin stems that wind to the left over fences, bushes and the ground; leaves in pairs; in June two flowers together in the axils toward each shoot's end, white, cream and yellow side by side; black berries in
// September; half its leaves, bronzed, all winter. (How it winds, and that nothing of it floats or sinks: twining.test.js.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three/webgpu';
import { generate, SPECIES } from '../src/api/seedthree.js';
import { planHeads } from '../src/core/flower-heads.js';
import { generateTwiner, seen } from '../src/core/twining.js';
import { Rng } from '../src/core/rng.js';
import { applySpeciesControls } from '../src/ui/controls.js';

const root = fileURLToPath(new URL('../', import.meta.url)), S = SPECIES.japaneseHoneysuckle, ON = ['rails', 'tree', 'wires', 'thicket', 'ground'], recipe = (n) => JSON.parse(readFileSync(`${root}scripts/texture/recipes/${n}.json`, 'utf8')), mean = (list) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
const vine = (seed, controls = {}) => { const s = applySpeciesControls(S, controls), g = generateTwiner(s.params, new Rng(`${S.name}:${seed}`)); return { ...g, s, leaves: g.terminalStems.filter((t) => !t.leafless), stand: () => planHeads(g.terminalStems, g.stems, s.foliage, new Rng(`${S.name}:${seed}:blooms`), S.bloomStalks) }; };
const units = (plan) => [...plan.entries()].flatMap(([{ stem }, b]) => b.piece.units.map((u) => ({ ...u, stem, foot: b.centre }))), count = (list, part) => list.filter((u) => u.part === part).length;
const off = (p, g) => { let best = Infinity; for (let i = 1; i < g.points.length; i++) { const a = g.points[i - 1], ab = g.points[i].clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / Math.max(1e-12, ab.lengthSq()))); best = Math.min(best, p.distanceTo(a.clone().addScaledVector(ab, t)) - (g.radii[i - 1] + (g.radii[i] - g.radii[i - 1]) * t)); } return best; };

test('its pictures are there, come from CC0 photographs and scans, and weigh no more than six megabytes', () => {
  const files = [...['albedo', 'normal', 'roughness', 'translucency'].map((m) => `leaves/japanese_honeysuckle_seasons_${m}`), ...['albedo', 'normal', 'orm'].map((m) => `leaves/japanese_honeysuckle_flowers_${m}`), ...['albedo', 'normal', 'roughness'].map((m) => `bark/japanese_honeysuckle_${m}`)].map((f) => `${root}assets/${f}.png`);
  for (const f of files) assert.ok(existsSync(f), f); const all = files.reduce((n, f) => n + statSync(f).size, 0); assert.ok(all < 6e6, `${(all / 1e6).toFixed(2)} MB`);
  const said = [...Object.values(recipe('japanese_honeysuckle_bark').photos), ...recipe('japanese_honeysuckle_flowers').photos, recipe('japanese_honeysuckle_plain').source, recipe('japanese_honeysuckle_lobed').source]; assert.ok(said.length >= 9); for (const p of said) { assert.equal(p.license, 'CC0'); assert.match(p.page, /inaturalist\.org\/observations\/\d+$/); }
});

test('thin stems that wind to the left, whatever they climb', () => {
  let turns = 0; for (const on of ON) for (const seed of [1, 2, 3]) for (const { strand, radii } of vine(seed, { climbs: on }).strands) {
    assert.ok(radii[0] < 0.0065, `${strand.key} is ${(radii[0] * 2000).toFixed(1)} mm thick`); for (const leg of strand.legs) if (leg.kind === 'wind') { const a = leg.at[0], b = leg.at.at(-1); if (Math.abs(b.s - a.s) < 0.12) continue; turns++; assert.ok((b.a - a.a) / (b.s - a.s) < 0, `${on} ${seed}: ${strand.key} goes to the right`); }
  }
  assert.ok(turns > 150, `${turns}`);
});

test('leaves in pairs, one opposite the other, an inch to three long, on their wood and above the ground', () => {
  for (const on of ON) for (const seed of [1, 2]) {
    const g = vine(seed, { climbs: on }), of = new Map(g.strands.map((q) => [q.strand.key, q])); assert.ok(g.leaves.length > 3500, `${on} ${seed}: ${g.leaves.length} leaves`); const long = S.controls.find((d) => d.key === 'leafLong').get(g.s), all = g.leaves.map((t) => long * t.grown); assert.ok(mean(all) > 3 && mean(all) < 6.5 && Math.max(...all) < 8, `${mean(all).toFixed(1)} cm on the middle, ${Math.max(...all).toFixed(1)} the longest`);
    for (const [i, t] of g.leaves.entries()) { if (i % 11 === 0) assert.ok(off(t.points[0], of.get(t.of)) < 0.0012, `${on} ${seed}: ${t.key} stands off its stem`); assert.ok(t.points[0].y > 0 && t.points[1].y > 0, `${t.key} in the ground`); }
    const pairs = Map.groupBy(g.terminalStems, (t) => t.key.replace(/b$/, '')); let apart = 0; for (const [key, two] of pairs) { assert.equal(two.length, 2, key); const [a, b] = two.map((t) => t.axil), [p, q] = [a, b].map((t) => t.way.clone().addScaledVector(t.on, -t.way.dot(t.on)).normalize()); if (seen(of.get(two[0].of), a.u).pole || p.dot(q) < 0.2) apart++; /* (across their stem, where that is free; along it both lean toward its tip) */ } assert.ok(apart > 0.95 * pairs.size, `${apart} of ${pairs.size}`);
  }
});

test('in June two flowers together out of the axils toward a shoot\'s end, white, cream and yellow at once, the youngest at the tip; an inch and more long, and round', () => {
  for (const seed of [1, 2, 3]) {
    const g = vine(seed), plan = g.stand(), all = units(plan), of = new Map(g.strands.map((q) => [q.strand.key, q])), open = all.filter((u) => u.part === 'flower'); assert.ok(open.length >= 50 && open.length <= 260, `${seed}: ${open.length} flowers`); assert.equal(count(all, 'berry'), 0); assert.ok(count(all, 'bud') > 10);
    const day = Object.fromEntries(['white', 'cream', 'yellow'].map((d) => [d, open.filter((u) => u.day === d).length])); for (const [d, n] of Object.entries(day)) assert.ok(n > 0.12 * open.length, `${d}: ${n} of ${open.length}`);
    for (const b of plan.values()) { assert.ok(b.piece.units.filter((u) => !u.green).length <= 2); assert.ok(b.piece.lods.every((l) => l.index.count > 0), 'nothing is an empty piece'); } for (const u of all) assert.ok(off(u.foot, of.get(u.stem.of)) < 0.0012, 'its stalk begins on a stem');
    const shoots = Map.groupBy(all, (u) => u.stem.of); assert.ok(shoots.size >= 12, `${shoots.size} shoots flower`); for (const [key, list] of shoots) assert.ok(count(list, 'bud') >= 3, `${key} ends without its bunch of buds`); const both = [...shoots.values()].filter((l) => l.some((u) => u.part === 'flower' && u.day === 'white') && l.some((u) => u.day === 'yellow')).length; assert.ok(both > 0.45 * shoots.size, `white and yellow together on ${both} of ${shoots.size}`);
    const tip = new Map(); for (const t of g.terminalStems) tip.set(t.of, Math.max(tip.get(t.of) ?? 0, t.axil.u)); const back = (u) => tip.get(u.stem.of) - u.stem.axil.u; assert.ok(Math.max(...all.map(back)) < 0.2, 'all within a hand\'s breadth or two'); assert.ok(mean(all.filter((u) => u.part === 'bud').map(back)) < mean(open.filter((u) => u.day === 'yellow').map(back)), 'buds toward the tip, yellow ones behind them');
  }
  const near = [...vine(1).stand().values()].filter((b) => b.piece.units.length === 2 && b.piece.units.every((u) => u.part === 'flower')).slice(0, 12); assert.ok(near.length > 6); for (const b of near) {
    const [full, mid, far] = b.piece.lods.map((l) => l.index.count / 3); assert.ok(full > 60 && mid <= 14 && far <= 6, `${full} / ${mid} / ${far} triangles`); const g = b.piece.lods[0]; g.computeBoundingBox(); const size = g.boundingBox.getSize(new Vector3()).toArray().sort((x, y) => x - y); assert.ok(size[0] > 0.012 && size[2] > 0.04 && size[2] < 0.12, `${size.map((v) => (v * 1000).toFixed(0))} mm: a pair is a body, not a card`);
  }
});

test('its year: black berries two and two and a few late flowers in September; half the leaves, bronzed, in winter', () => {
  const [june, september, winter] = [0, 1, 2].map((season) => vine(4, { season })), [a, b, c] = [june, september, winter].map((g) => units(g.stand())); assert.ok(count(b, 'berry') > 60, `${count(b, 'berry')} berries`); const late = count(b, 'flower'); assert.ok(late > 0 && late < 0.3 * count(a, 'flower'), `${late} late flowers`); assert.ok(count(c, 'berry') > 20 && count(c, 'berry') < 0.75 * count(b, 'berry') && count(c, 'flower') === 0, `${count(c, 'berry')} berries are left`);
  for (const u of b) if (u.part === 'berry') assert.ok(u.r > 0.0016 && u.r < 0.004); assert.equal(june.leaves.length, september.leaves.length); assert.ok(winter.leaves.length > 0.42 * june.leaves.length && winter.leaves.length < 0.58 * june.leaves.length); assert.ok(winter.s.foliage.pictures.some((p) => p.uv[0] > 0.4));
  assert.ok(mean(winter.leaves.map((t) => t.axil.left)) < 0.75 * mean(june.leaves.map((t) => t.axil.left)), 'those at the ends of the shoots stay');
});

test('more flowers with the dial, and what stood there stands there still; none at its lower end', () => {
  assert.equal(vine(3, { flowers: 0 }).stand().size, 0); let before = null; for (const flowers of [0.1, 0.35, 0.7, 1]) { const now = new Set(units(vine(3, { flowers }).stand()).map((u) => u.foot.toArray().map((v) => v.toFixed(5)).join())); if (before) { assert.ok(now.size > before.size * 1.2); for (const k of before) assert.ok(now.has(k)); } before = now; }
});

test('its triangles, fence or tree and flowers and all: some sixty, thirty and twelve thousand on the middle of the seeds', () => {
  for (const on of ON) { const all = (on === 'rails' ? [1, 2, 3, 4, 5, 6] : [1, 2, 3]).map((seed) => generate({ species: 'japaneseHoneysuckle', seed, controls: { climbs: on } }).stats.perLod.map((l) => l.triangles)), m = [0, 1, 2].map((k) => mean(all.map((a) => a[k]))); assert.ok(m[0] < 64000 && m[1] < 32000 && m[2] < 14000, `${on}: ${m.map((n) => Math.round(n)).join(' / ')}`); assert.ok(Math.max(...all.map((a) => a[0])) < 76000, `${on}: ${all.map((a) => a[0]).join(', ')}`); }
});
