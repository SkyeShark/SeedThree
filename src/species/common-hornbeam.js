// Common hornbeam (Carpinus betulus) — a single young coppiced stool.
// Row placement and interlocking neighbours belong to the host application.
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';

// The card's four pictures: leafy shoots with their leaves at life size (scripts/texture/recipes/common_hornbeam_shoots.json)
const SIZE = 0.32;
const SHOOTS = [
  [[0.09326, 0.50488, 0.40674, 0.99512], 0.6396, 0.334], [[0.57764, 0.50488, 0.92188, 0.99512], 0.7021, 0.301],
  [[0.12842, 0.00488, 0.37109, 0.49512], 0.4951, 0.373], [[0.57764, 0.00488, 0.92236, 0.49512], 0.7032, 0.281],
].map(([uv, widthRatio, length]) => ({ uv, widthRatio, size: length / SIZE }));

export const commonHornbeam = {
  name: 'Coppiced Common Hornbeam',
  latin: 'Carpinus betulus',
  category: 'shrub',
  bark: 'hornbeam_branch_albedo.png',
  leaf: 'common_hornbeam_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.42,
  plantSink: 0.018,
  foliageType: 'sprayClusters',
  controls: shrubControls({ stemSplay: [6, 40], armLength: [0.1, 0.5], spraySize: [0.1, 0.45] }),
  advancedControls: shrubAdvancedControls({ armFalloff: false, whips: [0, 20, 1] }),
  foliage: {
    transmit: [0.248, 0.316, 0.024], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    // Every card is a leafy shoot with its leaves at life size, one plane each. No tint: the picture has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    clustersPerBranch: 7, clusterSize: SIZE, clusterSizeVar: 0.18, clusterQuads: 1,
    alphaTest: 0.4, tint: 0xffffff,
    downAngle: 44, downAngleV: 16, droop: 12, startFrac: 0.05,
    parentSprays: 1.1,   // leafy from low down to the tips, as a cut stool grows back
    lengthScaled: 1, rotate: 137,
  },
  params: {
    // A cut stool grows back as a thicket of straight rods from its rim, finger-thick at most, side shoots all along them, and between them
    // this year's rods, unbranched.
    trunks: 15,
    plantVary: { size: 0.16, stems: 0.3, girth: 0.12, splay: 0.25 },
    trunkSplayDeg: 13,
    rootCrownRadius: 0.2,
    firstForkHeight: 0.2,
    forkGenerations: 6,
    trunkSegRes: 3,
    armAsymmetric: true,    // a rod goes on and a side shoot leaves it
    armMinHeightFrac: 0.12,
    armMaxOrder: 1,
    armGenerations: 2,
    armLength: 0.2,
    armFalloff: 0.88,
    branchiness: 0.9,
    forkSpread: 46,
    forkTriChance: 0.1,
    curlUp: 0.12,
    armBend: 4,
    stemVary: 0.16,
    whips: { count: 8, radius: 0.005, height: 1.22, lean: 10, spread: 0.24 },
    gnarliness: 6,
    continuationKink: 5,
    forkRadiusKeep: 0.78,
    fineEnds: 0.82,
    trunkRadius: 0.0105,
    trunkFlare: 1.25,
    branchRepel: 0.6,
    minRadius: 0.0018,
    radialSegs: 6,
    segCurveRes: 3,
    tileWorldSize: 0.42,
    // the tile runs its fibres along v and its lenticels along u, like the tree barks: lenticels sit across the stems
    barkGrainU: false,
    windWeightScale: 0.22,
  },
};
