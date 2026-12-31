// European red raspberry (Rubus idaeus): a clump of straight canes, chest-high to a man, that bow over only at their tips; a leaf of three pleated, toothed
// leaflets every hand's breadth, and on last year's canes short fruiting laterals with red berries of many drupelets, built by hand. Every card is one leaf at life
// size, cut from a photograph (scripts/texture/recipes/raspberry_leaf.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';

const LEAF = [0.0225, 0, 0.8838, 0.9922], MIRROR = [LEAF[2], LEAF[1], LEAF[0], LEAF[3]], RATIO = 0.8681;

export const raspberry = {
  name: 'European Red Raspberry',
  latin: 'Rubus idaeus',
  category: 'shrub',
  bark: 'raspberry_cane_albedo.png',
  leaf: 'raspberry_leaf_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.35,
  plantSink: 0.012,
  foliageType: 'sprayClusters',
  controls: shrubControls({ stems: [3, 24], stemSplay: [2, 24], armLength: [0.1, 0.4], sprayCount: [2, 16], spraySize: [0.09, 0.26] }),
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
    transmit: [0.089, 0.146, 0.01], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    pictures: [{ uv: LEAF, widthRatio: RATIO, size: 1, share: 1 }, { uv: MIRROR, widthRatio: RATIO, size: 0.94, share: 1 }], leafUV: LEAF, widthRatio: RATIO,
    clustersPerBranch: 9, clusterSize: 0.165, clusterSizeVar: 0.3, clusterQuads: 1,
    blade: { fold: 12, curl: 26, rows: 1 },
    alphaTest: 0.42, tint: 0xffffff,
    level: 0.6, rotate: 137,
    downAngle: 60, downAngleV: 16, droop: 16, droopV: 12, startFrac: 0.06,
    parentSprays: 1, fromTheFoot: true, lengthScaled: 1,
  },
  params: {
    // canes: straight runs from a spreading crown that keep climbing; short fruiting laterals leave them one by one along their upper two thirds (a cane never
    // splits into a Y); between them this year's canes, unbranched
    trunks: 11,
    plantVary: { size: 0.18, stems: 0.35, girth: 0.12, splay: 0.2 },
    stemVary: 0.2,
    trunkSplayDeg: 8,
    rootCrownRadius: 0.26,
    crownFill: true,
    firstForkHeight: 0.27,
    forkGenerations: 5,
    trunkSegRes: 4,
    armAsymmetric: true,
    armMinHeightFrac: 0.3,
    armMaxOrder: 1,
    armGenerations: 2,
    armLength: 0.14,
    armFalloff: 0.86,
    branchiness: 0.6,
    forkSpread: 44,
    forkTriChance: 0,
    curlUp: 0,
    armBend: 2,
    arch: 7,                 // each run a little more: straight below, bowed at the tip
    whips: { count: 8, radius: 0.0048, height: 1.2, lean: 6, spread: 0.3 },
    gnarliness: 5,
    continuationKink: 4,
    forkRadiusKeep: 0.76,
    fineEnds: 0.7,
    trunkRadius: 0.0075,
    trunkFlare: 0.4,
    branchRepel: 0.2,
    minRadius: 0.002,
    radialSegs: 5,
    segCurveRes: 3,
    tileWorldSize: 0.35,
    windWeightScale: 0.28,
  },
};
