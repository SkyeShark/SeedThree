// Red maple (Acer rubrum) — one of the commonest trees of eastern North America; upright oval
// crown, single trunk, moderately dense upswept branches. See docs/morphology.md.

import { shootControls } from './broadleaf-controls.js';

// Four leafy shoots at their real size, 28 to 34 cm long: three or four pairs of leaves of 8 to 10 cm on long red stalks, built from a photographed leaf
// (scripts/texture/compose_shoots.py, recipes/red_maple_shoots.json): [u0, v0, u1, v1] in the atlas, width / length, metres.
const SIZE = 0.84;
const SHOOTS = [
  [[0.03857, 0.50488, 0.46094, 0.99512], 0.8617, 0.829, 0.207], [[0.55029, 0.50488, 0.94971, 0.99512], 0.8146, 0.813, 0.295],
  [[0.01758, 0.00488, 0.48242, 0.49512], 0.9487, 0.857, 0.272], [[0.59814, 0.00488, 0.90186, 0.49512], 0.6193, 0.87, 0.32],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const redMaple = {
  name: 'Red Maple',
  latin: 'Acer rubrum',
  bark: 'red_maple_albedo.png',
  leaf: 'red_maple_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.2,  // the tile covers 1.2 m of a measured bark in this species' colour (bark_from_scan.py, recipes/red_maple_bark.json)
  controls: shootControls,
  foliage: {
    transmit: [0.255, 0.265, 0.043], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.2, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each, in opposite pairs, half turned to the sky.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, fullness: 5, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, startFrac: 0.08, crowd: 0.3,
    downAngle: 48, downAngleV: 14, droop: 10, droopV: 10, bend: 0,
    whorlSize: 2, rotate: 90, rotateV: 12,   // opposite, decussate
    trunkClearRadius: 0.85, // no leaves piling against the lower trunk
    lengthScaled: 1,   // leaves spaced evenly along every shoot: the short upper shoots carry fewer, no pile at the top
  },
  // Real red maple (Acer rubrum): a fairly straight single trunk carrying a dense
  // ROUNDED-OVAL crown of ASCENDING branches (maples sweep up); twigs and leaves in opposite pairs.
  params: {
    scale: 15, scaleV: 2, levels: 4, ratio: 0.025 /* a slender trunk for the crown it carries */, ratioPower: 1.3,
    baseSize: 0.14, shape: 8, crown: [0.78, 1, 0.96, 0.86, 0.63, 0.18] /* its outline from foot to top, off photographs: an oval that keeps its low limbs */, flare: 0.45, foot: { height: 0.7, spread: 0.5, ribs: 0.88, roots: 8 }, attractionUp: 0.5,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  limb   bough    twig
    length:    [1.0,  0.38,  0.24,   0.3], lengthV: [0.0, 0.03, 0.08, 0.06], // slender leafy branchlets fill the spaces between the limbs
    lengthAbsolute: [null, null, null, 0.5], lengthAbsoluteV: [0, 0, 0, 0.12], lengthMin: [0, 0, 0.6, 0.3],
    taper:     [1.0,  1.0,   1.0,    1.0],  curveRes: [16, 7, 3, 2],
    curve:     [4,    10,    10,     -8],    curveBack: [0, -16, 0, 0], curveV: [8, 30, 40, 40], // limbs arch out, then their ends turn up
    downAngle: [0,    78,    55,     58],   downAngleV: [0, 12, 14, 14],
    downAngleProgress: [0, -40, 0, 0],      // low limbs spread wide, the upper ones climb in narrow V-crotches
    rotate:    [0,    137,   90,     90],   rotateV: [0, 20, 8, 8],
    whorlSize: [1,    1,     2,      2],    // twigs in opposite pairs, decussate, as in every maple
    branches:  [0,    38,    16,     8],    radialSegments: [14, 7, 4, 3],
    // a pair of boughs every 1.1 m along a limb, of twigs every 44 cm along a bough, gathering toward its outer end: the leaves make an outer shell, and a
    // short upper limb carries a few pairs, a long lower one many
    branchStart: [0, 0.14, 0.08, 0.1], branchDistPower: [1, 1, 0.85, 1],
    branchSpacing: [0, 0, 0.55, 0.22], branchMin: [0, 0, 2, 2], branchEnd: [1, 0.97, 0.98, 0.98],
    branchJitter: [0, 0.03, 0.02, 0],   // limbs leave the trunk at uneven heights, not on a regular ladder
  },
};
