// Horse chestnut (Aesculus hippocastanum) — the conker tree of European parks and avenues, 20-30 m: a massive trunk
// under a tall, broad, rounded dome; the limbs climb, the lower branches sweep down and turn up again at their tips.
// Branching and leaves opposite. Leaves very large and palmate: five to seven obovate, toothed leaflets fanned from
// the top of a long stalk, crowded toward the shoot tips. Bark grey-brown, breaking into scaly plates that flake on
// old trunks. In May a white candle stands upright on every other twig's end, its flowers blotched yellow when young and crimson
// later (core/flower-heads.js, each grown from the tree's seed); by autumn a spiny green husk or two hang there, round one or two
// conkers. Textures made from photographs of the real tree (scripts/texture/recipes/horse_chestnut_*.json).

import { shootControls } from './broadleaf-controls.js';
import { flowerControls } from './flower-controls.js';

// Four leafy shoots at their real size, 52 to 56 cm long with six to eight leaves of five to seven leaflets, 30 cm with the stalk,
// built from a photographed leaf (scripts/texture/compose_shoots.py, recipes/horse_chestnut_shoots.json): [u0, v0, u1, v1] in the
// atlas, width / length, metres.
const SIZE = 1.11;
const SHOOTS = [
  [[0.00488, 0.50488, 0.49512, 0.93555], 1.1389, 1.083, 0.231], [[0.52539, 0.50488, 0.97412, 0.99512], 0.9156, 1.1, 0.255],
  [[0.00488, 0.00488, 0.49512, 0.47412], 1.045, 1.201, 0.287], [[0.51758, 0.00488, 0.98193, 0.49512], 0.9476, 1.038, 0.315],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

// The hand-built husks (scripts/bake_tree_fruit.py horse_chestnut): two spiny ones from the old flower candle.
const HUSKS = { mesh: 'horse_chestnut_husks.glb', perBranch: 1, scale: 1.15, chance: 0.5, startFrac: 0.7, maxCount: 182, scaleVar: 0.15, tiltVar: 12 };
const season = {
  key: 'season', name: 'Season', dropdown: { 'May: candles': 0, Summer: 1, 'September: conkers': 2 },
  get: (s) => (!s.foliage?.bloomOff ? 0 : s.fruit?.maxCount > 0 ? 2 : 1),
  set: (s, v) => { if (s.foliage) s.foliage.bloomOff = Number(v) !== 0; s.fruit = Number(v) === 2 ? HUSKS : { ...HUSKS, chance: 0, maxCount: 0 }; },
};
const candles = flowerControls({ twigs: 'Shoots with a candle', tree: 2.4 }).filter((c) => c.key !== 'bloomStage');

// The petals as their photographs show them (scripts/texture/petals.py --nets), crinkled, the uppermost with the largest blotch.
const PETALS = { blotch: true, vary: 1.1, curl: 20, bend: 0.8, wave: [2.2, 0.12], deep: 0.75, soft: 0.18, across: [1, 2, 3], nets: [[[0, 0, 0, 0, 0, 0], [0.36, 0.52, -0.48, 0.5, 0.46, 0.5], [1, 1, -0.28, 0.95, 0.28, 0.93]], [[0, 0, 0, 0, 0, 0], [0.36, 0.52, -0.42, 0.54, 0.44, 0.47], [1, 0.98, -0.26, 0.98, 0.26, 0.92]]] };

export const horseChestnut = {
  name: 'Horse Chestnut',
  latin: 'Aesculus hippocastanum',
  bark: 'horse_chestnut_albedo.png',
  leaf: 'horse_chestnut_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.18,  // the bark tile covers 1.18 m of real bark at its true scale (bark_tile_from_photo.py)
  controls: [...shootControls, ...candles, season],
  fruit: HUSKS,
  bloomStalks: {
    map: 'horse_chestnut_flowers', columns: 12, parts: { petal: [0, 3, 2], bud: [6, 1], faded: [7, 1], fruit: [8, 1], stalk: [9, 1], centre: [10, 1], anther: [11, 1] }, kinds: 16, at: 'shoots', share: 0.95, upright: 0.9, close: 0.6, above: 2.4,
    head: {
      form: 'cone', count: 72, radius: 0.043, height: 0.25, widest: 0.14, foot: 0.8, tip: 0.24, stalk: 0.075, thick: 0.0036, core: 0.2, coreOf: 'stalk', tight: 0.6, jitter: 0.2, up: 0.1, order: 'foot', mixed: true,
      flower: { layers: [{ n: 4, long: 0.017, wide: 0.0195, open: [24, 78], cup: 0.35 }], stamens: { n: 2, long: 0.02, wide: 0.0014, out: 30 },
        near: { layers: [{ ...PETALS, n: 5, long: 0.018, wide: 0.0148, open: [12, 104], cup: 0.36 }], stamens: { n: 4, long: 0.021, out: 38, wide: 0.0004, head: 0.0019, sides: 1 } } },
      bud: { long: 0.0085, wide: 0.0065, young: 0.5 }, spread: 0.34, fruitSet: 0,
    },
  },
  foliage: {
    transmit: [0.187, 0.274, 0.023], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.6, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each, half turned to the sky. No tint: the picture
    // has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, bend: 0,
    fullness: 6.6, startFrac: 0.2, crowd: 0.5, downAngle: 50, downAngleV: 16, droop: 14, droopV: 10,
    whorlSize: 2, rotate: 90, rotateV: 12,   // opposite, decussate
    trunkClearRadius: 1.0,
    lengthScaled: 1,   // shoots spaced evenly along every twig: no pile on the short upper ones
    bloomOff: true, bloomShare: 0.44, bloomStage: 0.46, // (the candles, for the dial Season)
  },
  params: {
    youth: { flowers: 0.22 }, // (candles from its twelfth year on: core/grow-up.js)
    scale: 20, scaleV: 3, levels: 4, ratio: 0.036, ratioPower: 1.35,
    baseSize: 0.12, shape: 8, crown: [0.78, 1, 0.98, 0.88, 0.66, 0.26] /* its outline from foot to top, off photographs */, flare: 0.7, foot: { height: 1, spread: 0.45, ribs: 0.85, roots: 8 }, attractionUp: 0.35,
    // The trunk goes out between a quarter and half of the height into two or three steep stems, side by side; five to seven limbs leave it below them, bow down
    // under their weight and turn up at their ends.
    parting: { starts: [0.13, 0.19], ends: [0.24, 0.48], into: [2, 3], more: 1, share: [0.55, 1.8], again: [[0.18, 0.34], [0.48, 0.62], [0.72, 0.84]], angle: 46, angleV: 14, uneven: 0.4, keep: 0.86, clear: 2.2 },
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  limb     bough    twig
    length:    [1.0,  0.48,    0.2,     0.3], lengthV: [0.0, 0.05, 0.05, 0.06],
    lengthAbsolute: [null, null, null, 0.7], lengthAbsoluteV: [0, 0, 0, 0.16], lengthMin: [0, 0, 1.08, 0.39],
    lengthScaleBase: [1, 1, 1.6, 1], lengthScaleTip: [1, 1, 0.55, 1],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [16, 8, 4, 1], bendEvery: [null, 1.4, 0.8, null],
    curve:     [3,    38,      18,      -8],    curveBack: [0, -48, -34, 0],
    curveV:    [8,    30,      32,      40], wander: [0.25, 0.45, 0.4, 0], swing: [8, 0, 0, 0],
    downAngle: [0,    68,      56,      58],   downAngleV: [0, 8, 14, 14],
    downAngleProgress: [0, -52, 0, 0],
    rotate:    [0,    137,     90,      90],   rotateV: [0, 24, 8, 8],
    whorlSize: [1,    1,       2,       2],    // boughs and twigs in opposite pairs, decussate
    branches:  [0,    9,       18,      8],    radialSegments: [14, 8, 4, 3],
    // a pair of boughs every 1.3 m along the limbs and of stout twigs every 90 cm along a bough
    branchSpacing: [0, 0, 0.65, 0.46], branchMin: [0, 0, 2, 2], branchStart: [0, 0.2, 0.24, 0.22], branchEnd: [1, 0.97, 0.98, 0.98],
  },
};
