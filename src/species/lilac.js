// Common lilac (Syringa vulgaris): several upright, slowly twisting stems from one root, leafy above and bare below, heart-shaped leaves in pairs,
// and in May two panicles side by side at the end of nearly every shoot of the crown.
//
// Every panicle grows from the plant's seed (core/flower-heads.js), and opens from its foot upward: small four-lobed flowers below, darker
// buds above, later brown capsules, split in two (the season dial). The leaf is cut from a photograph (recipes/lilac_single.json), the
// flowers wear colours measured on photographs (lilac_flowers.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';
import { flowerControls } from './flower-controls.js';

const LEAF = [0.0752, 0, 0.79, 0.9922];

// The four lobes of a flower, hollow like spoons (their proportions off photographs, scripts/texture/petals.py --nets).
const LOBES = { each: true, vary: 0.7, curl: -14, deep: 0.55, soft: 0.2, across: [1, 2, 2], nets: [
  [[0, 0, 0, 0, 0, 0], [0.56, 0.6, -0.31, 0.6, 0.31, 0.56], [1, 1, -0.13, 0.96, 0.13, 0.94]], [[0, 0, 0, 0, 0, 0], [0.5, 0.52, -0.3, 0.5, 0.3, 0.52], [1, 1, -0.15, 0.93, 0.15, 0.96]], [[0, 0, 0, 0, 0, 0], [0.58, 0.64, -0.34, 0.62, 0.34, 0.64], [1, 1, -0.14, 0.97, 0.14, 0.95]]] };

export const lilac = {
  name: 'Common Lilac',
  latin: 'Syringa vulgaris',
  category: 'shrub',
  bark: 'peeling_stem_albedo.png', barkTint: 0xcfcac4, // grey, shaggy: strips that peel along the stem
  leaf: 'lilac_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.25,
  plantSink: 0.03,
  foliageType: 'sprayClusters',
  lodDistanceMultipliers: { lod1: 1.6, lod2: 3.4, billboard: 6 },
  controls: [
    ...shrubControls({ forkGenerations: [2, 9], stems: [1, 16], stemSplay: [4, 32], armLength: [0.2, 0.7], sprayCount: [4, 24], spraySize: [0.05, 0.15] }),
    ...flowerControls({ colours: { Lilac: 0, Pink: 1, Purple: 2, White: 3 }, fruit: 'Capsules set', season: 'Season: bud, flower, capsule' }),
  ],
  advancedControls: shrubAdvancedControls({ firstForkHeight: [0.2, 1.6], whips: [0, 24] }),
  bloomStalks: {
    map: 'lilac_flowers', columns: 23, parts: { petal: [0, 4, 3], bud: [12, 4], faded: [16, 1], fruit: [16, 1], stalk: [17, 1], centre: [18, 1], mass: [19, 4] }, kinds: 16, within: 1.21, upright: 0.4, perTwig: 1.6, fan: 0.55, close: 0.72,
    head: {
      form: 'cone', count: 118, radius: 0.039, height: 0.155, widest: 0.22, foot: 0.7, tip: 0.3, stalk: 0.035, thick: 0.0022, core: 0.52, coreOf: 'mass', tight: 0.5, jitter: 0.26, tilt: 0.3, sizes: 1.6, up: 0.12, pedicels: false, order: 'foot', detail: 1,
      flower: { layers: [{ n: 4, long: 0.0098, wide: 0.013, open: [72, 90], cup: 0.3 }], near: { layers: [{ ...LOBES, n: 4, long: 0.0112, wide: 0.0088, open: [54, 96], cup: 0.42 }] } },
      bud: { long: 0.013, wide: 0.0064, young: 0.6 }, fruit: { long: 0.013, wide: 0.0055, nod: -0.3, sides: 4, rows: [[0, 0.4], [0.35, 1], [1, 0]] }, spread: 0.42, fruitSet: 0.45,
    },
  },
  foliage: {
    transmit: [0.113, 0.186, 0.024], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    pictures: [{ uv: LEAF, widthRatio: 0.7205, size: 1, share: 1 }], leafUV: LEAF, widthRatio: 0.7205,
    clustersPerBranch: 18, clusterSize: 0.11, clusterSizeVar: 0.3, clusterQuads: 1,
    blade: { fold: 16, curl: 22, rows: 1 },
    alphaTest: 0.42, tint: 0xffffff,
    whorlSize: 2, rotate: 90, rotateV: 14, level: 0.5,
    downAngle: 62, downAngleV: 16, droop: 22, droopV: 14, startFrac: 0.12,
    parentSprays: 1, lengthScaled: 1,
    bloomShare: 0.25, bloomStage: 0.44, colour: 0, colourMix: 0, fruitSet: 0.45,
  },
  params: {
    trunks: 7,
    crownFill: true,
    plantVary: { size: 0.22, stems: 0.4, girth: 0.14, splay: 0.25 },
    stemVary: 0.3,
    whips: { count: 7, radius: 0.0065, height: 1.5, lean: 9, spread: 0.42 }, // leafy suckers round its bare feet
    trunkSplayDeg: 19,
    rootCrownRadius: 0.24,
    firstForkHeight: 0.72,
    armLength: 0.42,
    armFalloff: 0.95,
    forkGenerations: 7,
    branchiness: 0.74,
    forkSpread: 27,
    forkTriChance: 0.12,
    curlUp: 0.26,
    armBend: 7,
    gnarliness: 11,
    continuationKink: 11,
    forkRadiusKeep: 0.74,
    trunkRadius: 0.03,
    trunkFlare: 0.35,
    minRadius: 0.0026,
    branchRepel: 0.6,
    trunkSegRes: 4,
    segCurveRes: 2,
    radialSegs: 5,
    tileWorldSize: 0.25,
    windWeightScale: 0.28,
  },
};
