// White oak (Quercus alba), standing in the open: a short, thick trunk that goes out, five to seven metres up, into a handful of massive, crooked limbs, the
// lowest nearly level and long; a rounded crown as wide as the tree is high. Leaves of 12 to 18 cm in tufts at the shoots' ends, cut deep into seven to nine
// rounded lobes. Its habit is read off winter photographs (docs/morphology.md §1), its leaves are three leaves of the real tree, two that grew in the sun and
// one in the shade (scripts/texture/recipes/white_oak_single_*.json), its bark a measured one.

import { CROWN_SHAPES } from '../ui/controls.js';

// Four branchlets at their real size, 57 to 66 cm long, of four or five shoots with eight to eleven leaves each, built from the photographed leaves
// (scripts/texture/compose_shoots.py, recipes/white_oak_twigs.json, white_oak_shoots.json): [u0, v0, u1, v1] in the atlas, width / length, metres, the leaf's share.
const SIZE = 0.65;
const SHOOTS = [
  [[0.00488, 0.50488, 0.49512, 0.8335], 1.4919, 0.569, 0.233], [[0.50488, 0.50488, 0.99512, 0.84277], 1.4504, 0.587, 0.29],
  [[0.00488, 0.00488, 0.49512, 0.39551], 1.2557, 0.613, 0.323], [[0.50488, 0.00488, 0.99512, 0.44727], 1.1087, 0.661, 0.313],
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
    transmit: [0.216, 0.302, 0.057], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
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
    scale: 15.5, scaleV: 1.5,
    levels: 4,
    ratio: 0.031, ratioPower: 1.45,
    baseSize: 0.14, shape: 8, crown: [0.72, 0.97, 1, 0.92, 0.72, 0.3],
    flare: 0.8, foot: { height: 1.1, spread: 0.5, ribs: 0.85, roots: 7 },
    attractionUp: 0.35,
    parting: { starts: [0.18, 0.28], ends: [0.33, 0.44], into: 3, more: 1, again: [[0.2, 0.36], [0.46, 0.6], [0.7, 0.84]], angle: 56, angleV: 16, uneven: 0.5, keep: 0.86 },
    baseSplits: 0, baseSplitAngle: 18,
    //          trunk  limb  bough twig
    length:    [1.0,  0.58, 0.2,  0.35],
    lengthAbsolute: [null, null, null, 0.6], lengthAbsoluteV: [0, 0, 0, 0.14],
    lengthV:   [0.0,  0.07, 0.05, 0.1],
    lengthScaleBase: [1, 1, 1.7, 1], lengthScaleTip: [1, 1, 0.5, 1],
    taper:     [1.0,  1.0,  1.0,  1.0],
    curveRes:  [16,   8,    4,    1], bendEvery: [null, 1.05, 0.6, null],
    curve:     [6,    28,   20,   -8],
    curveBack: [0,    -26,  0,    0],
    curveV:    [16,   45,   60,   50], wander: [0.25, 0.7, 0.6, 0], swing: [9, 0, 0, 0],
    downAngle: [0,    64,   55,   50],
    downAngleV:[0,    8,    18,   20],
    downAngleProgress: [0, -52, 0, 0],
    rotate:    [0,    140,  140,  140],
    rotateV:   [0,    26,   30,   30],
    branches:  [0,    8,    14,   8],
    radialSegments: [16, 9, 4, 3],
    branchStart: [0, 0.22, 0.36, 0.34], branchEnd: [1, 0.97, 0.985, 0.98],
    branchSpacing: [0, 0, 0.64, 0.32], branchMin: [0, 0, 2, 2],
    lengthMin: [0, 0.05, 0.8, 0.35],
  },
};
