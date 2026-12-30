// Ocotillo (Fouquieria splendens), of the stony slopes of the Sonoran and Chihuahuan deserts: neither cactus nor tree, but a funnel of twenty to sixty long, thorny
// canes from one short crown, 3 to 6 m high, almost unbranched, each a little crooked. Grey plates peel along them over golden green bark. For most of the year they
// look dead; a few days after rain they are clothed from foot to tip in clusters of small round leaves, which fall again when the ground dries. In spring a
// spike of red flowers stands on nearly every tip. Grown by the L-system as a sheaf of many stems (core/dichotomous.js). Leaves, flowers and bark
// from photographs of the real plant (scripts/texture/recipes/ocotillo_*.json).

import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';

// The atlas (compose_shoots.py): two stretches of leafy cane, a spike in bud, one in flower: [u0, v0, u1, v1], width / length, metres
const SIZE = 0.31;
const WANDS = [
  [[0.19043, 0.50488, 0.30957, 0.99512], 0.2428, 0.324], [[0.66895, 0.50488, 0.83057, 0.99512], 0.3295, 0.307],
].map(([uv, widthRatio, length]) => ({ uv, widthRatio, size: length / SIZE }));
const SPIKES = { bud: [[0.18359, 0.00488, 0.31641, 0.49512], 0.2705], flower: [[0.62695, 0.00488, 0.87256, 0.49512], 0.5015] };

const leafy = (s) => s.foliage.clustersPerBranch > 0, WHEN = { 'After rain': true, 'Dry season (bare)': false };

export const ocotillo = {
  name: 'Ocotillo',
  latin: 'Fouquieria splendens',
  category: 'shrub',
  bark: 'ocotillo_albedo.png',
  leaf: 'ocotillo_atlas_albedo.png',
  biome: 'desert',
  groundTexture: 'desert_ground_albedo.png',
  rockTexture: 'desert_rock_albedo.png',
  tileWorldSize: 0.08,
  plantSink: 0.03,
  foliageType: 'sprayClusters',
  controls: [
    ...shrubControls({ stems: [8, 60], armLength: [0.1, 0.8] }).map((c) => (c.key === 'branchiness' ? { ...c, min: 0, max: 0.5, step: 0.02 } : c)),
    { key: 'leaves', name: 'Leaves', dropdown: WHEN, get: leafy, set: (s, v) => { s.foliage.clustersPerBranch = v ? s.foliage.clustersPerBranch || 6 : 0; } },
    { key: 'flowers', name: 'Flowers', min: 0, max: 1, step: 0.05, get: (s) => s.foliage.accents[0].chance, set: (s, v) => { for (const a of s.foliage.accents) a.chance = v; } },
  ],
  advancedControls: shrubAdvancedControls(),
  foliage: {
    // Every card is a stretch of cane clothed in its leaves at life size; it lies along the real one. No tint: the picture has the leaf's own colour.
    pictures: WANDS, leafUV: WANDS[0].uv, widthRatio: WANDS[0].widthRatio,
    clustersPerBranch: 6, clusterSize: SIZE, clusterSizeVar: 0.12, clusterQuads: 2,
    alphaTest: 0.4, tint: 0xffffff,
    downAngle: 3, downAngleV: 4, droop: 0, startFrac: 0.0,
    parentSprays: 1, fromTheFoot: true, lengthScaled: 1, rotate: 137,
    // the spikes on the tips: some in bud, some in flower
    accents: [
      { uv: SPIKES.flower[0], chance: 0.55, perBranch: 1, size: 0.21, sizeVar: 0.25, widthRatio: SPIKES.flower[1], quads: 2, slim: true, startFrac: 0.985, downAngle: 6, downAngleV: 8, droop: 4, enabled: true },
      { uv: SPIKES.bud[0], chance: 0.55, perBranch: 1, size: 0.18, sizeVar: 0.25, widthRatio: SPIKES.bud[1], quads: 2, slim: true, startFrac: 0.985, downAngle: 14, downAngleV: 10, droop: 4, enabled: true },
    ],
  },
  params: {
    trunks: 44,
    crownFill: true,        // canes all over the crown, the tall old ones upright in the middle
    rootCrownRadius: 0.2,
    trunkSplayDeg: 27,
    stemVary: 0.3,
    firstForkHeight: 0.78,  // one run of cane between two bends
    forkGenerations: 6,     // canes of 3.5 to 5 m
    branchiness: 0.04,      // hardly ever a branch
    armAsymmetric: true,
    armMinHeightFrac: 0.3,
    armMaxOrder: 1,
    armGenerations: 3,
    armLength: 0.5,
    forkSpread: 28,
    curlUp: 0.1,            // a funnel: they climb outward, then upright
    armBend: 2,
    gnarliness: 7,          // no cane is quite straight
    continuationKink: 6,
    segRadiusKeep: 0.86,    // finger-thick at the tip, wrist-thick at the foot
    contRadiusKeep: 1,
    fineEnds: 0.45,
    trunkRadius: 0.024,
    trunkFlare: 1.3,
    trunkSegRes: 4,
    minRadius: 0.004,
    branchRepel: 0.25,
    radialSegs: 7,
    segCurveRes: 4,
    tileWorldSize: 0.08,
    windWeightScale: 0.2,
  },
};
