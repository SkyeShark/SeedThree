// American pokeweed (Phytolacca americana): the great soft-stemmed herb of wood edges, clearings and field corners, from the ground to over a man's head between May and frost.
//
// Out of one thick root a few stems as stout as a thumb that part again and again; at every joint one large leaf, and opposite it a raceme: white flowers, green berries, then black ones on magenta stalks. The
// leaves are bent sheets of their own (core/herb-leaves.js), the racemes are grown flower by flower and berry by berry (core/racemes.js), and in winter the pale stems lie broken over one another.
import { varietyControls } from './shrub-controls.js';

const CELLS = {
  hanging: { uv: [0.00293, 0.00781, 0.25049, 0.99414], mid: 0.5267, foot: 0.03, long: 210, wide: 0.5215, under: 'hangingUnder',
    left: [0, 0.156, 0.19, 0.208, 0.221, 0.237, 0.247, 0.257, 0.267, 0.271, 0.273, 0.272, 0.269, 0.261, 0.253, 0.245, 0.236, 0.222, 0.206, 0.181, 0.156, 0.132, 0.1, 0.063, 0.022],
    right: [0, 0.021, 0.065, 0.118, 0.147, 0.16, 0.166, 0.174, 0.184, 0.196, 0.216, 0.239, 0.244, 0.242, 0.23, 0.218, 0.204, 0.194, 0.18, 0.169, 0.152, 0.117, 0.089, 0.05, 0.017] },
  raised: { uv: [0.25342, 0.00781, 0.44385, 0.99414], mid: 0.5133, foot: 0.03, long: 180, wide: 0.4012, under: 'raisedUnder',
    left: [0, 0.052, 0.097, 0.127, 0.145, 0.16, 0.171, 0.181, 0.188, 0.199, 0.203, 0.203, 0.202, 0.194, 0.181, 0.167, 0.153, 0.135, 0.119, 0.099, 0.08, 0.064, 0.051, 0.028, 0.008],
    right: [0, 0.05, 0.088, 0.112, 0.133, 0.147, 0.16, 0.173, 0.184, 0.191, 0.192, 0.192, 0.191, 0.186, 0.174, 0.147, 0.136, 0.131, 0.122, 0.113, 0.099, 0.084, 0.067, 0.048, 0.024] },
  turned: { uv: [0.44678, 0.25195, 0.65674, 0.99414], mid: 0.4923, foot: 0.03, long: 185, wide: 0.5878,
    left: [0, 0.184, 0.229, 0.258, 0.259, 0.265, 0.28, 0.278, 0.273, 0.282, 0.285, 0.278, 0.266, 0.266, 0.257, 0.25, 0.237, 0.218, 0.206, 0.18, 0.15, 0.102, 0.067, 0.041, 0.021],
    right: [0, 0.007, 0.115, 0.177, 0.216, 0.246, 0.264, 0.274, 0.286, 0.293, 0.294, 0.287, 0.277, 0.264, 0.253, 0.232, 0.229, 0.208, 0.182, 0.148, 0.119, 0.102, 0.077, 0.04, 0.024] },
  hangingUnder: { uv: [0.65967, 0.49609, 0.78467, 0.99414], mid: 0.5267, foot: 0.03, long: 210, wide: 0.5215,
    left: [0, 0.157, 0.191, 0.207, 0.222, 0.236, 0.248, 0.258, 0.267, 0.271, 0.273, 0.273, 0.269, 0.263, 0.254, 0.244, 0.236, 0.224, 0.205, 0.181, 0.157, 0.132, 0.102, 0.063, 0.022],
    right: [0, 0.021, 0.064, 0.116, 0.147, 0.161, 0.165, 0.173, 0.184, 0.196, 0.216, 0.239, 0.243, 0.243, 0.231, 0.218, 0.204, 0.194, 0.18, 0.169, 0.153, 0.118, 0.09, 0.049, 0.017] },
  raisedUnder: { uv: [0.65967, 0.05078, 0.74463, 0.49023], mid: 0.5133, foot: 0.03, long: 180, wide: 0.4017,
    left: [0, 0.051, 0.098, 0.128, 0.146, 0.16, 0.172, 0.181, 0.19, 0.199, 0.204, 0.204, 0.202, 0.195, 0.181, 0.167, 0.153, 0.135, 0.121, 0.098, 0.082, 0.065, 0.051, 0.028, 0.008],
    right: [0, 0.05, 0.089, 0.112, 0.133, 0.147, 0.161, 0.172, 0.184, 0.191, 0.193, 0.193, 0.191, 0.186, 0.175, 0.147, 0.136, 0.131, 0.124, 0.112, 0.099, 0.085, 0.066, 0.048, 0.022] },
  stalk: { uv: [0.7876, 0.82812, 0.81934, 0.99414], long: 13, wide: 5 },
  stalkRed: { uv: [0.7876, 0.65625, 0.81934, 0.82227], long: 13, wide: 5 },
};

// The pieces of its racemes (scripts/texture/flower_pieces.py prints them): where each is in the picture, how large its card is (mm), where that is folded, where its foot stands on it, how long and wide the piece itself is; on
// the flowers' faces the tips of the five petals and the middle.
const q = (uv, mm, mid, foot, long, wide, marks) => ({ uv, mm, mid, foot, long, wide, marks });
const PIECES = {
  face: {
    open: [q([0.11426, 0.68555, 0.29004, 0.99414], [9.976, 8.754], [0.3804, 0.6375], 1.734, 6.3, 6.72, [[0.17401, 0.9683], [0.24295, 0.90307], [0.23511, 0.79019], [0.17285, 0.74671], [0.1252, 0.86275], [0.18848, 0.8619]]), q([0.45996, 0.69531, 0.63281, 0.99414], [9.841, 8.484], [0.606, 0.5115], 0.852, 6.4, 6.168, [[0.56603, 0.95032], [0.61781, 0.82022], [0.57045, 0.72359], [0.51717, 0.76621], [0.51017, 0.9079], [0.56285, 0.84155]])],
  },
  side: {
    open: [q([0.05762, 0.15625, 0.21484, 0.30273], [10.039, 4.711], [0.4834, 0.5546], 1.023, 2.95, 6.063)],
  },
  bud: {
    white: [q([0.2207, 0.2207, 0.27832, 0.30273], [4.2, 3.0])],
  },
  berry: {
    green: [q([0.11426, 0.5, 0.41895, 0.67383], [28.4, 8.1])],
    half: [q([0.05762, 0.31445, 0.3623, 0.48828], [28.4, 8.1])],
    turning: [q([0.36816, 0.29297, 0.67285, 0.4668], [28.4, 8.1])],
    ripe: [q([0.67871, 0.29297, 0.9834, 0.4668], [28.4, 8.1])],
  },
  star: {
    ripe: [q([0.2959, 0.68945, 0.4541, 0.99414], [10.147, 9.732], [0.5464, 0.6858], 2.522, 6.8, 7.092, [[0.37976, 0.98018], [0.43889, 0.89203], [0.40949, 0.77051], [0.34475, 0.78007], [0.3288, 0.8843], [0.38002, 0.86925]])],
  },
  stalk: {
    flower: [q([0.97266, 0.77539, 0.98535, 0.99414], [1.6, 14])],
    young: [q([0.08691, 0.65039, 0.1084, 0.99414], [2.7, 22])],
    ripe: [q([0.45996, 0.50195, 0.4834, 0.68359], [3, 11.6])],
    dry: [q([0.05762, 0.61914, 0.08105, 0.99414], [3, 24])],
    winter: [q([0.00293, 0.17383, 0.05176, 0.99414], [12, 100])],
  },
  disc: {
    bud: [q([0.28418, 0.23242, 0.31934, 0.30273], [3.973, 4.036], [0.4996, 0.5], 0.568, 2.8, 2.667)],
    green: [q([0.87793, 0.51367, 0.97363, 0.70117], [10.873, 10.717], [0.5, 0.5], 1.508, 7.6, 7.467)],
    turning: [q([0.75977, 0.48438, 0.87207, 0.70117], [12.785, 12.387], [0.5, 0.5], 1.743, 8.8, 8.8)],
    ripe: [q([0.63867, 0.47852, 0.75391, 0.70117], [13.071, 12.665], [0.5002, 0.5], 1.783, 9, 8.992)],
  },
  coat: {
    flower: [q([0.63867, 0.71289, 0.74414, 0.99414], [30, 40])],
    green: [q([0.75, 0.71289, 0.85547, 0.99414], [30, 40])],
    ripe: [q([0.86133, 0.71289, 0.9668, 0.99414], [30, 40])],
  },
};

const dial = (key, name, min, max, step, get, set) => ({ key, name, min, max, step, get, set }), leafy = (key, name, min, max, step) => dial(key, name, min, max, step, (s) => s.foliage[key], (s, v) => { s.foliage[key] = v; });
const scaled = (stops, by) => (Array.isArray(stops) ? stops.map(([t, v]) => [t, v * by]) : stops * by), JUNE = 1;

/** What the time of year makes of it; worked out when it is grown, after all dials are set, so that they hold for June and the year moves on from there. */
export function inSeason(s) {
  const f = s.foliage, h = { ...f.herb, nodes: { ...f.herb.nodes, every: f.herb.nodes.every / f.leaves } }, p = { ...s.params }, foliage = { ...f, herb: h }, red = { ...p.barkAtlas, regionU: -p.barkAtlas.regionU };
  h.long = scaled(h.long, f.leafSize / 0.27);
  if (s.season === 0) { // May: shoots to the knee, their leaves still steep
    p.firstForkHeight *= 0.42; p.armLength *= 0.34; p.forkGenerations = Math.min(2, p.forkGenerations); p.trunkRadius *= 0.72; h.nodes.every *= 0.6; h.long = scaled(h.long, 0.74); h.lean = scaled(h.lean, 0.62); h.arch = scaled(h.arch, 0.7); h.lost = 0; foliage.racemes = 0;
  } else if (s.season === 2) { p.barkAtlas = red; h.stalkCell = 'stalkRed'; h.lost = [[0, 0.75], [0.25, 0.4], [0.5, 0.06], [1, 0]]; foliage.bloomStage = f.bloomStage + 0.2; foliage.eaten = f.eaten * 0.35; // August
  } else if (s.season === 3) { // September and October: black berries, the lowest leaves gone, others turning
    p.barkAtlas = red; h.stalkCell = 'stalkRed'; h.lost = [[0, 1], [0.24, 0.85], [0.45, 0.45], [0.7, 0.24], [1, 0.1]]; h.pictures = [...h.pictures, { cell: 'turned', share: [[0.2, 1.6 * f.turned], [0.6, 0.7 * f.turned], [1, 0.15 * f.turned]] }]; foliage.bloomStage = f.bloomStage + 0.56;
  } else if (s.season === 4) { h.lost = 1; foliage.fallen = s.plantSink; }
  return { ...s, foliage, params: p, resolve: null };
}

export const pokeweed = {
  name: 'American Pokeweed',
  latin: 'Phytolacca americana',
  category: 'shrub',
  bark: 'pokeweed_stem_albedo.png', // its flushed skin of June and the magenta one of autumn side by side (scripts/texture/stem_skin.py)
  leaf: 'pokeweed_leaves_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.07,
  plantSink: 0.02,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  season: JUNE,
  resolve: inSeason,
  controls: [
    { key: 'season', name: 'Season', dropdown: { 'May: shoots': 0, 'June: in flower': 1, 'August: green berries': 2, 'October: black berries': 3, 'Winter: broken stems': 4 }, get: (s) => s.season, set: (s, v) => { s.season = Number(v); } },
    dial('stems', 'Stems from the root', 1, 10, 1, (s) => s.params.trunks, (s, v) => { s.params.trunks = Math.round(v); }),
    dial('height', 'Height of the first fork (m)', 0.3, 1.3, 0.05, (s) => s.params.firstForkHeight, (s, v) => { s.params.firstForkHeight = v; }),
    dial('armLength', 'Length of the branches (m)', 0.2, 0.75, 0.01, (s) => s.params.armLength, (s, v) => { s.params.armLength = v; }),
    dial('forks', 'How often it forks', 1, 4, 1, (s) => s.params.forkGenerations - 1, (s, v) => { s.params.forkGenerations = Math.round(v) + 1; }),
    dial('girth', 'Thickness of the stems (m)', 0.008, 0.026, 0.001, (s) => s.params.trunkRadius, (s, v) => { s.params.trunkRadius = v; }),
    leafy('leaves', 'Leaves on a stem', 0.4, 1.8, 0.05), leafy('leafSize', 'Length of the largest leaves (m)', 0.14, 0.36, 0.005),
    leafy('racemes', 'Racemes on a shoot', 0, 5, 0.05), leafy('bloomStage', 'In June: bud, flower, first berries', 0.15, 0.65, 0.05),
    leafy('racemeLong', 'Length of the racemes (m)', 0.07, 0.24, 0.005), leafy('bloomCount', 'Flowers on a raceme', 0.4, 1.8, 0.05), leafy('headSize', 'Size of flowers and berries', 0.6, 1.5, 0.05),
    leafy('eaten', 'In autumn: berries the birds have taken', 0, 1, 0.05), leafy('turned', 'In autumn: red leaves', 0, 1, 0.05),
  ],
  advancedControls: varietyControls(),
  bloomStalks: { map: 'pokeweed_flowers', cut: 0.42, at: 'nodes', colours: ['white'], pieces: PIECES, head: { form: 'raceme' } },
  foliage: {
    kind: 'herb', leafSize: 0.27, leaves: 1, racemes: 1, bloomStage: 0.45, racemeLong: 0.142, bloomCount: 1, headSize: 1, eaten: 0.3, turned: 0.6,
    herb: {
      cells: CELLS, on: 'all', whole: true,
      nodes: { from: 0.04, to: 1, every: 0.049, gather: 0.75, stray: 0.2 }, each: 1, turn: 137.5, turnVary: 14,
      pictures: [{ cell: 'hanging', share: [[0, 1], [0.8, 0.8], [1, 0.3]] }, { cell: 'raised', share: [[0, 0.5], [0.7, 0.9], [1, 1.6]] }],
      long: [[0, 0.22], [0.12, 0.27], [0.5, 0.27], [0.72, 0.235], [0.88, 0.19], [0.965, 0.13], [0.99, 0.085], [1, 0.055]], wide: [[0, 1.04], [0.6, 1], [1, 0.86]],
      lean: [[0, 134], [0.25, 124], [0.5, 106], [0.75, 90], [0.92, 74], [0.975, 54], [1, 16]], arch: [[0, 28], [0.35, 44], [0.7, 56], [0.94, 44], [1, 10]], level: [[0, 0.5], [0.4, 0.8], [0.9, 0.7], [1, 0.3]],
      stalk: [[0, 0.045], [0.5, 0.034], [0.85, 0.02], [1, 0.006]], stalkThick: 0.0016, stalkCell: 'stalk', stalkSteps: 3, stalkLean: [[0, 62], [0.6, 54], [1, 14]], stalkBend: 16,
      fold: [[0, 12], [0.6, 15], [0.9, 24], [1, 46]], bulge: 0.35, wave: [[0, 0.12], [0.7, 0.13], [1, 0.05]], waves: 1.9, twist: 16, bow: 10, roll: 13, lost: [[0, 0.5], [0.08, 0.2], [0.2, 0]], vary: 0.17, thin: 0.24, tone: [[0, -0.08], [0.6, -0.02], [0.9, 0.08], [1, 0.16]],
      rows: [5, 3, 0], broad: [0.11, 0.21], beneath: 0.26, flatFar: true,
    },
    blade: { fold: 14, curl: 40, rows: 3 }, clusterSize: 0.2,
    alphaTest: 0.42, tint: 0xffffff, flutterScale: 0, underside: 0.5, vary: 0.14,
    transmit: [0.759, 0.405, 0.203], // the light through a leaf where it is brightest, the red one of October, over 0.7 (scripts/texture/broad_leaves.py)
  },
  params: {
    trunks: 7, crownFill: true, plantVary: { size: 0.16, stems: 0.3, girth: 0.12, splay: 0.3 }, stemVary: 0.34, stemAge: 0.75,
    rootCrownRadius: 0.26, trunkSplayDeg: 9, firstForkHeight: 0.6, armLength: 0.53, armFalloff: 0.92, forkGenerations: 3, branchiness: 0.95, forkSpread: 17, forkTriChance: 0.2, forkRadiusKeep: 0.7, forkBaseScale: 0.94,
    trunkRadius: 0.0155, segRadiusKeep: 0.8, contRadiusKeep: 0.96, trunkFlare: 0.25, trunkUndulation: 0.35, minRadius: 0.0026,
    gnarliness: 7, armBend: 6, curlUp: 0.36, continuationKink: 11, branchRepel: 0.3, trunkSegRes: 6, segCurveRes: 3, radialSegs: 9, fineEnds: 0.8,
    barkAtlas: { regionU: 0.5, tilesAround: 1, tileAspect: 2 }, // (the picture's left half; below 0 its right one, the magenta skin)
    tileWorldSize: 0.07, windWeightScale: 0.45,
  },
};
