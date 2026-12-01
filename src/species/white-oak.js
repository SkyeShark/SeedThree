// White oak (Quercus alba) — broad, rounded, decurrent; massive near-horizontal
// low limbs, gnarled/crooked secondaries; wider-than-tall silvery crown.
// See docs/morphology.md §1.

import { CROWN_SHAPES } from '../ui/controls.js';

export const whiteOak = {
  name: 'White Oak',
  latin: 'Quercus alba',
  bark: 'white_oak_albedo.png',
  leaf: 'white_oak_single_albedo.png', // single-leaf card — LOD cards bake from this
  biome: 'temperate',
  tileWorldSize: 1.55,   // bark tile size (m) — smaller = more tiling detail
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
    { key: 'leafSize', name: 'Leaf size', min: 0.2, max: 1.5, step: 0.05, get: (s) => s.foliage.size ?? 0.6, set: (s, v) => { s.foliage.size = v; } },
    { key: 'leavesPerBranch', name: 'Leaves / branch', min: 0, max: 30, step: 1, get: (s) => s.foliage.leavesPerBranch ?? 14, set: (s, v) => { s.foliage.leavesPerBranch = Math.round(v); } },
  ],
  foliage: {
    mode: 'leaves',          // LOD0 = high-quality single leaves; cluster sprays at LOD1+
    clustersPerBranch: 3,
    clusterSize: 1.3,
    clusterSizeVar: 0.3,
    clusterQuads: 2,
    tint: 0xdfe8c8,          // near-neutral so the texture's green shows faithfully
    // single-leaf fallback params (used if mode:'leaves')
    leavesPerBranch: 24,
    size: 0.66,              // large leaves (10-20 cm, the biggest of the eastern oaks)
    downAngle: 52,
    bend: 0,
    startFrac: 0.3,          // leaves crowd toward the shoot tips
    trunkClearRadius: 1.0,   // no leaves hugging the trunk: the shoots grow out on the limbs
    lengthScaled: 1,         // leaves spaced evenly along every shoot: no pile on the short upper shoots
  },
  params: {
    scale: 12, scaleV: 2,
    levels: 3,
    ratio: 0.042,        // one massive, short trunk
    ratioPower: 1.4,     // fine twigs on massive limbs
    baseSize: 0.22,      // limbs start fairly low
    shape: 2,            // hemispherical: the low limbs longest → broad dome, wider than tall
    flare: 0.8,          // heavy buttressed base
    attractionUp: 0.35,  // shoots turn up at the tips, the sprays stay spread
    baseSplits: 0,       // one trunk dividing into heavy scaffolds (the Trunks slider adds more)
    baseSplitAngle: 18,
    //          trunk  L1    L2    L3
    length:    [1.0,  0.86, 0.26, 0.35],  // long low limbs: the crown spreads wider than the tree is tall
    lengthV:   [0.0,  0.16, 0.08, 0.1],
    taper:     [1.0,  1.0,  1.0,  1.0],
    curveRes:  [12,   7,    5,    3],
    curve:     [6,    4,    35,   0],
    curveBack: [0,    -20,  0,    0],   // limbs run out level, then turn up at the ends (never down to the grass)
    curveV:    [16,   50,   80,   70],  // straighter lower trunk; gnarled branches
    downAngle: [0,    72,   55,   50],  // near-horizontal massive low limbs...
    downAngleV:[0,    16,   20,   20],
    downAngleProgress: [0, -32, 0, 0],  // ...the upper ones climbing into a rounded top
    zigzagAngle:  [0, 8, 0, 0],         // crooked limbs, kinking from side to side
    zigzagAngleV: [0, 6, 0, 0],
    rotate:    [0,    140,  140,  140],
    rotateV:   [0,    30,   30,   30],
    branches:  [0,    24,   14,   0],
    radialSegments: [14, 10, 6, 5],   // more sides on trunk/limbs → smoother bark
    branchStart: [0, 0.22, 0.2, 0],   // the inner part of each limb bare: the leaves make an outer shell
    // a shoot every 32 cm along a limb, so a short upper limb carries a few, a long lower one many
    branchSpacing: [0, 0, 0.32, 0], branchMin: [0, 0, 2, 0],
    lengthMin: [0, 0.05, 0.75, 0.05], // the leafy shoots on the short top limbs are full shoots too: the top stays covered
  },
};
