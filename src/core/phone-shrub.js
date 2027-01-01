// A phone's levels of whatever is neither a tree nor a palm, shrubs, climbers, herbs, mushrooms, yuccas, agaves and cacti: where one of their levels is too heavy for it, the same plant in the same places for so many
// triangles (lod-distances.js phoneRooms; tree.js grows the full one first).
//
// The wood gets few sides and rings, and the slightest twigs in the depth of the plant go. Flowers have what their pictures take (head-cards.js), a third where there are none, and all that the leaves do not need:
// every head stays, and as many of them as there is room for are drawn petal by petal (blooms.js). Leaves of their own (yucca-leaves.js, agave-leaves.js, herb-leaves.js) are drawn with fewer corners before any goes. A shrub's shoots keep their leaves,
// each at its size and in its place, from the outside in, as many as fit; the others wear their picture, two or three views of a shoot across one another (branch-cards.js), and what sees the least of the sky goes without.

import { Group, Mesh } from 'three/webgpu';
import { buildBlooms, phoneBlooms } from './blooms.js';
import { buildCardFoliage } from './branch-cards.js';
import { buildMergedMesh, mergedTriangles } from './dichotomous.js';
import { placeFruit, buildFruits } from './fruit.js';
import { shadeWood, skyAt } from './inner-light.js';
import { buildAccentCards, keepSpraySubset } from './leaf-cards.js';
import { trianglesOf } from './lod-distances.js';
import { dress, wear } from './phone-tree.js';
import { Rng } from './rng.js';

const WOOD = [0.2, 0.25, 0.25], FLOWERS = [1 / 3, 1 / 3, 0.42], FRUIT = [0.18, 0.15, 0.1], ACCENTS = 0.2; // (shares of a level's room)
/** Which pictures of a shoot stand across one another, by the triangles they take. */
const VIEWS = { 2: null, 4: ['front', 'top'], 6: ['front', 'side', 'top'] };
/** How tubes are drawn, from fine (as on the full plant) to coarse: sides, metres between two rings, and how far (deg) one may bend between them. */
const TUBES = [{ radialSegs: 99, ringMaxSpacing: 0, ringKeepAngle: 0 }, { radialSegs: 6, ringMaxSpacing: 0.2, ringKeepAngle: 10 }, { radialSegs: 5, ringMaxSpacing: 0.35, ringKeepAngle: 14 }, { radialSegs: 4, ringMaxSpacing: 0.35, ringKeepAngle: 14 }, { radialSegs: 3, ringMaxSpacing: 0.5, ringKeepAngle: 18 }, { radialSegs: 3, ringMaxSpacing: 1.2, ringKeepAngle: 30 }, { radialSegs: 3, ringMaxSpacing: 9, ringKeepAngle: 70 }];

/** The stems of a merged skeleton for so many triangles: { stems, how: options for the mesher }. */
function stemsFor(stems, room, params, sides, open, rung) {
  const cost = (list, how) => mergedTriangles(list, { ...params, rung, ...how }), ways = TUBES.map((w) => ({ ...w, radialSegs: Math.max(3, Math.min(w.radialSegs, sides)) }));
  for (const how of ways) if (cost(stems, how) <= room) return { stems, how };
  const parent = new Map(); for (const s of stems) for (const c of s.children) parent.set(c, s);
  const weight = new Map(), weigh = (s) => { if (!weight.has(s)) weight.set(s, Math.min(parent.has(s) ? weigh(parent.get(s)) : Infinity, s.until === undefined && (s.more || s.sides || !parent.has(s)) ? Infinity : s.radii[0] ** 0.3 * (0.05 + open(s.points[s.points.length >> 1])))); return weight.get(s); }; // (none before the one it grows from; out at the rim a thin one shows more than a thick one deep inside)
  const ranked = stems.map((s, i) => ({ s, i, w: weigh(s) })).sort((a, b) => b.w - a.w || a.i - b.i).map((e) => e.s), how = ways.at(-1), only = (n) => { const kept = new Set(ranked.slice(0, n)), copies = new Map(), cut = (s) => { if (!copies.has(s)) { const c = { ...s, children: [] }; copies.set(s, c); c.children = s.children.filter((q) => kept.has(q)).map(cut); } return copies.get(s); }; return stems.filter((s) => kept.has(s)).map(cut); };
  let lo = 1, hi = ranked.length; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cost(only(mid), how) <= room) lo = mid; else hi = mid; } return { stems: only(lo), how };
}

/**
 * Draws a level of such a plant for a phone, into the meshes the level has already, if it is drawn anew.
 * @param {Group} level
 * @param {object} s  of the full plant (tree.js): { species, seed, assets, stems, terminalStems, sides (of its tubes), sky (inner-light.js), piles: its shoots' leaves [{ pile, counts, stems }], cards: the pictures of its shoots or null,
 *   heads: { plan, cost: (rung) => their triangles on it, cards: their pictures or null }, leaves: (room) => a mesh of leaves of their own, full: the full level, fruitPlan, tubes: (stems, how) => a geometry, wood: the bark's material, cactus: (room) => draws one }, and
 *   { rung, room, from: the metres from which it is seen }
 * @returns {number} leaves, pictures and fruit on it
 */
export function phoneShrub(level, s) {
  const { species, seed, assets, terminalStems, rung, room, sky } = s, kept = level.userData, tag = `${species.name}:${seed}`, open = (p) => (sky ? skyAt(sky, p.x, p.y, p.z) : 1); let count = 0;
  const own = (slot, mesh, name) => { if (!mesh) return; if (name) mesh.name = `${level.name}_${name}`; if (kept[slot] && kept[slot] !== mesh) level.remove(kept[slot]); kept[slot] = mesh; if (mesh.visible === false) mesh.removeFromParent(); else if (mesh.parent !== level) level.add(mesh); };
  const shown = (o) => { o.traverse((m) => { if (!m.isMesh) return; if (!m.userData.lockShadowPolicy) m.castShadow = m.receiveShadow = true; if (m.isInstancedMesh) count += m.count; }); return o; };
  if (s.cactus) { s.cactus(level, room); return 0; }

  const vine = species.params.climb?.ways === 'winds'; // (such a plant is its stems: old ones and long shoots come before the side shoots, as finely as all of them fit)
  const others = (s.piles?.length ? 2 * s.piles.reduce((n, { counts }) => n + counts.reduce((a, b) => a + b, 0), 0) : trianglesOf(s.full.userData.folGroup)) + (s.heads?.plan ? s.heads.cost(Math.min(2, vine ? rung + 1 : rung)) : 0); // (what leaves and flowers would take)
  const space = Math.max((vine && !rung ? 0.3 : WOOD[rung]) * room, room - others), main = vine && s.stems.filter((q) => q.until === undefined), as = vine ? [0, 1].find((r) => r >= rung && mergedTriangles(main, { ...species.params, rung: r, ...TUBES.at(-1) }) <= space) ?? 2 : rung, wood = s.tubes ? stemsFor(s.stems, space, species.params, s.sides, open, as) : null, bark = s.tubes ? s.tubes(wood.stems, { ...wood.how, rung: as }, kept.barkMesh?.geometry) : s.bed(kept.barkMesh?.geometry), branches = kept.barkMesh ?? new Mesh(bark, s.wood);
  shadeWood(branches.geometry, sky); shown(branches); own('barkMesh', branches, 'branches'); let left = room - trianglesOf(branches);
  if (species.fruit && assets.fruitGeo && assets.fruitMat && species.foliage !== false) {
    const how = { rung: Math.min(2, rung + 1), room: FRUIT[rung] * room }, few = rung < 2 ? 1 : 0.5; kept.fruitMesh?.removeFromParent();
    kept.fruitMesh = species.fruit.outside > 0 ? placeFruit(s.fruitPlan, assets.fruitGeo, assets.fruitMat, { ...how, keep: few, cards: [s.full.userData.folGroup] }) : buildFruits(terminalStems, { ...species.fruit, rung: how.rung, each: how.room / Math.max(1, s.full.userData.fruitMesh?.count ?? 1) }, new Rng(`${tag}:fruit0`), assets.fruitGeo, assets.fruitMat, s.stems);
    if (kept.fruitMesh) { level.add(shown(kept.fruitMesh)); left -= trianglesOf(kept.fruitMesh); }
  }
  const flowers = (space) => { if (!s.heads?.plan) return; const [round, flat] = phoneBlooms(s.heads.plan, assets, rung, space, s.heads.cards, open, [kept.bloomMesh, kept.headMesh]); own('bloomMesh', round, 'blooms'); own('headMesh', flat, 'bloomcards'); }, all = s.heads?.plan ? s.heads.cost(Math.min(2, rung)) : 0;
  const most = left - Math.min(all, s.heads?.cards ? s.heads.plan.size * s.heads.cards.faces(rung ? rung + 1 : 2) : Math.max(FLOWERS[rung] * left, s.heads && all > FLOWERS[rung] * left ? trianglesOf(buildBlooms(s.heads.plan, assets.blooms, assets.bloomMat, Math.min(2, rung), null, 0, true)) : 0)); // for the leaves
  if (s.leaves) { const m = s.leaves(most, kept.folGroup ?? null); if (m) { own('folGroup', m, 'leaves'); count += m.userData.leafCount ?? 0; left -= trianglesOf(m); } flowers(left); return count; }
  if (!s.piles?.length) { flowers(left); return count; }

  // shoots
  const f = species.foliage, bent = s.piles[0].pile.geometry.index.count / 3, flat = f.blade && bent > 2 ? f : null, units = s.piles.flatMap(({ pile, counts, stems }, p) => stems.map((stem, k) => ({ stem, k, p, leaves: counts[k], open: open(stem.points[stem.points.length >> 1]) })).filter((u) => u.leaves)), group = new Group(), whole = flat ? 2 : bent, lying = units.reduce((n, u) => n + u.leaves, 0) * whole;
  const accents = f.accents?.length ? buildAccentCards(terminalStems, { ...f, mode: 'clusters', bladeFlat: true }, new Rng(`${tag}:accents0`), assets.clusterMat, { stems: s.stems, tag, rung: Math.max(1, rung) }) : [], blossoms = accents.reduce((n, m) => n + trianglesOf(m), 0); for (const m of accents) { if (blossoms > ACCENTS * room) keepSpraySubset(m, (ACCENTS * room) / blossoms, 0); group.add(shown(m)); left -= trianglesOf(m); }
  const given = Math.min(most, left), far = f.farther && (rung ? !s.cards || f.farther.grow[rung - 1] > 1 : lying > given) ? f.farther : null;
  if (far) { // (farther off this plant has fewer leaves, and larger ones, on a desk as well (tree.js foliage.farther): as many of them as there is room for, and so large that they cover as much)
    const keep = rung ? far.keep[rung - 1] : 1, share = Math.min(keep, given / lying), grow = (rung ? far.grow[rung - 1] : 1) * Math.sqrt(keep / share);
    for (const [p, { pile }] of s.piles.entries()) for (const m of wear(pile, flat, false, new Set(units.filter((u) => u.p === p).map((u) => u.k)), share, far.shell ?? 0.7, grow)) group.add(shown(m));
  } else {
    const space = lying < given ? (lying + given) / 2 : given, pictures = [0.5, 0.75, 1][rung] * space, card = s.cards ? (rung ? [4] : [6, 4]).find((n) => units.length * n <= pictures) ?? 2 : 0, done = dress(units, space, { whole, least: whole, ...(!rung && { bent }), card, most: pictures }); // (where all leaves fit, half of what is left bends them as on the full plant, the other half goes to the flowers)
    for (const [set, lies, kept] of [[done.bent, null, 1], [done.whole, flat, 1], [done.thin, flat, done.kept]]) for (const [p, { pile }] of s.piles.entries()) for (const m of wear(pile, lies, false, new Set(units.filter((u) => u.p === p && set.has(u.stem)).map((u) => u.k)), kept)) group.add(shown(m));
    if (done.carded.size) { const m = buildCardFoliage([...done.carded], s.cards, new Rng(`${tag}:cards${rung}`), { growScale: 1, keepFraction: 1, crossed: card > 2, views: VIEWS[card], lookOut: true, windAt: 'base', cloneGeometry: true }); if (m) for (const c of [...m.children]) group.add(shown(c)); }
  }
  if (assets.clusterCenter) s.cards?.centerUniform.value.copy(assets.clusterCenter.value);
  if (group.children.length) { own('folGroup', group); left -= trianglesOf(group); }
  flowers(left); return count;
}
