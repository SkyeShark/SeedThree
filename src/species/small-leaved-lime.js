// Small-leaved lime (Tilia cordata) — a native of European woods and the classic avenue and village lime, 20-30 m:
// a dense, rounded-ovoid crown of many ascending limbs whose lower branches arch out and down; zigzag twigs carry
// their leaves in two flat ranks, so foliage hangs in layered sprays. Leaves small (3-8 cm), heart-shaped with an
// abruptly pointed tip, finely toothed, dark green above. Bark grey, split into a network of long flat ridges. Fruit
// small round nutlets hanging in a cyme beneath a pale, strap-shaped bract. Textures made from photographs of the
// real tree (scripts/texture/recipes/small_leaved_lime_*.json).

import { broadleafControls } from './broadleaf-controls.js';

export const smallLeavedLime = {
  name: 'Small-leaved Lime',
  latin: 'Tilia cordata',
  synonyms: ['Tilia parvifolia'],   // another name it is tagged under
  bark: 'small_leaved_lime_albedo.png',
  leaf: 'small_leaved_lime_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.18,  // the bark tile covers 1.18 m of real bark at its true scale (bark_tile_from_photo.py)
  // moss on the foot and among the burrs of its furrowed bark (tree.js barkLayersFor)
  barkLayers: { moss: 0.25, mossHeight: 1.0 },
  controls: broadleafControls,
  // Hand-built bracts (scripts/bake_tree_fruit.py small_leaved_lime): six nutlets under each pale bract.
  // Drawn at 2.5x: the LOD0 leaf cards are about four times a real leaf, so the fruit keeps near its real
  // proportion to the leaves (at true size it vanishes among them).
  fruit: { mesh: 'small_leaved_lime_bracts.glb', perBranch: 1, scale: 2.5, chance: 0.5, startFrac: 0.5, maxCount: 60, scaleVar: 0.15, tiltVar: 15 },
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.1, clusterSizeVar: 0.3, clusterQuads: 2,
    tint: 0xdfe8c8, leavesPerBranch: 18, size: 0.54, sizeVar: 0.18, downAngle: 62, bend: 0,
    whorlSize: 2, rotate: 0, rotateV: 45,   // two flat ranks along the twig: the layered lime spray
    trunkClearRadius: 0.8,
    lengthScaled: 1,   // leaves spaced evenly along every shoot: no pile on the short upper shoots
  },
  params: {
    scale: 17, scaleV: 3, levels: 3, ratio: 0.028, ratioPower: 1.3,
    baseSize: 0.12, shape: 2 /* hemispherical: a broad, rounded dome */, flare: 0.6, attractionUp: 0.25,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  L1 limb  L2 twig  L3
    length:    [1.0,  0.6,     0.22,    0.14], lengthV: [0.0, 0.12, 0.08, 0.06],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [12, 7, 4, 3],
    curve:     [3,    16,      22,      0],    curveBack: [0, -12, 0, 0], curveV: [8, 30, 40, 40],
    downAngle: [0,    64,      60,      58],   downAngleV: [0, 12, 14, 14],
    downAngleProgress: [0, -22, 0, 0],         // the upper limbs climb, the lower ones spread and arch
    rotate:    [0,    137,     137,     137],  rotateV: [0, 20, 20, 20],
    branches:  [0,    48,      30,      0],    radialSegments: [14, 8, 6, 4],
    // a twig every 40 cm along a limb, so a short upper limb carries a few, a long lower one many
    branchSpacing: [0, 0, 0.4, 0], branchMin: [0, 0, 2, 0],
  },
};
