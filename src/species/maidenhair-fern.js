// Northern maidenhair (Adiantum pedatum): the most graceful fern of rich, shady slopes in eastern North America. A black, shining, wire-thin stalk forks at its top into two arms that
// curve back until they almost close to a ring, and all along their outer side run the fingers, held out level like the ribs of a fan, each with two rows of small, thin, blue-green
// leaflets, straight on one margin and scalloped on the other.
//
// The plant is planned from its seed (core/fern-fan.js): how the root creeps, which stalk rises where and how high, how each fan turns to the light; one lies over the next like roof tiles,
// none runs through another. Every leaflet is cut from a photograph (recipes/maidenhair_fern_leaflets.json). In April it comes up as wine-dark wires with a bunch of coils; in October it is yellow.

// The cells of the atlas (scripts/texture/fern_feathers.py prints them)
const LEAFLETS = {
  green: [{ uv: [0.07324, 0.67383, 0.19141, 0.99023], widthRatio: 0.7469, foot: [0.131, 0.006], cover: 0.739 }, { uv: [0.20117, 0.67383, 0.30469, 0.99023], widthRatio: 0.6543, foot: [0.125, 0.006], cover: 0.676 }, { uv: [0.31445, 0.67383, 0.40527, 0.99023], widthRatio: 0.5741, foot: [0.129, 0.006], cover: 0.706 }, { uv: [0.41504, 0.67383, 0.50195, 0.99023], widthRatio: 0.5494, foot: [0.128, 0.006], cover: 0.739 }, { uv: [0.51172, 0.67383, 0.58984, 0.99023], widthRatio: 0.4938, foot: [0.149, 0.006], cover: 0.687 }],
  fading: [{ uv: [0.07324, 0.38086, 0.16309, 0.6543], widthRatio: 0.6571, foot: [0.134, 0.007], cover: 0.671 }, { uv: [0.17285, 0.38086, 0.25195, 0.6543], widthRatio: 0.5786, foot: [0.13, 0.007], cover: 0.699 }, { uv: [0.26172, 0.38086, 0.33008, 0.6543], widthRatio: 0.5, foot: [0.149, 0.007], cover: 0.679 }],
  straw: [{ uv: [0.33984, 0.38086, 0.44238, 0.6543], widthRatio: 0.75, foot: [0.13, 0.007], cover: 0.734 }, { uv: [0.45215, 0.38086, 0.52734, 0.6543], widthRatio: 0.55, foot: [0.129, 0.007], cover: 0.735 }],
  tips: [{ uv: [0.51172, 0.67383, 0.58984, 0.99023], widthRatio: 0.4938, foot: [0.149, 0.006], cover: 0.687 }, { uv: [0.26172, 0.38086, 0.33008, 0.6543], widthRatio: 0.5, foot: [0.149, 0.007], cover: 0.679 }, { uv: [0.45215, 0.38086, 0.52734, 0.6543], widthRatio: 0.55, foot: [0.129, 0.007], cover: 0.735 }],
  fingers: [[{ uv: [0.6416, 0.00977, 0.75293, 0.99023], cover: 0.628, finger: 0.47 }, { uv: [0.7627, 0.00977, 0.87402, 0.99023], cover: 0.588, finger: 0.47 }], [{ uv: [0.88379, 0.50977, 0.99512, 0.99023], cover: 0.71, finger: 0.47 }], [{ uv: [0.88379, 0.00977, 0.99512, 0.49023], cover: 0.672, finger: 0.45 }]],
  stalk: { uv: [0.00391, 0, 0.01562, 1] }, rib: { uv: [0.00391, 0, 0.01562, 1] }, deadStalk: { uv: [0.02344, 0, 0.03516, 1] }, crook: { uv: [0.04297, 0, 0.05469, 1] },
};

// The share of the fans that are still unrolling, that are fading, and that are dead
const YEAR = [{ young: 0.92, fading: 0, straw: 0 }, { young: 0, fading: 0, straw: 0 }, { young: 0, fading: 0.6, straw: 0.12 }, { young: 0, fading: 0.05, straw: 0.95 }];

// Where in the atlas the leaflets of each season lie: a far picture takes the colour of the light through leaves from there
const WORN = [[0.073, 0.674, 0.59, 0.99], [0.073, 0.674, 0.59, 0.99], [0.073, 0.381, 0.33, 0.654], [0.34, 0.381, 0.527, 0.654]];

const patch = (key, name, min, max, step, field) => ({ key, name, min, max, step, get: (s) => s.foliage.patch[field], set: (s, v) => { s.foliage.patch = { ...s.foliage.patch, [field]: v }; } });
const finger = (key, name, min, max, step, field) => ({ key, name, min, max, step, get: (s) => s.foliage.fingers[field], set: (s, v) => { s.foliage.fingers = { ...s.foliage.fingers, [field]: v }; } });
const leaf = (key, name, min, max, step, field) => ({ key, name, min, max, step, get: (s) => s.foliage[field], set: (s, v) => { s.foliage[field] = v; } });

export const maidenhairFern = {
  name: 'Maidenhair Fern',
  latin: 'Adiantum pedatum',
  category: 'shrub',
  bark: 'hornbeam_branch_albedo.png', barkTint: 0x5a4634,
  leaf: 'maidenhair_fern_leaflets_albedo.png',
  biome: 'temperate',
  groundTexture: 'forest_floor_albedo.png', // (the app sets it on the floor of a wood)
  tileWorldSize: 0.2,
  plantSink: 0.02,
  foliageType: 'sprayClusters', woodless: true, // (no stem above the ground that a dial could make rounder)
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  controls: [
    { key: 'season', name: 'Season', dropdown: { 'April: fiddleheads': 0, June: 1, 'October: turning': 2, 'November: withered': 3 }, get: (s) => s.foliage.season, set: (s, v) => { s.foliage.season = v; Object.assign(s.foliage, { year: YEAR[v], leafUV: WORN[v] }); } },
    patch('patch', 'How wide the patch is (m)', 0.2, 2, 0.1, 'wide'),
    patch('dense', 'Stalks on a square metre', 4, 50, 1, 'dense'),
    leaf('tall', 'Height of the stalks (m)', 0.14, 0.6, 0.02, 'clusterSize'),
    finger('fingers', 'Fingers on each arm', 2, 8, 1, 'many'),
    finger('fingerLength', 'Length of the longest finger (m)', 0.08, 0.36, 0.01, 'long'),
    { key: 'arching', name: 'How far they bend down (°)', min: 0, max: 110, step: 2, get: (s) => s.foliage.blade.curl, set: (s, v) => { s.foliage.blade = { ...s.foliage.blade, curl: v }; } },
    leaf('toLight', 'How much all look one way', 0, 2, 0.05, 'toLight'),
  ],
  advancedControls: [
    leaf('frondVary', 'How unlike the fans are', 0, 0.4, 0.02, 'clusterSizeVar'),
    leaf('tilt', 'How far a fan dips to the light (°)', 0, 40, 1, 'tilt'),
    finger('arm', 'Length of an arm (m)', 0.04, 0.2, 0.005, 'arm'),
  ],
  foliage: {
    kind: 'fern', leaflets: LEAFLETS,
    season: 1, year: YEAR[1], leafUV: WORN[1],
    patch: { wide: 0.68, dense: 29, tuft: [1, 3] },
    fingers: { many: 5, long: 0.235, last: 0.42, arm: 0.1, leaflet: 0.0175, space: 0.0086 },
    clustersPerBranch: 1, clusterSize: 0.36, clusterSizeVar: 0.18,
    downAngle: 9, tilt: 9, toLight: 0.8,
    blade: { curl: 42 },
    alphaTest: 0.42, tint: 0xffffff,
    transmit: [0.551, 0.433, 0.168],
    vary: 0.24, underside: 0.35,
    sway: 0.12, flutterScale: 0.8,
  },
  params: {
    trunks: 1,
    plantVary: { size: 0.12, stems: 0, girth: 0, splay: 0 },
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
