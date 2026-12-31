// Northern red oak (Quercus rubra) — a big canopy tree of the woods of eastern North America, 20-28 m: a straight, stout
// trunk that runs on into the crown, and stout limbs that leave it all round, the low ones spreading, the upper ones
// climbing, into a rounded crown, almost as wide as the tree is tall where it stands free. Leaves 12-22 cm, seven to eleven
// lobes cut about half way to the midrib, each ending in bristles, dull green; they crowd toward the ends of the shoots and
// are held out all round them in loose bunches. Bark dark grey: long, smooth, dully shining flat ridges between shallow
// dark furrows ("ski tracks"). Textures cut from photographs of the real tree (scripts/texture/recipes/northern_red_oak_*.json).

import { shootControls } from './broadleaf-controls.js';

// The cards' pictures: branchlets of four to six of the shoots' ends with their bunches of leaves, at life size (northern_red_oak_shoots.json). The
// bunch itself is cut from a photograph, graded and lit by leaf_card_from_photo.py, grade_leaf.py and compose-leaf-atlas.mjs (into the git-ignored
// assets/leaves/sources/northern_red_oak_twigs_*): the leaves are dull, and only a little brighter where the light grazes them.
const SIZE = 0.89;
const SHOOTS = [
  [[0.00977, 0.50488, 0.49023, 0.99512], 0.9803, 0.871, 0.271], [[0.50488, 0.50488, 0.99512, 0.91992], 1.1818, 0.845, 0.299],
  [[0.02344, 0.00488, 0.47607, 0.49512], 0.9229, 0.924, 0.345], [[0.50488, 0.00488, 0.99512, 0.41943], 1.1826, 0.927, 0.306],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const northernRedOak = {
  name: 'Northern Red Oak',
  latin: 'Quercus rubra',
  bark: 'northern_red_oak_albedo.png',
  leaf: 'northern_red_oak_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.28,    // the bark tile covers 1.28 m of real bark at its true scale (bark_tile_from_photo.py)
  impostorSupersample: 2, // lobes finer than a bake texel: at twice the resolution they land as coverage
  controls: shootControls,
  foliage: {
    transmit: [0.313, 0.321, 0.035], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 0.9, clusterSizeVar: 0.25, clusterQuads: 2,
    // Every card is a branchlet, one plane each: they stand all round the shoot, half turned to the sky. No tint: the picture has the colour a
    // real red oak leaf reflects.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, fullness: 5, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0,
    startFrac: 0.1, crowd: 0.5, downAngle: 50, downAngleV: 18, droop: 14, droopV: 12, bend: 0,
    level: 0.3,
    lengthScaled: 1,       // branchlets in proportion to each shoot's length
    trunkClearRadius: 1.4, // the bole and the feet of the low limbs stand clear
  },
  params: {
    // One leader to the top, ending just above its last limb. The limbs climb past it: the tree stands about a quarter
    // higher than `scale`.
    scale: 20.3, scaleV: 1.6, levels: 4, ratio: 0.0215, ratioPower: 1.5 /* stout limbs, fine shoots */,
    baseSize: 0.22, shape: 2, flare: 0.22, foot: { height: 1.3, spread: 0.5, ribs: 0.85, roots: 8 },
    decurrentTrunk: true, decurrentTrunkExtension: 0.015,
    attractionUp: 0.12, attractionUpMinLevel: 2,
    //          trunk  L1 limb  L2 bough  L3 shoot
    length:    [1.0,   0.56,    0.36,     0.4],  lengthV: [0, 0.05, 0.05, 0.05],
    // Low limbs a little shorter and upper ones longer than a hemisphere's: the crown is round, widest at its middle, and
    // closes above in a dome instead of a point. Shoots are much of a length all over the tree.
    lengthAbsolute: [null, null, null, 1.05], lengthAbsoluteV: [0, 0, 0, 0.22],
    lengthMin: [0, 4.5, 1.1, 0.6], lengthMax: [null, null, 4.4, null],
    lengthScaleBase: [1, 0.82, 1.1, 1], lengthScaleTip: [1, 1.45, 0.55, 0.85],
    taper:     [0.85,  1.0,     1.0,      1.0],
    curveRes:  [26,    9,       3,        2],
    curve:     [3,     8,       -18,      -8],   // boughs and shoots turn up again at their ends
    curveBack: [0,     0,       0,        0],    curveV: [8, 28, 46, 34],
    zigzagAngle: [0,   3,       9,        8],    zigzagAngleV: [0, 3, 5, 5],
    downAngle: [0,     67,      54,       50],   downAngleV: [0, 8, 10, 12],
    downAngleProgress: [0, -38, -6, 0],          // low limbs spread, the upper ones climb
    rotate:    [0,     137.5,   145,      150],  rotateV: [0, 20, 30, 25],
    branches:  [0,     28,      12,       8],    radialSegments: [16, 7, 4, 3],
    // The inner third of a limb is bare, its foliage shaded out; the boughs stand closer toward its end.
    branchStart: [0, 0.22, 0.32, 0.18], branchEnd: [1, 0.97, 0.98, 0.98],
    branchDistPower: [1, 0.95, 0.8, 0.85], branchJitter: [0, 0.025, 0.02, 0.02],
    // A bough every 52 cm along a limb, a shoot every 29 cm along a bough: short ones carry few, long ones many.
    branchSpacing: [0, 0, 0.52, 0.29], branchMin: [0, 0, 3, 2],
  },
};
