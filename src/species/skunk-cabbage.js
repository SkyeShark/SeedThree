// Eastern skunk cabbage (Symplocarpus foetidus): the first flower of the year in the wet woods of eastern North America, and in May their largest leaves.
//
// In February and March mottled maroon hoods stand in the mud, warm enough to melt the snow round them, each with a yellow club inside; in April rolled leaves open beside them; by June every crown has a great rosette of bright
// green leaves as long as an arm's half; at the end of July these turn yellow, lie down and rot away, and nothing is left but the dark fruit. All of it comes from the ground: leaves core/herb-leaves.js (ground), hoods core/spathes.js,
// cut from photographs (recipes/skunk_cabbage_*.json).
import { varietyControls } from './shrub-controls.js';

const CELLS = {
  broad: { uv: [0.00293, 0.30599, 0.35938, 0.99609], mid: 0.494, foot: 0.13, long: 410, wide: 0.7985, under: 'broadUnder',
    left: [0, 0.259, 0.309, 0.338, 0.357, 0.369, 0.376, 0.381, 0.389, 0.391, 0.391, 0.389, 0.382, 0.376, 0.359, 0.343, 0.328, 0.301, 0.277, 0.239, 0.179, 0.122, 0.108, 0.091, 0.055],
    right: [0, 0.245, 0.284, 0.317, 0.346, 0.366, 0.381, 0.394, 0.401, 0.401, 0.4, 0.395, 0.385, 0.377, 0.367, 0.349, 0.331, 0.307, 0.291, 0.265, 0.234, 0.201, 0.157, 0.095, 0.033] },
  stalk: { uv: [0.00293, 0.0612, 0.05615, 0.30208], long: 88, wide: 26 },
  great: { uv: [0.3623, 0.47526, 0.63379, 0.99609], mid: 0.5178, foot: 0.137, long: 430, wide: 0.8124,
    left: [0, 0.248, 0.326, 0.368, 0.394, 0.4, 0.405, 0.407, 0.412, 0.416, 0.416, 0.407, 0.364, 0.318, 0.293, 0.279, 0.266, 0.248, 0.229, 0.191, 0.144, 0.112, 0.083, 0.074, 0.052],
    right: [0.178, 0.276, 0.32, 0.349, 0.363, 0.374, 0.383, 0.386, 0.386, 0.385, 0.371, 0.349, 0.338, 0.308, 0.281, 0.271, 0.237, 0.186, 0.157, 0.13, 0.094, 0.075, 0.056, 0.043, 0.031] },
  broadUnder: { uv: [0.3623, 0.08073, 0.56396, 0.47135], mid: 0.494, foot: 0.13, long: 410, wide: 0.7981,
    left: [0, 0.259, 0.309, 0.338, 0.357, 0.369, 0.377, 0.383, 0.388, 0.39, 0.392, 0.388, 0.383, 0.377, 0.359, 0.342, 0.327, 0.301, 0.276, 0.238, 0.18, 0.122, 0.108, 0.091, 0.056],
    right: [0, 0.245, 0.284, 0.317, 0.346, 0.365, 0.381, 0.394, 0.4, 0.4, 0.4, 0.396, 0.385, 0.377, 0.367, 0.35, 0.33, 0.307, 0.292, 0.265, 0.234, 0.201, 0.157, 0.095, 0.033] },
  young: { uv: [0.63672, 0.54036, 0.8374, 0.99609], mid: 0.5215, foot: 0.05, long: 240, wide: 0.623,
    left: [0.205, 0.245, 0.264, 0.302, 0.31, 0.307, 0.308, 0.316, 0.32, 0.32, 0.314, 0.314, 0.308, 0.304, 0.301, 0.291, 0.279, 0.272, 0.248, 0.229, 0.193, 0.17, 0.126, 0.066, 0.025],
    right: [0.062, 0.162, 0.191, 0.251, 0.262, 0.281, 0.284, 0.29, 0.29, 0.292, 0.292, 0.289, 0.29, 0.292, 0.29, 0.281, 0.274, 0.259, 0.231, 0.207, 0.181, 0.148, 0.1, 0.065, 0.03] },
  fading: { uv: [0.63672, 0.13932, 0.84326, 0.53646], mid: 0.4936, foot: 0.13, long: 410, wide: 0.804,
    left: [0, 0.258, 0.309, 0.338, 0.357, 0.37, 0.376, 0.382, 0.389, 0.391, 0.391, 0.389, 0.382, 0.376, 0.361, 0.344, 0.327, 0.302, 0.277, 0.239, 0.18, 0.121, 0.108, 0.093, 0.057],
    right: [0, 0.246, 0.285, 0.318, 0.346, 0.365, 0.381, 0.394, 0.401, 0.401, 0.4, 0.396, 0.386, 0.377, 0.367, 0.35, 0.331, 0.306, 0.291, 0.265, 0.234, 0.2, 0.156, 0.095, 0.035] },
};

// What stands beside the leaves (scripts/texture/flower_pieces.py prints it): where each skin is in the picture and how large it is in life (mm).
const q = (uv, mm, mid, foot, long, wide, marks) => ({ uv, mm, mid, foot, long, wide, marks });
const PIECES = {
  hood: {
    red: [q([0.00293, 0.23242, 0.20801, 0.99414], [70, 130])],
    dark: [q([0.21387, 0.23242, 0.41895, 0.99414], [70, 130])],
  },
  inner: {
    dark: [q([0.66113, 0.75977, 0.83691, 0.99414], [60, 40])],
  },
  club: {
    yellow: [q([0.53027, 0.71289, 0.65527, 0.99414], [16, 18])],
  },
  spike: {
    green: [q([0.4248, 0.4668, 0.52441, 0.99414], [34, 90])],
  },
  fruit: {
    black: [q([0.84277, 0.75977, 0.9541, 0.99414], [38, 40])],
  },
};

const dial = (key, name, min, max, step, get, set) => ({ key, name, min, max, step, get, set }), leafy = (key, name, min, max, step) => dial(key, name, min, max, step, (s) => s.foliage[key], (s, v) => { s.foliage[key] = v; });
const scaled = (stops, by) => (Array.isArray(stops) ? stops.map(([t, v]) => [t, v * by]) : stops * by), JUNE = 2;

/** What the time of year makes of it; worked out when it is grown, after all dials are set: those for the leaves hold for June, those for the hoods for March, and the year moves on between them. */
export function inSeason(s) {
  const f = s.foliage, by = f.leafSize / 0.44, g = { ...f.herb.ground }, foliage = { ...f }; g.count = g.count.map((n) => Math.max(1, Math.round(n * f.leaves))); g.long = scaled(g.long, by); g.stalk = scaled(g.stalk, by);
  if (s.season === 0) { g.count = [0, 0]; foliage.fruitShare = 0; } // February and March: the hoods, and beside them rolled leaves
  else if (s.season === 1) { // April: the leaves open, still steep and folded, among the last hoods
    g.count = g.count.map((n) => Math.max(1, Math.round(n * 0.62))); g.long = scaled(g.long, 0.5); g.stalk = scaled(g.stalk, 0.36); g.pictures = 'young'; g.lean = scaled(g.lean, 0.42); g.stalkLean = scaled(g.stalkLean, 0.45); g.arch = 16; g.fold = [[0, 24], [0.6, 38], [1, 62]]; g.wide = [[0, 0.95], [1, 0.7]]; g.tone = 0.12; foliage.hoods = f.hoods * 0.6; foliage.spikes = f.spikes * 0.7; foliage.fruitShare = 0;
  } else if (s.season === 2) { foliage.hoods = 0; foliage.spikes = 0; foliage.fruitShare = 0; } else { // the end of July and August: they turn yellow, lie down and are gone
    g.pictures = [{ cell: 'fading', share: [[0, 1], [0.6, 0.8], [1, 0.4]] }, { cell: 'broad', share: [[0, 0.1], [1, 0.6]] }]; g.lost = [[0, 0.72], [1, 0.4]]; g.lean = scaled(g.lean, 1.3); g.arch = scaled(g.arch, 1.4); g.stalkLean = scaled(g.stalkLean, 1.35); g.wave = 0.22; foliage.hoods = 0; foliage.spikes = 0;
  }
  return { ...s, foliage: { ...foliage, herb: { ...f.herb, ground: g } }, resolve: null };
}

export const skunkCabbage = {
  name: 'Eastern Skunk Cabbage',
  latin: 'Symplocarpus foetidus',
  category: 'shrub',
  bark: 'skunk_cabbage_stalk_albedo.png', // (nothing of its skeleton is seen: every leaf and hood comes out of the ground)
  leaf: 'skunk_cabbage_leaves_albedo.png',
  biome: 'temperate',
  groundTexture: 'forest_floor_albedo.png', // (the app sets it on the floor of a wood)
  tileWorldSize: 0.08,
  plantSink: 0.01,
  foliageType: 'sprayClusters', woodless: true, // (no stem above the ground that a dial could make rounder)
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  season: JUNE,
  resolve: inSeason,
  controls: [
    { key: 'season', name: 'Season', dropdown: { 'March: hoods': 0, 'April: the leaves unroll': 1, 'June: great leaves': 2, 'August: yellow, almost gone, the fruit': 3 }, get: (s) => s.season, set: (s, v) => { s.season = Number(v); } },
    dial('stems', 'Crowns', 1, 14, 1, (s) => s.params.trunks, (s, v) => { s.params.trunks = Math.round(v); }),
    dial('patch', 'How wide the group is (m)', 0.05, 1.6, 0.05, (s) => s.params.rootCrownRadius, (s, v) => { s.params.rootCrownRadius = v; }),
    leafy('leaves', 'Leaves on a crown', 0.4, 1.8, 0.05), leafy('leafSize', 'Length of the largest leaves (m)', 0.2, 0.6, 0.01),
    leafy('hoods', 'In March: hoods on a crown', 0, 5, 0.1), leafy('hoodSize', 'Size of the hoods', 0.6, 1.5, 0.05), leafy('hoodOpen', 'How far they are open', 0.2, 1.4, 0.05), leafy('darkShare', 'Share of dark ones', 0, 1, 0.05),
    leafy('spikes', 'Rolled leaves beside them', 0, 5, 0.1), leafy('fruitShare', 'In August: crowns with a fruit', 0, 1, 0.05),
  ],
  advancedControls: varietyControls(),
  bloomStalks: { map: 'skunk_cabbage_flowers', cut: 0.42, at: 'nodes', colours: ['red'], pieces: PIECES, head: { form: 'spathe' } },
  foliage: {
    kind: 'herb', leafSize: 0.44, leaves: 1, hoods: 1.6, hoodSize: 1, hoodOpen: 1, darkShare: 0.45, spikes: 2, spikeSize: 1, fruitShare: 0.5,
    herb: {
      cells: CELLS, on: 'all', nodes: { from: 0, to: 0, count: 1 }, each: 0, pictures: 'broad',
      ground: { count: [6, 10], spread: 0.012, pictures: [{ cell: 'broad' }, { cell: 'great', share: [[0, 0.5], [1, 0.2]] }, { cell: 'young', share: [[0, 0.15], [1, 1]] }], long: [[0, 0.4], [0.3, 0.44], [0.8, 0.38], [1, 0.26]], wide: [[0, 1], [1, 0.86]], stalk: [[0, 0.2], [0.5, 0.22], [1, 0.13]], stalkThick: 0.0052, stalkCell: 'stalk', stalkUnder: true, stalkLean: [[0, 50], [0.5, 28], [1, 8]], stalkBend: 16, stalkSteps: 6, stalkRound: [8, 5, 3],
        lean: [[0, 72], [0.4, 48], [1, 16]], arch: [[0, 44], [0.5, 40], [1, 22]], level: 1, fold: [[0, 10], [0.6, 16], [1, 34]], bulge: 0.35, wave: 0.12, waves: 2, twist: 14, bow: 9, roll: 10, lost: 0, vary: 0.15, tone: [[0, -0.05], [1, 0.12]], thin: 0.26 },
      rows: [11, 6, 2], broad: [0.1, 0.15], beneath: 0.4,
    },
    blade: { fold: 14, curl: 40, rows: 3 }, clusterSize: 0.3,
    alphaTest: 0.42, tint: 0xffffff, flutterScale: 0, underside: 0.5, vary: 0.13,
    transmit: [0.667, 0.64, 0.193], // the light through a leaf where it is brightest, the fading one, over 0.7 (scripts/texture/broad_leaves.py)
  },
  params: {
    trunks: 6, crownFill: true, plantVary: { size: 0.14, stems: 0.35, girth: 0.1, splay: 0.3 }, stemVary: 0.3, stemAge: 0.6,
    rootCrownRadius: 0.42, trunkSplayDeg: 4, firstForkHeight: 0.12, armLength: 0.1, forkGenerations: 1, branchiness: 0,
    trunkRadius: 0.012, segRadiusKeep: 0.9, contRadiusKeep: 0.96, trunkFlare: 0.1, trunkUndulation: 0.1, minRadius: 0.004,
    gnarliness: 3, armBend: 2, curlUp: 0.2, continuationKink: 4, branchRepel: 0.2, trunkSegRes: 2, segCurveRes: 2, radialSegs: 5,
    tileWorldSize: 0.08, windWeightScale: 0.5,
  },
};
