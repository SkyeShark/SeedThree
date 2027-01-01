// Black cherry (Prunus serotina) — the wild cherry of the woods, wood edges and old fields of eastern North America, 15-22 m. A trunk that
// is seldom straight, clean for its lower third at a wood's edge, higher in the wood; few limbs, sinuous and unequal, climbing out of it into a
// ragged, open oval whose outer twigs hang. Shoots rise aslant and arch over; the leaves stand on them one by one, narrow, pointed, shining
// dark green, each folded up along its midrib and bent like a sickle until its tip hangs. The bark is its face: grey-brown to nearly black,
// broken into small thick scales that curl off the trunk at their edges; on limbs and young stems smooth, dark red-brown, ringed with pale
// pores. White spikes in May, then hanging strings of small berries, green in June, red in July, black in late August. Textures cut from
// photographs of the real tree (scripts/texture/recipes/black_cherry_*.json); the berries are grown by scripts/make_berry_strings.py.

import { shootControls } from './broadleaf-controls.js';

// All pictures in one atlas (scripts/texture/hanging_shoots.py, recipes/black_cherry_shoots.json), everything at its real size: [u0, v0, u1, v1],
// width / length, metres, share of leaf. Four leafy branchlets as seen from the side, their leaves 9 to 12 cm with their stalks, hanging plumb.
const SIZE = 0.52;
const at = ([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover });
const SHOOTS = [
  [[0.00488, 0.67188, 0.43262, 0.98682], 1.3589, 0.528, 0.216], [[0.44238, 0.67188, 0.87012, 0.99219], 1.3347, 0.53, 0.204],
  [[0.00488, 0.33887, 0.43262, 0.6377], 1.4323, 0.501, 0.211], [[0.44238, 0.33887, 0.87012, 0.61377], 1.5567, 0.467, 0.207],
].map(at);
const OCTOBER = at([[0.16602, 0.00488, 0.57568, 0.31641], 1.3159, 0.526, 0.148]); // the same in yellow, orange and red, half its leaves gone
const IN_FLOWER = { ...at([[0.58545, 0.00488, 0.99512, 0.27832], 1.4992, 0.525, 0.179]), flower: true }; // and in May, a spike of white flowers, 11 to 13 cm long, at the end of every shoot
// A shoot that hangs, its leaves along it: at the ends of the outer twigs.
const HANGING = { uv: [0.00488, 0.00488, 0.15625, 0.32422], widthRatio: 0.4738, size: 0.566, sizeVar: 0.2, chance: 0.42, perBranch: 1, startFrac: 0.72, downAngle: 22, downAngleV: 12, droop: 74, droopV: 16, quads: 1, leafy: true };

// The scales of the bark: the tile shows them all over the trunk, and some stand off it, so that against the light its edge is ragged. Four of them, cut out of the
// tile, 6 cm long, sit on every piece of wood thicker than a hand: held at their upper end, their sides and their lower end curled outward.
const SCALES = [
  [[0.88965, 0.37891, 0.92236, 0.40918], 1.0784, 0.052], [[0.96143, 0.37891, 0.97607, 0.40918], 0.4769, 0.067], [[0.896, 0.33887, 0.9165, 0.36914], 0.6714, 0.072], [[0.95605, 0.33887, 0.98145, 0.36914], 0.8367, 0.05],
].map(([uv, widthRatio, length], i) => ({ // (the longer two on the trunk, which is thick and hides more of them, the shorter ones above and on the limbs)
  uv, widthRatio, size: length * (i % 3 ? 1.02 : 0.9), sizeVar: 0.28, wood: { radius: i % 3 ? [0.15, 1] : [0.07, 0.17], every: 0.022 }, chance: 0.9, perBranch: 1, startFrac: 0,
  downAngle: 153, downAngleV: 8, droop: 0, blade: { fold: 30, curl: -20, rows: 1 }, quads: 1,
}));
const ALWAYS = [HANGING, ...SCALES];

// What the summer brings, on twigs of its own: strings of berries, three on a twig, that hang plumb. The nearest strings are meshes, hung from the pictured shoots where they show (fruit); these pictures are the same strings.
const twigs = (list, chance, perBranch, more) => list.map(([uv, widthRatio, size]) => ({ uv, widthRatio, size, sizeVar: 0.14, chance, perBranch, startFrac: 0.25, crowd: 0.5, downAngle: 42, downAngleV: 14, quads: 1, ...more }));
const PLUMB = { droop: -180, droopV: 0 };
const LADEN = {
  june: twigs([[[0.90088, 0.80957, 0.97363, 0.99512], 0.3914, 0.16]], 0.5, 3, PLUMB),
  july: twigs([[[0.90332, 0.61426, 0.97168, 0.7998], 0.3681, 0.161]], 0.5, 3, PLUMB),
  august: twigs([[[0.90088, 0.41895, 0.97412, 0.60449], 0.3955, 0.16]], 0.45, 3, PLUMB),
};

const STRINGS = {
  mesh: 'black_cherry_strings.glb', outside: 0.72, maxCount: 50, scaleVar: 0.12, tiltVar: 5, weight: 1,
  seats: [
    [[0.587, 0.371, -0.146, 0.069], [0.407, 0.442, -0.165, 0.057], [0.897, 0.555, -0.135, 0.074], [0.76, 0.625, -0.156, 0.063], [0.607, 0.676, -0.169, 0.053]],
    [[0.775, 0.556, -0.061, 0.095], [0.59, 0.789, -0.089, 0.09], [0.679, 0.368, -0.141, 0.071], [0.503, 0.441, -0.159, 0.06], [0.317, 0.502, -0.175, 0.048], [0.625, 0.648, -0.136, 0.073], [0.512, 0.707, -0.148, 0.067], [0.39, 0.759, -0.153, 0.064]],
    [[0.569, 0.341, -0.151, 0.065], [0.381, 0.409, -0.169, 0.054], [0.902, 0.494, -0.109, 0.084], [0.75, 0.592, -0.131, 0.076], [0.577, 0.674, -0.154, 0.064], [0.868, 0.708, -0.17, 0.053]],
    [[0.687, 0.548, -0.077, 0.092], [0.465, 0.761, -0.103, 0.086], [0.666, 0.353, -0.13, 0.076], [0.506, 0.431, -0.146, 0.069], [0.339, 0.5, -0.165, 0.057], [0.87, 0.636, 0.115, 0.082], [0.967, 0.698, 0.126, 0.078]],
  ], together: [3, 1], gather: { n: [1, 3], within: 0.5 }, fine: 8,
};
const strings = (kind, skin) => ({
  ...STRINGS, skin: [skin / 3, 0], forms: { [`${kind}_a`]: 3, [`${kind}_b`]: 2 },
  light: { [`${kind}_a`]: `${kind}_a_light`, [`${kind}_b`]: `${kind}_b_light` }, far: { [`${kind}_a`]: `${kind}_a_far`, [`${kind}_b`]: `${kind}_b_far` },
});
const NONE = { ...strings('june', 0), maxCount: 0 };
const YEAR = [
  { fruit: NONE, on: ALWAYS, wears: [...SHOOTS, { ...IN_FLOWER, share: 5 }] }, { fruit: strings('june', 0), on: [...ALWAYS, ...LADEN.june] }, { fruit: strings('ripe', 1), on: [...ALWAYS, ...LADEN.july] },
  { fruit: strings('ripe', 2), on: [...ALWAYS, ...LADEN.august] }, { fruit: NONE, on: ALWAYS, wears: [...SHOOTS, { ...OCTOBER, share: 1.7 }], per: 'twig', thin: 0.95 }, { fruit: NONE, on: SCALES, wears: [OCTOBER], thin: 0.5 },
];
const season = {
  key: 'season', name: 'Season', dropdown: { 'May: in flower': 0, 'June: green berries': 1, 'July: red': 2, 'Late August: black': 3, 'Early October: turning': 4, 'Late October: yellow and red': 5 },
  get: (s) => s.foliage?.month ?? 1,
  set: (s, v) => {
    const { fruit, on, wears = SHOOTS, per, thin = 1 } = YEAR[Number(v)]; // (per twig: in early October whole twigs turn, between green ones)
    s.fruit = fruit; if (!s.foliage) return;
    Object.assign(s.foliage, { month: Number(v), accents: on, pictures: wears, picturePer: per, leafUV: wears[0].uv, widthRatio: wears[0].widthRatio, fullness: s.foliage.fullness * thin });
  },
};
// How heavily it flowers and bears against a usual year: 0 a tree in shade without any.
const crop = {
  key: 'crop', name: 'Flowers and berries', min: 0, max: 2, step: 0.05, get: () => 1,
  set: (s, v) => {
    s.fruit = { ...s.fruit, maxCount: Math.round(s.fruit.maxCount * v) };
    if (!s.foliage) return;
    s.foliage.pictures = s.foliage.pictures.map((p) => (p.uv === IN_FLOWER.uv ? { ...p, share: p.share * v } : p)).filter((p) => (p.share ?? 1) > 0);
    s.foliage.accents = s.foliage.accents.map((a) => (a.wood || a.uv[0] === HANGING.uv[0] ? a : { ...a, chance: Math.min(1, a.chance * v) })).filter((a) => a.chance > 0);
  },
};

const ABOVE_SCALE = 1.06; // the crown stands higher than the trunk would reach
const RANGES = {
  height: { min: 5, max: 26, get: (s) => Math.round(s.params.scale * ABOVE_SCALE * 10) / 10, set: (s, v) => { s.params.scale = v / ABOVE_SCALE; } },
  levels: { min: 3, max: 4 }, branchDensity: { min: 5, max: 26 }, branchAngle: { min: 30, max: 100 }, gnarliness: { max: 160 },
  leafSize: { name: 'Shoot size (m)', min: 0.3, max: 0.8 }, fullness: { min: 1, max: 8 },
};

export const blackCherry = {
  name: 'Black Cherry',
  latin: 'Prunus serotina',
  bark: 'black_cherry_albedo.png',
  leaf: 'black_cherry_shoots_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.05, // the bark tile covers 1.05 m of real bark (bark_from_photos.py)
  tileThin: 0.6,       // the scales are smaller on the limbs
  barkLayers: { young: 0.92, youngBelow: [0.025, 0.075], youngColor: [0.072, 0.04, 0.031] }, // twigs and young limbs smooth, dark red-brown
  controls: [...shootControls.map((c) => ({ ...c, ...RANGES[c.key] })), season, crop],
  fruit: YEAR[1].fruit,
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 0.9, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a branchlet with its leaves at life size, turned up to the sky, so that the leaves in the picture hang. No tint: the picture has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio, blade: { fold: -32, curl: 0, rows: 1 }, edge: [0.22, 0.42], // folded along its middle line; the half that is seen nearly on its edge, a bundle of streaks, goes
    tint: 0xffffff, transmit: [0.721, 0.579, 0.49], fullness: 2.9, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, startFrac: 0.04, crowd: 0.15,
    downAngle: 46, downAngleV: 14, droop: -80, droopV: 18, bend: 0, whorlSize: 1,
    trunkClearRadius: 0.6, lengthScaled: 1, month: 1,
    accents: YEAR[1].on,
  },
  params: {
    youth: { flowers: 0.2 }, // (it flowers from ten years on: core/grow-up.js)
    scale: 17, scaleV: 1.3, levels: 4, ratio: 0.0147, ratioPower: 0.95,
    baseSize: 0.36, shape: 8, crown: [0.56, 0.9, 1, 0.92, 0.74, 0.36] /* its outline from foot to top, off photographs */, flare: 0.5, foot: { height: 0.85, spread: 0.36, ribs: 0.86, roots: 8 },
    decurrentTrunk: true, decurrentTrunkExtension: 0.01, attractionUp: 0.2, attractionUpMinLevel: 1,
    forceDir: { x: 0, y: -1, z: 0 }, forceStrength: 0.026, forceMinLevel: 1, forceLevelScale: [0, 0.2, 0.8, 1.5], // limbs, boughs and twigs give way to their weight
    //          trunk  limb   bough  twig
    length:    [1.0,  0.235, 0.46,  0.4], lengthV: [0, 0.05, 0.16, 0.1],
    lengthMin: [0, 0.9, 0.6, 0.4], lengthMax: [null, null, 3.2, 1.3],
    lengthScaleBase: [1, 1, 1.3, 1.1], lengthScaleTip: [1, 1, 0.6, 0.8],
    taper:     [1.0,  1.0,   1.0,   1.0], curveRes: [40, 14, 5, 3],
    curve:     [0,    -8,    6,     0],   curveBack: [0, 0, 0, 0], curveV: [155, 110, 85, 70],
    twist: [0.16, 0, 0, 0], // the trunk's bends turn round it on the way up: it winds from whichever side it is seen
    zigzagAngle: [1.2, 6,    9,     13],  zigzagAngleV: [1.2, 4, 5, 6],
    downAngle: [0,    72,    52,    48],  downAngleV: [0, 14, 15, 14],
    downAngleProgress: [0, -44, 0, 0],    // the lowest limbs nearly level, each further one steeper
    rotate:    [0,    137,   140,   140], rotateV: [0, 40, 26, 24],
    branches:  [0,    15,    16,    8],   radialSegments: [16, 8, 4, 3],
    branchStart: [0, null, 0.13, 0.1], branchEnd: [1, 0.97, 0.98, 0.98], branchDistPower: [1, 0.92, 0.88, 0.95],
    branchSpacing: [0, 0, 0.3, 0.29], branchMin: [0, 0, 3, 2], branchJitter: [0, 0.035, 0.03, 0.02],
  },
};
