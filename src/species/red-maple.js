// Red maple (Acer rubrum) — one of the commonest trees of eastern North America: a dense, egg-shaped to round crown of slender limbs on a short trunk, twigs and
// leaves in opposite pairs, the leaves on long red stalks. See docs/morphology.md. Three leaves of the real tree (scripts/texture/recipes/red_maple_single_*.json).

import { shootControls } from './broadleaf-controls.js';

// Four branchlets at their real size, 82 to 87 cm long, of five to seven shoots, each with four or five pairs of leaves of 8 to 9 cm, built from the photographed
// leaves (scripts/texture/compose_shoots.py, recipes/red_maple_twigs.json, red_maple_shoots.json): [u0, v0, u1, v1] in the atlas, width / length, metres, the leaf's share.
const SIZE = 0.84;
const SHOOTS = [
  [[0.04541, 0.50488, 0.45459, 0.99512], 0.8343, 0.838, 0.22], [[0.56152, 0.50488, 0.93799, 0.99512], 0.7681, 0.82, 0.297],
  [[0.0166, 0.00488, 0.48291, 0.49512], 0.9514, 0.857, 0.282], [[0.60156, 0.00488, 0.89844, 0.49512], 0.6058, 0.87, 0.329],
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
    transmit: [0.181, 0.257, 0.038], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.2, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each, in opposite pairs, half turned to the sky.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, fullness: 5.4, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, startFrac: 0.08, crowd: 0.3,
    downAngle: 48, downAngleV: 14, droop: 10, droopV: 10, bend: 0,
    whorlSize: 2, rotate: 90, rotateV: 12,   // opposite, decussate
    trunkClearRadius: 0.85, // no leaves piling against the lower trunk
    lengthScaled: 1,   // leaves spaced evenly along every shoot: the short upper shoots carry fewer, no pile at the top
  },
  // In the open its trunk is short: low down it gives off slender, level limbs, and at a third of its height it goes out into a few steep, slender leaders that
  // part again at narrow angles; every bough and twig, in opposite pairs, turns up. The crown is egg-shaped to round, dense, and keeps its low limbs.
  params: {
    scale: 15, scaleV: 2, levels: 4, ratio: 0.0215, ratioPower: 1.4,
    baseSize: 0.12, shape: 8, crown: [0.78, 1, 0.96, 0.86, 0.63, 0.22] /* its outline from foot to top, off photographs */, flare: 0.45, foot: { height: 0.7, spread: 0.5, ribs: 0.88, roots: 8 }, attractionUp: 0.5,
    parting: { starts: [0.13, 0.2], ends: [0.27, 0.4], into: [3, 5], more: 1, share: [0.45, 1.9], again: [[0.14, 0.3], [0.44, 0.6]], angle: 58, angleV: 12, uneven: 0.3, keep: 0.86, clear: 2.2 },
    baseSplits: 0, baseSplitAngle: 14,
    //          trunk  limb   bough    twig
    length:    [1.0,  0.42,  0.25,   0.3], lengthV: [0.0, 0.05, 0.05, 0.06],
    lengthAbsolute: [null, null, null, 0.5], lengthAbsoluteV: [0, 0, 0, 0.12], lengthMin: [0, 0, 0.7, 0.3],
    lengthScaleBase: [1, 1, 1.5, 1], lengthScaleTip: [1, 1, 0.7, 1],
    taper:     [1.0,  1.0,   1.0,    1.0],  curveRes: [16, 7, 3, 1], bendEvery: [null, 1.3, 0.8, null],
    curve:     [4,    24,    8,      -8],    curveBack: [0, -34, -14, 0], curveV: [8, 30, 40, 40], wander: [0.25, 0.4, 0.3, 0], swing: [9, 0, 0, 0],
    downAngle: [0,    68,    56,     52],   downAngleV: [0, 8, 10, 12],
    downAngleProgress: [0, -54, 0, 0],
    rotate:    [0,    138,   90,     90],   rotateV: [0, 22, 8, 8],
    whorlSize: [1,    1,     2,      2],    // boughs and twigs in opposite pairs, as in every maple
    branches:  [0,    10,    16,     8],    radialSegments: [14, 8, 4, 3],
    branchStart: [0, 0.14, 0.26, 0.3], branchEnd: [1, 0.97, 0.985, 0.98],
    branchSpacing: [0, 0, 0.46, 0.52], branchMin: [0, 0, 2, 2],
    branchJitter: [0, 0, 0.02, 0],
  },
};
