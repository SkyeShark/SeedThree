// Northern red oak (Quercus rubra) — a big canopy tree of the woods of eastern North America, 20-28 m: a straight, stout
// trunk that goes up into the crown and there out into a few strong limbs, the lower ones spreading, the upper ones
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
    transmit: [0.205, 0.301, 0.03], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.25 /* (few twigs, many leaves on each: smaller ones left the far level see-through) */, clusterSizeVar: 0.25, clusterQuads: 2,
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
    // The trunk goes up into the crown and out there into some strong limbs that climb at half a right angle, straighter than a white oak's; below them
    // it gives off a few that spread. Each limb parts again and again; the shoots turn up at their ends.
    scale: 23, scaleV: 1.8, levels: 4, ratio: 0.022, ratioPower: 1.45,
    baseSize: 0.15, shape: 8, crown: [0.74, 0.95, 1, 0.94, 0.76, 0.36] /* its outline from foot to top, off photographs: round */, flare: 0.22, foot: { height: 1.3, spread: 0.5, ribs: 0.85, roots: 8 },
    attractionUp: 0.12, attractionUpMinLevel: 2,
    parting: { starts: [0.18, 0.27], ends: [0.38, 0.52], into: [2, 3], more: 1, share: [0.8, 1.6], again: [[0.2, 0.36], [0.46, 0.6], [0.7, 0.84]], angle: 50, angleV: 12, uneven: 0.4, keep: 0.86, clear: 3 },
    //          trunk  L1 limb  L2 bough  L3 shoot
    length:    [1.0,   0.42,    0.19,     0.4],  lengthV: [0, 0.05, 0.04, 0.05],
    lengthAbsolute: [null, null, null, 0.95], lengthAbsoluteV: [0, 0, 0, 0.2],
    lengthMin: [0, 0.05, 1.1, 0.6],
    lengthScaleBase: [1, 1, 1.6, 1], lengthScaleTip: [1, 1, 0.6, 1],
    taper:     [1.0,   1.0,     1.0,      1.0],
    curveRes:  [26,    9,       3,        1],    bendEvery: [null, 1.7, 0.85, null],
    curve:     [3,     20,      -10,      -8],
    curveBack: [0,     -20,     0,        0],    curveV: [8, 30, 46, 34], wander: [0.3, 0.45, 0.55, 0], swing: [6, 0, 0, 0],
    downAngle: [0,     70,      54,       50],   downAngleV: [0, 8, 12, 12],
    downAngleProgress: [0, -52, 0, 0],
    rotate:    [0,     137.5,   145,      150],  rotateV: [0, 20, 30, 25],
    branches:  [0,     8,       12,       8],    radialSegments: [16, 9, 4, 3],
    branchStart: [0, 0.22, 0.32, 0.3], branchEnd: [1, 0.97, 0.985, 0.98],
    branchSpacing: [0, 0, 0.62, 0.42], branchMin: [0, 0, 2, 2],
  },
};
