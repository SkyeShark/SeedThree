// Sycamore maple (Acer pseudoplatanus) — Europe's great maple, 20-35 m: a stout trunk under a broad, high-domed,
// very dense crown whose big limbs ascend before they spread; twigs and leaves in opposite pairs, each pair at right
// angles to the last. Leaves large (10-20 cm), five-lobed with coarse rounded teeth, dark green and leathery above.
// Bark grey and smooth at first, flaking in small plates over pinkish-brown on old trunks. Keys hang in racemes, the
// two wings of a pair in a V. Textures made from photographs of the real tree
// (scripts/texture/recipes/sycamore_maple_*.json).

import { broadleafControls } from './broadleaf-controls.js';

export const sycamoreMaple = {
  name: 'Sycamore Maple',
  latin: 'Acer pseudoplatanus',
  bark: 'sycamore_maple_albedo.png',
  leaf: 'sycamore_maple_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.18,  // the bark tile covers 1.18 m of real bark at its true scale (bark_tile_from_photo.py)
  // moss low on the flaking plates: base-rich bark, one of the good epiphyte trees of Britain and Ireland (JNCC 1996)
  // (tree.js barkLayersFor)
  barkLayers: { moss: 0.3, mossHeight: 1.3 },
  controls: broadleafControls,
  // Hand-built key racemes (scripts/bake_tree_fruit.py sycamore_maple): five pairs, flushed pink-red in summer.
  // Drawn at 2.5x: the LOD0 leaf cards are about four times a real leaf, so the fruit keeps near its real
  // proportion to the leaves (at true size it vanishes among them).
  fruit: { mesh: 'sycamore_maple_samaras.glb', perBranch: 1, scale: 2.5, chance: 0.5, startFrac: 0.6, maxCount: 40, scaleVar: 0.15, tiltVar: 15 },
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.3, clusterSizeVar: 0.3, clusterQuads: 2,
    tint: 0xd8e4c4, leavesPerBranch: 21, size: 0.66, sizeVar: 0.18, downAngle: 55, bend: 0,
    whorlSize: 2, rotate: 90, rotateV: 6,   // opposite, decussate leaves
    trunkClearRadius: 1.0,
    lengthScaled: 1,   // leaves spaced evenly along every shoot: no pile on the short upper shoots
  },
  params: {
    scale: 19, scaleV: 3, levels: 3, ratio: 0.03, ratioPower: 1.3,
    baseSize: 0.12, shape: 2 /* hemispherical: a broad dome */, flare: 0.6, attractionUp: 0.42,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  L1 limb  L2 twig  L3
    length:    [1.0,  0.56,    0.2,     0.14], lengthV: [0.0, 0.12, 0.08, 0.06],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [12, 7, 4, 3],
    curve:     [4,    14,      10,      0],    curveBack: [0, -8, 0, 0], curveV: [10, 30, 40, 40],
    downAngle: [0,    52,      55,      58],   downAngleV: [0, 12, 14, 14],
    downAngleProgress: [0, -16, 0, 0],         // the limbs ascend more the higher they leave the trunk
    rotate:    [0,    137,     90,      90],   rotateV: [0, 20, 8, 8],
    whorlSize: [1,    1,       2,       1],    // twigs in opposite pairs, decussate
    branches:  [0,    40,      28,      0],    radialSegments: [14, 8, 6, 4],
    // a twig pair every 84 cm along a limb, so a short upper limb carries a few, a long lower one many
    branchSpacing: [0, 0, 0.42, 0], branchMin: [0, 0, 2, 0],
  },
};
