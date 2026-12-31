// Assemble a renderable tree: skeleton → mesh at several detail levels → THREE.LOD.
// One Weber-Penn skeleton is shared by every level (identical silhouette, no pop);
// levels differ only in cylinder resolution and foliage mode. The far billboard
// level (crossplane impostor) is baked separately and attached in main.js.

import { Group, LOD, Mesh, MeshStandardNodeMaterial, Vector3 } from 'three/webgpu';
import { Rng } from './rng.js';
import { generateSkeleton } from './weber-penn.js';
import { buildBranchGeometry, estimateBranchTriangles } from './branch-mesh.js';
import { buildFoliage, thickWood, keepSpraySubset, growLeaves, keepStemLeaves, buildAccentCards, splitPictures } from './leaf-cards.js';
import { buildCardFoliage, stableStemSubset, crossedTwigCards } from './branch-cards.js';
import { planYuccaLeaves, buildYuccaLeaves, skirtCover, shootTaper, snowSeats } from './yucca-leaves.js';
import { planBlooms } from './yucca-blooms.js';
import { planHeads, shootTips } from './flower-heads.js';
import { generateClimber } from './climber.js';
import { weather, deadLayers } from './deadwood.js';
import { bareWood, barkOnWood } from './bare-wood.js';
import { planAgaveLeaves, buildAgaveLeaves, agaveSnowSeats, sizeOffsets } from './agave-leaves.js';
import { planFern, buildFern } from './fern.js';
import { buildBlooms } from './blooms.js';
import { generateDichotomous, buildMergedMesh, stemFoliageView } from './dichotomous.js';
import { planCactus, buildCactusBody, buildAreoleRows, cactusSnowSeats } from './cactus-body.js';
import { makeCactusSkinMaterial } from './cactus-material.js';
import { cactusExports } from './cactus-export.js';
import { buildFruits, hangFruit, planFruit, placeFruit } from './fruit.js';
import { woodPieces } from './on-wood.js';
import {
  layoutCrown, buildCrownGeometry, buildFrondCardFoliage, mergeIndexedGeometries, FROND_LOD_SPECS, FROND_DEFAULTS,
} from './frond-builder.js';

// The joints a rung can show: metres of radius of the slightest limb that wears a collar, and its extra rings.
const JOINTS = [{ least: 0.045, rings: 4 }, { least: 0.09, rings: 2 }, { least: 0.09, rings: 0 }];
// What is slight on a tree whose trunk is 28 cm in radius or more; on a slighter one as much less (a redbud's limbs are 2 cm).
const jointsOf = (stems, rung) => {
  const trunk = stems[0], at = trunk ? trunk.radii[Math.min(trunk.radii.length - 1, Math.round(trunk.radii.length * 0.2))] : 1, joints = JOINTS[Math.min(rung, 2)];
  return { ...joints, least: joints.least * Math.min(1, at / 0.28) };
};

// Branch/trunk mesh-quality slider: the DEFAULT position, used as the
// normalization anchor everywhere the slider is consumed. At the default the
// tuned budgets hold (Joshua mobile near ≈ 10k); slider = 1 is the rich state
// (≈ 13k, 12-sided undecimated tubes). Shared with the UI + headless API.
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
    if (variant.side?.geometry) out.push(variant.side.geometry);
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

// One rung of a ribbed cactus: skin, spines, and what stands on it. An edit rewrites the meshes in place.
function drawCactusLevel(level, plan, rung, key, assets) {
  const kept = level.userData, add = (slot, mesh, name) => { if (!mesh) return mesh; if (!kept[slot]) { mesh.name = `${level.name}_${name}`; kept[slot] = mesh; } stand(level, mesh); return mesh; };
  const plain = (assets.cactusExports ??= cactusExports(assets, level.name.replace(/_LOD\d+$/, ''))), body = add('barkMesh', buildCactusBody(plan, rung, assets.barkMat ?? makeCactusSkinMaterial(assets), kept.barkMesh), 'branches');
  Object.assign(body.userData, { exportLayers: () => plain.body(body), snowSeats: () => new Float32Array(0) }); // (for a .glb: export-glb.js; for a host's snow: all of it rests where the rows say)
  if (assets.spineMat) {
    const rows = add('spineMesh', buildAreoleRows(plan, rung, new Rng(`${key}:rows`), assets.spineMat, kept.spineMesh), 'spines');
    if (rows) Object.assign(rows.userData, { snowSeats: () => cactusSnowSeats(plan), exportLayers: () => plain.rows(rows) }); // (for a host's snow: snow.js)
  }
  if (assets.blooms) {
    const shown = rung < 2 ? plan.pieces : new Map([...plan.pieces].filter(([, piece]) => !piece.hole)); // (a hole needs its mouth cut into the skin)
    add('bloomMesh', buildBlooms(shown, assets.blooms, assets.bloomMat, Math.min(2, rung), kept.bloomMesh), 'blooms');
  }
}

// Dichotomous plants: one stochastic L-system skeleton (shared across LODs),
// meshed as ONE merged tube per level (fewer rings at distance), each tip
// capped by a rosette. No card baking — real geometry with density LOD.
function buildDichotomousTree(species, seed, assets, lodOpts, reuse = null) {
  const speciesSlug = species.name.replace(/\s+/g, '_');
  const skRng = new Rng(`${species.name}:${seed}`);
  // Crown clearance tracks the (live) rosette radius so bigger rosettes push
  // branches further apart automatically.
  const skParams = { ...species.params, tipClearance: (species.foliage?.leafLen ?? species.foliage?.clusterSize ?? 0.5) * 0.9 };
  const { stems, terminalStems, size } = (species.params.climb ? generateClimber : generateDichotomous)(skParams, skRng), agave = species.foliage?.kind === 'agave'; // (thick leaves, bodies of their own: agave-leaves.js)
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
  const headPlan = species.foliageType === 'sprayClusters' && species.foliage !== false && assets.blooms?.grown?.head ? planHeads(terminalStems, stems, species.foliage, new Rng(`${species.name}:${seed}:blooms`), assets.blooms.grown) : null;
  // A fern: every frond and leaflet planned once (fern.js), each rung draws the same ones with fewer triangles.
  const fernPlan = species.foliage?.kind === 'fern' && assets.clusterMat ? planFern(terminalStems, { ...species.foliage, size, ground: species.plantSink ?? 0.2 }, new Rng(`${species.name}:${seed}:fronds`)) : null;
  const taperOf = leafPlan && !agave ? shootTaper(terminalStems, stems, species.foliage) : null;
  const coverOf = species.thatchBark ? (species.foliage === false ? () => 0 : skirtCover(terminalStems, stems, species.foliage)) : null;

  // LOD sliders wired to the rosette/cactus path (regular, non-mobile):
  //  • lod1/lod2Density → per-LOD LEAF density (Joshua/yucca) and SPINE density
  //    (saguaro), MULTIPLYING the defaults so density=1 keeps the current look.
  //  • lod1/lod2Dist → switch distances. (budget%/prune don't apply — no branch cards.)
  // The mesh-quality slider is a BRANCH/TRUNK dial ONLY (user call): it never
  // touches the leaves. It's normalized around MESHQ_DEFAULT so the default
  // position reproduces the tuned look (mobile near ≈ 10k) and slider = 1 buys
  // richer tubes (mobile near ≈ 13k: 12-sided, undecimated).
  const q = Math.max(0.3, lodOpts.meshQuality ?? MESHQ_DEFAULT);
  const qn = Math.min(1.25, q / MESHQ_DEFAULT); // 1 at the default position
  const d0 = lodOpts.lod0Density ?? 1; // mobile-near leaf density dial (mobile perf only)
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

  // MOBILE PERFORMANCE TARGET: park the full-detail cone levels (LOD0/LOD1 stay built
  // as the billboard-bake source + what the dials edit, but never render) and promote
  // a lighter "mobile near" LOD2 — MEDIUM cone/rib detail + a fuller bottom-up-thinned
  // skirt — to the near view, then the billboard. Far fewer tris up close while still
  // reading as the plant. applyLodMobile() parks the hiddenInApp levels + sets LOD2→
  // near (distance 0) and BB→billboardDist. (The forest instances are already
  // billboards, so the hero's cone draw-calls are the only near cost — acceptable.)
  if (lodOpts.mobileTarget) {
    levels[0].hiddenInApp = true;
    levels[1].hiddenInApp = true;
    if (shrub) {
      // SHRUB MOBILE LADDER: same levers as the desktop shrub rungs, pushed
      // harder — and NEVER above the native sides (the rosette ladder's fixed
      // nearSides=8 exceeded a 6-sided shrub LOD0: heavier "reduced" rungs).
      levels[2].radialSegs = Math.min(rs(5), nativeSides);
      levels[2].rosetteDensity = 0.6 * d0;
      Object.assign(levels[2], ring(0.5, 18));
      levels.push({ name: 'LOD3', distance: lodOpts.lod1Dist ?? 35, appOnly: true, radialSegs: Math.min(rs(4), nativeSides), rosetteDensity: 0.35 * d1, ...ring(0.9, 26) });
      levels.push({ name: 'LOD4', distance: lodOpts.lod2Dist ?? 70, appOnly: true, radialSegs: 4, rosetteDensity: 0.2 * d2, ...ring(1.3, 34) });
    } else if (species.cactus) {
      // CACTUS MOBILE LADDER: the near rung is the desktop's middle one; far off the ribs are only shaded (cactus-body.js).
      levels[2].cactusRung = 1;
      levels.push({ name: 'LOD3', distance: lodOpts.lod1Dist ?? 35, appOnly: true, cactusRung: 2 });
      levels.push({ name: 'LOD4', distance: lodOpts.lod2Dist ?? 70, appOnly: true, cactusRung: 3 });
    } else {
      // ROSETTE MOBILE LADDER — PERFORMANCE FIRST. This ladder exists for a
      // triangle budget (near ≈ 10k, then real steps): the near rung draws
      // most of the middle rung's leaves; the thatch texture on the arms closes
      // what shows between them. The mobile-only "LOD0 rosette density" dial thins
      // heads and skirts together.
      levels[2].leafDetail = 1; levels[2].rosetteDensity = 0.62 * d0;
      // Tube quality rides the branch/trunk slider ALONE:
      // default (MESHQ_DEFAULT) → 8 sides + ring decimation ≈ 10.8k near rung
      // (6 sides still read faceted on the sky-lined top branches — user
      // report; "10k is fine if it looks good"); slider 1 → 12 sides, no
      // decimation ≈ 13.6k; below default it leans out toward 4 sides AND the
      // ring ramp thins the horizontal rings. ringMaxSpacing must be EXPLICITLY
      // zeroed at high quality — the desktop LOD2 base entry it inherits from
      // carries 0.6.
      const nearSides = q >= MESHQ_DEFAULT
        ? Math.round(8 + ((q - MESHQ_DEFAULT) / (1 - MESHQ_DEFAULT)) * 4)
        : Math.max(4, Math.round(4 + ((q - 0.3) / (MESHQ_DEFAULT - 0.3)) * 4));
      levels[2].radialSegs = nearSides;
      Object.assign(levels[2], ring(0.45, 15));
      if (q >= 0.95) levels[2].ringMaxSpacing = 0;
      // Both far rungs draw the far leaves, one triangle each, LOD4 half as many again (wider in return): opaque and
      // in the same places as the near ones, so nothing jumps at a switch.
      // LOD3's tube gets NO reduction (user call): trunk and arms MATCH the near rung's sides, no ring decimation.
      levels.push({ name: 'LOD3', distance: lodOpts.lod1Dist ?? 35, appOnly: true, radialSegs: nearSides, leafDetail: 2, rosetteDensity: 0.62 * d1 });
      levels.push({ name: 'LOD4', distance: lodOpts.lod2Dist ?? 70, appOnly: true, radialSegs: 5, ringMaxSpacing: 1.2, ringKeepAngle: 35, leafDetail: 2, rosetteDensity: 0.36 * d2 });
    }
  }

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
  for (const [i, lv] of levels.entries()) {
    // Match the reused level by NAME, not array index: applyLodMobile SORTS reuse.levels
    // by distance (and the billboard is interleaved into the array), so reuse.levels[i]
    // no longer lines up with build-order levels[i]. Index-based reuse scrambled the
    // hiddenInApp/appOnly flags + geometry across the wrong level Groups — the
    // nondeterministic mobile-LOD breakage. Name-matching is order-independent.
    const level = (reuse && reuse.levels.find((l) => l.object.userData?.lodName === lv.name)?.object) || new Group();
    if (!level.userData.lodName) { level.name = `${speciesSlug}_${lv.name}`; level.userData.lodName = lv.name; }
    level.userData.hiddenInApp = !!lv.hiddenInApp; // mobile: parked by applyLodMobile (set even on reuse so toggling works)
    level.userData.appOnly = !!lv.appOnly;         // LOD3/LOD4 mobile extras — not exported to GLB

    if (cactusPlan) {
      drawCactusLevel(level, cactusPlan, lv.cactusRung, `${species.name}:${seed}`, assets);
      if (!reuse) lod.addLevel(level, lv.distance, 0.05);
      stats.push({ name: lv.name, distance: lv.distance, leafInstances: 0 });
      continue;
    }

    // Bark cylinders — rewrite the existing geometry's attributes in place on
    // reuse (keeps the Mesh + geometry identity → no recompile), else build fresh
    // and remember the Mesh for next time. Where a species has a skirt, the bark under
    // it wears the thatch map (aCover), so gaps between the leaves show older leaves.
    const meshParams = {
      ...species.params, radialSegs: lv.radialSegs,
      // Ring decimation: the mesh-time lever that thins a stem along its LENGTH
      // (radialSegs only cuts girth — leaning on it alone squared the branches).
      ...(lv.ringMaxSpacing ? { ringMaxSpacing: lv.ringMaxSpacing, ringKeepAngle: lv.ringKeepAngle } : {}),
      ...(coverOf ? { coverOf } : {}),
      ...(leafPlan ? { taperOf } : {}),
    };
    const barkMat = (coverOf && assets.thatchBarkMat) ? assets.thatchBarkMat : (assets.barkMat ?? makeBarkMaterial(assets));
    let branches = level.userData.barkMesh;
    if (reuse && branches) {
      buildMergedMesh(stems, meshParams, branches.geometry);
    } else {
      const geo = buildMergedMesh(stems, meshParams);
      branches = new Mesh(geo, barkMat);
      branches.castShadow = true; branches.receiveShadow = true;
      level.add(branches);
      level.userData.barkMesh = branches;
    }

    let leafInstances = 0;
    if (fernPlan && (lv.rosetteDensity ?? 1) > 0) {
      removeTransientGroup(level, 'folGroup');
      const fern = buildFern(fernPlan, assets.clusterMat, { detail: lodOpts.mobileTarget ? [0, 1, 1][i] ?? 2 : i, density: Math.min(1, (lv.rosetteDensity ?? 1) / (shrub && i === 2 && !lodOpts.mobileTarget ? 0.9 : 1)), center: assets.clusterCenter });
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
      // foliage.farther { keep: [middle, far], grow: [middle, far] }: twigs with leaves at life size are many, and at the first switch such a leaf is
      // a pixel wide; there a share of them, so much larger, covers as much.
      const far = i > 0 && i < 3 && !lodOpts.mobileTarget ? species.foliage.farther : null, grow = far?.grow?.[i - 1] ?? 1;
      const sprayKeep = Math.max(1, Math.round(fullCount * sprayDensity)) / fullCount * (far?.keep?.[i - 1] ?? 1);   // the rung's budget
      const bent = species.foliage.blade?.far, cfg = { ...species.foliage, mode: 'clusters', clustersPerBranch: fullCount, bladeFlat: lv.name !== 'LOD0' && !bent };
      if (bent && i > 0) cfg.blade = { ...species.foliage.blade, rows: bent[Math.min(i, bent.length) - 1] }; // (blade.far: rows of the middle and the far level; without it they lie flat)
      // Anchor sprays on the SAME decimated stem view the tube mesher renders
      // at this level: reduced LODs pull rings onto the gnarl's mean curve, and
      // cards anchored to the raw skeleton hover beside the smoothed twigs.
      const anchorView = (s) => stemFoliageView(s, meshParams);
      const fol = buildFoliage(terminalStems.map(anchorView), cfg, frng, assets.clusterMat, assets.clusterCenter);
      if (fol && sprayKeep < 1) keepSpraySubset(fol, sprayKeep);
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

    if (headPlan) {
      const kept = level.userData.bloomMesh ?? null, heads = buildBlooms(headPlan, assets.blooms, assets.bloomMat, Math.min(2, i), kept);
      if (heads && !kept) { heads.name = `${level.name}_blooms`; level.userData.bloomMesh = heads; }
      if (heads) stand(level, heads);
    }

    // Fruiting shrubs share the same real GLB fruit path as orchard trees. Keep
    // fruit on the two nearest LODs, thin it at LOD1, and rebuild it as a
    // transient mesh so seed/species edits cannot leave stale instances behind.
    removeTransientGroup(level, 'fruitMesh');
    if (species.fruit && assets.fruitGeo && assets.fruitMat && i < 2 && species.foliage !== false) {
      let fruit;
      if (species.fruit.outside > 0) {
        // Fruit that seeks the outside is planned once, on LOD0's stems and sprays (on the sprays' pictured twigs
        // too: fruit.sockets), and LOD1 draws the most exposed third of that plan on its own sprays and stem view:
        // every fruit hangs from wood or a pictured twig on both rungs, and the switch only thins it.
        const view = (s) => stemFoliageView(s, meshParams);
        if (i === 0) {
          fruitPlan = planFruit(terminalStems, species.fruit, new Rng(`${species.name}:${seed}:fruit0`), assets.fruitGeo,
            { foliage: [level.userData.folGroup], obstacles: stems, floor: species.plantSink ?? 0.2 });
        }
        fruit = placeFruit(fruitPlan, assets.fruitGeo, assets.fruitMat,
          { keep: i === 0 ? 1 : 0.35, cards: [level.userData.folGroup], stemView: view });
      } else {
        const frng = new Rng(`${species.name}:${seed}:fruit${i}`);
        const fcfg = i === 0 ? species.fruit
          : { ...species.fruit, maxCount: Math.max(1, Math.round((species.fruit.maxCount ?? 120) * 0.35)) };
        fruit = buildFruits(terminalStems, fcfg, frng, assets.fruitGeo, assets.fruitMat, stems);
      }
      if (fruit) {
        leafInstances += fruit.count;
        level.add(fruit);
        level.userData.fruitMesh = fruit;
      }
    }

    if (!reuse) lod.addLevel(level, lv.distance, 0.05);
    stats.push({ name: lv.name, distance: lv.distance, leafInstances });
  }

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
// ---- palms: dichotomous trunk (no forks) + pinnate frond crown ------------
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
  const top = {
    pos: tipPt.clone(),
    dir: tipPt.clone().sub(trunkTop.points[n - 2]).normalize(),
    radius: trunkTop.radii[n - 1],
  };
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
  const levels = [
    { name: 'LOD0', distance: 0, radialSegs: rs(species.params.radialSegs ?? 12), ...ring(0, 0), spec: FROND_LOD_SPECS.LOD0 },
    { name: 'LOD1', distance: lodOpts.lod1Dist ?? 35, radialSegs: rs(8), ...ring(0.35, 12), spec: { ...FROND_LOD_SPECS.LOD1, leafletKeep: FROND_LOD_SPECS.LOD1.leafletKeep * d1 } },
    { name: 'LOD2', distance: lodOpts.lod2Dist ?? 70, radialSegs: rs(6), ...ring(0.6, 18), spec: { ...FROND_LOD_SPECS.LOD2, leafletKeep: FROND_LOD_SPECS.LOD2.leafletKeep * d2 }, cards: { keepFraction: d2 } },
  ];
  if (lodOpts.mobileTarget) {
    // Mobile ladder: park the mesh LODs (bake source + what the dials edit),
    // promote the frond-card LOD2 to the near view, then two cheaper card rungs.
    levels[0].hiddenInApp = true;
    levels[1].hiddenInApp = true;
    levels[2].cards = { keepFraction: 1 };
    levels.push({ name: 'LOD3', distance: lodOpts.lod1Dist ?? 35, appOnly: true, radialSegs: rs(6), ...ring(0.8, 22), spec: { ...FROND_LOD_SPECS.LOD2, leafletKeep: 0.2 * d1 }, cards: { keepFraction: d1, skipDead: true } });
    levels.push({ name: 'LOD4', distance: lodOpts.lod2Dist ?? 70, appOnly: true, radialSegs: 5, ringMaxSpacing: 1.6, ringKeepAngle: 35, spec: { ...FROND_LOD_SPECS.LOD2, leafletKeep: 0.12 * d2, bunches: false }, cards: { keepFraction: 0.6 * d2, skipDead: true, bunches: false } });
  }

  const lod = new LOD();
  lod.name = `${species.name} (seed ${seed})`;
  const stats = [];
  let leaflets0 = 0;
  for (const lv of levels) {
    const level = new Group();
    level.name = `${speciesSlug}_${lv.name}`;
    level.userData.lodName = lv.name;
    level.userData.hiddenInApp = !!lv.hiddenInApp;
    level.userData.appOnly = !!lv.appOnly;
    const meshParams = {
      ...ind.params, radialSegs: lv.radialSegs,
      ...(lv.ringMaxSpacing ? { ringMaxSpacing: lv.ringMaxSpacing, ringKeepAngle: lv.ringKeepAngle } : {}),
    };
    const trunkGeo = buildMergedMesh(stems, meshParams);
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
        { skipDead: !!lv.cards?.skipDead, pedunclesOnly: useCards, bunchCards: !meshBunches });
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
      const leaves = new Mesh(crown.leaves, assets.leafMat);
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
      const bunchMesh = hangFruit(assets.fruitGeo, assets.fruitMat, hangs);
      if (bunchMesh) { level.add(bunchMesh); level.userData.fruitMesh = bunchMesh; }
    }
    if (lv.name === 'LOD0') leaflets0 = leafInstances;
    lod.addLevel(level, lv.distance, 0.05);
    stats.push({ name: lv.name, distance: lv.distance, leafInstances });
  }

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

import { barkWindPosition, instancedBarkWindPosition, sunDirectionUniform } from './wind.js';
import {
  texture, mix, smoothstep, positionWorld, uniform, float, vec2, vec3, uv, fract, abs, attribute, floor, clamp, max,
  dot, length, sign, normalize, dFdx, dFdy, hash, luminance, normalMap as normalMapNode, normalWorld, instanceIndex, step, materialColor, Fn,
} from 'three/tsl';
import { snowed } from './snow.js';
import { woodInLeaves } from './leaf-light.js';
import { shadeWood, skyThroughLeaves } from './inner-light.js';
import { mx_fractal_noise_float, mx_noise_float } from 'three/tsl';

// Bark layers: what one photographed bark tile cannot do on its own over a trunk many tiles tall.
//  - Break-up: the maps are read twice, at two offsets that change cell by cell along a slow noise, and switched by a
//    height blend on the bark's own relief (one read's crevices meet the other's plates), so no plate repeats up the
//    trunk and no seam ghosts. The reads keep the trunk UV's own gradients, so the mips never jump at a seam.
//  - Young wood: the tile is a trunk's bark, and a twig wears neither its furrows nor its contrast. The thinner the
//    wood, the calmer it gets, in the tile's own mean colour or in one the species names (a box elder's green twigs).
//  - Variation over metres: value and warmth drift on a slower noise.
//  - Weathering by where the bark is: grime and splashed soil at the foot; moss on the faces that look up and away
//    from the sun, densest low on the trunk and in its crevices first (temperate), or pale dust on the up-facing
//    faces (dry climates).
// All of it on the wood's rest pose (attribute 'position', not the swaying one), so nothing slides in the wind and
// every rung of a tree and its impostor carry the same pattern; a forest copy offsets the noise per instance.
// assets.barkLayers (BARK_LAYER_DEFAULTS merged with the species' own, main.js barkLayersFor) turns them on.
export const BARK_LAYER_DEFAULTS = {
  deadTile: 1.1,                    // the bare wood's tile against the bark's (weathered trees: deadwood.js, attribute aDead)
  join: true,                       // a limb wears its bough's bark where it leaves it, and lets it go along the plates (branch-mesh.js aJoin)
  breakup: 1,                       // 0 = the plain tile
  cell: 0.6,                        // m: the scale of the noise the offsets change along: under the tile's own size, so
                                    // no stretch of wood holds a whole repeat of one offset
  young: 0.8,                       // how much thin wood loses of the old bark's furrows and contrast (0..1)
  youngBelow: [0.012, 0.06],        // m: the radius up to which wood is young, and from which it is old
  youngColor: null,                 // linear: the twigs' own colour; null = the tile's mean
  macro: 0.12,                      // value drift over metres (±)
  macroScale: 3.0,                  // m
  grime: 0.35,                      // darkening at the foot (0..1)
  grimeHeight: 0.5,                 // m above the root
  moss: 0,                          // 0..1: how much of the bark it may take
  mossColor: [0.04, 0.062, 0.014],  // linear: the shaded cushions
  mossLight: [0.12, 0.16, 0.03],    // linear: their sunlit yellow-green tips
  mossHeight: 2.2,                  // m: densest below, thinning out by about twice that (it still sits on up-facing limbs)
  dust: 0,                          // 0..1, dry climates
  dustColor: [0.42, 0.36, 0.28],    // linear
};

// The bark layers a species gets: none where the bark carries its own (a cactus skin, a thatch sleeve, a palm's bark
// atlas) or on a shrub's thin stems, unless it asks for them. Every other tree's tile breaks up by its own bark varying (the offset cells, the
// slow drift in tone, the grime at the foot); dust on the dry ones; moss only where a species sets it (its barkLayers:
// the species that carry it in their range). A species' own barkLayers object adds to that; false turns them off.
export function barkLayersFor(species) {
  if (!species || species.barkLayers === false || species.cactus || species.thatchBark || species.params?.barkAtlas
    || (species.category === 'shrub' && !species.barkLayers)) return null;
  const dry = species.biome === 'desert';
  return { ...(dry ? { dust: 0.45, grime: 0.25 } : {}), ...(species.barkLayers ?? {}) };
}

function barkLayerNodes(maps, cfg, perInstance = false) {
  const c = { ...BARK_LAYER_DEFAULTS, ...cfg };
  const P = attribute('position', 'vec3');
  const seed = perInstance ? vec3(hash(instanceIndex), hash(instanceIndex.add(7)), hash(instanceIndex.add(13))).mul(97) : vec3(0);
  const uv0 = uv();
  // The bark at a place in its tile: { rgb, h, nrm, rgh }. Break-up: index k along a slow noise; the reads at offsets of cells i and i + 1, blended
  // across each cell's last fifth by the bark's own height
  const barkAt = (at) => {
    const gx = dFdx(at), gy = dFdy(at), read = (tex, off) => texture(tex, off ? at.add(off) : at).grad(gx, gy);
    if (!(c.breakup > 0)) { const rgb = read(maps.map).rgb; return { rgb, h: luminance(rgb), nrm: maps.normalMap ? read(maps.normalMap).rgb : null, rgh: maps.roughnessMap ? read(maps.roughnessMap).r : float(1) }; }
    const k = mx_noise_float(P.div(c.cell).add(seed)).mul(0.5).add(0.5).mul(11);
    const i = floor(k), f = fract(k);
    const oA = vec2(hash(i), hash(i.add(31))), oB = vec2(hash(i.add(1)), hash(i.add(32)));
    const cA = read(maps.map, oA).rgb, cB = read(maps.map, oB).rgb, hA = luminance(cA), hB = luminance(cB);
    const w = clamp(f.sub(0.5).mul(5).add(hB.sub(hA).mul(3)).add(0.5), 0, 1), both = (tex) => mix(read(tex, oA), read(tex, oB), w);
    return { rgb: mix(cA, cB, w), h: mix(hA, hB, w), nrm: maps.normalMap ? both(maps.normalMap).rgb : null, rgh: maps.roughnessMap ? both(maps.roughnessMap).r : float(1) };
  };
  const own = barkAt(uv0);
  // Where a limb leaves its bough it wears the bough's bark (branch-mesh.js aJoin), which gives way to its own along the plates: whichever stands higher
  // there holds on longer. Built in only where the geometry has joints.
  const join = attribute('aJoin', 'vec3'), theirs = c.join ? barkAt(join.xy) : null;
  const kept = theirs && clamp(join.z.mul(2).sub(1).mul(2.6).add(theirs.h.sub(own.h).div(max(theirs.h.add(own.h), 0.02)).mul(3.4)).add(0.5), 0, 1).mul(smoothstep(0, 0.06, join.z));
  if (theirs?.nrm) { // its relief lies the way the bough's bark runs there: turned into the limb's own, by how the two run across the screen
    const jx = dFdx(join.xy), jy = dFdy(join.xy), ux = dFdx(uv0), uy = dFdy(uv0), g = theirs.nrm.xy.mul(2).sub(1), q = vec2(dot(jx, g), dot(jy, g));
    const s = vec2(q.x.mul(uy.y).sub(q.y.mul(ux.y)), q.y.mul(ux.x).sub(q.x.mul(uy.x))).mul(sign(ux.x.mul(uy.y).sub(ux.y.mul(uy.x))));
    theirs.nrm = vec3(s.mul(length(g).div(max(length(s), 1e-9))).mul(0.5).add(0.5), theirs.nrm.z);
  }
  const joined = (key) => (theirs && own[key] ? Fn((_, builder) => (builder.geometry.hasAttribute('aJoin') ? mix(own[key], theirs[key], kept) : own[key]))() : own[key]);
  let rgb = joined('rgb'), nrm = joined('nrm'), rgh = joined('rgh');
  const h = joined('h');
  if (c.young > 0) {
    const thin = Fn((_, builder) => (builder.geometry.hasAttribute('aStemCenter') ? smoothstep(c.youngBelow[0], c.youngBelow[1], P.sub(attribute('aStemCenter', 'vec3')).length()).oneMinus().mul(c.young) : float(0)))();
    const mean = texture(maps.map, uv0).level(10).rgb, calm = mix(float(1), h.div(max(luminance(mean), 1e-3)), 0.35);
    rgb = mix(rgb, (c.youngColor ? vec3(...c.youngColor) : mean).mul(calm), thin);
    if (nrm) nrm = mix(nrm, vec3(0.5, 0.5, 1).add(nrm.sub(0.5).mul(0.3)), thin);
    rgh = mix(rgh, float(0.8), thin.mul(0.6));
  }
  // Bare wood where the bark has died, and the bark thinning out over it (deadwood.js; its surface: bare-wood.js)
  if (maps.dead) {
    const story = Fn((_, builder) => (builder.geometry.hasAttribute('aDead') ? attribute('aDead', 'vec3') : vec3(0, 0.5, 0)))();
    const wood = bareWood(maps, uv0.mul(1 / c.deadTile), P, story, seed), both = barkOnWood({ rgb, h, mean: max(luminance(texture(maps.map, uv0).level(10).rgb), 1e-3), nrm, rgh }, wood, uv0, story, seed);
    rgb = both.rgb; nrm = both.nrm; rgh = both.rgh;
  }
  // variation over metres: value, and a drift between cool grey and warm
  const m1 = mx_fractal_noise_float(P.div(c.macroScale).add(seed.mul(0.37)), 2, 2.0, 0.5, 1.0);
  const m2 = mx_noise_float(P.div(c.macroScale * 1.7).add(seed.mul(0.71)).add(vec3(5.3, 1.7, 9.1)));
  rgb = rgb.mul(float(1).add(m1.mul(c.macro * 2))).mul(mix(vec3(0.94, 0.97, 1.03), vec3(1.05, 1.0, 0.93), m2.mul(0.5).add(0.5)));
  // grime and splashed soil at the foot, its top edge broken
  if (c.grime > 0) {
    const edge = c.grimeHeight * 0.6;
    const g = float(1).sub(smoothstep(0, c.grimeHeight, P.y.add(mx_noise_float(P.mul(3.1).add(seed)).mul(edge)))).mul(c.grime);
    rgb = mix(rgb, rgb.mul(vec3(0.55, 0.5, 0.45)).add(vec3(0.02, 0.014, 0.008)), g);
    rgh = mix(rgh, float(1), g.mul(0.5));
  }
  // moss: up-facing and turned from the sun, low on the trunk, in clumps, into the crevices first (a crevice is darker
  // than the tile's own mean, read from its smallest mip, so a dark bark is not all crevice)
  if (c.moss > 0) {
    const up = normalWorld.y;
    const sunH = normalize(vec3(sunDirectionUniform.x, 0, sunDirectionUniform.z).add(vec3(1e-4, 0, 0)));
    const shade = float(1).sub(max(dot(normalWorld, sunH), 0));
    const low = float(1).sub(smoothstep(c.mossHeight * 0.4, c.mossHeight * 2, P.y));
    const clumps = mx_fractal_noise_float(P.mul(2.3).add(seed), 4, 2.0, 0.55, 1.0);
    const reach = clumps.mul(0.7).add(up.mul(0.45)).add(shade.mul(0.3)).add(low.mul(0.55)).sub(1.05 - c.moss * 0.9);
    const hMean = max(luminance(texture(maps.map, uv0).level(10).rgb), 1e-3);
    const mm = clamp(reach.mul(6).add(float(1).sub(h.div(hMean)).mul(1.2)), 0, 1);
    // cushions from dark to yellow-green, finely mottled
    const tone = mx_fractal_noise_float(P.mul(9).add(seed), 2, 2.0, 0.5, 1.0).mul(0.8).add(0.5).clamp(0, 1);
    const fine = mx_noise_float(P.mul(57).add(seed)).mul(0.3).add(1);
    const moss = mix(vec3(...c.mossColor), vec3(...c.mossLight), tone).mul(fine);
    rgb = mix(rgb, moss, mm);
    rgh = mix(rgh, float(0.92), mm);
    if (nrm) nrm = mix(nrm, vec3(0.5, 0.5, 1).add(nrm.sub(0.5).mul(0.4)), mm.mul(0.7));
  }
  // dust settled on the faces that look up
  if (c.dust > 0) {
    const d = smoothstep(0.15, 0.85, normalWorld.y).mul(mx_noise_float(P.mul(1.7).add(seed)).mul(0.3).add(0.7)).mul(c.dust);
    rgb = mix(rgb, vec3(...c.dustColor), d.mul(0.55));
    rgh = mix(rgh, float(1), d.mul(0.4));
  }
  return { colorNode: vec3(rgb), normalNode: nrm ? normalMapNode(nrm) : null, roughnessNode: rgh };
}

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
    const L = barkLayerNodes({ map: assets.barkTexture, normalMap: assets.barkNormal, roughnessMap: assets.barkRoughness, dead: assets.deadTexture, deadNormal: assets.deadNormal, deadRoughness: assets.deadRoughness }, assets.barkLayers);
    mat.userData.deadMaps = { dead: assets.deadTexture, deadNormal: assets.deadNormal, deadRoughness: assets.deadRoughness };
    mat.colorNode = L.colorNode;
    if (L.normalNode) mat.normalNode = L.normalNode;
    mat.roughnessNode = L.roughnessNode;
    mat.userData.barkLayers = assets.barkLayers;
    // the card bake's twigs keep the plain tile: their bake frame has its own ground and up
    mat.userData.plainTwin = makeBarkMaterial({ ...assets, barkLayers: null });
  }
  return woodInLeaves(mat);
}

// The bark of a plant with a skirt. aCover (buildMergedMesh coverOf) says what covers it:
//   1  dead leaves: under them lie older ones, so there the stem wears the THATCH map;
//   2  a green head: the feet of the living leaves, one over the other (assets.headTexture ..., a tile that goes once
//      round the stem, scripts/texture/joshua_leaf_bases.py), so that from the side green closes over the shoot;
//   0  nothing: the lower trunk, its own bark.
// The edges are ragged, the bark's ridges coming through first. Falls back to plain bark if a map is missing.
const HEAD_TILE = 0.36; // metres along the shoot
export function makeThatchBarkMaterial(assets = {}, { instanced = false } = {}) {
  if (!assets.thatchTexture || !assets.barkTexture) return makeBarkMaterial({ ...assets, barkTexture: assets.thatchTexture ?? assets.barkTexture, barkNormal: assets.thatchNormal ?? assets.barkNormal });
  const mat = new MeshStandardNodeMaterial({
    map: assets.barkTexture, normalMap: assets.barkNormal ?? null, roughnessMap: assets.barkRoughness ?? null, roughness: 1, metalness: 0,
  });
  const bark = texture(assets.barkTexture), thatch = texture(assets.thatchTexture);
  const cover = attribute('aCover', 'vec3'), share = cover.x.min(1), inHead = smoothstep(1.35, 1.65, cover.x), at = vec2(cover.y, cover.z.div(-HEAD_TILE));
  const head = (map) => (map ? texture(map, at) : null), living = (head(assets.headTexture)?.rgb ?? vec3(0.115, 0.135, 0.06)).mul(assets.frondGreenTint ?? 1);
  const green = assets.frondDryness ? mix(living, thatch.rgb.mul(0.8), assets.frondDryness.mul(2).min(1)) : living; // (dries with the leaves)
  const m = smoothstep(0.35, 0.65, share.add(luminance(thatch.rgb).sub(luminance(bark.rgb)).mul(0.6)).add(mx_noise_float(attribute('position', 'vec3').mul(9)).mul(0.18)).mul(1.4).sub(0.2)).mul(step(0.004, share));
  const blend = (b, th, h) => { const under = mix(b, th, m); return h ? mix(under, h, inHead) : under; };
  // (deep between the dead leaves: darker than the thatch in the open)
  mat.colorNode = blend(bark.rgb, thatch.rgb.mul(0.72), green);
  // Dead bark and dead leaves are rough all over, a little less where they are pale and worn: no picture of their own for
  // that. (A page may give a material no more than 16, and a host's weather wants some of them.)
  const worn = (c) => float(0.97).sub(luminance(c).max(1e-4).sqrt().mul(0.14));
  mat.roughnessNode = blend(worn(bark.rgb), worn(thatch.rgb), head(assets.headRoughness)?.r);
  if (assets.barkNormal && assets.thatchNormal) mat.normalNode = normalMapNode(blend(texture(assets.barkNormal).rgb, texture(assets.thatchNormal).rgb, head(assets.headNormal)?.rgb));
  mat.aoNode = blend(float(1), float(0.55), float(0.85));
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
    mat.positionNode = instancedBarkWindPosition(); woodInLeaves(mat);
  }
  if (srcMat.userData.barkLayers && srcMat.map) {
    // the hero's bark layers, each tree's noise offset by its instance
    const L = barkLayerNodes({ map: srcMat.map, normalMap: srcMat.normalMap, roughnessMap: srcMat.roughnessMap, ...srcMat.userData.deadMaps }, srcMat.userData.barkLayers, true);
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
      // the twig, as on the mobile near rung. A twig here is under a pixel across;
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
    // Desktop LOD1 deliberately keeps individual curved vine cards. Grouping a
    // feeder's whole curtain begins only at desktop LOD2, which is promoted to
    // the visible near/LOD0 rung by the mobile-performance ladder below.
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
      // still built: the forest's willow cards and the mobile ladder's near rung come from it.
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
  if (!opts.mobileTarget) return base;
  // MOBILE PERFORMANCE TARGET: keep the FULL desktop ladder intact — LOD0 (mesh)
  // and LOD1 (mesh) are still built exactly the same (they're the bake source and
  // what Shape/Foliage/Advanced edit), but flagged hiddenInApp so the app never
  // renders them. LOD2's baked cards become the visible near LOD (distance 0).
  // Then two cheaper card levels (appOnly — not exported) are appended. The whole
  // point of the LOD1/LOD2 sliders in mobile mode is to tune THESE two extras, so
  // they retarget cleanly across ALL four attributes (distance/budget/density/
  // prune) and the visible near LOD is DECOUPLED from them:
  //   near LOD (app-labelled LOD0) = fixed reference model (not slider-driven)
  //   'LOD1 …' sliders → extra card LOD #1 (internal LOD3, app-labelled LOD1)
  //   'LOD2 …' sliders → extra card LOD #2 (internal LOD4, app-labelled LOD2)
  //   'Billboard at (m)' → the billboard (unchanged)
  // (Rosette species build their own mobile ladder in buildDichotomousTree.)
  base[0].hiddenInApp = true;
  base[1].hiddenInApp = true;
  // MOBILE LADDER = a nested representation curve. The promoted near rung keeps
  // every terminal card and a cheap terminal skeleton. Mid/far retain the same
  // card grammar while taking stable card/tube subsets, so nothing reappears or
  // jumps to a different attachment as distance increases. The calibrated target
  // is ~100→55→30%, matching Willow's separately authored bowed-sheet ladder.
  const guideLevel = species.guideLevel ?? (species.terminalStemsAreGuides ? maxL : null);
  // cardLevel roots a card; keepTwigs selects the foliage-only bake so retained
  // tubes never get doubled by a photographed tube on the same card.
  const rung = (name, dist, cardLevel, keepTwigs, radialScale, ringStride, keep, prune) => ({
    name, distance: dist, prune, cardLevel, keepTwigs,
    radialScale: Math.max(0.15, Math.min(1, radialScale * q)), // × Twig/skeleton quality
    ringStride,
    appOnly: name === 'LOD3' || name === 'LOD4',
    foliage: clusters, budgetFrac: 0, // explicit steps, no solver
    // A lone flat LIMB card is the whole canopy where it stands and vanishes
    // edge-on — cross it like the billboard. Twig cards overlap; keep them single.
    cards: {
      growScale: growFor(1), keepFraction: keep,
      crossed: cardLevel < maxL || !!species.crossedLod2Cards,
      stableKeep: true,
    },
  });
  if (willowCurtains) {
    const willowRung = (name, dist, radialScale, ringStride, keep, crossed, cardGrid = null) => ({
      ...rung(name, dist, maxL, true, radialScale, ringStride, keep, 0),
      cards: {
        growScale: 1, keepFraction: keep, crossed, stableKeep: true,
        gravityAligned: true, floorMin: f.floorMin ?? 0.28,
        ...(cardGrid ? { cardGrid } : {}),
      },
    });
    // The promoted mobile near view keeps both gravity-aligned sheet views.
    // Thin feeder groups first while keeping crossed depth, then remove the
    // side view at the next rung. Changing one visual axis per transition avoids
    // the old sequence where every side plane vanished at once and the following
    // rung immediately opened unrelated spatial holes.
    Object.assign(
      base[2],
      willowRung('LOD2', 0, 0.6, 2, 1, true),
      {
        appOnly: false, hiddenInApp: false,
        terminalSides: 3, terminalRingStride: 4,
      },
    );
    const groupedFeederKeep = Math.max(0, Math.min(
      1, f.groupedCardFeederKeepFraction ?? 0.70,
    ));
    // First mobile reduction preserves every feeder and spends its savings on
    // the sheet grid. Coverage changes only when the farther rung takes the
    // stable 80% subset, avoiding a density hole immediately after mobile-near.
    const midKeep = Math.min(1, opts.lod1Density ?? 1);
    base.push(Object.assign(
      willowRung(
        'LOD3', opts.lod1Dist ?? 35, 0.5, 3,
        midKeep, true, { cols: 4, rows: 5 },
      ),
      // Keep terminal feeder tubes monotonic too: without these overrides the
      // farther rung accidentally gained rings over mobile-near LOD2.
      { terminalSides: 3, terminalRingStride: 5 },
    ));
    // The far rung keeps the same stable feeder subset at its default, but uses
    // one bowed view per feeder. Its density control thins within the exact same
    // ranking, so custom values remain nested and cannot reshuffle the crown.
    const farKeep = Math.min(
      midKeep,
      groupedFeederKeep * Math.min(1, opts.lod2Density ?? 1),
    );
    base.push(Object.assign(
      willowRung(
        'LOD4', opts.lod2Dist ?? 70, 0.4, 4,
        farKeep, false, { cols: 4, rows: 5 },
      ),
      { terminalSides: 3, terminalRingStride: 6 },
    ));
    return base;
  }
  const guideCards = guideLevel === maxL;
  const density1 = Math.max(0, Math.min(1, opts.lod1Density ?? 1));
  const density2 = Math.max(0, Math.min(1, opts.lod2Density ?? 1));
  // Near (effective LOD0, dist 0) is the full mobile reference. Pruning here and
  // restoring roots at LOD3 made foliage appear as distance increased, so every
  // terminal card and tube survives this rung.
  Object.assign(
    base[2],
    rung('LOD2', 0, maxL, true, 0.6, 2, 1, 0),
    {
      appOnly: false, hiddenInApp: false,
      terminalSides: 3, terminalRingStride: 4,
      meshTerminalKeepFraction: 1,
    },
  );
  // Ordinary broadleaves spend the mid reduction on terminal tube count while
  // retaining every foliage card. Guide-only Sycamore has no terminal tubes, so
  // its equivalent saving is a stable half-card subset.
  const midCardKeep = (guideCards ? 0.5 : 1) * density1;
  const midTubeKeep = guideCards ? 1 : Math.min(midCardKeep, 0.4 * density1);
  base.push(Object.assign(
    rung('LOD3', opts.lod1Dist ?? 35, maxL, true, 0.5, 3, midCardKeep, 0),
    {
      terminalSides: 3, terminalRingStride: 4,
      meshTerminalKeepFraction: midTubeKeep,
    },
  ));
  // Far keeps nested card/tube subsets. Sycamore reduces its guide cards to 18%
  // and coarsens the real scaffold; ordinary species keep 40% cards / 20% tubes.
  const farCardKeep = Math.min(
    midCardKeep,
    (guideCards ? 0.18 : 0.4) * density2,
  );
  const farTubeKeep = guideCards
    ? 1 : Math.min(midTubeKeep, farCardKeep, 0.2 * density2);
  base.push(Object.assign(
    rung(
      'LOD4', opts.lod2Dist ?? 70, maxL, true,
      guideCards ? 0.4 : 0.5, guideCards ? 4 : 3,
      farCardKeep, 0,
    ),
    {
      terminalSides: 3, terminalRingStride: 4,
      meshTerminalKeepFraction: farTubeKeep,
    },
  ));
  return base;
}

/**
 * @param {object} species  a species preset ({ name, params, ... })
 * @param {string|number} seed
 * @param {object} assets   cached textures + materials from loadSpeciesAssets
 * @param {object} lodOpts  { lod1Dist, lod2Dist, meshQuality }
 * @returns {{ group: LOD, stems: Array, tips: Array }}
 */
export function buildTree(species, seed, assets = {}, lodOpts = {}, reuse = null) {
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
  const { stems: grown, tips } = generateSkeleton(species.params, rng);
  const stems = species.params.weather ? weather(grown, species.params.weather, new Rng(`${species.name}:${seed}:weather`)) : grown; // (bark died back to a strip, dead limbs worn to spikes: deadwood.js)
  for (const s of stems) if (s.foot) s.foot.sink = species.plantSink ?? 0.2; // a trunk's foot spreads over the ground, not in it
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
  const heads = species.bloomStalks && assets.blooms?.grown?.head && species.foliage !== false ? assets.blooms.grown : null, planned = (bearers) => planHeads(bearers, stems, species.foliage ?? {}, new Rng(`${species.name}:${seed}:blooms`), heads);
  let headPlan = heads && heads.at !== 'shoots' ? planned(terminalStems) : null;
  const guideLevel = species.guideLevel ?? (species.terminalStemsAreGuides ? maxLevel : null);
  const geoTris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  let total0 = 0; // LOD0 triangle count — the reference the percent budgets solve against
  // Card sets already placed by an earlier rung this build — a repeat placement
  // (levels=2 species map LOD3 and LOD4 onto the same `1:full` set) must clone
  // the quads or the later rung's instance wind attrs overwrite the earlier's.
  const placedCardGeometries = new Set();
  let fruitPlan = null; // fruit that seeks the outside: planned on LOD0, drawn on LOD1 (fruit.js)
  const boughs = thickWood(stems); // (no leaf grows through one)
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
  for (const [i, lv] of lodLevels(species, lodOpts).entries()) {
    const level = new Group();
    // _LOD-suffix naming: Unity/Unreal auto-detect these on import.
    level.name = `${speciesSlug}_${lv.name}`;
    level.userData.lodName = lv.name;
    level.userData.hiddenInApp = !!lv.hiddenInApp; // mobile: mesh LODs kept but never rendered
    level.userData.appOnly = !!lv.appOnly;         // mobile: extra card LODs, not exported
    if (lv.cardLevel != null) level.userData.cardLevel = lv.cardLevel; // which branch level collapsed to cards (debug/inspect)

    // Baked branch cards replace terminal twig foliage; unless the level keeps
    // its twig skeleton (keepTwigs — the hybrid look), the terminal cylinders
    // drop out of the branch mesh too. Rosette species keep real geometry at
    // every level (LOD via density) — the card bake assumes the leaf grammar.
    const useCards = !!(lv.cards && lodOpts.branchCards && leavesOn) && species.foliageType !== 'rosette';
    if (lv.cards) level.userData.cardKeepFraction = lv.cards.keepFraction ?? 1;
    if (lv.meshTerminalKeepFraction != null) {
      level.userData.meshTerminalKeepFraction = lv.meshTerminalKeepFraction;
    }
    // Which branch level roots this level's cards. Default = the deepest (per-twig
    // cards). Mobile LODs step it UP the tree (lv.cardLevel) so each card is a whole
    // LIMB baked to a billboard — and every stem at/below that level is DELETED here,
    // so the collapsed limbs leave no floating cylinders behind (the mobile bug).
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

    // Foliage FIRST — its triangle count feeds the branch budget solver.
    let foliage = null;
    let leafInstances = 0;
    if (useCards) {
      // Random Bernoulli thinning can remove every curtain from one crown sector.
      // Guide species instead retain evenly spaced siblings on every feeder, then
    // Mobile card rungs thin terminal tubes independently of their foliage cards.
    // Both use stableStemSubset's one identity ranking, so every far tube remains
    // represented by a surviving card and no attachment reshuffles between rungs.
    const meshTerminalKeep = Math.max(0, Math.min(1, lv.meshTerminalKeepFraction ?? 1));
    if (useCards && meshTerminalKeep < 1) {
      const terminalKeep = new Set(stableStemSubset(
        meshStems.filter((stem) => stem.level === maxLevel), meshTerminalKeep,
      ));
      meshStems = meshStems.filter((stem) => stem.level !== maxLevel || terminalKeep.has(stem));
    }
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
    } else if (species.foliage !== false) {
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
        foliage = buildFoliage(levelTerminals, { ...cfg, wood: boughs, ...(i && cfg.blade ? { bladeFlat: true } : {}) }, frng, fMat, fCenter);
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
    if (species.fruit && assets.fruitGeo && assets.fruitMat && i < (atlasFruit ? 3 : 2) && species.foliage !== false) {
      const frng = new Rng(`${species.name}:${seed}:fruit${i}`);
      // LOD1 keeps a QUARTER of the fruit: at the 12m+ switch each fruit is a
      // few pixels, but zero would be a visible pop. The solver absorbs the
      // cost (fruit feeds folTris below), so the percent target still holds.
      const keep = atlasFruit ? [1, 0.5, 0.25][i] : 0.25;
      const fcfg = i === 0 ? species.fruit
        : { ...species.fruit, maxCount: Math.round((species.fruit.maxCount ?? 120) * keep) };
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
      if (species.fruit.outside > 0) {
        // Fruit that seeks the outside (fruit.js planFruit) is ranked once against LOD0's leaves; the lighter rungs
        // keep the most exposed share of it (atlas fruit as its low copy), each where LOD0 hangs it, on the twigs they
        // still draw. (Atlas fruit used to skip this and rank blind: buildFruits got no leaves to rank against.)
        if (i === 0) {
          fruitPlan = planFruit(fruitStems, species.fruit, frng, fruitGeo,
            { foliage: foliage ? [foliage] : null, obstacles: meshStems, floor: species.plantSink ?? 0.2 });
        }
        fruit = placeFruit(fruitPlan, fruitGeo, assets.fruitMat, { keep: i === 0 ? 1 : keep, stems: fruitStems });
      } else {
        fruit = buildFruits(fruitStems, fcfg, frng, fruitGeo, assets.fruitMat, meshStems);
      }
      if (fruit) {
        leafInstances += fruit.count;
        level.add(fruit);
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
    if (accents?.length && assets.leafMat && leavesOn) {
      const arng = new Rng(`${species.name}:${seed}:accents0`); // (every rung the near one's: none jumps at the switch)
      const acfg = i === 0 ? species.foliage : { ...species.foliage, bladeFlat: true, ...(useCards && { accents: species.foliage.accents.map((a) => (a?.wood ? a : null)) }) };
      const tree = { stems, drawn: new Set(meshStems.map((s) => s.id)), twigs: levelTerminals === terminalStems ? null : new Set(levelTerminals), tag: `${species.name}:${seed}`, rung: i };
      for (const m of buildAccentCards(terminalStems, acfg, arng, assets.leafMat, tree)) {
        m.castShadow = true; m.receiveShadow = true;
        leafInstances += m.count;
        folTris += geoTris(m.geometry) * m.count;
        level.add(m);
      }
    }

    // A nested rung's leaves (LOD1) take the budget left once its wood, at the
    // rung's own tube quality, and its fruit and accents are counted; never fewer
    // than the rung's share of LOD0's, scaled by the density dial. Without twig
    // cards the subset thins evenly through the crown with a lean toward its
    // outline (measured per direction): the inside of an open crown shows through
    // its gaps, so a strict outside-first cut hollowed it out to bare limbs.
    if (lv.leafKeep != null && foliage?.isInstancedMesh && lv.budgetFrac && total0 > 0 && leafTris > 0) {
      const woodAt = estimateBranchTriangles(meshStems, {
        tileWorldSize: species.tileWorldSize ?? 1.5, tileThin: species.tileThin, radialScale: lv.radialScale, ringStride: lv.ringStride,
        terminalSides: lv.terminalSides, terminalRingStride: lv.terminalRingStride, joints: jointsOf(stems, i), foot: Math.min(i, 2),
      });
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
      const keep = Math.min(1, Math.max(twigs ? 0.25 : lv.leafKeep, room * (lv.leafDensity ?? 1)));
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
      terminalSides: lv.terminalSides,      // mobile near: twigs as 3-sided prisms
      terminalRingStride: lv.terminalRingStride,
      joints: jointsOf(stems, i),       // how limbs grow out of each other (branch-mesh.js)
      foot: Math.min(i, 2),             // how finely the trunk's foot is drawn
    };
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
    if (i === 0 && heads?.at === 'shoots' && foliage?.isInstancedMesh) headPlan = planned(shootTips(foliage, terminalStems));
    for (const m of splitPictures(foliage)) level.add(m); // (a pile of several leaf pictures: a mesh each, now that it is final)
    const geo = buildBranchGeometry(meshStems, solvedOpts);
    if (i === 0) skyInside = skyThroughLeaves([foliage], species.foliage); // (the near level's leaves, for the wood of all)
    shadeWood(geo, skyInside); geo.computeBoundingBox();
    const branches = new Mesh(geo, barkMat);
    if (geo.attributes.aDead) branches.userData.exportLayers = () => deadLayers(branches, assets, species.barkLayers?.deadTile ?? BARK_LAYER_DEFAULTS.deadTile, level.name); // (a .glb gets the bare wood as a mesh of its own)
    branches.castShadow = true;
    branches.receiveShadow = true;
    level.add(branches);
    if (i === 0) total0 = geoTris(geo) + folTris; // budget reference for LOD1+
    if (headPlan) { const blooms = buildBlooms(headPlan, assets.blooms, assets.bloomMat, Math.min(2, i)); if (blooms?.visible) { blooms.name = `${level.name}_blooms`; level.add(blooms); } } // (beside the budget: a head has fewer triangles on each rung of itself)

    lod.addLevel(level, lv.distance, 0.05); // 5% hysteresis against boundary flicker
    levelStats.push({ name: lv.name, distance: lv.distance, leafInstances });
  }

  // Plant the trunk base (local origin) into the ground. Anchoring at the origin
  // (not the bbox min) avoids a drooping low limb lifting the whole tree off the
  // terrain. A small sink guarantees contact with the flat central ground.
  lod.position.y = -(species.plantSink ?? 0.2);

  lod.userData = {
    species: species.name, seed,
    foliageWind: meanFoliageWind(terminalStems), // the far impostor sways its foliage by this
    ...((species.foliage?.mergeExportPiles || species.foliage?.pictures) && { exportMergePiles: true }), // export-glb.js opt-in
    stemCount: stems.length, tipCount: tips.length,
    leafInstances: levelStats[0]?.leafInstances ?? 0,
    levels: levelStats,
  };

  return { group: lod, stems, tips };
}
