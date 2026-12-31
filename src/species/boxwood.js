// Common box (Buxus sempervirens): the evergreen of every formal garden: small thick leaves in pairs, close on fine twigs, that take the shears like
// no other. Clipped to a ball as it comes; the dials make a cone or a length of hedge of it, let the shoots of a season stand out of the form, or
// leave it to grow as it does on a dry hillside, a loose shrub taller than a man.
//
// The sprigs on its cards are grown from one photographed leaf at life size (recipes/boxwood_single.json, boxwood_shoots.json).
import { shrubControls, shrubAdvancedControls, clipControls } from './shrub-controls.js';

const SIZE = 0.085, SHOOTS = [ // (a clipped box has the smaller leaves: a centimetre and a half)
  { uv: [0.146, 0.50488, 0.35352, 0.99512], widthRatio: 0.4235, size: 1, share: 1 }, { uv: [0.62695, 0.50488, 0.87305, 0.99512], widthRatio: 0.502, size: 0.069 / SIZE, share: 1 },
  { uv: [0.16162, 0.00488, 0.33789, 0.49512], widthRatio: 0.3591, size: 0.092 / SIZE, share: 1 }, { uv: [0.62646, 0.00488, 0.87354, 0.49512], widthRatio: 0.5042, size: 0.075 / SIZE, share: 1 },
];

export const boxwood = {
  name: 'Common Box',
  latin: 'Buxus sempervirens',
  category: 'shrub',
  bark: 'flowering_dogwood_albedo.png', barkTint: 0xfff0d2, // corky, pale, cracked into small squares
  leaf: 'boxwood_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.15,
  plantSink: 0.02,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.2, lod2: 2.6, billboard: 5 },
  controls: [
    ...clipControls(),
    ...shrubControls({ forkGenerations: [2, 9], stems: [1, 16], stemSplay: [6, 50], armLength: [0.08, 0.5], sprayCount: [2, 16], spraySize: [0.06, 0.24] }),
  ],
  advancedControls: shrubAdvancedControls(),
  foliage: {
    transmit: [0.062, 0.119, 0.005], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    clustersPerBranch: 11, clusterSize: SIZE, clusterSizeVar: 0.18, clusterQuads: 1,
    alphaTest: 0.42, tint: 0xffffff,
    downAngle: 38, downAngleV: 26, droop: 4, droopV: 8, startFrac: 0.02, crowd: 0,
    parentSprays: 0.9, lengthScaled: 1, rotate: 137,
  },
  params: {
    clip: { form: 'ball', width: 0.95, height: 0.88, depth: 0.6, every: 0.054, shoot: 0.075, sprouts: 0.12 },
    trunks: 7,
    crownFill: true,
    plantVary: { size: 0.22, stems: 0.35, girth: 0.14, splay: 0.2 },
    stemVary: 0.25,
    trunkSplayDeg: 32,
    rootCrownRadius: 0.07,
    firstForkHeight: 0.16,
    armLength: 0.17,
    armFalloff: 0.95,
    forkGenerations: 8,
    branchiness: 0.8,
    forkSpread: 27,
    forkTriChance: 0.12,
    curlUp: 0.26,
    armBend: 8,
    gnarliness: 13,
    continuationKink: 13,
    forkRadiusKeep: 0.76,
    trunkRadius: 0.013,
    trunkFlare: 0.3,
    minRadius: 0.0012,
    branchRepel: 0.7,
    trunkSegRes: 3,
    segCurveRes: 2,
    radialSegs: 5,
    tileWorldSize: 0.15,
    windWeightScale: 0.12,   // stiff twigs: a box hardly stirs
  },
};
