// European red raspberry (Rubus idaeus) — arching multi-cane temperate shrub
// with compound-leaf sprays and real drupelet fruit clusters.
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';

export const raspberry = {
  name: 'European Red Raspberry',
  latin: 'Rubus idaeus',
  category: 'shrub',
  bark: 'raspberry_cane_albedo.png',
  leaf: 'raspberry_spray_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.35,
  plantSink: 0.012,
  foliageType: 'sprayClusters',
  controls: shrubControls({ stems: [3, 16], armLength: [0.1, 0.6] }),
  advancedControls: shrubAdvancedControls({ armFalloff: false, whips: [0, 16, 1] }),
  fruit: {
    mesh: 'raspberry_cluster.glb',
    perBranch: 4,
    chance: 1,
    startFrac: 0.6,
    maxCount: 24,
    // The fruit hangs under the leaves from the ends of the fruiting laterals (real stems here), on the outside of
    // the clump: the lateral places open to view are kept (outside: that share of the choice, the rest chance).
    outside: 0.7,
  },
  foliage: {
    clustersPerBranch: 5,
    clusterSize: 0.24,
    clusterSizeVar: 0.24,
    clusterQuads: 2,
    alphaTest: 0.38,
    tint: 0xffffff,
    transmit: [0.29, 0.50, 0.05],
    downAngle: 38,
    downAngleV: 16,
    droop: 18,
    startFrac: 0.12,
    parentSprays: 1,
    lengthScaled: 1,    // leaves in proportion to each run's length: a short lateral carries fewer than a cane's top
    rotate: 137,
  },
  params: {
    // canes: long runs from a spreading crown that keep climbing; the fruiting laterals leave the cane one by one
    // along its upper two thirds (a cane never splits into a Y), so the clump is leafy from a third of its
    // height to the top
    trunks: 8,
    plantVary: { size: 0.16, stems: 0.35, girth: 0.12, splay: 0.15 },
    trunkSplayDeg: 14,
    rootCrownRadius: 0.16,
    firstForkHeight: 0.3,   // one run of cane between laterals
    forkGenerations: 6,     // six runs: canes of 1.5-1.8 m
    trunkSegRes: 4,         // a cane run is a plain, gently bent rod: no extra rings
    armAsymmetric: true,    // the cane continues and a lateral leaves it, instead of a fork
    armMinHeightFrac: 0.3,  // the lower third of a cane carries no laterals
    armMaxOrder: 1,         // laterals do not branch again
    armGenerations: 2,      // each lateral two short runs, about 30 cm
    armLength: 0.15,
    armFalloff: 0.86,
    branchiness: 0.8,       // most nodes of the upper cane carry a lateral
    forkSpread: 40,
    forkTriChance: 0.04,
    curlUp: 0.04,       // canes arch outward, each to its own side, and their tips nod: the fruiting laterals present an underside
    armBend: 0,
    arch: 2.5,
    stemVary: 0.22,
    whips: { count: 6, radius: 0.0055, height: 1.5, lean: 8, spread: 0.24 }, // this year's canes between them, unbranched
    gnarliness: 9,
    continuationKink: 8,
    forkRadiusKeep: 0.72,
    fineEnds: 0.82,
    trunkRadius: 0.011,
    trunkFlare: 1.12,
    branchRepel: 0.62,
    minRadius: 0.0022,
    radialSegs: 6,
    segCurveRes: 4,
    tileWorldSize: 0.35,
    windWeightScale: 0.28,
  },
};
