// American sycamore (Platanus occidentalis) — an immense bottomland hardwood
// with a broad, coarse, irregular crown, a massive low-forking trunk, and a few
// heavy spreading limbs ending in stout zigzag twigs. Its exfoliating cream,
// gray, tan, and olive "camouflage" bark and huge lobed leaves are diagnostic.
// Sources: USDA Forest Service FEIS/Silvics; NC State Extension; Virginia Tech.

import { shootControls } from './broadleaf-controls.js';

// Four branchlets at their real size, 90 cm to a metre long, of five to seven shoots with six to eight leaves of 13 to 20 cm each, built from three leaves of the
// real tree (recipes/american_sycamore_single_*.json; scripts/texture/compose_shoots.py, recipes/american_sycamore_twigs.json, american_sycamore_shoots.json):
// [u0, v0, u1, v1] in the atlas, width / length, metres, the leaf's share.
const SIZE = 0.96;
const SHOOTS = [
  [[0.00488, 0.50488, 0.49512, 0.97949], 1.0329, 0.964, 0.383], [[0.50488, 0.50488, 0.99512, 0.95166], 1.0978, 0.915, 0.346],
  [[0.01953, 0.00488, 0.48047, 0.49512], 0.9404, 1.028, 0.401], [[0.52588, 0.00488, 0.97412, 0.49512], 0.9144, 0.91, 0.403],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const americanSycamore = {
  name: 'American Sycamore',
  latin: 'Platanus occidentalis',
  bark: 'american_sycamore_albedo.png',
  leaf: 'american_sycamore_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.7, // metres of real bark the tile covers
  barkLayers: { young: 0.9, youngBelow: [0.006, 0.02], youngColor: [0.16, 0.115, 0.075] }, // (the boughs stay as pale as they are: only the twigs are brown)
  controls: shootControls,
  // (the finest twigs are wood like the rest, one thin straight piece each: for a while they were left out, and the leaves hung in the air beside the boughs)
  crossedLod2Cards: false,
  foliage: {
    transmit: [0.231, 0.302, 0.038], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.6, clusterSizeVar: 0.32, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, fullness: 5.2, size: SIZE, sizeVar: 0.2, quads: 1,
    taper: 0, startFrac: 0.06, downAngle: 52, downAngleV: 16, droop: 14, droopV: 10, bend: 0, level: 0.25,
    trunkClearRadius: 0.70,
    lengthScaled: 1,   // leaves spaced evenly along every shoot: a shorter shoot carries fewer, never a tuft
  },
  // In the open a massive, short trunk that goes out, a few metres up, into a fan of great limbs, the last two or three of them steep and nearly its equals. They
  // run in long sweeps and part unevenly, again and again; what they carry is crooked down to the twigs, for it makes no end buds: each year's shoot starts from a
  // side one. A broad crown of great, separate masses, the pale wood showing between them.
  params: {
    scale: 28, scaleV: 3, levels: 4, ratio: 0.032, ratioPower: 1.3,
    baseSize: 0.07, shape: 8, crown: [0.72, 1, 0.94, 0.84, 0.64, 0.26] /* its outline from foot to top, off photographs */, flare: 1.0, foot: { height: 1.6, spread: 0.45, ribs: 0.85, roots: 9 }, attractionUp: 0.18,
    parting: { starts: [0.12, 0.19], ends: [0.2, 0.32], into: [2, 3], more: 1, share: [0.4, 1.9], again: [[0.18, 0.34], [0.46, 0.6], [0.7, 0.82]], angle: 58, angleV: 16, uneven: 0.55, keep: 0.88, clear: 4 },
    baseSplits: 0, baseSplitAngle: 18,
    //          trunk  L1     L2     L3(twig)
    length:    [1.0,  0.47,  0.17,  0.2], lengthV: [0.0, 0.05, 0.05, 0.10],
    lengthAbsolute: [null, null, null, 1.2], lengthAbsoluteV: [0, 0, 0, 0.2], lengthMin: [0, 0, 1.5, 0.65],
    lengthScaleBase: [1, 1, 1.5, 1], lengthScaleTip: [1, 1, 0.75, 1],
    taper:     [1.0,  1.0,   1.0,    1.0],  curveRes: [14, 9, 5, 1], bendEvery: [null, 2.1, 0.8, null],
    curve:     [3,    22,    12,     4],    curveBack: [0, -18, -18, 0], curveV: [10, 40, 48, 48], wander: [0.35, 0.5, 0.62, 0], swing: [9, 0, 0, 0],
    downAngle: [0,    68,    62,     56],   downAngleV: [0, 9, 16, 20],
    downAngleProgress: [0, -52, 0, 0],
    rotate:    [0,    146,   137,    140],  rotateV: [0, 24, 34, 30],
    branches:  [0,    7,     16,     12],   radialSegments: [16, 10, 4, 3],
    branchStart: [0, 0.08, 0.16, 0.26], branchEnd: [1, 0.97, 0.985, 0.98],
    branchSpacing: [0, 0, 0.85, 0.4], branchMin: [0, 0, 2, 2],
  },
};
