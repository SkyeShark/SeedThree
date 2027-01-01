// Pawpaw (Asimina triloba) — the small understorey tree of rich, moist woods and river banks of eastern North America,
// 4-9 m, often many slender, straight stems in one patch. One leader runs up through a narrow to pyramidal crown; thin
// limbs leave it rising and settle level, their side branches in two flat ranks. The leaves are very large, 15-30 cm,
// widest beyond the middle, entire, with a short point; they stand left and right of the shoot and hang obliquely,
// face up, each lying over the next like shingles: the tree looks tropical. Bark smooth and grey-brown, with paler
// blotches, warts and short cross dashes. Textures made from photographs of the real tree
// (scripts/texture/recipes/pawpaw_*.json).

import { broadleafControls } from './broadleaf-controls.js';

const LEAF = [0.28, 0, 0.72, 1]; // the leaf fills the middle of its square picture (u0, v0, u1, v1)
const BLADE = { fold: 11, curl: 48, rows: 2 }; // large and few: close by each is a bent leaf, not a flat card

// The fruit of late summer, on request: a score of bunches, each of four oblong green berries, 8-13 cm, modelled
// (scripts/bake_tree_fruit.py pawpaw). They hang where they show best, toward the outside of the crown, though much of a
// real crop hides behind the leaves too, and on last year's bare wood behind the shoots, as pawpaws do. The mesh belongs to the species, so it is loaded with it; until the control asks
// for fruit the tree carries none of it.
const BARE = { mesh: 'pawpaw_fruit.glb', perBranch: 1, chance: 0, maxCount: 0 };
const BEARING = { ...BARE, wood: { radius: [0.0035, 0.012], every: 0.3 }, chance: 0.14, maxCount: 22, startFrac: 0, scale: 1.12, scaleVar: 0.14, tiltVar: 10, outside: 0.9 };
const fruit = {
  key: 'fruit', name: 'Fruit', dropdown: { Off: 0, On: 1 },
  get: (s) => (s.fruit?.maxCount > 0 ? 1 : 0),
  set: (s, v) => { if (Number(v)) s.fruit = BEARING; },
};

export const pawpaw = {
  name: 'Pawpaw',
  latin: 'Asimina triloba',
  bark: 'pawpaw_albedo.png',
  leaf: 'pawpaw_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.5, // metres of real bark the tile covers
  barkLayers: { macro: 0.17, macroScale: 0.42 }, // paler and darker blotches a hand or two across
  crossedLod2Cards: false, // the shoots are flat: one card each covers what the leaves do, at any distance
  impostorSupersample: 2,  // level leaves are slivers from the side: at twice the resolution they land as coverage
  lodDistanceMultipliers: { lod1: 2.1, lod2: 3.7, billboard: 5.8 }, // large leaves on a light tree: the real ones show longer
  controls: [...broadleafControls.map((c) => (c.key === 'trunks' ? { ...c, name: 'Stems (a patch)', max: 9 } : c)), fruit],
  fruit: BARE,
  foliage: {
    transmit: [0.183, 0.266, 0.016], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 0.5, clusterSizeVar: 0.2, clusterQuads: 1,
    leafUV: LEAF,
    mergeExportPiles: true, // GLB export: the leaves at the shoots' ends join the others in one leaves primitive (export-glb.js)
    // No tint: the picture has the colour a real pawpaw leaf reflects.
    level: 0.85,          // left and right of the shoot, their faces turned up
    // 20-33 cm long, stalk included, every 4 cm along a shoot, hanging by half a right angle: a row of shingles.
    tint: 0xffffff, leavesPerBranch: 11, size: 0.265, sizeVar: 0.24, widthRatio: 0.47, quads: 1, taper: 0,
    startFrac: 0.12, downAngle: 58, downAngleV: 15, droop: 40, droopV: 15, bend: 0, blade: BLADE,
    lengthScaled: 1,      // leaves in proportion to each shoot's length
    // The end of the shoot: one leaf more, or two on a long one, going on where it points, so that the rows close in a
    // fan. (The far meshes keep half of an accent's `chance`; at 2 every one of these leaves stays.)
    accents: [{
      uv: LEAF, chance: 2, perBranch: 1.6, size: 0.24, sizeVar: 0.2, widthRatio: 0.47, quads: 1,
      startFrac: 0.95, downAngle: 20, downAngleV: 12, droop: 30, droopV: 13, enabled: true, blade: BLADE, leafy: true,
    }],
  },
  params: {
    youth: { flowers: 0.25 }, // (it flowers when it is as high as a man: core/grow-up.js)
    scale: 6.2, scaleV: 0.8, levels: 4, ratio: 0.0092, ratioPower: 1.05,
    baseSize: 0.2, shape: 7 /* widest low down, drawn out above */, flare: 0.35,
    decurrentTrunk: true, decurrentTrunkExtension: 0.02,
    patch: { spread: 1.5, small: 0.5, lean: 5 }, // with more than one stem: a patch, upright and straight, the tallest in the middle
    // Boughs and shoots settle level, whichever way they set out: a pull up that grows with their lean and a pull down
    // that grows with their length (forceDir, by level) balance near the horizontal, the long ones a little lower than
    // the short. The limbs only bow under their load.
    attractionUp: 1.5, attractionUpMinLevel: 2,
    forceDir: { x: 0, y: -1, z: 0 }, forceStrength: 0.18, forceMinLevel: 1, forceLevelScale: [0, 0.036, 1.0, 1.5],
    //          trunk  L1 limb  L2 bough  L3 shoot
    length:    [1.0,   0.32,    0.42,     0.4],  lengthV: [0, 0.03, 0.05, 0.05],
    lengthAbsolute: [null, null, null, 0.44], lengthAbsoluteV: [0, 0, 0, 0.08],
    lengthMin: [0, 0.24, 0.24, 0.32], lengthMax: [null, 2.05, null, null],
    lengthScaleBase: [1, 1.15, 1, 1], lengthScaleTip: [1, 0.28, 0.7, 0.9],
    taper:     [1.0,   1.0,     1.0,      1.0],
    curveRes:  [20,    8,       5,        4],
    curve:     [3,     0,       0,        0],
    curveBack: [0,     0,       0,        0],   curveV: [10, 16, 18, 16],
    downAngle: [0,     70,      52,       46],  downAngleV: [0, 7, 8, 10],
    downAngleProgress: [0, -32, -8, 0],         // low limbs near level, the upper ones climbing
    rotate:    [0,     137.5,   180,      180], rotateV: [0, 18, 18, 18],
    branches:  [0,     38,      8,        4],   radialSegments: [12, 6, 4, 3],
    branchStart: [0, 0.2, 0.16, 0.1], branchEnd: [1, 0.98, 1, 1],
    branchDistPower: [1, 0.95, 0.9, 0.9], branchJitter: [0, 0.018, 0.02, 0.02],
    branchSpacing: [0, 0, 0.22, 0.17], branchMin: [0, 0, 2, 1], // boughs and shoots by the metre: short limbs carry few
  },
};
