// Chinese hibiscus (Hibiscus rosa-sinensis): the hibiscus of every warm garden: a dense round shrub of glossy, toothed leaves, and near the ends of its
// shoots single flowers as wide as a hand, five waved petals round a long column of stamens. Each lasts a day, and the next is ready.
//
// Every flower grows from the plant's seed (core/flower-heads.js). The leaf is cut from a photograph (recipes/hibiscus_single.json), the flowers wear
// colours measured on photographs (hibiscus_flowers.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';
import { flowerControls } from './flower-controls.js';

const LEAF = [0.2842, 0, 0.7676, 0.9922];

export const hibiscus = {
  name: 'Chinese Hibiscus',
  latin: 'Hibiscus rosa-sinensis',
  category: 'shrub',
  bark: 'hornbeam_branch_albedo.png',
  leaf: 'hibiscus_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.4,
  plantSink: 0.03,
  foliageType: 'sprayClusters',
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.2, billboard: 6 },
  controls: [
    ...shrubControls({ forkGenerations: [2, 9], stems: [1, 16], stemSplay: [6, 42], armLength: [0.18, 0.55], sprayCount: [4, 28], spraySize: [0.05, 0.16] }),
    ...flowerControls({ colours: { Red: 0, Pink: 1, White: 2, Yellow: 3 }, season: 'Season: bud, flower, withered' }).filter((c) => c.key !== 'bloomCount'),
  ],
  advancedControls: shrubAdvancedControls(),
  bloomStalks: {
    map: 'hibiscus_flowers', columns: 8, parts: { petal: [0, 4], bud: [4, 1], faded: [5, 1], stalk: [6, 1], centre: [7, 1] }, kinds: 14, upright: 0.05, along: [0.45, 0.98], aside: 1.5, close: 0.75,
    head: {
      form: 'dome', count: 1, radius: 0.03, flat: 1, span: 30, stalk: 0.022, thick: 0.0022, tight: 0.8, jitter: 0.12, up: 0.04, order: 'any',
      flower: {
        layers: [
          { n: 5, long: 0.062, wide: 0.06, open: [22, 92], cup: 0.14, twist: 9, outline: [[0, 0.14], [0.36, 0.66], [0.7, 1], [0.91, 0.84], [1, 0.42]] },
          { n: 5, part: 'stalk', fine: true, long: 0.024, wide: 0.012, open: [46, 34], outline: [[0, 1], [1, 0]] },
        ],
        centre: { long: 0.072, wide: 0.0055, sides: 5, rows: [[0, 0.7], [0.6, 0.75], [0.7, 1.7], [0.94, 1.9], [1, 0.3]] },
      },
      bud: { long: 0.042, wide: 0.014, sides: 5, rows: [[0, 0.5], [0.3, 1], [0.7, 0.8], [1, 0.1]] }, fade: true, spread: 0.9,
    },
  },
  foliage: {
    pictures: [{ uv: LEAF, widthRatio: 0.6, size: 1, share: 1 }], leafUV: LEAF, widthRatio: 0.6, // (the photographed one hangs a little turned: here at its full width)
   
    clustersPerBranch: 17, clusterSize: 0.115, clusterSizeVar: 0.28, clusterQuads: 1,
    blade: { fold: 14, curl: 26, rows: 1 },
    alphaTest: 0.42, tint: 0xffffff,
    level: 0.6, roundFrom: 40, rotate: 137,
    downAngle: 60, downAngleV: 16, droop: 22, droopV: 14, startFrac: 0.04,
    parentSprays: 1, fromTheFoot: true, lengthScaled: 1,
    bloomShare: 0.4, bloomStage: 0.46, colour: 0, colourMix: 0,
  },
  params: {
    trunks: 6,
    crownFill: true,
    plantVary: { size: 0.24, stems: 0.4, girth: 0.14, splay: 0.22 },
    stemVary: 0.25,
    trunkSplayDeg: 30,
    rootCrownRadius: 0.2,
    firstForkHeight: 0.26,
    armLength: 0.32,
    armFalloff: 0.93,
    forkGenerations: 7,
    branchiness: 0.8,
    forkSpread: 27,
    forkTriChance: 0.14,
    curlUp: 0.24,
    armBend: 7,
    gnarliness: 10,
    continuationKink: 11,
    forkRadiusKeep: 0.75,
    trunkRadius: 0.019,
    trunkFlare: 0.3,
    minRadius: 0.0022,
    branchRepel: 0.6,
    trunkSegRes: 3,
    segCurveRes: 2,
    radialSegs: 5,
    tileWorldSize: 0.4,
    windWeightScale: 0.28,
  },
};
