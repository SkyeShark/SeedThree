// Big sagebrush (Artemisia tridentata): the grey haze over the cold deserts of the American West. A low, broad, uneven mound on a few short twisted
// stems, whose bark shreds in long strips and hangs; on them hundreds of fine twigs, each crowded from end to end with tufts of felted wedges of one to
// three centimetres, three teeth at the tip. Within and below, dead grey twigs. In late summer narrow plumes of tiny yellow heads stand above the leaves,
// and dry ones of last year often still do.
//
// The leaves are at life size: five of them, traced on CC0 photographs (recipes/sagebrush_leaves.json), stand on whole twigs of 15 to 26 cm that were
// grown from them, and so were the plumes, from single flower heads (sagebrush_twigs.json). The bark is a measured scan of one that comes off in the
// same strips (sagebrush_branch.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';

const SIZE = 0.25, SPRAYS = [
  { uv: [0.04102, 0.50488, 0.29199, 0.99512], widthRatio: 0.5123, size: 0.972, share: 1 }, { uv: [0.33838, 0.50488, 0.66211, 0.91504], widthRatio: 0.789, size: 0.852, share: 1 },
  { uv: [0.68848, 0.50488, 0.97803, 0.99512], widthRatio: 0.5911, size: 1.06, share: 1 },
]; // branching twigs,
const WANDS = [
  { uv: [0.00488, 0.00488, 0.12012, 0.396], widthRatio: 0.2945, size: 0.736, share: 1 }, { uv: [0.12988, 0.00488, 0.24512, 0.39551], widthRatio: 0.2949, size: 0.64, share: 1 },
  { uv: [0.25488, 0.00488, 0.37012, 0.396], widthRatio: 0.2948, size: 0.78, share: 1 },
]; // and single wands, which stand out at the ends of the branches
const DEAD = { uv: [0.37988, 0.00488, 0.53613, 0.30566], widthRatio: 0.5193, long: 0.209 }, SHREDS = [{ uv: [0.5459, 0.23145, 0.60547, 0.4668], widthRatio: 0.2532, long: 0.124 }, { uv: [0.5459, 0.00488, 0.60547, 0.10596], widthRatio: 0.589, long: 0.078 }]; // a dead twig, bark that hangs in shreds
const PLUMES = [[
  { uv: [0.61523, 0.00488, 0.67041, 0.4873], widthRatio: 0.1144, size: 1.404, share: 1 }, { uv: [0.68066, 0.00488, 0.73486, 0.49512], widthRatio: 0.1104, size: 1.276, share: 1 },
], [
  { uv: [0.75146, 0.00488, 0.79395, 0.49512], widthRatio: 0.087, size: 1.404, share: 1 }, { uv: [0.8208, 0.00488, 0.85449, 0.49512], widthRatio: 0.0689, size: 1.28, share: 1 },
], [
  { uv: [0.87744, 0.00488, 0.92773, 0.49512], widthRatio: 0.1029, size: 1.4, share: 1 }, { uv: [0.94727, 0.00488, 0.9873, 0.49512], widthRatio: 0.0813, size: 1.284, share: 1 },
]]; // two in bud, two in flower, two of last year

// What stands on the twigs and the wood beside the leaves. (A chance of 1: on every twig, farther off on half of them; of 2: on all at every level. How many plumes there are is perBranch.)
const TWIG = { slim: true, quads: 2, chance: 2 }, STALK = 0.12; // (m of a plume's stalk that are hidden among the leaves)
const dressed = (f) => ({ ...f, accents: [
  ...WANDS.map(({ uv, widthRatio, size }) => ({ ...TWIG, chance: 1, uv, widthRatio, perBranch: 3, size: size * f.clusterSize, sizeVar: 0.35, startFrac: 0.4, crowd: 0.5, downAngle: 32, downAngleV: 16, droop: -16, droopV: 10 })),
  ...(f.plumeSeason ? PLUMES[f.plumeSeason - 1] : []).map(({ uv, widthRatio, size }, i) => ({ ...TWIG, uv, widthRatio, perBranch: f.plumeShare * (i ? 1.2 : 1.8), size: size * SIZE / 0.34 * (STALK + f.plumeHeight / 100), sizeVar: 0.25, startFrac: i ? 0.6 : 0.9, downAngle: 9, downAngleV: 8, droop: -22, droopV: 8 })),
  { ...DEAD, quads: 1, blade: { fold: 24, curl: 30, rows: 1 }, wood: { radius: [0.0025, 0.012], every: 0.07 }, chance: 0.5, size: DEAD.long, sizeVar: 0.35, downAngle: 50, droop: 0, droopV: 14 },
  { ...SHREDS[0], quads: 1, blade: { fold: 20, curl: 40, rows: 2 }, wood: { radius: [0.008, 0.06], every: 0.05 }, chance: 0.5, size: SHREDS[0].long, sizeVar: 0.3, downAngle: 130, droop: 40, droopV: 14 },
  { ...SHREDS[1], quads: 1, blade: { fold: 20, curl: 60, rows: 2 }, wood: { radius: [0.006, 0.06], every: 0.06 }, chance: 0.5, size: SHREDS[1].long, sizeVar: 0.3, downAngle: 110, droop: 40, droopV: 20 },
] });
const dial = (key, name, more) => ({ key, name, ...more, get: (s) => s.foliage?.[key] ?? FOLIAGE[key], set: (s, v) => { if (s.foliage) s.foliage = dressed({ ...s.foliage, [key]: Number(v) }); } });

const FOLIAGE = {
  pictures: SPRAYS, leafUV: SPRAYS[0].uv, widthRatio: SPRAYS[0].widthRatio,
  clustersPerBranch: 16, farther: { keep: [0.6, 0.42], grow: [1.2, 1.4] }, clusterSize: SIZE, clusterSizeVar: 0.4, clusterQuads: 2,
  alphaTest: 0.42, tint: 0xffffff, many: true, // (a picture holds a hundred leaves)
  transmit: [0.269, 0.292, 0.235],
  downAngle: 48, downAngleV: 22, downAngleEnd: 24, droop: -16, droopV: 10, startFrac: 0.05,
  parentSprays: 1, lengthScaled: 1, rotate: 137, // (its feet stay bare)
  plumeSeason: 3, plumeShare: 0.25, plumeHeight: 20, // (a few dry plumes of last year)
};

export const sagebrush = {
  name: 'Big Sagebrush',
  latin: 'Artemisia tridentata',
  category: 'shrub',
  bark: 'sagebrush_branch_albedo.png',
  leaf: 'sagebrush_twigs_albedo.png',
  biome: 'desert',
  groundTexture: 'desert_ground_albedo.png',
  rockTexture: 'desert_rock_albedo.png',
  tileWorldSize: 0.3,
  plantSink: 0.015,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.3, lod2: 2.8, billboard: 5 },
  controls: [
    ...shrubControls({ stems: [2, 9], stemSplay: [10, 60], armLength: [0.12, 0.6], forkGenerations: [3, 7], sprayCount: [1, 20], spraySize: [0.14, 0.4] }).map((d) => (d.key === 'spraySize' ? dial('clusterSize', d.name, d) : d)),
    dial('plumeSeason', 'Flower plumes', { dropdown: { None: 0, 'In bud (July)': 1, 'In flower (September)': 2, "Last year's, dry": 3 } }),
    dial('plumeShare', 'Twigs with a plume', { min: 0, max: 1, step: 0.05 }),
    dial('plumeHeight', 'Plumes above the leaves (cm)', { min: 5, max: 35, step: 1 }),
  ],
  advancedControls: shrubAdvancedControls(),
  foliage: dressed(FOLIAGE),
  params: {
    trunks: 6,
    plantVary: { size: 0.22, stems: 0.35, girth: 0.15, splay: 0.22 },
    stemVary: 0.3,
    trunkSplayDeg: 54,
    rootCrownRadius: 0.07,
    firstForkHeight: 0.07,
    armLength: 0.36,
    armFalloff: 0.84,
    forkGenerations: 4,
    branchiness: 0.84,
    forkSpread: 32,
    forkTriChance: 0.16,
    curlUp: 0.2,
    armBend: 14,
    gnarliness: 20,          // twisted, gnarled stems
    continuationKink: 18,
    forkRadiusKeep: 0.7,
    segRadiusKeep: 0.86,
    trunkRadius: 0.024,
    trunkFlare: 0.7,
    trunkUndulation: 1.6,
    trunkSegRes: 9,
    rootFlutes: 5, rootFluteDepth: 0.3, rootFluteHeight: 0.24,
    fineEnds: 0.5,
    minRadius: 0.0018,
    branchRepel: 0.55,
    radialSegs: 8,
    segCurveRes: 3,
    tileWorldSize: 0.3,
    windWeightScale: 0.3,   // sub-metre plant: tree wind amplitudes = jello
  },
};
