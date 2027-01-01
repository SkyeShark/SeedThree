// Sweet cherry (Prunus avium) — orchard tree. Reference habit: taller and more
// upright than apple, 8–10 m, on one straight trunk clear to ~2 m. The leader
// throws its limbs in TIERS (pseudo-whorls of three or so, a metre apart), and
// they ASCEND at 35–55° and bow gently outward: an oval-pyramidal crown, widest
// in its lower third, the lowest limbs the longest. Limbs are straighter and
// smoother than apple's (cherry wood kinks far less); leaves sit in rosettes on
// short spurs all along them and on the outer shoots, so the crown is full but
// open-textured, sky showing through. Smooth mahogany bark with horizontal
// lenticel banding.

import { shootControls } from './broadleaf-controls.js';

// Four branchlets at their real size, 53 to 61 cm long: tufts of leaves hanging from their stalks on short spurs, and leafy
// shoot ends, 42 to 52 leaves on each, 8 to 13 cm long as in life. Built from three photographed leaves (scripts/texture/
// compose_shoots.py, recipes/cherry_single_*.json, _twigs and _shoots): [rectangle in the
// atlas, width / length, length in metres, the leaves' share of the card].
const SIZE = 0.58;
const SHOOTS = [
  [[0.02734, 0.50488, 0.47217, 0.99512], 0.9077, 0.582, 0.341], [[0.52637, 0.50488, 0.97363, 0.99512], 0.9125, 0.528, 0.302],
  [[0.04004, 0.00488, 0.45996, 0.49512], 0.857, 0.613, 0.312], [[0.51709, 0.00488, 0.98291, 0.49512], 0.9506, 0.543, 0.341],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const cherry = {
  name: 'Sweet Cherry',
  latin: 'Prunus avium',
  bark: 'cherry_bark_albedo.png',
  leaf: 'cherry_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.8, // metres of real bark the tile covers
  controls: shootControls,
  // Deepest order = leaf-placement twigs, not renderable wood (beech recipe).
  // (the finest twigs are wood like the rest, one thin straight piece each: for a while they were left out, and the leaves hung in the air beside the boughs)
  crossedLod2Cards: true, // LOD2's cards as crossed pairs: single ones left the crown at 0.8 of LOD0's at the switch

  // Orrery-generated cherry-pair GLB (retopoed + baked) dangling from the twigs.
  fruit: { mesh: 'cherry_pair.glb', perBranch: 1, chance: 0.6, startFrac: 0.3, maxCount: 130 },
  foliage: {
    transmit: [0.161, 0.229, 0.012], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 0.68, clusterSizeVar: 0.2, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each. No tint: the picture has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    edge: [0.15, 0.36], // a branchlet seen nearly on its edge would be a streak: it thins out in time
    tint: 0xffffff, fullness: 4, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0,
    startFrac: 0.06, downAngle: 46, downAngleV: 18, bend: 0,
    droop: 26,         // the shoots of the outer crown hang a little under their leaves
    trunkClearRadius: 0.5,
    lengthScaled: 1,   // shoots in proportion to each twig's length: a short spur carries a few, never a ball
  },
  params: {
    youth: { flowers: 0.2 }, // (cherries from its sixth year on: core/grow-up.js)
    scale: 8, scaleV: 0.8, levels: 4, ratio: 0.027, ratioPower: 1.3,
    baseSize: 0.3, shape: 4 /* tapered cylindrical: the lowest limbs longest, the upper ones half — oval-pyramidal */, flare: 0.3,
    attractionUp: 0.3, attractionUpMinLevel: 2,   // side branches ascend, but the low ones still spread and hang
    baseSplits: 0, baseSplitAngle: 0,
    decurrentTrunk: true, decurrentTrunkExtension: 0.02,
    //          trunk  L1 scaffold  L2 bough  L3 twig
    length:    [1.0,  0.5,         0.36,     0.13],
    lengthV:   [0.0,  0.08,        0.07,     0.04],
    // Leafy shoots, from short spurs to extension shoots of 60 cm.
    lengthAbsolute:  [null, null, null, 0.42],
    lengthAbsoluteV: [0,    0,    0,    0.14],
    lengthMin:       [0,    0,    0,    0.18],
    lengthMax:       [null, null, null, 0.65],
    taper:     [1.0,  1.0,         1.0,      1.0],
    curveRes:  [10,   9,           6,        2],
    curve:     [4,    8,           8,        3],
    curveBack: [0,    -2,          4,        0],   // bow out a little, tips still ascending
    curveV:    [8,    14,          18,       14],  // cherry limbs stay smooth
    // The lowest tier spreads at ~55°; each tier up is steeper, the top ones ~35°.
    downAngle:         [0, 58,  42, 50],
    downAngleV:        [0, 8,   9,  12],
    downAngleProgress: [0, -26, -6, 0],
    // Three limbs to a tier, each tier turned to stand over the gaps of the one below.
    whorlSize: [1,    3,           1,        1],
    rotate:    [0,    60,          165,      175],
    rotateV:   [0,    30,          22,       16],
    branches:  [0,    15,          22,       14],
    radialSegments: [10, 8, 5, 3],
    branchStart:     [0, 0.15, 0.12, 0.05],
    branchEnd:       [1, 0.9,  0.98, 0.98],
    branchDistPower: [1, 1.0,  0.90, 1.0],
    branchJitter:    [0, 0.018, 0.016, 0.014],
    // Side branches every 40 cm along a limb and leafy twigs every 7 cm along those, so a
    // short upper limb carries a few and a long low one many: no pile at the top.
    branchSpacing: [0, 0, 0.4, 0.07], branchMin: [0, 0, 2, 2],
  },
};
