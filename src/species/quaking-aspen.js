// Quaking aspen (Populus tremuloides) — a straight, slender, cold-climate
// pioneer with spreading limbs and a pyramidal young crown that matures into
// a narrow rounded canopy. Smooth cream-green bark darkens and furrows only at
// the old base; round, fine-toothed leaves flutter on flattened petioles.
// Sources: USDA Forest Service FEIS/Silvics; NPS; Utah State Extension.

import { shootControls } from './broadleaf-controls.js';

// Four leafy shoots at their real size, 24 to 28 cm long with ten to fourteen round leaves of 4 to 5 cm on long stalks,
// built from a photographed leaf (scripts/texture/compose_shoots.py, recipes/quaking_aspen_shoots.json): [u0, v0, u1, v1] in the
// atlas, width / length, metres.
const SIZE = 0.58;
const SHOOTS = [
  [[0.01025, 0.50488, 0.48975, 0.99512], 0.9777, 0.59, 0.298], [[0.50488, 0.50488, 0.99512, 0.97803], 1.0362, 0.557, 0.223],
  [[0.03418, 0.00488, 0.46533, 0.49512], 0.8797, 0.624, 0.298], [[0.51904, 0.00488, 0.98096, 0.49512], 0.9421, 0.555, 0.231],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const quakingAspen = {
  name: 'Quaking Aspen',
  latin: 'Populus tremuloides',
  bark: 'quaking_aspen_albedo.png',
  leaf: 'quaking_aspen_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.85, // metres of real bark the tile covers
  barkLayers: { young: 0.9, youngBelow: [0.007, 0.024], youngColor: [0.15, 0.125, 0.085] }, // thin twigs brown, then olive grey; the pale skin comes with age
  // Its LOD2 cards keep the soft edges of its small round leaves (the cards' coverage gain): LOD0's open crown blends
  // into every pixel it touches at range, and the cards covered only about 0.75 of it at the switch. Where the gain
  // starts (and stays without a calibration): a bake matches it to LOD0's coverage (impostor.js calibrateCardCoverage).
  lod2CoverGain: 1.6,
  controls: shootControls,
  foliage: {
    transmit: [0.133, 0.181, 0.018], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.0, clusterSizeVar: 0.28, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each. No tint: the picture has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, fullness: 3.2, size: SIZE, sizeVar: 0.2, quads: 1, taper: 0, flutterScale: 1.7,
    startFrac: 0.06, downAngle: 48, downAngleV: 18, droop: 12, bend: 0,
    trunkClearRadius: 0.22,
    lengthScaled: 1,   // shoots spaced evenly along every twig: the short ones at the crown's top and base carry fewer, no balls
  },
  // One preset represents one ramet of a clonal grove: a single, nearly
  // uncurved bole with a compact crown, rather than a basal multi-trunk clump.
  // Leafy shoots along every limb carry the small round leaves; existing foliage wind
  // supplies their diagnostic quaking motion without a species-only wind key.
  params: {
    scale: 20, scaleV: 2, levels: 4, ratio: 0.007, ratioPower: 1.35,
    baseSize: 0.52, shape: 7 /* rounded oval crown, widest a third of the way up */, flare: 0.25, attractionUp: 0.22,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  limb   branchlet twig
    length:    [1.0,  0.21,  0.32,   0.3], lengthV: [0.0, 0.08, 0.08, 0.06],
    // the leafy shoots stand well out from their limb, so the foliage of
    // neighbouring limbs meets in one rounded mass instead of separate sprays
    lengthMin: [0, 0, 0.35, 0.18], lengthAbsolute: [null, null, null, 0.34], lengthAbsoluteV: [0, 0, 0, 0.08],
    taper:     [1.0,  1.0,   1.0,    1.0],  curveRes: [16, 5, 3, 2],
    // limbs leave the trunk wide and turn their tips up
    curve:     [2,    -10,   8,      0],    curveBack: [0, 0, 0, 0], curveV: [5, 18, 28, 28],
    downAngle: [0,    64,    62,     58],   downAngleV: [0, 6, 12, 14],
    downAngleProgress: [0, -20, -6, 0],     // the upper limbs climb steeply: a rounded top, never a flat one
    rotate:    [0,    144,   137,    137],  rotateV: [0, 16, 18, 20],
    branches:  [0,    20,    24,     5],    radialSegments: [10, 6, 3, 3],
    // a twig every 18 cm along a branchlet
    branchSpacing: [0, 0, 0, 0.18], branchMin: [0, 0, 0, 2],
    // Leafy shoots all along each limb, not only at its end, so the foliage
    // fills the crown instead of hanging in tufts off bare limbs. The leader
    // stays a little above the highest limbs, which stand a little further
    // apart than the low ones where they converge on it: the top is no denser
    // than the sides.
    branchStart: [0, 0.52, 0.18, 0.1],
    branchEnd: [1, 0.92, 0.98, 0.98],
    branchDistPower: [1, 1.15, 1, 1],
    branchJitter: [0, 0.012, 0.025, 0],
    // the top limbs about a third of the longest; none a stub, since each
    // carries the same number of shoots and a stub would bunch them
    lengthScaleTip: [1, 0.62, 1.10, 1],
  },
};
