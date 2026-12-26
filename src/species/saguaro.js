// Saguaro (Carnegiea gigantea), the columnar cactus of the Sonoran Desert. The dichotomous L-system
// (core/dichotomous.js) grows it in ARM-ASYMMETRIC mode: a tall straight column whose upper part sprouts a few arms
// that jut out and turn up (the candelabra). core/cactus-body.js clothes those stems: one smooth ribbed body, a row of
// spines on every rib, buds, flowers and fruit about the tips, a hole or two. See docs/dichotomous-generator.md.

import { CROWNS } from '../core/cactus-body.js';

export const saguaro = {
  name: 'Saguaro',
  latin: 'Carnegiea gigantea',
  bark: 'saguaro_skin_albedo.png',   // waxy skin, without ribs or spines (scripts/texture/tile_from_patches.py)
  corkBark: 'saguaro_cork_albedo.png', // the dead bark of its oldest parts, with its height
  leaf: 'saguaro_areoles_albedo.png', // rows of areoles, from outside and in profile, young and old (scripts/bake_saguaro_areoles.py)
  bloomMesh: 'saguaro_blooms.glb', // buds, flowers, fruit, woodpecker holes (scripts/bake_saguaro_blooms.py)
  biome: 'desert',
  impostorLight: { color: [0.80, 0.62, 0.30], ambient: 0.03, distortion: 0.35, power: 5, scale: 2.5 }, // light through its spines in the far picture, as near by (cactus-material.js)
  impostorLimbs: 'bare', // few clear limbs without leaves: the far impostor follows each ray to them through its depth (impostor-material.js)
  impostorSupersample: 2, // ribs and rows of spines are finer than a bake texel: at 2x they land with their share
  impostorMinGain: 1,   // a solid body: the far impostor's density match may thicken it, never punch holes in it
  // The impostor (baked from LOD0) carries the spine clusters LOD2 leaves out: it takes over far enough out that they
  // read as the body's fine texture, not as a sudden scatter of white specks.
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.0, billboard: 9 },
  groundTexture: 'desert_ground_albedo.png',
  rockTexture: 'desert_rock_albedo.png',
  plantSink: 0.1,
  foliageType: 'rosette', // uses the dichotomous path; foliage is spines, not a rosette
  cactus: true,           // → core/cactus-body.js and cactus-material.js
  cactusBody: {
    ribs: 20,             // on the column; an arm carries fewer, by its girth
    ribDepth: 0.12,       // half the height from fold to crest, as a share of the radius
    spineLength: 1,
    blooms: 'fruit',      // about each tip: none, buds, flowers, flowers and fruit
    bloomShare: 0.8,      // how many tips carry them
    holes: 2,             // pecked by woodpeckers
  },
  barkDamage: 0.3,        // how much of the old skin is scarred
  controls: [
    { key: 'trunkHeight', name: 'Column growth (m/seg)', min: 0.7, max: 2.2, step: 0.1, get: (s) => s.params.firstForkHeight, set: (s, v) => { s.params.firstForkHeight = v; } },
    { key: 'armLength', name: 'Arm length (m)', min: 0.6, max: 2, step: 0.1, get: (s) => s.params.armLength, set: (s, v) => { s.params.armLength = v; } },
    { key: 'forkGenerations', name: 'Column segments', min: 3, max: 8, step: 1, get: (s) => s.params.forkGenerations, set: (s, v) => { s.params.forkGenerations = Math.round(v); } },
    { key: 'branchiness', name: 'Arm frequency', min: 0.0, max: 0.7, step: 0.05, get: (s) => s.params.branchiness, set: (s, v) => { s.params.branchiness = v; } },
    { key: 'forkSpread', name: 'Arm splay (°)', min: 40, max: 150, step: 2, get: (s) => s.params.forkSpread, set: (s, v) => { s.params.forkSpread = v; } },
    { key: 'curlUp', name: 'Arm curl-up', min: 0.2, max: 1.2, step: 0.05, get: (s) => s.params.curlUp, set: (s, v) => { s.params.curlUp = v; } },
    { key: 'ribCount', name: 'Ribs', min: 11, max: 28, step: 1, get: (s) => s.cactusBody.ribs, set: (s, v) => { s.cactusBody.ribs = Math.round(v); } },
    { key: 'ribDepth', name: 'Rib depth', min: 0.04, max: 0.2, step: 0.01, get: (s) => s.cactusBody.ribDepth, set: (s, v) => { s.cactusBody.ribDepth = v; } },
    { key: 'trunkThickness', name: 'Column thickness', min: 0.5, max: 2, step: 0.05, get: () => 1, set: (s, v) => { s.params.trunkRadius *= v; } },
    { key: 'spineLength', name: 'Spine length', min: 0.4, max: 1.6, step: 0.05, get: (s) => s.cactusBody.spineLength, set: (s, v) => { s.cactusBody.spineLength = v; } },
    { key: 'blooms', name: 'Blooms', dropdown: CROWNS, get: (s) => s.cactusBody.blooms, set: (s, v) => { s.cactusBody.blooms = v; } },
    { key: 'bloomShare', name: 'Tips in bloom', min: 0, max: 1, step: 0.05, get: (s) => s.cactusBody.bloomShare, set: (s, v) => { s.cactusBody.bloomShare = v; } },
    { key: 'holes', name: 'Woodpecker holes', min: 0, max: 5, step: 1, get: (s) => s.cactusBody.holes, set: (s, v) => { s.cactusBody.holes = Math.round(v); } },
  ],
  // Advanced L-system dials — the candelabra arm system + column shaping the
  // Shape panel doesn't expose.
  advancedControls: [
    { key: 'armAsymmetric', name: 'Arm style', dropdown: { 'Candelabra (asymmetric)': true, 'Symmetric V': false }, get: (s) => s.params.armAsymmetric ?? true, set: (s, v) => { s.params.armAsymmetric = v; } },
    { key: 'armMinHeightFrac', name: 'Arm min height', min: 0, max: 0.8, step: 0.05, get: (s) => s.params.armMinHeightFrac ?? 0.2, set: (s, v) => { s.params.armMinHeightFrac = v; } },
    { key: 'armMaxOrder', name: 'Arm max order', min: 1, max: 4, step: 1, get: (s) => s.params.armMaxOrder ?? 1, set: (s, v) => { s.params.armMaxOrder = Math.round(v); } },
    { key: 'armGenerations', name: 'Arm length (segments)', min: 0, max: 8, step: 1, get: (s) => s.params.armGenerations ?? 5, set: (s, v) => { s.params.armGenerations = Math.round(v); } },
    { key: 'armFalloff', name: 'Arm falloff / gen', min: 0.5, max: 1, step: 0.02, get: (s) => s.params.armFalloff ?? 0.9, set: (s, v) => { s.params.armFalloff = v; } },
    { key: 'forkTriChance', name: '2-arm chance', min: 0, max: 0.6, step: 0.05, get: (s) => s.params.forkTriChance ?? 0.15, set: (s, v) => { s.params.forkTriChance = v; } },
    { key: 'forkRadiusKeep', name: 'Arm thickness keep', min: 0.5, max: 1, step: 0.02, get: (s) => s.params.forkRadiusKeep ?? 0.72, set: (s, v) => { s.params.forkRadiusKeep = v; } },
    { key: 'forkBaseScale', name: 'Arm base neck', min: 0.4, max: 1.2, step: 0.02, get: (s) => s.params.forkBaseScale ?? 0.58, set: (s, v) => { s.params.forkBaseScale = v; } },
    { key: 'branchRepel', name: 'Branch repel', min: 0, max: 1.5, step: 0.05, get: (s) => s.params.branchRepel ?? 0.6, set: (s, v) => { s.params.branchRepel = v; } },
  ],
  foliage: false, // the spines belong to the body
  params: {
    firstForkHeight: 1.3,   // per-segment climb; total column ≈ firstForkHeight × forkGenerations
    // A real saguaro arm buds out level (or dipping a little), turns upright in
    // a tight elbow about a trunk-width out, then climbs straight and parallel
    // to the column. Arms come at mid-height, often as an opposite pair, and
    // stop short of the leader (tips at ~0.7–0.9× its height): the central
    // column is always the tallest stem.
    armLength: 0.9,         // 4 rings a segment → areole rows spaced as on the column
    armFalloff: 0.9,
    forkGenerations: 6,     // 6 × 1.3 ≈ 7.8 m column, ~12 trunk widths tall like an adult with arms (scene-scaled, not a 12–15 m giant)
    branchiness: 0.45,      // per ELIGIBLE junction — with the pairs below, ~2.5 arms a plant and some single columns
    forkTriChance: 0.5,     // half the arm buds come as an opposite pair at one height
    armAsymmetric: true,    // main axis continues + lateral arms curl up (candelabra)
    armMinHeightFrac: 0.25, // arms sprout from the lower-MID trunk up (not clustered at the very top)
    armMaxOrder: 1,         // only the trunk sprouts arms; arms never re-branch (no bush of arms-off-arms)
    armGenerations: 0,      // an arm gets the column's remaining segments: low arms long, high arms short, all below the leader tip
    forkSpread: 145,        // the bud points out and a little down; the curl lifts it level before the elbow
    curlUp: 0.9,            // upright within ~0.6 m of rise: a tight J, not a banana
    continuationKink: 3,    // column and arms run straight from segment to segment
    armBend: 1,             // dead-straight vertical runs — bend made the whole arm crescent
    gnarliness: 4,          // low — clean columns, not gnarled
    forkRadiusKeep: 0.8,    // arms stout through the elbow, leader still clearly thicker
    forkBaseScale: 0.58,    // neck the arm base well inside the trunk so it doesn't poke out at the crotch
    trunkRadius: 0.30,      // ~0.67 m across the rib crests on a ~8 m column
    segRadiusKeep: 0.985,   // the column hardly tapers (top ≈ 0.87× the base); arms stay thick to their domes
    contRadiusKeep: 0.995,
    trunkFlare: 0,          // saguaros never flare at the base
    trunkPinch: 0.12,       // they slightly pinch inward right at the ground contact
    trunkSegRes: 6,
    windWeightScale: 0.12,  // a water-filled column hardly moves
    trunks: 1,
    branchRepel: 0.35,      // steers an arm round one budded above it without leaning every arm out off the column
  },
};
