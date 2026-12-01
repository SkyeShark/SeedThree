// Horse chestnut (Aesculus hippocastanum) — the conker tree of European parks and avenues, 20-30 m: a massive trunk
// under a tall, broad, rounded dome; the limbs climb, the lower branches sweep down and turn up again at their tips.
// Branching and leaves opposite. Leaves very large and palmate: five to seven obovate, toothed leaflets fanned from
// the top of a long stalk, crowded toward the shoot tips. Bark grey-brown, breaking into scaly plates that flake on
// old trunks. Fruit a spiny green husk round one or two conkers. Textures made from photographs of the real tree
// (scripts/texture/recipes/horse_chestnut_*.json).

import { broadleafControls } from './broadleaf-controls.js';

export const horseChestnut = {
  name: 'Horse Chestnut',
  latin: 'Aesculus hippocastanum',
  bark: 'horse_chestnut_albedo.png',
  leaf: 'horse_chestnut_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.18,  // the bark tile covers 1.18 m of real bark at its true scale (bark_tile_from_photo.py)
  controls: broadleafControls,
  // Hand-built husks (scripts/bake_tree_fruit.py horse_chestnut): two spiny husks from the old flower candle.
  // Drawn at 2.5x, in proportion to the LOD0 leaf cards (about 2.5x a real leaf).
  fruit: { mesh: 'horse_chestnut_husks.glb', perBranch: 1, scale: 2.5, chance: 0.5, startFrac: 0.7, maxCount: 50, scaleVar: 0.15, tiltVar: 12 },
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.6, clusterSizeVar: 0.3, clusterQuads: 2,
    tint: 0xdfe8c8, leavesPerBranch: 16, size: 1.1, sizeVar: 0.15, downAngle: 60, bend: 0,
    startFrac: 0.45,   // the big leaves crowd toward the shoot tips
    whorlSize: 2, rotate: 90, rotateV: 8,   // opposite, decussate leaves
    trunkClearRadius: 1.0,
    lengthScaled: 1,   // leaves spaced evenly along every shoot: no pile on the short upper shoots
  },
  params: {
    scale: 20, scaleV: 3, levels: 3, ratio: 0.036, ratioPower: 1.3,
    baseSize: 0.13, shape: 1 /* spherical: a tall rounded dome */, flare: 0.7, attractionUp: 0.35,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  L1 limb  L2 twig  L3
    length:    [1.0,  0.62,    0.24,    0.14], lengthV: [0.0, 0.12, 0.08, 0.06],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [12, 8, 4, 3],
    curve:     [3,    -16,     14,      0],    curveBack: [0, 34, 0, 0],   // limbs bow down, then turn up at the tips
    curveV:    [8,    30,      40,      40],
    downAngle: [0,    62,      55,      58],   downAngleV: [0, 12, 14, 14],
    downAngleProgress: [0, -24, 0, 0],         // the upper limbs climb
    rotate:    [0,    137,     90,      90],   rotateV: [0, 20, 8, 8],
    whorlSize: [1,    1,       2,       1],    // twigs in opposite pairs, decussate
    branches:  [0,    40,      22,      0],    radialSegments: [14, 8, 6, 4],
    // a twig pair every 80 cm along a limb (stout shoots), fewer on the short upper limbs
    branchSpacing: [0, 0, 0.4, 0], branchMin: [0, 0, 2, 0],
  },
};
