// Small-leaved lime (Tilia cordata) — a native of European woods and the classic avenue and village lime, 20-30 m:
// a dense, rounded-ovoid crown of many ascending limbs whose lower branches arch out and down; zigzag twigs carry
// their leaves in two flat ranks, so foliage hangs in layered sprays. Leaves small (3-8 cm), heart-shaped with an
// abruptly pointed tip, finely toothed, dark green above. Bark grey, split into a network of long flat ridges. Fruit
// small round nutlets hanging in a cyme beneath a pale, strap-shaped bract. Leaves from photographs of the
// real tree, the bark from a measured trunk (scripts/texture/recipes/small_leaved_lime_*.json).

import { shootControls } from './broadleaf-controls.js';

// Four leafy shoots at their real size, 26 to 33 cm long with nine to thirteen heart-shaped leaves of 6 cm in two ranks,
// built from a photographed leaf (scripts/texture/compose_shoots.py, recipes/small_leaved_lime_shoots.json): [u0, v0, u1, v1] in the
// atlas, width / length, metres.
const SIZE = 0.7;
const SHOOTS = [
  [[0.06104, 0.50488, 0.43896, 0.99512], 0.7711, 0.753, 0.269], [[0.53564, 0.50488, 0.96436, 0.99512], 0.8743, 0.638, 0.267],
  [[0.00488, 0.00488, 0.49512, 0.46582], 1.0635, 0.672, 0.338], [[0.56641, 0.00488, 0.93359, 0.49512], 0.749, 0.725, 0.339],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const smallLeavedLime = {
  name: 'Small-leaved Lime',
  latin: 'Tilia cordata',
  synonyms: ['Tilia parvifolia'],   // another name it is tagged under
  bark: 'small_leaved_lime_albedo.png',
  leaf: 'small_leaved_lime_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1,  // the tile covers 1 m of a measured bark in this species' colour (bark_from_scan.py, recipes/small_leaved_lime_bark.json)
  // moss on the foot and among the burrs of its furrowed bark (tree.js barkLayersFor)
  barkLayers: { moss: 0.25, mossHeight: 1.0 },
  controls: shootControls,
  // Hand-built bracts (scripts/bake_tree_fruit.py small_leaved_lime): six nutlets under each pale bract.
  fruit: { mesh: 'small_leaved_lime_bracts.glb', perBranch: 1, scale: 1.15, chance: 0.5, startFrac: 0.5, maxCount: 200, scaleVar: 0.15, tiltVar: 15 },
  foliage: {
    transmit: [0.199, 0.297, 0.014], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.1, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each, half turned to the sky. No tint: the picture
    // has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, bend: 0,
    fullness: 6.8, startFrac: 0.06, downAngle: 54, downAngleV: 14, droop: 12, droopV: 10, level: 0.6,
    trunkClearRadius: 0.8,
    lengthScaled: 1,   // shoots spaced evenly along every twig: no pile on the short upper ones
  },
  params: {
    scale: 17, scaleV: 3, levels: 4, ratio: 0.028, ratioPower: 1.35,
    baseSize: 0.12, shape: 8, crown: [0.78, 0.99, 1, 0.9, 0.7, 0.28] /* its outline from foot to top, off photographs */, flare: 0.6, foot: { height: 0.8, spread: 0.5, ribs: 0.85, roots: 8 }, attractionUp: 0.3,
    // The trunk goes out between a third and more than half of the height into two to four steep, sinuous stems; six to eight limbs leave it below them, the low ones
    // long: they arch down and lift their ends.
    parting: { starts: [0.14, 0.23], ends: [0.32, 0.56], into: [2, 4], more: 1, share: [0.55, 1.7], again: [[0.18, 0.34], [0.46, 0.6], [0.7, 0.84]], angle: 48, angleV: 14, uneven: 0.45, keep: 0.86, clear: 2.2 },
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  limb     bough    twig
    length:    [1.0,  0.46,     0.2,     0.3], lengthV: [0.0, 0.05, 0.05, 0.06],
    lengthAbsolute: [null, null, null, 0.55], lengthAbsoluteV: [0, 0, 0, 0.12], lengthMin: [0, 0, 0.7, 0.28],
    lengthScaleBase: [1, 1, 1.6, 1], lengthScaleTip: [1, 1, 0.55, 1],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [16, 8, 4, 1], bendEvery: [null, 1.3, 0.75, null],
    curve:     [3,    38,      26,      -8],    curveBack: [0, -46, 0, 0],
    curveV:    [8,    36,      44,      40], wander: [0.25, 0.5, 0.45, 0], swing: [8, 0, 0, 0],
    downAngle: [0,    66,      58,      58],   downAngleV: [0, 9, 14, 14],
    downAngleProgress: [0, -50, 0, 0],
    rotate:    [0,    137,     137,     137],  rotateV: [0, 24, 22, 20],
    branches:  [0,    10,      18,      8],    radialSegments: [14, 8, 4, 3],
    // a bough every 48 cm along the limbs and a twig every 34 cm along a bough
    branchSpacing: [0, 0, 0.48, 0.34], branchMin: [0, 0, 2, 2], branchStart: [0, 0.2, 0.24, 0.2], branchEnd: [1, 0.97, 0.98, 0.98],
  },
};
