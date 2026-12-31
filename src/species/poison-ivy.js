// Poison ivy (Toxicodendron radicans): leaves of three. Common in every wood, on every bank and fence of eastern America, and not to be touched: a low growth over
// the ground, or a ropy vine that climbs a trunk and there sends out leafy branches of an arm's length on all sides, so that the tree wears a thick green sleeve.
// Shining in summer, one of the first and brightest in autumn, yellow, orange and scarlet at once; ivory berries hang on all winter.
//
// The stems feel their way over what they climb (core/climber.js); every leaf is three leaflets round the end of its stalk, each a bent card at life size, cut from
// one photograph (scripts/texture/recipes/poison_ivy_single.json) and given its seasons (poison_ivy_seasons.json, leaf_seasons.py). Berries: scripts/make_berries.py.
import { climberControls, climberAdvancedControls } from './climber-controls.js';

const column = (i) => ({ uv: [0.00293 + i * 0.25, 0.00586, 0.24707 + i * 0.25, 0.75], widthRatio: 0.6562, size: 1 }), wear = (...shares) => shares.map((share, i) => ({ ...column(i), share })).filter((p) => p.share > 0);
const LEAVES = [wear(1, 0, 0, 0), wear(0.5, 0.3, 0.2, 0), wear(0.05, 0.25, 0.4, 0.3)]; // June; September; October
const BERRIES = { mesh: 'poison_ivy_berries.glb', perBranch: 1, chance: 1, startFrac: 0, maxCount: 0, outside: 0.7, scaleVar: 0.15, tiltVar: 40 };
const season = {
  key: 'season', name: 'Season', dropdown: { Summer: 0, 'September: turning': 1, 'October: orange and scarlet': 2 },
  get: (s) => Math.max(0, LEAVES.indexOf(s.foliage?.pictures)), set: (s, v) => { if (s.foliage) s.foliage.pictures = LEAVES[Number(v)] ?? LEAVES[0]; },
};
const berries = {
  key: 'berries', name: 'Clusters of berries', min: 0, max: 160, step: 5, get: (s) => s.fruit?.maxCount ?? 0,
  set: (s, v) => { s.fruit = { ...BERRIES, maxCount: Math.round(v), ...(season.get(s) ? { skin: [0.5, 0] } : { scale: 0.85 }) }; },
};

export const poisonIvy = {
  name: 'Poison Ivy',
  latin: 'Toxicodendron radicans',
  category: 'shrub',
  bark: 'white_oak_albedo.png',
  leaf: 'poison_ivy_seasons_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.0,
  barkLayers: { young: 0.95, youngBelow: [0.022, 0.05], youngColor: [0.105, 0.066, 0.043] }, // the vines brown, against the trunk's grey
  plantSink: 0.02,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.5, billboard: 7 },
  controls: [
    ...climberControls({
      leafletSize: [0.05, 0.2], shootLength: [0.1, 1],
      onTheGround: { climb: { height: 0.9, starts: 11, most: 30, apart: 0.16, fork: 0.6, reach: [0.7, 1.3], wander: 34, bare: 0, leaf: { every: 0.12, stalk: 0.17, vary: 0.5, out: 1, up: 0, side: 0.35, thick: 0.0014 }, shoots: null }, foliage: { droop: 6 } },
    }), season, berries,
  ],
  advancedControls: climberAdvancedControls(),
  fruit: BERRIES,
  foliage: {
    pictures: LEAVES[0], picturePer: 'twig', apart: true, leafUV: LEAVES[0][0].uv, widthRatio: LEAVES[0][0].widthRatio,
    clustersPerBranch: 3, clusterSize: 0.118, clusterSizeVar: 0.2, clusterQuads: 1,
    blade: { fold: 12, curl: 22, rows: 1, far: [1, 1] },
    alphaTest: 0.42, tint: 0xffffff, transmit: [0.88, 0.492, 0.078], // (the light through a leaf has the leaf's own colour in the picture)
    whorlSize: 'all', rotate: 60, rotateV: 25,
    downAngle: 72, downAngleV: 10, droop: 20, droopV: 10, startFrac: 0.995,
    parentSprays: 0, lengthScaled: 0, windFloor: 0.06, flutterScale: 2,
  },
  params: {
    climb: {
      on: 'trunk', radius: 0.18, height: 3.3, width: 2.4, host: true, starts: 7, round: 1, step: 0.07, wander: 18, rise: 1.1, apart: 0.14, fork: 0.4, forkAngle: 34, reach: [0.7, 1], thick: 0.015, thin: 0.0032, bare: 0.1,
      leaf: { every: 0.13, stalk: 0.1, vary: 0.35, out: 0.65, up: 0.6, side: 0.75, thick: 0.0016 },
      shoots: { every: 0.14, long: 0.23, vary: 0.55, thick: 0.0045, out: 0.8, up: 0.4, sag: 78, leaves: 5, stalk: 0.08, from: 0.08 }, // a forearm long, bowed under their leaves
      roots: { every: 0.034, long: 0.034, thick: 0.001, from: 0.0068 }, // the hairy vine
    },
    plantVary: { size: 0.26, stems: 0.3, splay: 0.3 },
    radialSegs: 4, minRadius: 0.001, tileWorldSize: 1.0, windWeightScale: 0.5,
  },
};
