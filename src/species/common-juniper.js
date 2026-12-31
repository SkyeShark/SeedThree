// Common juniper (Juniperus communis) — irregular prostrate/upright mountain
// scrub with needle-spray cards and sparse glaucous berry cones.
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';

export const commonJuniper = {
  name: 'Common Juniper',
  latin: 'Juniperus communis',
  category: 'shrub',
  bark: 'common_juniper_branch_albedo.png',
  leaf: 'juniper_scrub_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.4,
  plantSink: 0.015,
  foliageType: 'sprayClusters',
  controls: shrubControls({ stems: [3, 10] }),
  advancedControls: shrubAdvancedControls(),
  fruit: {
    mesh: 'juniper_berry.glb',
    perBranch: 3,
    chance: 1,
    startFrac: 0.72,
    maxCount: 60,
    // The cones sit on the needled shoots, which are what the sprays picture: they hang from points on the pictured
    // shoots (sockets: u across the card, v up from its base; assets/leaves/juniper_scrub_albedo.png) as well as from the
    // real stems, and the ones open to view are kept (outside: that share of the choice, the rest chance).
    outside: 0.85,
    sockets: [[0.425, 0.26], [0.737, 0.276], [0.333, 0.283], [0.22, 0.304], [0.586, 0.31], [0.797, 0.333],
      [0.473, 0.347], [0.698, 0.356], [0.35, 0.373], [0.85, 0.399], [0.429, 0.421], [0.251, 0.455], [0.455, 0.524],
      [0.148, 0.538], [0.549, 0.544], [0.366, 0.615], [0.604, 0.649], [0.421, 0.787]],
  },
  foliage: {
    many: true, // a picture holds hundreds of its small leaves
    clustersPerBranch: 5,
    clusterSize: 0.34,
    clusterSizeVar: 0.32,
    clusterQuads: 2,
    alphaTest: 0.48,
    tint: 0xd6e4a6,
    transmit: [0.345, 0.398, 0.312],
    downAngle: 24,
    downAngleV: 18,
    droop: 8,
    startFrac: 0.12,
    parentSprays: 0.7,
    rotate: 137,
  },
  params: {
    trunks: 6,
    plantVary: { size: 0.22, stems: 0.35, girth: 0.15, splay: 0.32 }, // a low spreading one or a tall narrow one
    trunkSplayDeg: 42,
    firstForkHeight: 0.09,
    armLength: 0.33,
    armFalloff: 0.86,
    forkGenerations: 4,
    branchiness: 0.86,
    forkSpread: 25,
    forkTriChance: 0.12,
    curlUp: 0.24,
    armBend: 10,
    gnarliness: 16,
    continuationKink: 12,
    forkRadiusKeep: 0.8,
    fineEnds: 0.82,
    trunkRadius: 0.012,
    trunkFlare: 1.2,
    branchRepel: 0.66,
    minRadius: 0.0025,
    radialSegs: 6,
    segCurveRes: 3,
    tileWorldSize: 0.4,
    windWeightScale: 0.18,
  },
};
