// Sweet cherry (Prunus avium) — orchard tree. Reference habit: taller and more
// upright than apple, 8–10 m, on one straight trunk clear to ~2 m. The leader
// throws its limbs in TIERS (pseudo-whorls of three or so, a metre apart), and
// they ASCEND at 35–55° and bow gently outward: an oval-pyramidal crown, widest
// in its lower third, the lowest limbs the longest. Limbs are straighter and
// smoother than apple's (cherry wood kinks far less); leaves sit in rosettes on
// short spurs all along them and on the outer shoots, so the crown is full but
// open-textured, sky showing through. Smooth mahogany bark with horizontal
// lenticel banding.

import { broadleafControls } from './broadleaf-controls.js';

export const cherry = {
  name: 'Sweet Cherry',
  latin: 'Prunus avium',
  bark: 'cherry_bark_albedo.png',
  leaf: 'cherry_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.3,
  controls: broadleafControls,
  // Deepest order = leaf-placement twigs, not renderable wood (beech recipe).
  terminalStemsAreGuides: true,
  crossedLod2Cards: true, // LOD2's cards as crossed pairs: single ones left the crown at 0.8 of LOD0's at the switch

  // Orrery-generated cherry-pair GLB (retopoed + baked) dangling from the twigs.
  fruit: { mesh: 'cherry_pair.glb', perBranch: 1, chance: 0.6, startFrac: 0.3, maxCount: 130 },
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 0.68, clusterSizeVar: 0.2, clusterQuads: 2,
    tint: 0xcce0a9, leavesPerBranch: 10, size: 0.3, sizeVar: 0.18,
    widthRatio: 1,     // the card keeps the photographed leaf's outline: a broad blade about twice as long as wide
    startFrac: 0.1, downAngle: 46, bend: 0,
    droop: 30,         // the blades hang from their long stalks
    trunkClearRadius: 0.5,
    lengthScaled: 1,   // leaves in proportion to each shoot's length: a short spur carries a few, never a ball
  },
  params: {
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
    curveRes:  [10,   9,           6,        4],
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
    branches:  [0,    15,          16,       14],
    radialSegments: [10, 8, 5, 4],
    branchStart:     [0, 0.15, 0.12, 0.05],
    branchEnd:       [1, 0.9,  0.98, 0.98],
    branchDistPower: [1, 1.0,  0.90, 1.0],
    branchJitter:    [0, 0.018, 0.016, 0.014],
    // Side branches every 55 cm along a limb and leafy shoots every 6.5 cm along those, so a
    // short upper limb carries a few and a long low one many: no pile at the top.
    branchSpacing: [0, 0, 0.55, 0.065], branchMin: [0, 0, 2, 2],
  },
};
