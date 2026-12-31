// Tulip poplar (Liriodendron tulipifera) — the tall straight Maryland forest
// giant; one straight trunk running up through a dense, narrow, egg-shaped crown.

import { shootControls } from './broadleaf-controls.js';

// Four branchlets at their real size, 64 to 78 cm long, of three to five shoots with seven to ten leaves each on long stalks, built from three leaves of the real tree
// (scripts/texture/recipes/tulip_poplar_single_*.json; compose_shoots.py, recipes/tulip_poplar_twigs.json, tulip_poplar_shoots.json): [u0, v0, u1, v1] in the atlas, width / length, metres, the leaf's share.
const SIZE = 0.69;
const SHOOTS = [
  [[0.00488, 0.50488, 0.49512, 0.83203], 1.4976, 0.657, 0.272], [[0.50928, 0.50488, 0.99023, 0.99512], 0.9815, 0.781, 0.368],
  [[0.00488, 0.00488, 0.49512, 0.3667], 1.3546, 0.635, 0.388], [[0.50488, 0.00488, 0.99512, 0.40332], 1.2304, 0.708, 0.323],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const tulipPoplar = {
  name: 'Tulip Poplar',
  latin: 'Liriodendron tulipifera',
  bark: 'tulip_poplar_albedo.png',
  leaf: 'tulip_poplar_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1,  // the tile covers 1 m of a measured bark in this species' colour (bark_from_scan.py, recipes/tulip_poplar_bark.json)
  barkLayers: { cell: 1.8 }, // its long ridges run on: the break-up's default cell would cut them across every few hand's breadths
  controls: shootControls,
  foliage: {
    transmit: [0.224, 0.289, 0.015], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.2, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a branchlet with its leaves at life size, held out on their long stalks, one plane each.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, fullness: 4.7, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, startFrac: 0.1, crowd: 0.4,
    downAngle: 52, downAngleV: 16, droop: 14, droopV: 10, bend: 0, level: 0.3,
    trunkClearRadius: 2.0, // the low inner crown is shaded bare: no leaves hugging the bole (height-tapered, the top keeps its leaves)
    lengthScaled: 1,   // leaves spaced evenly along every shoot: the short upper shoots carry fewer, no pile at the top
  },
  // Real tulip poplar (Liriodendron): VERY tall, straight EXCURRENT trunk running up
  // through the crown, self-pruned to a long clear bole. Open-grown it carries a DENSE,
  // narrow egg-shaped crown about half as wide as the tree is tall, widest a third of the way up;
  // its limbs are small for the tree, the lower ones spreading level, the upper climbing.
  params: {
    scale: 26, scaleV: 2.5, levels: 4, ratio: 0.024, ratioPower: 1.35,
    baseSize: 0.22 /* open-grown, the crown starts about a quarter of the way up */, shape: 8, crown: [0.68, 0.96, 1, 0.84, 0.64, 0.2] /* its outline from foot to top, off photographs */, flare: 0.4, foot: { height: 1.1, spread: 0.5, ribs: 0.85, roots: 9 },
    attractionUp: 0.4 /* leafy shoots spread to the light, tips turned up */,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  limb   bough    twig
    length:    [1.0,  0.27,  0.26,   0.3], lengthV: [0.0, 0.025, 0.07, 0.06], // limbs of an even length under the strong leader; long leafy sprays
    lengthAbsolute: [null, null, null, 0.6], lengthAbsoluteV: [0, 0, 0, 0.14], lengthMin: [0, 0, 0.8, 0.35],
    taper:     [1.0,  1.0,   1.0,    1.0],  curveRes: [18, 7, 3, 2],
    curve:     [4,    16,    10,     -8],    curveBack: [0, 0, 0, 0], curveV: [8, 34, 38, 38], swing: [3, 0, 0, 0],
    downAngle: [0,    80,    55,     52],   downAngleV: [0, 12, 14, 14],
    downAngleProgress: [0, -42, 0, 0],      // low limbs spread near level, the upper ones climb steeply
    rotate:    [0,    140,   140,    140],  rotateV: [0, 20, 20, 20],
    branches:  [0,    44,    16,     8],    radialSegments: [14, 7, 4, 3],
    branchStart: [0, 0.22, 0.2, 0.12], branchEnd: [1, 0.97, 0.98, 0.98],   // the inner part of each limb bare (shaded out): the leaves make an outer shell
    // a bough every 44 cm along a limb's leafy part and a twig every 26 cm along a bough, so a short upper limb carries a few, a long lower one many
    branchSpacing: [0, 0, 0.44, 0.26], branchMin: [0, 0, 2, 2],
  },
};
