// Oleander (Nerium oleander): the evergreen of dry river beds and of every Mediterranean roadside: many straight, upright stems from one foot, long
// leathery leaves in whorls of three, and all summer loose clusters of flowers at the ends of the shoots.
//
// Every cluster grows from the plant's seed (core/flower-heads.js): rolled buds, flowers like small propellers, and now and then a pair of long ribbed pods
// (the season dial). The leaf is cut from a photograph (recipes/oleander_single.json), the flowers wear measured colours (oleander_flowers.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';
import { flowerControls } from './flower-controls.js';

const LEAF = [0.3682, 0, 0.6211, 0.9922];

export const oleander = {
  name: 'Oleander',
  latin: 'Nerium oleander',
  category: 'shrub',
  bark: 'pawpaw_albedo.png', barkTint: 0xdfd0ba, // smooth, grey-brown, with small warts and level dashes
  leaf: 'oleander_single_albedo.png',
  biome: 'desert',           // of dry summers, with the olive and the fig
  tileWorldSize: 0.26,
  plantSink: 0.03,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,    // narrow leaves: at twice the resolution they land as coverage
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.2, billboard: 6 },
  controls: [
    ...shrubControls({ forkGenerations: [2, 9], stems: [3, 30], stemSplay: [4, 36], armLength: [0.2, 0.65], sprayCount: [6, 36], spraySize: [0.08, 0.2] }),
    ...flowerControls({ colours: { Pink: 0, White: 1, Red: 2, Apricot: 3 }, fruit: 'Pods set', season: 'Season: bud, flower, pod' }),
  ],
  advancedControls: shrubAdvancedControls({ firstForkHeight: [0.1, 1.4] }),
  bloomStalks: {
    map: 'oleander_flowers', columns: 8, parts: { petal: [0, 4], bud: [4, 1], fruit: [5, 1], faded: [5, 1], stalk: [6, 1], centre: [7, 1] }, kinds: 14, upright: 0.4, close: 0.72,
    head: {
      form: 'dome', count: 11, radius: 0.055, flat: 0.95, span: 92, stalk: 0.035, thick: 0.0024, tight: 0.5, jitter: 0.2, up: 0.2, order: 'any',
      flower: { tube: { long: 0.017, wide: 0.012, foot: 0.3 }, layers: [{ n: 5, long: 0.021, wide: 0.021, open: [58, 94], cup: 0.1, twist: 16, outline: [[0, 0.3], [0.48, 0.8], [0.8, 1], [1, 0.58]] }] },
      bud: { long: 0.027, wide: 0.0075, rows: [[0, 0.5], [0.4, 0.8], [0.72, 1], [1, 0]] }, fruit: { long: 0.13, wide: 0.011, nod: -0.15, sides: 5, rows: [[0, 0.5], [0.12, 0.95], [0.6, 1], [0.9, 0.6], [1, 0.05]] }, spread: 0.75, fruitSet: 0.12,
    },
  },
  foliage: {
    transmit: [0.055, 0.108, 0.006], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    pictures: [{ uv: LEAF, widthRatio: 0.2549, size: 1, share: 1 }], leafUV: LEAF, widthRatio: 0.2549,
    clustersPerBranch: 21, clusterSize: 0.145, clusterSizeVar: 0.25, clusterQuads: 1,
    blade: { fold: 16, curl: 18, rows: 1 },
    alphaTest: 0.4, tint: 0xffffff,
    whorlSize: 3, rotate: 60, rotateV: 12,       // in threes, each whorl in the gaps of the one below
    level: 0.35, downAngle: 50, downAngleV: 14, droop: 6, droopV: 10, startFrac: 0.04,
    parentSprays: 1, fromTheFoot: true, lengthScaled: 1,
    bloomShare: 0.55, bloomStage: 0.42, colour: 0, colourMix: 0, fruitSet: 0.12,
  },
  params: {
    trunks: 13,
    crownFill: true,
    plantVary: { size: 0.24, stems: 0.35, girth: 0.12, splay: 0.22 },
    stemVary: 0.26,
    trunkSplayDeg: 25,
    rootCrownRadius: 0.36,
    firstForkHeight: 0.36,
    armLength: 0.36,
    armFalloff: 0.93,
    forkGenerations: 7,
    branchiness: 0.6,
    forkSpread: 21,
    forkTriChance: 0.3,      // it parts in threes, as its leaves stand
    curlUp: 0.34,
    armBend: 5,
    gnarliness: 6,
    continuationKink: 6,
    forkRadiusKeep: 0.74,
    trunkRadius: 0.017,
    trunkFlare: 0.3,
    minRadius: 0.0028,
    branchRepel: 0.6,
    trunkSegRes: 3,
    segCurveRes: 2,
    radialSegs: 5,
    tileWorldSize: 0.26,
    windWeightScale: 0.28,
  },
};
