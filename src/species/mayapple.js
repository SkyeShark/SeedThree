// Mayapple (Podophyllum peltatum): the umbrellas of the American wood floor: a colony of knee-high stalks out of one creeping root, each with one leaf like an
// umbrella, or parted into two, and where it parts one waxy white flower in May, nodding under the leaves, and in summer one green fruit like a small lemon.
//
// An umbrella is a ring of five to nine lobes round the stalk's end, each a card with its picture cut from a photograph taken from above
// (recipes/mayapple_atlas.json), bent down toward its tip on every level. Flower and fruit grow at the forks (core/flower-heads.js, `at: 'forks'`).
import { varietyControls } from './shrub-controls.js';
import { flowerControls } from './flower-controls.js';

const LOBES = [{ uv: [0.0, 0.01172, 0.4668, 0.77441], widthRatio: 0.612, size: 1, share: 1 }, { uv: [0.50781, 0.01172, 0.98242, 0.98926], widthRatio: 0.4855, size: 0.96, share: 1 }]; // (each with its foot in the middle)
const LEVEL = 80; // the angle of an open umbrella's lobes off the stalk: a little above the level, before they bend down
const dial = (key, name, min, max, step, get, set) => ({ key, name, min, max, step, get, set });

// Two petals as their photographs show them (scripts/texture/petals.py --nets).
const PETALS = { each: true, vary: 0.7, curl: 16, wave: [2, 0.05], wrap: [0.8, 0], deep: 0.62, soft: 0.08, across: [1, 3, 4, 4], nets: [
  [[0, 0, 0, 0, 0, 0], [0.4, 0.419, -0.283, 0.399, 0.279, 0.401], [0.76, 0.796, -0.462, 0.782, 0.454, 0.737], [1, 1, -0.247, 0.979, 0.237, 0.928]], [[0, 0, 0, 0, 0, 0], [0.4, 0.423, -0.272, 0.425, 0.263, 0.391], [0.76, 0.822, -0.425, 0.854, 0.41, 0.724], [1, 1.01, -0.234, 1.007, 0.207, 0.917]]] };

export const mayapple = {
  name: 'Mayapple',
  latin: 'Podophyllum peltatum',
  category: 'shrub',
  bark: 'green_stalk_albedo.png',
  leaf: 'mayapple_atlas_albedo.png',
  biome: 'temperate',
  groundTexture: 'forest_floor_albedo.png', // (the app sets it on the floor of a wood)
  tileWorldSize: 0.2,
  plantSink: 0.01,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  controls: [
    dial('stalks', 'Stalks in the colony', 1, 60, 1, (s) => s.params.trunks, (s, v) => { s.params.trunks = Math.round(v); }),
    dial('patch', 'How wide the colony is (m)', 0.05, 2, 0.05, (s) => s.params.rootCrownRadius, (s, v) => { s.params.rootCrownRadius = v; }),
    dial('tall', 'Height of the stalks (m)', 0.12, 0.6, 0.02, (s) => s.params.firstForkHeight, (s, v) => { s.params.firstForkHeight = v; }),
    dial('twoLeaved', 'Stalks with two leaves', 0, 1, 0.05, (s) => s.params.branchiness, (s, v) => { s.params.branchiness = v; }),
    dial('leafSize', 'Radius of the leaves (m)', 0.06, 0.28, 0.01, (s) => s.foliage.clusterSize, (s, v) => { s.foliage.clusterSize = v; }),
    dial('lobes', 'Lobes of a leaf', 4, 9, 1, (s) => s.foliage.clustersPerBranch, (s, v) => { s.foliage.clustersPerBranch = Math.round(v); }),
    dial('folded', 'How far the umbrellas are still folded (°)', 0, 80, 1, (s) => s.foliage.downAngle - LEVEL, (s, v) => { s.foliage.downAngle = LEVEL + v; }), // (they come up through the leaves in April like closed umbrellas)
    ...flowerControls({ fruit: 'Fruit set', season: 'Season: bud, flower, fruit', twigs: 'Forks that flower' }).filter((c) => c.key !== 'bloomCount'),
  ],
  advancedControls: varietyControls(),
  bloomStalks: {
    map: 'mayapple_flowers', columns: 8, parts: { petal: [0, 1, 2], bud: [2, 1], fruit: [3, 2], faded: [2, 1], stalk: [5, 1], centre: [6, 1], anther: [7, 1] }, kinds: 8, at: 'forks', nod: 0.45, close: 0.5,
    head: {
      form: 'dome', count: 1, radius: 0.012, flat: 1, span: 20, stalk: 0.026, thick: 0.0018, tight: 0.7, jitter: 0.08, up: 0, order: 'any',
      flower: { layers: [{ ...PETALS, n: 7, long: 0.029, wide: 0.026, open: [46, 84], cup: 0.3, outline: [[0, 0.24], [0.5, 0.94], [0.84, 1], [1, 0.6]] }], centre: { long: 0.011, wide: 0.011, sides: 6, rows: [[0, 0.7], [0.55, 1], [1, 0]], close: { long: 0.0088, wide: 0.0076, sides: 7, rows: [[0, 0.7], [0.5, 1], [0.8, 0.86], [1, 0.3]] } },
        stamens: { n: 12, long: 0.0062, out: 62, wide: 0.0006, head: 0.0092, slim: 0.2 } },
      bud: { long: 0.019, wide: 0.014, sides: 6, rows: [[0, 0.4], [0.35, 1], [0.75, 0.8], [1, 0]] }, fruit: { long: 0.042, wide: 0.034, nod: 0.6, sides: 8, columns: true, rows: [[0, 0.2], [0.18, 0.8], [0.5, 1], [0.82, 0.74], [1, 0]] }, spread: 0.3, fruitSet: 0.6,
    },
  },
  foliage: {
    transmit: [0.181, 0.263, 0.025], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    pictures: LOBES, leafUV: LOBES[0].uv, widthRatio: LOBES[0].widthRatio,
    clustersPerBranch: 7, clusterSize: 0.165, clusterSizeVar: 0.1, clusterQuads: 1,
    blade: { fold: 9, curl: 31, rows: 3, far: [2, 1] },
    alphaTest: 0.42, tint: 0xffffff,
    whorlSize: 'all', rotate: 37, rotateV: 20,
    downAngle: LEVEL, downAngleV: 5, droop: 0, droopV: 0, startFrac: 0.99,
    parentSprays: 0, lengthScaled: 0, windFloor: 0.05, flutterScale: 3,
    bloomShare: 0.8, bloomStage: 0.45, fruitSet: 0.6,
  },
  params: {
    trunks: 21,
    crownFill: true,
    plantVary: { size: 0.18, stems: 0.35, girth: 0.12, splay: 0.3 },
    stemVary: 0.12,
    trunkSplayDeg: 7,
    rootCrownRadius: 0.62,
    firstForkHeight: 0.3,
    armLength: 0.12,
    contLength: 0.05,        // a stalk that does not part ends a little higher, in one larger umbrella
    forkGenerations: 2,
    stemAge: 1,
    branchiness: 0.55,
    forkSpread: 27,
    forkTriChance: 0,
    curlUp: 0.5,             // whichever way a stalk leans, its umbrella looks up
    armBend: 0,
    gnarliness: 5,
    continuationKink: 3,
    trunkRadius: 0.0042,
    trunkFlare: 0.2,
    minRadius: 0.0026,
    forkRadiusKeep: 0.8,
    branchRepel: 0.2,
    trunkSegRes: 3,
    segCurveRes: 3,
    radialSegs: 5,
    tileWorldSize: 0.2,
    windWeightScale: 0.35,
  },
};
