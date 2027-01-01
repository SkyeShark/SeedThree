// Shagbark hickory (Carya ovata) — of the dry slopes and old pastures of eastern North America, 20-28 m, and known by its trunk from afar: grey plates of bark, a foot and
// more long and a hand wide, held at their upper end or their middle, their lower ends swinging free, one over the other like the shingles of a neglected roof. Those plates
// are geometry (src/core/bark-plates.js), grown from the seed in the outlines of photographed ones (shagbark-hickory-plates.js), and they lie in the bark's picture as well, so
// that a trunk keeps its pattern where the mesh lets them go; wood under a hand's breadth and all young wood is smooth and grey. A straight trunk that can be followed far up,
// clear for a third of its height, limbs stout and crooked, the lowest level or sinking with their ends turned up again, an oblong, open, uneven crown. Leaves 20 to 35 cm long,
// of five leaflets, the outer three the larger, crowd at the ends of stout shoots. In May they hang half shut over the curled, rose-red scales of their buds, and catkins hang in
// threes; in September round nuts in green husks with four seams; in October the whole tree is golden; in winter every twig ends in one big scaly bud. All of it from photographs
// of the real tree (scripts/texture/recipes/shagbark_hickory_*.json); the nuts are made by scripts/make_husked_nuts.py.

import { shootControls } from './broadleaf-controls.js';
import PLATES from './shagbark-hickory-plates.js';

// All pictures in one atlas (scripts/texture/hanging_shoots.py, recipes/shagbark_hickory_shoots.json), everything at its real size: [u0, v0, u1, v1],
// width / length, metres, share of leaf. Three leafy branchlets as seen from the side, their leaves spreading and hanging from the ends of their stalks.
const SIZE = 0.6;
const at = ([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover });
const SHOOTS = [
  [[0.00684, 0.63379, 0.48145, 0.99512], 1.3129, 0.638, 0.223], [[0.49756, 0.63379, 0.99023, 0.99512], 1.3642, 0.63, 0.223],
  [[0.00488, 0.29199, 0.4834, 0.58154], 1.6538, 0.513, 0.223],
].map(at);
// A shoot that hangs, its leaves along it: at the ends of the outer twigs.
const HANGING = at([[0.52344, 0.29199, 0.69727, 0.62402], 0.5231, 0.569, 0.284]);
const YOUNG = at([[0.00488, 0.00488, 0.30762, 0.20801], 1.4897, 0.423, 0.127]);      // May: tufts of leaves still half shut, over the scales of their buds
const CATKINS = at([[0.31738, 0.00488, 0.42969, 0.2666], 0.4291, 0.143, 0.319]);      // threes of catkins, 10 to 12 cm
const GOLDEN = [[[0.43945, 0.00488, 0.74219, 0.19629], 1.5799, 0.493, 0.213], [[0.7373, 0.29199, 0.99512, 0.50732], 1.1965, 0.559, 0.217]].map(at); // October
const BARE = [[[0.75195, 0.00488, 0.88867, 0.26318], 0.5291, 0.455, 0.041], [[0.89844, 0.00488, 0.99512, 0.22461], 0.4397, 0.437, 0.049]].map(at);    // winter

// What grows on twigs beside the leaves (foliage.accents): size in metres.
const one = ({ uv, widthRatio, size }, more) => ({ uv, widthRatio, size: size * SIZE, sizeVar: 0.16, quads: 1, ...more });
const sprays = one(HANGING, { leafy: true, chance: 0.4, perBranch: 1, startFrac: 0.7, downAngle: 26, downAngleV: 12, droop: 60, droopV: 16 });
const catkins = one(CATKINS, { chance: 0.55, perBranch: 2, startFrac: 0.35, crowd: 0.4, downAngle: 60, downAngleV: 20, droop: 180, droopV: 0, quads: 2 });

// Near by the nuts are meshes, one or two at the end of a pictured shoot, in the midst of its leaves; here and there one that has split. Where on each picture: [u, v] and the way the twig runs.
const NUTS = {
  mesh: 'shagbark_hickory_nuts.glb', outside: 0.75, maxCount: 54, scaleVar: 0.1, tiltVar: 9, weight: 0.45, lean: [15, 75], fine: 8, gather: { n: [1, 2], within: 0.7 }, together: [1],
  light: { one: 'one_light', two: 'two_light', open: 'open_light' }, far: { one: 'one_far', two: 'two_far', open: 'open_far' },
};
const IN_LEAF = [
  [[0.621, 0.717, 0.02, 0.086], [0.607, 0.647, 0.021, 0.085], [0.257, 0.473, -0.035, 0.02], [0.284, 0.456, -0.037, 0.015], [0.762, 0.589, 0.03, 0.018], [0.473, 0.656, -0.014, 0.022], [0.758, 0.335, 0.032, 0.005], [0.663, 0.684, 0.013, 0.021]],
  [[0.327, 0.713, -0.029, 0.081], [0.352, 0.65, -0.031, 0.081], [0.719, 0.5, 0.037, 0.016], [0.69, 0.488, 0.033, 0.027], [0.197, 0.539, -0.032, 0.02], [0.511, 0.638, 0.013, 0.026], [0.255, 0.47, -0.026, 0.025], [0.299, 0.684, -0.016, 0.017]],
  [[0.684, 0.789, 0.031, 0.09], [0.662, 0.715, 0.03, 0.09], [0.298, 0.606, -0.033, 0.03], [0.324, 0.582, -0.035, 0.024], [0.728, 0.656, 0.021, 0.023], [0.774, 0.477, 0.033, 0.015], [0.525, 0.784, -0.013, 0.028]],
];
const IN_GOLD = [
  [[0.631, 0.905, 0.022, 0.108], [0.246, 0.624, -0.035, 0.033], [0.773, 0.756, 0.032, 0.021], [0.476, 0.833, -0.015, 0.031]],
  [[0.348, 0.797, -0.028, 0.093], [0.732, 0.624, 0.039, 0.028], [0.233, 0.715, -0.026, 0.032]],
];
const NONE = { ...NUTS, forms: { one: 1 }, seats: IN_LEAF, maxCount: 0 };
const GREEN = { ...NUTS, forms: { one: 5, two: 4, open: 0.7 }, seats: IN_LEAF, skin: [0, 0] };
const BROWN = { ...NUTS, forms: { one: 1, open: 3 }, seats: IN_GOLD, skin: [0.5, 0], maxCount: 18, fine: 6 };

const YEAR = [
  { fruit: NONE, on: [catkins], wears: [YOUNG], thin: 0.34 },
  { fruit: NONE, on: [sprays] },
  { fruit: GREEN, on: [sprays], thin: 0.84 },
  { fruit: BROWN, on: [], wears: GOLDEN, thin: 0.73 },
  { fruit: NONE, on: [], wears: BARE, stand: { fullness: null, leavesPerBranch: 3, lengthScaled: 0, startFrac: 0.3, crowd: 1.6, quads: 2, downAngle: 46, downAngleEnd: 12, downAngleV: 12, droop: -14, droopV: 12, blade: null } }, // (every twig runs out into one, and its bud)
];
const season = {
  key: 'season', name: 'Season', dropdown: { 'May: leaves unfolding, catkins': 0, 'June: in full leaf': 1, 'September: nuts': 2, 'October: golden': 3, 'Winter: bare': 4 },
  get: (s) => s.foliage?.month ?? 1,
  set: (s, v) => {
    const { fruit, on, wears = SHOOTS, thin = 1, stand } = YEAR[Number(v)];
    s.fruit = fruit; if (!s.foliage) return;
    Object.assign(s.foliage, { month: Number(v), accents: on, pictures: wears, leafUV: wears[0].uv, widthRatio: wears[0].widthRatio, fullness: s.foliage.fullness * thin }, stand);
  },
};
// How heavily it flowers and bears against a usual year: a hickory's good years come one in two or three.
const crop = {
  key: 'crop', name: 'Catkins and nuts', min: 0, max: 2, step: 0.05, get: () => 1,
  set: (s, v) => {
    s.fruit = { ...s.fruit, maxCount: Math.round(s.fruit.maxCount * v) };
    if (s.foliage) s.foliage.accents = s.foliage.accents.map((a) => (a.uv === CATKINS.uv ? { ...a, chance: Math.min(1, a.chance * v) } : a)).filter((a) => a.chance > 0);
  },
};
// The plates of bark that stand off its trunk and limbs: 0 none, as on a young tree; 1 as most old ones; 2 the wildest.
const shaggy = { key: 'shaggy', name: 'How shaggy', min: 0, max: 2, step: 0.05, get: (s) => s.loosePlates?.shag ?? 1, set: (s, v) => { s.loosePlates = { ...s.loosePlates, shag: v }; } };
const RANGES = {
  height: { min: 6, max: 32 }, levels: { min: 3, max: 4 }, branchDensity: { min: 6, max: 26 }, branchAngle: { min: 45, max: 115 }, leafSize: { name: 'Shoot size (m)', min: 0.35, max: 0.85 }, fullness: { min: 0.6, max: 5 },
  gnarliness: { // how far limbs and boughs stray from a straight way: 1 as in most photographs
    name: 'How crooked', min: 0, max: 1.6, step: 0.05, get: () => 1,
    set: ({ params: p }, v) => { p.curveV = p.curveV.map((d) => d * v); p.curveBack = p.curveBack.map((d) => d * v); p.swing = p.swing.map((d) => d * v); },
  },
};

export const shagbarkHickory = {
  name: 'Shagbark Hickory',
  latin: 'Carya ovata',
  bark: 'shagbark_hickory_albedo.png',
  leaf: 'shagbark_hickory_shoots_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.5, // the bark tile covers 1.5 m of real bark (bark_from_photos.py)
  tileThin: 0.5,      // the plates are smaller on the limbs
  barkLayers: { young: 0.9, youngBelow: [0.02, 0.055], youngColor: [0.17, 0.155, 0.135] }, // twigs and young limbs smooth, grey
  loosePlates: { shapes: PLATES, tile: 1.5 },
  controls: [...shootControls.map((c) => ({ ...c, ...RANGES[c.key] })), shaggy, season, crop],
  fruit: YEAR[1].fruit,
  foliage: {
    mode: 'leaves', clustersPerBranch: 2, clusterSize: 1, clusterSizeVar: 0.25, clusterQuads: 2,
    // Every card is a branchlet with its leaves at life size, turned up to the sky, so that the leaves in the picture hang. No tint: the picture has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio, blade: { fold: -26, curl: 0, rows: 1 }, edge: [0.26, 0.48],
    tint: 0xffffff, transmit: [0.851, 0.516, 0.26], fullness: 2.75, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, startFrac: 0.05, crowd: 0.15,
    downAngle: 44, downAngleV: 18, droop: -58, droopV: 24, bend: 0, whorlSize: 1,
    trunkClearRadius: 0.8, lengthScaled: 1, month: 1,
    accents: YEAR[1].on,
  },
  params: {
    youth: { flowers: 0.38 }, // (nuts from its fortieth year on: core/grow-up.js)
    scale: 23.6, scaleV: 1.5, levels: 4, ratio: 0.0138, ratioPower: 1,
    baseSize: 0.27, shape: 8, crown: [0.62, 0.9, 1, 1, 0.96, 0.82, 0.5] /* its outline from foot to top, off photographs */, flare: 0.35, foot: { height: 0.7, spread: 0.34, ribs: 0.7, roots: 6 },
    decurrentTrunk: true, decurrentTrunkExtension: 0.006, baseSplits: 0, attractionUp: 0.3,
    //          trunk  limb   bough  twig
    length:    [1,     0.265, 0.34,  0.4], lengthV: [0, 0.07, 0.08, 0.06],
    lengthAbsolute: [null, null, null, 0.6], lengthAbsoluteV: [0, 0, 0, 0.16], lengthMin: [0, 1.6, 0.8, 0.35],
    lengthScaleBase: [1, 1, 1.35, 1], lengthScaleTip: [1, 1, 0.6, 1],
    taper:     [0.92,  1,     0.9,   0.5], curveRes: [18, 9, 5, 1], bendEvery: [null, 0.95, 0.5, null], // (the twigs stout to their ends, and straight)
    curve:     [2,     16,    8,     0],   curveBack: [0, -40, 0, 0], curveV: [9, 52, 56, 36],
    wander: [0.4, 0.55, 0.35, 0], swing: [3, 0, 0, 0],
    downAngle: [0,     92,    54,    50],  downAngleV: [0, 12, 18, 16], downAngleProgress: [0, -56, 0, 0], // the lowest limbs level or sinking, the upper ones steep
    rotate:    [0,     137.5, 140,   140], rotateV: [0, 30, 32, 30],
    branches:  [0,     19,    16,    16],  radialSegments: [16, 9, 5, 3],
    branchSpacing: [0, 0, 0.46, 0.24], branchMin: [0, 0, 3, 2], branchStart: [0, 0.27, 0.2, 0.18], branchEnd: [1, 0.955, 0.985, 0.98], branchJitter: [0, 0.022, 0.03, 0.02],
  },
};
