// Red maple (Acer rubrum) — common Maryland/Camp Ramblewood tree; upright oval
// crown, single trunk, moderately dense upswept branches. See docs/morphology.md.

import { broadleafControls } from './broadleaf-controls.js';

export const redMaple = {
  name: 'Red Maple',
  latin: 'Acer rubrum',
  bark: 'red_maple_albedo.png',
  leaf: 'red_maple_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.3,
  controls: broadleafControls,
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.2, clusterSizeVar: 0.3, clusterQuads: 2,
    tint: 0xdce4b4, leavesPerBranch: 24, size: 0.46, sizeVar: 0.2, downAngle: 50, bend: 0, // small leaves (5-10 cm), many of them
    whorlSize: 2, rotate: 90, rotateV: 6,   // opposite, decussate leaves
    trunkClearRadius: 0.85, // no leaves piling against the lower trunk
    lengthScaled: 1,   // leaves spaced evenly along every shoot: the short upper shoots carry fewer, no pile at the top
  },
  // Real red maple (Acer rubrum): a fairly straight single trunk carrying a dense
  // ROUNDED-OVAL crown of ASCENDING branches (maples sweep up); twigs and leaves in opposite pairs.
  params: {
    scale: 15, scaleV: 2, levels: 3, ratio: 0.025 /* a slender trunk for the crown it carries */, ratioPower: 1.3,
    baseSize: 0.14, shape: 7 /* tend flame: limbs longest a third of the way up, an oval crown that keeps its low limbs */, flare: 0.45, attractionUp: 0.5,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  L1     L2(twig) L3
    length:    [1.0,  0.56,  0.24,   0.14], lengthV: [0.0, 0.1, 0.08, 0.06], // slender leafy branchlets fill the spaces between the limbs
    taper:     [1.0,  1.0,   1.0,    1.0],  curveRes: [12, 6, 4, 3],
    curve:     [4,    10,    10,     0],    curveBack: [0, -16, 0, 0], curveV: [8, 30, 40, 40], // limbs arch out, then their ends turn up
    downAngle: [0,    66,    55,     58],   downAngleV: [0, 12, 14, 14],
    downAngleProgress: [0, -26, 0, 0],      // low limbs spread wide, the upper ones climb in narrow V-crotches
    rotate:    [0,    137,   90,     90],   rotateV: [0, 20, 8, 8],
    whorlSize: [1,    1,     2,      1],    // twigs in opposite pairs, decussate, as in every maple
    branches:  [0,    38,    20,     0],    radialSegments: [12, 8, 6, 4],
    // a twig pair every metre along a limb, gathering toward its outer end: the leaves make an outer shell, and a
    // short upper limb carries a few pairs, a long lower one many
    branchStart: [0, 0.14, 0.08, 0.1], branchDistPower: [1, 1, 0.85, 1],
    branchSpacing: [0, 0, 0.5, 0], branchMin: [0, 0, 2, 0],
    branchJitter: [0, 0.03, 0.02, 0],   // limbs leave the trunk at uneven heights, not on a regular ladder
  },
};
