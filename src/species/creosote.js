// Creosote bush (Larrea tridentata): the open, wiry fan that stands by itself, mile after mile, over the hot deserts of North America. Many slender stems
// rise from one crown, ash grey with a black ring of gum every two or three centimetres, and part at narrow angles; only their outer ends are leafy, held up
// to the light, so that one looks through the shrub at its wood. The leaves are pairs of small varnished wings, a centimetre long. After rain it flowers
// yellow, five petals turned like the blades of a propeller, and then it wears white balls of hair, its seeds.
//
// Leaflets, flowers and seed balls are traced on CC0 photographs (recipes/creosote_leaves.json, creosote_flowers_leaves.json), and whole jointed twigs of
// 15 to 19 cm grown from them at life size (creosote_twigs.json). The bark is a measured scan of a smooth grey one, with the rings laid on it (creosote_branch.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';

const SIZE = 0.2, LEAFY = [
  { uv: [0.00488, 0.50488, 0.32861, 0.95361], widthRatio: 0.7216, size: 1.19, share: 1 }, { uv: [0.33838, 0.50488, 0.66211, 0.89893], widthRatio: 0.8218, size: 1.135, share: 1 },
  { uv: [0.67188, 0.50488, 0.99512, 0.94971], widthRatio: 0.727, size: 1.315, share: 1 },
]; // twigs with leaves only,
const FLOWERING = [
  { uv: [0.00488, 0.00488, 0.24512, 0.36523], widthRatio: 0.667, size: 1.06, share: 1 }, { uv: [0.25488, 0.00488, 0.49512, 0.37451], widthRatio: 0.6496, size: 1.145, share: 1 },
], FRUITING = [
  { uv: [0.50488, 0.00488, 0.74512, 0.43115], widthRatio: 0.5636, size: 1.105, share: 1 }, { uv: [0.75488, 0.00488, 0.99512, 0.48535], widthRatio: 0.5001, size: 1.05, share: 1 },
]; // in flower, and with seed balls

// Which twigs it wears: in every season some without either.
const of = (list, share) => list.map((p) => ({ ...p, share: Math.max(1e-4, share / list.length) }));
const dressed = (f) => { const s = f.season ? f.bloom : 0, open = [0, 1, 0, 0.6][f.season]; return { ...f, pictures: [...of(LEAFY, 1.02 - s), ...of(FLOWERING, s * open), ...of(FRUITING, s * (1 - open))] }; };
const dial = (key, name, more) => ({ key, name, ...more, get: (s) => s.foliage?.[key] ?? FOLIAGE[key], set: (s, v) => { if (s.foliage) s.foliage = dressed({ ...s.foliage, [key]: Number(v) }); } });

const FOLIAGE = {
  leafUV: LEAFY[0].uv, widthRatio: LEAFY[0].widthRatio,
  clustersPerBranch: 10, farther: { keep: [0.6, 0.42], grow: [1.2, 1.4] }, clusterSize: SIZE, clusterSizeVar: 0.4, clusterQuads: 2,
  alphaTest: 0.42, tint: 0xffffff, many: true, // (a picture holds a hundred leaves)
  transmit: [0.58, 0.541, 0.49],
  downAngle: 46, downAngleV: 20, downAngleEnd: 18, droop: -4, droopV: 14, startFrac: 0.03, crowd: 0,
  parentSprays: 0.6, lengthScaled: 1, rotate: 137,
  season: 3, bloom: 0.25, // (a few of each: so it stands for months after a rain)
};

export const creosote = {
  name: 'Creosote Bush',
  latin: 'Larrea tridentata',
  category: 'shrub',
  bark: 'creosote_branch_albedo.png',
  leaf: 'creosote_twigs_albedo.png',
  biome: 'desert',
  groundTexture: 'desert_ground_albedo.png',
  rockTexture: 'desert_rock_albedo.png',
  tileWorldSize: 0.2,
  plantSink: 0.015,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.3, lod2: 2.8, billboard: 5 },
  controls: [
    ...shrubControls({ stems: [3, 20], stemSplay: [12, 60], armLength: [0.12, 0.8], forkGenerations: [3, 7], sprayCount: [1, 20], spraySize: [0.12, 0.34] }),
    dial('season', 'Season', { dropdown: { 'Leaves only': 0, 'In flower': 1, 'White seed balls': 2, 'Flowers and seed balls': 3 } }),
    dial('bloom', 'Twigs that bear them', { min: 0, max: 1, step: 0.05 }),
  ],
  advancedControls: shrubAdvancedControls(),
  foliage: dressed(FOLIAGE),
  params: {
    trunks: 15,
    plantVary: { size: 0.22, stems: 0.3, girth: 0.12, splay: 0.22 },
    stemVary: 0.25,
    trunkSplayDeg: 38,
    rootCrownRadius: 0.11,
    firstForkHeight: 0.26,   // each stem runs a span unbranched above the crown
    armLength: 0.46,
    armFalloff: 0.84,
    forkGenerations: 4,
    branchiness: 0.77,
    forkSpread: 30,
    forkTriChance: 0.08,
    curlUp: 0.3,
    armBend: 7,
    gnarliness: 11,
    continuationKink: 16,    // jointed: it veers at its nodes and runs straight between them
    forkRadiusKeep: 0.72,
    segRadiusKeep: 0.88,
    trunkRadius: 0.0098,
    trunkFlare: 0.35,
    trunkSegRes: 4,
    fineEnds: 0.45,
    minRadius: 0.0014,
    branchRepel: 0.6,
    radialSegs: 7,
    segCurveRes: 2,
    tileWorldSize: 0.2,
    windWeightScale: 0.3,   // sub-metre plant: tree wind amplitudes = jello
  },
};
