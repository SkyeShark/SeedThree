// Virginia creeper (Parthenocissus quinquefolia): the vine with five fingers of the woods, fences and walls of eastern America: thin stems that hold on by
// little discs and run straight up a trunk, out along a wall or over the forest floor, a leaf on a long stalk every hand's breadth; in October, before any tree,
// scarlet, with blue-black berries on coral stalks.
//
// The stems feel their way over what they climb (core/climber.js); every leaf is five leaflets round the end of its stalk, each a bent card at life size, cut from
// one photograph (scripts/texture/recipes/virginia_creeper_single.json) and given its seasons (virginia_creeper_seasons.json, leaf_seasons.py). Berries:
// scripts/make_berries.py. The trunk, if it is shown, wears the bark of the white oak.
import { climberControls, climberAdvancedControls } from './climber-controls.js';

const column = (i) => ({ uv: [0.00293 + i * 0.25, 0.00586, 0.24707 + i * 0.25, 0.90723], widthRatio: 0.5417, size: 1 }), wear = (...shares) => shares.map((share, i) => ({ ...column(i), share })).filter((p) => p.share > 0);
const LEAVES = [wear(1, 0, 0, 0), wear(0.45, 0.4, 0.15, 0), wear(0, 0.12, 0.6, 0.28)]; // June; September; October
const BERRIES = { mesh: 'virginia_creeper_berries.glb', perBranch: 1, chance: 1, startFrac: 0, maxCount: 0, outside: 0.7, scaleVar: 0.15, tiltVar: 30 };
const season = {
  key: 'season', name: 'Season', dropdown: { Summer: 0, 'September: turning': 1, 'October: red': 2 },
  get: (s) => Math.max(0, LEAVES.indexOf(s.foliage?.pictures)), set: (s, v) => { if (s.foliage) s.foliage.pictures = LEAVES[Number(v)] ?? LEAVES[0]; },
};
const berries = { // (after the season: green ones in summer, blue-black ones from September on)
  key: 'berries', name: 'Clusters of berries', min: 0, max: 120, step: 5, get: (s) => s.fruit?.maxCount ?? 0,
  set: (s, v) => { s.fruit = { ...BERRIES, maxCount: Math.round(v), ...(season.get(s) ? { skin: [0.5, 0] } : { scale: 0.85 }) }; },
};

export const virginiaCreeper = {
  name: 'Virginia Creeper',
  latin: 'Parthenocissus quinquefolia',
  category: 'shrub',
  bark: 'white_oak_albedo.png',
  leaf: 'virginia_creeper_seasons_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.0,
  barkLayers: { young: 0.95, youngBelow: [0.02, 0.05], youngColor: [0.135, 0.07, 0.048] }, // the stems red-brown, against the trunk's grey
  plantSink: 0.02,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.5, billboard: 7 },
  controls: [
    ...climberControls({
      leafletSize: [0.04, 0.16], thick: [2, 30],
      onTheGround: { climb: { height: 0.9, starts: 8, most: 22, apart: 0.2, fork: 0.5, reach: [0.8, 1.5], wander: 30, leaf: { every: 0.13, stalk: 0.12, vary: 0.5, out: 1, up: 0, side: 0.35, thick: 0.0012 }, shoots: null }, foliage: { droop: 4 } },
    }), season, berries,
  ],
  advancedControls: climberAdvancedControls(),
  fruit: BERRIES,
  foliage: {
    pictures: LEAVES[0], picturePer: 'twig', apart: true, leafUV: LEAVES[0][0].uv, widthRatio: LEAVES[0][0].widthRatio,
    clustersPerBranch: 5, clusterSize: 0.1, clusterSizeVar: 0.16, clusterQuads: 1,
    blade: { fold: 10, curl: 26, rows: 1, far: [1, 1] },
    alphaTest: 0.42, tint: 0xffffff, transmit: [0.83, 0.203, 0.071], // (the light through a leaf has the leaf's own colour in the picture)
    whorlSize: 'all', rotate: 37, rotateV: 20,
    downAngle: 76, downAngleV: 9, droop: 15, droopV: 9, startFrac: 0.995,
    parentSprays: 0, lengthScaled: 0, windFloor: 0.06, flutterScale: 2,
  },
  params: {
    climb: {
      on: 'trunk', radius: 0.17, height: 3.6, width: 2.6, host: true, starts: 6, round: 0.9, step: 0.065, wander: 20, rise: 1, apart: 0.17, fork: 0.45, forkAngle: 40, reach: [0.45, 1], thick: 0.0075, thin: 0.0019, bare: 0,
      leaf: { every: 0.085, stalk: 0.075, vary: 0.4, out: 0.6, up: 0.6, side: 0.75, thick: 0.0013 },
      shoots: { every: 1.5, long: 0.3, vary: 0.5, thick: 0.0028, out: 0.45, hang: true, leaves: 4, stalk: 0.06, from: 0.25 }, // (some fall along the trunk)
    },
    plantVary: { size: 0.26, stems: 0.3, splay: 0.3 },
    radialSegs: 4, minRadius: 0.0008, tileWorldSize: 1.0, windWeightScale: 0.5,
  },
};
