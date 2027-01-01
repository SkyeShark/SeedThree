// Assemble a renderable tree: skeleton → mesh at several detail levels → THREE.LOD.
// One Weber-Penn skeleton is shared by every level (identical silhouette, no pop);
// levels differ only in cylinder resolution and foliage mode. The far billboard
// level (crossplane impostor) is baked separately and attached in main.js.

import { BufferAttribute, Group, InstancedMesh, LOD, Mesh, MeshStandardNodeMaterial, Vector3 } from 'three/webgpu';
import { Rng } from './rng.js';
import { generateSkeleton } from './weber-penn.js';
import { buildBranchGeometry, estimateBranchTriangles } from './branch-mesh.js';
import { buildFoliage, copyPile, thickWood, keepSpraySubset, growLeaves, keepStemLeaves, buildAccentCards, oneTriangle, splitPictures } from './leaf-cards.js';
import { buildCardFoliage, stableStemSubset, crossedTwigCards } from './branch-cards.js';
import { planYuccaLeaves, buildYuccaLeaves, skirtCover, shootTaper, snowSeats } from './yucca-leaves.js';
import { planBlooms } from './yucca-blooms.js';
import { planHeads, shootTips } from './flower-heads.js';
import { generateClimber } from './climber.js';
import { generateBed } from './mushroom-bed.js';
import { FELLED, drawnAs } from './felled-wood.js';
import { planEnds } from './mushrooms.js';
import { planLitter, buildLitter } from './litter.js';
import { weather, deadLayers } from './deadwood.js';
import { bareWood, barkOnWood } from './bare-wood.js';
import { sameGrown, youngOf } from './grow-up.js';
import { carried } from './carried.js';
import { planAgaveLeaves, buildAgaveLeaves, agaveSnowSeats, sizeOffsets } from './agave-leaves.js';
import { planFern, buildFern, forGroves } from './fern.js';
import { planHerb, buildHerb } from './herb-leaves.js';
import { bloomsCost, buildBlooms } from './blooms.js';
import { planGuests } from './guests.js';
import { generateDichotomous, buildMergedMesh, mergedTriangles, stemFoliageView } from './dichotomous.js';
import { planCactus, buildCactusBody, buildAreoleRows, cactusSnowSeats, phoneRung } from './cactus-body.js';
import { makeCactusSkinMaterial } from './cactus-material.js';
import { cactusExports } from './cactus-export.js';
import { buildFruits, hangFruit, lightFruit, planFruit, placeFruit } from './fruit.js';
import { woodPieces } from './on-wood.js';
import { planPlates } from './bark-plates.js';
import { selfPrune } from './self-pruning.js';
import { FULL, OUT_OF_SIGHT, PHONE_NEAR, PHONE_SPARE, phoneRooms, setLodDistances, stepDown, trianglesOf } from './lod-distances.js';
import { phoneShrub } from './phone-shrub.js';
import { fullTwigs, leastOf, phoneTree } from './phone-tree.js';
import {
  layoutCrown, buildCrownGeometry, buildFrondCardFoliage, mergeIndexedGeometries, FROND_LOD_SPECS, FROND_PHONE_SPECS, FROND_DEFAULTS,
} from './frond-builder.js';
import { planTrunk, trunkGeometry } from './palm-trunk.js';

// The joints a rung can show: metres of radius of the slightest limb that wears a collar, and its extra rings.
const JOINTS = [{ least: 0.045, rings: 4 }, { least: 0.09, rings: 2 }, { least: 0.09, rings: 0 }];
// What is slight on a tree whose trunk is 28 cm in radius or more; on a slighter one as much less (a redbud's limbs are 2 cm).
export const jointsOf = (stems, rung) => {
  const trunk = stems[0], at = trunk ? trunk.radii[Math.min(trunk.radii.length - 1, Math.round(trunk.radii.length * 0.2))] : 1, joints = JOINTS[Math.min(rung, 2)];
  return { ...joints, least: joints.least * Math.min(1, at / 0.28) };
};

// Branch/trunk mesh-quality slider: the DEFAULT position, used as the
// normalization anchor everywhere the slider is consumed. At the default the
// tuned budgets hold; slider = 1 is the rich state (12-sided undecimated
// tubes). Shared with the UI + headless API.
export const MESHQ_DEFAULT = 0.8;

// Foliage/card groups own their InstancedMesh buffers. Their materials are
// species/card-cache assets, and card quads marked shared belong to the bake
// cache, so reconciliation must free only private geometry + mesh buffers.
function disposeTransientGroup(group) {
  group.traverse((o) => {
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    if (o.isInstancedMesh) o.dispose();
  });
}

function removeTransientGroup(parent, key) {
  const group = parent.userData[key];
  if (!group) return;
  parent.remove(group);
  disposeTransientGroup(group);
  parent.userData[key] = null;
}

// The mean wind weight along the terminal stems — the twigs the foliage hangs
// from (leaf-cards anchors interpolate stem.winds), so the far impostor's crown
// sways with LOD0's foliage amplitude (shrubs' windWeightScale included).
function meanFoliageWind(terminalStems) {
  let sum = 0, n = 0;
  for (const s of terminalStems ?? []) for (const w of s.winds ?? []) { sum += w; n++; }
  return n ? sum / n : 0.9;
}

function cardGeometries(cards) {
  const out = [];
  for (const variant of cards?.variants ?? []) {
    if (variant.geometry) out.push(variant.geometry);
    for (const other of [variant.side, variant.top]) if (other?.geometry) out.push(other.geometry);
  }
  return out;
}

// The foliage-only twig card set LOD2 places on the terminal twigs (one per twig), when the app has baked it.
function twigCardSet(branchCards, maxLevel) {
  const set = branchCards?.byLevel?.get(`${maxLevel}:fol`) ?? null;
  return set?.variants?.length && set.foliageOnly && !set.gravityAligned && !set.preserveGuideLength ? set : null;
}

// Leaves per stem of a buildFoliage mesh (geometry userData.stemOf: each leaf's index into the stems it was grown on).
function stemLeafCounts(foliage, nStems) {
  const stemOf = foliage.geometry.userData.stemOf;
  if (!stemOf) return null;
  const counts = new Int32Array(nStems);
  for (let k = 0; k < foliage.count; k++) counts[stemOf[k]]++;
  return counts;
}

// LOD1 past its leaf budget: keep the leaves of whole twigs, about `keep` of them, and name the twigs whose leaves go
// (their LOD2 cards stand in). Twigs rank by how far out they stand in their own direction from the crown's middle
// (12 azimuths x 6 elevation bands, as keepSpraySubset's envelope), blended with an identity score, so the outline
// keeps its real leaves longest and the cards spread through the inside rather than in patches.
function twigCardRung(foliage, stems, counts, keep, shell = 0.7) {
  const live = [];
  const c = new Vector3();
  let total = 0;
  for (let i = 0; i < stems.length; i++) {
    if (!counts[i] || stems[i].points.length < 2) continue;
    const p = stems[i].points[stems[i].points.length >> 1];
    live.push({ i, p, r: 0, bin: 0, score: 0 });
    c.addScaledVector(p, counts[i]);
    total += counts[i];
  }
  const keepStem = new Uint8Array(stems.length);
  for (let i = 0; i < stems.length; i++) if (counts[i] && stems[i].points.length < 2) keepStem[i] = 1; // nothing to card
  if (!live.length) return { carded: [] };
  c.divideScalar(total);
  const AZ = 12, EL = 6, far = new Float32Array(AZ * EL).fill(1e-6);
  for (const t of live) {
    const dx = t.p.x - c.x, dy = t.p.y - c.y, dz = t.p.z - c.z;
    t.r = Math.hypot(dx, dy, dz);
    const az = Math.min(AZ - 1, Math.floor((Math.atan2(dz, dx) / (2 * Math.PI) + 0.5) * AZ));
    const el = Math.min(EL - 1, Math.floor(((t.r > 1e-6 ? dy / t.r : 0) * 0.5 + 0.5) * EL));
    t.bin = el * AZ + az;
    far[t.bin] = Math.max(far[t.bin], t.r);
  }
  const golden = 0.6180339887498949;
  for (const t of live) t.score = shell * (1 - t.r / far[t.bin]) + (1 - shell) * ((((stems[t.i].id ?? t.i) + 1) * golden) % 1);
  live.sort((a, b) => a.score - b.score || a.i - b.i);
  const target = keep * total;
  let held = 0;
  const carded = [];
  for (const t of live) {
    if (held < target) { keepStem[t.i] = 1; held += counts[t.i]; } else carded.push(stems[t.i]);
  }
  keepStemLeaves(foliage, keepStem);
  return { carded };
}

// A mesh kept for the next edit stands in its level only while it has something to show: flowers switched off stayed there,
// hidden, with the last plant's in them, and an export wrote them, the far picture's calibration counted them.
function stand(level, mesh) {
  if (mesh.visible) { if (mesh.parent !== level) level.add(mesh); } else if (mesh.parent) { mesh.removeFromParent(); mesh.geometry.dispose(); }
}

// One rung of a ribbed cactus: skin, spines, and what stands on it. An edit rewrites the meshes in place. `room`: for so many triangles (a phone's).
function drawCactusLevel(level, plan, rung, key, assets, room = 0) {
  const kept = level.userData, add = (slot, mesh, name) => { if (!mesh) return mesh; if (!kept[slot]) { mesh.name = `${level.name}_${name}`; kept[slot] = mesh; } stand(level, mesh); return mesh; };
  const plain = (assets.cactusExports ??= cactusExports(assets, level.name.replace(/_LOD\d+$/, ''))), whole = new Map([...plan.pieces].filter(([, piece]) => !piece.hole)), pieces = room && assets.blooms ? Math.min(0.2 * room, bloomsCost(rung < 2 ? plan.pieces : whole, assets.blooms, rung)) : 0;
  const how = room ? phoneRung(plan, room - pieces, rung < 2) : rung, shown = (room ? how.holes : rung < 2) ? plan.pieces : whole; // (a hole needs its mouth cut into the skin)
  const body = add('barkMesh', buildCactusBody(plan, how, assets.barkMat ?? makeCactusSkinMaterial(assets), kept.barkMesh), 'branches');
  Object.assign(body.userData, { exportLayers: () => plain.body(body), snowSeats: () => new Float32Array(0) }); // (for a .glb: export-glb.js; for a host's snow: all of it rests where the rows say)
  if (assets.spineMat) {
    const rows = add('spineMesh', buildAreoleRows(plan, how, new Rng(`${key}:rows`), assets.spineMat, kept.spineMesh), 'spines');
    if (rows) Object.assign(rows.userData, { snowSeats: () => cactusSnowSeats(plan), exportLayers: () => plain.rows(rows) }); // (for a host's snow: snow.js)
  }
  if (assets.blooms) {
    add('bloomMesh', buildBlooms(shown, assets.blooms, assets.bloomMat, Math.min(2, rung), kept.bloomMesh, ...(room ? [pieces, true] : [])), 'blooms');
  }
}

/** The logs, stumps, dead trunks and twigs that mushrooms grow on or among, as one level draws them; into `target`, if there is one. */
function bedWood(stems, species, i, target = null) {
  const made = buildBranchGeometry(stems, { tileWorldSize: species.tileWorldSize ?? 1.5, tileThin: species.tileThin, ...FELLED[i] }); if (!target) return made;
  for (const name of Object.keys(target.attributes)) if (!made.attributes[name]) target.deleteAttribute(name); for (const [name, a] of Object.entries(made.attributes)) target.setAttribute(name, a); target.setIndex(made.index); target.computeBoundingSphere(); target.computeBoundingBox(); return target;
}

// What has its leaves worked out one by one, as sheets of their own: ferns, herbs, and the dead leaves that lie round mushrooms.
const LOW = { fern: [planFern, buildFern], herb: [planHerb, buildHerb], litter: [planLitter, buildLitter] };

// Dichotomous plants: one stochastic L-system skeleton (shared across LODs),
// meshed as ONE merged tube per level (fewer rings at distance), each tip
// capped by a rosette. No card baking — real geometry with density LOD.
function buildDichotomousTree(species, seed, assets, lodOpts, reuse = null) {
  const speciesSlug = species.name.replace(/\s+/g, '_');
  const skRng = new Rng(`${species.name}:${seed}`);
  // Crown clearance tracks the (live) rosette radius so bigger rosettes push
  // branches further apart automatically.
  const skParams = { ...species.params, tipClearance: (species.foliage?.leafLen ?? species.foliage?.clusterSize ?? 0.5) * 0.9 };
  const { stems, terminalStems, size } = (species.params.bed ? generateBed : species.params.climb ? generateClimber : generateDichotomous)(skParams, skRng), agave = species.foliage?.kind === 'agave'; // (thick leaves, bodies of their own: agave-leaves.js)
  if (agave) sizeOffsets(terminalStems, species.foliage, new Rng(`${species.name}:${seed}:offsets`), species.plantSink);
  // A ribbed cactus is planned once: one smooth body, its rows of spines, what stands on its tips and what has been pecked
  // into it (cactus-body.js); each rung draws its share.
  const cactusPlan = species.cactus ? planCactus(stems, species.cactusBody, new Rng(`${species.name}:${seed}:body`), assets.blooms ?? null) : null;

  // Joshua tree / yuccas: every leaf of the tree is planned once (yucca-leaves.js); each rung draws its share of them,
  // finer near, fewer and wider far, so the leaves of all rungs stand in the same places.
  const yucca = species.foliageType === 'rosette' && !species.cactus && species.foliage !== false && !!assets.rosetteMat;
  const bloomPlan = yucca && assets.blooms ? planBlooms(terminalStems, stems, species.foliage, new Rng(`${species.name}:${seed}:blooms`), assets.blooms) : null;
  const leafPlan = yucca ? (agave ? planAgaveLeaves : planYuccaLeaves)(...(agave ? [terminalStems, { ...species.foliage, ground: species.plantSink }] : [terminalStems, stems, species.foliage]), new Rng(`${species.name}:${seed}:leaves`), bloomPlan) : null;
  // The flower heads of a shrub, grown from its own seed (flower-heads.js): planned once, each rung draws them with fewer triangles.
  // (With its leaves and mushrooms hidden, foliage false, a log is still a log: its sawn ends stay.)
  const headPlan = species.foliageType !== 'sprayClusters' || !assets.blooms?.grown?.head ? null : species.foliage !== false ? planHeads(terminalStems, stems, species.foliage, new Rng(`${species.name}:${seed}:blooms`), assets.blooms.grown) : species.params.bed ? planEnds(stems, assets.blooms.grown) : null;
  // A fern: every frond and leaflet planned once (fern.js), each rung draws the same ones with fewer triangles. A herb likewise, every leaf a bent sheet of its own (herb-leaves.js).
  const [planLow, buildLow] = LOW[species.foliage?.kind] ?? [], fernPlan = planLow && assets.clusterMat ? planLow(terminalStems, { ...species.foliage, size, ground: species.plantSink ?? 0.2 }, new Rng(`${species.name}:${seed}:fronds`), stems) : null;
  const taperOf = leafPlan && !agave ? shootTaper(terminalStems, stems, species.foliage) : null;
  const coverOf = species.thatchBark ? (species.foliage === false ? () => 0 : skirtCover(terminalStems, stems, species.foliage)) : null;

  // LOD sliders wired to the rosette/cactus path:
  //  • lod1/lod2Density → per-LOD LEAF density (Joshua/yucca) and SPINE density
  //    (saguaro), MULTIPLYING the defaults so density=1 keeps the current look.
  //  • lod1/lod2Dist → switch distances. (budget%/prune don't apply — no branch cards.)
  // The mesh-quality slider is a BRANCH/TRUNK dial ONLY (user call): it never
  // touches the leaves. It's normalized around MESHQ_DEFAULT so the default
  // position reproduces the tuned look and slider = 1 buys richer tubes.
  const q = Math.max(0.3, lodOpts.meshQuality ?? MESHQ_DEFAULT);
  const qn = Math.min(1.25, q / MESHQ_DEFAULT); // 1 at the default position
  const d1 = lodOpts.lod1Density ?? 1, d2 = lodOpts.lod2Density ?? 1;
  const rs = (base) => Math.max(4, Math.round(base * qn)); // per-LOD tube (branch/trunk) radial detail — the slider's domain
  // Ring decimation (ringMaxSpacing/ringKeepAngle → buildMergedMesh) is the
  // LENGTHWISE tri lever: the skeleton's ring cadence is hero-dense, so reduced
  // LODs drop low-shape rings and spend the savings on ROUND cross-sections —
  // a tube below 6 radial sides reads as a square strut, unusable as an asset.
  // The slider owns BOTH tube axes (user call): sides via rs() above, and the
  // HORIZONTAL rings via ring() below — under the default the decimation ramps
  // up on every level INCLUDING the hero LOD0 (untouched at/above the default,
  // so the tuned budgets hold; lowQ runs 0 at the default → 1 at the floor).
  const lowQ = Math.max(0, (MESHQ_DEFAULT - q) / (MESHQ_DEFAULT - 0.3));
  const ring = (spacing, angle) => ({ ringMaxSpacing: spacing + 0.6 * lowQ, ringKeepAngle: angle + 15 * lowQ });
  const shrub = species.foliageType === 'sprayClusters';
  const nativeSides = species.params.radialSegs ?? 10;
  const levels = shrub
    // SHRUB LADDER: tubes dominate a shrub's triangles (sprays are a few hundred
    // tris), so the reduction levers are SIDES + ring decimation — and every
    // reduced rung must stay at or below LOD0's native sides. (The rosette
    // ladder's rungs assumed Joshua-fat tubes and could exceed a thin shrub's
    // LOD0 — the "lower LOD is heavier than the main one" report.)
    ? [
      { name: 'LOD0', distance: 0, radialSegs: rs(nativeSides), rosetteDensity: 1, ...ring(0, 0) },
      // Budget goes where the silhouette is: sprays draw a shrub's outline and cost
      // little (a few hundred tris); the tubes are 80–90% of every rung. So the rungs
      // keep LOD0's own sprays (nested, shell-first — see keepSpraySubset) and take
      // their savings from girth: at the switch distances a stem is a few pixels
      // wide, where 4 sides, then 3, read as round.
      { name: 'LOD1', distance: lodOpts.lod1Dist ?? 35, radialSegs: Math.min(rs(4), nativeSides), rosetteDensity: d1, ...ring(0.5, 18) },
      { name: 'LOD2', distance: lodOpts.lod2Dist ?? 80, radialSegs: Math.min(3, nativeSides), rosetteDensity: 0.9 * d2, ...ring(0.9, 26) },
    ]
    : [
      { name: 'LOD0', distance: 0, radialSegs: rs(nativeSides), rosetteDensity: 1, leafDetail: 0, ...ring(0, 0) },
      { name: 'LOD1', distance: lodOpts.lod1Dist ?? 35, radialSegs: rs(6), rosetteDensity: d1, leafDetail: 1, ...ring(0.35, 12) },
      { name: 'LOD2', distance: lodOpts.lod2Dist ?? 80, radialSegs: rs(6), rosetteDensity: d2, leafDetail: 2, ...ring(0.6, 18) },
    ];
  if (species.cactus) levels.forEach((lv, i) => { lv.cactusRung = i; });

  // A level that is too heavy for a phone gives way there to one drawn for its room, of the same name and from the same distance on (phone-shrub.js); the full plant itself stays beside them, out of sight.
  const rooms = lodOpts.mobileTarget ? phoneRooms(lodOpts.phoneNear) : null; let full = null, piles = [];

  // REUSE: when the SAME rosette species is already on screen, we rewrite the
  // existing meshes' buffers IN PLACE (same LOD, same level Groups, same bark
  // geometry object, same per-cone InstancedMeshes) instead of building new
  // render objects. WebGPU compiles a pipeline PER render object, so reusing the
  // objects skips the heavy SSS/bark recompile that caused the ~0.8s edit freeze.
  const lod = reuse ?? new LOD();
  lod.name = `${species.name} (seed ${seed})`;
  const stats = [];
  // Card sets already placed by an earlier rung THIS build: a repeat placement
  // must clone the card quads (see buildCardFoliage opts.cloneGeometry) or the
  // second rung's per-instance wind attrs overwrite the first's.
  const placedCardGeometries = new Set();
  let fruitPlan = null; // fruit that seeks the outside: planned on LOD0, drawn on each near rung (fruit.js)
  let skyInside = null; // how much sky its leaves leave open, place by place (inner-light.js)
  const stands = (name) => lod.levels.find((l) => l.object.userData?.lodName === name)?.object; // (by name: setLodDistances sorts them by distance, and the far picture stands among them)
  /** A level that is drawn: into its place; or, too heavy for a phone, out of its way. @returns whether it stays */
  const settle = (level, lv, i) => {
    if (rooms && !lv.room && trianglesOf(level) > rooms[i] * PHONE_SPARE) {
      levels.splice(levels.indexOf(lv) + 1, 0, { name: lv.name, distance: lv.distance, room: rooms[i] }); if (i) { if (level.parent !== lod) disposeTransientGroup(level); return false; }
      Object.assign(level.userData, { lodName: FULL, hiddenInApp: true }); level.name = `${speciesSlug}_${FULL}`; if (level.parent !== lod) lod.addLevel(level, OUT_OF_SIGHT, 0.05); return false;
    }
    if (lv.room) stepDown(rooms, i, level); if (level.parent !== lod) lod.addLevel(level, lv.distance, 0.05); return true;
  };
  /** What a desk's farther level has at the least: its tubes, its shoots' leaves and its flowers. One that these alone make too heavy for a phone need not be drawn first. */
  const atLeast = (lv, i) => (species.params.bed ? 0 : mergedTriangles(stems, { ...species.params, rung: i, radialSegs: lv.radialSegs, ringMaxSpacing: lv.ringMaxSpacing, ringKeepAngle: lv.ringKeepAngle })) + bloomsCost(headPlan ?? bloomPlan, assets.blooms, i)
    + 2 * (lv.rosetteDensity ?? 1) * (species.foliage?.farther?.keep?.[i - 1] ?? 1) * piles.reduce((n, { counts }) => n + counts.reduce((a, b) => a + b, 0), 0);
  for (let at = 0, i = 0; at < levels.length; at++) {
    i = +levels[at].name.slice(3); if (rooms && i && !levels[at].room && !cactusPlan && atLeast(levels[at], i) > rooms[i] * PHONE_SPARE) levels[at] = { name: levels[at].name, distance: levels[at].distance, room: rooms[i] };
    const lv = levels[at], again = at === 0 && stands(FULL), level = again || stands(lv.name) || new Group(); full ??= level;
    if (again) { const own = stands(lv.name); if (own) { lod.levels.splice(lod.levels.findIndex((l) => l.object === own), 1); lod.remove(own); disposeTransientGroup(own); } } // (the plant that was too heavy for a phone may be light enough now, and takes its name back)
    if (again || !level.userData.lodName) { level.name = `${speciesSlug}_${lv.name}`; level.userData.lodName = lv.name; }
    level.userData.hiddenInApp = false; if (!lv.room) removeTransientGroup(level, 'headMesh'); // (true for a full plant that is too heavy for a phone; only a phone's flowers are pictures)

    if (lv.room) {
      const bark = (stems, how, into) => buildMergedMesh(stems, { ...species.params, rung: i, ...how, ...(coverOf ? { coverOf } : {}), ...(leafPlan ? { taperOf } : {}) }, into);
      const thick = leafPlan ? (room, kept) => { if (!agave) return buildYuccaLeaves(leafPlan, assets.rosetteMat, { detail: i, room }, kept); let mesh = kept; for (let detail = i; detail < 4; detail++) { mesh = buildAgaveLeaves(leafPlan, assets.rosetteMat, { detail }, mesh); if (trianglesOf(mesh) <= room) break; } mesh.userData.snowSeats = () => agaveSnowSeats(leafPlan); return mesh; }
        : fernPlan ? (room) => { // (the next coarser fronds or leaves where these are too many, and then fewer of them)
          removeTransientGroup(level, 'folGroup'); const grown = (detail, density = 1) => buildLow(fernPlan, assets.clusterMat, { view: (s) => stemFoliageView(s, { ...species.params, ringMaxSpacing: 0.35, ringKeepAngle: 14 }), detail, density, room, center: assets.clusterCenter });
          let detail = i, leaves = grown(detail); while (detail < 2 && trianglesOf(leaves) > room * PHONE_SPARE) leaves = grown(++detail); return trianglesOf(leaves) > room * 1.2 ? grown(2, room / trianglesOf(leaves)) : leaves;
        } : null;
      const leafInstances = phoneShrub(level, {
        species, seed, assets, stems, terminalStems, sides: nativeSides, sky: skyInside, piles, cards: lodOpts.branchCards?.byLevel?.get('sprigs') ?? null, heads: headPlan ?? bloomPlan ? { plan: headPlan ?? bloomPlan, cost: (rung) => bloomsCost(headPlan ?? bloomPlan, assets.blooms, rung), cards: lodOpts.branchCards?.byLevel?.get('heads')?.variants[0] ?? null } : null,
        leaves: thick, full, fruitPlan, tubes: species.params.bed ? null : bark, bed: (into) => bedWood(stems, species, drawnAs(i, true), into), wood: (coverOf && assets.thatchBarkMat) ? assets.thatchBarkMat : (assets.barkMat ?? makeBarkMaterial(assets)),
        cactus: cactusPlan ? (level, room) => drawCactusLevel(level, cactusPlan, i, `${species.name}:${seed}`, assets, room) : null, rung: i, room: lv.room, from: lv.distance || (lodOpts.lod1Dist ?? 35) / 1.5,
      });
      settle(level, lv, i); stats.push({ name: lv.name, distance: lv.distance, leafInstances }); continue;
    }

    if (cactusPlan) {
      drawCactusLevel(level, cactusPlan, lv.cactusRung, `${species.name}:${seed}`, assets);
      if (settle(level, lv, i)) stats.push({ name: lv.name, distance: lv.distance, leafInstances: 0 });
      continue;
    }

    // Bark cylinders — rewrite the existing geometry's attributes in place on
    // reuse (keeps the Mesh + geometry identity → no recompile), else build fresh
    // and remember the Mesh for next time. Where a species has a skirt, the bark under
    // it wears the thatch map (aCover), so gaps between the leaves show older leaves.
    const meshParams = {
      ...species.params, radialSegs: lv.radialSegs, rung: i,
      // Ring decimation: the mesh-time lever that thins a stem along its LENGTH
      // (radialSegs only cuts girth — leaning on it alone squared the branches).
      ...(lv.ringMaxSpacing ? { ringMaxSpacing: lv.ringMaxSpacing, ringKeepAngle: lv.ringKeepAngle } : {}),
      ...(coverOf ? { coverOf } : {}),
      ...(leafPlan ? { taperOf } : {}),
    };
    const barkMat = (coverOf && assets.thatchBarkMat) ? assets.thatchBarkMat : (assets.barkMat ?? makeBarkMaterial(assets));
    let branches = level.userData.barkMesh;
    const tubes = species.params.bed ? (target) => bedWood(stems, species, i, target) : (target) => buildMergedMesh(stems, meshParams, target); // (dead wood is drawn as an old tree's is)
    if (reuse && branches) {
      tubes(branches.geometry);
    } else {
      const geo = tubes();
      branches = new Mesh(geo, barkMat);
      branches.castShadow = true; branches.receiveShadow = true;
      level.add(branches);
      level.userData.barkMesh = branches;
    }
    if (species.params.bed) branches.userData.exportLayers = branches.geometry.attributes.aDead ? () => deadLayers(branches, assets, species.barkLayers?.deadTile ?? BARK_LAYER_DEFAULTS.deadTile, level.name) : undefined; // (a .glb gets the bare wood as a mesh of its own)

    // Flower heads: where they are more than there is room for, those deep in the shrub are drawn a step simpler (blooms.js).
    const drawHeads = (room) => {
      const kept = level.userData.bloomMesh ?? null, heads = buildBlooms(headPlan, assets.blooms, assets.bloomMat, Math.min(2, i), kept, Math.max(12000, room - trianglesOf(level) + trianglesOf(kept)));
      if (heads && !kept) { heads.name = `${level.name}_blooms`; level.userData.bloomMesh = heads; }
      if (heads) stand(level, heads);
    };

    let leafInstances = 0;
    if (fernPlan && (lv.rosetteDensity ?? 1) > 0) {
      removeTransientGroup(level, 'folGroup');
      const fern = buildLow(fernPlan, assets.clusterMat, { view: (s) => stemFoliageView(s, meshParams), detail: i, density: Math.min(1, (lv.rosetteDensity ?? 1) / (i === 2 ? 0.9 : 1)), center: assets.clusterCenter });
      fern.name = `${level.name}_leaves`; level.add(fern); level.userData.folGroup = fern; leafInstances += fern.userData.leafCount;
    } else if (species.foliageType === 'sprayClusters' && assets.clusterMat && species.foliage !== false && (lv.rosetteDensity ?? 1) > 0) {
      // SHRUB foliage: the authored leaf-spray sheet placed by leaf-cards'
      // cluster grammar on the dichotomous terminal stems — same branch-frame
      // anchoring as temperate cluster cards, so sprays ride their twigs.
      // Rebuilt per level (a few dozen instances; material is cached).
      removeTransientGroup(level, 'cardGroup');
      removeTransientGroup(level, 'folGroup');
      // Every rung grows LOD0's own spray set (LOD0's seed, LOD0's count) and keeps a
      // nested, shell-first subset of it (keepSpraySubset): a rung switch never moves
      // a spray, it only thins the interior, so the silhouette holds while the
      // instance count — the budget — drops. (Re-rolling fewer sprays per rung moved
      // every spray at each switch: the silhouette jumped even when coverage matched.)
      const frng = new Rng(`${species.name}:${seed}:sprays0`);
      const sprayDensity = lv.rosetteDensity ?? 1;
      const sprays = species.foliage.clustersPerBranch ?? 2, fullCount = sprays > 0 ? Math.max(1, Math.round(sprays * size * size)) : 0; // (a small plant and a large one stand equally dense: their crowns' surface goes with the square of their size)
      // foliage.farther { keep: [middle, far], grow: [middle, far], shell }: twigs with leaves at life size are many, and at the first switch such a leaf is
      // a pixel wide; there a share of them, so much larger, covers as much. `shell`: how far those farthest from the plant's middle stay rather than the
      // others (0.7, as is right for a crown; 0, evenly, for a vine: the farthest of a fence are its two ends, and between them it would be bare).
      const far = i > 0 ? species.foliage.farther : null, grow = far?.grow?.[i - 1] ?? 1;
      const sprayKeep = Math.max(1, Math.round(fullCount * sprayDensity)) / fullCount * (far?.keep?.[i - 1] ?? 1);   // the rung's budget
      const bent = species.foliage.blade?.far, cfg = { ...species.foliage, mode: 'clusters', clustersPerBranch: fullCount, bladeFlat: lv.name !== 'LOD0' && !bent };
      if (bent && i > 0) cfg.blade = { ...species.foliage.blade, rows: bent[Math.min(i, bent.length) - 1] }; // (blade.far: rows of the middle and the far level; without it they lie flat)
      // Anchor sprays on the SAME decimated stem view the tube mesher renders
      // at this level: reduced LODs pull rings onto the gnarl's mean curve, and
      // cards anchored to the raw skeleton hover beside the smoothed twigs.
      const anchorView = (s) => stemFoliageView(s, meshParams);
      const fol = buildFoliage(terminalStems.filter((s) => !s.leafless).map(anchorView), cfg, frng, assets.clusterMat, assets.clusterCenter);
      if (fol && sprayKeep < 1) keepSpraySubset(fol, sprayKeep, far?.shell);
      if (fol && grow !== 1) growLeaves(fol, grow);
      // parentSprays (0..1): sub-terminal parents also carry sprays — the
      // mid-canopy fill of the eidoverse shrub look. Fraction scales the
      // per-branch count; the terminals' call above owns the dome centre.
      let parentFol = null;
      const pFrac = fullCount > 0 ? species.foliage.parentSprays ?? 0 : 0; // (a shrub without its leaves has none anywhere)
      if (pFrac > 0) {
        const parents = stems.filter((s) => !s.terminal && (species.foliage.fromTheFoot || s.children.some((ch) => ch.terminal))); // (an ocotillo's canes are leafy from foot to tip)
        if (parents.length) {
          parentFol = buildFoliage(parents.map(anchorView),
            { ...cfg, clustersPerBranch: Math.max(1, Math.round(cfg.clustersPerBranch * pFrac)) },
            new Rng(`${species.name}:${seed}:psprays0`), assets.clusterMat, null);
          if (parentFol && sprayKeep < 1) keepSpraySubset(parentFol, sprayKeep);
          if (parentFol && grow !== 1) growLeaves(parentFol, grow);
        }
      }
      // Flowers (foliage.accents), on the twigs or, with `wood`, on the bark of older stems: from the skeleton itself, so that each
      // stays where it is on every rung.
      const flowers = species.foliage.accents?.length ? buildAccentCards(terminalStems, cfg, new Rng(`${species.name}:${seed}:accents0`), assets.clusterMat, { stems, tag: `${species.name}:${seed}`, rung: i }) : [];
      if (rooms && i === 0) piles = [[fol, terminalStems.filter((s) => !s.leafless)], [parentFol, stems.filter((s) => !s.terminal && (species.foliage.fromTheFoot || s.children.some((ch) => ch.terminal)))]].filter(([pile]) => pile).map(([pile, own]) => ({ pile: copyPile(pile), counts: stemLeafCounts(pile, own.length), stems: own }));
      if (fol || parentFol || flowers.length) {
        const grp = new Group();
        for (const m of [...[fol, parentFol].flatMap((pile) => (pile ? [pile, ...splitPictures(pile)] : [])), ...flowers]) {
          m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; leafInstances += o.count || 0; } });
          grp.add(m);
        }
        level.add(grp);
        level.userData.folGroup = grp;
      }
      if (i === 0) skyInside = skyThroughLeaves([level.userData.folGroup], species.foliage);
      shadeWood(branches.geometry, skyInside);
    } else if (leafPlan && (lv.rosetteDensity ?? 1) > 0) {
      // On reuse the mesh's buffers are rewritten in place, so the pipeline never recompiles.
      const reuseLeaves = level.userData.folGroup ?? null;
      const leaves = (agave ? buildAgaveLeaves : buildYuccaLeaves)(leafPlan, assets.rosetteMat, { detail: lv.leafDetail ?? 0, density: lv.rosetteDensity ?? 1 }, reuseLeaves);
      leafInstances += leaves.userData.leafCount;
      leaves.userData.snowSeats = () => (agave ? agaveSnowSeats(leafPlan) : snowSeats(terminalStems, stems, species.foliage)); // (for a host's snow: snow.js)
      if (!reuseLeaves) { leaves.name = `${level.name}_leaves`; level.add(leaves); level.userData.folGroup = leaves; } // (its name in an exported GLB)
      if (assets.blooms) {
        const reuseBlooms = level.userData.bloomMesh ?? null;
        const blooms = buildBlooms(bloomPlan, assets.blooms, assets.bloomMat, Math.min(2, lv.leafDetail ?? 0), reuseBlooms);
        if (blooms && !reuseBlooms) { blooms.name = `${level.name}_blooms`; level.userData.bloomMesh = blooms; }
        if (blooms) stand(level, blooms);
      }
    } else {
      // Density zero (or foliage/material disabled) must reconcile both paths;
      // otherwise a reused level keeps rendering whichever group was attached
      // by the preceding build.
      removeTransientGroup(level, 'cardGroup');
      removeTransientGroup(level, 'folGroup');
    }

    if (headPlan) drawHeads([130000, 65000][i] ?? Infinity);

    // Fruiting shrubs share the same real GLB fruit path as orchard trees. Keep
    // fruit on the two nearest LODs, thin it at LOD1, and rebuild it as a
    // transient mesh so seed/species edits cannot leave stale instances behind.
    removeTransientGroup(level, 'fruitMesh');
    if (species.fruit && assets.fruitGeo && assets.fruitMat && i < 3 && species.foliage !== false) {
      let fruit;
      if (species.fruit.outside > 0) {
        // Fruit that seeks the outside is planned once, on LOD0's stems and sprays (on the sprays' pictured twigs
        // too: fruit.sockets), and the farther rungs draw that plan on their own sprays and stem view, as light copies
        // (the farthest its best seen half): every fruit hangs from wood or a pictured twig on every rung.
        const view = (s) => stemFoliageView(s, meshParams);
        if (i === 0) {
          fruitPlan = planFruit(terminalStems, species.fruit, new Rng(`${species.name}:${seed}:fruit0`), assets.fruitGeo,
            { foliage: [level.userData.folGroup], obstacles: stems, floor: species.plantSink ?? 0.2 });
        }
        fruit = placeFruit(fruitPlan, assets.fruitGeo, assets.fruitMat,
          { rung: i, keep: i < 2 ? 1 : 0.5, cards: [level.userData.folGroup], stemView: view });
      } else {
        const frng = new Rng(`${species.name}:${seed}:fruit0`), fcfg = { ...species.fruit, rung: i }; // (the same places on every rung)
        fruit = buildFruits(terminalStems, fcfg, frng, assets.fruitGeo, assets.fruitMat, stems);
      }
      if (fruit) {
        leafInstances += fruit.count;
        level.add(fruit);
        level.userData.fruitMesh = fruit;
      }
    }

    if (settle(level, lv, i)) stats.push({ name: lv.name, distance: lv.distance, leafInstances });
  }

  setLodDistances(lod, { lod1Dist: lodOpts.lod1Dist ?? 35, lod2Dist: lodOpts.lod2Dist ?? 80 });
  lod.position.y = -(species.plantSink ?? 0.2);
  lod.userData = {
    species: species.name, seed,
    foliageWind: meanFoliageWind(terminalStems), // the far impostor sways its foliage by this
    ...((species.foliage?.mergeExportPiles || species.foliage?.pictures) && { exportMergePiles: true }), // export-glb.js opt-in
    mobileBuilt: !!lodOpts.mobileTarget, // reuse only when the mobile state matches (LOD distances differ)
    stemCount: stems.length, tipCount: terminalStems.length,
    leafInstances: stats[0].leafInstances, levels: stats,
    stems, // retained for debug/inspection (skirt framing checks)
  };
  return { group: lod, stems, tips: terminalStems };
}
// ---- palms: dichotomous trunk (no forks) + crown of fronds or fans ---------
// See docs/frond-builder.md. The trunk is the dichotomous L-system with
// branchiness 0 — a single run of F segments (lean, gentle curve back toward
// vertical, slight taper, flared base) meshed by buildMergedMesh. The crown is
// laid out ONCE per individual (layoutCrown) and meshed per LOD, so levels never
// reshuffle. Per-seed individuality (height, lean, crown fullness, frond length,
// droop, skirt) is drawn from its own stream so the dials set the MEAN and the
// seed picks the individual.
export function individualizePalm(species, seed) {
  const p = species.params ?? {};
  const f = { ...FROND_DEFAULTS, ...(species.foliage || {}) };
  const rng = new Rng(`${species.name}:${seed}:individual`);
  const height = Math.max(1, (p.trunkHeight ?? 10) * (1 + rng.vary(0, p.heightVar ?? 0.2)));
  // Lean: most palms stand fairly straight, a few lean hard — skew the draw.
  const lean = (p.lean ?? 8) * Math.pow(rng.next(), 0.8) * 1.25;
  const leanAz = rng.range(0, Math.PI * 2);
  const frondCount = Math.max(4, Math.round(f.frondCount * (1 + rng.vary(0, f.frondCountVar ?? 0.15))));
  const frondLength = f.frondLength * (1 + rng.vary(0, 0.1));
  const droop = f.droop * (1 + rng.vary(0, 0.15));
  const deadCount = Math.round((f.deadCount ?? 0) * rng.range(0.6, 1.4));
  const segLen = p.segmentLength ?? 1.4;
  const segs = Math.max(3, Math.round(height / segLen));
  return {
    params: {
      ...p, trunks: 1, branchiness: 0, forkTriChance: 0, armAsymmetric: false,
      firstForkHeight: height / segs, forkGenerations: segs,
      trunkLean: lean, trunkLeanAz: leanAz,
    },
    foliage: { ...f, frondCount, frondLength, droop, deadCount },
    height, lean, frondCount,
  };
}

const BUNCHES = 0.16; // (the modelled bunches' share of a phone's nearest level)
function buildFrondTree(species, seed, assets, lodOpts) {
  const speciesSlug = species.name.replace(/\s+/g, '_');
  const ind = individualizePalm(species, seed);
  const { stems } = generateDichotomous(ind.params, new Rng(`${species.name}:${seed}`));
  // Palm wind field: the dichotomous ramp saturates a tall single trunk to 1 by
  // its middle; a palm sways from the crown — weight ∝ (height fraction)^1.5 up
  // to trunkTopWind at the crown, then the fronds ramp to 1 at their tips.
  const trunkTop = stems[stems.length - 1];
  const tipPt = trunkTop.points[trunkTop.points.length - 1];
  const H = Math.max(0.5, tipPt.y);
  const wTop = ind.foliage.trunkTopWind ?? 0.3;
  for (const s of stems) s.winds = s.points.map((pt) => wTop * Math.pow(Math.max(0, pt.y) / H, 1.5));
  const n = trunkTop.points.length;
  const own = ind.params.trunk ? planTrunk(stems, ind.params, `${species.name}:${seed}`) : null; // (a trunk with a girth of its own, ringed, rooted: palm-trunk.js)
  const top = own?.top ?? {
    pos: tipPt.clone(),
    dir: tipPt.clone().sub(trunkTop.points[n - 2]).normalize(),
    radius: trunkTop.radii[n - 1],
  };
  top.stems = stems; // (the trunk's line: a fan palm's skirt hangs along it)
  const root = stems[0];
  const base = { pos: root.points[0].clone(), radius: root.radii[Math.min(root.radii.length - 1, Math.floor(root.radii.length * 0.5))] };
  const foliageOn = species.foliage !== false;
  const layout = foliageOn ? layoutCrown(top, base, ind.foliage, new Rng(`${species.name}:${seed}:crown`)) : null;
  if (layout) for (const fr of layout.fronds) fr.seedKey = `${species.name}:${seed}`;
  if (layout && assets.leafCenter) assets.leafCenter.value.copy(layout.domeOrigin);

  // Branch/trunk quality dial — same normalization as the dichotomous path.
  const q = Math.max(0.3, lodOpts.meshQuality ?? MESHQ_DEFAULT);
  const qn = Math.min(1.25, q / MESHQ_DEFAULT);
  const lowQ = Math.max(0, (MESHQ_DEFAULT - q) / (MESHQ_DEFAULT - 0.3));
  const rs = (b) => Math.max(4, Math.round(b * qn));
  const ring = (spacing, angle) => ({ ringMaxSpacing: spacing + 0.6 * lowQ, ringKeepAngle: angle + 15 * lowQ });
  const d1 = Math.max(0.2, Math.min(1, lodOpts.lod1Density ?? 1));
  const d2 = Math.max(0.2, Math.min(1, lodOpts.lod2Density ?? 1));
  const cards = lodOpts.branchCards?.fronds ? lodOpts.branchCards : null;
  // the density dials: fewer leaflets, each so much broader that the leaf stays as full (a fan: fewer, broader segments)
  const thinned = (spec, d) => ({ ...spec, leafletKeep: spec.leafletKeep * d, density: d });
  const levels = [
    { name: 'LOD0', distance: 0, radialSegs: rs(species.params.radialSegs ?? 12), ...ring(0, 0), spec: FROND_LOD_SPECS.LOD0 },
    { name: 'LOD1', distance: lodOpts.lod1Dist ?? 35, radialSegs: rs(8), ...ring(0.35, 12), spec: thinned(FROND_LOD_SPECS.LOD1, d1) },
    { name: 'LOD2', distance: lodOpts.lod2Dist ?? 70, radialSegs: rs(6), ...ring(0.6, 18), spec: thinned(FROND_LOD_SPECS.LOD2, d2), cards: { keepFraction: d2 } },
  ];
  // A level that is too heavy for a phone gives way there to one drawn for its room (frond-builder.js FROND_PHONE_SPECS); the full palm itself stays beside them, out of sight.
  const rooms = lodOpts.mobileTarget ? phoneRooms(lodOpts.phoneNear) : null, forPhone = (lv, i) => ({ name: lv.name, distance: lv.distance, radialSegs: [levels[0].radialSegs * 0.75, 6, 5][i], ...ring([0.35, 0.6, 1][i], [12, 18, 24][i]), spec: FROND_PHONE_SPECS[i], room: rooms[i] });

  const lod = new LOD();
  lod.name = `${species.name} (seed ${seed})`;
  const stats = [];
  let leaflets0 = 0;
  for (let at = 0, i = 0, all = 0; at < levels.length; at++) {
    i = +levels[at].name.slice(3); if (rooms && i && !levels[at].room && !(cards && levels[at].cards) && all * [0, 0.25, 0.11][i] > rooms[i] * PHONE_SPARE) levels[at] = forPhone(levels[at], i); // (no palm's farther level has less than that share of the near one's: it would be too heavy, and need not be drawn first)
    const lv = levels[at], level = new Group();
    level.name = `${speciesSlug}_${lv.name}`;
    level.userData.lodName = lv.name;
    const meshParams = {
      ...ind.params, radialSegs: lv.radialSegs,
      ...(lv.ringMaxSpacing ? { ringMaxSpacing: lv.ringMaxSpacing, ringKeepAngle: lv.ringKeepAngle } : {}),
    };
    const trunkGeo = own ? trunkGeometry(own, { ...lv.spec.trunk, sides: lv.room ? lv.spec.trunk.sides : Math.max(5, Math.round(lv.spec.trunk.sides * (lv.radialSegs / { LOD0: 12, LOD1: 8, LOD2: 6 }[lv.name]))) }) : buildMergedMesh(stems, meshParams);
    const useCards = !!(cards && lv.cards && layout);
    // LOD0 hangs MODELLED date bunches (species.foliage.bunchMesh, a hand-built GLB loaded as the fruit asset) from the
    // stalk ends in place of the crossed bunch cards; the lighter rungs keep the cards.
    const meshBunches = lv.name === 'LOD0' && !useCards && !!(species.foliage?.bunchMesh && assets.fruitGeo && assets.fruitMat)
      && (layout?.bunches.length ?? 0) > 0;
    let crown = null;
    // Card rungs still mesh the fruit stalks (peduncles) as bark tubes — the
    // cards carry the fronds, the instanced bunches hang from the stalk ends.
    if (layout) {
      crown = buildCrownGeometry(layout, ind.foliage, lv.spec,
        { skipDead: !!lv.cards?.skipDead, pedunclesOnly: useCards, bunchCards: !meshBunches, ...(lv.room && { room: lv.room - trianglesOf(new Mesh(trunkGeo)) - (meshBunches ? BUNCHES * lv.room : 0) }) });
    }
    // Rachis tubes join the trunk: ONE bark mesh (branches slot).
    const barkGeo = crown?.bark ? mergeIndexedGeometries([trunkGeo, crown.bark]) : trunkGeo;
    if (barkGeo !== trunkGeo) { trunkGeo.dispose(); crown.bark.dispose(); }
    const barkMat = assets.barkMat ?? makeBarkMaterial(assets);
    const branches = new Mesh(barkGeo, barkMat);
    branches.castShadow = true; branches.receiveShadow = true;
    level.add(branches);
    level.userData.barkMesh = branches;

    let leafInstances = 0;
    if (useCards) {
      const fol = buildFrondCardFoliage(layout, cards, {
        keepFraction: lv.cards.keepFraction, skipDead: !!lv.cards.skipDead,
        bunches: lv.cards.bunches !== false, bunchMaterial: assets.leafMat, atlas: ind.foliage.atlas,
      });
      if (fol) {
        fol.traverse((o) => { if (o.isInstancedMesh) leafInstances += o.count; });
        level.add(fol);
      }
    } else if (crown?.leaves && assets.leafMat) {
      // One merged, atlas-mapped leaves mesh (leaves slot). Named so the GLB
      // export writes `<Species>_LODn_leaves` next to `_branches`.
      // The grove's copies of the far rung wear the material's twin and are bent by the wind of their whole plant, each
      // point as far as here (aWind; a fan palm's dead skirt beside it, for a device takes eight buffers and no more).
      // Without the two the grove left the crown out and stood there as bare trunks.
      const leaves = new Mesh(crown.leaves, forGroves(assets.leafMat)), bend = lv.name === 'LOD2' && crown.leaves.getAttribute('aWindVec');
      if (bend) {
        const skirt = ind.foliage.fan ? crown.leaves.getAttribute('aSkirt') : null, size = skirt ? 2 : 1, own = new Float32Array(bend.count * size);
        for (let k = 0; k < bend.count; k++) { own[k * size] = Math.hypot(bend.getX(k), bend.getY(k), bend.getZ(k)); if (skirt) own[k * 2 + 1] = skirt.getX(k); }
        crown.leaves.setAttribute('aWind', new BufferAttribute(own, size)); if (skirt) crown.leaves.deleteAttribute('aSkirt');
      }
      leaves.name = `${speciesSlug}_${lv.name}_leaves`;
      leaves.castShadow = true; leaves.receiveShadow = true;
      level.add(leaves);
      leafInstances = crown.leaflets;
    } else {
      crown?.leaves?.dispose();
    }
    if (meshBunches) {
      // each bunch where its card hung: from the stalk's end, tilted off the vertical as the card was, scaled to the
      // bunch's length (the GLB hangs its own length below its origin)
      const glbLen = assets.fruitGeo.userData.hangLength ?? 1;
      const up = new Vector3(0, 1, 0);
      const hangs = layout.bunches.map((b) => ({
        pos: b.top,
        down: new Vector3(0, -1, 0).applyAxisAngle(new Vector3().crossVectors(up, b.h).normalize(), -b.tilt).normalize(),
        spin: b.spin, scale: b.length / glbLen, wind: b.wBase,
      }));
      const bunchMesh = hangFruit(lv.room ? lightFruit(assets.fruitGeo, 1, (BUNCHES * lv.room) / hangs.length) : assets.fruitGeo, assets.fruitMat, hangs);
      if (bunchMesh) { level.add(bunchMesh); level.userData.fruitMesh = bunchMesh; }
    }
    if (at === 0) { leaflets0 = leafInstances; all = trianglesOf(level); }
    if (rooms && !lv.room && trianglesOf(level) > rooms[i] * PHONE_SPARE) {
      levels.splice(at + 1, 0, { ...forPhone(lv, i), desks: i ? level : null }); if (i) continue;
      Object.assign(level.userData, { lodName: FULL, hiddenInApp: true }); level.name = `${speciesSlug}_${FULL}`; lod.addLevel(level, OUT_OF_SIGHT, 0.05); continue;
    }
    const stays = lv.desks && trianglesOf(level) >= trianglesOf(lv.desks) ? lv.desks : level; if (lv.desks) disposeTransientGroup(stays === level ? lv.desks : level); // (none that is no lighter than a desk's)
    if (lv.room) stepDown(rooms, i, stays); lod.addLevel(stays, lv.distance, 0.05);
    stats.push({ name: lv.name, distance: lv.distance, leafInstances });
  }

  setLodDistances(lod, { lod1Dist: lodOpts.lod1Dist ?? 35, lod2Dist: lodOpts.lod2Dist ?? 70 });
  lod.position.y = -(species.plantSink ?? 0.15);
  lod.userData = {
    species: species.name, seed,
    ...(species.foliage?.mergeExportPiles && { exportMergePiles: true }), // export-glb.js opt-in
    mobileBuilt: !!lodOpts.mobileTarget,
    stemCount: stems.length + (layout?.fronds.length ?? 0), tipCount: layout?.fronds.length ?? 0,
    leafInstances: leaflets0, levels: stats,
    palm: {
      height: ind.height, lean: ind.lean, fronds: ind.frondCount, dead: ind.foliage.deadCount,
      peduncles: layout?.peduncles?.length ?? 0,
      bunchTops: layout?.bunches.map((b) => b.top.toArray().map((v) => +v.toFixed(3))) ?? [], // inspection/framing (tree-local)
    },
    stems,
  };
  return { group: lod, stems, tips: [] };
}

import { barkWindPosition, instancedBarkWindPosition, sunDirectionUniform, inBake } from './wind.js';
import { vec3, hash, normalWorld, instanceIndex, materialColor } from 'three/tsl';
import { snowed } from './snow.js';
import { woodInLeaves } from './leaf-light.js';
import { shadeWood, skyThroughLeaves } from './inner-light.js';
import { BARK_LAYER_DEFAULTS, barkLayerNodes, barkLayersFor, thatchNodes } from './bark-layers.js';
export { BARK_LAYER_DEFAULTS, barkLayersFor };

// The bark's layers as this app has them (bark-layers.js); a forest copy's noise is offset by its instance.
const layersOf = (maps, cfg, perInstance = false) => barkLayerNodes(maps, cfg, {
  sun: sunDirectionUniform, wood: { bareWood, barkOnWood }, ...(perInstance && { seed: vec3(hash(instanceIndex), hash(instanceIndex.add(7)), hash(instanceIndex.add(13))).mul(97) }),
});

// Bark material — created once per species (reused across rebuilds, see buildTree).
export function makeBarkMaterial(assets = {}) {
  const mat = new MeshStandardNodeMaterial({
    map: assets.barkTexture ?? null,
    normalMap: assets.barkNormal ?? null,
    roughnessMap: assets.barkRoughness ?? null,
    color: assets.barkTexture ? 0xffffff : 0x6b5540,
    roughness: assets.barkRoughness ? 1.0 : 0.92,
    metalness: 0.0,
  });
  mat.positionNode = barkWindPosition(); // sway ∝ baked aWind (trunk-stiff → tip-sway)
  if (assets.barkLayers && assets.barkTexture) {
    const L = layersOf({ map: assets.barkTexture, normalMap: assets.barkNormal, roughnessMap: assets.barkRoughness, dead: assets.deadTexture, deadNormal: assets.deadNormal, deadRoughness: assets.deadRoughness, moss: assets.mossTexture }, assets.barkLayers);
    mat.userData.deadMaps = { dead: assets.deadTexture, deadNormal: assets.deadNormal, deadRoughness: assets.deadRoughness, moss: assets.mossTexture };
    mat.colorNode = L.colorNode;
    if (L.normalNode) mat.normalNode = L.normalNode;
    mat.roughnessNode = L.roughnessNode;
    mat.userData.barkLayers = assets.barkLayers;
    // the card bake's twigs keep the plain tile: their bake frame has its own ground and up
    mat.userData.plainTwin = makeBarkMaterial({ ...assets, barkLayers: null });
  }
  return woodInLeaves(mat, undefined, inBake);
}

// The bark of a plant with a skirt (bark-layers.js thatchNodes). Falls back to plain bark if a map is missing.
export function makeThatchBarkMaterial(assets = {}, { instanced = false } = {}) {
  if (!assets.thatchTexture || !assets.barkTexture) return makeBarkMaterial({ ...assets, barkTexture: assets.thatchTexture ?? assets.barkTexture, barkNormal: assets.thatchNormal ?? assets.barkNormal });
  const mat = new MeshStandardNodeMaterial({
    map: assets.barkTexture, normalMap: assets.barkNormal ?? null, roughnessMap: assets.barkRoughness ?? null, roughness: 1, metalness: 0,
  });
  const maps = { thatch: assets.thatchTexture, thatchNormal: assets.thatchNormal, head: assets.headTexture, headNormal: assets.headNormal, headRoughness: assets.headRoughness }, dials = { greenTint: assets.frondGreenTint, dryness: assets.frondDryness };
  const { colorNode, roughnessNode, normalNode, aoNode } = thatchNodes({ map: assets.barkTexture, normalMap: assets.barkNormal, ...maps }, dials);
  Object.assign(mat, { colorNode, roughnessNode, aoNode, ...(normalNode && { normalNode }) });
  Object.defineProperty(mat.userData, 'skirt', { value: { maps, dials } }); // (for the web pack: web-glb.js)
  mat.positionNode = instanced ? instancedBarkWindPosition() : barkWindPosition();
  if (!instanced) mat.userData.groveTwin = () => makeThatchBarkMaterial(assets, { instanced: true });
  return mat;
}


// Forest twin of the bark material: identical look, wind driven by per-slot
// instance attributes (see wind.js). Built EXPLICITLY — NodeMaterial.clone()
// silently drops map/normalMap/roughnessMap, which left instanced branches
// untextured white. Cached per source material and tied to its lifetime, so
// repeated forest rebuilds reuse one compiled pipeline.
const forestBarkMats = new WeakMap();
export function forestBarkMaterial(srcMat) {
  let mat = forestBarkMats.get(srcMat);
  if (mat) return mat;
  if (srcMat.userData.groveTwin) mat = srcMat.userData.groveTwin(); // a material with nodes of its own knows how
  else {
    mat = new MeshStandardNodeMaterial({
      map: srcMat.map, normalMap: srcMat.normalMap, roughnessMap: srcMat.roughnessMap,
      color: srcMat.color.clone(), roughness: srcMat.roughness, metalness: srcMat.metalness,
    });
    mat.positionNode = instancedBarkWindPosition(); woodInLeaves(mat, undefined, inBake);
  }
  if (srcMat.userData.barkLayers && srcMat.map) {
    // the hero's bark layers, each tree's noise offset by its instance
    const L = layersOf({ map: srcMat.map, normalMap: srcMat.normalMap, roughnessMap: srcMat.roughnessMap, ...srcMat.userData.deadMaps }, srcMat.userData.barkLayers, true);
    mat.colorNode = L.colorNode;
    if (L.normalNode) mat.normalNode = L.normalNode;
    mat.roughnessNode = L.roughnessNode;
  }
  mat.colorNode = snowed(vec3(mat.colorNode ?? materialColor), normalWorld.y);
  srcMat.addEventListener('dispose', () => { mat.dispose(); forestBarkMats.delete(srcMat); });
  forestBarkMats.set(srcMat, mat);
  return mat;
}

// Per-level detail recipe. LOD0 = species default foliage (single leaves for
// hero quality); LOD1 swaps to cluster cards (SpeedTree poly reduction) with
// thinner cylinders; LOD2 halves the clusters again over near-minimal geometry.
function lodLevels(species, opts = {}) {
  const f = species.foliage || {};
  const maxL = (species.params?.levels ?? 3) - 1;
  const willowCurtains = f.mode === 'willowCurtains';
  // Normalized branch/trunk quality, capped at 1: the temperate look is
  // UNCHANGED at (and above) the slider default — only below it leans out.
  const q = Math.min(1, (opts.meshQuality ?? MESHQ_DEFAULT) / MESHQ_DEFAULT);
  const leavesOn = (f.leavesPerBranch ?? 1) > 0;       // user "Show leaves" toggle
  // Hanging sprays are already authored cluster cards. Converting their fallback
  // to generic `clusters` would run the ordinary upward leaf grammar and flip the
  // top-anchored willow vines. Preserve their placement mode at every LOD.
  const clusters = f.mode === 'hangingSprays' || willowCurtains
    ? { ...f, leavesPerBranch: leavesOn ? (f.leavesPerBranch ?? 1) : 0 }
    : { ...f, mode: 'clusters', clustersPerBranch: leavesOn ? (f.clustersPerBranch ?? 3) : 0 };
  // Per-LOD quality dials (0..1): mesh scales cylinder resolution, density is
  // the leaf/card keepFraction. Fewer instances auto-grow by 1/sqrt(keep) — the
  // SpeedTree "fewer and bigger" trick that preserves canopy volume as they drop.
  // Even ladder: LOD budgets are PERCENT TARGETS of LOD0's triangle count
  // (default 100 / 50 / 15 / billboard, GUI-editable). buildTree solves for
  // them: initial params here, then a corrective branch rebuild against the
  // measured counts.
  const pct1 = (opts.lod1Pct ?? 50) / 100;
  const pct2 = (opts.lod2Pct ?? 15) / 100;
  const keep2 = opts.lod2Density ?? 1;
  // Leaves stay the SAME SIZE across LODs (user wants consistent leaf size, not the
  // SpeedTree "fewer & bigger" enlargement — that made LOD1/LOD2 leaves visibly larger
  // than LOD0). LODs get FEWER leaves, never bigger ones. growFor is now a no-op (1×).
  const growFor = () => 1.0;
  // LOD1's leaves: at least the pct1 share of LOD0's (Look dial: density < 1 =
  // fewer at the SAME budget; the branch solver absorbs the freed triangles).
  const lod1Leaves = leavesOn ? Math.max(1, Math.round((f.leavesPerBranch ?? 14) * pct1 * (opts.lod1Density ?? 1))) : 0;
  // Single leaves are LOD0's own, a nested subset (buildTree grows them from
  // LOD0's stream), and they take whatever of the rung's budget the wood leaves
  // them: from here on a leaf's coverage is what the crown is made of, while a
  // twig is a pixel or less across. Half as many leaves at LOD0's size, drawn
  // afresh, left the crown see-through at the switch, and every leaf moved.
  const nestedLod1 = leavesOn && (f.mode ?? 'leaves') === 'leaves';
  const base = [
    { name: 'LOD0', distance: 0, radialScale: q, ringStride: 1, foliage: f },
    // LOD1 — TRUE GEOMETRY at the pct1 budget: real twigs + LOD0's real single
    // leaves at their size, as many as the budget holds; with the twig cards
    // baked, the twigs whose leaves it cannot hold show their LOD2 card
    // (buildTree). Cylinders get budget-corrected in buildTree.
    {
      name: 'LOD1', distance: opts.lod1Dist ?? 35, budgetFrac: pct1,
      radialScale: q * pct1, ringStride: pct1 < 0.3 ? 2 : 1,
      prune: opts.lod1Prune ?? 0, // thinnest twigs vanish WITH their leaves
      foliage: nestedLod1 ? f : {
        ...f,
        leavesPerBranch: lod1Leaves,
        size: (f.size ?? 0.55) * growFor(pct1 * (opts.lod1Density ?? 1)),
      },
      ...(nestedLod1 ? {
        leafKeep: lod1Leaves / (f.leavesPerBranch ?? 14), // the floor: the old count share
        leafDensity: Math.max(0, Math.min(1, opts.lod1Density ?? 1)),
        // Twig tubes keep every other ring (base, middle, tip): most of this
        // rung's wood is the rings of hundreds of twigs whose curve is a few
        // centimetres here; the triangles they free go to the leaves. (Curtain
        // feeders, whose vines follow their curve, keep theirs.)
        terminalRingStride: 2,
      } : {}),
    },
    // LOD2 — HYBRID at the pct2 budget: baked branch cards for all foliage (see
    // branch-cards.js), but the full twig skeleton stays as thin cylinders so
    // the silhouette keeps real structure; thinnest twigs prune first. The
    // cluster-spray foliage config is the fallback when no bakes exist.
    {
      name: 'LOD2', distance: opts.lod2Dist ?? 70, budgetFrac: pct2,
      radialScale: Math.min(1, q * pct2 * 2.4), ringStride: 2, // ×2.4 offsets stride-2 halving
      keepTwigs: true,
      // The prune takes the thinnest twigs' TUBES (wood is most of this rung's
      // budget); their cards stay, so the crown keeps LOD0's foliage (buildTree).
      // Sparse terminal-pad species keep their tips' tubes too and spend the same
      // budget on cheaper wood.
      prune: species.preserveLod2Tips ? 0 : (opts.lod2Prune ?? 0.35),
      // Twig tubes keep just base and tip, dead straight along their chord: the
      // line the foliage-only cards picture their leaves along, so the leaves hug
      // the twig. A twig here is under a pixel across;
      // its rings were most of the rung's wood. (Curtain feeders keep their curve:
      // the willow's sheets follow it.)
      ...(willowCurtains ? {} : { terminalRingStride: 4 }),
      foliage: clusters,
      cards: {
        growScale: growFor(keep2), keepFraction: keep2,
        // A twig stands as a crossed pair, its front and side views
        // (branch-cards.js crossedTwigCards: real twigs do, guide sprays and
        // presets that say so stand single). A twig card still sways by its base
        // (already tip-like); the tip weight is for crossed LIMB cards.
        crossed: crossedTwigCards(species, maxL), windAt: 'base',
      },
    },
  ];
  if (willowCurtains) {
    // LOD1 deliberately keeps individual curved vine cards. Grouping a feeder's
    // whole curtain begins only at LOD2.
    const lod1Segments = Math.max(6, Math.min(f.segments ?? 12, 7));
    const lod1VineKeep = Math.max(0, Math.min(1, opts.lod1Density ?? 1));
    Object.assign(base[1], {
      prune: 0,
      foliage: {
        ...f,
        // Seven rows keep sub-decimetre curve error at the switch. Keep every
        // vine at the default desktop density: tessellation alone provides the
        // reduction, so the still-large on-screen crown does not lose 14% of
        // its curtain roots during the first transition.
        segments: lod1Segments,
        vineKeepFraction: lod1VineKeep,
        vinesPerMeter: f.vinesPerMeter ?? 9,
      },
    });
    Object.assign(base[2], {
      cardLevel: maxL,
      prune: 0,
      // foliage.groupedCardsInApp false: the app never draws this rung, LOD1's vines hold until the impostor. It is
      // still built: the forest's willow cards come from it.
      ...(f.groupedCardsInApp === false ? { hiddenInApp: true } : {}),
      cards: {
        growScale: 1, keepFraction: keep2,
        // The real side bake keeps feeder sheets volumetric and closes the dark
        // edge-on gaps at the first grouped-card rung.
        crossed: true, gravityAligned: true, stableKeep: true,
        floorMin: f.floorMin ?? 0.28,
      },
    });
  }
  base.forEach((lv, i) => { lv.rung = i; }); // (which of the three it is, wherever it stands in a phone's ladder)
  return base;
}

const GROWN = new WeakMap(); // plant -> what it was grown from
/** What a plant of buildTree was grown from: { species, seed, assets, lodOpts, sink } (the web pack grows its other ladder of levels beside it). */
export const grownFrom = (group) => GROWN.get(group) ?? null;

/**
 * @param {object} species  a species preset ({ name, params, ... })
 * @param {string|number} seed
 * @param {object} assets   cached textures + materials from loadSpeciesAssets
 * @param {object} lodOpts  { lod1Dist, lod2Dist, meshQuality }
 * @returns {{ group: LOD, stems: Array, tips: Array }}
 */
export function buildTree(species, seed, assets = {}, lodOpts = {}, reuse = null) {
  const made = grow(species, seed, assets, lodOpts, reuse);
  GROWN.set(made.group, { species, seed, assets, lodOpts, sink: -made.group.position.y });
  return made;
}
function grow(species, seed, assets, lodOpts, reuse) {
  // Dichotomous/rosette plants (Joshua tree, yuccas, saguaro) use their own
  // from-scratch generator — see docs/dichotomous-generator.md. `reuse` (an
  // existing same-species LOD) rewrites its meshes in place to dodge the WebGPU
  // per-render-object pipeline recompile (the edit freeze). Oak path ignores it.
  if (species.resolve) species = species.resolve(species); // (a dial that acts on many others, as a tree's age does, is worked out once all are set)
  if (species.foliageType === 'rosette' || species.foliageType === 'sprayClusters') return buildDichotomousTree(species, seed, assets, lodOpts, reuse);
  // Palms: the dichotomous trunk with forking disabled + the pinnate frond
  // builder for the crown (docs/frond-builder.md).
  if (species.foliageType === 'fronds') return buildFrondTree(species, seed, assets, lodOpts);

  const rng = new Rng(`${species.name}:${seed}`);
  const { stems: grown, tips } = species.params.age < 1 ? sameGrown(species, seed, () => generateSkeleton(species.params, rng)) : generateSkeleton(species.params, rng);
  // the same tree at an earlier age (grow-up.js), and what its shoots wear by then (carried.js); null for a full-grown one
  const young = youngOf(grown, species, seed), wears = young && carried(young, grown, species, species.plantSink ?? 0.2);
  const stems = young ? young.stems : species.params.weather ? weather(grown, species.params.weather, new Rng(`${species.name}:${seed}:weather`)) // (bark died back to a strip, dead limbs worn to spikes: deadwood.js)
    : species.params.pruned ? selfPrune(grown, species.params.pruned, new Rng(`${species.name}:${seed}:pruned`)) : grown;                                              // (limbs that die and fall as it grows old: self-pruning.js)
  for (const s of stems) if (s.foot) s.foot.sink = (species.plantSink ?? 0.2) - (s.foot.start ?? 0); // a trunk's foot spreads over the ground, not in it (and runs on up the leaders of one that parts low)
  const loose = !species.loosePlates ? null : young ? wears.plates(species.loosePlates, `${species.name}:${seed}`) : planPlates(stems, species.loosePlates, `${species.name}:${seed}`, species.plantSink ?? 0.2); // (bark that stands off the trunk in plates: bark-plates.js)
  const maxLevel = stems[0]?.maxLevel ?? 0;
  const terminalStems = stems.filter((s) => s.level === s.maxLevel && s.bare !== 1); // (dead wood carries no shoots)
  const barkMat = assets.barkMat ?? makeBarkMaterial(assets);

  const lod = new LOD();
  lod.name = `${species.name} (seed ${seed})`;
  const speciesSlug = species.name.replace(/\s+/g, '_');
  const levelStats = [];

  const leavesOn = species.foliage !== false && (species.foliage?.leavesPerBranch ?? 1) > 0;
  // Flower heads that grow with the tree, as on the shrubs (flower-heads.js): one plan for every rung. They stand on bare twigs too: many trees flower before their leaves.
  // Where the leaves' pictures carry the shoots on past the twigs (at: 'shoots'), they stand at the tips of those: planned on the near rung, once its leaves are there.
  const heads = species.bloomStalks && assets.blooms?.grown?.head && species.foliage !== false ? assets.blooms.grown : null, planned = (bearers) => { const own = new Rng(`${species.name}:${seed}:blooms`); return young ? wears.heads(terminalStems, own, heads) : planHeads(bearers, stems, species.foliage ?? {}, own, heads); };
  let headPlan = heads && heads.at !== 'shoots' ? planned(terminalStems) : null, guests = null;
  const guideLevel = species.guideLevel ?? (species.terminalStemsAreGuides ? maxLevel : null);
  const geoTris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  let total0 = 0; // LOD0 triangle count — the reference the percent budgets solve against
  // Card sets already placed by an earlier rung this build — a repeat placement
  // (levels=2 species map LOD3 and LOD4 onto the same `1:full` set) must clone
  // the quads or the later rung's instance wind attrs overwrite the earlier's.
  const placedCardGeometries = new Set();
  let fruitPlan = null; // fruit that seeks the outside: planned on LOD0, drawn on LOD1 (fruit.js)
  const boughs = young ? null : thickWood(stems); // (no leaf grows through one)
  let skyInside = null; // how much sky its leaves leave open, place by place (inner-light.js)
  let fruitPlaces = null; // fruit on older wood (fruit.wood): its places, one list for every rung
  const thinGuideRoots = (roots, prune) => {
    const byParent = new Map();
    for (const stem of roots) {
      const group = byParent.get(stem.parentId) ?? [];
      group.push(stem);
      byParent.set(stem.parentId, group);
    }
    const keep = new Set();
    for (const group of byParent.values()) {
      group.sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
      const keepN = Math.max(1, Math.ceil(group.length * (1 - prune)));
      if (keepN === 1) keep.add(group[Math.floor(group.length / 2)]);
      else for (let i = 0; i < keepN; i++) keep.add(group[Math.round(i * (group.length - 1) / (keepN - 1))]);
    }
    return roots.filter((stem) => keep.has(stem));
  };
  // A level that is too heavy for a phone gives way there to one made for its room, of the same name and from the same distance on (phone-tree.js); the full tree itself stays beside them, out of sight.
  let rooms = lodOpts.mobileTarget ? phoneRooms(lodOpts.phoneNear) : null, pile = null, counts = null, vines = null; const known = {}; // (the full tree's leaves and how many each twig carries; how much sky a willow's hanging shoots leave open; and what its levels have in common)
  const layersFor = (wood, level) => { if (wood.geometry.attributes.aDead) wood.userData.exportLayers = () => deadLayers(wood, assets, species.barkLayers?.deadTile ?? BARK_LAYER_DEFAULTS.deadTile, level.name); }; // (a .glb gets the bare wood as a mesh of its own)
  const ladder = lodLevels(species, lodOpts), forPhone = ({ name, rung, distance, hiddenInApp }) => ({ name, rung, distance, hiddenInApp, room: rooms[rung] });
  for (let at = 0; at < ladder.length; at++) {
    if (rooms && ladder[at].rung === 1 && !ladder[at].room && total0 * ladder[at].budgetFrac > rooms[1] * PHONE_SPARE * 1.1) ladder[at] = forPhone(ladder[at]); // (it would be too heavy: it need not be drawn first)
    const lv = ladder[at], i = lv.rung, level = new Group();
    // _LOD-suffix naming: Unity/Unreal auto-detect these on import.
    level.name = `${speciesSlug}_${lv.name}`;
    level.userData.lodName = lv.name;
    level.userData.hiddenInApp = !!lv.hiddenInApp; // (built, but never drawn by the app)
    if (lv.cardLevel != null) level.userData.cardLevel = lv.cardLevel; // which branch level collapsed to cards (debug/inspect)

    // Baked branch cards replace terminal twig foliage; unless the level keeps
    // its twig skeleton (keepTwigs — the hybrid look), the terminal cylinders
    // drop out of the branch mesh too. Rosette species keep real geometry at
    // every level (LOD via density) — the card bake assumes the leaf grammar.
    const useCards = !!(lv.cards && lodOpts.branchCards && leavesOn) && species.foliageType !== 'rosette';
    if (lv.cards) level.userData.cardKeepFraction = lv.cards.keepFraction ?? 1;
    // Which branch level roots this level's cards. Default = the deepest (per-twig
    // cards). A rung may step it UP the tree (lv.cardLevel) so each card is a whole
    // LIMB baked to a billboard — and every stem at/below that level is DELETED here,
    // so the collapsed limbs leave no floating cylinders behind.
    const cardLevel = useCards ? Math.min(maxLevel, lv.cardLevel ?? maxLevel) : maxLevel;
    let meshStems = (useCards && !lv.keepTwigs) ? stems.filter((s) => s.level < cardLevel || s.bare === 1) : stems;
    // The stems that ROOT a card at this level (terminals when cardLevel===maxLevel).
    let cardRoots = useCards ? stems.filter((s) => s.level === cardLevel && s.points.length >= 2 && s.bare !== 1) : terminalStems;
    let levelTerminals = terminalStems;
    if (useCards) {
      // Prune from the thinnest limbs up (what goes depends on the rung, below).
      // NEVER prune the tree's top 20% (by card base height): the crown-top
      // limbs are the THINNEST (Weber-Penn shape ratio), so pure radius-sorted
      // pruning scalped the silhouette and left the trunk tip poking bare out of
      // the canopy.
      if (lv.prune > 0 && cardRoots.length) {
        const ys = cardRoots.map((s) => s.points[0].y).sort((a, b) => a - b);
        const yCap = ys[Math.min(ys.length - 1, Math.floor(ys.length * 0.8))];
        const candidates = cardRoots.filter((s) => s.points[0].y <= yCap)
          .sort((a, b) => a.radii[0] - b.radii[0]);
        let drop;
        if (guideLevel === cardLevel) {
          const targetDrop = Math.min(candidates.length, Math.floor(cardRoots.length * lv.prune));
          const candidatePrune = candidates.length ? targetDrop / candidates.length : 0;
          const keep = new Set(thinGuideRoots(candidates, candidatePrune));
          drop = new Set(candidates.filter((stem) => !keep.has(stem)));
        } else {
          drop = new Set(candidates.slice(0, Math.floor(cardRoots.length * lv.prune)));
        }
        // A hybrid rung (keepTwigs: foliage-only cards over the real twig tubes)
        // drops only the pruned twigs' tubes and keeps their cards: dropping the
        // cards took a third of the crown's foliage with them, and the LOD2 crown
        // went sparse with bare limbs. A twig is under a pixel wide at this range,
        // its card's leaves are not. Collapse rungs bake the wood into the card, so
        // there a pruned limb loses its card.
        if (lv.keepTwigs) meshStems = meshStems.filter((s) => !drop.has(s));
        else cardRoots = cardRoots.filter((s) => !drop.has(s));
      }
    } else if (lv.prune > 0) {
      // SpeedTree-style branch removal on real-leaf levels: the thinnest branches of
      // the deepest remaining level vanish first, and their FOLIAGE goes with them.
      const deepest = Math.max(...meshStems.map((s) => s.level));
      if (deepest > 0) {
        const candidates = meshStems.filter((s) => s.level === deepest)
          .sort((a, b) => a.radii[0] - b.radii[0]);
        const kept = guideLevel === deepest ? thinGuideRoots(candidates, lv.prune) : candidates.slice(Math.floor(candidates.length * lv.prune));
        const keep = new Set(kept);
        const drop = new Set(candidates.filter((stem) => !keep.has(stem)));
        meshStems = meshStems.filter((s) => !drop.has(s));
        levelTerminals = levelTerminals.filter((s) => !drop.has(s));
      }
    }
    // Some terminal stems are procedural placement guides rather than wood. Keep
    // them in `levelTerminals` for foliage/pruning/wind, but never send them to the
    // tube mesher — even Show Leaves=false must not resurrect the old willow rods.
    if (guideLevel != null) meshStems = meshStems.filter((s) => s.level !== guideLevel);
    // An end twig thinner than half a pixel from where this level begins is left out, and its triangles go to the leaves: the
    // twigs were most of the wood, and LOD1 paid for them with every second leaf.
    if (lv.leafKeep != null || lv.keepTwigs) meshStems = meshStems.filter((s) => s.level !== maxLevel || s.radii[0] > lv.distance * 0.00025);

    const plates = loose && { plan: loose, rung: i };
    const woodOf = (radialScale) => estimateBranchTriangles(meshStems, {
      tileWorldSize: species.tileWorldSize ?? 1.5, tileThin: species.tileThin, radialScale, ringStride: lv.ringStride,
      terminalRingStride: lv.terminalRingStride, joints: jointsOf(stems, i), foot: Math.min(i, 2), bows: i === 0, plates,
    });

    // Foliage FIRST — its triangle count feeds the branch budget solver.
    let foliage = null;
    let leafInstances = 0;
    if (useCards) {
      // Random Bernoulli thinning can remove every curtain from one crown sector.
      // Guide species instead retain evenly spaced siblings on every feeder, then
      // disable buildCardFoliage's second random keep pass. Willow opts into the
      // exact stable-ID path inside buildCardFoliage instead.
      let cardOpts = lv.cards;
      const keepFraction = Math.max(0, Math.min(1, lv.cards.keepFraction ?? 1));
      if (guideLevel === cardLevel && keepFraction < 1) {
        cardRoots = lv.cards.stableKeep
          ? stableStemSubset(cardRoots, keepFraction)
          : thinGuideRoots(cardRoots, 1 - keepFraction);
        cardOpts = { ...lv.cards, keepFraction: 1 };
      }
      const frng = new Rng(`${species.name}:${seed}:cards${i}`);
      // Pick the card set baked at THIS level + content. keepTwigs (hybrid) levels
      // use FOLIAGE-ONLY cards — the real tubes render, so a tube baked into the
      // card would double every twig; collapse levels use the full twig+leaves bake.
      const setKey = `${cardLevel}:${lv.keepTwigs ? 'fol' : 'full'}`;
      const cardsSet = lodOpts.branchCards.byLevel?.get(setKey)
        ?? lodOpts.branchCards.byLevel?.get(`${cardLevel}:full`)
        ?? lodOpts.branchCards;
      // A partial byLevel facade may alias another set's variants while having a
      // different object identity. Track the actual quad geometries so the later
      // rung cannot overwrite the earlier rung's per-instance wind attributes.
      const setGeometries = cardGeometries(cardsSet);
      const cloneGeometry = setGeometries.some((g) => placedCardGeometries.has(g));
      if (cloneGeometry) cardOpts = { ...cardOpts, cloneGeometry: true };
      foliage = buildCardFoliage(cardRoots, cardsSet, frng, cardOpts);
      if (foliage) for (const g of setGeometries) placedCardGeometries.add(g);
      if (foliage) leafInstances = foliage.children.reduce((n, c) => n + c.count, 0);
    } else if (species.foliage !== false && !lv.room) {
      const cfg = lv.foliage;
      const fMat = cfg.mode === 'clusters' ? assets.clusterMat : assets.leafMat;
      const fCenter = cfg.mode === 'clusters' ? assets.clusterCenter : assets.leafCenter;
      if (fMat) {
        // Direct willow LOD0/1 differ only in curve tessellation. Reuse their
        // random stream so every root, length, roll, and arc stays in place at
        // the switch instead of all ~1,000 vines visibly reshuffling.
        // A nested rung (lv.leafKeep, LOD1's single leaves) grows LOD0's own
        // leaves from LOD0's stream, so at the switch no leaf moves; it thins them
        // once its fruit and accents are counted (below the fruit).
        const rngTag = cfg.mode === 'willowCurtains' && i < 2
          ? 'willow-direct' : lv.leafKeep != null ? 'foliage0' : `foliage${i}`;
        const frng = new Rng(`${species.name}:${seed}:${rngTag}`);
        const flat = i > 0 && cfg.blade; // (farther off a leaf lies flat, two triangles; bent it has four a row)
        const as = { ...cfg, wood: boughs, ...(flat ? { bladeFlat: true } : {}) };
        foliage = young ? wears.foliage(levelTerminals, as, frng, fMat, fCenter, i) : buildFoliage(levelTerminals, as, frng, fMat, fCenter);
        if (foliage) leafInstances = foliage.userData.vineCount ?? foliage.count ?? 0;
      }
    }
    let folTris = 0;
    if (foliage) {
      foliage.traverse((o) => {
        if (!o.isMesh) return;
        if (!o.userData.lockShadowPolicy) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
        folTris += geoTris(o.geometry) * (o.isInstancedMesh ? o.count : 1);
      });
      level.add(foliage);
    }
    const leafTris = folTris; // the leaves alone (fruit and accents add below)

    // Fruit (orchard species): retopoed GLB instances hung from the twigs.
    // Near LODs only — a ~7 cm apple is sub-pixel past the LOD2 switch.
    // Anchored to REAL WOOD: guide species' terminal level is invisible leaf
    // scaffolding (terminalStemsAreGuides), and fruit hung there floats in
    // canopy air — so hang from the deepest RENDERED stems instead.
    // Placed OUTSIDE the branch budget solve (decoration on top, LOD1 thinned).
    // Atlas fruit (pomegranate, fig — leaf-slot lathe geometry) also rides the
    // LOD2 card rung as LOW-POLY real fruit (fruitGeoLow): a card bake can only
    // carry fruit on a quarter/half/all of its few exemplar variants, which
    // over-fruits the whole card rung. Mesh LOD1 keeps half, LOD2 a quarter.
    const atlasFruit = !!(species.fruit?.atlas && assets.fruitGeoLow);
    if (species.fruit && assets.fruitGeo && assets.fruitMat && i < (atlasFruit ? 3 : 2) && species.foliage !== false && !lv.room) {
      const frng = new Rng(`${species.name}:${seed}:fruit${atlasFruit ? i : 0}`);
      // LOD1 keeps every fruit, as a light copy (fruit.js lightFruit): at its switch an apple is eight pixels, and three
      // of four that went were a visible pop. The solver absorbs the cost (fruit feeds folTris below).
      const keep = atlasFruit ? [1, 0.5, 0.25][i] : 1, rung = atlasFruit ? 0 : i;
      const fcfg = i === 0 ? species.fruit
        : { ...species.fruit, rung, maxCount: Math.round((species.fruit.maxCount ?? 120) * keep) };
      const fruitGeo = i > 0 && atlasFruit ? assets.fruitGeoLow : assets.fruitGeo;
      let fruitStems = levelTerminals;
      if (species.fruit.wood) { // on older wood (on-wood.js): the same places for every rung
        fruitPlaces ??= woodPieces(stems, species.fruit.wood); const drawn = new Set(meshStems.map((s) => s.id)); fruitStems = fruitPlaces.filter((p) => drawn.has(p.of.id));
      }
      if (guideLevel != null && !species.fruit.wood) {
        const deepestWood = Math.max(...meshStems.map((s) => s.level));
        fruitStems = meshStems.filter((s) => s.level === deepestWood);
      }
      let fruit;
      if (young) fruit = wears.fruit(terminalStems, species.fruit, frng, fruitGeo, assets.fruitMat, rung, keep, new Set(meshStems.map((s) => s.id)));
      else if (species.fruit.outside > 0) {
        // Fruit that seeks the outside (fruit.js planFruit) is ranked once against LOD0's leaves; the lighter rungs
        // keep the most exposed share of it (atlas fruit as its low copy), each where LOD0 hangs it, on the twigs they
        // still draw. (Atlas fruit used to skip this and rank blind: buildFruits got no leaves to rank against.)
        if (i === 0) {
          fruitPlan = planFruit(fruitStems, species.fruit, frng, fruitGeo,
            { foliage: foliage ? [foliage] : null, obstacles: meshStems, floor: species.plantSink ?? 0.2 });
        }
        fruit = placeFruit(fruitPlan, fruitGeo, assets.fruitMat, { rung, keep: i === 0 ? 1 : keep, stems: fruitStems });
      } else {
        fruit = buildFruits(fruitStems, fcfg, frng, fruitGeo, assets.fruitMat, meshStems);
      }
      if (fruit) {
        leafInstances += fruit.count;
        level.add(fruit);
        if (i === 0) known.fruit = fruit.count;
        // Count fruit against the level's triangle budget (folTris feeds the
        // branch solver) — otherwise LOD1 blows past its percent target by
        // exactly the fruit cost.
        folTris += geoTris(fruit.geometry) * fruit.count;
      }
    }

    // Accent cards (atlas flowers — pomegranate, tamarisk): extra leaf-material
    // card sets on a fraction of the twigs. Mesh levels only (the LOD2 card
    // bake carries them); LOD1 keeps half. Counted into folTris like fruit.
    const accents = species.foliage?.accents?.filter((a) => !useCards || a?.wood);
    if (accents?.length && assets.leafMat && leavesOn && !lv.room) {
      const arng = new Rng(`${species.name}:${seed}:accents0`); // (every rung the near one's: none jumps at the switch)
      const acfg = i === 0 ? species.foliage : { ...species.foliage, bladeFlat: true, ...(useCards && { accents: species.foliage.accents.map((a) => (a?.wood ? a : null)) }) };
      const tree = { stems, drawn: new Set(meshStems.map((s) => s.id)), twigs: levelTerminals === terminalStems ? null : new Set(levelTerminals), tag: `${species.name}:${seed}`, rung: i };
      for (const m of young ? wears.accents(levelTerminals, acfg, arng, assets.leafMat, tree) : buildAccentCards(terminalStems, acfg, arng, assets.leafMat, tree)) {
        m.castShadow = true; m.receiveShadow = true;
        leafInstances += m.count;
        folTris += geoTris(m.geometry) * m.count;
        level.add(m);
        if (rooms && i === 0) (known.accents ??= []).push(m);
      }
    }

    // A nested rung's leaves (LOD1) take the budget left once its wood, at the
    // rung's own tube quality, and its fruit and accents are counted; never fewer
    // than the rung's share of LOD0's, scaled by the density dial. Without twig
    // cards the subset thins evenly through the crown with a lean toward its
    // outline (measured per direction): the inside of an open crown shows through
    // its gaps, so a strict outside-first cut hollowed it out to bare limbs.
    if (lv.leafKeep != null && foliage?.isInstancedMesh && lv.budgetFrac && total0 > 0 && leafTris > 0) {
      const woodAt = woodOf(lv.radialScale);
      const budget = total0 * lv.budgetFrac - woodAt - (folTris - leafTris);
      // With the twig cards baked (the app's LOD2 set), a twig whose leaves the
      // budget cannot hold shows its LOD2 card instead (twigCardRung), for a few
      // triangles: where leaves are most of a tree's triangles (needles, the small
      // leaves of a birch or an aspen) half of them had to go, and the crown
      // thinned to about three quarters of LOD0's at the switch. Whole twigs swap,
      // outline twigs keeping their leaves longest, and each card is the one LOD2
      // draws on that twig, so at the next switch the carded twigs do not change.
      const cardSet = twigCardSet(lodOpts.branchCards, maxLevel);
      const perCard = cardSet ? (crossedTwigCards(species, maxLevel) && cardSet.variants.some((v) => v.side) ? 4 : 2) : 0;
      const twigs = cardSet ? stemLeafCounts(foliage, levelTerminals.length) : null;
      const nTwigs = twigs ? twigs.reduce((n, c) => n + (c > 0 ? 1 : 0), 0) : 0;
      const room = twigs
        ? (budget - nTwigs * perCard) / Math.max(1, leafTris - nTwigs * perCard)
        : budget / leafTris;
      // the floor (a share of LOD0's leaves) holds the crown's fill where no cards stand in; with them, a quarter
      const keep = Math.min(1, Math.max(twigs ? 0.25 : lv.leafKeep, Math.min(1, room) * (lv.leafDensity ?? 1)));
      const before = foliage.count;
      if (keep < 1 && twigs) {
        const kept = twigCardRung(foliage, levelTerminals, twigs, keep);
        const cards = buildCardFoliage(kept.carded, cardSet, new Rng(`${species.name}:${seed}:cards${i}`), {
          growScale: 1, keepFraction: 1, crossed: crossedTwigCards(species, maxLevel), windAt: 'base',
          cloneGeometry: cardGeometries(cardSet).some((g) => placedCardGeometries.has(g)),
        });
        if (cards) {
          for (const g of cardGeometries(cardSet)) placedCardGeometries.add(g);
          cards.name = 'twigCards';
          cards.traverse((o) => {
            if (!o.isMesh) return;
            o.castShadow = true; o.receiveShadow = true;
            folTris += geoTris(o.geometry) * o.count;
            leafInstances += o.count;
          });
          level.add(cards);
        }
      } else if (keep < 1) {
        keepSpraySubset(foliage, keep, 0.35, { envelope: true });
      }
      folTris -= (before - foliage.count) * geoTris(foliage.geometry);
      leafInstances -= before - foliage.count;
    }

    // Branch cylinders, budget-solved. Radial segment rounding makes triangle
    // count a staircase, not a linear function of radialScale. Search that exact
    // staircase analytically, then allocate only the selected geometry once.
    const gopts = {
      tileWorldSize: species.tileWorldSize ?? 1.5, tileThin: species.tileThin,
      radialScale: lv.radialScale,
      ringStride: lv.ringStride,
      terminalRingStride: lv.terminalRingStride,
      joints: jointsOf(stems, i),       // how limbs grow out of each other (branch-mesh.js)
      foot: Math.min(i, 2),             // how finely the trunk's foot is drawn
      bows: i === 0,                    // no corners in thick wood where one stands before it
      ...(plates && { plates }),        // the bark's loose plates
    };
    if (lv.room) {
      const { branchCards } = lodOpts, twigSet = branchCards?.byLevel?.get(`${maxLevel}:fol`);
      const leafInstances = phoneTree(level, {
        species, seed, assets, barkMat, stems: meshStems, terminalStems, maxLevel, pile, counts, vines, known, wears, accents: known.accents, sky: skyInside, fruitPlan, headPlan, guests, room: lv.room, rung: i, from: lv.distance || (lodOpts.lod1Dist ?? 35) / 1.5, wood: gopts,
        cards: twigCardSet(branchCards, maxLevel), limbCards: branchCards?.byLevel?.get(`${maxLevel - 1}:limb`) ?? null, sheets: twigSet?.gravityAligned ? twigSet : null, pairs: crossedTwigCards(species, maxLevel),
        clone: (set) => { const own = cardGeometries(set), again = own.some((g) => placedCardGeometries.has(g)); for (const g of own) placedCardGeometries.add(g); return again; }, bare: (wood) => layersFor(wood, level),
      });
      stepDown(rooms, i, level); lod.addLevel(level, lv.distance, 0.05); levelStats.push({ name: lv.name, distance: lv.distance, leafInstances }); continue;
    }
    let solvedOpts = gopts;
    if (lv.budgetFrac && total0 > 0) {
      const targetBranch = Math.max(100, total0 * lv.budgetFrac - folTris);
      const solveAtStride = (ringStride) => {
        const estimate = (radialScale) => estimateBranchTriangles(meshStems, {
          ...gopts, ringStride, radialScale,
        });
        const minTris = estimate(0.1);
        const maxTris = estimate(1);
        if (targetBranch <= minTris) {
          return { ringStride, radialScale: 0.1, triangles: minTris, atMax: false };
        }
        if (targetBranch >= maxTris) {
          return { ringStride, radialScale: 1, triangles: maxTris, atMax: true };
        }

        let lo = 0.1, hi = 1;
        for (let pass = 0; pass < 28; pass++) {
          const mid = (lo + hi) * 0.5;
          if (estimate(mid) <= targetBranch) lo = mid;
          else hi = mid;
        }
        const below = { ringStride, radialScale: lo, triangles: estimate(lo), atMax: false };
        const above = { ringStride, radialScale: hi, triangles: estimate(hi), atMax: false };
        const belowError = Math.abs(targetBranch - below.triangles);
        const aboveError = Math.abs(targetBranch - above.triangles);
        return aboveError < belowError ? above : below; // ties stay cheaper
      };

      let solved = solveAtStride(gopts.ringStride);
      // Generic LOD2 cards are so cheap that stride-2 wood may top out far
      // below 15%. Restore intermediate rings before spending extra sides;
      // this preserves the branch curves and makes the configured rung reachable.
      if (solved.atMax && gopts.ringStride > 1) {
        const denser = solveAtStride(1);
        if (Math.abs(targetBranch - denser.triangles)
          < Math.abs(targetBranch - solved.triangles)) solved = denser;
      }
      solvedOpts = {
        ...gopts,
        radialScale: solved.radialScale,
        ringStride: solved.ringStride,
      };
    }
    if (i === 0 && heads?.at === 'shoots' && foliage?.isInstancedMesh) headPlan = planned(young ? null : shootTips(foliage, terminalStems));
    if (rooms && i === 0 && foliage?.isInstancedMesh) {
      pile = copyPile(foliage); counts = stemLeafCounts(foliage, terminalStems.length); const near = lodOpts.phoneNear ?? PHONE_NEAR, more = pile.count > 1.1 * near ? 1.5 : species.foliage.blade || !oneTriangle(species.foliage) ? 1.2 : 1;
      const all = (pile.count * leastOf(species.foliage, pile)) / near + 0.28; // (with all its leaves near by)
      rooms = phoneRooms(near, fullTwigs(counts) && all <= 1.5 ? Math.max(more, all) : more);
    } else if (rooms && i === 0 && foliage?.userData.vineCount) vines = skyThroughLeaves([new InstancedMesh(foliage.geometry, foliage.material, 1)]);
    for (const m of splitPictures(foliage)) level.add(m); // (a pile of several leaf pictures: a mesh each, now that it is final)
    const geo = buildBranchGeometry(young ? wears.wood(meshStems) : meshStems, solvedOpts);
    if (i === 0) skyInside = skyThroughLeaves([foliage], species.foliage); // (the near level's leaves, for the wood of all)
    shadeWood(geo, skyInside); geo.computeBoundingBox();
    const branches = new Mesh(geo, barkMat);
    layersFor(branches, level);
    branches.castShadow = true;
    branches.receiveShadow = true;
    level.add(branches);
    if (i === 0) total0 = geoTris(geo) + folTris; // budget reference for LOD1+
    if (i === 0 && species.guest?.kind && assets.guest) guests = planGuests(geo, stems.reduce((a, s) => (s.level === 0 && (!a || s.radii[0] > a.radii[0]) ? s : a), null), assets.guest, young ? wears.guests(species.guest) : species.guest, `${species.name}:${seed}`);
    if (guests) { const on = buildBlooms(guests, assets.guest.blooms, assets.guest.bloomMat, Math.min(2, i)); if (on?.visible) { on.name = `${level.name}_guests`; level.add(on); } } // (mushrooms on its trunk)
    if (headPlan) { const blooms = buildBlooms(headPlan, assets.blooms, assets.bloomMat, Math.min(2, i)); if (blooms?.visible) { blooms.name = `${level.name}_blooms`; level.add(blooms); } } // (beside the budget: a head has fewer triangles on each rung of itself)

    if (rooms && trianglesOf(level) > rooms[i] * PHONE_SPARE) {
      ladder.splice(at + 1, 0, forPhone(lv)); if (i) { disposeTransientGroup(level); continue; }
      Object.assign(level.userData, { lodName: FULL, hiddenInApp: true }); level.name = `${speciesSlug}_${FULL}`; lod.addLevel(level, OUT_OF_SIGHT, 0.05); continue;
    }

    lod.addLevel(level, lv.distance, 0.05); // 5% hysteresis against boundary flicker
    levelStats.push({ name: lv.name, distance: lv.distance, leafInstances });
  }

  // Plant the trunk base (local origin) into the ground. Anchoring at the origin
  // (not the bbox min) avoids a drooping low limb lifting the whole tree off the
  // terrain. A small sink guarantees contact with the flat central ground.
  setLodDistances(lod, { lod1Dist: lodOpts.lod1Dist ?? 35, lod2Dist: lodOpts.lod2Dist ?? 70 });
  lod.position.y = -(species.plantSink ?? 0.2);

  lod.userData = {
    species: species.name, seed,
    foliageWind: meanFoliageWind(terminalStems), // the far impostor sways its foliage by this
    ...((species.foliage?.mergeExportPiles || species.foliage?.pictures) && { exportMergePiles: true }), // export-glb.js opt-in
    stemCount: stems.length, tipCount: young ? terminalStems.length : tips.length,
    leafInstances: levelStats[0]?.leafInstances ?? 0,
    levels: levelStats,
  };

  return { group: lod, stems, tips };
}
