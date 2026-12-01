// Paper birch (Betula papyrifera) — a cool-climate pioneer with a slender
// trunk, low ascending limbs, and a loose pyramidal crown that rounds and
// becomes irregular with age. Open-grown trees may be multi-stemmed.
// The signature bark is chalky white, horizontally lenticeled, and peeling;
// foliage is made from small, alternate, doubly serrate ovate leaves.
// Sources: USDA Forest Service FEIS/Silvics; NC State Extension.

import { broadleafControls } from './broadleaf-controls.js';

export const paperBirch = {
  name: 'Paper Birch',
  latin: 'Betula papyrifera',
  bark: 'paper_birch_albedo.png',
  leaf: 'paper_birch_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.0,
  controls: broadleafControls,
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.05, clusterSizeVar: 0.28, clusterQuads: 2,
    tint: 0xd7e6b5, leavesPerBranch: 90, size: 0.22, sizeVar: 0.26, widthRatio: 0.68,
    // the leaves stand out and hang loosely every way on their slender stalks, not combed flat along the shoot
    startFrac: 0.15, downAngle: 60, downAngleV: 26, droop: 24, bend: 0,
    trunkClearRadius: 0.32,
    // many small flat leaves rather than fewer crossed pairs: the fine, light foliage of a birch at the same cost
    quads: 1,
    lengthScaled: 1,   // leaves in proportion to each shoot's length: the short shoots at the top and base carry fewer, no balls
  },
  // Forest paper birch is narrow and straight; in open sites the crown begins
  // lower and spreads, often on two slim leaders. The white bole stands clear
  // for about a quarter of the height under a narrow oval crown, widest a third
  // of the way up; the limbs leave the trunk ascending and arch outward, the
  // upper ones steeper. Leafy shoots run along each limb, so the crown is light
  // and airy but closed, never tufts on bare limbs.
  params: {
    scale: 18, scaleV: 2, levels: 3, ratio: 0.0095, ratioPower: 1.3,
    // attractionUp below zero: the fine shoots hang a little from the limbs in loose sprays, filling the crown
    // between the tiers of limbs
    baseSize: 0.26, shape: 7 /* narrow oval crown, widest a third of the way up */, flare: 0.25, attractionUp: -0.1,
    baseSplits: 0, baseSplitAngle: 12,
    //          trunk  L1     L2(twig) L3
    // long, fine leafy branchlets on moderate limbs: the foliage of neighbouring limbs meets in one crown
    length:    [1.0,  0.418, 0.34,   0.14], lengthV: [0.0, 0.06, 0.10, 0.06],
    // the branchlets of the short upper limbs still reach out, so their leaves spread instead of bunching
    lengthMin: [0, 0, 0.6, 0],
    // three sections a shoot: the triangles go to leaves, which make the crown, rather than to fine wood
    taper:     [1.0,  1.0,   1.0,    1.0],  curveRes: [12, 6, 3, 3],
    // the limbs arch outward as they lengthen; the branchlets bend down and leave each limb at irregular angles and
    // spacings (curveV, downAngleV, rotateV, branchJitter), never a regular comb
    curve:     [3,    16,    15,     0],    curveBack: [0, 0, 0, 0], curveV: [8, 24, 50, 38],
    downAngle: [0,    70,    50,     55],   downAngleV: [0, 10, 20, 16],
    downAngleProgress: [0, -33, -8, 0],     // low limbs spread, the upper ones climb steeply
    rotate:    [0,    137,   137,    137],  rotateV: [0, 16, 40, 24],
    branches:  [0,    24,    28,     0],    radialSegments: [10, 6, 4, 3],
    // a birch sheds its shaded inner shoots: the first fifth of each limb is bare wood, the leaves on the outer crown
    branchStart: [0, 0.26, 0.2, 0],
    branchEnd: [1, 0.85, 0.98, 1],   // the slender leader rises clear above the highest limbs
    // the upper limbs stand a little further apart where they converge on the leader: the top no denser than the sides
    branchDistPower: [1, 1.12, 0.9, 1],
    branchJitter: [0, 0.015, 0.04, 0],
    // the lowest and the top limbs about half the longest; none a stub, since every limb carries the same number of
    // shoots and a stub would bunch them
    lengthScaleBase: [1, 0.68, 1, 1],
    lengthScaleTip: [1, 0.6, 1.10, 1],
  },
};
