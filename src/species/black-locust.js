// Black locust (Robinia pseudoacacia) — a pioneer of dry hills in the Appalachians, at home by now along roads, railways and wood edges all over the world,
// 15-22 m. A trunk that leans, often two or three from one root, and few heavy limbs that never keep a direction: they turn off at an angle, come back, and
// end in long thin shoots that zigzag from leaf to leaf, a pair of thorns at every leaf's foot. The crown is light, a quarter to a third of it is sky. The bark
// is ropes, three to four centimetres wide, that part and join again in long rhombs. The leaves are feathers of 11 to 19 blunt leaflets, blue-green above,
// late to come and early to go; in May white clusters hang among the young ones, from June on flat pods in bunches, green, then brown, and dark on the bare
// tree until spring. Leaves, flowers, pods, thorns and bark from photographs of the real tree (scripts/texture/recipes/black_locust_*.json); the bunches
// of pods are grown by scripts/make_pods.py.

import { shootControls } from './broadleaf-controls.js';

// All pictures in one atlas (scripts/texture/hanging_shoots.py, recipes/black_locust_shoots.json), everything at its real size: [u0, v0, u1, v1],
// width / length, metres, share of leaf. Three leafy branchlets as seen from the side, their leaves 15 to 25 cm long, arching over and hanging.
const SIZE = 0.47;
const at = ([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover });
const SHOOTS = [
  [[0.00488, 0.67188, 0.43213, 0.99512], 1.3211, 0.558, 0.169], [[0.44238, 0.67188, 0.87012, 0.98047], 1.3863, 0.502, 0.178],
  [[0.00488, 0.33887, 0.43262, 0.62207], 1.5109, 0.49, 0.203],
].map(at);
// A shoot that hangs, its leaves along it: at the ends of the outer twigs.
const HANGING = at([[0.01904, 0.00488, 0.14209, 0.3291], 0.3798, 0.704, 0.192]);
const IN_FLOWER = { ...at([[0.44238, 0.33887, 0.87012, 0.65137], 1.3686, 0.468, 0.165]), flower: true }; // May: young leaves, hung with clusters of white flowers
const TURNING = at([[0.16602, 0.00488, 0.57568, 0.32227], 1.2914, 0.564, 0.14]);   // September: half its leaves a dull yellow
const BARE = at([[0.58545, 0.00488, 0.78516, 0.2749], 0.7396, 0.624, 0.035]);        // winter: the zigzag and its thorns
const LAST_YEARS = { ...at([[0.79541, 0.00488, 0.99512, 0.27344], 0.7435, 0.617, 0.071]), flower: true };  // and the same with the pods still on it
const CLUSTER = at([[0.88379, 0.77051, 0.99121, 0.99512], 0.4779, 0.171, 0.305]);   // one cluster of flowers alone, 16 cm
const PODS = [[[0.87988, 0.62402, 0.99512, 0.72119], 1.1838, 0.204, 0.121], [[0.87988, 0.47754, 0.99512, 0.57373], 1.1981, 0.205, 0.165], [[0.87988, 0.33887, 0.99512, 0.43994], 1.1417, 0.206, 0.181]].map(at); // bunches of pods on a twig: June, September, winter

// What grows on twigs beside the leaves (foliage.accents): size in metres.
const one = ({ uv, widthRatio, size }, more) => ({ uv, widthRatio, size: size * SIZE, sizeVar: 0.16, quads: 1, ...more });
const sprays = one(HANGING, { leafy: true, chance: 0.42, perBranch: 1, startFrac: 0.72, downAngle: 24, downAngleV: 12, droop: 66, droopV: 16 });
const clusters = one(CLUSTER, { chance: 0.42, perBranch: 2, startFrac: 0.2, crowd: 0.4, downAngle: 60, downAngleV: 20, droop: 180, droopV: 0, quads: 2 });
const dead = one(BARE, { leafy: true, chance: 0.07, perBranch: 1, startFrac: 0.82, downAngle: 22, downAngleV: 12, droop: 6, droopV: 10 }); // (a few twigs die every year, and stand out of the crown bare)
const laden = (k, chance) => one(PODS[k], { chance, perBranch: 2, startFrac: 0.3, crowd: 0.5, downAngle: 42, downAngleV: 14, droop: -180, droopV: 0 });

// Near by the pods are meshes, bunches of three to seven, hung from the pictured shoots where they show.
const BUNCHES = {
  mesh: 'black_locust_pods.glb', outside: 0.72, maxCount: 70, scaleVar: 0.14, tiltVar: 9, weight: 1, fine: 8, gather: { n: [1, 3], within: 0.6 }, together: [3, 1],
  forms: { pods_a: 3, pods_b: 4, pods_c: 1.4 }, light: { pods_a: 'pods_a_light', pods_b: 'pods_b_light', pods_c: 'pods_c_light' }, far: { pods_a: 'pods_a_far', pods_b: 'pods_b_far', pods_c: 'pods_c_far' },
  seats: [
    [[0.557, 0.367, 0.027, 0.138], [0.588, 0.492, 0.041, 0.132], [0.628, 0.612, 0.03, 0.136], [0.67, 0.73, 0.037, 0.133], [0.393, 0.326, -0.072, 0.105], [0.321, 0.416, -0.073, 0.102], [0.248, 0.479, -0.076, 0.098], [0.645, 0.476, 0.078, 0.097], [0.712, 0.551, 0.081, 0.094], [0.776, 0.61, 0.076, 0.102], [0.596, 0.4, 0.057, 0.105], [0.643, 0.481, 0.059, 0.103], [0.694, 0.542, 0.062, 0.1], [0.519, 0.601, -0.066, 0.102], [0.477, 0.676, -0.077, 0.092], [0.433, 0.737, -0.065, 0.107]],
    [[0.441, 0.407, -0.026, 0.155], [0.407, 0.546, -0.045, 0.146], [0.363, 0.68, -0.057, 0.138], [0.309, 0.807, -0.067, 0.129], [0.591, 0.37, 0.093, 0.089], [0.676, 0.462, 0.103, 0.067], [0.755, 0.538, 0.102, 0.073], [0.328, 0.506, -0.087, 0.102], [0.257, 0.588, -0.096, 0.085], [0.191, 0.654, -0.104, 0.065], [0.397, 0.436, -0.057, 0.118], [0.345, 0.521, -0.078, 0.1], [0.295, 0.596, -0.094, 0.077], [0.476, 0.665, 0.055, 0.13], [0.528, 0.74, 0.068, 0.115], [0.578, 0.8, 0.091, 0.081]],
    [[0.588, 0.383, 0.05, 0.144], [0.631, 0.511, 0.057, 0.138], [0.682, 0.632, 0.071, 0.122], [0.739, 0.746, 0.081, 0.107], [0.408, 0.351, -0.068, 0.124], [0.33, 0.45, -0.071, 0.122], [0.254, 0.525, -0.081, 0.107], [0.656, 0.47, 0.075, 0.114], [0.715, 0.557, 0.075, 0.11], [0.774, 0.622, 0.069, 0.116], [0.528, 0.604, -0.081, 0.106], [0.48, 0.69, -0.084, 0.1], [0.43, 0.757, -0.074, 0.117], [0.505, 0.422, -0.034, 0.136], [0.474, 0.524, -0.052, 0.121], [0.442, 0.609, -0.073, 0.096]],
  ],
};
const pods = (skin, more) => ({ ...BUNCHES, skin: [skin / 3, 0], ...more });
const NONE = pods(0, { maxCount: 0 });

const YEAR = [
  { fruit: NONE, on: [dead, clusters], wears: [{ ...IN_FLOWER, share: 3 }, ...SHOOTS.map((p) => ({ ...p, size: p.size * 0.78 }))], thin: 0.85 },
  { fruit: pods(0), on: [sprays, dead, laden(0, 0.42)] },
  { fruit: pods(1), on: [sprays, dead, laden(1, 0.55)], wears: [...SHOOTS, { ...TURNING, share: 1.3 }], thin: 0.92 },
  { fruit: pods(2), on: [laden(2, 0.3)], wears: [{ ...LAST_YEARS, share: 1.4 }, BARE], thin: 0.12, stand: { droop: -170, droopV: 6 } }, // (upright, so that the pods in the picture hang)
];
const season = {
  key: 'season', name: 'Season', dropdown: { 'May: in flower': 0, 'June: green pods': 1, 'September: brown pods, first yellow leaves': 2, 'Winter: bare, the pods still on it': 3 },
  get: (s) => s.foliage?.month ?? 1,
  set: (s, v) => {
    const { fruit, on, wears = SHOOTS, thin = 1, stand } = YEAR[Number(v)];
    s.fruit = fruit; if (!s.foliage) return;
    Object.assign(s.foliage, { month: Number(v), accents: on, pictures: wears, leafUV: wears[0].uv, widthRatio: wears[0].widthRatio, fullness: s.foliage.fullness * thin }, stand);
  },
};
// How heavily it flowers and bears against a usual year: 0 a young tree, or one in shade, without any.
const crop = {
  key: 'crop', name: 'Flowers and pods', min: 0, max: 2, step: 0.05, get: () => 1,
  set: (s, v) => {
    s.fruit = { ...s.fruit, maxCount: Math.round(s.fruit.maxCount * v) };
    if (!s.foliage) return;
    s.foliage.pictures = s.foliage.pictures.map((p) => (p.uv === IN_FLOWER.uv || p.uv === LAST_YEARS.uv ? { ...p, share: p.share * v } : p)).filter((p) => (p.share ?? 1) > 0);
    s.foliage.accents = s.foliage.accents.map((a) => (a.uv === HANGING.uv || a.uv === BARE.uv ? a : { ...a, chance: Math.min(1, a.chance * v) })).filter((a) => a.chance > 0);
  },
};
const RANGES = {
  height: { min: 5, max: 27 }, levels: { min: 3, max: 4 }, branchDensity: { min: 3, max: 14 }, branchAngle: { min: 30, max: 100 }, leafSize: { name: 'Shoot size (m)', min: 0.28, max: 0.75 }, fullness: { min: 0.6, max: 5 },
  gnarliness: { // how far trunk, limbs and boughs stray from a straight way, all at once: 1 as in most photographs
    name: 'How crooked', min: 0, max: 1.6, step: 0.05, get: () => 1,
    set: ({ params: p }, v) => { p.curveV = p.curveV.map((d) => d * v); p.curveBack = p.curveBack.map((d) => d * v); p.swing = p.swing.map((d) => d * v); },
  },
};

export const blackLocust = {
  name: 'Black Locust',
  latin: 'Robinia pseudoacacia',
  bark: 'black_locust_albedo.png',
  leaf: 'black_locust_shoots_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.25, // the bark tile covers 1.25 m of real bark (bark_from_photos.py)
  tileThin: 0.6,       // the ropes are narrower on the limbs
  barkLayers: { young: 0.9, youngBelow: [0.02, 0.06], youngColor: [0.09, 0.062, 0.043] }, // twigs and young limbs smooth, brown
  controls: [...shootControls.map((c) => ({ ...c, ...RANGES[c.key] })), season, crop],
  fruit: YEAR[1].fruit,
  foliage: {
    mode: 'leaves', clustersPerBranch: 2, clusterSize: 1, clusterSizeVar: 0.25, clusterQuads: 2,
    // Every card is a branchlet with its leaves at life size, turned up to the sky, so that the leaves in the picture hang. No tint: the picture has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio, blade: { fold: -30, curl: 0, rows: 1 }, edge: [0.2, 0.4],
    tint: 0xffffff, transmit: [0.74, 0.685, 0.726], fullness: 1.7, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, startFrac: 0.1, crowd: 0.3,
    downAngle: 46, downAngleV: 16, droop: -70, droopV: 18, bend: 0, whorlSize: 1,
    trunkClearRadius: 0.8, lengthScaled: 1, month: 1,
    accents: YEAR[1].on,
  },
  params: {
    youth: { flowers: 0.16, side: 1.4 }, // (it flowers from its sixth year on: core/grow-up.js)
    scale: 17.5, scaleV: 2, levels: 4, ratio: 0.0185, ratioPower: 1.25,
    baseSize: 0.3, shape: 8, crown: [0.5, 0.82, 1, 0.98, 0.84, 0.5] /* its outline from foot to top, off photographs */, flare: 0.45, foot: { height: 0.7, spread: 0.42, ribs: 0.85, roots: 7 }, attractionUp: 0.25,
    parting: { starts: [0.27, 0.38], ends: [0.44, 0.62], into: [2, 3], more: 1, share: [0.55, 1.6], again: [[0.2, 0.36], [0.48, 0.66]], angle: 56, angleV: 20, uneven: 0.6, keep: 0.84, clear: 2.6 }, // few heavy limbs
    baseSplits: 0, baseSplitAngle: 12,
    //          trunk  limb   bough  twig
    length:    [1.0,  0.34,  0.24,  0.4], lengthV: [0, 0.07, 0.07, 0.08],
    lengthAbsolute: [null, null, null, 0.75], lengthAbsoluteV: [0, 0, 0, 0.2], lengthMin: [0, 0, 0.8, 0.4],
    lengthScaleBase: [1, 1, 1.5, 1], lengthScaleTip: [1, 1, 0.6, 1],
    taper:     [1.0,  1.0,   1.0,   1.0], curveRes: [16, 8, 4, 2], bendEvery: [null, 0.95, 0.5, null],
    curve:     [5,    24,    10,    0],   curveBack: [0, -40, 0, 0], curveV: [24, 62, 62, 40],
    wander: [0.55, 0.62, 0.3, 0], swing: [7, 0, 0, 0], // the trunk leans and stands fairly straight; from the first fork on nothing does
    downAngle: [0,    66,    58,    52],  downAngleV: [0, 14, 20, 18], downAngleProgress: [0, -44, 0, 0],
    rotate:    [0,    137,   140,   140], rotateV: [0, 34, 34, 30],
    branches:  [0,    6,     14,    12],   radialSegments: [16, 9, 5, 3],
    branchSpacing: [0, 0, 0.62, 0.35], branchMin: [0, 0, 2, 3], branchStart: [0, 0.2, 0.28, 0.2], branchEnd: [1, 0.97, 0.985, 0.98],
  },
};
