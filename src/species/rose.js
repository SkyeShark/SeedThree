// Shrub rose (Rosa): a loose fountain of green, arching canes, leaves of seven toothed leaflets, and flowers by ones, twos and threes at the ends of
// the side shoots, from June to the frost.
//
// How many petals is a dial: none bred into it and it is the wild dog rose, five petals round a ring of golden stamens; twice over and it is a
// cabbage rose. Every flower grows from the plant's seed (core/flower-heads.js); wild ones set hips, green, then red (the season dial).
// The leaf is put together from a photographed leaflet (recipes/rose_leaf.json); petals and hips wear measured colours (rose_flowers.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';
import { flowerControls } from './flower-controls.js';

const LEAF = [0.2666, 0, 0.7334, 0.9922];

// Three petals as their photographs show them (scripts/texture/petals.py --nets), the last notched like a wild rose's: the outline a flower's petals are cut to, close by.
const PETALS = { each: true, vary: 0.6, curl: 24, twist: 6, wave: [1.6, 0.03], wrap: [1, 0.3], tired: 0.06, deep: 0.55, soft: 0.06, across: [1, 3, 3, 4, 3], rim: [1, 3, 4, 5, 4], nets: [
  [[0, 0, 0, 0, 0, 0], [0.4, 0.3, -0.487, 0.151, 0.492, 0.31], [0.72, 0.69, -0.584, 0.577, 0.594, 0.66], [0.9, 0.903, -0.438, 0.785, 0.451, 0.876], [1, 0.988, -0.315, 0.884, 0.33, 0.944]],
  [[0, 0, 0, 0, 0, 0], [0.4, 0.291, -0.545, 0.248, 0.542, 0.291], [0.72, 0.705, -0.688, 0.659, 0.682, 0.672], [0.9, 0.934, -0.52, 0.904, 0.512, 0.867], [1, 1.012, -0.38, 0.99, 0.372, 0.925]],
  [[0, 0, 0, 0, 0, 0], [0.4, 0.37, -0.332, 0.368, 0.316, 0.324], [0.72, 0.745, -0.466, 0.688, 0.446, 0.7], [0.9, 0.92, -0.365, 0.869, 0.33, 0.87], [1, 0.95, -0.267, 0.956, 0.227, 0.93]]] };

export const rose = {
  name: 'Shrub Rose',
  latin: 'Rosa × hybrida',
  category: 'shrub',
  bark: 'rose_cane_albedo.png',
  leaf: 'rose_leaf_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.3,
  plantSink: 0.02,
  foliageType: 'sprayClusters',
  lodDistanceMultipliers: { lod1: 1.4, lod2: 3, billboard: 5.5 },
  controls: [
    ...shrubControls({ forkGenerations: [2, 9], stems: [2, 20], stemSplay: [6, 45], armLength: [0.14, 0.5], sprayCount: [3, 40], spraySize: [0.05, 0.16] }),
    ...flowerControls({ colours: { Pink: 0, Red: 1, White: 2, Yellow: 3 }, petals: true, fruit: 'Hips set', season: 'Season: bud, flower, hip' }),
  ],
  advancedControls: shrubAdvancedControls(),
  bloomStalks: {
    map: 'rose_flowers', columns: 26, gutter: 4 / 144, parts: { petal: [0, 4, 3], bud: [12, 4], fruit: [16, 2], stalk: [18, 1], centre: [19, 1], anther: [20, 1], faded: [21, 1], heart: [22, 4] }, kinds: 18, upright: 0.35, close: 0.7,
    head: {
      form: 'dome', count: 2.2, radius: 0.05, flat: 0.9, span: 78, stalk: 0.025, thick: 0.0021, tight: 0.7, jitter: 0.2, up: 0.3, order: 'any',
      flower: {
        layers: [
          { ...PETALS, n: 5, rows: 4, long: 0.034, wide: 0.037, open: [38, 88], cup: 0.34, heart: true, outline: [[0, 0.2], [0.52, 1], [0.86, 0.92], [1, 0.56]], inner: [[0, 0.2], [0.58, 1], [1, 0.66]] }, // (inner: the outline of the rings within)
          { n: 5, part: 'stalk', fine: true, long: 0.021, wide: 0.0075, open: [92, 138], cup: 0.5, soft: 0, outline: [[0, 0.8], [0.4, 1], [1, 0]] },
        ],
        centre: { long: 0.008, wide: 0.0165, at: 0.0045, sides: 7, rows: [[0, 0.35], [0.62, 1], [1, 0]], close: { long: 0.0032, wide: 0.009, at: 0.003, sides: 6 } },
        heart: { long: 0.004, wide: 0.024, at: 0.0125 }, // (of a double one; a wild one shows its stamens)
        stamens: { n: 24, long: 0.0115, out: 52, wide: 0.0005, head: 0.0021 },
      },
      bud: { long: 0.021, wide: 0.012, sides: 5, rows: [[0, 0.45], [0.35, 1], [0.7, 0.7], [1, 0]] },
      fruit: { long: 0.02, wide: 0.0135, nod: 0.1, sides: 7, columns: true, crown: { n: 5, long: 0.007, wide: 0.003 } }, spread: 0.3, fruitSet: 0.5,
    },
  },
  foliage: {
    transmit: [0.113, 0.174, 0.017], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    pictures: [{ uv: LEAF, widthRatio: 0.4705, size: 1, share: 1 }], leafUV: LEAF, widthRatio: 0.4705,
    clustersPerBranch: 24, clusterSize: 0.125, clusterSizeVar: 0.25, clusterQuads: 1,
    blade: { fold: 8, curl: 30, rows: 1 },
    alphaTest: 0.42, tint: 0xffffff,
    level: 0.5, roundFrom: 40, rotate: 137,
    downAngle: 58, downAngleV: 16, droop: 16, droopV: 12, startFrac: 0.05,
    parentSprays: 1, fromTheFoot: true, lengthScaled: 1,
    bloomShare: 0.5, bloomStage: 0.48, colour: 0, colourMix: 0, petals: 1, fruitSet: 0.5,
  },
  params: {
    trunks: 9,
    crownFill: true,
    plantVary: { size: 0.22, stems: 0.35, girth: 0.12, splay: 0.22 },
    stemVary: 0.28,
    trunkSplayDeg: 26,
    rootCrownRadius: 0.19,
    firstForkHeight: 0.32,
    armLength: 0.27,
    armFalloff: 0.92,
    forkGenerations: 6,
    branchiness: 0.72,
    forkSpread: 30,
    forkTriChance: 0.08,
    curlUp: 0.1,
    armBend: 4,
    arch: 4,                 // the canes hang over under their load
    gnarliness: 8,
    continuationKink: 11,
    forkRadiusKeep: 0.76,
    trunkRadius: 0.0085,
    trunkFlare: 0.3,
    minRadius: 0.0018,
    branchRepel: 0.5,
    trunkSegRes: 3,
    segCurveRes: 2,
    radialSegs: 5,
    tileWorldSize: 0.3,
    windWeightScale: 0.28,
  },
};
