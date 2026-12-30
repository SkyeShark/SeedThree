// Big sagebrush (Artemisia tridentata) — SHRUB category: an upright, rounded
// mound of fine silver-grey foliage, a third wider than tall, on several
// crooked stems that split from a short trunk at the ground; the leafy mantle
// covers the sides down to the lowest fifth, where the bare stems show.
// Bark: its own grey-brown set, shredding in long fibres as the real stems do.

import { varietyControls } from './shrub-controls.js';

export const sagebrush = {
  name: 'Big Sagebrush',
  latin: 'Artemisia tridentata',
  category: 'shrub',
  bark: 'sagebrush_branch_albedo.png',
  leaf: 'sagebrush_albedo.png',
  biome: 'desert',
  groundTexture: 'desert_ground_albedo.png',
  rockTexture: 'desert_rock_albedo.png',
  tileWorldSize: 0.45,
  plantSink: 0.015,   // splayed multi-stem crown: deep sink buries the crotch
  foliageType: 'sprayClusters',
  controls: [
    { key: 'stems', name: 'Stems from crown', min: 2, max: 6, step: 1, get: (s) => s.params.trunks, set: (s, v) => { s.params.trunks = Math.round(v); } },
    { key: 'stemSplay', name: 'Stem splay (°)', min: 10, max: 45, step: 1, get: (s) => s.params.trunkSplayDeg, set: (s, v) => { s.params.trunkSplayDeg = v; } },
    { key: 'armLength', name: 'Segment length (m)', min: 0.2, max: 0.6, step: 0.02, get: (s) => s.params.armLength, set: (s, v) => { s.params.armLength = v; } },
    { key: 'forkGenerations', name: 'Fork generations', min: 3, max: 6, step: 1, get: (s) => s.params.forkGenerations, set: (s, v) => { s.params.forkGenerations = Math.round(v); } },
    { key: 'curlUp', name: 'Upsweep', min: 0.2, max: 0.8, step: 0.05, get: (s) => s.params.curlUp, set: (s, v) => { s.params.curlUp = v; } },
    { key: 'branchiness', name: 'Branchiness', min: 0.5, max: 0.9, step: 0.05, get: (s) => s.params.branchiness, set: (s, v) => { s.params.branchiness = v; } },
    { key: 'sprayCount', name: 'Sprays per twig', min: 2, max: 14, step: 1, get: (s) => s.foliage.clustersPerBranch, set: (s, v) => { s.foliage.clustersPerBranch = Math.round(v); } },
    { key: 'spraySize', name: 'Spray size', min: 0.15, max: 0.5, step: 0.02, get: (s) => s.foliage.clusterSize, set: (s, v) => { s.foliage.clusterSize = v; } },
  ],
  advancedControls: [
    { key: 'forkSpread', name: 'Fork spread (°)', min: 12, max: 32, step: 1, get: (s) => s.params.forkSpread ?? 20, set: (s, v) => { s.params.forkSpread = v; } },
    { key: 'gnarliness', name: 'Gnarliness', min: 4, max: 20, step: 1, get: (s) => s.params.gnarliness ?? 10, set: (s, v) => { s.params.gnarliness = v; } },
    { key: 'trunkFlare', name: 'Stem base flare', min: 1, max: 2.2, step: 0.05, get: (s) => s.params.trunkFlare ?? 1.5, set: (s, v) => { s.params.trunkFlare = v; } },
    { key: 'startFrac', name: 'Foliage start', min: 0, max: 0.6, step: 0.05, get: (s) => s.foliage.startFrac ?? 0.15, set: (s, v) => { s.foliage.startFrac = v; } },
    ...varietyControls(),
  ],
  foliage: {
    // The leaves are 1-4 cm wedges crowded on short shoots all along the outer
    // branches: a fine grey haze, not big lobed fronds. Small sprays, many of
    // them, spaced by each shoot's length so short shoots never pile up.
    clustersPerBranch: 10,
    clusterSize: 0.24,
    clusterSizeVar: 0.3,
    clusterQuads: 2,
    lengthScaled: 1,
    alphaTest: 0.42,
    // A sagebrush stand is a silver-grey with only a hint of green, a little
    // darker than the soil it grows on; the untinted sheet rendered
    // frost-white. tint = target (127,131,125) / sheet mean (173,174,155).
    tint: 0x7d839a,
    transmit: [0.32, 0.40, 0.20], // muted desert backlight (scrub.js twin)
    downAngle: 28,          // erect leafy shoots, their leaves fanned out all round:
    downAngleV: 16,         // a grey mass from the side and from above
    droop: 6,
    startFrac: 0.08,        // leafy from the base of each shoot
    parentSprays: 1,        // the older wood under the tips is leafy too
    trunkClearRadius: 0.15, // the base of the clump is bare crooked wood
    rotate: 137,
  },
  params: {
    // A short trunk splits at the ground into several crooked stems that
    // spread and climb, so the grey mantle reaches well down the sides and
    // only the base of the clump shows wood.
    trunks: 5,
    plantVary: { size: 0.22, stems: 0.3, girth: 0.15, splay: 0.25 },
    trunkSplayDeg: 30,
    firstForkHeight: 0.05,
    armLength: 0.42,
    armFalloff: 0.88,
    forkGenerations: 4,
    branchiness: 0.78,
    forkSpread: 28,          // forks fill the gaps between the stems: round from above
    forkTriChance: 0.08,
    curlUp: 0.3,             // the branches ascend: an upright, brushy mound
    armBend: 14,
    gnarliness: 16,          // twisted, gnarled stems
    continuationKink: 14,
    forkRadiusKeep: 0.78,
    trunkRadius: 0.02,
    trunkFlare: 1.15,
    branchRepel: 0.55,
    minRadius: 0.004,
    radialSegs: 6,           // stems of a few cm still read round at six sides
    segCurveRes: 3,
    tileWorldSize: 0.45,
    windWeightScale: 0.3,   // sub-metre plant: tree wind amplitudes = jello
  },
};
