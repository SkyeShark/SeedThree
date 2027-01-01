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

// Four branchlets at their real size, 30 to 36 cm long: rosettes of leaves on fruiting spurs and leafy shoot ends, 23 to
// 34 leaves on each, 6 to 10 cm long as in life. Built from three photographed leaves (scripts/texture/compose_shoots.py,
// recipes/apple_single_*.json, _twigs and _shoots): [rectangle in the
// atlas, width / length, length in metres, the leaves' share of the card].
const SIZE = 0.34;
const SHOOTS = [
  [[0.00488, 0.50488, 0.49512, 0.94189], 1.1217, 0.353, 0.301], [[0.50488, 0.50488, 0.99512, 0.89746], 1.2494, 0.305, 0.199],
  [[0.00488, 0.00488, 0.49512, 0.44873], 1.1044, 0.36, 0.308], [[0.50488, 0.00488, 0.99512, 0.39014], 1.2719, 0.339, 0.297],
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
  crossedLod2Cards: true, // single ones left the crown at 0.8 of what the leaves cover, and swelled to blobs
  // Orrery-generated fruit GLB (retopoed + baked) hung from the fruiting spurs.
  // A cropped standard apple is LOADED — high chance, two attempts per spur
  // (the anti-clip rejection in buildFruits eats a share of attempts).
  fruit: { mesh: 'apple.glb', perBranch: 2, chance: 0.7, startFrac: 0.3, maxCount: 180 },
  foliage: {
    transmit: [0.125, 0.181, 0.022], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 1, clusterSize: 0.92, clusterSizeVar: 0.18, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each. No tint: the picture has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    edge: [0.15, 0.36], // a branchlet seen nearly on its edge would be a streak: it thins out in time
    tint: 0xffffff, fullness: 4.78, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0,
    startFrac: 0.06, downAngle: 50, downAngleV: 20, bend: 0,
    trunkClearRadius: 0.45,
    lengthScaled: 1,   // shoots in proportion to each spur's length: no pile on the short ones
  },
  params: {
    youth: { flowers: 0.18 }, // (apples from its fifth year on: core/grow-up.js)
    // About five and a half metres tall and six to seven across.
    scale: 5.6, scaleV: 0.5, levels: 4, ratio: 0.036, ratioPower: 1.35,
    baseSize: 0.16, shape: 8, crown: [0.84, 1, 0.97, 0.86, 0.66, 0.3] /* its outline from foot to top, off photographs: a low, broad dome */, flare: 0.55,
    attractionUp: 0.2,
    // The short trunk goes out at chest height, nearly in one place, into three to five heavy limbs that rise like a bowl, crooked and kinked, and part twice
    // on their way; no leader, and the rim hangs to about a metre.
    parting: { starts: [0.19, 0.23], ends: [0.23, 0.3], into: [3, 5], more: 1, share: [0.9, 1.3], again: [[0.2, 0.38], [0.5, 0.7]], angle: 56, angleV: 16, uneven: 0.45, keep: 0.86, clear: 1.1 },
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  limb    side limb  fruiting spur
    length:    [1.0,  0.64,    0.28,      0.14],
    lengthV:   [0.0,  0.07,    0.06,      0.04],
    // Spurs stay uniformly short: the dense shell of kinked fruiting wood.
    lengthAbsolute:  [null, null, null, 0.24],
    lengthAbsoluteV: [0,    0,    0,    0.08],
    lengthMin:       [0,    0,    0.4,  0.14],
    lengthMax:       [null, null, null, 0.4],
    lengthScaleBase: [1, 1, 1.5, 1], lengthScaleTip: [1, 1, 0.6, 1],
    taper:     [1.0,  1.0,     1.0,       1.0],
    curveRes:  [10,   8,       3,         1], bendEvery: [null, 0.5, 0.4, null],
    curve:     [8,    26,      26,        4],
    curveBack: [0,   -22,      0,         0],   // limbs arch out, their ends lift; side limbs sag under their fruit
    curveV:    [12,   50,      40,        20], wander: [0.25, 0.75, 0.5, 0], swing: [9, 0, 0, 0],
    downAngle:         [0, 62,  60, 56],
    downAngleV:        [0, 9,   14, 12],
    downAngleProgress: [0, -26, 0, 0],
    rotate:    [0,    137,     150,       160],
    rotateV:   [0,    24,      26,        18],
    branches:  [0,    5,       12,        10],
    radialSegments: [11, 7, 4, 3],
    // Side limbs grow on the outer two thirds of a limb, so the middle stays open, and spurs all along them.
    branchStart:     [0, 0.2, 0.3, 0.12],
    branchEnd:       [1, 0.97, 0.98, 0.98],
    branchJitter:    [0, 0, 0.018, 0.015],
    // a side limb every 40 cm along the limbs and a spur every 15 cm along a side limb
    branchSpacing: [0, 0, 0.4, 0.15], branchMin: [0, 0, 2, 2], branchMax: [0, 0, null, 13],
  },
};
