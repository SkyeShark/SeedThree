// Bilberry (Vaccinium myrtillus) — low, many-stemmed temperate ground-cover
// shrub with dense foliage sprays and sparse real fruit beneath the canopy.
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';

export const bilberry = {
  name: 'Bilberry',
  latin: 'Vaccinium myrtillus',
  category: 'shrub',
  bark: 'bilberry_branch_albedo.png',
  leaf: 'bilberry_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.35,
  plantSink: 0.012,
  foliageType: 'sprayClusters',
  controls: shrubControls({ stems: [3, 24], armLength: [0.06, 0.3], spraySize: [0.08, 0.3] }),
  advancedControls: shrubAdvancedControls(),
  fruit: {
    mesh: 'bilberry_berry.glb',
    perBranch: 2,
    chance: 1,
    startFrac: 0.72,
    maxCount: 40,
    // Berries hang singly from the leaf axils of the leafy shoots, under the leaves. Those shoots are what the sprays
    // picture, so the berries hang from points on the pictured twigs (sockets: u across the card, v up from its base;
    // assets/leaves/bilberry_albedo.png) as well as from the real stems, and the ones open to view are kept (outside:
    // that share of the choice, the rest chance), so they show on the shrub's surface without leaving their twigs.
    outside: 0.7,
    sockets: [[0.5, 0.285], [0.271, 0.327], [0.718, 0.357], [0.537, 0.368], [0.441, 0.383], [0.626, 0.438],
      [0.492, 0.441], [0.98, 0.456], [0.339, 0.478], [0.46, 0.518], [0.359, 0.566], [0.696, 0.57], [0.445, 0.634],
      [0.24, 0.65], [0.366, 0.693], [0.679, 0.694], [0.594, 0.77], [0.807, 0.775]],
  },
  foliage: {
    clustersPerBranch: 3,
    clusterSize: 0.17,
    clusterSizeVar: 0.28,
    clusterQuads: 2,
    alphaTest: 0.44,
    tint: 0xbcd794,
    transmit: [0.383, 0.348, 0.046],
    downAngle: 28,
    downAngleV: 14,
    droop: 12,
    startFrac: 0.05,
    parentSprays: 1,     // leaves all along the upper shoots, not only at their tips
    lengthScaled: 1,     // leaves in proportion to each shoot's length
    rotate: 137,
  },
  params: {
    // a low thicket: many green shoots rise close together from the creeping rhizome, upright, no two of an age, and fork at acute angles,
    // their branches ascending: leafy from near the ground to an even top
    trunks: 15,
    plantVary: { size: 0.24, stems: 0.35, girth: 0.12, splay: 0.3 }, // ankle-high on a dry bank, knee-high in the shade
    trunkSplayDeg: 13,
    rootCrownRadius: 0.15,   // the shoots come up a few centimetres apart along the rhizome
    stemVary: 0.3,
    firstForkHeight: 0.04,
    armLength: 0.105,
    armFalloff: 0.84,
    forkGenerations: 4,
    branchiness: 0.78,
    forkSpread: 24,
    forkTriChance: 0.08,
    curlUp: 0.4,
    armBend: 11,
    gnarliness: 13,
    continuationKink: 10,
    forkRadiusKeep: 0.76,
    fineEnds: 0.82,
    trunkRadius: 0.0024,     // V. myrtillus: many green angular stems a few millimetres across
    trunkFlare: 1.15,
    branchRepel: 0.5,
    minRadius: 0.0012,
    radialSegs: 5,
    segCurveRes: 3,
    tileWorldSize: 0.35,
    windWeightScale: 0.22,
  },
};
