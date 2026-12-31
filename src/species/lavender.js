// True lavender (Lavandula angustifolia): a knee-high grey cushion of narrow felted leaves, and above it in July, each on a long bare stalk of its own,
// hundreds of violet spikes.
//
// Every spike grows from the plant's seed (core/flower-spikes.js): whorls of felted cups one over the other, the lowest often set apart, out of a few of them at a
// time, for some weeks, a small two-lipped flower, and the grey cups left standing (the season dial). Cups, flowers and bracts are cut from photographs, each with
// its own outline (recipes/lavender_flowers.json); the leaves are drawn from measurements (lavender_leaves.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';
import { flowerControls } from './flower-controls.js';

const SIZE = 0.13, STALK = 0.2, SHOOTS = [
  { uv: [0.10742, 0.50977, 0.39258, 0.99023], widthRatio: 0.5932, size: 1, share: 1 }, { uv: [0.62207, 0.50977, 0.87793, 0.99023], widthRatio: 0.5321, size: 1.14, share: 1 },
  { uv: [0.04297, 0.00977, 0.45605, 0.49023], widthRatio: 0.8605, size: 0.78, share: 1 }, { uv: [0.61816, 0.00977, 0.88086, 0.49023], widthRatio: 0.547, size: 1.23, share: 1 },
];

// The pieces of a spike (recipes/lavender_flowers.json, printed by scripts/texture/flower_pieces.py): where each is in the picture, how large its card is (mm), where that is folded, where
// the piece's foot stands on it, how long and how wide the piece itself is.
const q = (uv, mm, mid, foot, long, wide) => ({ uv, mm, mid, foot, long, wide });
const PIECES = {
  cup: {
    violet: [q([0.65918, 0.73242, 0.71582, 0.99414], [3.85, 8.96], [0.5, 0.763], 2.05, 6.2, 2.48), q([0.78418, 0.73438, 0.82422, 0.99414], [2.75, 8.9], [0.56, 0.71], 1.59, 6.1, 2.09)],
    green: [q([0.29688, 0.44336, 0.3418, 0.66992], [3.08, 7.73], [0.516, 0.445], 0.91, 5.4, 2.08), q([0.14551, 0.21289, 0.19922, 0.41797], [3.65, 6.98], [0.473, 0.328], 0.63, 5.1, 2.56), q([0.20508, 0.22852, 0.25293, 0.41797], [3.25, 6.45], [0.543, 0.646], 0.71, 4.9, 1.98)],
    deep: [q([0.93359, 0.47656, 0.9834, 0.72656], [3.4, 8.53], [0.466, 0.682], 0.8, 6.5, 2.22), q([0.83008, 0.73438, 0.87012, 0.99414], [2.75, 8.9], [0.56, 0.71], 1.59, 6.1, 2.09)],
    pale: [q([0.78418, 0.47461, 0.84766, 0.72266], [4.36, 8.49], [0.466, 0.441], 1.16, 5.8, 2.8), q([0.72168, 0.73242, 0.77832, 0.99414], [3.85, 8.96], [0.5, 0.763], 2.05, 6.2, 2.48)],
  },
  tip: {
    violet: [q([0.87598, 0.73633, 0.92773, 0.99414], [3.5, 8.79], [0.466, 0.682], 0.82, 6.7, 2.29), q([0.65918, 0.47656, 0.71094, 0.7207], [3.55, 8.34], [0.491, 0.695], 0.78, 6.5, 2.16), q([0.85352, 0.47852, 0.91504, 0.72266], [4.19, 8.34], [0.472, 0.609], 1.44, 6.2, 2.86)],
    deep: [q([0.50781, 0.71875, 0.57129, 0.99414], [4.36, 9.4], [0.493, 0.7], 1.93, 7.2, 2.92)],
  },
  past: {
    all: [q([0.03809, 0.61719, 0.08887, 0.99414], [3.43, 12.87], [0.507, 0.718], 2.15, 9, 2.16), q([0.09473, 0.64648, 0.15137, 0.99414], [3.87, 11.85], [0.479, 0.67], 1.37, 9, 2.4)],
  },
  dry: {
    all: [q([0.15723, 0.67578, 0.21875, 0.99414], [4.18, 10.87], [0.486, 0.733], 1.92, 7.8, 2.47), q([0.28516, 0.68164, 0.35156, 0.99414], [4.5, 10.68], [0.582, 0.762], 2.36, 7.8, 2.48), q([0.22461, 0.67773, 0.2793, 0.99414], [3.71, 10.77], [0.48, 0.733], 1.95, 7.6, 2.44)],
    open: [q([0.93359, 0.73828, 0.99316, 0.99414], [4.04, 8.7], [0.474, 0.722], 2.2, 5.2, 2.36)],
  },
  face: {
    violet: [q([0.50781, 0.47266, 0.6416, 0.70703], [11.38, 9.99], [0.473, 0.417], 0.54, 8, 7.05), q([0.64746, 0.23242, 0.77539, 0.46484], [10.89, 9.88], [0.505, 0.363], 0.46, 7.4, 6.16)],
    deep: [q([0.35742, 0.68555, 0.50195, 0.99414], [12.33, 13.16], [0.452, 0.267], 0.38, 8.6, 7.21)],
    white: [q([0.35742, 0.43945, 0.49121, 0.67383], [11.38, 9.99], [0.473, 0.417], 0.54, 8, 7.05)],
    pink: [q([0.15723, 0.42969, 0.29102, 0.66406], [11.38, 9.99], [0.473, 0.417], 0.54, 8, 7.05)],
  },
  lips: {
    violet: [q([0.03809, 0.23242, 0.09766, 0.375], [4.67, 5.6], [0.606, 0.743], 0.68, 4.5, 3.06)],
    deep: [q([0.83203, 0.09375, 0.8916, 0.23633], [4.67, 5.6], [0.606, 0.743], 0.68, 4.5, 3.06)],
    white: [q([0.89746, 0.0918, 0.95703, 0.23438], [4.67, 5.6], [0.606, 0.743], 0.68, 4.5, 3.06)],
    pink: [q([0.45215, 0.08789, 0.51172, 0.23047], [4.67, 5.6], [0.606, 0.743], 0.68, 4.5, 3.06)],
  },
  bract: {
    all: [q([0.57715, 0.72852, 0.65332, 0.99414], [5.21, 9.1], [0.579, 0.297], 0.52, 5.4, 3.74), q([0.39844, 0.21289, 0.44629, 0.42773], [3.25, 7.3], [0.561, 0.292], 0.41, 5.6, 2.3), q([0.51758, 0.15234, 0.58887, 0.23047], [4.9, 2.64], [0.436, 0.284], 0.16, 1.6, 3.5)],
  },
  stalk: {
    all: [q([0.00293, 0.23242, 0.03223, 0.99414], [2, 26])],
  },
  crowd: {
    violet: [q([0.09473, 0.41602, 0.13965, 0.63477], [13, 32])],
    green: [q([0.03809, 0.38672, 0.08301, 0.60547], [13, 32])],
    deep: [q([0.85352, 0.24805, 0.89844, 0.4668], [13, 32])],
    pale: [q([0.9043, 0.24609, 0.94922, 0.46484], [13, 32])],
    dry: [q([0.78125, 0.24414, 0.82617, 0.46289], [13, 32])],
  },
  bloom: {
    violet: [q([0.49707, 0.24219, 0.54199, 0.46094], [13, 32])],
    deep: [q([0.54785, 0.24219, 0.59277, 0.46094], [13, 32])],
    white: [q([0.29688, 0.21289, 0.3418, 0.43164], [13, 32])],
    pink: [q([0.34766, 0.20898, 0.39258, 0.42773], [13, 32])],
  },
};

export const lavender = {
  name: 'True Lavender',
  latin: 'Lavandula angustifolia',
  category: 'shrub',
  bark: 'sagebrush_branch_albedo.png',
  leaf: 'lavender_shoots_albedo.png',
  biome: 'desert',            // dry, stony, full sun
  tileWorldSize: 0.3,
  plantSink: 0.015,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.2, lod2: 2.4, billboard: 4.5 },
  controls: [
    ...shrubControls({ stems: [6, 50], stemSplay: [10, 60], armLength: [0.04, 0.16], sprayCount: [2, 16], spraySize: [0.06, 0.24] }),
    ...flowerControls({ colours: { Violet: 0, 'Deep violet': 1, White: 2, Pink: 3 }, twigs: 'Shoots in flower', season: 'Season: bud, flower, dry' }),
    { key: 'stalkLength', name: 'Flower stalks (cm)', min: 8, max: 35, step: 1, get: (s) => Math.round((s.foliage?.stalkLength ?? STALK) * 100), set: (s, v) => { if (s.foliage) s.foliage.stalkLength = v / 100; } },
  ],
  advancedControls: shrubAdvancedControls({ firstForkHeight: [0.02, 0.3] }),
  bloomStalks: {
    map: 'lavender_flowers', cut: 0.45, colours: ['violet', 'deep', 'white', 'pink'], cups: { violet: 'violet', deep: 'deep', white: 'pale', pink: 'pale' }, pieces: PIECES,
    kinds: 24, upright: 0.36, perTwig: 2.1, fan: 0.22, close: 0.35,
    head: { form: 'spike', count: 72, stalk: STALK, thick: 0.0008, height: 0.0475, lone: 0.55, tight: 0.85, spread: 1.15, lasts: 0.17, flower: { long: 0.0068, layers: [] } },
  },
  foliage: {
    many: true, // a picture holds hundreds of its small leaves
    transmit: [0.168, 0.186, 0.13], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    clustersPerBranch: 5, clusterSize: SIZE, clusterSizeVar: 0.22, clusterQuads: 2,
    alphaTest: 0.4, tint: 0xffffff,
    downAngle: 20, downAngleV: 14, droop: 0, droopV: 10, startFrac: 0.05,
    parentSprays: 1, fromTheFoot: true, lengthScaled: 1, rotate: 137,
    bloomShare: 0.8, bloomStage: 0.45, colour: 0, colourMix: 0,
  },
  params: {
    trunks: 26,
    crownFill: true,
    plantVary: { size: 0.2, stems: 0.3, girth: 0.12, splay: 0.15 },
    stemVary: 0.25,
    trunkSplayDeg: 52,
    rootCrownRadius: 0.1,
    firstForkHeight: 0.09,
    armLength: 0.075,
    armFalloff: 0.92,
    forkGenerations: 4,
    branchiness: 0.8,
    forkSpread: 24,
    forkTriChance: 0.2,
    curlUp: 0.34,
    armBend: 6,
    gnarliness: 12,
    continuationKink: 12,
    forkRadiusKeep: 0.74,
    trunkRadius: 0.0042,
    trunkFlare: 0.4,
    minRadius: 0.0011,
    branchRepel: 0.4,
    trunkSegRes: 2,
    segCurveRes: 2,
    radialSegs: 4,
    tileWorldSize: 0.3,
    windWeightScale: 0.35,
  },
};
