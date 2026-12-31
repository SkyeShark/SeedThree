// Sensitive fern (Onoclea sensibilis): the coarse, broad fern of wet ground in eastern North America, gone at the first frost, for which it is named. Single fronds stand
// a hand apart on bare stalks, light green and wavy: below, a few pairs of free leaflets, nearly opposite; above, all of them joined, so that the top is one piece,
// with a narrow blade running down beside the midrib. Between them stand the fertile stalks, stiff and dark brown, like strings of beads, from autumn on right
// through the winter and into the next summer.
//
// The plant is planned from its seed (core/fern-patch.js): how the root creeps, which frond rises where, how each leans and arches; every leaflet bends and waves its own way.
// Leaflets, joined top and beads are cut from photographs (recipes/sensitive_fern_leaflets.json).

// The cells of the atlas (scripts/texture/fern_feathers.py prints them)
const LEAFLETS = {
  green: [{ uv: [0.48017, 0.50586, 0.52163, 0.99414], widthRatio: 0.138, foot: [0.598, 0.022], rim: [[0, 0.369, 0.69], [0.16, 0.101, 0.952], [0.32, 0.059, 0.95], [0.48, -0.026, 0.877], [0.64, 0.017, 0.979], [0.82, 0.145, 1.048]], hull: [[0, 0.292, 0.804], [0.36, -0.013, 1.046], [0.72, -0.106, 1.13]], cover: 0.566 }, { uv: [0.57632, 0.50586, 0.65865, 0.96484], widthRatio: 0.2915, foot: [0.535, 0.022], rim: [[0, 0.476, 0.612], [0.16, 0.2, 0.854], [0.32, 0.086, 0.962], [0.48, 0.138, 0.999], [0.64, -0.021, 0.995], [0.82, -0.066, 1.066]], hull: [[0, 0.371, 0.67], [0.36, 0.007, 1.021], [0.72, -0.066, 1.066]], cover: 0.613 }, { uv: [0.66587, 0.50586, 0.74519, 0.96484], widthRatio: 0.2809, foot: [0.509, 0.022], rim: [[0, 0.401, 0.631], [0.16, 0.233, 0.879], [0.32, 0.107, 0.942], [0.48, 0.066, 1.008], [0.64, -0.028, 0.978], [0.82, -0.068, 1.068]], hull: [[0, 0.379, 0.741], [0.36, 0.068, 1.028], [0.72, -0.068, 1.068]], cover: 0.607 }],
  low: [{ uv: [0.52885, 0.50586, 0.56911, 0.99414], widthRatio: 0.134, foot: [0.564, 0.022], rim: [[0, 0.346, 0.621], [0.16, 0.07, 0.888], [0.32, -0.076, 0.999], [0.48, 0.088, 1.025], [0.64, 0.179, 0.885], [0.82, 0.337, 0.92]], hull: [[0, 0.286, 0.716], [0.36, -0.134, 1.074], [0.72, 0.211, 1.118]], cover: 0.503 }, { uv: [0.7524, 0.50586, 0.84555, 0.94531], widthRatio: 0.3444, foot: [0.447, 0.022], rim: [[0, 0.417, 0.466], [0.16, 0.267, 0.745], [0.32, 0.027, 1.055], [0.48, 0.02, 0.955], [0.64, 0.004, 0.821], [0.82, -0.051, 1.056]], hull: [[0, 0.415, 0.481], [0.36, -0.006, 1.058], [0.72, -0.058, 1.058]], cover: 0.534 }, { uv: [0.85276, 0.50586, 0.95132, 0.96484], widthRatio: 0.3489, foot: [0.46, 0.022], rim: [[0, 0.447, 0.471], [0.16, 0.193, 0.773], [0.32, -0.014, 0.992], [0.48, 0.015, 1], [0.64, -0.011, 0.88], [0.82, -0.055, 0.995]], hull: [[0, 0.404, 0.527], [0.36, -0.055, 1.055], [0.72, -0.055, 1.055]], cover: 0.551 }],
  small: [{ uv: [0.52885, 0.50586, 0.56911, 0.99414], widthRatio: 0.134, foot: [0.564, 0.022], rim: [[0, 0.346, 0.621], [0.16, 0.07, 0.888], [0.32, -0.076, 0.999], [0.48, 0.088, 1.025], [0.64, 0.179, 0.885], [0.82, 0.337, 0.92]], hull: [[0, 0.286, 0.716], [0.36, -0.134, 1.074], [0.72, 0.211, 1.118]], cover: 0.503 }, { uv: [0.48017, 0.50586, 0.52163, 0.99414], widthRatio: 0.138, foot: [0.598, 0.022], rim: [[0, 0.369, 0.69], [0.16, 0.101, 0.952], [0.32, 0.059, 0.95], [0.48, -0.026, 0.877], [0.64, 0.017, 0.979], [0.82, 0.145, 1.048]], hull: [[0, 0.292, 0.804], [0.36, -0.013, 1.046], [0.72, -0.106, 1.13]], cover: 0.566 }],
  fading: [{ uv: [0.3774, 0.00586, 0.44772, 0.39648], widthRatio: 0.2925, foot: [0.535, 0.022], rim: [[0, 0.472, 0.614], [0.16, 0.201, 0.849], [0.32, 0.086, 0.967], [0.48, 0.133, 0.996], [0.64, -0.019, 0.995], [0.82, -0.077, 1.077]], hull: [[0, 0.369, 0.669], [0.36, 0.012, 1.022], [0.72, -0.077, 1.077]], cover: 0.61 }, { uv: [0.45493, 0.00586, 0.48798, 0.39648], widthRatio: 0.1375, foot: [0.589, 0.022], rim: [[0, 0.357, 0.683], [0.16, 0.083, 0.937], [0.32, 0.039, 0.95], [0.48, -0.028, 0.87], [0.64, 0.011, 0.973], [0.82, 0.123, 1.063]], hull: [[0, 0.277, 0.801], [0.36, -0.035, 1.037], [0.72, -0.136, 1.164]], cover: 0.568 }],
  straw: [{ uv: [0.49519, 0.00586, 0.5631, 0.39648], widthRatio: 0.2825, foot: [0.506, 0.022], rim: [[0, 0.398, 0.627], [0.16, 0.233, 0.873], [0.32, 0.106, 0.94], [0.48, 0.061, 1.008], [0.64, -0.029, 0.975], [0.82, -0.08, 1.08]], hull: [[0, 0.376, 0.738], [0.36, 0.068, 1.025], [0.72, -0.08, 1.08]], cover: 0.603 }, { uv: [0.57031, 0.00586, 0.65385, 0.39648], widthRatio: 0.3475, foot: [0.545, 0.022], rim: [[0, 0.528, 0.576], [0.16, 0.25, 0.727], [0.32, -0.05, 0.96], [0.48, 0.044, 0.963], [0.64, 0.177, 0.983], [0.82, -0.065, 1.065]], hull: [[0, 0.517, 0.576], [0.36, -0.065, 0.99], [0.72, -0.065, 1.065]], cover: 0.529 }, { uv: [0.66106, 0.00586, 0.69411, 0.39648], widthRatio: 0.1375, foot: [0.56, 0.022], rim: [[0, 0.344, 0.615], [0.16, 0.082, 0.873], [0.32, -0.078, 0.985], [0.48, 0.096, 1.02], [0.64, 0.191, 0.88], [0.82, 0.339, 0.911]], hull: [[0, 0.294, 0.702], [0.36, -0.14, 1.06], [0.72, 0.216, 1.106]], cover: 0.49 }],
  tips: [{ uv: [0.10337, 0.50586, 0.47296, 0.87695], widthRatio: 1.6184, foot: [0.506, 0.019], rim: [[0, 0.453, 0.545], [0.16, 0.438, 0.648], [0.32, 0.342, 1.015], [0.48, 0.208, 0.938], [0.64, -0.015, 0.812], [0.82, -0.015, 0.75]], hull: [[0, 0.454, 0.544], [0.36, 0.326, 1.014], [0.72, -0.015, 0.796]], cover: 0.355 }, { uv: [0.10337, 0.00586, 0.37019, 0.27441], widthRatio: 1.6145, foot: [0.505, 0.02], rim: [[0, 0.452, 0.543], [0.16, 0.434, 0.648], [0.32, 0.341, 1.019], [0.48, 0.206, 0.935], [0.64, -0.02, 0.814], [0.82, -0.02, 0.747]], hull: [[0, 0.452, 0.541], [0.36, 0.325, 1.013], [0.72, -0.02, 0.795]], cover: 0.355 }, { uv: [0.10337, 0.29004, 0.29567, 0.48535], widthRatio: 1.6, foot: [0.504, 0.022], rim: [[0, 0.449, 0.545], [0.16, 0.432, 0.649], [0.32, 0.337, 1.02], [0.48, 0.2, 0.938], [0.64, -0.028, 0.814], [0.82, -0.028, 0.747]], hull: [[0, 0.449, 0.542], [0.36, 0.323, 1.012], [0.72, -0.028, 0.795]], cover: 0.357 }],
  beads: [{ uv: [0.70132, 0.00586, 0.77163, 0.30859], widthRatio: 0.3774, foot: [0.519, 0.023], rim: [[0, 0.246, 0.813], [0.16, 0.173, 0.875], [0.32, 0.01, 0.938], [0.48, -0.018, 0.997], [0.64, 0.059, 0.996], [0.82, -0.077, 1.077]], hull: [[0, -0.077, 1.077], [0.36, -0.077, 1.077], [0.72, -0.077, 1.077]], cover: 0.763 }, { uv: [0.77885, 0.00586, 0.83954, 0.39648], widthRatio: 0.2525, foot: [0.496, 0.022], rim: [[0, 0.401, 0.637], [0.16, 0.08, 0.9], [0.32, 0.043, 0.928], [0.48, -0.029, 0.982], [0.64, 0.016, 1.001], [0.82, -0.089, 1.089]], hull: [[0, -0.089, 1.089], [0.36, -0.089, 1.089], [0.72, -0.089, 1.089]], cover: 0.648 }],
  beadsEnd: { uv: [0.84675, 0.00586, 0.96334, 0.34766], widthRatio: 0.5543, foot: [0.477, 0.013], rim: [[0, 0.044, 0.827], [0.16, 0.061, 0.974], [0.32, -0.004, 1.007], [0.48, 0.001, 0.98], [0.64, 0.04, 0.923], [0.82, 0.274, 0.685]], hull: [[0, 0.053, 0.866], [0.36, -0.019, 1.032], [0.72, 0.07, 0.851]], cover: 0.573 }, stalk: { uv: [0.02163, 0, 0.04567, 1] }, rib: { uv: [0.05048, 0, 0.07452, 1] }, deadStalk: { uv: [0.0024, 0, 0.01683, 1] }, crook: { uv: [0.05048, 0, 0.07452, 1] }, wing: { uv: [0.07933, 0, 0.09135, 1] },
};

// The share of the fronds that are still unrolling, that are fading, and that are dead, and how many bead stalks stand against June, when only last year's are left
const YEAR = [{ young: 0.88, fading: 0, straw: 0, beads: 1.6 }, { young: 0, fading: 0, straw: 0, beads: 1 }, { young: 0, fading: 0.55, straw: 0.15, beads: 2 }, { young: 0, fading: 0, straw: 1, beads: 2.6 }];

// Where in the atlas the leaflets of each season lie: a far picture takes the colour of the light through leaves from there
const WORN = [[0.48, 0.506, 0.745, 0.994], [0.48, 0.506, 0.745, 0.994], [0.377, 0.006, 0.488, 0.396], [0.495, 0.006, 0.694, 0.396]];

const patch = (key, name, min, max, step, field) => ({ key, name, min, max, step, get: (s) => s.foliage.patch[field], set: (s, v) => { s.foliage.patch = { ...s.foliage.patch, [field]: v }; } });
const leaf = (key, name, min, max, step, field) => ({ key, name, min, max, step, get: (s) => s.foliage[field], set: (s, v) => { s.foliage[field] = v; } });

export const sensitiveFern = {
  name: 'Sensitive Fern',
  latin: 'Onoclea sensibilis',
  category: 'shrub',
  bark: 'hornbeam_branch_albedo.png', barkTint: 0x5a4634,
  leaf: 'sensitive_fern_leaflets_albedo.png',
  biome: 'temperate',
  groundTexture: 'forest_floor_albedo.png', // (the app sets it on the floor of a wood)
  tileWorldSize: 0.2,
  plantSink: 0.02,
  foliageType: 'sprayClusters', woodless: true, // (no stem above the ground that a dial could make rounder)
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  controls: [
    { key: 'season', name: 'Season', dropdown: { 'April: fiddleheads': 0, June: 1, 'October: turning': 2, 'Winter: bead stalks': 3 }, get: (s) => s.foliage.season, set: (s, v) => { s.foliage.season = v; Object.assign(s.foliage, { year: YEAR[v], leafUV: WORN[v] }); } },
    leaf('beads', 'Bead stalks to a frond', 0, 0.6, 0.02, 'beads'),
    patch('patch', 'How wide the patch is (m)', 0.2, 3, 0.1, 'wide'),
    patch('dense', 'Fronds on a square metre', 4, 60, 1, 'dense'),
    leaf('frondLength', 'Length of the fronds (m)', 0.25, 1, 0.02, 'clusterSize'),
    leaf('spread', 'How far they lean (°)', 2, 50, 1, 'downAngle'),
    { key: 'arching', name: 'How much they arch over (°)', min: 0, max: 140, step: 2, get: (s) => s.foliage.blade.curl, set: (s, v) => { s.foliage.blade = { ...s.foliage.blade, curl: v }; } },
    leaf('toLight', 'How much all lean one way', 0, 2, 0.05, 'toLight'),
  ],
  advancedControls: [
    leaf('frondVary', 'How unlike the fronds are', 0, 0.5, 0.02, 'clusterSizeVar'),
    leaf('pairs', 'Pairs of free leaflets', 3, 9, 1, 'pairs'),
    leaf('stalk', 'Bare stalk', 0.25, 0.5, 0.01, 'stalk'),
  ],
  foliage: {
    kind: 'fern', leaflets: LEAFLETS,
    season: 1, year: YEAR[1], leafUV: WORN[1], beads: 0.16,
    patch: { wide: 1, dense: 32, tuft: [1, 1] },
    clustersPerBranch: 1, clusterSize: 0.62, clusterSizeVar: 0.22,
    downAngle: 9, downAngleV: 7,
    blade: { curl: 74 }, nod: [0.5, 0.2], fan: 30, toLight: 0.7,
    stalk: 0.46, stout: 0.72, tip: [0.19, 0.22], pairs: 6, opposite: 0.06, reach: 0.225, below: 0.42, small: 0, tiny: 0,
    form: [[0, 0.88], [0.2, 1], [0.5, 0.98], [0.8, 0.88], [1, 0.8]],
    angles: [[0, 112], [0.25, 98], [0.55, 80], [0.8, 68], [1, 60]],
    spaced: [[0, 1.2], [0.4, 1], [1, 0.8]],
    broad: 1.1, closed: 1.24, faceUp: 0.16, rise: [7, 1], hang: 0.3, sickle: 9, fold: 9, wave: 0.06, wing: [0.0022, 0.0085],
    curl: { coil: 0.0105, stalk: 0.0019 },
    alphaTest: 0.42, tint: 0xffffff,
    transmit: [0.482, 0.421, 0.123],
    vary: 0.22, underside: 0.35,
    sway: 0.2, flutterScale: 0.6,
  },
  params: {
    trunks: 1,
    plantVary: { size: 0.13, stems: 0, girth: 0, splay: 0 },
    rootCrownRadius: 0.001,
    firstForkHeight: 0.012,       // (the root itself stays in the soil)
    armLength: 0.004,
    forkGenerations: 1,
    branchiness: 0,
    trunkRadius: 0.003,
    trunkFlare: 0,
    minRadius: 0.002,
    gnarliness: 0,
    armBend: 0,
    curlUp: 0,
    trunkSegRes: 1,
    segCurveRes: 1,
    radialSegs: 3,
    tileWorldSize: 0.2,
    windWeightScale: 0,
  },
};
