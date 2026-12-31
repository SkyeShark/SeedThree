// New York fern (Amauropelta noveboracensis, long Thelypteris): thin, light yellow-green fronds, knee-high at most, that cover the floor of eastern American woods in loose
// patches wherever a tree has let the light in. A frond tapers to both ends: its longest leaflets stand in the middle, the lowest have shrunk to little ears far
// down the stalk. They rise two to four together from a root that creeps under the litter, and all lean to the light.
//
// Every leaflet is its own (core/fern-patch.js), a feather cut into round lobes, from photographs (recipes/new_york_fern_leaflets.json). The plant is planned from its seed:
// how the root runs, what rises where, how each frond leans, arches and bows; none runs through its neighbour. It dies back every autumn, yellow, then straw.

// The cells of the atlas (scripts/texture/fern_feathers.py prints them)
const LEAFLETS = {
  green: [{ uv: [0.09896, 0.50586, 0.19922, 0.99414], widthRatio: 0.308, foot: [0.488, 0.031], rim: [[0, 0.012, 1.034], [0.42, -0.044, 0.892], [0.78, -0.058, 1.04]], hull: [[0, 0.208, 0.941], [0.55, -0.058, 1.058]], cover: 0.507 }, { uv: [0.29232, 0.50586, 0.35417, 0.99414], widthRatio: 0.19, foot: [0.497, 0.031], rim: [[0, 0.08, 0.895], [0.42, -0.082, 1.019], [0.78, -0.095, 0.765]], hull: [[0, 0.238, 0.896], [0.55, -0.095, 1.057]], cover: 0.543 }, { uv: [0.36198, 0.50586, 0.42773, 0.99414], widthRatio: 0.202, foot: [0.506, 0.031], rim: [[0, 0.08, 0.981], [0.42, -0.036, 1.024], [0.78, -0.061, 0.805]], hull: [[0, 0.13, 0.944], [0.55, -0.089, 1.089]], cover: 0.512 }, { uv: [0.43555, 0.50586, 0.50651, 0.97461], widthRatio: 0.2271, foot: [0.513, 0.031], rim: [[0, 0.015, 0.937], [0.42, -0.007, 1.071], [0.78, 0.05, 1.045]], hull: [[0, 0.034, 0.791], [0.55, -0.083, 1.083]], cover: 0.605 }, { uv: [0.51432, 0.50586, 0.58789, 0.91602], widthRatio: 0.269, foot: [0.525, 0.031], rim: [[0, -0.008, 0.889], [0.42, 0.031, 1.026], [0.78, -0.08, 0.814]], hull: [[0, 0.057, 0.885], [0.55, -0.08, 1.08]], cover: 0.577 }, { uv: [0.5957, 0.50586, 0.66471, 0.92578], widthRatio: 0.2465, foot: [0.515, 0.031], rim: [[0, -0.006, 0.996], [0.42, 0.014, 0.989], [0.78, -0.007, 0.913]], hull: [[0, 0.023, 0.944], [0.55, -0.085, 1.085]], cover: 0.578 }],
  small: [{ uv: [0.20703, 0.50586, 0.28451, 0.89648], widthRatio: 0.2975, foot: [0.462, 0.031], rim: [[0, 0.007, 1.038], [0.42, -0.022, 0.853], [0.78, 0.29, 0.63]], hull: [[0, -0.014, 1.032], [0.55, 0.014, 0.822]], cover: 0.427 }, { uv: [0.67253, 0.50586, 0.75, 0.80859], widthRatio: 0.3839, foot: [0.481, 0.032], rim: [[0, -0.029, 1.048], [0.42, 0.119, 0.845], [0.78, 0.264, 0.525]], hull: [[0, -0.027, 1.065], [0.55, 0.158, 0.711]], cover: 0.374 }],
  tiny: [{ uv: [0.67253, 0.83496, 0.73893, 0.98145], widthRatio: 0.68, foot: [0.586, 0.112], rim: [[0, 0.193, 0.995], [0.42, -0.088, 0.995], [0.78, -0.088, 1.042]], hull: [[0, -0.088, 0.874], [0.55, -0.088, 1.088]], cover: 0.71 }, { uv: [0.75781, 0.80566, 0.81055, 0.92285], widthRatio: 0.675, foot: [0.546, 0.263], rim: [[0, 0.008, 0.546], [0.42, -0.04, 0.942], [0.78, 0.059, 1.111]], hull: [[0, 0.118, 1.111], [0.55, -0.111, 1.111]], cover: 0.57 }],
  fading: [{ uv: [0.09896, 0.00586, 0.19141, 0.49414], widthRatio: 0.284, foot: [0.52, 0.031], rim: [[0, 0.041, 0.983], [0.42, -0.063, 1.034], [0.78, 0.315, 0.861]], hull: [[0, 0.003, 0.939], [0.55, -0.025, 1.063]], cover: 0.511 }, { uv: [0.19922, 0.00586, 0.28841, 0.49414], widthRatio: 0.274, foot: [0.48, 0.031], rim: [[0, 0.107, 0.982], [0.42, -0.064, 1.04], [0.78, 0.215, 0.72]], hull: [[0, 0.093, 0.996], [0.55, -0.059, 0.996]], cover: 0.529 }, { uv: [0.29622, 0.00586, 0.39844, 0.49414], widthRatio: 0.314, foot: [0.497, 0.031], rim: [[0, 0.011, 0.951], [0.42, -0.021, 1.02], [0.78, -0.057, 1.057]], hull: [[0, 0.119, 0.9], [0.55, -0.057, 1.057]], cover: 0.636 }],
  straw: [{ uv: [0.40625, 0.00586, 0.50456, 0.49414], widthRatio: 0.302, foot: [0.534, 0.031], rim: [[0, 0.313, 0.899], [0.42, -0.06, 1.01], [0.78, -0.06, 1.06]], hull: [[0, -0.06, 1.06], [0.55, -0.06, 1.06]], cover: 0.621 }, { uv: [0.51237, 0.00586, 0.57227, 0.49414], widthRatio: 0.184, foot: [0.462, 0.031], rim: [[0, 0.059, 1.001], [0.42, -0.05, 0.987], [0.78, 0.046, 0.714]], hull: [[0, 0.122, 0.958], [0.55, -0.098, 1.073]], cover: 0.436 }, { uv: [0.58008, 0.00586, 0.66927, 0.49414], widthRatio: 0.274, foot: [0.48, 0.031], rim: [[0, 0.107, 0.982], [0.42, -0.064, 1.04], [0.78, 0.215, 0.72]], hull: [[0, 0.093, 0.996], [0.55, -0.059, 0.996]], cover: 0.529 }],
  tips: [{ uv: [0.75781, 0.50586, 0.87044, 0.75], widthRatio: 0.692, foot: [0.415, 0.023], rim: [[0, 0.13, 0.797], [0.42, -0.052, 1.052], [0.78, 0.163, 0.604]], hull: [[0, 0.125, 0.886], [0.55, -0.052, 1.052]], cover: 0.398 }, { uv: [0.67708, 0.00586, 0.78971, 0.25], widthRatio: 0.692, foot: [0.415, 0.023], rim: [[0, 0.13, 0.797], [0.42, -0.052, 1.052], [0.78, 0.163, 0.604]], hull: [[0, 0.125, 0.886], [0.55, -0.052, 1.052]], cover: 0.398 }, { uv: [0.67708, 0.26562, 0.78125, 0.49023], widthRatio: 0.6957, foot: [0.417, 0.024], rim: [[0, 0.136, 0.796], [0.42, -0.056, 1.056], [0.78, 0.143, 0.593]], hull: [[0, 0.147, 0.885], [0.55, -0.056, 1.056]], cover: 0.396 }],
  spears: [{ uv: [0.91536, 0.71289, 0.99219, 0.99414], cover: 0.814 }, { uv: [0.91536, 0.41992, 0.99219, 0.70117], cover: 0.756 }, { uv: [0.91536, 0.12695, 0.99219, 0.4082], cover: 0.755 }],
  stalk: { uv: [0.02344, 0, 0.04948, 1] }, rib: { uv: [0.05469, 0, 0.08594, 1] }, deadStalk: { uv: [0.0026, 0, 0.01823, 1] }, crook: { uv: [0.05469, 0, 0.08594, 1] },
};

// The share of the fronds that are still unrolling, that are fading, and that are dead
const YEAR = [{ young: 0.92, fading: 0, straw: 0 }, { young: 0, fading: 0, straw: 0 }, { young: 0, fading: 0.45, straw: 0.16 }, { young: 0, fading: 0.06, straw: 0.94 }];

// Where in the atlas the leaflets of each season lie: a far picture takes the colour of the light through leaves from there
const WORN = [[0.099, 0.506, 0.665, 0.994], [0.099, 0.506, 0.665, 0.994], [0.099, 0.006, 0.398, 0.494], [0.406, 0.006, 0.669, 0.494]];

const patch = (key, name, min, max, step, field) => ({ key, name, min, max, step, get: (s) => s.foliage.patch[field], set: (s, v) => { s.foliage.patch = { ...s.foliage.patch, [field]: v }; } });
const leaf = (key, name, min, max, step, field) => ({ key, name, min, max, step, get: (s) => s.foliage[field], set: (s, v) => { s.foliage[field] = v; } });

export const newYorkFern = {
  name: 'New York Fern',
  latin: 'Amauropelta noveboracensis',
  synonyms: ['Thelypteris noveboracensis', 'Parathelypteris noveboracensis'],
  category: 'shrub',
  bark: 'hornbeam_branch_albedo.png', barkTint: 0x5a4634,
  leaf: 'new_york_fern_leaflets_albedo.png',
  biome: 'temperate',
  groundTexture: 'forest_floor_albedo.png', // (the app sets it on the floor of a wood)
  tileWorldSize: 0.2,
  plantSink: 0.02,
  foliageType: 'sprayClusters', woodless: true, // (no stem above the ground that a dial could make rounder)
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  controls: [
    { key: 'season', name: 'Season', dropdown: { 'April: fiddleheads': 0, June: 1, 'September: turning': 2, 'November: straw': 3 }, get: (s) => s.foliage.season, set: (s, v) => { s.foliage.season = v; Object.assign(s.foliage, { year: YEAR[v], leafUV: WORN[v] }); } },
    patch('patch', 'How wide the patch is (m)', 0.2, 3, 0.1, 'wide'),
    patch('dense', 'Fronds on a square metre', 6, 120, 1, 'dense'),
    leaf('frondLength', 'Length of the fronds (m)', 0.2, 0.8, 0.02, 'clusterSize'),
    leaf('spread', 'How far they lean (°)', 4, 60, 1, 'downAngle'),
    { key: 'arching', name: 'How much they arch over (°)', min: 0, max: 140, step: 2, get: (s) => s.foliage.blade.curl, set: (s, v) => { s.foliage.blade = { ...s.foliage.blade, curl: v }; } },
    leaf('toLight', 'How much all lean one way', 0, 2, 0.05, 'toLight'),
  ],
  advancedControls: [
    leaf('frondVary', 'How unlike the fronds are', 0, 0.5, 0.02, 'clusterSizeVar'),
    leaf('pairs', 'Pairs of leaflets on a frond', 12, 30, 1, 'pairs'),
    leaf('stalk', 'Bare stalk', 0.12, 0.45, 0.01, 'stalk'),
  ],
  foliage: {
    kind: 'fern', leaflets: LEAFLETS,
    season: 1, year: YEAR[1], leafUV: WORN[1],
    patch: { wide: 0.86, dense: 60, tuft: [1, 4] }, farWide: 1.36,
    clustersPerBranch: 1, clusterSize: 0.5, clusterSizeVar: 0.2,
    downAngle: 24, downAngleV: 11,
    blade: { curl: 86 }, fan: 46, toLight: 0.6,
    stalk: 0.15, stout: 0.62, tip: [0.075, 0.09], pairs: 23, opposite: 0.2, reach: 0.175,
    form: [[0, 0.07], [0.08, 0.13], [0.16, 0.3], [0.24, 0.62], [0.32, 0.88], [0.42, 1], [0.55, 0.96], [0.7, 0.78], [0.85, 0.48], [1, 0.2]],
    angles: [[0, 122], [0.15, 116], [0.3, 100], [0.5, 87], [0.7, 74], [0.85, 62], [1, 48]],
    spaced: [[0, 1.55], [0.12, 1.4], [0.25, 1.1], [0.55, 1], [0.8, 0.66], [1, 0.3]],
    closed: 1.12, faceUp: 0.5, rise: [6, -3], hang: 0.26, sickle: 14, fold: 10,
    alphaTest: 0.42, tint: 0xffffff,
    transmit: [0.606, 0.414, 0.183],
    vary: 0.24, underside: 0.3,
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
