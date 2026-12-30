// Sassafras (Sassafras albidum) — a slender tree of wood edges, old fields and clearings of eastern North America, 9-18 m,
// often in groups that spring from one root. A crooked but upright trunk runs up through the crown; stout, wavy limbs leave
// it in loose tiers, rise at first and then run out level, bare within, their outer ends branched into short shoots that
// turn up. The leaves gather toward the ends of those shoots and droop all round them, so each limb carries one flat, cloudy
// layer of foliage, with the light coming through between the tiers. Three shapes of leaf stand on the same twig, 8-16 cm
// long, entire: an oval, a mitten with one thumb and one with three lobes. Bark thick, reddish brown, deeply furrowed
// between flat ridges broken into blocks. Textures cut from photographs of the real tree
// (scripts/texture/recipes/sassafras_*.json).

import { broadleafControls } from './broadleaf-controls.js';

// The leaf atlas (compose-leaf-atlas.mjs output, three.js UV, v up): the three shapes side by side, each with its stalk,
// all at one scale.
const ATLAS = {
  oval: [0.00781, 0.00781, 0.23438, 0.70117],     // aspect 0.3268
  mitten: [0.25, 0.00781, 0.59766, 0.64941],      // aspect 0.5419
  trident: [0.61328, 0.00781, 0.99219, 0.62891],  // aspect 0.6101
};
const mirrored = ([u0, v0, u1, v1]) => [u1, v0, u0, v1]; // a mitten for the other hand

const LEAF_SIZE = 0.175; // m, stalk included: a blade 14 cm long
// The other two shapes beside the ovals, on every shoot. (The far meshes keep half of an accent's `chance`; at 2 every
// leaf stays.)
const beside = (uv, widthRatio, perBranch, more) => ({
  uv, widthRatio, perBranch, chance: 1.3, size: LEAF_SIZE, sizeVar: 0.25, quads: 1,
  startFrac: 0.6, downAngle: 58, downAngleV: 18, droop: 50, droopV: 16, enabled: true, ...more,
});

export const sassafras = {
  name: 'Sassafras',
  latin: 'Sassafras albidum',
  bark: 'sassafras_albedo.png',
  leaf: 'sassafras_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.18,  // the bark tile covers 1.18 m of real bark at its true scale (bark_tile_from_photo.py)
  controls: broadleafControls,
  crossedLod2Cards: false,
  impostorSupersample: 2,
  impostorMinGain: 1,
  foliage: {
    mode: 'leaves', clustersPerBranch: 4, clusterSize: 0.3, clusterSizeVar: 0.2, clusterQuads: 1,
    leafUV: ATLAS.oval,
    mergeExportPiles: true, // GLB export: the three shapes write one leaves primitive (export-glb.js)
    // No tint: the picture has the colour a real sassafras leaf reflects.
    tint: 0xffffff, leavesPerBranch: 9, size: LEAF_SIZE, sizeVar: 0.25, widthRatio: 0.38, quads: 1, taper: 0,
    startFrac: 0.58, downAngle: 60, downAngleV: 16, droop: 50, droopV: 16, bend: 0,
    whorlSize: 2, rotate: 95, rotateV: 25,
    level: 0.5,
    lengthScaled: 1,         // leaves in proportion to each shoot's length
    trunkClearRadius: 0.5,
    accents: [
      beside(ATLAS.trident, 0.61, 2.9),
      beside(ATLAS.mitten, 0.542, 1.6, { startFrac: 0.7 }),
      beside(mirrored(ATLAS.mitten), 0.542, 1.5, { startFrac: 0.92, downAngle: 34, droop: 44 }),
    ],
  },
  params: {
    scale: 11, scaleV: 0.8, levels: 4, ratio: 0.012, ratioPower: 1.05,
    baseSize: 0.26, shape: 7, flare: 0.35,
    decurrentTrunk: true, decurrentTrunkExtension: 0.015,
    baseSplitAngle: 9,
    attractionUp: 1.7, attractionUpMinLevel: 1,
    forceDir: { x: 0, y: -1, z: 0 }, forceStrength: 0.128, forceMinLevel: 1, forceLevelScale: [0, 0.316, 1, 1.86],
    //          trunk  L1 limb  L2 bough  L3 shoot
    length:    [1.0,   0.29,    0.5,      0.3],  lengthV: [0, 0.055, 0.1, 0.05],
    lengthAbsolute: [null, null, null, 0.25], lengthAbsoluteV: [0, 0, 0, 0.08],
    lengthMin: [0, 0.8, 0.35, 0.14], lengthMax: [null, null, 1.6, null],
    lengthScaleBase: [1, 1.0, 1.2, 1], lengthScaleTip: [1, 1.2, 0.5, 1],
    taper:     [1.0,   0.9,     1.0,      1.0],
    curveRes:  [24,    9,       4,        2],
    curve:     [0,     22,      0,        0],
    curveBack: [0,     -26,     0,        0],    curveV: [85, 45, 50, 20],
    twist:     [0.7,   0,       0,        0],
    zigzagAngle: [3,   7,       9,        0],    zigzagAngleV: [3, 4, 6, 0],
    downAngle: [0,     60,      54,       46],   downAngleV: [0, 8, 10, 12],
    downAngleProgress: [0, -32, -28, -32],
    rotate:    [0,     78,      170,      150],  rotateV: [0, 25, 25, 30],
    whorlSize: [1,     2,       1,        1],
    branches:  [0,     42,      12,       8],    radialSegments: [14, 7, 3, 3],
    branchStart: [0, 0.27, 0.28, 0.25], branchEnd: [1, 1, 1, 1],
    branchDistPower: [1, 0.95, 0.8, 0.7], branchJitter: [0, 0.022, 0.02, 0.02],
    branchSpacing: [0, 0, 0.24, 0.15], branchMin: [0, 0, 3, 2],
  },
};
