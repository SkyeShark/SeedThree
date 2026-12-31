// Sassafras (Sassafras albidum) — a slender tree of wood edges, old fields and clearings of eastern North America, 9-18 m,
// often in groups that spring from one root. A crooked but upright trunk runs up through the crown; few, stout, crooked limbs
// leave it in loose tiers, rise at first and then run out level, bare within, their outer ends branched into short shoots
// that turn up. The leaves gather round the ends of those shoots and droop on all sides of them, so each limb carries one
// flat, cloudy layer of foliage, with the light coming through between the tiers. Three shapes of leaf stand on the same
// shoot, 11-16 cm long with their stalks, entire: an oval, a mitten with one thumb and one with three lobes. Bark thick,
// reddish brown, deeply furrowed between flat ridges broken into blocks. Textures cut from photographs of the real tree
// (scripts/texture/recipes/sassafras_*.json).

import { broadleafControls } from './broadleaf-controls.js';

// Four leafy shoots at their real size, 28 to 35 cm long with eight to eleven leaves, the three shapes mixed, built from
// photographed leaves (scripts/texture/compose_shoots.py, recipes/sassafras_shoots.json): [u0, v0, u1, v1] in the atlas, width / length, metres.
const SIZE = 0.31;
const SHOOTS = [
  [[0.00488, 0.50488, 0.49512, 0.9209], 1.1788, 0.298], [[0.50488, 0.50488, 0.99512, 0.95947], 1.0789, 0.315],
  [[0.05225, 0.00488, 0.44775, 0.49512], 0.8069, 0.354], [[0.50488, 0.00488, 0.99512, 0.35547], 1.3984, 0.283],
].map(([uv, widthRatio, length]) => ({ uv, widthRatio, size: length / SIZE }));

export const sassafras = {
  name: 'Sassafras',
  latin: 'Sassafras albidum',
  bark: 'sassafras_albedo.png',
  leaf: 'sassafras_shoots_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.08,  // the bark tile covers 1.08 m of real bark at its true scale (bark_tile_from_photo.py)
  tileThin: 0.6,        // a limb's ridges are narrower than the trunk's
  barkLayers: { youngColor: [0.07, 0.074, 0.038], youngBelow: [0.008, 0.045] }, // twigs olive green, not furrowed
  controls: broadleafControls,
  impostorMinGain: 1,   // the far picture keeps every leaf of the flat clouds: thinned at the switch, square holes showed in them
  foliage: {
    transmit: [0.195, 0.263, 0.029], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 0.6, clusterSizeVar: 0.25, clusterQuads: 2,
    // Every card is one of this year's shoots with its leaves at life size, up to seven to a twig, more of them toward its
    // end. Close by it is bent like a roof, both its sides hanging, as the leaves droop round a shoot's end. No tint: the picture has the
    // colour a sassafras leaf reflects.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio, blade: { fold: -26, curl: 30, rows: 1 },
    tint: 0xffffff, leavesPerBranch: 7, size: SIZE, sizeVar: 0.16, quads: 1, taper: 0,
    startFrac: 0.3, crowd: 0.5, downAngle: 48, downAngleV: 16, droop: 38, droopV: 16, bend: 0, level: 0.25,
    underside: 0.45,         // pale and bluish beneath
    trunkClearRadius: 0.5,
    lengthScaled: 1,         // shoots in proportion to each twig's length
  },
  params: {
    scale: 11, scaleV: 0.8, levels: 4, ratio: 0.0148 /* 28 cm through at 12 m */, ratioPower: 0.86 /* stout limbs, a quarter to three quarters of the trunk's thickness there */,
    baseSize: 0.21, shape: 7, flare: 0.35,
    decurrentTrunk: true, decurrentTrunkExtension: 0.015,
    patch: { spread: 2.4, small: 0.5, lean: 6 }, baseSplitAngle: 9, // with more than one trunk: a group from one root, the tallest in the middle
    attractionUp: 1.7, attractionUpMinLevel: 2,       // the twigs turn up; boughs settle between that and their weight
    forceDir: { x: 0, y: -1, z: 0 }, forceStrength: 0.128, forceMinLevel: 1, forceLevelScale: [0, 0.08, 1, 1.86],
    //          trunk  limb     bough    twig
    length:    [1.0,   0.27,    0.46,    0.3],  lengthV: [0, 0.055, 0.1, 0.05],
    lengthAbsolute: [null, null, null, 0.25], lengthAbsoluteV: [0, 0, 0, 0.08],
    lengthMin: [0, 0.8, 0.35, 0.14], lengthMax: [null, null, 1.6, null],
    lengthScaleBase: [1, 1.0, 1.05, 1], lengthScaleTip: [1, 1.25, 0.88, 1], // boughs long out to the limb's end: it ends in a fan, not in a point
    taper:     [1.0,   0.9,     1.0,     1.0],
    curveRes:  [24,    9,       4,       2],
    curve:     [0,     30,      0,       0],     // limbs rise from the trunk, then run out nearly level
    curveBack: [0,     -10,     0,       0],     curveV: [90, 55, 60, 20],
    twist:     [0.7,   0,       0,       0],
    zigzagAngle: [4,   12,      12,      0],     zigzagAngleV: [3, 6, 6, 0], // never a smooth bow: a knee every few hand's breadths
    downAngle: [0,     48,      54,      46],    downAngleV: [0, 8, 15, 14],
    downAngleProgress: [0, -22, -22, -32],
    rotate:    [0,     137,     170,     150],   rotateV: [0, 25, 38, 30],   // boughs left and right of the limb: each limb one flat layer
    branches:  [0,     34,      12,      8],     radialSegments: [14, 7, 3, 3],
    branchStart: [0, 0.21, 0.28, 0.25], branchEnd: [1, 1, 1, 1],             // the inner third of a limb is bare
    branchDistPower: [1, 0.87, 0.85, 0.7], branchJitter: [0, 0.022, 0.035, 0.03],
    branchSpacing: [0, 0, 0.19, 0.15], branchMin: [0, 0, 3, 2],
  },
};
