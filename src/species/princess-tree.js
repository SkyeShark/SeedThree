// Princess tree (Paulownia tomentosa): from China, and long at home on the roadsides, river banks and burnt slopes of eastern America: a broad, open dome on few
// stout, sinuous limbs, with the largest leaves of any tree there, soft hearts of a hand's length and more, in pairs on long stalks. In April, before they come,
// upright panicles of violet bells out of cups of golden felt stand at the twigs' ends; sticky green capsules follow, and hang on, brown and open, for years.
//
// Leaf and bark are cut from photographs (scripts/texture/recipes/princess_tree_single.json, princess_tree_bark.json); every panicle grows from the tree's own
// seed (core/flower-heads.js) in colours measured on a photograph (princess_tree_flowers.json).
import { broadleafControls } from './broadleaf-controls.js';
import { flowerControls } from './flower-controls.js';

const LEAF = [0.2061, 0, 0.8018, 0.9922];
const MIRROR = [LEAF[2], LEAF[1], LEAF[0], LEAF[3]];

// The year: bells on bare wood, the summer's leaves with a few panicles of capsules, the bare winter tree with its brown ones. The dials for the panicles keep
// their meaning in each: how many a summer's tree bears, and in April nearly every outer twig.
const season = {
  key: 'season', name: 'Season', dropdown: { 'April: in flower': 0, Summer: 1, Winter: 2 },
  get: (s) => (s.foliage?.leavesPerBranch > 0 ? 1 : (s.foliage?.bloomStage ?? 1) < 0.8 ? 0 : 2),
  set: (s, v) => {
    if (Number(v) === 1 || !s.foliage) return; const f = s.foliage;
    Object.assign(f, { leavesPerBranch: 0, ...(Number(v) ? { bloomStage: 1, bloomShare: Math.min(1, f.bloomShare * 1.4) } : { bloomStage: 0.44, bloomShare: Math.min(1, f.bloomShare * 8) }) });
  },
};
const panicles = flowerControls({ twigs: 'Twigs with a panicle', fruit: 'Capsules set', bloomShare: [0, 0.4], tree: 3.2 }).filter((c) => c.key !== 'bloomStage');
const RANGES = { height: { min: 4, max: 20 }, branchDensity: { min: 5, max: 30 }, leafSize: { name: 'Leaf size, with its stalk (m)', min: 0.15, max: 0.6 }, leavesPerBranch: { max: 20 } };

// The bell's lips as their photograph shows them (scripts/texture/petals.py --nets).
const LIPS = [[[0, 0, -0.24, 0, 0.24, 0], [0.55, 0.55, -0.42, 0.53, 0.42, 0.56], [1, 1.02, -0.26, 0.97, 0.26, 0.98]], [[0, 0, -0.16, 0, 0.16, 0], [0.55, 0.52, -0.36, 0.5, 0.36, 0.55], [1, 1, -0.2, 0.93, 0.2, 0.95]]];

export const princessTree = {
  name: 'Princess Tree',
  latin: 'Paulownia tomentosa',
  bark: 'princess_tree_albedo.png',
  leaf: 'princess_tree_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.7, // metres of real bark the tile covers
  controls: [...broadleafControls.map((c) => ({ ...c, ...RANGES[c.key] })), ...panicles, season],
  bloomStalks: {
    map: 'princess_tree_flowers', columns: 10, parts: { petal: [0, 1, 3], tube: [3, 1], bud: [4, 1], faded: [5, 1], fruit: [6, 2], stalk: [8, 1], centre: [9, 1] }, kinds: 16, upright: 0.8, close: 0.5, above: 3.2,
    head: {
      form: 'cone', count: 28, radius: 0.04, height: 0.31, widest: 0.16, foot: 0.85, tip: 0.35, stalk: 0.04, thick: 0.0044, core: 0, tight: 0.55, jitter: 0.2, up: -0.7, pedicels: 'always', order: 'foot',
      flower: { tube: { long: 0.046, wide: 0.024, foot: 0.36, part: 'tube' }, cup: { long: 0.017, wide: 0.0175, lobes: 5 }, layers: [{ n: 5, long: 0.025, wide: 0.027, open: [38, 92], cup: 0.22 }],
        near: { tube: { long: 0.046, wide: 0.024, foot: 0.36, part: 'tube', sides: 5 }, layers: [{ n: 5, long: 0.025, wide: 0.026, open: [22, 108], cup: 0.3, each: true, vary: 0.9, curl: 16, wrap: [0.8, 0], deep: 0.6, soft: 0.14, across: [2, 2, 3], nets: LIPS }] } },
      bud: { long: 0.015, wide: 0.0115, young: 0.8 }, fruit: { long: 0.036, wide: 0.026, columns: true, nod: 0.15, rows: [[0, 0.35], [0.4, 1], [0.8, 0.7], [1, 0.06]] }, spread: 0.36, fruitSet: 0.55,
    },
  },
  foliage: {
    transmit: [0.154, 0.225, 0.025], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 0.7, clusterSizeVar: 0.25, clusterQuads: 1,
    // Every card is one leaf at life size on its own long stalk, bent along and across. In pairs, each pair across the last, and hanging.
    pictures: [{ uv: LEAF, widthRatio: 0.6004, size: 1, share: 1 }, { uv: MIRROR, widthRatio: 0.6004, size: 0.94, share: 1 }], leafUV: LEAF, widthRatio: 0.6004,
    tint: 0xffffff, leavesPerBranch: 18, size: 0.33, sizeVar: 0.28, quads: 1, taper: 0,
    blade: { fold: 15, curl: 26, rows: 1 },
    whorlSize: 2, startFrac: 0.12, downAngle: 60, downAngleV: 14, droop: 42, droopV: 16, bend: 0, level: 0.3,
    lengthScaled: 1, trunkClearRadius: 0.6,
    bloomShare: 0.12, bloomStage: 0.86, fruitSet: 0.55,
  },
  params: {
    scale: 11.5, scaleV: 1.6, levels: 4, ratio: 0.0165, ratioPower: 1.12 /* stout to the last twig */,
    baseSize: 0.2, shape: 8, crown: [0.84, 1, 1, 0.94, 0.78, 0.46], flare: 0.3,
    baseSplitAngle: 16, attractionUp: 0.35, attractionUpMinLevel: 2,
    //          trunk  limb   bough  twig
    length:    [1.0,  0.4,   0.36,  0.3], lengthV: [0, 0.07, 0.1, 0.06],
    lengthAbsolute: [null, null, null, 0.62], lengthAbsoluteV: [0, 0, 0, 0.16], lengthMin: [0, 1.2, 0.5, 0.3],
    taper:     [0.93, 0.86,  0.8,   0.62], curveRes: [16, 9, 4, 2],
    curve:     [6,    -24,   10,    8],   curveBack: [0, 44, 0, 0], curveV: [14, 40, 60, 40], // limbs that sway as they climb
    downAngle: [0,    66,    52,    50],  downAngleV: [0, 9, 14, 14], downAngleProgress: [0, -30, -6, 0],
    rotate:    [0,    137.5, 140,   140], rotateV: [0, 24, 28, 25],
    branches:  [0,    21,    9,     6],   radialSegments: [14, 8, 4, 3],
    branchStart: [0, 0.2, 0.28, 0.22], branchEnd: [1, 0.95, 0.98, 0.98], branchDistPower: [1, 1.1, 0.8, 0.85], branchJitter: [0, 0.03, 0.04, 0.03],
    branchSpacing: [0, 0, 0.42, 0.27], branchMin: [0, 0, 3, 2],
  },
};
