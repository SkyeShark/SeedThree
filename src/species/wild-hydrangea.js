// Wild hydrangea (Hydrangea arborescens): the hydrangea of shaded banks and ravines in the eastern United States: a loose, knee- to chest-high sheaf of
// hardly branched canes, large thin heart-shaped leaves in level pairs, and in June flat heads of small cream-white flowers, now and then with a
// few showy white florets at the rim.
//
// Every head grows from the plant's seed (core/flower-heads.js). The leaf is cut from a photograph (recipes/wild_hydrangea_single.json), the flowers wear
// colours measured on photographs (wild_hydrangea_flowers.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';
import { flowerControls } from './flower-controls.js';

const LEAF = [0.166, 0, 0.8486, 0.9912];

// Two showy sepals as their photograph shows them (scripts/texture/petals.py --nets): the outline those at the rim are cut to, close by.
const SEPALS = { each: true, vary: 0.8, curl: 10, wave: [1.2, 0.03], deep: 0.8, soft: 0.1, across: [1, 2, 3, 3], nets: [
  [[0, 0, 0, 0, 0, 0], [0.34, 0.269, -0.353, 0.24, 0.352, 0.235], [0.7, 0.697, -0.524, 0.63, 0.523, 0.635], [1, 1, -0.27, 0.908, 0.269, 0.906]], [[0, 0, 0, 0, 0, 0], [0.34, 0.264, -0.352, 0.241, 0.357, 0.253], [0.7, 0.699, -0.475, 0.638, 0.485, 0.691], [1, 1, -0.242, 0.916, 0.256, 0.98]]] };

export const wildHydrangea = {
  name: 'Wild Hydrangea',
  latin: 'Hydrangea arborescens',
  category: 'shrub',
  bark: 'peeling_stem_albedo.png', barkTint: 0xf0cfa4, // tan to cinnamon, peeling in thin sheets
  leaf: 'wild_hydrangea_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.25,
  plantSink: 0.02,
  foliageType: 'sprayClusters',
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.2, billboard: 6 },
  controls: [
    ...shrubControls({ stems: [3, 30], stemSplay: [8, 45], armLength: [0.14, 0.5], sprayCount: [2, 16], spraySize: [0.08, 0.26] }),
    ...flowerControls({ rim: true }),
  ],
  advancedControls: shrubAdvancedControls(),
  bloomStalks: {
    map: 'wild_hydrangea_flowers', columns: 14, parts: { petal: [0, 2, 2], bud: [4, 1], faded: [5, 1], stalk: [6, 1], centre: [7, 1], core: [8, 1, 1, 3], husk: [11, 1, 1, 3] }, kinds: 12, upright: 0.45, close: 0.8,
    head: {
      form: 'dome', count: 130, radius: 0.056, flat: 0.52, span: 80, lumps: 0.32, stalk: 0.075, thick: 0.0026, core: 0.95, coreOf: 'core', tight: 0.55, jitter: 0.13, up: 0.3, pedicels: false, order: 'any', detail: 1,
      flower: { layers: [{ n: 4, long: 0.0052, wide: 0.0056, open: [48, 84], cup: 0.2 }] },
      bud: { long: 0.0054, wide: 0.0056, young: 0.7 }, fade: true, spread: 0.5,
      rim: { count: 2, reach: 1.25, colour: 0, flower: { layers: [{ ...SEPALS, n: 4, long: 0.0118, wide: 0.0118, open: [74, 92], cup: 0.14 }], centre: { long: 0.002, wide: 0.003 } } },
    },
  },
  foliage: {
    transmit: [0.183, 0.279, 0.014], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    // Every card is one leaf at life size, stalk and all, bent along and across.
    pictures: [{ uv: LEAF, widthRatio: 0.6887, size: 1, share: 1 }], leafUV: LEAF, widthRatio: 0.6887,
    clustersPerBranch: 9, clusterSize: 0.165, clusterSizeVar: 0.32, clusterQuads: 1,
    blade: { fold: 10, curl: 30, rows: 3 },
    alphaTest: 0.42, tint: 0xffffff,
    whorlSize: 2, rotate: 90, rotateV: 14, level: 0.8,   // in pairs, their faces to the sky
    downAngle: 66, downAngleV: 14, droop: 10, droopV: 12, startFrac: 0.1,
    parentSprays: 0.8, lengthScaled: 1,
    bloomShare: 0.75, bloomStage: 0.45, colour: 1, rim: 2,
  },
  params: {
    trunks: 13,
    crownFill: true,
    plantVary: { size: 0.24, stems: 0.4, girth: 0.12, splay: 0.22 },
    stemVary: 0.25,
    trunkSplayDeg: 34,
    rootCrownRadius: 0.22,
    firstForkHeight: 0.3,
    armLength: 0.28,
    armFalloff: 0.94,
    forkGenerations: 4,
    branchiness: 0.42,
    forkSpread: 27,
    forkTriChance: 0.06,
    curlUp: 0.12,
    armBend: 6,
    gnarliness: 9,
    continuationKink: 10,
    forkRadiusKeep: 0.8,
    trunkRadius: 0.0062,
    trunkFlare: 0.2,
    minRadius: 0.0024,
    branchRepel: 0.5,
    trunkSegRes: 3,
    segCurveRes: 3,
    radialSegs: 5,
    tileWorldSize: 0.25,
    windWeightScale: 0.28,
  },
};
