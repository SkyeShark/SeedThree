// Horse chestnut (Aesculus hippocastanum) — the conker tree of European parks and avenues, 20-30 m: a massive trunk
// under a tall, broad, rounded dome; the limbs climb, the lower branches sweep down and turn up again at their tips.
// Branching and leaves opposite. Leaves very large and palmate: five to seven obovate, toothed leaflets fanned from
// the top of a long stalk, crowded toward the shoot tips. Bark grey-brown, breaking into scaly plates that flake on
// old trunks. Fruit a spiny green husk round one or two conkers. Textures made from photographs of the real tree
// (scripts/texture/recipes/horse_chestnut_*.json).

import { shootControls } from './broadleaf-controls.js';

// Four leafy shoots at their real size, 52 to 56 cm long with six to eight leaves of five to seven leaflets, 30 cm with the stalk,
// built from a photographed leaf (scripts/texture/compose_shoots.py, recipes/horse_chestnut_shoots.json): [u0, v0, u1, v1] in the
// atlas, width / length, metres.
const SIZE = 1.11;
const SHOOTS = [
  [[0.00488, 0.50488, 0.49512, 0.93555], 1.1389, 1.083, 0.231], [[0.52539, 0.50488, 0.97412, 0.99512], 0.9156, 1.1, 0.255],
  [[0.00488, 0.00488, 0.49512, 0.47412], 1.045, 1.201, 0.287], [[0.51758, 0.00488, 0.98193, 0.49512], 0.9476, 1.038, 0.315],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const horseChestnut = {
  name: 'Horse Chestnut',
  latin: 'Aesculus hippocastanum',
  bark: 'horse_chestnut_albedo.png',
  leaf: 'horse_chestnut_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.18,  // the bark tile covers 1.18 m of real bark at its true scale (bark_tile_from_photo.py)
  controls: shootControls,
  // Hand-built husks (scripts/bake_tree_fruit.py horse_chestnut): two spiny husks from the old flower candle.
  fruit: { mesh: 'horse_chestnut_husks.glb', perBranch: 1, scale: 1.15, chance: 0.5, startFrac: 0.7, maxCount: 150, scaleVar: 0.15, tiltVar: 12 },
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.6, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each, half turned to the sky. No tint: the picture
    // has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, bend: 0,
    fullness: 5, startFrac: 0.2, crowd: 0.5, downAngle: 50, downAngleV: 16, droop: 14, droopV: 10,
    whorlSize: 2, rotate: 90, rotateV: 12,   // opposite, decussate
    trunkClearRadius: 1.0,
    lengthScaled: 1,   // shoots spaced evenly along every twig: no pile on the short upper ones
  },
  params: {
    scale: 20, scaleV: 3, levels: 4, ratio: 0.036, ratioPower: 1.3,
    baseSize: 0.13, shape: 8, crown: [0.72, 0.98, 1, 0.9, 0.64, 0.18] /* its outline from foot to top, off photographs */, flare: 0.7, attractionUp: 0.35,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  limb     bough    twig
    length:    [1.0,  0.45,    0.24,    0.3], lengthV: [0.0, 0.03, 0.08, 0.06],
    lengthAbsolute: [null, null, null, 0.7], lengthAbsoluteV: [0, 0, 0, 0.16], lengthMin: [0, 0, 1.08, 0.39],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [16, 8, 3, 2],
    curve:     [3,    -16,     14,      -8],    curveBack: [0, 34, 0, 0],   // limbs bow down, then turn up at the tips
    curveV:    [8,    30,      40,      40],
    downAngle: [0,    86,      55,      58],   downAngleV: [0, 12, 14, 14],
    downAngleProgress: [0, -48, 0, 0],         // the upper limbs climb
    rotate:    [0,    137,     90,      90],   rotateV: [0, 20, 8, 8],
    whorlSize: [1,    1,       2,       2],    // boughs and twigs in opposite pairs, decussate
    branches:  [0,    40,      18,      8],    radialSegments: [14, 8, 4, 3],
    // a pair of boughs every 1.1 m along a limb and of stout twigs every 72 cm along a bough, so that a short
    // upper limb carries a few, a long lower one many
    branchSpacing: [0, 0, 0.55, 0.36], branchMin: [0, 0, 2, 2], branchStart: [0, null, 0.14, 0.12], branchEnd: [1, 0.97, 0.98, 0.98],
  },
};
