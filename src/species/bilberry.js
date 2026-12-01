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
  controls: shrubControls({ stems: [3, 12], armLength: [0.06, 0.3], spraySize: [0.08, 0.3] }),
  advancedControls: shrubAdvancedControls(),
  fruit: {
    mesh: 'bilberry_berry.glb',
    perBranch: 2,
    chance: 1,
    startFrac: 0.72,
    maxCount: 40,
    outside: 0.7,       // berries hang under the leaves along the stems: out on the sprays' face, not inside them
  },
  foliage: {
    clustersPerBranch: 4,
    clusterSize: 0.17,
    clusterSizeVar: 0.28,
    clusterQuads: 2,
    alphaTest: 0.44,
    tint: 0xd8efbb,
    transmit: [0.28, 0.46, 0.18],
    downAngle: 34,
    downAngleV: 14,
    droop: 12,
    startFrac: 0.1,
    parentSprays: 1,     // leaves all along the upper shoots, not only at their tips
    lengthScaled: 1,     // leaves in proportion to each shoot's length
    rotate: 137,
  },
  params: {
    // an erect broom: the shoots rise from the creeping rhizome and fork at acute angles, their branches
    // ascending, so the tuft widens upward and is leafy through its middle, its lowest stems bare
    trunks: 5,
    trunkSplayDeg: 20,
    rootCrownRadius: 0.07,   // the shoots come up a few centimetres apart along the rhizome
    firstForkHeight: 0.04,
    armLength: 0.15,
    armFalloff: 0.84,
    forkGenerations: 4,
    branchiness: 0.78,
    forkSpread: 26,
    forkTriChance: 0.08,
    curlUp: 0.28,
    armBend: 11,
    gnarliness: 13,
    continuationKink: 10,
    forkRadiusKeep: 0.76,
    trunkRadius: 0.0028,     // V. myrtillus: many green angular stems a few millimetres across
    trunkFlare: 1.15,
    branchRepel: 0.5,
    minRadius: 0.0012,
    radialSegs: 5,
    segCurveRes: 3,
    tileWorldSize: 0.35,
    windWeightScale: 0.22,
  },
};
