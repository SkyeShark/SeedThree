// A phone's levels of a tree: where one of the tree's levels is too heavy for it, the same tree in the same places for so many triangles (lod-distances.js phoneRooms; tree.js grows the full one first).
//
// The triangles are taken where nobody misses them. The limbs get few sides and rings, and the end twigs, or whatever is thinner than half a pixel from where the level begins, are left out while the leaves need the
// room. Of the end twigs those that draw the crown's outline keep their leaves, each where it stands on the full tree. The next wear their picture, and deeper in the crown whole limbs do (branch-cards.js); where even
// those are too many, what sees the least of the sky goes without: what hardly sees out is hardly seen. (A tree grown without a renderer has no pictures: inside, its leaves are fewer.)

import { Group, Mesh } from 'three/webgpu';
import { plateTriangles } from './bark-plates.js';
import { buildBlooms } from './blooms.js';
import { buildCardFoliage } from './branch-cards.js';
import { buildBranchGeometry, estimateBranchTriangles } from './branch-mesh.js';
import { buildFruits, placeFruit } from './fruit.js';
import { shadeWood, skyAt } from './inner-light.js';
import { buildAccentCards, buildFoliage, copyPile, growLeaves, keepSpraySubset, keepStemLeaves, oneTriangle, splitPictures } from './leaf-cards.js';
import { trianglesOf } from './lod-distances.js';
import { woodPieces } from './on-wood.js';
import { Rng } from './rng.js';

const HALF_PIXEL = 0.00025; // (the radius that fills it, for each metre of distance)
/** What each of the three levels gives at the most, of its room: to bark that stands off in plates, to fruit, to flowers in the round, to the limbs; of what is left, to pictures; and of what those leave, to pictures of single twigs where whole limbs have theirs. */
const SHARES = [{ plates: 0.2, fruit: 0.15, flowers: 0.25, limbs: 0.25, cards: 0.5, twigs: 0.4 }, { plates: 0.2, fruit: 0.12, flowers: 0.2, limbs: 0.22, cards: 0.75, twigs: 0.6 }, { plates: 0.2, fruit: 0.1, flowers: 0.2, limbs: 0.32, cards: 1, twigs: 0 }];
/** How a willow's hanging shoots are drawn on each level, the ones that see most of the sky and the others: points along the curve (shares of it, closest where it bends over), sheets, and how much wider than near by they are, so that no limb shines through. */
const VINES = [[{ at: [0, 0.25, 0.42, 0.58, 0.75, 1], sheets: 2 }, { at: [0, 0.34, 0.6, 1], sheets: 1 }], [{ at: [0, 0.34, 0.6, 1], sheets: 2, wide: 1.4 }, { at: [0, 0.45, 1], sheets: 1, wide: 1.4 }], [{ at: [0, 0.45, 1], sheets: 2 }, { at: [0, 0.45, 1], sheets: 1 }]];

/** How many triangles a leaf of a full tree's pile has at the least: one where its picture stands in a triangle, two where a bent one lies flat, else as many as it has. */
export const leastOf = (foliage, pile) => { const own = pile.geometry.index.count / 3; return oneTriangle(foliage) ? 1 : foliage?.blade && own > 2 ? 2 : own; };
/** Whether its end twigs carry ten leaves or more: the picture of one is a smooth ball near by. `counts`: how many on each. */
export const fullTwigs = (counts) => counts.reduce((n, c) => n + c, 0) >= 10 * counts.reduce((n, c) => n + (c > 0), 0);

/** The limbs for so many triangles: { limbs, how: options for the mesher }. All of them, as round and as bent as they fit; and where they do not, the slightest and the deepest in the crown go. */
function limbsFor(limbs, room, estimate, open) {
  const cost = (list, ringStride, radialScale) => estimate(list, { ringStride, radialScale });
  for (const [ringStride, least] of [[1, 0.6], [2, 0.5], [2, 0.1], [4, 0.1]]) {
    if (cost(limbs, ringStride, least) > room) continue;
    let lo = least, hi = 1; if (cost(limbs, ringStride, hi) <= room) return { limbs, how: { ringStride, radialScale: hi } };
    for (let k = 0; k < 7; k++) { const mid = (lo + hi) / 2; if (cost(limbs, ringStride, mid) <= room) lo = mid; else hi = mid; }
    return { limbs, how: { ringStride, radialScale: lo } };
  }
  const weight = new Map(); for (const s of limbs) weight.set(s.id, Math.min(weight.get(s.parentId) ?? Infinity, s.level ? s.radii[0] * (0.3 + open(s.points[s.points.length >> 1])) : Infinity)); // (none before the one it grows from)
  const ranked = [...limbs].sort((a, b) => weight.get(b.id) - weight.get(a.id) || a.id - b.id); let lo = 1, hi = ranked.length;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cost(ranked.slice(0, mid), 4, 0.1) <= room) lo = mid; else hi = mid; }
  return { limbs: ranked.slice(0, lo), how: { ringStride: 4, radialScale: 0.1 } };
}

/**
 * The leaves of a crown for so many triangles. `units` are what is dressed as one, a limb or an end twig: { stem, leaves: how many, open: how much of the sky it sees, twigs: its end twigs }.
 * The most open ones keep their leaves, whole while there is room (`whole` triangles a leaf) and simpler from there on (`least`); of the next every twig wears its picture (`twig` triangles, 0: it has none of its own; they
 * have `share` of what the others leave), then come pictures of the whole (`card` triangles, or the unit's own `card`; 0: there is none), and the ones that see the least go without where even those are too many (`most`: triangles for them).
 * Without any pictures the others keep a share of their leaves, one as large as the next (`thin`, `kept`). Where all have whole leaves, the most open ones may have their own again with what is left (`bent` triangles each).
 * @returns {{ bent: Set, whole: Set, simple: Set, twigs: Set, carded: Set, thin: Set, kept: number }}  of stems
 */
export function dress(units, room, { whole, least, card, most, twig = 0, share = 0, bent = whole }) {
  const list = [...units].sort((a, b) => b.open - a.open), n = list.length, done = { bent: new Set(), whole: new Set(), simple: new Set(), twigs: new Set(), carded: new Set(), thin: new Set(), kept: 1 }, own = (u) => u.leaves * least, apart = (u) => (u.twigs?.length ?? 1) * twig;
  const priced = card && list.some((u) => u.card), paid = [0]; for (const u of list) paid.push(paid.at(-1) + (u.card ?? card));
  const many = (from) => { if (!priced) return card ? Math.min(Math.floor(most / card), n - from) : 0; let lo = 0, hi = n - from; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (paid[from + mid] - paid[from] <= most) lo = mid; else hi = mid - 1; } return lo; }; // (of those from there on)
  const pictures = (from) => paid[from + many(from)] - paid[from], base = pictures(0), all = list.reduce((m, u) => m + own(u), 0), bare = !card && all > room, limit = twig ? base + (1 - share) * (room - base) : bare ? Math.max(0.6 * room, 2 * room - all) : room; let k = 0, t = 0, used = 0;
  while (k < n && used + own(list[k]) + pictures(k + 1) <= limit) used += own(list[k++]);
  if (twig) while (k + t < n && used + apart(list[k + t]) + pictures(k + t + 1) <= room) used += apart(list[k + t++]);
  if (k + t === n) while (t && used + own(list[k]) - apart(list[k]) <= room) { used += own(list[k]) - apart(list[k]); k++; t--; }
  if (bare) { const others = list.slice(k); done.kept = Math.max(0, room - used) / Math.max(1, others.reduce((m, u) => m + own(u), 0)); for (const u of others) done.thin.add(u.stem); }
  let spare = bare ? 0 : room - used - pictures(k + t); const last = k + t + many(k + t);
  list.forEach((u, i) => { if (i < k) { const more = u.leaves * (whole - least); if (more <= spare) { spare -= more; done.whole.add(u.stem); } else done.simple.add(u.stem); } else if (i < k + t) done.twigs.add(u.stem); else if (i < last) done.carded.add(u.stem); });
  if (bent > whole && done.whole.size === n) for (const u of list) { const more = u.leaves * (bent - whole); if (more > spare) break; spare -= more; done.whole.delete(u.stem); done.bent.add(u.stem); }
  return done;
}

/** The leaves of some shoots out of a pile (leaf-cards.js copyPile), as meshes: `keep` holds the indices of those shoots, `share` says how many of their leaves (`shell`: leaf-cards.js keepSpraySubset), `grow` how much larger those are. */
export function wear(pile, flat, half, keep, share = 1, shell = 0, grow = 1) {
  const leaves = copyPile(pile, flat, half), stays = new Uint8Array(1 + leaves.geometry.userData.stemOf.reduce((a, b) => Math.max(a, b), 0)); for (const k of keep) stays[k] = 1;
  keepStemLeaves(leaves, stays); if (share < 1 && leaves.count) keepSpraySubset(leaves, share, shell); if (grow !== 1 && leaves.count) growLeaves(leaves, grow); return leaves.count ? [leaves, ...splitPictures(leaves)] : [];
}

/**
 * Draws a level of a tree for a phone.
 * @param {Group} level
 * @param {object} t  of the full tree (tree.js): { species, seed, assets, barkMat, stems, terminalStems, maxLevel, pile: its leaves (leaf-cards.js copyPile), counts: how many on each end twig, sky (inner-light.js),
 *   wears: of a young tree what its shoots wear (carried.js), which is asked in the place of the builders, fruitPlan, headPlan, guests, accents: the full tree's flowers on its leaves' sheet, vines: how much sky a willow's hanging shoots leave open, known: what one level finds out for the next, bare: (wood) => marks its bare wood for an export }, and { room, rung, from: the metres from which it is seen, wood: the mesher's options, cards,
 *   limbCards, sheets: the pictures of its end twigs, of whole limbs, of a willow's curtains, or null, clone: (set) => whether another level wears them }
 * @returns {number} leaves, pictures and fruit on it
 */
export function phoneTree(level, t) {
  const { species, seed, assets, stems, terminalStems, maxLevel, pile, counts, sky, wears, rung, from, room } = t, share = SHARES[rung], tag = `${species.name}:${seed}`, open = (p) => (sky ? skyAt(sky, p.x, p.y, p.z) : 1), { plates } = t.wood;
  const loose = plates && [{ byHand: true }, { rung: 1 }, { rung: 2 }].slice(rung).map((how) => ({ plan: plates.plan, ...how })).find((how, i, all) => i === all.length - 1 || stems.reduce((n, s) => n + plateTriangles(s, how), 0) <= share.plates * room), wood = { ...t.wood, ...(loose && { plates: loose }) }, estimate = (list, how) => estimateBranchTriangles(list, { ...wood, ...how });
  let count = 0; const add = (m) => { if (!m) return; m.traverse((o) => { if (!o.isMesh) return; if (!o.userData.lockShadowPolicy) o.castShadow = o.receiveShadow = true; if (o.isInstancedMesh) count += o.count; }); level.add(m); };

  // Flowers in the round and mushrooms on the trunk: those deep in the crown a step simpler, until they fit
  const blooms = [[t.headPlan, assets.blooms, assets.bloomMat, 'blooms'], [t.guests, assets.guest?.blooms, assets.guest?.bloomMat, 'guests']].filter(([plan]) => plan).map(([plan, kinds, mat, name]) => { const m = buildBlooms(plan, kinds, mat, rung, null, (pile ? share.flowers : 0.5) * room, true); if (m) m.name = `${level.name}_${name}`; return m; }).filter((m) => m?.visible);

  const sum = (list) => list.reduce((n, m) => n + trianglesOf(m), 0), drawn = stems.filter((s) => (s.level < maxLevel || s.bare === 1 || maxLevel < 2) && (s.level === 0 || s.radii[0] > from * HALF_PIXEL));
  const bent = pile ? pile.geometry.index.count / 3 : 0, flat = species.foliage?.blade && bent > 2 ? species.foliage : null, whole = flat ? 2 : bent, least = pile ? leastOf(species.foliage, pile) : 1; // (how many triangles a leaf has: as on the full tree, lying flat, and as simple as it can be)
  // Near by, where a twig's picture shows, all leaves stay if they fit: then the wood and the fruit share what those leave. (A tree of many thin twigs, and pictures of whole limbs, keeps its round wood.)
  const leaves = (counts ?? []).reduce((n, c) => n + c, 0) * least, rest = room - leaves - sum(blooms), fruits = species.fruit?.atlas ? 3 : 2, likes = species.fruit && rung < fruits ? Math.max(share.fruit * room, Math.min(2 * share.fruit * room, (1 - share.limbs) * room - leaves)) : 0, tight = !rung && pile && (!t.limbCards || fullTwigs(counts)) && rest >= 0.18 * room && rest < likes + share.limbs * room;
  if (species.fruit && assets.fruitGeo && assets.fruitMat && rung < fruits) {
    const own = species.fruit, geo = own.atlas ? assets.fruitGeoLow : assets.fruitGeo, how = { rung: Math.min(2, rung + 1), room: tight ? 0.35 * rest : likes }, on = own.wood ? (own.outside > 0 && t.fruitPlan ? [...new Set(t.fruitPlan.entries.map((e) => e.stem))] : woodPieces(stems, own.wood)).filter((p) => p && drawn.includes(p.of)) : terminalStems;
    add(wears ? wears.fruit(terminalStems, own, new Rng(`${tag}:fruit0`), geo, assets.fruitMat, how.rung, own.atlas && own.outside > 0 ? [1, 0.5, 0.25][rung] : 1, new Set(drawn.map((s) => s.id)), how.room) : own.outside > 0 ? placeFruit(t.fruitPlan, geo, assets.fruitMat, { ...how, keep: own.atlas ? [1, 0.5, 0.25][rung] : 1, stems: on }) : buildFruits(on, { ...own, rung: how.rung, each: how.room / Math.max(1, t.known.fruit ?? 1) }, new Rng(`${tag}:fruit0`), geo, assets.fruitMat, stems));
  }
  // Flowers on the leaves' own sheet: on the bark, and on the twigs that keep their leaves, where the full tree has them (farther off half of them)
  const accents = species.foliage?.accents ?? [], onTwigs = (t.accents ?? []).filter((m) => !accents[m.name.slice(6)]?.wood), half = rung ? 0.5 : 1, flowers = (2 * half * onTwigs.reduce((n, m) => n + m.count, 0)) / Math.max(1, terminalStems.length);
  if (assets.leafMat && accents.some((a) => a?.wood)) for (const m of (wears ? wears.accents : buildAccentCards)(terminalStems, { ...species.foliage, bladeFlat: true, accents: accents.map((a) => (a?.wood ? a : null)) }, new Rng(`${tag}:accents0`), assets.leafMat, { stems, drawn: new Set(drawn.map((s) => s.id)), tag, rung })) add(m);
  const spent = trianglesOf(level) + sum(blooms), onTop = loose ? stems.reduce((n, s) => n + plateTriangles(s, loose), 0) : 0, byLimb = t.limbCards && pile ? new Set(stems.filter((s) => s.level === maxLevel - 1 && (!wears || wears.longEnough(s))).map((s) => s.id)) : null; // (whole limbs are dressed, or each twig by itself)
  const frame = byLimb && rung ? drawn.filter((s) => !byLimb.has(s.id)) : drawn; let { limbs, how } = limbsFor(frame, Math.min(share.limbs * room + onTop, room - spent - (tight ? leaves : 0)), estimate, open); const cutFine = estimate(limbs, how);

  // The crown
  let leafy = new Set();
  if (pile) {
    const units = new Map(), byId = new Map(stems.map((s) => [s.id, s]));
    terminalStems.forEach((stem, k) => { if (!counts[k]) return; const on = byLimb?.has(stem.parentId) ? byId.get(stem.parentId) : stem, u = units.get(on.id) ?? { stem: on, twigs: [], leaves: 0 }; u.twigs.push(stem); u.leaves += counts[k] + flowers / least; units.set(on.id, u); });
    const list = [...units.values()], lone = (s) => wears && t.limbCards && s.level === maxLevel; for (const u of list) { u.open = open(u.stem.points[u.stem.points.length >> 1]); if (lone(u.stem)) u.card = 2; } // (many of a young tree's shoots stand on no grown limb: they wear a twig's picture, not a limb's)
    const crown = room - spent - cutFine, cards = t.limbCards ?? t.cards, card = !cards ? 0 : t.limbCards || (t.pairs && list.length * 4 <= share.cards * crown) ? 4 : 2, done = dress(list, crown, { whole, least, ...(!rung && { bent }), card, most: share.cards * crown, ...(t.limbCards && t.cards && (wears || share.twigs) && { twig: 2, share: share.twigs || 1 }) }); // (far off, too, a young tree's shoots wear their own pictures: only the deepest of its limbs have that of a grown one, and only where there is no room for theirs)
    for (const [set, lies, half, kept] of [[done.bent, null, false, 1], [done.whole, flat, false, 1], [done.simple, flat, least === 1, 1], [done.thin, flat, least === 1, done.kept]]) { // (near by, as many as there is room for are bent as on the full tree)
      if (!set.size) continue; for (const u of list) if (set.has(u.stem)) for (const s of u.twigs) if ((s.id * 0.618034) % 1 < kept) leafy.add(s);
      const wearing = new Set(list.filter((u) => set.has(u.stem)).flatMap((u) => u.twigs)); const leaves = new Group(); leaves.name = 'foliage'; for (const m of wear(pile, lies, half, terminalStems.flatMap((s, k) => (wearing.has(s) ? [k] : [])), kept)) leaves.add(m); if (leaves.children.length) add(leaves);
    }
    const picture = (stems, cards, pair, how) => { const m = stems.length ? buildCardFoliage(stems, cards, new Rng(`${tag}:cards${rung}`), { growScale: 1, keepFraction: 1, crossed: pair, lookOut: true, ...how, cloneGeometry: t.clone(cards) }) : null; if (m) { m.name = 'twigCards'; add(m); } };
    const carded = [...done.carded]; picture([...list.filter((u) => done.twigs.has(u.stem)).flatMap((u) => u.twigs), ...carded.filter(lone)], t.cards, false, { windAt: 'base' }); picture(carded.filter((s) => !lone(s)), cards, card === 4, { views: ['front', 'top'], ...(!t.limbCards && { windAt: 'base' }) });
    if (assets.leafCenter) for (const set of [t.cards, t.limbCards]) set?.centerUniform.value.copy(assets.leafCenter.value);
  }
  if (t.vines) { // a willow's curtains: every shoot along fewer points of its curve; far off the pictures of whole curtains, on a coarser sheet
    const f = species.foliage, crown = room - spent - cutFine;
    if (rung === 2 && t.sheets) add(buildCardFoliage(terminalStems, t.sheets, new Rng(`${tag}:cards2`), { growScale: 1, keepFraction: 1, crossed: true, gravityAligned: true, stableKeep: true, floorMin: f.floorMin ?? 0.28, cardGrid: { cols: 2, rows: Math.max(3, Math.min(12, Math.floor(crown / (terminalStems.length * 8)))) } }));
    else {
      const grown = (draw) => (wears ? wears.vines(terminalStems, draw, assets.leafMat) : buildFoliage(terminalStems, { ...f, draw }, new Rng(`${tag}:willow-direct`), assets.leafMat, assets.leafCenter)), [rich, poor] = VINES[rung].map(({ at, sheets, wide }) => ({ rows: at.map((x) => Math.round(x * (f.segments ?? 12))), sheets, wide, cost: 2 * sheets * (at.length - 1) }));
      const seen = (t.known.vines ??= (() => { const list = []; grown((path) => { const p = path[Math.round(0.6 * (path.length - 1))]; list.push(skyAt(t.vines, p.x, p.y, p.z)); return null; }); return list; })());
      const ways = [], many = Math.max(0, Math.floor((crown - seen.length * poor.cost) / (rich.cost - poor.cost))); seen.map((open, k) => ({ open, k })).sort((a, b) => b.open - a.open || a.k - b.k).forEach(({ k }, i) => { ways[k] = i < many ? rich : (i + 1) * poor.cost <= crown ? poor : null; });
      add(grown((_, k) => ways[k]));
    }
  }
  for (const m of onTwigs) { const a = accents[m.name.slice(6)], own = copyPile(m, a.blade ? a : null); keepStemLeaves(own, m.userData.bearers.map((s, k) => (leafy.has(s) || (a.leafy && counts && !counts[k])) && (k * 0.618034) % 1 < half)); if (own.count) { if (half < 1) growLeaves(own, Math.SQRT2); own.name = m.name; const group = new Group(); group.name = 'foliage'; group.add(own); add(group); } }

  // The wood, and what stands on it. What the crown has left over makes the limbs rounder, and draws the end twigs that show most
  const fine = { terminalSides: 3, terminalRingStride: 4 }; let left = room - trianglesOf(level) - sum(blooms) - cutFine, twigs = [];
  if (left > 0.03 * room) {
    ({ limbs, how } = limbsFor(frame, cutFine + 0.4 * left, estimate, open)); left += cutFine - estimate(limbs, how); const on = new Set(limbs.map((s) => s.id));
    for (const s of stems.filter((s) => s.level === maxLevel && s.bare !== 1 && (leafy.has(s) || !pile) && on.has(s.parentId) && !on.has(s.id) && s.radii[0] > from * HALF_PIXEL).map((s) => ({ s, shows: s.radii[0] * (0.3 + open(s.points[s.points.length >> 1])) })).sort((a, b) => b.shows - a.shows || a.s.id - b.s.id).map((e) => e.s)) { const n = estimate([s], { ...how, ...fine }); if (n > left) break; left -= n; twigs.push(s); }
  }
  const geo = buildBranchGeometry(wears ? wears.wood([...limbs, ...twigs]) : [...limbs, ...twigs], { ...wood, ...how, ...fine });
  shadeWood(geo, sky); geo.computeBoundingBox(); const branches = new Mesh(geo, t.barkMat); t.bare?.(branches); add(branches); for (const m of blooms) level.add(m);
  return count;
}
