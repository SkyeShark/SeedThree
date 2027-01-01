// Eastern black walnut (Juglans nigra) — a tall, coarse tree of wood edges, old meadows and river flats of eastern North
// America, 18-28 m: a straight trunk that can be followed nearly to the top, few thick, crooked limbs that run out bare, and at
// their ends separate clouds of foliage with bays of sky between them; seen from below an open hall of dark limbs with the
// leaves as a shell outside. Leaves feathered, 25-50 cm long, fifteen to twenty narrow leaflets; they stand all round the ends
// of stout shoots, arch over and hang, so that every cloud has a rounded top and a fringe below. Bark dark grey-brown, its
// ridges parting and joining round narrow, diamond-shaped furrows. Textures cut from photographs of the real tree
// (scripts/texture/recipes/black_walnut_*.json).

import { broadleafControls } from './broadleaf-controls.js';

// Three shoot ends of 68 to 79 cm with four or five leaves each, set apart from one another, and two single leaves of 43 and
// 35 cm, all at their real size, built from photographed leaves (scripts/texture/compose_shoots.py,
// recipes/black_walnut_shoots.json): [u0, v0, u1, v1] in the atlas, width / length, metres, how often each stands on the tree.
// Each is cut just below its lowest leaf, so that the leaves close round the twig and no bare stalks stand on it in a row.
const SIZE = 0.75;
const PICTURES = [
  [[0.01416, 0.53662, 0.48535, 0.99512], 1.0276, 0.787, 1], [[0.50977, 0.5415, 0.98975, 0.99512], 1.0577, 0.701, 1],
  [[0.00488, 0.03857, 0.49512, 0.48535], 1.0978, 0.679, 1], [[0.51758, 0.02783, 0.73193, 0.49512], 0.4584, 0.429, 0.6],
  [[0.75488, 0.0293, 0.99512, 0.46387], 0.5528, 0.346, 0.4],
].map(([uv, widthRatio, length, share]) => ({ uv, widthRatio, size: length / SIZE, share }));

// The broadleaves' sliders, in the ranges that suit this tree and its pictured shoots.
const RANGES = {
  height: { min: 8 }, levels: { min: 3, max: 4 }, branchDensity: { min: 8, max: 34 }, branchAngle: { min: 45 },
  leafSize: { name: 'Shoot size', min: 0.4, max: 1.1, step: 0.01 }, leavesPerBranch: { name: 'Shoots / twig', max: 20 },
};

// The nuts sit at the shoots' ends, up to three together, each in its thick green husk: in June 2.5 to 3 cm long, pale and
// warty, drawn out into a beak with the dried flower; in September twice as large, smooth and yellowish. Hand-built
// (scripts/bake_tree_fruit.py black_walnut), with both skins side by side in one picture (skin) and September's rounder pair
// as the file's second mesh (form). They hang toward the outside of the crown, where they show.
const NUTS = { mesh: 'black_walnut_nuts.glb', perBranch: 1, chance: 0.3, startFrac: 0.97, maxCount: 80, outside: 0.75, scaleVar: 0.12, tiltVar: 28 };
const nuts = {
  key: 'nuts', name: 'Nuts', dropdown: { Off: 0, June: 1, September: 2 },
  get: (s) => (!(s.fruit?.maxCount > 0) ? 0 : s.fruit.skin ? 2 : 1),
  set: (s, v) => { s.fruit = { ...NUTS, ...[{ chance: 0, maxCount: 0 }, null, { skin: [0.5, 0], form: 'september', scale: 1.95 }][Number(v)] }; },
};

// The build of open ground, as common as the other: at a fifth of its height the trunk parts into eight long limbs, each more
// than half as thick as itself; the lowest lean far out, the upper ones climb, and their boughs hang toward the ends. The
// sliders keep their meaning: what they ask for beyond the preset holds for these limbs too.
const PARTED = {
  ratioPower: 1.12, curveRes: [22, 14, 6, 2],
  length: [1, 0.71, 0.35, 0.4], lengthV: [0, 0.06, 0.07, 0.05], lengthMax: [null, null, 4.8, null],
  lengthScaleBase: [1, 1, 0.98, 1], lengthScaleTip: [1, 0.95, 0.62, 0.9],
  downAngle: [0, 51, 60, 52], downAngleV: [0, 6, 14, 12], downAngleProgress: [0, -33, -14, 0],
  curve: [3, -6, 4, -10], curveBack: [0, 34, 16, 0], curveV: [10, 60, 60, 30],
  branches: [0, 8, 10, 10], branchStart: [0, 0.21, 0.3, 0.2], branchEnd: [1, 0.43, 0.98, 0.98],
  branchDistPower: [1, 1, 0.85, 0.85], branchSpacing: [0, 0, 0.47, 0.35], forceLevelScale: [0, 0, 1.2, 0.7],
};
const build = {
  key: 'build', name: 'Build', dropdown: { 'One leader': 0, 'Parts low': 1 },
  get: (s) => (s.params.branchEnd[1] < 0.6 ? 1 : 0),
  set: (s, v) => {
    if (!Number(v)) return;
    const asked = s.params, usual = blackWalnut.params, p = { ...asked, ...structuredClone(PARTED) };
    p.scale = asked.scale * 0.96; p.ratio = asked.ratio * 1.18; p.shape = asked.shape === usual.shape ? 3 : asked.shape;
    p.branches[1] = Math.max(3, Math.round(p.branches[1] * asked.branches[1] / usual.branches[1]));
    p.downAngle[1] += asked.downAngle[1] - usual.downAngle[1];
    p.curveV[1] *= asked.curveV[1] / usual.curveV[1];
    s.params = p;
  },
};
const controls = [...broadleafControls.map((c) => ({ ...c, ...RANGES[c.key] })), build, nuts];

export const blackWalnut = {
  name: 'Black Walnut',
  latin: 'Juglans nigra',
  bark: 'black_walnut_albedo.png',
  leaf: 'black_walnut_shoots_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.2, // the bark tile covers 1.2 m of real bark (bark_tile_from_photo.py)
  tileThin: 0.6,      // the ridges are finer on the limbs, which keep furrowed bark far out
  barkLayers: { young: 0.85, youngBelow: [0.008, 0.035], youngColor: [0.155, 0.148, 0.135] }, // the twigs smooth and grey
  controls,
  fruit: NUTS,
  foliage: {
    transmit: [0.247, 0.313, 0.039], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 0.9, clusterSizeVar: 0.25, clusterQuads: 2,
    pictures: PICTURES, leafUV: PICTURES[0].uv, widthRatio: PICTURES[0].widthRatio,
    // Every card hangs from its twig, its face outward, and falls off to both sides of its middle line like a roof (a fold
    // downward): the leaves hang left and right of the shoot, and no card is ever seen edge-on as a line. Not curled along its
    // length: the farther levels draw it flat, along the same line, and only the fold goes at the switch. The arch is in the pictures.
    blade: { fold: -30, curl: 0, rows: 1 },
    level: 0.85, downAngle: 52, downAngleV: 20, droop: 66, droopV: 16, bend: 0,
    // No tint: the pictures have the colour a black walnut leaf reflects.
    tint: 0xffffff, leavesPerBranch: 13, size: SIZE, sizeVar: 0.16, quads: 1, taper: 0,
    startFrac: 0.25, crowd: 0.4,
    lengthScaled: 1,       // in proportion to each twig's length
    trunkClearRadius: 1.4, // the bole and the feet of the low limbs stand clear
  },
  params: {
    youth: { flowers: 0.22 }, // (nuts from twelve years on: core/grow-up.js)
    // One leader to just above its last limb; the limbs climb past it, and the tree stands a little higher than `scale`.
    scale: 19.8, scaleV: 1.4, levels: 4, ratio: 0.0163, ratioPower: 1.12 /* stout limbs, boughs and twigs */,
    baseSize: 0.24, shape: 2, flare: 0.3, foot: { height: 0.5, spread: 0.2, ribs: 0.62 }, // it widens only in its last half metre
    decurrentTrunk: true, decurrentTrunkExtension: 0.004,
    baseSplitAngle: 9,     // with more than one trunk: side by side, nearly upright
    // Boughs and twigs sag under their leaves, and only their ends turn up a little.
    attractionUp: 0.2, attractionUpMinLevel: 2,
    forceDir: { x: 0, y: -1, z: 0 }, forceStrength: 0.012, forceMinLevel: 2, forceLevelScale: [0, 0, 1, 0.6],
    //          trunk  L1 limb  L2 bough  L3 twig
    length:    [1.0,   0.35,    0.375,    0.4],  lengthV: [0, 0.075, 0.08, 0.05],
    // Long limbs right up into the top: a broad, broken crown, not a pointed one. Twigs are much of a length everywhere.
    lengthScaleBase: [1, 1.08, 1.1, 1], lengthScaleTip: [1, 2.1, 0.62, 0.9],
    lengthAbsolute: [null, null, null, 0.72], lengthAbsoluteV: [0, 0, 0, 0.16],
    lengthMin: [0, 3.4, 1, 0.4], lengthMax: [null, null, 3.6, null],
    taper:     [0.94,  0.93,    1.0,      1.0],
    curveRes:  [22,    11,      5,        2],
    // Low limbs leave the trunk nearly level, rise over their first half and arch down again to hanging ends; the upper ones
    // climb steeply and bow outward. All in short straight pieces with knees between them.
    downAngle: [0,     76,      56,       52],   downAngleV: [0, 9, 14, 12],
    downAngleProgress: [0, -45, -8, 0],
    curve:     [3,     -24,     10,       -10],  curveBack: [0, 62, 0, 0],
    curveV:    [10,    40,      50,       30],
    zigzagAngle: [2.2, 16,      16,       8],    zigzagAngleV: [1.5, 8, 8, 5],
    rotate:    [0,     137.5,   140,      140],  rotateV: [0, 28, 28, 25],
    // Twenty limbs, at uneven heights and more of them low down, bare for two fifths of their length: from there on the
    // boughs stand close toward the end, and each limb carries its own cloud.
    branches:  [0,     20,      10,       10],   radialSegments: [16, 8, 4, 3],
    branchStart: [0, 0.24, 0.4, 0.2], branchEnd: [1, 0.94, 0.98, 0.98],
    branchDistPower: [1, 1.3, 0.78, 0.85], branchJitter: [0, 0.03, 0.03, 0.02],
    branchSpacing: [0, 0, 0.39, 0.34], branchMin: [0, 0, 3, 2], // a bough every 39 cm along a limb, a twig every 34 cm along a bough
  },
};
