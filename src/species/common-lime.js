// Common lime (Tilia x europaea) — the hybrid of the small- and large-leaved limes, Europe's most planted avenue
// lime, 25-40 m: a tall, narrowly domed crown on a long trunk often ringed by burrs and sprouts, its limbs climbing
// steeply, the lower branches hanging. Leaves broad and heart-shaped (6-12 cm) with an oblique base and a short
// point, finely toothed, dull green. Bark grey, in a network of shallow fissures. Fruit downy nutlets, four or so to
// a cyme beneath a long pale bract. Leaf made from a photograph of the real tree
// (scripts/texture/recipes/common_lime_single.json); the bark tile is the small-leaved lime's, since the hybrid's
// grey, net-ridged bark is the same.

import { shootControls } from './broadleaf-controls.js';

// Four leafy shoots at their real size, 34 to 43 cm long with nine to thirteen heart-shaped leaves of 8 to 9 cm in two ranks,
// built from a photographed leaf (scripts/texture/compose_shoots.py, recipes/common_lime_shoots.json): [u0, v0, u1, v1] in the
// atlas, width / length, metres.
const SIZE = 0.77;
const SHOOTS = [
  [[0.00488, 0.50488, 0.49512, 0.99365], 1.003, 0.786, 0.371], [[0.50488, 0.50488, 0.99512, 0.95898], 1.0791, 0.731, 0.314],
  [[0.01904, 0.00488, 0.48096, 0.49512], 0.9422, 0.828, 0.36], [[0.52197, 0.00488, 0.97754, 0.49512], 0.9291, 0.73, 0.345],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const commonLime = {
  name: 'Common Lime',
  latin: 'Tilia × europaea',
  synonyms: ['Tilia × vulgaris', 'Tilia × intermedia', 'Tilia europaea'],   // other names it is tagged under
  bark: 'small_leaved_lime_albedo.png',
  leaf: 'common_lime_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1,  // the tile covers 1 m of a measured bark in this species' colour (bark_from_scan.py, recipes/small_leaved_lime_bark.json)
  controls: shootControls,
  // Hand-built bracts (scripts/bake_tree_fruit.py common_lime): four larger nutlets under a long bract.
  fruit: { mesh: 'common_lime_bracts.glb', perBranch: 1, scale: 1.15, chance: 0.5, startFrac: 0.5, maxCount: 180, scaleVar: 0.15, tiltVar: 15 },
  foliage: {
    transmit: [0.166, 0.235, 0.011], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.2, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each, half turned to the sky. No tint: the picture
    // has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, bend: 0,
    fullness: 5.5, startFrac: 0.06, downAngle: 54, downAngleV: 14, droop: 12, droopV: 10, level: 0.6,
    trunkClearRadius: 0.9,
    lengthScaled: 1,   // shoots spaced evenly along every twig: no pile on the short upper ones
  },
  params: {
    scale: 22, scaleV: 3, levels: 4, ratio: 0.026, ratioPower: 1.35,
    baseSize: 0.13, shape: 8, crown: [0.8, 1, 0.98, 0.9, 0.7, 0.28] /* its outline from foot to top, off photographs */, flare: 0.7, foot: { height: 0.9, spread: 0.5, ribs: 0.85, roots: 8 }, attractionUp: 0.35,
    // The trunk goes out between a third and six tenths of the height into two to four steep stems; six to eight limbs leave it below them, the low ones long and
    // nearly level: they arch down and lift their ends.
    parting: { starts: [0.15, 0.22], ends: [0.34, 0.6], into: [2, 4], more: 1, share: [0.55, 1.7], again: [[0.18, 0.34], [0.46, 0.6], [0.7, 0.84]], angle: 46, angleV: 14, uneven: 0.45, keep: 0.86, clear: 2.4 },
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  limb     bough    twig
    length:    [1.0,  0.45,    0.18,    0.3], lengthV: [0.0, 0.05, 0.05, 0.06],
    lengthAbsolute: [null, null, null, 0.7], lengthAbsoluteV: [0, 0, 0, 0.14], lengthMin: [0, 0, 0.96, 0.33],
    lengthScaleBase: [1, 1, 1.6, 1], lengthScaleTip: [1, 1, 0.55, 1],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [16, 8, 4, 1], bendEvery: [null, 1.5, 0.85, null],
    curve:     [3,    40,      26,      -8],    curveBack: [0, -48, 0, 0],
    curveV:    [8,    34,      44,      40], wander: [0.25, 0.5, 0.45, 0], swing: [8, 0, 0, 0],
    downAngle: [0,    68,      58,      58],   downAngleV: [0, 9, 14, 14],
    downAngleProgress: [0, -52, 0, 0],
    rotate:    [0,    137,     137,     137],  rotateV: [0, 24, 22, 20],
    branches:  [0,    10,      18,      8],    radialSegments: [14, 8, 4, 3],
    // a bough every 58 cm along the limbs and a twig every 48 cm along a bough
    branchSpacing: [0, 0, 0.58, 0.48], branchMin: [0, 0, 2, 2], branchStart: [0, 0.2, 0.24, 0.2], branchEnd: [1, 0.97, 0.98, 0.98],
  },
};
