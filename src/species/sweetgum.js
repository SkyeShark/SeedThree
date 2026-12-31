// Sweetgum (Liquidambar styraciflua) — Maryland fields/edges; young pyramidal
// crown maturing to a rounded oval, single trunk, corky ridged bark, star leaves.

import { shootControls } from './broadleaf-controls.js';

// Four branchlets at their real size, 59 to 73 cm long, of three to five shoots with eight to eleven star leaves each, built from three leaves of the real tree
// (scripts/texture/recipes/sweetgum_single_*.json; compose_shoots.py, recipes/sweetgum_twigs.json, sweetgum_shoots.json): [u0, v0, u1, v1] in the atlas, width / length, metres, the leaf's share.
const SIZE = 0.64;
const SHOOTS = [
  [[0.00488, 0.50488, 0.49512, 0.84961], 1.4212, 0.59, 0.27], [[0.50781, 0.50488, 0.99219, 0.99512], 0.9879, 0.725, 0.325],
  [[0.00488, 0.00488, 0.49512, 0.38379], 1.2936, 0.593, 0.371], [[0.50488, 0.00488, 0.99512, 0.4248], 1.1678, 0.661, 0.331],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const sweetgum = {
  name: 'Sweetgum',
  latin: 'Liquidambar styraciflua',
  bark: 'sweetgum_albedo.png',
  leaf: 'sweetgum_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1,  // the tile covers 1 m of a measured bark in this species' colour (bark_from_scan.py, recipes/sweetgum_bark.json)
  barkLayers: { cell: 1.8 }, // its long ridges run on: the break-up's default cell would cut them across every few hand's breadths
  controls: shootControls,
  foliage: {
    transmit: [0.237, 0.325, 0.019], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.25, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a branchlet with its star leaves at life size, crowded toward the twig's end, one plane each.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, fullness: 5.2, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, startFrac: 0.08, crowd: 0.5,
    downAngle: 50, downAngleV: 16, droop: 12, droopV: 10, bend: 0, level: 0.3,
    trunkClearRadius: 0.75, // no leaves intersecting the trunk column
    lengthScaled: 1,   // leaves spaced evenly along every shoot: the short upper shoots carry fewer, no pile at the top
  },
  // Real sweetgum (Liquidambar): EXCURRENT — one straight central leader that does NOT
  // fork (baseSplits 0), PYRAMIDAL to oval when open-grown (shape 0), about two thirds
  // as wide as tall, the crown reaching low down the trunk. Its limbs are many and
  // slender for the tree: the low ones spread near level and droop a touch at the ends,
  // the upper ones climb in narrow crotches. The foliage fills the crown evenly.
  params: {
    scale: 16, scaleV: 2, levels: 4, ratio: 0.025, ratioPower: 1.3,
    baseSize: 0.15 /* the crown starts about a sixth of the way up */, shape: 0 /* conical → pyramidal crown */, flare: 0.4, foot: { height: 0.7, spread: 0.42, ribs: 0.85, roots: 8 },
    attractionUp: 0.3, // leafy shoots turn up toward the light
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  limb   bough    twig
    length:    [1.0,  0.37,  0.3,    0.3], lengthV: [0.0, 0.1, 0.08, 0.06], // leafy branchlets fill the spaces between the limbs
    lengthAbsolute: [null, null, null, 0.5], lengthAbsoluteV: [0, 0, 0, 0.12], lengthMin: [0, 0, 0.6, 0.3],
    taper:     [1.0,  1.0,   1.0,    1.0],  curveRes: [16, 7, 3, 2],
    curve:     [3,    12,    8,      -8],    curveBack: [0, 0, 0, 0], curveV: [8, 24, 32, 32], swing: [4, 0, 0, 0], // fairly straight, gently gnarled
    downAngle: [0,    68,    62,     66],   downAngleV: [0, 10, 14, 14],
    downAngleProgress: [0, -28, 0, 0],      // low limbs spread near level, the upper ones climb
    rotate:    [0,    137,   137,    137],  rotateV: [0, 20, 20, 20],
    branches:  [0,    40,    16,     8],    radialSegments: [14, 7, 4, 3],
    // a bough every 36 cm along a limb and a twig every 20 cm along a bough, so a short upper limb carries a few, a long lower one many
    branchSpacing: [0, 0, 0.36, 0.2], branchMin: [0, 0, 2, 2], branchEnd: [1, 0.97, 0.98, 0.98],
    branchJitter: [0, 0.03, 0, 0],   // limbs leave the trunk at uneven heights, not on a regular ladder
  },
};
