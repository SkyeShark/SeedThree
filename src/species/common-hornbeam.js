// Common hornbeam (Carpinus betulus) — a single young coppiced stool.
// Row placement and interlocking neighbours belong to the host application.
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';

export const commonHornbeam = {
  name: 'Coppiced Common Hornbeam',
  latin: 'Carpinus betulus',
  category: 'shrub',
  bark: 'hornbeam_branch_albedo.png',
  leaf: 'hornbeam_spray_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.42,
  plantSink: 0.018,
  foliageType: 'sprayClusters',
  controls: shrubControls({ stemSplay: [6, 40], armLength: [0.1, 0.5], spraySize: [0.1, 0.45] }),
  advancedControls: shrubAdvancedControls(),
  foliage: {
    clustersPerBranch: 3,
    clusterSize: 0.22,
    clusterSizeVar: 0.24,
    clusterQuads: 2,
    alphaTest: 0.44,
    tint: 0xc9dfaa,
    transmit: [0.28, 0.42, 0.16],
    downAngle: 42,
    downAngleV: 12,
    droop: 7,
    startFrac: 0.05,
    parentSprays: 0.85,
    rotate: 137,
  },
  params: {
    trunks: 11,
    trunkSplayDeg: 12,
    rootCrownRadius: 0.2,   // shoots rise from the cut stool's rim, not one point
    firstForkHeight: 0.3,   // each shoot runs straight before it branches
    armLength: 0.26,
    armFalloff: 0.84,
    forkGenerations: 3,
    branchiness: 0.7,
    forkSpread: 18,
    forkTriChance: 0.12,
    curlUp: 0.3,
    armBend: 8,
    gnarliness: 4,
    continuationKink: 3,
    forkRadiusKeep: 0.78,
    trunkRadius: 0.012,
    trunkFlare: 1.2,
    branchRepel: 0.62,
    minRadius: 0.0024,
    radialSegs: 5,
    segCurveRes: 3,
    tileWorldSize: 0.42,
    // the tile runs its fibres along v and its lenticels along u, like the tree barks: lenticels sit across the stems
    barkGrainU: false,
    windWeightScale: 0.18,
  },
};
