// Cultivated apple (Malus domestica) — standard (non-dwarf) orchard form.
// Reference habit: a short stout trunk that forks low (about 1.2-1.5 m) into a
// few HEAVY scaffold limbs; the lowest leave nearly horizontal and arch under
// load, upper ones rise steeper, so the crown reads as a broad dome wider than
// tall, its rim hanging down to about a metre. No persistent leader (the trunk
// ends at its scaffolds — classic pruned orchard shape). Side limbs spread from
// the outer part of the scaffolds and carry short, kinked fruiting spurs, each
// with its rosette of leaves, so the canopy is an even shell with the fruit
// hanging through it — a dense fine twig lattice in winter.

import { shootControls } from './broadleaf-controls.js';

// Four leafy shoots at their real size, 18 to 23 cm long with eight to eleven leaves of 9 cm,
// built from a photographed leaf (scripts/texture/compose_shoots.py, recipes/apple_shoots.json): [u0, v0, u1, v1] in the
// atlas, width / length, metres.
const SIZE = 0.34;
const SHOOTS = [
  [[0.00488, 0.50488, 0.49512, 0.98779], 1.0148, 0.31, 0.308], [[0.54492, 0.50488, 0.95459, 0.99512], 0.8361, 0.364, 0.328],
  [[0.00488, 0.00488, 0.49512, 0.41455], 1.1964, 0.34, 0.347], [[0.53516, 0.00488, 0.96436, 0.49512], 0.8756, 0.343, 0.358],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const apple = {
  name: 'Cultivated Apple',
  latin: 'Malus domestica',
  bark: 'apple_bark_albedo.png',
  leaf: 'apple_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.64, // metres of real bark the tile covers
  // moss on the old orchard trunk's foot and crotches, its scaly bark kept damp under the low crown (tree.js
  // barkLayersFor)
  barkLayers: { moss: 0.3, mossHeight: 1.0 },
  controls: shootControls,
  // Deepest order = leaf-placement spurs, not renderable wood (beech recipe) —
  // keeps the twig lattice out of the tube mesh and the silhouette clean.
  // (the finest twigs are wood like the rest, one thin straight piece each: for a while they were left out, and the leaves hung in the air beside the boughs)
  crossedLod2Cards: false,
  // Orrery-generated fruit GLB (retopoed + baked) hung from the fruiting spurs.
  // A cropped standard apple is LOADED — high chance, two attempts per spur
  // (the anti-clip rejection in buildFruits eats a share of attempts).
  fruit: { mesh: 'apple.glb', perBranch: 2, chance: 0.7, startFrac: 0.3, maxCount: 170 },
  foliage: {
    transmit: [0.171, 0.177, 0.023], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 0.72, clusterSizeVar: 0.18, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each. No tint: the picture has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, fullness: 4.8, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0,
    startFrac: 0.06, downAngle: 50, downAngleV: 20, bend: 0,
    trunkClearRadius: 0.45,
    lengthScaled: 1,   // shoots in proportion to each spur's length: no pile on the short ones
  },
  params: {
    // About five metres tall and six to seven across.
    scale: 5.5, scaleV: 0.5, levels: 4, ratio: 0.036, ratioPower: 1.35,
    // The scaffolds all leave a short stretch of trunk, the lowest longest and
    // the top ones about half as long (tapered cylindrical), so the dome comes
    // from their angles — low ones wide, top ones steep — not from a leader with
    // short limbs piled at its top.
    baseSize: 0.24, shape: 4, flare: 0.55,
    attractionUp: 0.2, attractionUpMinLevel: 1, // limbs spread, their tips lift a little
    baseSplits: 0, baseSplitAngle: 0,
    decurrentTrunk: true, decurrentTrunkExtension: 0.015,
    //          trunk  L1 scaffold  L2 side limb  L3 fruiting spur
    length:    [1.0,  0.66,        0.48,         0.14],
    lengthV:   [0.0,  0.10,        0.08,         0.04],
    // Spur twigs stay uniformly short — the dense shell of kinked fruiting wood.
    lengthAbsolute:  [null, null, null, 0.42],
    lengthAbsoluteV: [0,    0,    0,    0.10],
    lengthMin:       [0,    0,    0,    0.28],
    lengthMax:       [null, null, null, 0.60],
    taper:     [1.0,  1.0,         1.0,          1.0],
    curveRes:  [10,   9,           6,            2],
    curve:     [8,    14,          26,           4],
    curveBack: [0,   -10,          0,            0],   // scaffolds arch out, tips lift; side limbs sag under their fruit, so the rim hangs
    curveV:    [12,   26,          30,           20],  // apple-gnarl without spaghetti
    // Low scaffolds near-horizontal under crop load; upper ones leave steeper.
    // Side limbs leave wide, so they fill the gaps between scaffolds.
    downAngle:         [0, 72,  64, 56],
    downAngleV:        [0, 9,   10, 12],
    downAngleProgress: [0, -36, -6, 0],
    rotate:    [0,    137,         150,          160],
    rotateV:   [0,    22,          24,           18],
    branches:  [0,    7,           12,           10],
    radialSegments: [11, 8, 5, 3],
    // The scaffolds leave the trunk between about 1.2 and 2.9 m; side limbs grow
    // on the outer four fifths of a scaffold, so the centre stays open, and spurs
    // all along the side limbs, fine growth biased outward (no bead rows, no
    // foliage bundled on the trunk).
    branchStart:     [0, 0.24, 0.22, 0.05],
    branchEnd:       [1, 0.52, 0.98, 0.98],
    branchDistPower: [1, 1.0,  0.92, 1.0],
    branchJitter:    [0, 0.020, 0.018, 0.015],
    // A side limb every 27 cm along a scaffold and a spur every 11 cm along a side
    // limb, so short limbs carry a few and long ones many: no ball of leaves on a
    // short limb or at the top of the crown.
    branchSpacing: [0, 0, 0.27, 0.11], branchMin: [0, 0, 2, 2], branchMax: [0, 0, 11, 13],
  },
};
