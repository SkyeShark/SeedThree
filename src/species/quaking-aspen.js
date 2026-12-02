// Quaking aspen (Populus tremuloides) — a straight, slender, cold-climate
// pioneer with spreading limbs and a pyramidal young crown that matures into
// a narrow rounded canopy. Smooth cream-green bark darkens and furrows only at
// the old base; round, fine-toothed leaves flutter on flattened petioles.
// Sources: USDA Forest Service FEIS/Silvics; NPS; Utah State Extension.

import { broadleafControls } from './broadleaf-controls.js';

export const quakingAspen = {
  name: 'Quaking Aspen',
  latin: 'Populus tremuloides',
  bark: 'quaking_aspen_albedo.png',
  leaf: 'quaking_aspen_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.25,
  // Its LOD2 cards keep the soft edges of its small round leaves (the cards' coverage gain): LOD0's open crown blends
  // into every pixel it touches at range, and the cards covered only about 0.75 of it at the switch. Where the gain
  // starts (and stays without a calibration): a bake matches it to LOD0's coverage (impostor.js calibrateCardCoverage).
  lod2CoverGain: 1.6,
  controls: broadleafControls,
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.0, clusterSizeVar: 0.28, clusterQuads: 2,
    tint: 0xd9e8b9, leavesPerBranch: 60, size: 0.22, sizeVar: 0.22, widthRatio: 1.0, flutterScale: 1.7,
    startFrac: 0.15, downAngle: 48, droop: 12, bend: 0,
    trunkClearRadius: 0.22,
    lengthScaled: 1,   // leaves spaced evenly along every shoot: the short shoots at the crown's top and base carry fewer, no balls
  },
  // One preset represents one ramet of a clonal grove: a single, nearly
  // uncurved bole with a compact crown, rather than a basal multi-trunk clump.
  // Leafy shoots along every limb carry the small round leaves; existing foliage wind
  // supplies their diagnostic quaking motion without a species-only wind key.
  params: {
    scale: 20, scaleV: 2, levels: 3, ratio: 0.007, ratioPower: 1.35,
    baseSize: 0.52, shape: 7 /* rounded oval crown, widest a third of the way up */, flare: 0.25, attractionUp: 0.22,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  L1     L2(twig) L3
    length:    [1.0,  0.21,  0.32,   0.14], lengthV: [0.0, 0.08, 0.08, 0.06],
    // the leafy shoots stand well out from their limb, so the foliage of
    // neighbouring limbs meets in one rounded mass instead of separate sprays
    lengthMin: [0, 0, 0.35, 0],
    taper:     [1.0,  1.0,   1.0,    1.0],  curveRes: [12, 5, 4, 3],
    // limbs leave the trunk wide and turn their tips up
    curve:     [2,    -10,   8,      0],    curveBack: [0, 0, 0, 0], curveV: [5, 18, 28, 28],
    downAngle: [0,    64,    62,     58],   downAngleV: [0, 6, 12, 14],
    downAngleProgress: [0, -20, -6, 0],     // the upper limbs climb steeply: a rounded top, never a flat one
    rotate:    [0,    144,   137,    137],  rotateV: [0, 16, 18, 20],
    branches:  [0,    20,    24,     0],    radialSegments: [10, 6, 4, 3],
    // Leafy shoots all along each limb, not only at its end, so the foliage
    // fills the crown instead of hanging in tufts off bare limbs. The leader
    // stays a little above the highest limbs, which stand a little further
    // apart than the low ones where they converge on it: the top is no denser
    // than the sides.
    branchStart: [0, 0.52, 0.18, 0],
    branchEnd: [1, 0.92, 0.98, 1],
    branchDistPower: [1, 1.15, 1, 1],
    branchJitter: [0, 0.012, 0.025, 0],
    // the top limbs about a third of the longest; none a stub, since each
    // carries the same number of shoots and a stub would bunch them
    lengthScaleTip: [1, 0.62, 1.10, 1],
  },
};
