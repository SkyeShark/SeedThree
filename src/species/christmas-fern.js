// Christmas fern (Polystichum acrostichoides): the evergreen fern of eastern American woods, green at Christmas under old leaves and snow: a fountain of
// dark, leathery, shining fronds out of one scaly crown, upright within, arching over and lying on the ground round the outside.
//
// Every leaflet is its own (core/fern.js): twenty to thirty-five pairs on a wiry brown stalk, each like a small stocking with an ear at its upper foot,
// overlapping like tiles. The plant is planned from its seed: where each frond stands on the crown, how long it is, how far it leans, arches, bows and turns; which are last
// year's, darker and bronzed; which bear spores, their last third suddenly narrow; and beneath them the brown, limp ones of the year before. In April new ones rise in the middle, coiled
// and silver-scaled, among last year's. So its dials are the fronds': several crowns make a clump. The leaflets were cut one by one from photographs (recipes/christmas_fern_leaflets.json).
import { varietyControls } from './shrub-controls.js';

// The cells of the atlas: where each picture lies, its width against its length, and where in it the leaflet's foot stands (scripts/texture/fern_leaflets.py prints them)
const LEAFLETS = {
  green: [{ uv: [0.12061, 0.50684, 0.20312, 0.86523], widthRatio: 0.4605, foot: [0.313, 0.005] }, { uv: [0.20947, 0.50781, 0.29102, 0.90039], widthRatio: 0.4154, foot: [0.311, 0.002] }, { uv: [0.29541, 0.50488, 0.37842, 0.8125], widthRatio: 0.5397, foot: [0.442, 0.011] }, { uv: [0.38428, 0.50684, 0.46631, 0.83008], widthRatio: 0.5076, foot: [0.37, 0.006] }],
  old: [{ uv: [0.55957, 0.50684, 0.6416, 0.85547], widthRatio: 0.4706, foot: [0.335, 0.007] }, { uv: [0.64941, 0.50879, 0.73047, 0.85449], widthRatio: 0.4689, foot: [0.256, 0.001] }, { uv: [0.73535, 0.50684, 0.81836, 0.8125], widthRatio: 0.5431, foot: [0.436, 0.005] }, { uv: [0.82373, 0.50684, 0.90576, 0.83008], widthRatio: 0.5076, foot: [0.37, 0.006] }],
  dead: [{ uv: [0.12061, 0.00879, 0.20312, 0.35449], widthRatio: 0.4774, foot: [0.269, 0.001] }, { uv: [0.20947, 0.00781, 0.29102, 0.40039], widthRatio: 0.4154, foot: [0.311, 0.002] }, { uv: [0.29541, 0.00488, 0.37891, 0.3125], widthRatio: 0.5429, foot: [0.439, 0.011] }],
  bitten: { uv: [0.47314, 0.50684, 0.55371, 0.85547], widthRatio: 0.4622, foot: [0.323, 0.007] }, tip: { uv: [0.38379, 0.00684, 0.46631, 0.25391], widthRatio: 0.668, foot: [0.465, 0.017] }, oldTip: { uv: [0.47168, 0.00684, 0.5542, 0.25391], widthRatio: 0.668, foot: [0.465, 0.017] }, deadTip: { uv: [0.55957, 0.00684, 0.64209, 0.25391], widthRatio: 0.668, foot: [0.465, 0.017] },
  fertile: { uv: [0.64746, 0.00879, 0.72998, 0.35352], widthRatio: 0.4788, foot: [0.486, 0.005] }, spores: { uv: [0.73535, 0.00879, 0.81787, 0.35352], widthRatio: 0.4788, foot: [0.486, 0.005] }, spent: { uv: [0.82324, 0.00879, 0.90576, 0.35352], widthRatio: 0.4788, foot: [0.486, 0.005] },
  stalk: { uv: [0.00195, 0.0, 0.02148, 1.0] }, rib: { uv: [0.02539, 0.0, 0.04492, 1.0] }, deadStalk: { uv: [0.04883, 0.0, 0.06836, 1.0] }, scale: { uv: [0.00351, 0.31, 0.01015, 0.36] }, crook: { uv: [0.07227, 0.0, 0.11523, 1.0] }, silver: { uv: [0.07657, 0.69, 0.09031, 0.74] }, greenComb: { uv: [0.91113, 0.50586, 0.99316, 0.66504], widthRatio: 1.0307, foot: [0.427, 0.004] }, oldComb: { uv: [0.91113, 0.00586, 0.99316, 0.16504], widthRatio: 1.0307, foot: [0.427, 0.004] },
};

const frond = (key, name, min, max, step, get, set) => ({ key, name, min, max, step, get, set });
const leaf = (key, name, min, max, step, field) => frond(key, name, min, max, step, (s) => s.foliage[field], (s, v) => { s.foliage[field] = v; });

export const christmasFern = {
  name: 'Christmas Fern',
  latin: 'Polystichum acrostichoides',
  category: 'shrub',
  bark: 'hornbeam_branch_albedo.png', barkTint: 0x8a6a4c,
  leaf: 'christmas_fern_leaflets_albedo.png',
  biome: 'temperate',
  groundTexture: 'forest_floor_albedo.png', // (the app sets it on the floor of a wood)
  tileWorldSize: 0.2,
  plantSink: 0.012,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  controls: [
    frond('fronds', 'Fronds on a crown', 6, 48, 1, (s) => s.foliage.clustersPerBranch, (s, v) => { s.foliage.clustersPerBranch = Math.round(v); }),
    leaf('frondLength', 'Length of the fronds (m)', 0.2, 1, 0.02, 'clusterSize'),
    leaf('spread', 'How far the outer ones lean (°)', 30, 88, 1, 'downAngle'),
    leaf('heart', 'How far the inner ones lean (°)', 4, 50, 1, 'downAngleEnd'),
    frond('arching', 'How much they arch over (°)', 0, 140, 2, (s) => s.foliage.blade.curl, (s, v) => { s.foliage.blade = { ...s.foliage.blade, curl: v }; }),
    frond('crowns', 'Crowns in the clump', 1, 7, 1, (s) => s.params.trunks, (s, v) => { s.params.trunks = Math.round(v); }),
    leaf('fertile', 'Fronds that bear spores', 0, 1, 0.02, 'fertile'),
    leaf('lastYear', "Last year's fronds", 0, 1, 0.02, 'lastYear'),
    leaf('wilted', 'Old brown ones beneath', 0, 16, 1, 'wilted'),
    leaf('crooks', 'Fiddleheads (April)', 0, 16, 1, 'crooks'),
  ],
  advancedControls: [
    leaf('frondVary', 'How unlike the fronds are', 0, 0.6, 0.02, 'clusterSizeVar'),
    leaf('pairs', 'Pairs of leaflets on a frond', 14, 40, 1, 'pairs'),
    leaf('loss', 'Leaflets lost', 0, 4, 0.1, 'loss'),
    leaf('stalk', 'Bare stalk', 0.12, 0.45, 0.01, 'stalk'),
    ...varietyControls().filter((c) => c.key === 'unlike'),
  ],
  foliage: {
    kind: 'fern', leaflets: LEAFLETS,
    clustersPerBranch: 33, clusterSize: 0.6, clusterSizeVar: 0.24,
    downAngle: 60, downAngleEnd: 12, downAngleV: 9,
    blade: { curl: 94 },
    stalk: 0.25, pairs: 31, reach: 0.104,
    fertile: 0.22, spent: 0.4, lastYear: 0.3, wilted: 4, loss: 1, stubs: 9, shag: 1, crooks: 0,
    alphaTest: 0.42, tint: 0xffffff,
    transmit: [0.121, 0.13, 0.021],          // thick and tough: little light comes through
    vary: 0.12, underside: 0.35,
    sway: 0.16, flutterScale: 0.5,           // each frond sways as one, from its foot; its leaflets hardly tremble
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
