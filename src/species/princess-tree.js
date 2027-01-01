// Princess tree (Paulownia tomentosa): from China, and long at home on the roadsides, river banks and burnt slopes of eastern America: a broad, open dome on few
// stout, sinuous limbs, with the largest leaves of any tree there, soft hearts of a hand's length and more, in pairs on long stalks. In April, before they come,
// upright panicles of violet bells out of cups of golden felt stand at the twigs' ends; sticky green capsules follow, and hang on, brown and open, for years.
//
// Leaf and bark are cut from photographs (scripts/texture/recipes/princess_tree_single.json, princess_tree_bark.json); every panicle grows from the tree's own
// seed (core/flower-heads.js, flower-bells.js): bells that hang from felted cups, cut from photographs with their own outline (princess_tree_flowers.json).
import { broadleafControls } from './broadleaf-controls.js';
import { flowerControls } from './flower-controls.js';

const LEAF = [0.2061, 0, 0.8018, 0.9922];
const MIRROR = [LEAF[2], LEAF[1], LEAF[0], LEAF[3]];

// The year: bells on bare wood, the summer's leaves with a few panicles of capsules, the bare winter tree with its brown ones. The dials for the panicles keep
// their meaning in each: how many a summer's tree bears, and in April every twig: then the whole crown is violet.
const season = {
  key: 'season', name: 'Season', dropdown: { 'April: in flower': 0, Summer: 1, Winter: 2 },
  get: (s) => (s.foliage?.leavesPerBranch > 0 ? 1 : (s.foliage?.bloomStage ?? 1) < 0.8 ? 0 : 2),
  set: (s, v) => {
    if (Number(v) === 1 || !s.foliage) return; const f = s.foliage;
    Object.assign(f, { leavesPerBranch: 0, ...(Number(v) ? { bloomStage: 1, bloomShare: Math.min(1, f.bloomShare * 1.4) } : { bloomStage: 0.44, bloomShare: Math.min(1, f.bloomShare * 8.4) }) });
  },
};
const panicles = flowerControls({ twigs: 'Twigs with a panicle', fruit: 'Capsules set', bloomShare: [0, 0.4], tree: 2.8 }).filter((c) => c.key !== 'bloomStage');
const RANGES = { height: { min: 4, max: 20 }, branchDensity: { min: 5, max: 30 }, leafSize: { name: 'Leaf size, with its stalk (m)', min: 0.15, max: 0.6 }, leavesPerBranch: { max: 20 } };

// The pieces of a panicle (recipes/princess_tree_flowers.json, printed by scripts/texture/flower_pieces.py): where each is in the picture, how large its card is (mm), where that is folded, where
// the piece's foot stands on it, how long and how wide the piece itself is.
const q = (uv, mm, mid, foot, long, wide) => ({ uv, mm, mid, foot, long, wide });
const PIECES = {
  bell: {
    front: [q([0.00293, 0.50195, 0.12598, 0.99414], [39.37, 78.9], [0.502, 0.663], 12.14, 52, 33.73), q([0.13184, 0.50977, 0.27637, 0.99414], [46.3, 77.58], [0.438, 0.731], 13.13, 49, 31.85)],
    side: [q([0.38184, 0.55859, 0.49805, 0.99414], [37.06, 69.71], [0.433, 0.691], 13.08, 42, 25.67), q([0.50391, 0.5957, 0.63574, 0.99414], [42.19, 63.86], [0.442, 0.646], 10.86, 37, 32.41)],
  },
  closed: {
    all: [q([0.28223, 0.54102, 0.37598, 0.99414], [29.85, 72.35], [0.661, 0.746], 19.2, 46, 17.01)],
  },
  mouth: {
    all: [q([0.50391, 0.20312, 0.88672, 0.58398], [85.33, 42.33], [0.622, 0.628], 3.64, 37, 51.57)],
  },
  cup: {
    all: [q([0.13184, 0.26367, 0.25, 0.49805], [18.65, 18.46], [0.534, 0.723], 4.09, 12, 11.18), q([0.28223, 0.27734, 0.40527, 0.5293], [19.4, 19.87], [0.408, 0.681], 3.58, 12, 11.76)],
  },
  bud: {
    all: [q([0.00293, 0.08398, 0.09863, 0.26758], [15.14, 14.47], [0.519, 0.432], 1.71, 10, 9.62)],
  },
  strip: {
    tube: [q([0.89258, 0.38867, 0.99121, 0.66992], [28, 40])],
    felt: [q([0.41113, 0.20117, 0.48145, 0.32422], [16, 14])],
    green: [q([0.41113, 0.33594, 0.4873, 0.54688], [26, 36])],
    brown: [q([0.00293, 0.2793, 0.0791, 0.49023], [26, 36])],
    stalk: [q([0.89258, 0.68164, 0.91992, 0.99414], [7, 40])],
    axis: [q([0.92578, 0.69727, 0.95703, 0.99414], [8, 38])],
  },
  crowd: {
    all: [q([0.89258, 0.17188, 0.95605, 0.37695], [130, 210])],
  },
};

export const princessTree = {
  name: 'Princess Tree',
  latin: 'Paulownia tomentosa',
  bark: 'princess_tree_albedo.png',
  leaf: 'princess_tree_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.7, // metres of real bark the tile covers
  controls: [...broadleafControls.map((c) => ({ ...c, ...RANGES[c.key] })), ...panicles, season],
  bloomStalks: {
    map: 'princess_tree_flowers', cut: 0.45, colours: ['violet'], pieces: PIECES, kinds: 16, upright: 0.8, perTwig: 1.7, aside: 0.7, close: 0.4, above: 2.8, high: 5.5,
    head: { // (a panicle of a hand's width and a foot and more in length; a shoot bears one at its end and often another below it)
      form: 'cone', count: 42, tiers: 9, radius: 0.096, height: 0.44, core: 0.66, widest: 0.16, foot: 0.9, tip: 0.32, stalk: 0.04, thick: 0.0032, tight: 0.55, jitter: 0.2, up: 0.1, hang: 0.76, order: 'foot',
      flower: { long: 0.056, layers: [] }, fruit: { long: 0.036, wide: 0.026, nod: 0.15, rows: [[0, 0.3], [0.26, 0.9], [0.55, 0.96], [0.84, 0.52], [1, 0.03]] }, spread: 0.36, fruitSet: 0.55,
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
    youth: { flowers: 0.2, side: 1.4, stout: 1.8, leaf: 1.5 }, // (it flowers from its eighth year on: core/grow-up.js)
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
