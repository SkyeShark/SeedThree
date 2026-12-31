// Sycamore maple (Acer pseudoplatanus) — Europe's great maple, 20-35 m: a stout trunk under a broad, high-domed,
// very dense crown whose big limbs ascend before they spread; twigs and leaves in opposite pairs, each pair at right
// angles to the last. Leaves large (10-20 cm), five-lobed with coarse rounded teeth, dark green and leathery above.
// Bark grey and smooth at first, flaking in small plates over pinkish-brown on old trunks. Keys hang in racemes, the
// two wings of a pair in a V. Leaves from photographs of the real tree, the
// bark from a measured trunk (scripts/texture/recipes/sycamore_maple_*.json).

import { shootControls } from './broadleaf-controls.js';

// Four leafy shoots at their real size, 35 to 42 cm long with eight to ten leaves of 13 cm on long stalks,
// built from a photographed leaf (scripts/texture/compose_shoots.py, recipes/sycamore_maple_shoots.json): [u0, v0, u1, v1] in the
// atlas, width / length, metres.
const SIZE = 1.02;
const SHOOTS = [
  [[0.01025, 0.50488, 0.48926, 0.99512], 0.9769, 1.005, 0.224], [[0.53174, 0.50488, 0.96826, 0.99512], 0.89, 0.977, 0.302],
  [[0.01514, 0.00488, 0.48486, 0.49512], 0.9583, 1.026, 0.332], [[0.56689, 0.00488, 0.93262, 0.49512], 0.7458, 1.053, 0.323],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const sycamoreMaple = {
  name: 'Sycamore Maple',
  latin: 'Acer pseudoplatanus',
  bark: 'sycamore_maple_albedo.png',
  leaf: 'sycamore_maple_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.4,  // the tile covers 1.4 m of a measured bark in this species' colour (bark_from_scan.py, recipes/sycamore_maple_bark.json)
  // moss low on the flaking plates: base-rich bark, one of the good epiphyte trees of Britain and Ireland (JNCC 1996)
  // (tree.js barkLayersFor)
  barkLayers: { moss: 0.3, mossHeight: 1.3 },
  controls: shootControls,
  // Hand-built key racemes (scripts/bake_tree_fruit.py sycamore_maple): five pairs, flushed pink-red in summer.
  fruit: { mesh: 'sycamore_maple_samaras.glb', perBranch: 1, scale: 1.15, chance: 0.5, startFrac: 0.6, maxCount: 120, scaleVar: 0.15, tiltVar: 15 },
  foliage: {
    transmit: [0.216, 0.284, 0.022], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.3, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each, half turned to the sky. No tint: the picture
    // has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, bend: 0,
    fullness: 5, startFrac: 0.08, crowd: 0.3, downAngle: 48, downAngleV: 14, droop: 10, droopV: 10,
    whorlSize: 2, rotate: 90, rotateV: 12,   // opposite, decussate
    trunkClearRadius: 1.0,
    lengthScaled: 1,   // shoots spaced evenly along every twig: no pile on the short upper ones
  },
  params: {
    scale: 19, scaleV: 3, levels: 4, ratio: 0.03, ratioPower: 1.3,
    baseSize: 0.12, shape: 8, crown: [0.8, 1, 0.93, 0.83, 0.62, 0.18] /* its outline from foot to top, off photographs */, flare: 0.6, foot: { height: 0.9, spread: 0.45, ribs: 0.85, roots: 7 }, attractionUp: 0.42,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  limb     bough    twig
    length:    [1.0,  0.42,    0.2,     0.3], lengthV: [0.0, 0.03, 0.08, 0.06],
    lengthAbsolute: [null, null, null, 0.6], lengthAbsoluteV: [0, 0, 0, 0.14], lengthMin: [0, 0, 0.9, 0.33],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [16, 7, 3, 2],
    curve:     [4,    14,      10,      -8],    curveBack: [0, -8, 0, 0], curveV: [10, 30, 40, 40],
    downAngle: [0,    80,      55,      58],   downAngleV: [0, 12, 14, 14],
    downAngleProgress: [0, -44, 0, 0],         // the limbs ascend more the higher they leave the trunk
    rotate:    [0,    137,     90,      90],   rotateV: [0, 20, 8, 8],
    whorlSize: [1,    1,       2,       2],    // boughs and twigs in opposite pairs, decussate
    branches:  [0,    40,      18,      8],    radialSegments: [14, 8, 4, 3],
    // a pair of boughs every metre along a limb and of twigs every 60 cm along a bough, so that a short
    // upper limb carries a few, a long lower one many
    branchSpacing: [0, 0, 0.52, 0.3], branchMin: [0, 0, 2, 2], branchStart: [0, null, 0.14, 0.12], branchEnd: [1, 0.97, 0.98, 0.98],
  },
};
