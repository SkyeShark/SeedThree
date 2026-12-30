// Christmas fern (Polystichum acrostichoides): the evergreen fern of eastern American woods, green at Christmas under old leaves and snow: a fountain of
// leathery fronds out of one scaly crown, upright within, arching over and lying down round the outside.
//
// A plant is nothing but fronds, so its dials are theirs: how many, how long, how far they spread and how much they arch over; several crowns make
// a clump. Each frond is one card, bent along its length and folded a little across, on every level. The four pictures are put together from one
// photographed pinna (recipes/christmas_fern_atlas.json); the third is a fertile frond, its upper third narrowed.
import { varietyControls } from './shrub-controls.js';

const FRONDS = [
  { uv: [0.02588, 0.00586, 0.22461, 0.99365], widthRatio: 0.2012, size: 1, share: 1 }, { uv: [0.28369, 0.00586, 0.4668, 0.99365], widthRatio: 0.1854, size: 0.92, share: 1 },
  { uv: [0.51758, 0.00586, 0.73291, 0.99365], widthRatio: 0.218, size: 1.08, share: 0.5 }, { uv: [0.77979, 0.00586, 0.9707, 0.99365], widthRatio: 0.1933, size: 0.85, share: 1 },
];
const frond = (key, name, min, max, step, get, set) => ({ key, name, min, max, step, get, set });

export const christmasFern = {
  name: 'Christmas Fern',
  latin: 'Polystichum acrostichoides',
  category: 'shrub',
  bark: 'hornbeam_branch_albedo.png', barkTint: 0x8a6a4c,
  leaf: 'christmas_fern_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.2,
  plantSink: 0.012,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  controls: [
    frond('fronds', 'Fronds on a crown', 6, 48, 1, (s) => s.foliage.clustersPerBranch, (s, v) => { s.foliage.clustersPerBranch = Math.round(v); }),
    frond('frondLength', 'Length of the fronds (m)', 0.2, 1, 0.02, (s) => s.foliage.clusterSize, (s, v) => { s.foliage.clusterSize = v; }),
    frond('spread', 'How far the outer ones lean (°)', 40, 88, 1, (s) => s.foliage.downAngle, (s, v) => { s.foliage.downAngle = v; }),
    frond('heart', 'How far the inner ones lean (°)', 4, 50, 1, (s) => s.foliage.downAngleEnd, (s, v) => { s.foliage.downAngleEnd = v; }),
    frond('arching', 'How much they arch over (°)', 0, 120, 2, (s) => s.foliage.blade.curl, (s, v) => { s.foliage.blade = { ...s.foliage.blade, curl: v }; }),
    frond('crowns', 'Crowns in the clump', 1, 7, 1, (s) => s.params.trunks, (s, v) => { s.params.trunks = Math.round(v); }),
  ],
  advancedControls: [
    frond('frondVary', 'How unlike the fronds are', 0, 0.6, 0.02, (s) => s.foliage.clusterSizeVar, (s, v) => { s.foliage.clusterSizeVar = v; }),
    ...varietyControls().filter((c) => c.key === 'unlike'),
  ],
  foliage: {
    pictures: FRONDS, leafUV: FRONDS[0].uv, widthRatio: FRONDS[0].widthRatio,
    clustersPerBranch: 32, clusterSize: 0.58, clusterSizeVar: 0.24, clusterQuads: 1,
    blade: { fold: 14, curl: 66, rows: 7, far: [4, 2] },   // bent on every level: a fern of flat cards is a star
    alphaTest: 0.42, tint: 0xffffff,
    downAngle: 70, downAngleEnd: 10, downAngleV: 9, droop: 0, droopV: 0, startFrac: 0, rotate: 137,
    parentSprays: 0, lengthScaled: 0,
    windFloor: 0.03, flutterScale: 11,       // the crown stands still, every frond sways by itself
  },
  params: {
    trunks: 1,
    crownFill: true,
    plantVary: { size: 0.24, stems: 0.5, girth: 0.1, splay: 0.3 },
    trunkSplayDeg: 14,
    rootCrownRadius: 0.13,
    firstForkHeight: 0.034,       // the crown: a scaly stump two fingers high, most of it in the soil
    armLength: 0.02,
    forkGenerations: 1,
    branchiness: 0,
    trunkRadius: 0.011,
    trunkFlare: 0.4,
    minRadius: 0.004,
    gnarliness: 4,
    armBend: 0,
    curlUp: 0,
    trunkSegRes: 2,
    segCurveRes: 2,
    radialSegs: 6,
    tileWorldSize: 0.2,
    windWeightScale: 0.1,
  },
};
