// Spotted jewelweed (Impatiens capensis): the tender green stands along every brook and in every wet hollow of the eastern woods, from seedlings in May to frost.
//
// A stem to each plant, watery, swollen at its joints, with thin blue-green toothed leaves on stalks of their own; under the upper ones hang orange spotted flowers with a curled spur, each on a thread, and later plump pods that
// burst when touched. Many plants stand together. Leaves: core/herb-leaves.js; flowers, buds and pods: core/spurred-flowers.js; all cut from photographs (recipes/jewelweed_*.json).
import { varietyControls } from './shrub-controls.js';

const CELLS = {
  broad: { uv: [0.00293, 0.00781, 0.27783, 0.99414], mid: 0.4776, foot: 0.03, long: 95, wide: 0.5791, under: 'broadUnder',
    left: [0, 0.056, 0.123, 0.184, 0.216, 0.251, 0.257, 0.274, 0.275, 0.274, 0.271, 0.273, 0.255, 0.249, 0.241, 0.221, 0.21, 0.198, 0.176, 0.165, 0.14, 0.124, 0.095, 0.065, 0.021],
    right: [0, 0.047, 0.099, 0.148, 0.193, 0.232, 0.266, 0.271, 0.288, 0.299, 0.299, 0.291, 0.269, 0.264, 0.242, 0.233, 0.218, 0.19, 0.178, 0.153, 0.147, 0.124, 0.093, 0.063, 0.023] },
  long: { uv: [0.28076, 0.00781, 0.56396, 0.99414], mid: 0.4457, foot: 0.03, long: 88, wide: 0.5966, under: 'longUnder',
    left: [0, 0.016, 0.045, 0.103, 0.154, 0.21, 0.245, 0.256, 0.256, 0.263, 0.264, 0.258, 0.247, 0.245, 0.235, 0.215, 0.208, 0.187, 0.179, 0.159, 0.142, 0.132, 0.09, 0.063, 0.022],
    right: [0.045, 0.077, 0.111, 0.166, 0.225, 0.257, 0.288, 0.31, 0.313, 0.323, 0.328, 0.326, 0.323, 0.322, 0.298, 0.295, 0.26, 0.241, 0.194, 0.174, 0.147, 0.129, 0.099, 0.065, 0.023] },
  yellow: { uv: [0.56689, 0.38867, 0.74219, 0.99414], mid: 0.4452, foot: 0.03, long: 88, wide: 0.6016,
    left: [0, 0.017, 0.045, 0.104, 0.156, 0.212, 0.246, 0.254, 0.256, 0.263, 0.263, 0.258, 0.248, 0.246, 0.234, 0.216, 0.209, 0.187, 0.179, 0.159, 0.144, 0.132, 0.09, 0.063, 0.021],
    right: [0.045, 0.077, 0.111, 0.166, 0.227, 0.257, 0.288, 0.31, 0.314, 0.324, 0.327, 0.325, 0.322, 0.322, 0.299, 0.295, 0.26, 0.24, 0.195, 0.174, 0.148, 0.129, 0.099, 0.066, 0.024] },
  broadUnder: { uv: [0.74512, 0.50586, 0.88135, 0.99414], mid: 0.4776, foot: 0.03, long: 95, wide: 0.5797,
    left: [0, 0.059, 0.123, 0.183, 0.219, 0.252, 0.258, 0.275, 0.275, 0.273, 0.273, 0.273, 0.256, 0.25, 0.241, 0.223, 0.21, 0.198, 0.177, 0.165, 0.14, 0.125, 0.096, 0.065, 0.023],
    right: [0, 0.049, 0.097, 0.149, 0.195, 0.232, 0.266, 0.272, 0.288, 0.299, 0.299, 0.292, 0.27, 0.263, 0.243, 0.234, 0.22, 0.191, 0.178, 0.153, 0.147, 0.124, 0.095, 0.062, 0.024] },
  longUnder: { uv: [0.74512, 0.04102, 0.87695, 0.5], mid: 0.4457, foot: 0.03, long: 88, wide: 0.5968,
    left: [0, 0.016, 0.045, 0.105, 0.155, 0.211, 0.246, 0.255, 0.257, 0.264, 0.264, 0.257, 0.248, 0.246, 0.235, 0.215, 0.208, 0.186, 0.18, 0.16, 0.142, 0.133, 0.091, 0.063, 0.023],
    right: [0.046, 0.077, 0.112, 0.167, 0.227, 0.256, 0.289, 0.311, 0.313, 0.324, 0.329, 0.324, 0.322, 0.322, 0.298, 0.295, 0.26, 0.242, 0.194, 0.176, 0.147, 0.13, 0.101, 0.063, 0.024] },
};

// The pieces of its flowers (scripts/texture/flower_pieces.py prints them): where each is in the picture, how large its card is (mm), where that is folded, where its foot stands on it, how long and wide the piece itself is.
const q = (uv, mm, mid, foot, long, wide, marks) => ({ uv, mm, mid, foot, long, wide, marks });
const PIECES = {
  lip: {
    orange: [q([0.00293, 0.52148, 0.26562, 0.99414], [22.384, 20.168], [0.5047, 0.5431], 2.896, 14.2, 14.069, [[0.13352, 0.58935], [0.18287, 0.64093], [0.08141, 0.62876], [0.12912, 0.70774], [0.20879, 0.69101], [0.06392, 0.68502], [0.13375, 0.91527], [0.20166, 0.8487], [0.0607, 0.82943]])],
  },
  hood: {
    orange: [q([0.35645, 0.57422, 0.61523, 0.99414], [22.057, 17.91], [0.5331, 0.3902], 6.045, 8.6, 15.443)],
  },
  sac: {
    orange: [q([0.82324, 0.61914, 0.9873, 0.99414], [14, 16])],
  },
  sepal: {
    pale: [q([0.00293, 0.33789, 0.10156, 0.50977], [8.403, 7.324], [0.4822, 0.461], 0.705, 6, 5.674)],
  },
  bud: {
    yellow: [q([0.84277, 0.38477, 0.93652, 0.60742], [8.77, 10.367], [0.5302, 0.5869], 1.028, 9, 6.03)],
  },
  side: {
    orange: [q([0.35645, 0.21094, 0.62402, 0.5625], [34.213, 22.476], [0.5179, 0.3884], 4.116, 16, 26.66)],
  },
  front: {
    orange: [q([0.62109, 0.57422, 0.81738, 0.99414], [25.18, 26.83], [0.5003, 0.5664], 3.101, 20, 14.875)],
  },
  pod: {
    green: [q([0.27148, 0.53711, 0.35059, 0.99414], [9, 26])],
  },
  joint: {
    green: [q([0.62988, 0.38672, 0.68848, 0.5625], [10, 15])],
    red: [q([0.69434, 0.38672, 0.75293, 0.5625], [10, 15])],
  },
  stalk: {
    green: [q([0.82324, 0.29102, 0.83691, 0.60742], [1.6, 18])],
  },
};

const dial = (key, name, min, max, step, get, set) => ({ key, name, min, max, step, get, set }), leafy = (key, name, min, max, step) => dial(key, name, min, max, step, (s) => s.foliage[key], (s, v) => { s.foliage[key] = v; });
const scaled = (stops, by) => (Array.isArray(stops) ? stops.map(([t, v]) => [t, v * by]) : stops * by), JUNE = 1;

/** What the time of year makes of the stand; worked out when it is grown, after all dials are set, so that they hold for June and the year moves on from there. */
export function inSeason(s) {
  const f = s.foliage, h = { ...f.herb, nodes: { ...f.herb.nodes, every: f.herb.nodes.every / f.leaves } }, p = { ...s.params }, foliage = { ...f, herb: h, ground: s.plantSink }, red = { ...p.barkAtlas, regionU: -p.barkAtlas.regionU };
  h.long = scaled(h.long, f.leafSize / 0.098);
  if (s.season === 0) { // May: young plants, a foot high
    p.firstForkHeight *= 0.42; p.branchiness = 0; p.trunkRadius *= 0.6; p.trunks = Math.round(p.trunks * 1.25); h.nodes.every *= 0.72; h.long = scaled(h.long, 0.72); h.lost = [[0, 0.5], [0.3, 0]]; foliage.bloomShare = 0;
  } else if (s.season === 2) { // August: as high as the chest, in full flower, the first pods
    p.firstForkHeight *= 1.3; p.armLength *= 1.25; p.trunkRadius *= 1.12; p.barkAtlas = red; foliage.jointSkin = 'red'; h.nodes.every *= 1.16; h.lost = [[0, 1], [0.22, 0.75], [0.42, 0.15], [0.6, 0]]; foliage.bloomShare = Math.min(1, f.bloomShare * 2.4); foliage.bloomStage = f.bloomStage + 0.08;
  } else if (s.season === 3) { // October: yellow leaves, pods and the last flowers, until the first frost
    p.firstForkHeight *= 1.3; p.armLength *= 1.25; p.trunkRadius *= 1.12; p.barkAtlas = red; foliage.jointSkin = 'red'; h.nodes.every *= 1.16; h.lost = [[0, 1], [0.3, 0.9], [0.55, 0.45], [1, 0.12]]; h.pictures = [...h.pictures.map((q) => ({ ...q, share: 0.55 })), { cell: 'yellow', share: [[0, 3], [0.6, 1.2], [1, 0.4]] }]; foliage.bloomShare = Math.min(1, f.bloomShare * 2); foliage.bloomStage = f.bloomStage + 0.36;
  }
  return { ...s, foliage, params: p, resolve: null };
}

export const jewelweed = {
  name: 'Spotted Jewelweed',
  latin: 'Impatiens capensis',
  category: 'shrub',
  bark: 'jewelweed_stem_albedo.png', // its green watery skin and one flushed red brown side by side (scripts/texture/stem_skin.py)
  leaf: 'jewelweed_leaves_albedo.png',
  biome: 'temperate',
  groundTexture: 'forest_floor_albedo.png', // (the app sets it on the floor of a wood)
  tileWorldSize: 0.05,
  plantSink: 0.01,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  season: JUNE,
  resolve: inSeason,
  controls: [
    { key: 'season', name: 'Season', dropdown: { 'May: young plants': 0, 'June: first flowers': 1, 'August: in full flower': 2, 'October: yellow leaves, pods': 3 }, get: (s) => s.season, set: (s, v) => { s.season = Number(v); } },
    dial('stems', 'Plants in the stand', 1, 40, 1, (s) => s.params.trunks, (s, v) => { s.params.trunks = Math.round(v); }),
    dial('patch', 'How wide the stand is (m)', 0.05, 1.6, 0.05, (s) => s.params.rootCrownRadius, (s, v) => { s.params.rootCrownRadius = v; }),
    dial('height', 'Height (m)', 0.35, 1.4, 0.05, (s) => +(s.params.firstForkHeight * s.params.forkGenerations).toFixed(2), (s, v) => { s.params.firstForkHeight = v / s.params.forkGenerations; }),
    dial('branches', 'How much it branches', 0, 1, 0.05, (s) => s.params.branchiness, (s, v) => { s.params.branchiness = v; }),
    leafy('leaves', 'Leaves on a stem', 0.4, 1.8, 0.05), leafy('leafSize', 'Length of the largest leaves (m)', 0.05, 0.14, 0.002),
    leafy('bloomShare', 'Upper leaves with flowers', 0, 1, 0.01), leafy('bloomStage', 'Buds, flowers, pods', 0, 1, 0.05), leafy('headSize', 'Size of the flowers', 0.6, 1.6, 0.05),
  ],
  advancedControls: varietyControls(),
  bloomStalks: { map: 'jewelweed_flowers', cut: 0.42, at: 'nodes', colours: ['orange'], pieces: PIECES, head: { form: 'spurred' } },
  foliage: {
    kind: 'herb', leafSize: 0.098, leaves: 1, bloomShare: 0.14, bloomStage: 0.45, headSize: 1,
    herb: {
      cells: CELLS, on: 'all', whole: true,
      nodes: { from: 0.1, to: 1, every: 0.034, gather: 1.1, stray: 0.2 }, each: 1, turn: 137.5, turnVary: 16,
      pictures: [{ cell: 'broad' }, { cell: 'long' }],
      long: [[0, 0.07], [0.25, 0.092], [0.6, 0.1], [0.86, 0.094], [0.955, 0.076], [0.99, 0.052], [1, 0.024]], wide: [[0, 1.04], [0.7, 1], [1, 0.86]],
      lean: [[0, 112], [0.5, 100], [0.8, 84], [0.95, 58], [1, 26]], arch: [[0, 26], [0.6, 30], [0.92, 20], [1, 6]], level: 0.85,
      stalk: [[0, 0.036], [0.5, 0.034], [0.85, 0.018], [1, 0.005]], stalkThick: 0.0009, stalkLean: [[0, 66], [0.7, 58], [1, 22]],
      fold: [[0, 9], [0.7, 12], [1, 36]], bulge: 0.3, wave: 0.06, waves: 1.6, twist: 12, bow: 8, roll: 12, lost: [[0, 1], [0.12, 0.7], [0.32, 0.1], [0.5, 0]], vary: 0.17, thin: 0.26, tone: [[0, -0.08], [0.6, 0], [1, 0.14]],
      rows: [4, 2, 0], broad: [0.045, 0.3], beneath: 0.3, flatFar: true, farWide: 1.08, farLift: 0.08,
    },
    blade: { fold: 14, curl: 34, rows: 3 }, clusterSize: 0.12,
    alphaTest: 0.42, tint: 0xffffff, flutterScale: 0, underside: 0.5, vary: 0.16,
    transmit: [0.855, 0.831, 0.225], // the light through a leaf where it is brightest, the yellow one of October, over 0.7 (scripts/texture/broad_leaves.py)
  },
  params: {
    trunks: 21, crownFill: true, plantVary: { size: 0.16, stems: 0.25, girth: 0.1, splay: 0.3 }, stemVary: 0.3, stemAge: 0.6,
    rootCrownRadius: 0.4, trunkSplayDeg: 6, firstForkHeight: 0.25, armLength: 0.17, forkGenerations: 3, armAsymmetric: true, armMinHeightFrac: 0.22, armMaxOrder: 1, armGenerations: 1, branchiness: 0.85, forkSpread: 42, forkTriChance: 0.3, forkRadiusKeep: 0.62, forkBaseScale: 0.9,
    trunkRadius: 0.0043, segRadiusKeep: 0.86, contRadiusKeep: 0.96, trunkFlare: 0.2, trunkUndulation: 0.2, minRadius: 0.0014,
    gnarliness: 6, armBend: 5, curlUp: 0.3, continuationKink: 11, branchRepel: 0.3, trunkSegRes: 2, segCurveRes: 2, radialSegs: 6, fineEnds: 0.45,
    barkAtlas: { regionU: 0.5, tilesAround: 1, tileAspect: 2 }, // (the picture's left half; below 0 its right one, the red-brown skin)
    tileWorldSize: 0.05, windWeightScale: 0.6,
  },
};
