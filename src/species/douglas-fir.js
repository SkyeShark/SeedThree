// Douglas fir (Pseudotsuga menziesii) — the iconic PNW conifer: VERY tall, straight
// EXCURRENT leader carrying a dense CONICAL crown, opaque from near the ground to a pointed top. The upper
// limbs climb toward the leader, the long lower ones sag and sweep up again at the tips, and from every limb
// the needle-clad laterals HANG in shaggy curtains of soft blue-green needles; very thick, deeply-furrowed
// dark corky bark. Conifer path (Weber-Penn conifer recipe — see pine.js / morphology).

import { levelsUpTo, shootControls } from './broadleaf-controls.js';

// Hanging sprays with their needles at real size (scripts/texture/compose_needles.py): place in the atlas, width / length,
// length (m)
const SIZE = 0.84;
const SPRAYS = [
  [[0.07617, 0.50488, 0.42334, 0.99512], 0.7077, 0.82, 0.352], [[0.61621, 0.50488, 0.88379, 0.99512], 0.5456, 0.956, 0.275],
  [[0.03906, 0.00488, 0.46094, 0.49512], 0.8603, 0.747, 0.293], [[0.5459, 0.00488, 0.95361, 0.49512], 0.8313, 0.847, 0.245],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const douglasFir = {
  name: 'Douglas Fir',
  latin: 'Pseudotsuga menziesii',
  bark: 'douglas_fir_albedo.png',
  leaf: 'douglas_fir_sprays_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.2, // metres of real bark the tile covers
  // moss low in the furrows of its thick corky bark, as across its humid Pacific Northwest range (tree.js barkLayersFor)
  barkLayers: { moss: 0.2, mossHeight: 1.0 },
  controls: levelsUpTo(3, shootControls),
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.1, clusterSizeVar: 0.3, clusterQuads: 2,
    fine: 2.2, transmit: [0.172, 0.151, 0.069], // needles: thinner than a pixel from a few steps away, thick for the light
    tint: 0xffffff, pictures: SPRAYS, leafUV: SPRAYS[0].uv, widthRatio: SPRAYS[0].widthRatio, size: SIZE, sizeVar: 0.18, quads: 1,
    fullness: 5, taper: 0.1, bend: 0, startFrac: 0.05,
    // each card is one needle-clad branchlet: it leaves the lateral forward and sags, so the laterals hang as
    // overlapping curtains along the whole limb instead of single sprays standing apart
    downAngle: 45, droop: 30,
    lengthScaled: 1,   // needles spaced evenly along every lateral: the short shoots near the top carry fewer, no pile on the spire
  },
  params: {
    scale: 34, scaleV: 3, levels: 3, ratio: 0.02, ratioPower: 1.4,
    baseSize: 0.1 /* open-grown: clothed nearly to the ground */, shape: 7 /* widest a third of the way up, drawn out above to a spire: the lowest limbs stand in the others' shade */, flare: 0.5, foot: { height: 1.1, spread: 0.36, ribs: 0.85, roots: 8 },
    attractionUp: -0.5,   // the laterals hang from the limbs, as the coastal tree's branchlets do
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  L1     L2     L3
    length:    [1.0,  0.34,  0.22,  0.28], lengthV: [0.0, 0.08, 0.1, 0.1],
    lengthScaleBase: [1, 1.25, 1, 1], lengthScaleTip: [1, 0.24, 1, 1], // the limbs shorten steadily up the crown to a pointed top
    lengthMin: [0, 0, 1.0, 0],             // even the short upper limbs carry laterals of a metre: the spire stays clothed
    taper:     [1.0,  1.0,   1.0,   1.0],  curveRes: [14, 6, 3, 3],   // the laterals' gentle hang needs few sections: they sit under the needles
    // a limb sags over its inner half and turns up again toward the tip
    curve:     [2,    16,    6,     0],    curveBack: [0, -30, 0, 0], curveV: [4, 14, 16, 24],
    downAngle: [0,    88,    64,    78],   downAngleV: [0, 6, 14, 12],
    branchStart: [null, null, 0.04, null], // laterals from close to the trunk: no bare ring of limb round the bole
    downAngleProgress: [0, -32, 0, 0],     // the low limbs leave the trunk level, the upper ones climb toward the leader
    rotate:    [0,    137,   137,   137],  rotateV: [0, 22, 22, 22],
    // limbs in close, irregular whorls with more between them, so the crown has no see-through gaps
    branches:  [0,    76,    18,    0],    radialSegments: [12, 6, 3, 3], // very dense conifer; the laterals are thin
    // a lateral every 30 cm along a limb: the long low limbs carry many, the short ones near the top a few
    branchSpacing: [0, 0, 0.3, 0], branchMin: [0, 0, 2, 0],
  },
};
