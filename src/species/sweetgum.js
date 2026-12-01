// Sweetgum (Liquidambar styraciflua) — Maryland fields/edges; young pyramidal
// crown maturing to a rounded oval, single trunk, corky ridged bark, star leaves.

import { broadleafControls } from './broadleaf-controls.js';

export const sweetgum = {
  name: 'Sweetgum',
  latin: 'Liquidambar styraciflua',
  bark: 'sweetgum_albedo.png',
  leaf: 'sweetgum_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.4,
  controls: broadleafControls,
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.25, clusterSizeVar: 0.3, clusterQuads: 2,
    tint: 0xcfe4ac, leavesPerBranch: 24, size: 0.55, downAngle: 55, bend: 0, // star leaves crowded along every shoot: a dense crown
    trunkClearRadius: 0.75, // no leaves intersecting the trunk column
    lengthScaled: 1,   // leaves spaced evenly along every shoot: the short upper shoots carry fewer, no pile at the top
  },
  // Real sweetgum (Liquidambar): EXCURRENT — one straight central leader that does NOT
  // fork (baseSplits 0), PYRAMIDAL to oval when open-grown (shape 0), about two thirds
  // as wide as tall, the crown reaching low down the trunk. Its limbs are many and
  // slender for the tree: the low ones spread near level and droop a touch at the ends,
  // the upper ones climb in narrow crotches. The foliage fills the crown evenly.
  params: {
    scale: 16, scaleV: 2, levels: 3, ratio: 0.025, ratioPower: 1.3,
    baseSize: 0.15 /* the crown starts about a sixth of the way up */, shape: 0 /* conical → pyramidal crown */, flare: 0.4,
    attractionUp: 0.3, // leafy shoots turn up toward the light
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  L1     L2(twig) L3
    length:    [1.0,  0.37,  0.3,    0.14], lengthV: [0.0, 0.1, 0.08, 0.06], // leafy branchlets fill the spaces between the limbs
    taper:     [1.0,  1.0,   1.0,    1.0],  curveRes: [12, 6, 4, 3],
    curve:     [3,    12,    8,      0],    curveBack: [0, 0, 0, 0], curveV: [8, 24, 32, 32], // fairly straight, gently gnarled
    downAngle: [0,    68,    62,     66],   downAngleV: [0, 10, 14, 14],
    downAngleProgress: [0, -28, 0, 0],      // low limbs spread near level, the upper ones climb
    rotate:    [0,    137,   137,    137],  rotateV: [0, 20, 20, 20],
    branches:  [0,    40,    22,     0],    radialSegments: [12, 8, 6, 4],
    // a branchlet every 30 cm along a limb, so a short upper limb carries a few, a long lower one many
    branchSpacing: [0, 0, 0.3, 0], branchMin: [0, 0, 2, 0],
    branchJitter: [0, 0.03, 0, 0],   // limbs leave the trunk at uneven heights, not on a regular ladder
  },
};
