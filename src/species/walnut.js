// Walnut (Juglans regia), the common or Persian walnut — 15-25 m: a broad, rounded, spreading crown on a short
// trunk that divides low into a few big, twisting limbs; stout shoots. Leaves pinnate, 20-40 cm, five to nine
// large, smooth-edged leaflets, the terminal one biggest, aromatic. Bark silvery grey, smooth when young, later
// split by deep vertical fissures. Fruit the green husk round the nut, one to three at a shoot's tip. The leaf
// is composed from one photographed leaflet of the real tree, the bark cut from a measured trunk (scripts/texture/recipes/walnut_*.json).

import { shootControls } from './broadleaf-controls.js';

// Four leafy shoots at their real size, 48 to 53 cm long with six to eight feathered leaves of 30 cm,
// built from a photographed leaf (scripts/texture/compose_shoots.py, recipes/walnut_shoots.json): [u0, v0, u1, v1] in the
// atlas, width / length, metres.
const SIZE = 0.5;
const SHOOTS = [
  [[0.00488, 0.50488, 0.49512, 0.89502], 1.2558, 0.5, 0.206], [[0.50488, 0.50488, 0.99512, 0.81738], 1.5682, 0.53, 0.239],
  [[0.00488, 0.00488, 0.49512, 0.39404], 1.259, 0.487, 0.309], [[0.50488, 0.00488, 0.99512, 0.34473], 1.4431, 0.482, 0.282],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const walnut = {
  name: 'Walnut',
  latin: 'Juglans regia',
  bark: 'walnut_albedo.png',
  leaf: 'walnut_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.25,  // the tile covers 1.25 m of a measured bark in this species' colour (bark_from_scan.py, recipes/walnut_bark.json)
  controls: shootControls,
  // Hand-built husks (scripts/bake_tree_fruit.py walnut): two at a shoot tip.
  fruit: { mesh: 'walnut_husks.glb', perBranch: 1, scale: 1.15, chance: 0.45, startFrac: 0.75, maxCount: 162, scaleVar: 0.15, tiltVar: 12 },
  foliage: {
    transmit: [0.144, 0.206, 0.031], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 2, clusterSize: 1.28, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each, half turned to the sky. No tint: the picture
    // has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, bend: 0,
    fullness: 6.4, startFrac: 0.2, crowd: 0.6, downAngle: 48, downAngleV: 16, droop: 14, droopV: 10,
    trunkClearRadius: 1.0,
    lengthScaled: 1,   // shoots spaced evenly along every twig: no pile on the short upper ones
  },
  params: {
    youth: { flowers: 0.22 }, // (nuts from ten years on: core/grow-up.js)
    scale: 16.5, scaleV: 2.5, levels: 4, ratio: 0.036, ratioPower: 1.45,
    baseSize: 0.13, shape: 8, crown: [0.8, 0.98, 1, 0.92, 0.74, 0.34] /* its outline from foot to top, off photographs: low, broad and rounded */, flare: 0.7, foot: { height: 0.8, spread: 0.4, ribs: 0.8, roots: 8 }, attractionUp: 0.4,
    // The short trunk goes out at a third of the height into two or three big, twisting limbs; four to six more leave it below them, the lowest nearly level.
    parting: { starts: [0.15, 0.23], ends: [0.28, 0.42], into: [2, 3], more: 1, again: [[0.2, 0.36], [0.46, 0.6], [0.7, 0.84]], angle: 54, angleV: 14, uneven: 0.45, keep: 0.86, clear: 2.2 },
    baseSplits: 0, baseSplitAngle: 16,
    //          trunk  limb     bough    twig
    length:    [1.0,  0.63,    0.18,    0.3], lengthV: [0.0, 0.07, 0.05, 0.06],
    lengthAbsolute: [null, null, null, 0.75], lengthAbsoluteV: [0, 0, 0, 0.16], lengthMin: [0, 0, 1.2, 0.41],
    lengthScaleBase: [1, 1, 1.6, 1], lengthScaleTip: [1, 1, 0.55, 1],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [16, 8, 4, 1], bendEvery: [null, 1.3, 0.8, null],
    curve:     [5,    26,      18,      -8],    curveBack: [0, -28, 0, 0],
    curveV:    [12,   42,      50,      40], wander: [0.25, 0.6, 0.5, 0], swing: [9, 0, 0, 0],
    downAngle: [0,    66,      55,      58],   downAngleV: [0, 9, 16, 14],
    downAngleProgress: [0, -50, 0, 0],
    rotate:    [0,    140,     140,     140],  rotateV: [0, 26, 28, 25],
    branches:  [0,    8,       16,      8],    radialSegments: [14, 8, 4, 3],
    // a bough every 62 cm along the limbs and a stout twig every 37 cm along a bough
    branchSpacing: [0, 0, 0.62, 0.37], branchMin: [0, 0, 2, 2], branchStart: [0, 0.22, 0.28, 0.24], branchEnd: [1, 0.97, 0.985, 0.98],
  },
};
