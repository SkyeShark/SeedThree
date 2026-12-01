// Tulip poplar (Liriodendron tulipifera) — the tall straight Maryland forest
// giant; one straight trunk running up through a dense, narrow, egg-shaped crown.

import { broadleafControls } from './broadleaf-controls.js';

export const tulipPoplar = {
  name: 'Tulip Poplar',
  latin: 'Liriodendron tulipifera',
  bark: 'tulip_poplar_albedo.png',
  leaf: 'tulip_poplar_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.7,
  controls: broadleafControls,
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.2, clusterSizeVar: 0.3, clusterQuads: 2,
    tint: 0xcfe8b4, leavesPerBranch: 20, size: 0.68, downAngle: 58, bend: 0, // big leaves held out on long stalks: a dense crown
    trunkClearRadius: 2.0, // the low inner crown is shaded bare: no leaves hugging the bole (height-tapered, the top keeps its leaves)
    lengthScaled: 1,   // leaves spaced evenly along every shoot: the short upper shoots carry fewer, no pile at the top
  },
  // Real tulip poplar (Liriodendron): VERY tall, straight EXCURRENT trunk running up
  // through the crown, self-pruned to a long clear bole. Open-grown it carries a DENSE,
  // narrow egg-shaped crown about half as wide as the tree is tall, widest a third of the way up;
  // its limbs are small for the tree, the lower ones spreading level, the upper climbing.
  params: {
    scale: 26, scaleV: 2.5, levels: 3, ratio: 0.024, ratioPower: 1.35,
    baseSize: 0.22 /* open-grown, the crown starts about a quarter of the way up */, shape: 7 /* tend flame: longest limbs low in the crown, an egg */, flare: 0.4,
    attractionUp: 0.4 /* leafy shoots spread to the light, tips turned up */,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  L1     L2(twig) L3
    length:    [1.0,  0.28,  0.24,   0.13], lengthV: [0.0, 0.05, 0.07, 0.06], // limbs of an even length under the strong leader; long leafy sprays
    taper:     [1.0,  1.0,   1.0,    1.0],  curveRes: [12, 6, 4, 3],
    curve:     [4,    16,    10,     0],    curveBack: [0, 0, 0, 0], curveV: [8, 34, 38, 38],
    downAngle: [0,    70,    55,     52],   downAngleV: [0, 12, 14, 14],
    downAngleProgress: [0, -32, 0, 0],      // low limbs spread near level, the upper ones climb steeply
    rotate:    [0,    140,   140,    140],  rotateV: [0, 20, 20, 20],
    branches:  [0,    44,    20,     0],    radialSegments: [14, 8, 6, 4],
    branchStart: [0, 0.22, 0.2, 0],   // the inner part of each limb bare (shaded out): the leaves make an outer shell
    // a twig every 38 cm along a limb's leafy part, so a short upper limb carries a few, a long lower one many
    branchSpacing: [0, 0, 0.38, 0], branchMin: [0, 0, 2, 0],
  },
};
