// Norway maple (Acer platanoides) — Europe's most planted street and park tree. Open-grown it carries a BROAD,
// very DENSE, rounded crown, often wider than tall, on a short clear trunk that divides into a few strong
// ascending limbs; branching is opposite, like every maple. Leaves large (10-18 cm across), five-lobed, each lobe
// ending in a few long, sharp, bristle-free points; summer green, clear yellow in autumn. Bark grey-brown, finely and
// shallowly fissured into interlacing ridges. Leaves from photographs of the real tree, the
// bark from a measured trunk (scripts/texture/recipes/norway_maple_*.json).

import { shootControls } from './broadleaf-controls.js';

// Four leafy shoots at their real size, 31 to 36 cm long with eight to ten leaves of 9 to 10 cm on long stalks,
// built from a photographed leaf (scripts/texture/compose_shoots.py, recipes/norway_maple_shoots.json): [u0, v0, u1, v1] in the
// atlas, width / length, metres.
const SIZE = 0.89;
const SHOOTS = [
  [[0.00488, 0.50488, 0.49512, 0.94043], 1.1255, 0.871, 0.254], [[0.50586, 0.50488, 0.99414, 0.99512], 0.9963, 0.865, 0.328],
  [[0.00488, 0.00488, 0.49512, 0.46143], 1.0734, 0.886, 0.344], [[0.56641, 0.00488, 0.93311, 0.49512], 0.7484, 0.941, 0.369],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const norwayMaple = {
  name: 'Norway Maple',
  latin: 'Acer platanoides',
  bark: 'norway_maple_albedo.png',
  leaf: 'norway_maple_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.2,  // the tile covers 1.2 m of a measured bark in this species' colour (bark_from_scan.py, recipes/norway_maple_bark.json)
  // moss at the foot of its finely ridged, near-neutral bark (tree.js barkLayersFor)
  barkLayers: { moss: 0.25, mossHeight: 1.0 },
  controls: shootControls,
  // Hand-built samara clusters (scripts/bake_tree_fruit.py norway_maple): three pairs on one stalk, summer green,
  // hanging from the outer twigs as they do from June to autumn.
  fruit: { mesh: 'norway_maple_samaras.glb', perBranch: 1, scale: 1.15, chance: 0.5, startFrac: 0.55, maxCount: 244, scaleVar: 0.15, tiltVar: 18 },
  foliage: {
    transmit: [0.162, 0.247, 0.021], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 2, clusterSize: 1.25, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each, half turned to the sky. No tint: the picture
    // has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, bend: 0,
    fullness: 5.9, startFrac: 0.08, crowd: 0.3, downAngle: 48, downAngleV: 14, droop: 10, droopV: 10,
    whorlSize: 2, rotate: 90, rotateV: 12,   // opposite, decussate
    trunkClearRadius: 0.9,
    lengthScaled: 1,   // shoots spaced evenly along every twig: no pile on the short upper ones
  },
  params: {
    scale: 15, scaleV: 2.5, levels: 4, ratio: 0.033, ratioPower: 1.3,
    baseSize: 0.1, shape: 8, crown: [0.8, 1, 0.98, 0.88, 0.66, 0.24] /* its outline from foot to top, off photographs */, flare: 0.6, foot: { height: 0.8, spread: 0.45, ribs: 0.85, roots: 7 }, attractionUp: 0.35,
    // The short trunk goes out at a fifth of the height, nearly in one place, into three to five slender, steep stems over a few spreading limbs; all of them
    // part twice more, early and narrowly: a sheaf that carries a round, close crown.
    parting: { starts: [0.1, 0.15], ends: [0.17, 0.26], into: [3, 5], more: 1, share: [0.5, 1.8], again: [[0.14, 0.3], [0.44, 0.6]], angle: 50, angleV: 12, uneven: 0.3, keep: 0.86, clear: 2 },
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  limb     bough    twig
    length:    [1.0,  0.47,    0.25,    0.3], lengthV: [0.0, 0.04, 0.05, 0.06],
    lengthAbsolute: [null, null, null, 0.55], lengthAbsoluteV: [0, 0, 0, 0.12], lengthMin: [0, 0, 0.78, 0.3],
    lengthScaleBase: [1, 1, 1.5, 1], lengthScaleTip: [1, 1, 0.55, 1],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [16, 8, 3, 1], bendEvery: [null, 1.3, 0.8, null],
    curve:     [4,    20,      12,      -8],    curveBack: [0, -22, 0, 0],
    curveV:    [10,   30,      40,      40], wander: [0.25, 0.4, 0.3, 0], swing: [8, 0, 0, 0],
    downAngle: [0,    68,      52,      56],   downAngleV: [0, 8, 14, 14],
    downAngleProgress: [0, -52, 0, 0],
    rotate:    [0,    137,     90,      90],   rotateV: [0, 24, 8, 8],
    whorlSize: [1,    1,       2,       2],    // boughs and twigs in opposite pairs, decussate, as in every maple
    branches:  [0,    10,      18,      8],    radialSegments: [14, 8, 4, 3],
    // a pair of boughs every 92 cm along the limbs and of twigs every 80 cm along a bough
    branchSpacing: [0, 0, 0.46, 0.4], branchMin: [0, 0, 2, 2], branchStart: [0, 0.2, 0.22, 0.2], branchEnd: [1, 0.97, 0.98, 0.98],
  },
};
