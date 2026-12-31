// Paper birch (Betula papyrifera) — a cool-climate pioneer with a slender
// trunk, low ascending limbs, and a loose pyramidal crown that rounds and
// becomes irregular with age. Open-grown trees may be multi-stemmed.
// The signature bark is chalky white, horizontally lenticeled, and peeling;
// foliage is made from small, alternate, doubly serrate ovate leaves.
// Sources: USDA Forest Service FEIS/Silvics; NC State Extension.

import { shootControls } from './broadleaf-controls.js';

// Four leafy shoots at their real size, 27 to 35 cm long with nine to thirteen leaves of 7 cm,
// built from a photographed leaf (scripts/texture/compose_shoots.py, recipes/paper_birch_shoots.json): [u0, v0, u1, v1] in the
// atlas, width / length, metres.
const SIZE = 0.66;
const SHOOTS = [
  [[0.00684, 0.50488, 0.49316, 0.99512], 0.992, 0.68, 0.275], [[0.50488, 0.50488, 0.99512, 0.95947], 1.0784, 0.629, 0.208],
  [[0.03418, 0.00488, 0.46533, 0.49512], 0.8795, 0.714, 0.285], [[0.50537, 0.00488, 0.99414, 0.49512], 0.9966, 0.632, 0.223],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const paperBirch = {
  name: 'Paper Birch',
  latin: 'Betula papyrifera',
  bark: 'paper_birch_albedo.png',
  leaf: 'paper_birch_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.0, // metres of real bark the tile covers
  barkLayers: { young: 0.95, youngBelow: [0.016, 0.042], youngColor: [0.075, 0.05, 0.038] }, // white is the trunk's and the thick boughs'; whatever is thinner than a wrist is dark red-brown
  controls: shootControls,
  foliage: {
    transmit: [0.201, 0.257, 0.033], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.05, clusterSizeVar: 0.28, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each. No tint: the picture has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, fullness: 2.8, size: SIZE, sizeVar: 0.2, quads: 1, taper: 0,
    // the shoots stand out and hang loosely every way, not combed flat along the twig
    startFrac: 0.08, downAngle: 56, downAngleV: 24, droop: 28, droopV: 14, bend: 0,
    trunkClearRadius: 0.32,
    lengthScaled: 1,   // shoots in proportion to each twig's length: the short ones at the top and base carry fewer, no balls
  },
  // Forest paper birch is narrow and straight; in open sites the crown begins
  // lower and spreads, often on two slim leaders. The white bole stands clear
  // for about a quarter of the height under a narrow oval crown, widest a third
  // of the way up; the limbs leave the trunk ascending and arch outward, the
  // upper ones steeper. Leafy shoots run along each limb, so the crown is light
  // and airy but closed, never tufts on bare limbs.
  params: {
    scale: 18, scaleV: 2, levels: 4, ratio: 0.0095, ratioPower: 1.3,
    // attractionUp below zero: the fine shoots hang a little from the limbs in loose sprays, filling the crown
    // between the tiers of limbs
    baseSize: 0.26, shape: 8, crown: [0.62, 0.96, 1, 0.84, 0.56, 0.1] /* a narrow oval, off photographs; no limb overtops the leader */, flare: 0.25, attractionUp: -0.1,
    baseSplits: 0, baseSplitAngle: 12,
    //          trunk  limb   branchlet twig
    // long, fine leafy branchlets on moderate limbs: the foliage of neighbouring limbs meets in one crown
    length:    [1.0,  0.23,  0.34,   0.3], lengthV: [0.0, 0.03, 0.10, 0.06],
    // the branchlets of the short upper limbs still reach out, so their leaves spread instead of bunching
    lengthMin: [0, 0, 0.6, 0.2], lengthAbsolute: [null, null, null, 0.42], lengthAbsoluteV: [0, 0, 0, 0.1],
    // three sections a shoot: the triangles go to leaves, which make the crown, rather than to fine wood
    taper:     [1.0,  1.0,   1.0,    1.0],  curveRes: [16, 6, 3, 2],
    // the limbs arch outward as they lengthen; the branchlets bend down and leave each limb at irregular angles and
    // spacings (curveV, downAngleV, rotateV, branchJitter), never a regular comb
    curve:     [3,    16,    15,     12],   curveBack: [0, 0, 0, 0], curveV: [8, 24, 50, 38],
    downAngle: [0,    70,    50,     55],   downAngleV: [0, 10, 20, 16],
    downAngleProgress: [0, -33, -8, 0],     // low limbs spread, the upper ones climb steeply
    rotate:    [0,    137,   137,    137],  rotateV: [0, 16, 40, 24],
    branches:  [0,    24,    22,     6],    radialSegments: [10, 6, 3, 3],
    // a twig every 20 cm along a branchlet
    branchSpacing: [0, 0, 0, 0.2], branchMin: [0, 0, 0, 2],
    // a birch sheds its shaded inner shoots: the first fifth of each limb is bare wood, the leaves on the outer crown
    branchStart: [0, 0.26, 0.2, 0.1],
    branchEnd: [1, 0.92, 0.98, 0.98],
    // the upper limbs stand a little further apart where they converge on the leader: the top no denser than the sides
    branchDistPower: [1, 1.12, 0.9, 1],
    branchJitter: [0, 0.015, 0.04, 0],
    lengthScaleTip: [1, 1, 1.10, 1],
  },
};
