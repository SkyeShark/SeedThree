// The shrubs of gardens: flower heads that grow from the plant's seed (flower-heads.js), and shrubs under the shears (topiary.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three/webgpu';
import { SPECIES, generate } from '../src/api/seedthree.js';
import { planHeads, growHead } from '../src/core/flower-heads.js';
import { skin, within } from '../src/core/topiary.js';
import { Rng } from '../src/core/rng.js';

const root = fileURLToPath(new URL('../', import.meta.url)), FLOWERING = ['hydrangea', 'rhododendron', 'lilac', 'rose', 'oleander', 'hibiscus', 'lavender', 'wildHydrangea', 'multifloraRose', 'wineberry', 'mountainLaurel'], ALL = [...FLOWERING, 'boxwood'];
const heads = (key, controls = {}, seed = 3) => { const S = SPECIES[key], { group } = generate({ species: key, seed, controls }), st = group.userData.stems; return [...planHeads(st.filter((s) => s.terminal), st, { ...S.foliage, ...controls }, new Rng(`${S.name}:${seed}:blooms`), S.bloomStalks).values()]; };
const total = (list) => list.reduce((n, h) => { for (const [k, v] of Object.entries(h.piece.count)) n[k] = (n[k] ?? 0) + v; return n; }, {});

test('their pictures are there, the leaves from CC0 photographs, the petals in colours measured on CC0 photographs', () => {
  for (const key of ALL) {
    const S = SPECIES[key], leaf = S.leaf.replace('_albedo.png', ''); for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/${leaf}_${map}.png`), `${leaf}_${map}`);
    if (S.bloomStalks) { for (const map of ['albedo', 'normal', 'orm']) assert.ok(existsSync(`${root}assets/leaves/${S.bloomStalks.map}_${map}.png`), S.bloomStalks.map); const r = JSON.parse(readFileSync(`${root}scripts/texture/recipes/${S.bloomStalks.map}.json`, 'utf8')); assert.ok(r.photos.length && r.photos.every((p) => p.license === 'CC0')); if (!S.bloomStalks.pieces) assert.equal(r.columns.reduce((n, c) => n + (c.span ?? 1), 0), S.bloomStalks.columns, `${key}: columns`); }
  }
  for (const leaf of ['hydrangea_single', 'rhododendron_single', 'lilac_single', 'rose_leaf', 'oleander_single', 'hibiscus_single', 'boxwood_single', 'wild_hydrangea_single', 'wineberry_leaf', 'mountain_laurel_single', 'mountain_laurel_bark']) { const r = JSON.parse(readFileSync(`${root}scripts/texture/recipes/${leaf}.json`, 'utf8')); assert.equal((r.source ?? r.scan).license, 'CC0', leaf); }
});

test('the season runs from bud to flower to what comes after, and moves nothing else', () => {
  for (const key of FLOWERING) {
    const early = total(heads(key, { bloomStage: 0, bloomVary: 0 })), full = total(heads(key, { bloomStage: 0.5, bloomVary: 0 })), late = total(heads(key, { bloomStage: 1, bloomVary: 0 })), sum = (c) => c.bud + c.flower + c.faded + c.fruit;
    assert.ok(early.bud > 0 && early.bud === sum(early), `${key} in bud: ${JSON.stringify(early)}`); assert.ok(full.flower > sum(full) * (key === 'lavender' ? 0.15 : 0.38), `${key} in flower: ${JSON.stringify(full)}`); // (a lavender opens a few of its cups at a time, for weeks)
    assert.ok(late.flower + late.bud < full.flower * 0.25, `${key} over: ${JSON.stringify(late)}`);
    const a = heads(key, { bloomStage: 0.5 }), b = heads(key, { bloomStage: 1 }), where = (h) => new Vector3().setFromMatrixPosition(h.matrix).toArray().map((v) => v.toFixed(3)).join(); const later = new Set(b.map(where)); assert.ok(a.filter((h) => later.has(where(h))).length > a.length * 0.6, `${key}: the heads stay where they stand`);
  }
});

test('fruit, colour, number and size answer their dials', () => {
  assert.equal(total(heads('rose', { bloomStage: 1, fruitSet: 0 })).fruit, 0); assert.ok(total(heads('rose', { bloomStage: 1, fruitSet: 1 })).fruit > 40);
  for (const key of FLOWERING) {
    assert.equal(heads(key, { bloomShare: 0 }).length, 0, key); assert.ok(heads(key, { bloomShare: 1 }).length > heads(key, { bloomShare: 0.25 }).length * 1.4, key);
    const wide = (size) => { const h = heads(key, { headSize: size, bloomStage: 0.5 }); return h.reduce((s, x) => s + x.piece.radius, 0) / h.length; }; assert.ok(wide(1.5) > wide(0.6) * 1.4, key);
  }
  const spec = SPECIES.hydrangea.bloomStalks, [first, colours, each] = spec.parts.petal, map = { columns: spec.columns, gutter: 3 / 128, parts: spec.parts }, worn = (colour) => { const u = growHead({ ...spec.head, colour, core: 0 }, 5, map).lods[0].attributes.uv, n = new Array(colours * each).fill(0); for (let i = 0; i < u.count; i++) { const c = Math.floor(u.getX(i) * spec.columns) - first; if (c >= 0 && c < n.length) n[c]++; } return n; };
  for (let c = 0; c < colours; c++) { const n = worn(c); assert.ok(n.every((v, i) => (Math.floor(i / each) === c ? v > 200 : v === 0)), `colour ${c} wears the petals of its own columns, all of them: ${n}`); }
});

test('no two heads of a plant are quite alike, and none reaches into another', () => {
  for (const key of ['hydrangea', 'rhododendron', 'rose']) {
    const list = heads(key, { bloomShare: 1 }), kinds = new Set(list.map((h) => h.piece)); assert.ok(kinds.size > Math.min(9, list.length * 0.4), `${key}: ${kinds.size} kinds for ${list.length} heads`);
    const at = list.map((h) => h.piece.hub.clone().applyMatrix4(h.matrix)); for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) assert.ok(at[i].distanceTo(at[j]) > (list[i].piece.radius + list[j].piece.radius) * 0.55, `${key}: heads ${i} and ${j}`);
  }
});

test('a flat head may wear a ring of showy florets, and the garden hydrangea is a mophead or a lacecap', () => {
  const rim = (key, controls) => heads(key, { bloomStage: 0.5, ...controls }).map((h) => h.piece.count.flower + h.piece.count.bud + h.piece.count.faded); const none = rim('wildHydrangea', { rim: 0 }), many = rim('wildHydrangea', { rim: 12 }), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(mean(many) - mean(none) > 8 && mean(many) - mean(none) < 16, `${mean(none)} and ${mean(many)}`);
  const S = SPECIES.hydrangea, lace = S.controls.find((c) => c.key === 'headForm'), shaped = { foliage: { ...S.foliage } }; lace.set(shaped, 1); const ball = heads('hydrangea', { bloomStage: 0.5 }), flat = heads('hydrangea', { bloomStage: 0.5, headForm: shaped.foliage.headForm });
  const tall = (l) => l.reduce((n, h) => n + (h.piece.height - h.piece.hub.y) / h.piece.radius, 0) / l.length; assert.ok(tall(flat) < tall(ball) * 0.7, `${tall(ball)} and ${tall(flat)}`); assert.equal(lace.get({ foliage: shaped.foliage }), 1); assert.equal(lace.get(S), 0);
});

test('a rose may have five petals or a hundred', () => {
  // (a petal starts from one point of its foot: as many as there are points at the lower edge of its column)
  const S = SPECIES.rose.bloomStalks, [first, colours, each] = S.parts.petal, petals = (dial) => { let feet = 0, flowers = 0; for (const { piece } of heads('rose', { petals: dial, bloomStage: 0.5 })) { const u = piece.lods[0].attributes.uv; flowers += piece.count.flower; for (let i = 0; i < u.count; i++) if (u.getY(i) < 0.007 && u.getX(i) * S.columns > first && u.getX(i) * S.columns < first + colours * each) feet++; } return feet / flowers; };
  const [wild, bred, cabbage] = [0, 1, 2].map(petals); assert.ok(Math.abs(wild - 5) < 0.01 && bred > 16 && cabbage > bred * 1.6, `petals of a flower: ${wild}, ${bred}, ${cabbage}`); assert.equal(S.head.flower.layers[0].n, 5);
});

test('a spike of lavender: cups cut out of photographs, ring above ring, a few of them in flower at a time', () => {
  const S = SPECIES.lavender, { pieces, colours, cups, cut } = S.bloomStalks, r = JSON.parse(readFileSync(`${root}scripts/texture/recipes/${S.bloomStalks.map}.json`, 'utf8')), all = Object.entries(pieces).flatMap(([part, kinds]) => Object.entries(kinds).flatMap(([of, list]) => list.map((q) => ({ part, of, ...q }))));
  assert.equal(cut, r.cut); assert.equal(all.length, r.cells.length); for (const c of r.cells) assert.ok(all.some((q) => q.part === c.part && q.of === c.of && q.uv.every((v, i) => Math.abs(v - c.uv[i]) < 1e-4)), `${c.part} ${c.of} is where the picture has it`);
  for (const [i, a] of all.entries()) for (const b of all.slice(0, i)) assert.ok(a.uv[2] <= b.uv[0] || b.uv[2] <= a.uv[0] || a.uv[3] <= b.uv[1] || b.uv[3] <= a.uv[1], `${a.part} ${a.of} lies over ${b.part} ${b.of}`);
  for (const c of colours) assert.ok(pieces.face[c] && pieces.lips[c] && pieces.bloom[c] && pieces.cup[cups[c]] && pieces.crowd[cups[c]], c);
  const list = [...new Set(heads('lavender', { bloomStage: 0.45 }).map((h) => h.piece))], open = list.map((p) => p.count.flower / (p.count.bud + p.count.flower + p.count.faded)), spikes = list.map((p) => p.height - S.bloomStalks.head.stalk);
  assert.ok(Math.max(...open) < 0.5 && open.reduce((a, b) => a + b) / open.length > 0.12, `in flower: ${open.map((o) => o.toFixed(2))}`); assert.ok(Math.max(...open) - Math.min(...open) > 0.1, 'some before the others'); assert.ok(Math.max(...spikes) > Math.min(...spikes) * 1.4, 'short ones and long ones');
  for (const p of list) { const tall = p.lods.map((g) => { let y = 0; for (let i = 0; i < g.attributes.position.count; i++) y = Math.max(y, g.attributes.position.getY(i)); return y; }), tris = p.lods.map((g) => g.index.count / 3); assert.ok(Math.abs(tall[1] - tall[0]) < 0.012 && Math.abs(tall[2] - tall[0]) < 0.012, `as tall from afar: ${tall}`); assert.ok(tris[0] < 480 && tris[1] < tris[0] * 0.6 && tris[2] < 30, `${tris}`); }
  const stalks = (cm) => { const h = heads('lavender', { stalkLength: cm / 100 }); return h.reduce((n, x) => n + x.piece.height, 0) / h.length; }; assert.ok(stalks(30) - stalks(10) > 0.17, 'the length of the bare stalks');
});

test('every level is lighter than the one before, and the near one stays within a real-time budget', () => {
  for (const key of ALL) { const [a, b, c] = generate({ species: key, seed: 3 }).stats.perLod.map((l) => l.triangles); assert.ok(a < 125000 && b < a * 0.7 && c < b * 0.92, `${key}: ${a}, ${b}, ${c}`); }
});

test('the skin of a form is even, closed, and looks outward', () => {
  for (const clip of [{ form: 'ball', width: 1, height: 0.9 }, { form: 'cone', width: 0.8, height: 1.4 }, { form: 'block', width: 1.6, height: 0.8, depth: 0.5 }]) {
    const pts = skin(clip, 0.07, new Rng('skin')); assert.ok(pts.length > 200, `${clip.form}: ${pts.length}`); const middle = new Vector3(0, clip.height * (clip.form === 'cone' ? 0.3 : 0.5), 0);
    for (const { at, out } of pts) { assert.ok(at.y > 0 && at.y <= clip.height * 1.01); assert.ok(out.dot(at.clone().sub(middle)) > 0, `${clip.form} looks in at ${at.toArray()}`); }
    const gaps = pts.map((p) => Math.min(...pts.filter((q) => q !== p).map((q) => q.at.distanceTo(p.at)))); assert.ok(gaps.filter((g) => g < 0.015).length < pts.length * 0.05, `${clip.form}: crowded`);
  }
});

test('a clipped box keeps to its form whatever its seed, leafy all over and bare within; uncut its shoots stand out', () => {
  const anchors = (controls, seed) => { const { group } = generate({ species: 'boxwood', seed, controls }), out = []; group.levels[0].object.traverse((o) => { if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) out.push(new Vector3().setFromMatrixPosition({ elements: o.instanceMatrix.array.slice(i * 16, i * 16 + 16) })); }); return out; };
  for (let seed = 1; seed <= 9; seed++) for (const [clip, form] of [[1, 'ball'], [2, 'cone'], [3, 'block']]) {
    const c = { form, width: 0.9, height: 1, depth: 0.5 }, at = anchors({ clip, clipWidth: 0.9, clipHeight: 1, clipDepth: 0.5, sprouts: 0 }, seed); assert.ok(at.length > 1500, `${form} ${seed}: ${at.length} sprigs`);
    const grown = { ...c, width: c.width + 0.12, height: c.height + 0.06, depth: c.depth + 0.12 }; assert.ok(at.filter((p) => !within(grown, p)).length < at.length * 0.03, `${form} ${seed}: outside`); assert.ok(at.filter((p) => within(c, p, form === 'cone' ? 0.45 : 0.62)).length < at.length * 0.03, `${form} ${seed}: within`);
  }
  const far = (sprouts) => { const at = anchors({ clip: 1, clipWidth: 0.9, clipHeight: 0.9, sprouts }, 3); return at.filter((p) => !within({ form: 'ball', width: 1.02, height: 0.96 }, p)).length / at.length; }; assert.ok(far(1) > 0.06 && far(0) < 0.01, `${far(0)} and ${far(1)}`);
  const wild = generate({ species: 'boxwood', seed: 3, controls: { clip: 0 } }).stats.summary; assert.ok(wild.heightMeters > 0.8 && wild.widthMeters > 0.8);
});
