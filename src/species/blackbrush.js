// Blackbrush (Coleogyne ramosissima): the low dark thicket that covers whole valleys between the Mojave and the Colorado Plateau, from a distance nearly
// black after rain. A dense mound, wider than tall, of stiff ash-grey stems that part at wide angles, always in twos, and end in bare points; close along
// them, in bundles on short spurs, stand narrow felted leaves of half a centimetre to one. In April it wears yellow flowers of four sepals, and for a year
// after them their dry red-brown calyces.
//
// Leaves, flower and calyx are traced on CC0 photographs (recipes/blackbrush_leaves.json, blackbrush_flowers_leaves.json), and whole spiny twigs of 14 to 16 cm
// grown from them at life size (blackbrush_twigs.json). The bark is a measured scan of one that parts in the same fine net of fissures (blackbrush_branch.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';

const SIZE = 0.18, LEAFY = [
  { uv: [0.00488, 0.50488, 0.32861, 0.92676], widthRatio: 0.7673, size: 0.983, share: 1 }, { uv: [0.33887, 0.50488, 0.66113, 0.99512], widthRatio: 0.6576, size: 0.967, share: 1 },
  { uv: [0.67188, 0.50488, 0.99512, 0.94531], widthRatio: 0.7342, size: 1.0, share: 1 },
], BARE = [
  { uv: [0.00488, 0.00488, 0.24512, 0.33105], widthRatio: 0.7366, size: 0.983, share: 1 }, { uv: [0.25488, 0.00488, 0.49512, 0.26074], widthRatio: 0.9382, size: 0.933, share: 1 },
]; // twigs in leaf, and one that has lost them
const FLOWERING = [
  { uv: [0.50488, 0.00488, 0.74512, 0.3418], widthRatio: 0.7134, size: 0.933, share: 1 },
], DRY = [
  { uv: [0.75488, 0.00488, 0.99512, 0.4209], widthRatio: 0.5772, size: 0.867, share: 1 },
]; // in flower, and with the dry calyces

// Bare points stand out all round it, one at every twig's end. (A chance of 2: on all of them, at every level.)
const SPINES = BARE.map(({ uv, widthRatio, size }, i) => ({ uv, widthRatio, slim: true, quads: 2, chance: 2, perBranch: 0.6, size: size * SIZE * 1.12, sizeVar: 0.3, startFrac: i ? 0.5 : 0.85, downAngle: i ? 34 : 12, downAngleV: 14, droop: 0, droopV: 10 }));

// Which twigs it wears: how many have kept their leaves (few in a drought), how many flowered, and how long ago that is.
const of = (list, share) => list.map((p) => ({ ...p, share: Math.max(1e-4, share / list.length) }));
const dressed = (f) => { const s = f.season ? f.bloom * f.leafy : 0; return { ...f, pictures: [...of(LEAFY, f.leafy + 0.02 - s), ...of(BARE, 1.02 - f.leafy), ...of(FLOWERING, f.season === 1 ? s : 0), ...of(DRY, f.season === 2 ? s : 0)], accents: SPINES }; };
const dial = (key, name, more) => ({ key, name, ...more, get: (s) => s.foliage?.[key] ?? FOLIAGE[key], set: (s, v) => { if (s.foliage) s.foliage = dressed({ ...s.foliage, [key]: Number(v) }); } });

const FOLIAGE = {
  leafUV: LEAFY[0].uv, widthRatio: LEAFY[0].widthRatio,
  clustersPerBranch: 17, farther: { keep: [0.6, 0.42], grow: [1.2, 1.4] }, clusterSize: SIZE, clusterSizeVar: 0.3, clusterQuads: 2,
  alphaTest: 0.42, tint: 0xffffff, many: true, // (a picture holds a hundred leaves)
  transmit: [0.585, 0.419, 0.107], // (thick felted leaves: hardly any light comes through)
  downAngle: 46, downAngleV: 20, downAngleEnd: 14, droop: 0, droopV: 14, startFrac: 0.04,
  parentSprays: 0.8, fromTheFoot: true, lengthScaled: 1, rotate: 137,
  leafy: 0.62, season: 2, bloom: 0.35, // (last spring's calyces)
};

export const blackbrush = {
  name: 'Blackbrush',
  latin: 'Coleogyne ramosissima',
  category: 'shrub',
  bark: 'blackbrush_branch_albedo.png',
  leaf: 'blackbrush_twigs_albedo.png',
  biome: 'desert',
  groundTexture: 'desert_ground_albedo.png',
  rockTexture: 'desert_rock_albedo.png',
  tileWorldSize: 0.24,
  plantSink: 0.015,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.3, lod2: 2.8, billboard: 5 },
  controls: [
    ...shrubControls({ stems: [4, 20], stemSplay: [16, 70], armLength: [0.08, 0.45], forkGenerations: [3, 7], sprayCount: [1, 20], spraySize: [0.1, 0.3] }),
    dial('leafy', 'In leaf: drought to spring', { min: 0, max: 1, step: 0.05 }),
    dial('season', 'Season', { dropdown: { 'Neither': 0, 'In flower (April)': 1, 'Dry calyces': 2 } }),
    dial('bloom', 'Twigs that flowered', { min: 0, max: 1, step: 0.05 }),
  ],
  advancedControls: shrubAdvancedControls(),
  foliage: dressed(FOLIAGE),
  params: {
    trunks: 9,
    plantVary: { size: 0.22, stems: 0.3, girth: 0.12, splay: 0.15 },
    stemVary: 0.25,
    rootCrownRadius: 0.07,
    trunkSplayDeg: 56,       // outer stems lean far out: about twice as wide as tall
    firstForkHeight: 0.07,
    armLength: 0.28,
    armFalloff: 0.84,
    forkGenerations: 4,
    branchiness: 0.76,
    forkSpread: 34,
    forkTriChance: 0.1,
    curlUp: 0.14,
    armBend: 3,              // rigid: straight between its nodes, angled at them
    gnarliness: 10,
    continuationKink: 16,
    forkRadiusKeep: 0.74,
    segRadiusKeep: 0.88,
    contRadiusKeep: 0.9,
    trunkRadius: 0.0095,
    trunkFlare: 0.4,
    trunkSegRes: 3,
    fineEnds: 0.6,           // every twig ends in a point
    branchRepel: 0.5,
    minRadius: 0.0013,
    radialSegs: 6,
    segCurveRes: 2,
    tileWorldSize: 0.24,
    windWeightScale: 0.25,  // stiff woody thicket — barely moves
  },
};
