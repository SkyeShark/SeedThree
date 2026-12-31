// Hay-scented fern (Dennstaedtia punctilobula): the lace of eastern American woods: pale yellow-green fronds, twice cut and lobed again, long-pointed and arching, that smell of new
// hay when they are crushed. Each rises by itself from a long, thin root that creeps on and forks year after year, and so it covers whole clearings, knee-high and closed.
//
// Every leaflet is its own (core/fern-patch.js), a feather of feathers, from photographs (recipes/hay_scented_fern_leaflets.json). The plant is planned from its seed: how the root
// runs, which frond rises where, how each leans, arches and bows; none runs through its neighbour. One of the first to turn in autumn: pale yellow, then tan.

// The cells of the atlas (scripts/texture/fern_feathers.py prints them)
const LEAFLETS = {
  green: [{ uv: [0.07031, 0.50586, 0.125, 0.99414], widthRatio: 0.224, foot: [0.504, 0.031], rim: [[0, 0.067, 0.91], [0.42, -0.062, 1.08], [0.78, 0.032, 0.986]], hull: [[0, 0.165, 0.776], [0.55, -0.08, 1.08]], cover: 0.536 }, { uv: [0.13086, 0.50586, 0.19092, 0.99414], widthRatio: 0.246, foot: [0.538, 0.031], rim: [[0, 0.147, 0.874], [0.42, -0.069, 1.073], [0.78, -0.027, 1.073]], hull: [[0, 0.234, 0.698], [0.55, -0.073, 1.073]], cover: 0.534 }, { uv: [0.19678, 0.50586, 0.27148, 0.99414], widthRatio: 0.306, foot: [0.533, 0.031], rim: [[0, 0.196, 0.98], [0.42, -0.059, 1.026], [0.78, 0.039, 0.878]], hull: [[0, 0.285, 0.913], [0.55, -0.059, 1.059]], cover: 0.47 }, { uv: [0.27734, 0.50586, 0.34131, 0.99414], widthRatio: 0.262, foot: [0.496, 0.031], rim: [[0, 0.167, 0.956], [0.42, -0.069, 1.011], [0.78, -0, 0.836]], hull: [[0, 0.238, 0.931], [0.55, -0.069, 1.069]], cover: 0.541 }, { uv: [0.34717, 0.50586, 0.40674, 0.99414], widthRatio: 0.244, foot: [0.496, 0.031], rim: [[0, 0.029, 0.939], [0.42, -0.022, 1.013], [0.78, 0.121, 0.739]], hull: [[0, 0.062, 0.947], [0.55, -0.074, 1.031]], cover: 0.518 }, { uv: [0.4126, 0.50586, 0.48242, 0.99414], widthRatio: 0.286, foot: [0.531, 0.031], rim: [[0, 0.099, 0.903], [0.42, -0.031, 1.063], [0.78, 0.267, 0.988]], hull: [[0, 0.088, 0.843], [0.55, -0.059, 1.063]], cover: 0.521 }],
  small: [{ uv: [0.55322, 0.50586, 0.61133, 0.83789], widthRatio: 0.35, foot: [0.473, 0.032], rim: [[0, 0.024, 1.02], [0.42, -0.076, 0.913], [0.78, -0.076, 0.683]], hull: [[0, 0.193, 1.011], [0.55, -0.076, 0.923]], cover: 0.486 }, { uv: [0.48828, 0.50586, 0.54736, 0.92578], widthRatio: 0.2814, foot: [0.512, 0.031], rim: [[0, 0.109, 0.998], [0.42, -0.065, 0.985], [0.78, -0.074, 0.925]], hull: [[0, 0.258, 0.948], [0.55, -0.074, 1.074]], cover: 0.577 }, { uv: [0.07031, 0.50586, 0.125, 0.99414], widthRatio: 0.224, foot: [0.504, 0.031], rim: [[0, 0.067, 0.91], [0.42, -0.062, 1.08], [0.78, 0.032, 0.986]], hull: [[0, 0.165, 0.776], [0.55, -0.08, 1.08]], cover: 0.536 }],
  tiny: [{ uv: [0.55322, 0.50586, 0.61133, 0.83789], widthRatio: 0.35, foot: [0.473, 0.032], rim: [[0, 0.024, 1.02], [0.42, -0.076, 0.913], [0.78, -0.076, 0.683]], hull: [[0, 0.193, 1.011], [0.55, -0.076, 0.923]], cover: 0.486 }],
  fading: [{ uv: [0.07031, 0.00586, 0.18164, 0.49414], widthRatio: 0.456, foot: [0.57, 0.031], rim: [[0, 0.004, 0.853], [0.42, -0.006, 1.039], [0.78, -0.039, 0.957]], hull: [[0, 0.081, 0.76], [0.55, -0.039, 1.039]], cover: 0.542 }, { uv: [0.1875, 0.00586, 0.25146, 0.49414], widthRatio: 0.262, foot: [0.496, 0.031], rim: [[0, 0.167, 0.956], [0.42, -0.069, 1.011], [0.78, -0, 0.836]], hull: [[0, 0.238, 0.931], [0.55, -0.069, 1.069]], cover: 0.541 }, { uv: [0.25732, 0.00586, 0.31201, 0.49414], widthRatio: 0.224, foot: [0.504, 0.031], rim: [[0, 0.067, 0.91], [0.42, -0.062, 1.08], [0.78, 0.032, 0.986]], hull: [[0, 0.165, 0.776], [0.55, -0.08, 1.08]], cover: 0.536 }],
  straw: [{ uv: [0.31787, 0.00586, 0.4292, 0.49414], widthRatio: 0.456, foot: [0.425, 0.031], rim: [[0, 0.142, 0.992], [0.42, -0.039, 1.001], [0.78, 0.038, 1.039]], hull: [[0, 0.236, 0.915], [0.55, -0.039, 1.039]], cover: 0.542 }, { uv: [0.43506, 0.00586, 0.48975, 0.49414], widthRatio: 0.224, foot: [0.504, 0.031], rim: [[0, 0.067, 0.91], [0.42, -0.062, 1.08], [0.78, 0.032, 0.986]], hull: [[0, 0.165, 0.776], [0.55, -0.08, 1.08]], cover: 0.536 }, { uv: [0.49561, 0.00586, 0.57031, 0.49414], widthRatio: 0.306, foot: [0.533, 0.031], rim: [[0, 0.196, 0.98], [0.42, -0.059, 1.026], [0.78, 0.039, 0.878]], hull: [[0, 0.285, 0.913], [0.55, -0.059, 1.059]], cover: 0.47 }],
  tips: [{ uv: [0.61719, 0.50586, 0.78564, 0.79883], widthRatio: 1.15, foot: [0.531, 0.023], rim: [[0, 0.06, 0.786], [0.42, -0.026, 1.026], [0.78, 0.32, 0.687]], hull: [[0, 0.023, 0.907], [0.55, -0.026, 1.026]], cover: 0.355 }, { uv: [0.57617, 0.00586, 0.72217, 0.25977], widthRatio: 1.15, foot: [0.531, 0.023], rim: [[0, 0.061, 0.788], [0.42, -0.03, 1.03], [0.78, 0.326, 0.687]], hull: [[0, 0.02, 0.908], [0.55, -0.03, 1.03]], cover: 0.354 }, { uv: [0.57617, 0.27539, 0.69971, 0.49023], widthRatio: 1.15, foot: [0.531, 0.024], rim: [[0, 0.062, 0.784], [0.42, -0.036, 1.036], [0.78, 0.334, 0.687]], hull: [[0, 0.014, 0.905], [0.55, -0.036, 1.036]], cover: 0.353 }],
  spears: [{ uv: [0.9209, 0.68359, 0.98828, 0.99414], cover: 0.7 }, { uv: [0.9209, 0.35156, 0.98828, 0.66211], cover: 0.7 }, { uv: [0.9209, 0.01953, 0.98828, 0.33008], cover: 0.732 }],
  stalk: { uv: [0.01758, 0, 0.03711, 1] }, rib: { uv: [0.04102, 0, 0.06055, 1] }, deadStalk: { uv: [0.00195, 0, 0.01367, 1] }, crook: { uv: [0.04102, 0, 0.06055, 1] },
};

// The share of the fronds that are still unrolling, that are fading, and that are dead
const YEAR = [{ young: 0.92, fading: 0, straw: 0 }, { young: 0, fading: 0, straw: 0 }, { young: 0, fading: 0.55, straw: 0.15 }, { young: 0, fading: 0.05, straw: 0.95 }];

// Where in the atlas the leaflets of each season lie: a far picture takes the colour of the light through leaves from there
const WORN = [[0.07, 0.506, 0.482, 0.994], [0.07, 0.506, 0.482, 0.994], [0.07, 0.006, 0.312, 0.494], [0.318, 0.006, 0.57, 0.494]];

const patch = (key, name, min, max, step, field) => ({ key, name, min, max, step, get: (s) => s.foliage.patch[field], set: (s, v) => { s.foliage.patch = { ...s.foliage.patch, [field]: v }; } });
const leaf = (key, name, min, max, step, field) => ({ key, name, min, max, step, get: (s) => s.foliage[field], set: (s, v) => { s.foliage[field] = v; } });

export const hayScentedFern = {
  name: 'Hay-scented Fern',
  latin: 'Dennstaedtia punctilobula',
  category: 'shrub',
  bark: 'hornbeam_branch_albedo.png', barkTint: 0x5a4634,
  leaf: 'hay_scented_fern_leaflets_albedo.png',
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
    patch('dense', 'Fronds on a square metre', 6, 80, 1, 'dense'),
    leaf('frondLength', 'Length of the fronds (m)', 0.25, 1, 0.02, 'clusterSize'),
    leaf('spread', 'How far they lean (°)', 4, 60, 1, 'downAngle'),
    { key: 'arching', name: 'How much they arch over (°)', min: 0, max: 140, step: 2, get: (s) => s.foliage.blade.curl, set: (s, v) => { s.foliage.blade = { ...s.foliage.blade, curl: v }; } },
    leaf('toLight', 'How much all lean one way', 0, 2, 0.05, 'toLight'),
  ],
  advancedControls: [
    leaf('frondVary', 'How unlike the fronds are', 0, 0.5, 0.02, 'clusterSizeVar'),
    leaf('pairs', 'Pairs of leaflets on a frond', 12, 30, 1, 'pairs'),
    leaf('stalk', 'Bare stalk', 0.14, 0.45, 0.01, 'stalk'),
  ],
  foliage: {
    kind: 'fern', leaflets: LEAFLETS,
    season: 1, year: YEAR[1], leafUV: WORN[1],
    patch: { wide: 0.95, dense: 42, tuft: [1, 1] }, farWide: 1.18,
    clustersPerBranch: 1, clusterSize: 0.68, clusterSizeVar: 0.2,
    downAngle: 18, downAngleV: 9,
    blade: { curl: 92 }, fan: 30, toLight: 0.7,
    stalk: 0.26, stout: 0.6, tip: [0.075, 0.09], pairs: 21, opposite: 0.16, reach: 0.19, below: 0, small: 0.36, tiny: 0.12,
    form: [[0, 0.8], [0.1, 0.94], [0.2, 1], [0.35, 0.95], [0.5, 0.82], [0.65, 0.64], [0.8, 0.43], [0.92, 0.26], [1, 0.16]],
    angles: [[0, 100], [0.15, 92], [0.4, 82], [0.65, 72], [0.85, 62], [1, 50]],
    spaced: [[0, 1.75], [0.15, 1.5], [0.35, 1.15], [0.6, 0.8], [0.8, 0.52], [1, 0.28]],
    closed: 0.97, faceUp: 0.42, rise: [8, -2], hang: 0.34, sickle: 17, fold: 9,
    curl: { coil: 0.0062, stalk: 0.0015 },
    alphaTest: 0.42, tint: 0xffffff,
    transmit: [0.506, 0.402, 0.157],
    vary: 0.24, underside: 0.3,
    sway: 0.24, flutterScale: 0.6,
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
