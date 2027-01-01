// Loblolly / southern yellow pine (Pinus taeda) — the classic southern pine: a tall,
// straight trunk that self-prunes to a LONG CLEAR BOLE carrying a dense, oval to rounded
// crown HIGH up (baseSize high): heavy, crooked limbs climbing out from the trunk, bare
// inside, their outer halves clothed in brush-like tufts of long needles (15-23 cm, in
// bundles of 3). Reddish scaly-plated bark. Conifer path (Weber-Penn conifer recipe — see
// pine.js / morphology).

import { levelsUpTo, shootControls } from './broadleaf-controls.js';
import { coneControls, seatsOn } from './cone-controls.js';

// Ends of boughs with six to eight tufts, every needle at its real size (scripts/texture/compose_needles.py): place in the atlas,
// width / length, length (m), the share of it that is needles
const SIZE = 0.82;
const BOUGHS = [
  [[0.05225, 0.50488, 0.44727, 0.99512], 0.8054, 0.828, 0.207], [[0.50488, 0.50488, 0.99512, 0.93506], 1.1399, 0.751, 0.154],
  [[0.03027, 0.00488, 0.46973, 0.49512], 0.8964, 0.889, 0.171], [[0.51416, 0.00488, 0.98584, 0.49512], 0.9622, 0.797, 0.175],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

// Its cones (scripts/make_cones.py loblolly): 8 to 12 cm, a long egg, a stout spine on every scale, no stalk to speak of. Often two or three together at the
// ring below a year's shoot; the empty ones hang on for years and go grey, a third
// of them here on wood long bare of needles. Green and closed in their second summer. The places on the four
// pictures: a point on the pictured wood and one farther out on the same shoot.
const RIPE_CONES = {
  mesh: 'loblolly_cones.glb', forms: { ripe_a: 3, ripe_b: 3, old: 4 }, light: { ripe_a: 'ripe_a_light', ripe_b: 'ripe_b_light', old: 'old_light' }, far: { '*': 'far', old: 'far_old' },
  maxCount: 112, together: [3, 4, 2], gather: { n: [0, 2], within: 0.6 }, lean: [80, 116], weight: 0.26, wood: { radius: [0.006, 0.03], every: 0.12, share: 0.3, form: 'old' }, scale: 1.12, scaleVar: 0.16, tiltVar: 5, outside: 0.75, high: 0.05,
  seats: seatsOn(BOUGHS, [
    [[0.201, 0.662, 0.164, 0.694], [0.299, 0.608, 0.331, 0.643], [0.209, 0.759, 0.188, 0.806], [0.294, 0.733, 0.322, 0.775], [0.242, 0.75, 0.241, 0.787], [0.284, 0.791, 0.303, 0.825]],
    [[0.825, 0.588, 0.875, 0.619], [0.709, 0.65, 0.686, 0.689], [0.719, 0.747, 0.697, 0.794], [0.775, 0.728, 0.795, 0.781], [0.746, 0.738, 0.746, 0.775]],
    [[0.311, 0.118, 0.35, 0.155], [0.199, 0.166, 0.172, 0.203], [0.2, 0.247, 0.174, 0.287], [0.297, 0.206, 0.322, 0.25], [0.247, 0.328, 0.234, 0.378], [0.278, 0.294, 0.3, 0.331]],
    [[0.681, 0.146, 0.631, 0.184], [0.797, 0.097, 0.83, 0.141], [0.792, 0.205, 0.818, 0.247], [0.719, 0.269, 0.697, 0.306], [0.775, 0.303, 0.792, 0.35]],
  ]),
};
const YOUNG_CONES = { forms: { young: 1 }, light: { young: 'young_light' }, far: { '*': 'far_young' }, wood: null, scale: 0.95, lean: [70, 104], weight: 0.12 };

export const loblolly = {
  name: 'Loblolly Pine',
  latin: 'Pinus taeda',
  bark: 'loblolly_albedo.png',
  leaf: 'loblolly_tufts_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.2,
  controls: [...levelsUpTo(3, shootControls), ...coneControls(RIPE_CONES, YOUNG_CONES)],
  fruit: RIPE_CONES,
  // One view per LOD2 twig card: a branchlet is a narrow, see-through brush, as full from any side. Its two crossed
  // views added up where they do not overlap, and the card rung covered about 1.4 times the crown LOD0 covers at its
  // switch distance; one view covers about the same.
  crossedLod2Cards: false,
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.2, clusterSizeVar: 0.3, clusterQuads: 2,
    fine: 2, transmit: [0.17, 0.17, 0.052], // needles: thinner than a pixel from a few steps away, thick for the light
    tint: 0xffffff,
    // Needles 15-20 cm, in threes, bursting from the last hand's breadth of every twig to all sides: a shaggy ball at its end,
    // bare wood behind it. Cards lean every way about the twig, so that from no side one looks along them all.
    pictures: BOUGHS, leafUV: BOUGHS[0].uv, widthRatio: BOUGHS[0].widthRatio, size: SIZE, sizeVar: 0.14, quads: 1, taper: 0,
    fullness: 4.5, startFrac: 0.12, downAngle: 58, downAngleEnd: 18, downAngleV: 14, droop: 4, droopV: 6, bend: 0, lengthScaled: 1,
  },
  params: {
    youth: { flowers: 0.2, bare: 0.04, broad: 1.3 }, // (cones from ten years on: core/grow-up.js)
    scale: 30, scaleV: 3, levels: 3, ratio: 0.018, ratioPower: 1.4,
    baseSize: 0.5 /* self-pruned: long clear bole, crown HIGH */, shape: 2 /* rounded dome: the low limbs longest */, flare: 0.4, foot: { height: 0.9, spread: 0.24, ribs: 0.8, roots: 7 },
    attractionUp: 0.4, // branchlets turn up at their ends, holding their tufts up
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  L1     L2     L3
    length:    [1.0,  0.27,  0.2,   0.28], lengthV: [0.0, 0.12, 0.05, 0.1], // limbs about a quarter of the trunk: a crown about as wide as it is deep
    taper:     [1.0,  1.0,   1.0,   1.0],  curveRes: [14, 6, 3, 3], // a branchlet is short and hidden in its tuft: three sections, three sides (below)
    curve:     [2,    10,    4,     0],    curveBack: [0, 0, 0, 0], curveV: [5, 42, 26, 26], // limbs crooked, arching out
    downAngle: [0,    60,    60,    62],   downAngleV: [0, 16, 14, 14], // limbs ascend from the trunk
    downAngleProgress: [0, -8, 0, 0],      // the upper limbs a little steeper, still spreading: a rounded top
    rotate:    [0,    137,   137,   137],  rotateV: [0, 24, 24, 24],
    branches:  [0,    36,    16,    0],    radialSegments: [12, 6, 3, 3],
    // branchlets one every 24 cm along the outer 60% of a limb (the inner part self-prunes bare), so a short
    // upper limb carries a few, a long lower one many, and each limb's outer part is a cloud of tufts
    branchStart: [null, null, 0.4, null], branchSpacing: [0, 0, 0.24, 0], branchMin: [0, 0, 2, 0],
    lengthMin: [0, 0, 0.7, 0], lengthMax: [null, null, 1.3, null], // 0.7-1.3 m each: no bare stubs, no long whips
  },
};
