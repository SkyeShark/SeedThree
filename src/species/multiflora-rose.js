// Multiflora rose (Rosa multiflora): from eastern Asia, planted as living fence and now in every wood edge of the eastern United States: a fountain of long
// arching canes, feathered leaves, and in June pyramids of small white flowers, a dozen and more together; in autumn as many small red hips.
//
// Leaf, petals and hips are the shrub rose's (rose.js), smaller; every cluster grows from the plant's seed (core/flower-heads.js).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';
import { flowerControls } from './flower-controls.js';

const LEAF = [0.2666, 0, 0.7334, 0.9922];

// A wild rose's petals as their photographs show them, notched at the tip (scripts/texture/petals.py --nets).
const PETALS = { each: true, vary: 0.7, curl: 12, tired: 0.08, deep: 0.7, soft: 0.16, across: [1, 2, 3], nets: [
  [[0, 0, 0, 0, 0, 0], [0.62, 0.62, -0.47, 0.6, 0.44, 0.58], [1, 0.93, -0.3, 0.99, 0.26, 0.96]], [[0, 0, 0, 0, 0, 0], [0.62, 0.6, -0.38, 0.57, 0.38, 0.64], [1, 0.95, -0.22, 0.94, 0.22, 1]], [[0, 0, 0, 0, 0, 0], [0.62, 0.62, -0.34, 0.61, 0.33, 0.57], [1, 0.96, -0.2, 0.99, 0.2, 0.95]]] };

export const multifloraRose = {
  name: 'Multiflora Rose',
  latin: 'Rosa multiflora',
  category: 'shrub',
  bark: 'rose_cane_albedo.png',
  leaf: 'rose_leaf_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.3,
  plantSink: 0.02,
  foliageType: 'sprayClusters',
  lodDistanceMultipliers: { lod1: 1.4, lod2: 3, billboard: 5.5 },
  controls: [
    ...shrubControls({ forkGenerations: [2, 10], stems: [2, 34], stemSplay: [6, 50], armLength: [0.14, 0.6], sprayCount: [3, 40], spraySize: [0.05, 0.16] }),
    ...flowerControls({ colours: { White: 2, Pink: 0 }, fruit: 'Hips set', season: 'Season: bud, flower, hip' }).filter((c) => c.key !== 'colourMix'),
  ],
  advancedControls: shrubAdvancedControls(),
  bloomStalks: {
    map: 'rose_flowers', columns: 26, gutter: 4 / 144, parts: { petal: [0, 4, 3], bud: [12, 4], fruit: [16, 2], stalk: [18, 1], centre: [19, 1], anther: [20, 1], faded: [21, 1], heart: [22, 4] }, kinds: 16, upright: 0.35, close: 0.72, perTwig: 1.3,
    head: {
      form: 'dome', count: 13, radius: 0.045, flat: 0.95, span: 84, stalk: 0.03, thick: 0.0013, tight: 0.6, jitter: 0.24, up: 0.25, order: 'any',
      flower: { layers: [{ ...PETALS, n: 5, long: 0.0135, wide: 0.0145, open: [62, 92], cup: 0.24 }], centre: { long: 0.0035, wide: 0.0075, at: 0.001, sides: 5 } },
      bud: { long: 0.0078, wide: 0.0055 }, fruit: { long: 0.0082, wide: 0.0068, sides: 5, columns: true, crown: { n: 3, long: 0.0025, wide: 0.0016 } }, spread: 0.5, fruitSet: 0.7,
    },
  },
  foliage: {
    transmit: [0.119, 0.176, 0.021], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    pictures: [{ uv: LEAF, widthRatio: 0.4705, size: 1, share: 1 }], leafUV: LEAF, widthRatio: 0.4705,
    clustersPerBranch: 20, clusterSize: 0.112, clusterSizeVar: 0.28, clusterQuads: 1,
        alphaTest: 0.42, tint: 0xffffff,
    level: 0.5, roundFrom: 40, rotate: 137,
    downAngle: 58, downAngleV: 16, droop: 16, droopV: 12, startFrac: 0.05,
    parentSprays: 1, fromTheFoot: true, lengthScaled: 1,
    bloomShare: 0.75, bloomStage: 0.48, colour: 2, fruitSet: 0.7,
  },
  params: {
    trunks: 14,
    crownFill: true,
    plantVary: { size: 0.24, stems: 0.4, girth: 0.12, splay: 0.22 },
    stemVary: 0.25,
    trunkSplayDeg: 30,
    rootCrownRadius: 0.34,
    firstForkHeight: 0.4,
    armLength: 0.36,
    armFalloff: 0.95,
    forkGenerations: 7,
    branchiness: 0.72,
    forkSpread: 32,
    forkTriChance: 0.05,
    curlUp: 0,
    armBend: 3,
    arch: 9,                // long canes that bow to the ground
    gnarliness: 7,
    continuationKink: 8,
    forkRadiusKeep: 0.78,
    trunkRadius: 0.0085,
    trunkFlare: 0.3,
    minRadius: 0.0016,
    branchRepel: 0.4,
    trunkSegRes: 3,
    segCurveRes: 2,
    radialSegs: 5,
    tileWorldSize: 0.3,
    windWeightScale: 0.3,
  },
};
