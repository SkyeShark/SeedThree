// American persimmon (Diospyros virginiana) — a slender, dark tree of wood edges and old fields of eastern North America,
// 11-18 m, alone or in groves of stems that spring from one root. One leader runs up nearly to the top; crooked limbs leave it
// singly, set out rising and settle level, with a knee every few hand's breadths; the upper ones climb beside the leader, and the
// crown closes in a loose, uneven point. Leaves oval, pointed, without teeth, dark and shining, 4-11 cm, small ones at a shoot's
// foot and larger ones toward its end: they hang in small bunches from every shoot. Bark almost black from afar, thick, broken
// into small square blocks that stand in upright ranks. Textures cut from photographs of the real tree
// (scripts/texture/recipes/american_persimmon_*.json).

import { shootControls } from './broadleaf-controls.js';

// Four sprays at their real size, 33 to 42 cm long, each of three to five bunches of five to eight leaves set apart from one another, built from
// photographed leaves (scripts/texture/compose_shoots.py, recipes/american_persimmon_twigs.json, then american_persimmon_shoots.json):
// [u0, v0, u1, v1] in the atlas, width / length, metres, share of leaf. Each is cut just below its lowest leaf, so that no bare stalks stand
// on the twigs in a row.
const SIZE = 0.36;
const SHOOTS = [
  [[0.03857, 0.58105, 0.46143, 0.99512], 1.0212, 0.367, 0.197], [[0.51953, 0.58594, 0.97998, 0.99512], 1.1253, 0.326, 0.217],
  [[0.0415, 0.05469, 0.45801, 0.49512], 0.9457, 0.421, 0.245], [[0.54834, 0.07324, 0.95117, 0.49512], 0.9549, 0.356, 0.261],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

// The sliders, in the ranges that suit this tree and its sprays.
const RANGES = {
  height: { min: 5, max: 20 }, levels: { min: 3, max: 4 }, branchDensity: { min: 16, max: 45 }, branchAngle: { min: 45, max: 95 },
  gnarliness: { max: 180 }, leafSize: { name: 'Spray size (m)', min: 0.2, max: 0.55 }, fullness: { min: 1, max: 6 },
};

// How it stands. At a wood edge or in an old field: slender, bare to a third of its height (the preset itself). In the open: its
// crown broad, reaching low down on a stouter trunk. In a grove: thin stems from one root, their crowns closed into one dome.
// The sliders keep their meaning: what they ask for beyond the preset holds here too.
const OPEN = {
  branches: [0, 33, 12, 8], branchStart: [0, 0.18, 0.14, 0.1], branchDistPower: [1, 1.22, 0.95, 0.9],
  length: [1, 0.31, 0.46, 0.3], lengthV: [0, 0.045, 0.1, 0.05], lengthAbsolute: [null, null, null, 0.52],
  crown: [0.96, 1, 1, 0.9, 0.76, 0.58, 0.26], branchSpacing: [0, 0, 0.29, 0.3],
  downAngle: [0, 78, 54, 50], downAngleProgress: [0, -52, -8, 0],
};
const GROVE = {
  branches: [0, 24, 12, 8], branchStart: [0, 0.33, 0.16, 0.1], length: [1, 0.18, 0.48, 0.3],
  crown: [0.8, 0.98, 1, 0.98, 0.88, 0.68, 0.3],
};
const stand = {
  key: 'stand', name: 'Stands', dropdown: { 'At a wood edge': 0, 'In the open': 1, 'In a grove': 2 },
  get: (s) => (s.params.length[1] > 0.25 ? 1 : s.params.length[1] < 0.19 ? 2 : 0),
  set: (s, v) => {
    const kind = [null, OPEN, GROVE][Number(v)];
    if (!kind) return;
    const asked = s.params, usual = americanPersimmon.params, p = { ...asked, ...structuredClone(kind) };
    p.ratio = asked.ratio * [1, 1.46, 0.7][v]; // height to thickness: 57 at a wood edge, 40 in the open, 80 in a grove
    p.branches[1] = Math.max(3, Math.round((p.branches[1] * asked.branches[1]) / usual.branches[1]));
    if (kind.downAngle) p.downAngle[1] += asked.downAngle[1] - usual.downAngle[1];
    if (kind === GROVE && !asked.baseSplits) p.baseSplits = 2;
    s.params = p;
    s.foliage.fullness *= [1, 0.92, 0.94][v]; // more sky shows through a wide crown, and through three that close into one
  },
};

// The fruit, on request, for in June there is none to see: berries of 3 to 4 cm near the ends of last year's twigs, one to three on a
// twig that bears, each close under it on a short stalk with its four-lobed calyx. Green in summer, among all the leaves; in October
// orange under a bluish bloom, on a crown that has shed more than half of its leaves. Built by hand (scripts/bake_tree_fruit.py
// american_persimmon), both skins side by side in one picture; they hang toward the outside of the crown, where they show.
const BARE = { mesh: 'american_persimmon_fruit.glb', perBranch: 1, chance: 0, maxCount: 0 };
const BEARING = { ...BARE, perBranch: 3, chance: 0.5, startFrac: 0.75, outside: 0.9, scaleVar: 0.16, tiltVar: 18 };
const fruit = {
  key: 'fruit', name: 'Fruit', dropdown: { Off: 0, 'Green (summer)': 1, 'Ripe (October)': 2 },
  get: (s) => (!(s.fruit?.maxCount > 0) ? 0 : s.fruit.skin ? 2 : 1),
  set: (s, v) => {
    if (Number(v) === 1) s.fruit = { ...BEARING, maxCount: 120, scale: 0.86 };
    if (Number(v) === 2) { s.fruit = { ...BEARING, maxCount: 320, skin: [0.5, 0] }; s.foliage.fullness *= 0.42; }
  },
};
const controls = [...shootControls.map((c) => ({ ...c, ...RANGES[c.key] })), stand, fruit];

export const americanPersimmon = {
  name: 'American Persimmon',
  latin: 'Diospyros virginiana',
  bark: 'american_persimmon_albedo.png',
  leaf: 'american_persimmon_shoots_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.03,  // the bark tile covers 1.03 m of real bark at its true scale (bark_tile_from_photo.py)
  tileThin: 0.5,        // its blocks are half as large on a limb as on the trunk
  barkLayers: { young: 0.85, youngBelow: [0.006, 0.02], youngColor: [0.105, 0.09, 0.073] }, // twigs smooth, grey-brown
  // A twig's hanging sprays, pictured from above and from below, cover 0.83 of what they cover in the tree. The third level's cover
  // gain starts here, and stays here without a bake: 0.96 to 1.02.
  lod2CoverGain: 4,
  controls,
  fruit: BARE,
  foliage: {
    transmit: [0.093, 0.168, 0.007], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 0.7, clusterSizeVar: 0.25, clusterQuads: 2,
    // Every card is a spray hanging from its twig and falls off to both sides of its middle line like a roof, so that close by its leaves fall
    // every way and no card is ever a line. Not curled along its length: the farther levels draw it flat, along the same line.
    // No tint: the pictures have the colour a persimmon leaf reflects.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio, blade: { fold: -20, curl: 0, rows: 1 },
    tint: 0xffffff, fullness: 3.1, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0,
    startFrac: 0.1, crowd: 0.4, downAngle: 56, downAngleV: 16, droop: 76, droopV: 14, bend: 0, level: 0.3,
    underside: 0.45,         // greyer and paler beneath
    trunkClearRadius: 0.35,
    lengthScaled: 1,         // sprays in proportion to each twig's length
  },
  params: {
    youth: { flowers: 0.25 }, // (it bears from ten years on, well from twenty-five: core/grow-up.js)
    scale: 13, scaleV: 1, levels: 4, ratio: 0.0102, ratioPower: 0.93 /* limbs a third to a half as thick as the trunk there */,
    baseSize: 0.3, shape: 8, crown: [0.66, 0.96, 1, 0.84, 0.64, 0.44, 0.18] /* its outline from foot to top, off photographs */,
    flare: 0.2, foot: { height: 0.35, spread: 0.22, ribs: 0.4 }, // it widens only in its last third of a metre, hardly ribbed
    attractionUp: 0.35, attractionUpMinLevel: 2,
    patch: { spread: 0.75, small: 0.84, lean: 5 }, // with more than one trunk: a group from one root, parting as it climbs
    //          trunk  L1 limb  L2 bough  L3 twig
    length:    [1.0,   0.2,     0.48,     0.3],  lengthV: [0, 0.04, 0.1, 0.05],   // uneven limbs: tongues and notches in the outline
    lengthAbsolute: [null, null, null, 0.46], lengthAbsoluteV: [0, 0, 0, 0.12],
    lengthMin: [0, 0.6, 0.5, 0.2], lengthMax: [null, null, 2.1, null],
    lengthScaleBase: [1, 1, 1.15, 1], lengthScaleTip: [1, 1, 0.55, 1],
    taper:     [1.0,   1.0,     1.0,      1.0],
    curveRes:  [22,    9,       4,        2],
    curve:     [0,     18,      -10,      -8],   // limbs set out rising and settle level; the boughs' ends turn up
    curveBack: [0,     2,       0,        0],    curveV: [50, 100, 75, 30],
    zigzagAngle: [2.5, 15,      15,       10],   zigzagAngleV: [1.5, 8, 7, 5], // never a smooth bow: a knee every 30 to 50 cm, to any side
    twist:     [0.6,   0,       0,        0],
    downAngle: [0,     70,      54,       50],   downAngleV: [0, 8, 12, 14],
    downAngleProgress: [0, -44, -8, 0],          // the low limbs spread, the upper ones climb beside the leader
    rotate:    [0,     137.5,   163,      140],  rotateV: [0, 25, 32, 25],     // boughs mostly left and right of their limb
    branches:  [0,     29,      12,       8],    radialSegments: [14, 7, 4, 3],
    branchStart: [0, 0.3, 0.15, 0.1], branchEnd: [1, 0.97, 0.98, 0.98],
    branchDistPower: [1, 1.05, 0.95, 0.9], branchJitter: [0, 0.028, 0.03, 0.02],
    // a bough every 22 cm along a limb and a twig every 23 cm along a bough, so a short upper limb carries a few, a long lower one many
    branchSpacing: [0, 0, 0.22, 0.23], branchMin: [0, 0, 3, 2],
  },
};
