// Silver maple (Acer saccharinum), the big tree of river banks and wet meadows in eastern North America, 18-28 m, growing fast. The trunk is short and
// divides low into a few steep leaders; the crown is wide, loose and rounded, its outer twigs hanging and turning up again at their ends. Leaves 8-16 cm,
// on long stalks, in opposite pairs, cut deep into five narrow, toothed lobes, bright green above and silvery white beneath, which flashes in the wind.
// Old bark grey, in long narrow plates, many loose at one or both ends. Leaves from photographs of the real tree, the
// bark from a measured trunk (scripts/texture/recipes/silver_maple_*.json).

import { shootControls } from './broadleaf-controls.js';

// The cards' four pictures: branchlets with their leaves at life size: [u0, v0, u1, v1] in the atlas, width / length, metres, the leaf's share of the card.
const SIZE = 1.04;
const SHOOTS = [
  [[0.02686, 0.50488, 0.47314, 0.99512], 0.9106, 1.026, 0.199], [[0.54834, 0.50488, 0.95117, 0.99512], 0.8215, 1.003, 0.266],
  [[0.00488, 0.00488, 0.49512, 0.48633], 1.0185, 1.053, 0.244], [[0.59863, 0.00488, 0.90137, 0.49512], 0.6176, 1.088, 0.266],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const silverMaple = {
  name: 'Silver Maple',
  latin: 'Acer saccharinum',
  bark: 'silver_maple_albedo.png',
  leaf: 'silver_maple_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.25,  // the tile covers 1.25 m of a measured bark in this species' colour (bark_from_scan.py, recipes/silver_maple_bark.json)
  controls: shootControls,
  foliage: {
    transmit: [0.175, 0.266, 0.052], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.4, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a branchlet, one plane each, in opposite pairs, half turned to the sky. No tint: the picture has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, fullness: 4.6, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, bend: 0,
    underside: 2.1,    // silvery white beneath
    startFrac: 0.08, crowd: 0.3, downAngle: 48, downAngleV: 14, droop: 16, droopV: 12,
    whorlSize: 2, rotate: 90, rotateV: 12,   // opposite, decussate
    trunkClearRadius: 1.2,
    lengthScaled: 1,   // branchlets spaced evenly along every twig
  },
  params: {
    scale: 21, scaleV: 2.5, levels: 4, ratio: 0.031, ratioPower: 1.28,
    baseSize: 0.17, shape: 8, crown: [0.74, 0.98, 1, 0.92, 0.72, 0.34] /* its outline from foot to top, off photographs: broad and round */, flare: 0.8, foot: { height: 1, spread: 0.5, ribs: 0.85, roots: 8 }, attractionUp: 0.3,
    baseSplits: 0, baseSplitAngle: 0,
    // the short trunk divides into three steep leaders, which carry the limbs
    trunkForkHeight: 0.16, trunkForkCount: 3, trunkForkAngle: 23, trunkForkAngleV: 5, trunkForkRadiusKeep: 0.66, trunkForkBaseTaper: 0.12, trunkForkFlareScale: 0.92,
    //          trunk  limb   bough   twig
    length:    [1.0,  0.42,  0.27,   0.3], lengthV: [0.0, 0.04, 0.08, 0.06],
    lengthAbsolute: [null, null, null, 0.75], lengthAbsoluteV: [0, 0, 0, 0.16], lengthMin: [0, 0, 1.1, 0.4],
    taper:     [1.0,  1.0,   1.0,    1.0],  curveRes: [14, 8, 4, 2],
    curve:     [4,    18,    34,     -8],    curveBack: [-10, -12, -46, 0], curveV: [10, 30, 34, 38],   // boughs hang over, then their ends turn up
    downAngle: [0,    70,    56,     56],   downAngleV: [0, 12, 14, 14],
    downAngleProgress: [0, -34, 0, 0],
    rotate:    [0,    137,   90,     90],   rotateV: [0, 22, 10, 10],
    whorlSize: [1,    1,     2,      2],    // boughs and twigs in opposite pairs, as in every maple
    branches:  [0,    42,    18,     8],    radialSegments: [14, 9, 4, 3],
    branchSpacing: [0, 0, 0.6, 0.4], branchMin: [0, 0, 2, 2], branchStart: [0, 0.1, 0.14, 0.12], branchEnd: [1, 0.96, 0.98, 0.98],
    branchJitter: [0, 0.03, 0.02, 0],
  },
};
