// Mountain laurel (Kalmia latifolia): the evergreen of dry, stony slopes under the oaks of eastern America: a few crooked, twisting stems in shredding bark, bare
// below, leathery leaves crowded at the shoots' ends, and in early June round heads of white or pink saucers, each with a purple ring and ten dark
// pockets in which its stamens are caught.
//
// Every head grows from the plant's seed (core/flower-heads.js), from buds pleated like piped icing to brown capsules (the season dial). Leaf and bark are cut
// from photographs (recipes/mountain_laurel_single.json, mountain_laurel_bark.json), the flowers wear measured colours (mountain_laurel_flowers.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';
import { flowerControls } from './flower-controls.js';

const LEAF = [0.3535, 0, 0.7207, 0.9922];

// The five sectors of a saucer as their photograph shows them, each with its piece of the crimson ring, a pocket and the stamen caught in it (scripts/texture/petals.py --nets).
const LOBES = { each: true, vary: 0.22, curl: 34, wrap: [1, 0.9], deep: 0.86, soft: 0.16, across: [1, 2, 3], nets: [
  [[0, 0, 0, 0, 0, 0], [0.75, 0.778, -0.44, 0.727, 0.44, 0.736], [1, 1.021, -0.284, 0.933, 0.29, 0.985]], [[0, 0, 0, 0, 0, 0], [0.75, 0.756, -0.44, 0.7, 0.44, 0.7], [1, 0.993, -0.262, 0.88, 0.279, 0.889]], [[0, 0, 0, 0, 0, 0], [0.75, 0.767, -0.44, 0.7, 0.44, 0.7], [1, 1.003, -0.301, 0.91, 0.3, 0.888]]] };

export const mountainLaurel = {
  name: 'Mountain Laurel',
  latin: 'Kalmia latifolia',
  category: 'shrub',
  bark: 'mountain_laurel_albedo.png',
  leaf: 'mountain_laurel_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.33, // metres of real bark the tile covers
  plantSink: 0.03,
  foliageType: 'sprayClusters',
  lodDistanceMultipliers: { lod1: 1.4, lod2: 3, billboard: 6 },
  controls: [
    ...shrubControls({ forkGenerations: [2, 9], stems: [1, 12], stemSplay: [8, 50], armLength: [0.18, 0.7], sprayCount: [4, 30], spraySize: [0.05, 0.16] }),
    ...flowerControls({ colours: { White: 0, Pink: 1 }, fruit: 'Capsules set', season: 'Season: bud, flower, capsule' }),
  ],
  advancedControls: shrubAdvancedControls({ firstForkHeight: [0.1, 1.4], gnarliness: [0, 40] }),
  bloomStalks: {
    map: 'mountain_laurel_flowers', columns: 11, parts: { petal: [0, 2, 3], bud: [6, 2], faded: [8, 1], fruit: [8, 1], stalk: [9, 1], centre: [10, 1] }, kinds: 14, within: 0.85, upright: 0.45, close: 0.76,
    head: {
      form: 'dome', count: 26, radius: 0.041, flat: 0.86, span: 104, stalk: 0.03, thick: 0.0021, core: 0, tight: 0.55, jitter: 0.16, up: 0.16, pedicels: true, order: 'any',
      flower: { layers: [{ n: 5, long: 0.0128, wide: 0.0168, open: [58, 70], cup: 0.26, outline: [[0, 0], [0.6, 1], [1, 0.5]] }],
        near: { layers: [{ ...LOBES, n: 5, long: 0.0132, wide: 0.0126, open: [86, 50], cup: 0.05 }], centre: { long: 0.0022, wide: 0.0022 } } }, // (one saucer: its five lobes are grown together to their widest place)
      bud: { long: 0.0105, wide: 0.0098, sides: 5, young: 0.55, rows: [[0, 0.5], [0.45, 1], [1, 0.08]] }, fruit: { long: 0.006, wide: 0.0068, sides: 5 }, spread: 0.42, fruitSet: 0.8,
    },
  },
  foliage: {
    transmit: [0.081, 0.142, 0.003], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    // Every card is one leaf at life size, stiff and flat; they crowd at the shoot's end, all round it.
    pictures: [{ uv: LEAF, widthRatio: 0.3701, size: 1, share: 1 }], leafUV: LEAF, widthRatio: 0.3701,
    clustersPerBranch: 21, clusterSize: 0.105, clusterSizeVar: 0.26, clusterQuads: 1,
    alphaTest: 0.42, tint: 0xffffff,
    level: 0.5, roundFrom: 0, rotate: 137,
    downAngle: 74, downAngleEnd: 46, downAngleV: 14, droop: 8, droopV: 12, startFrac: 0.42, crowd: 1.1,
    parentSprays: 0.6, lengthScaled: 1,
    bloomShare: 0.58, bloomStage: 0.44, colour: 0, colourMix: 0, fruitSet: 0.8,
  },
  params: {
    trunks: 6,
    crownFill: true,
    plantVary: { size: 0.2, stems: 0.35, girth: 0.16, splay: 0.22 },
    stemVary: 0.25,
    trunkSplayDeg: 36,
    rootCrownRadius: 0.16,
    firstForkHeight: 0.42,
    armLength: 0.27,
    armFalloff: 0.92,
    forkGenerations: 8,
    branchiness: 0.8,
    forkSpread: 33,
    forkTriChance: 0.05,
    curlUp: 0.2,
    armBend: 14,
    gnarliness: 27,          // no straight piece in it anywhere
    continuationKink: 24,
    forkRadiusKeep: 0.74,
    trunkRadius: 0.034,
    trunkFlare: 0.35,
    minRadius: 0.0022,
    branchRepel: 0.7,
    trunkSegRes: 5,
    segCurveRes: 2,
    radialSegs: 5,
    tileWorldSize: 0.33,
    windWeightScale: 0.22,
  },
};
