// Douglas fir (Pseudotsuga menziesii) — the iconic PNW conifer: VERY tall, straight
// EXCURRENT leader carrying a dense CONICAL crown, opaque from near the ground to a pointed top. The upper
// limbs climb toward the leader, the long lower ones sag and sweep up again at the tips, and from every limb
// the needle-clad laterals HANG in shaggy curtains of soft blue-green needles; very thick, deeply-furrowed
// dark corky bark. Conifer path (Weber-Penn conifer recipe — see pine.js / morphology).

import { levelsUpTo, shootControls } from './broadleaf-controls.js';
import { coneControls, seatsOn } from './cone-controls.js';

// Hanging sprays with their needles at real size (scripts/texture/compose_needles.py): place in the atlas, width / length,
// length (m)
const SIZE = 0.84;
const SPRAYS = [
  [[0.07617, 0.50488, 0.42334, 0.99512], 0.7077, 0.82, 0.352], [[0.61621, 0.50488, 0.88379, 0.99512], 0.5456, 0.956, 0.275],
  [[0.03906, 0.00488, 0.46094, 0.49512], 0.8603, 0.747, 0.293], [[0.5459, 0.00488, 0.95361, 0.49512], 0.8313, 0.847, 0.245],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

// Its cones (scripts/make_cones.py douglas_fir): 6 to 9 cm, slender, of thin round scales, and before each a bract with three points, like the hind legs and
// tail of a mouse. They hang straight down from the ends of last year's side twigs, most of them in the upper half of the crown, many on one bough end and none on the next; in summer green, the
// bracts paler. The places on the four pictures: a point on the pictured twig and one farther out.
const RIPE_CONES = {
  mesh: 'douglas_fir_cones.glb', forms: { ripe_a: 4, ripe_b: 3, old: 2 }, light: { ripe_a: 'ripe_a_light', ripe_b: 'ripe_b_light', old: 'old_light' }, far: { '*': 'far', old: 'far_old' },
  maxCount: 168, together: [5, 1], gather: { n: [2, 7], within: 0.6 }, lean: [60, 90], weight: 1, scale: 1.02, scaleVar: 0.16, tiltVar: 9, outside: 0.42, high: 0.5,
  seats: seatsOn(SPRAYS, [
    [[0.116, 0.801, 0.094, 0.817], [0.134, 0.695, 0.109, 0.708], [0.156, 0.631, 0.131, 0.644], [0.338, 0.575, 0.366, 0.586], [0.384, 0.711, 0.416, 0.723], [0.35, 0.794, 0.375, 0.811], [0.178, 0.909, 0.174, 0.932], [0.206, 0.9, 0.216, 0.926]],
    [[0.644, 0.822, 0.622, 0.834], [0.659, 0.759, 0.639, 0.778], [0.644, 0.691, 0.625, 0.708], [0.65, 0.653, 0.622, 0.661], [0.797, 0.591, 0.818, 0.607], [0.825, 0.684, 0.851, 0.694], [0.791, 0.841, 0.814, 0.848], [0.789, 0.891, 0.806, 0.905]],
    [[0.122, 0.078, 0.094, 0.074], [0.094, 0.15, 0.068, 0.156], [0.122, 0.216, 0.106, 0.236], [0.138, 0.241, 0.135, 0.264], [0.145, 0.303, 0.119, 0.312], [0.428, 0.319, 0.455, 0.331], [0.388, 0.344, 0.402, 0.366], [0.356, 0.412, 0.378, 0.428], [0.356, 0.236, 0.383, 0.248], [0.319, 0.434, 0.325, 0.456]],
    [[0.584, 0.247, 0.553, 0.253], [0.622, 0.262, 0.601, 0.28], [0.662, 0.281, 0.654, 0.303], [0.644, 0.195, 0.616, 0.202], [0.653, 0.128, 0.626, 0.137], [0.875, 0.176, 0.906, 0.184], [0.872, 0.349, 0.904, 0.36], [0.841, 0.403, 0.853, 0.432], [0.881, 0.256, 0.906, 0.27], [0.797, 0.103, 0.814, 0.118]],
  ]),
};
const YOUNG_CONES = { forms: { young: 1 }, light: { young: 'young_light' }, far: { '*': 'far_young' }, scale: 0.95 };

export const douglasFir = {
  name: 'Douglas Fir',
  latin: 'Pseudotsuga menziesii',
  bark: 'douglas_fir_albedo.png',
  leaf: 'douglas_fir_sprays_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.2, // metres of real bark the tile covers
  // moss low in the furrows of its thick corky bark, as across its humid Pacific Northwest range (tree.js barkLayersFor)
  barkLayers: { moss: 0.2, mossHeight: 1.0 },
  controls: [...levelsUpTo(3, shootControls), ...coneControls(RIPE_CONES, YOUNG_CONES)],
  fruit: RIPE_CONES,
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.1, clusterSizeVar: 0.3, clusterQuads: 2,
    fine: 2.2, transmit: [0.143, 0.153, 0.05], // needles: thinner than a pixel from a few steps away, thick for the light
    tint: 0xffffff, pictures: SPRAYS, leafUV: SPRAYS[0].uv, widthRatio: SPRAYS[0].widthRatio, size: SIZE, sizeVar: 0.18, quads: 1,
    fullness: 5, taper: 0.1, bend: 0, startFrac: 0.05,
    // each card is one needle-clad branchlet: it leaves the lateral forward and sags, so the laterals hang as
    // overlapping curtains along the whole limb instead of single sprays standing apart
    downAngle: 45, droop: 30,
    lengthScaled: 1,   // needles spaced evenly along every lateral: the short shoots near the top carry fewer, no pile on the spire
  },
  params: {
    youth: { flowers: 0.25, bare: 0.03, side: 1.7 }, // (cones from its fifteenth year on: core/grow-up.js)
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
