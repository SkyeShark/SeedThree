// Rhododendron (Rhododendron ponticum and its garden kin): a broad evergreen dome, often wider than high, leathery leaves in whorls at the ends
// of the shoots, and in early summer a truss of a dozen or more wide funnels on nearly every one of them.
//
// Every truss grows from the plant's seed (core/flower-heads.js): fat buds between green scales, funnels with freckled throats and long
// stamens, then brown capsules that stand on their stalks into the winter (the season dial). The leaf is cut from a photograph
// (recipes/rhododendron_single.json), the petals wear colours measured on photographs (rhododendron_flowers.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';
import { flowerControls } from './flower-controls.js';

const LEAF = [0.3203, 0, 0.6738, 0.9922];

export const rhododendron = {
  name: 'Common Rhododendron',
  latin: 'Rhododendron ponticum',
  category: 'shrub',
  bark: 'olive_albedo.png', barkTint: 0xffe8d2, // thin, tan-brown, finely cracked along the stem
  leaf: 'rhododendron_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.15,
  plantSink: 0.03,
  foliageType: 'sprayClusters',
  lodDistanceMultipliers: { lod1: 1.4, lod2: 3, billboard: 6 },
  controls: [
    ...shrubControls({ forkGenerations: [2, 9], stems: [2, 16], stemSplay: [10, 50], armLength: [0.2, 0.7], sprayCount: [4, 24], spraySize: [0.08, 0.24] }),
    ...flowerControls({ colours: { Violet: 0, Pink: 1, Red: 2, White: 3 }, fruit: 'Capsules set', season: 'Season: bud, flower, capsule' }),
  ],
  advancedControls: shrubAdvancedControls(),
  bloomStalks: {
    map: 'rhododendron_flowers', columns: 8, parts: { petal: [0, 4], bud: [4, 1], faded: [5, 1], fruit: [5, 1], stalk: [6, 1], centre: [7, 1] }, kinds: 14, upright: 0.45, close: 0.76,
    head: {
      form: 'dome', count: 13, radius: 0.03, flat: 1, span: 104, stalk: 0.03, thick: 0.0032, core: 0, tight: 0.22, jitter: 0.12, up: 0.12, pedicels: true, order: 'foot',
      flower: { tube: { long: 0.016, wide: 0.021, foot: 0.32 }, layers: [{ n: 5, long: 0.026, wide: 0.027, open: [30, 84], cup: 0.14, outline: [[0, 0.6], [0.55, 1], [1, 0.5]] }], stamens: { n: 3, long: 0.034, out: 24, wide: 0.0016 } },
      bud: { long: 0.026, wide: 0.012 }, fruit: { long: 0.02, wide: 0.0065, nod: -0.2, sides: 5 }, spread: 0.2, fruitSet: 0.8,
    },
  },
  foliage: {
    transmit: [0.055, 0.105, 0.003], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    // Every card is one leaf at life size, bent along and across; they crowd toward the shoot's end, all round it, and turn their faces up.
    pictures: [{ uv: LEAF, widthRatio: 0.3563, size: 1, share: 1 }], leafUV: LEAF, widthRatio: 0.3563,
    clustersPerBranch: 18, clusterSize: 0.16, clusterSizeVar: 0.28, clusterQuads: 1,
    blade: { fold: 14, curl: 26, rows: 1 },
    alphaTest: 0.42, tint: 0xffffff,
    level: 0.55, roundFrom: 0, rotate: 137,
    downAngle: 76, downAngleEnd: 58, downAngleV: 14, droop: 10, droopV: 12, startFrac: 0.3, crowd: 1.3,
    parentSprays: 0.7, lengthScaled: 1,
    bloomShare: 0.74, bloomStage: 0.46, colour: 0, colourMix: 0, fruitSet: 0.8,
  },
  params: {
    trunks: 7,
    crownFill: true,
    plantVary: { size: 0.24, stems: 0.35, girth: 0.14, splay: 0.2 },
    stemVary: 0.25,
    trunkSplayDeg: 42,
    rootCrownRadius: 0.2,
    firstForkHeight: 0.42,
    armLength: 0.31,
    armFalloff: 0.93,
    forkGenerations: 7,
    branchiness: 0.84,
    forkSpread: 31,
    forkTriChance: 0.12,
    curlUp: 0.2,
    armBend: 8,
    gnarliness: 13,
    continuationKink: 14,
    forkRadiusKeep: 0.74,
    trunkRadius: 0.024,
    trunkFlare: 0.3,
    minRadius: 0.0032,
    branchRepel: 0.7,
    trunkSegRes: 4,
    segCurveRes: 2,
    radialSegs: 5,
    tileWorldSize: 0.15,
    windWeightScale: 0.25,
  },
};
