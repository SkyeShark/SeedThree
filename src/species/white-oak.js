// White oak (Quercus alba) — broad, rounded, decurrent; massive near-horizontal
// low limbs, gnarled/crooked secondaries; wider-than-tall silvery crown.
// See docs/morphology.md §1.

import { CROWN_SHAPES } from '../ui/controls.js';

// Four leafy shoots at their real size, 30 to 40 cm long with six to nine leaves of 12 to 18 cm, built from a photographed
// leaf (scripts/texture/compose_shoots.py, recipes/white_oak_shoots.json): [u0, v0, u1, v1] in the atlas, width / length, metres.
const SIZE = 0.65;
const SHOOTS = [
  [[0.00488, 0.50488, 0.49512, 0.8501], 1.4203, 0.564, 0.362], [[0.5166, 0.50488, 0.98291, 0.99512], 0.9511, 0.725, 0.384],
  [[0.00488, 0.00488, 0.49512, 0.41406], 1.1981, 0.615, 0.405], [[0.50488, 0.00488, 0.99512, 0.39551], 1.2543, 0.677, 0.324],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const whiteOak = {
  name: 'White Oak',
  latin: 'Quercus alba',
  bark: 'white_oak_albedo.png',
  leaf: 'white_oak_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.1,  // the tile covers 1.1 m of a measured bark in this species' colour (bark_from_scan.py, recipes/white_oak_bark.json)
  // Broadleaf control vocabulary (density/angle/gnarliness along the trunk).
  controls: [
    { key: 'height', name: 'Height (m)', min: 4, max: 26, step: 0.5, get: (s) => s.params.scale, set: (s, v) => { s.params.scale = v; } },
    { key: 'levels', name: 'Branch levels', min: 2, max: 4, step: 1, get: (s) => s.params.levels, set: (s, v) => { s.params.levels = Math.round(v); } },
    { key: 'crownShape', name: 'Crown shape', dropdown: CROWN_SHAPES, get: (s) => s.params.shape, set: (s, v) => { s.params.shape = Math.round(v); } },
    { key: 'branchDensity', name: 'Branch density', min: 2, max: 45, step: 1, get: (s) => s.params.branches[1] ?? 20, set: (s, v) => { s.params.branches[1] = Math.round(v); } },
    { key: 'branchAngle', name: 'Branch angle', min: 15, max: 95, step: 1, get: (s) => s.params.downAngle[1] ?? 50, set: (s, v) => { s.params.downAngle[1] = v; } },
    { key: 'gnarliness', name: 'Gnarliness', min: 0, max: 120, step: 1, get: (s) => s.params.curveV[1] ?? 40, set: (s, v) => { s.params.curveV[1] = v; } },
    { key: 'trunks', name: 'Trunks', min: 1, max: 4, step: 1, get: (s) => 1 + (s.params.baseSplits || 0), set: (s, v) => { s.params.baseSplits = Math.round(v) - 1; } },
    { key: 'trunkThickness', name: 'Trunk thickness', min: 0.4, max: 2.2, step: 0.05, get: () => 1, set: (s, v) => { s.params.ratio *= v; } },
    { key: 'leafSize', name: 'Shoot size (m)', min: 0.2, max: 1.2, step: 0.01, get: (s) => s.foliage.size, set: (s, v) => { s.foliage.size = v; } },
    { key: 'fullness', name: 'Crown fullness', min: 0.5, max: 12, step: 0.1, get: (s) => s.foliage.fullness, set: (s, v) => { s.foliage.fullness = v; } },
  ],
  foliage: {
    transmit: [0.194, 0.265, 0.052], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.0, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each, half turned to the sky, more of them toward
    // the twig's end. No tint: the picture has the colour a white oak leaf reflects.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, fullness: 5, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0,
    startFrac: 0.1, crowd: 0.5, downAngle: 50, downAngleV: 18, droop: 12, droopV: 10, bend: 0, level: 0.35,
    trunkClearRadius: 1.0,   // no leaves hugging the trunk: the shoots grow out on the limbs
    lengthScaled: 1,         // shoots spaced evenly along every twig: no pile on the short upper ones
  },
  params: {
    scale: 12, scaleV: 2,
    levels: 4,
    ratio: 0.042,        // one massive, short trunk
    ratioPower: 1.4,     // fine twigs on massive limbs
    baseSize: 0.22,      // limbs start fairly low
    shape: 2,            // hemispherical: the low limbs longest → broad dome, wider than tall
    flare: 0.8, foot: { height: 1.1, spread: 0.5, ribs: 0.85, roots: 7 },   // heavy buttressed base, each root a rib of its own
    attractionUp: 0.35,  // shoots turn up at the tips, the sprays stay spread
    baseSplits: 0,       // one trunk dividing into heavy scaffolds (the Trunks slider adds more)
    baseSplitAngle: 18,
    //          trunk  limb  bough twig
    length:    [1.0,  0.86, 0.24, 0.35],  // long low limbs: the crown spreads wider than the tree is tall
    lengthAbsolute: [null, null, null, 0.6], lengthAbsoluteV: [0, 0, 0, 0.14],
    lengthV:   [0.0,  0.16, 0.08, 0.1],
    taper:     [1.0,  1.0,  1.0,  1.0],
    curveRes:  [16,   8,    4,    2],
    curve:     [6,    4,    35,   -8],
    curveBack: [0,    -20,  0,    0],   // limbs run out level, then turn up at the ends (never down to the grass)
    curveV:    [16,   50,   80,   50],  // straighter lower trunk; gnarled branches
    downAngle: [0,    72,   55,   50],  // near-horizontal massive low limbs...
    downAngleV:[0,    16,   20,   20],
    downAngleProgress: [0, -32, 0, 0],  // ...the upper ones climbing into a rounded top
    zigzagAngle:  [0, 8, 8, 6],         // crooked limbs, kinking from side to side
    zigzagAngleV: [0, 6, 5, 4],
    rotate:    [0,    140,  140,  140],
    rotateV:   [0,    30,   30,   30],
    branches:  [0,    24,   14,   8],
    radialSegments: [16, 9, 4, 3],    // more sides on trunk/limbs → smoother bark
    branchStart: [0, 0.22, 0.2, 0.12], branchEnd: [1, 0.97, 0.98, 0.98], // the inner part of each limb bare: the leaves make an outer shell
    // a bough every 40 cm along a limb and a twig every 25 cm along a bough, so a short upper limb carries a few, a long
    // lower one many
    branchSpacing: [0, 0, 0.4, 0.25], branchMin: [0, 0, 2, 2],
    lengthMin: [0, 0.05, 0.9, 0.35],  // the boughs on the short top limbs are full boughs too: the top stays covered
  },
};
