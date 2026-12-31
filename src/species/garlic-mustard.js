// Garlic mustard (Alliaria petiolata): the herb of two years that fills the shade of hedges and wood edges; from Europe, and in the eastern woods of North America one of the worst weeds.
//
// In its first year a rosette of kidney-shaped scalloped leaves that stays green all winter; in its second a stem with triangular toothed leaves and a head of small white flowers in April and May, with long pods in June, straw in July.
// A drift is both years together, each plant one or the other (core/herb-leaves.js firstYear). Flowers and pods: core/cross-flowers.js; all cut from photographs (recipes/garlic_mustard_*.json).
import { varietyControls } from './shrub-controls.js';

const CELLS = {
  kidney: { uv: [0.00293, 0.22266, 0.38574, 0.99414], mid: 0.4932, foot: 0.39, long: 42, wide: 1.6471,
    left: [0, 0.445, 0.472, 0.604, 0.653, 0.703, 0.703, 0.793, 0.806, 0.804, 0.793, 0.785, 0.781, 0.781, 0.787, 0.787, 0.768, 0.739, 0.728, 0.611, 0.453, 0.371, 0.308, 0.144, 0],
    right: [0, 0.501, 0.532, 0.662, 0.738, 0.736, 0.799, 0.803, 0.782, 0.816, 0.828, 0.824, 0.797, 0.801, 0.807, 0.801, 0.74, 0.74, 0.719, 0.656, 0.656, 0.643, 0.61, 0.513, 0.383] },
  heart: { uv: [0.38867, 0.05664, 0.72314, 0.99414], mid: 0.5303, foot: 0.22, long: 92, wide: 0.9237,
    left: [0, 0, 0.34, 0.391, 0.452, 0.455, 0.456, 0.455, 0.486, 0.486, 0.484, 0.487, 0.455, 0.452, 0.414, 0.416, 0.355, 0.342, 0.271, 0.265, 0.259, 0.176, 0.114, 0.083, 0.045],
    right: [0, 0, 0, 0.337, 0.36, 0.368, 0.401, 0.415, 0.42, 0.43, 0.408, 0.395, 0.397, 0.399, 0.373, 0.346, 0.345, 0.292, 0.237, 0.211, 0.176, 0.113, 0.072, 0.052, 0.025] },
  toothed: { uv: [0.72607, 0.38867, 0.93115, 0.99414], mid: 0.4999, foot: 0.16, long: 55, wide: 0.8137,
    left: [0, 0, 0.327, 0.327, 0.324, 0.333, 0.378, 0.368, 0.386, 0.401, 0.339, 0.339, 0.32, 0.324, 0.265, 0.265, 0.145, 0.145, 0.145, 0.072, 0.058, 0.046, 0.033, 0.027, 0.013],
    right: [0, 0, 0.326, 0.326, 0.324, 0.333, 0.378, 0.368, 0.386, 0.401, 0.339, 0.339, 0.32, 0.324, 0.266, 0.266, 0.145, 0.143, 0.143, 0.072, 0.058, 0.045, 0.033, 0.025, 0.014] },
  yellow: { uv: [0.72607, 0.00684, 0.85498, 0.38281], mid: 0.4982, foot: 0.16, long: 55, wide: 0.8237,
    left: [0, 0, 0.326, 0.326, 0.323, 0.332, 0.379, 0.37, 0.389, 0.401, 0.339, 0.339, 0.32, 0.323, 0.267, 0.267, 0.145, 0.145, 0.145, 0.073, 0.058, 0.045, 0.033, 0.027, 0.014],
    right: [0, 0, 0.326, 0.326, 0.323, 0.332, 0.379, 0.37, 0.388, 0.401, 0.339, 0.339, 0.32, 0.323, 0.267, 0.267, 0.145, 0.145, 0.145, 0.073, 0.058, 0.045, 0.033, 0.026, 0.014] },
};

// The pieces of its heads (scripts/texture/flower_pieces.py prints them): where each is in the picture, how large its card is (mm), where that is folded, where its foot stands on it, how long and wide the piece itself is; on
// the flowers' faces the tips of the four petals and the middle.
const q = (uv, mm, mid, foot, long, wide, marks) => ({ uv, mm, mid, foot, long, wide, marks });
const PIECES = {
  face: {
    white: [q([0.5957, 0.71875, 0.95703, 0.99414], [12.329, 9.385], [0.6266, 0.6771], 1.927, 7.0, 8.155, [[0.82855, 0.98201], [0.93953, 0.88934], [0.82825, 0.7744], [0.70437, 0.81971], [0.81631, 0.87304]]), q([0.20898, 0.65039, 0.58398, 0.99414], [12.804, 11.709], [0.4639, 0.6931], 3.257, 7.8, 7.912, [[0.39436, 0.97548], [0.48802, 0.77316], [0.3135, 0.74707], [0.26607, 0.89593], [0.38929, 0.8498]])],
  },
  side: {
    white: [q([0.5957, 0.48438, 0.76953, 0.70703], [6.864, 8.747], [0.5248, 0.6465], 1.529, 5.4, 4.398)],
  },
  bud: {
    green: [q([0.20898, 0.5918, 0.37305, 0.63867], [6, 1.7])],
  },
  disc: {
    bud: [q([0.78125, 0.64453, 0.85352, 0.70703], [3.047, 2.683], [0.5, 0.5], 0.342, 1.9, 1.932)],
  },
  pod: {
    green: [q([0.00586, 0.4082, 0.03711, 0.99414], [3.2, 60])],
    dry: [q([0.04883, 0.4082, 0.08008, 0.99414], [3.2, 60])],
  },
  stalk: {
    green: [q([0.0918, 0.64258, 0.13867, 0.99414], [4, 30])],
    dry: [q([0.15039, 0.64258, 0.19727, 0.99414], [4, 30])],
  },
};

const dial = (key, name, min, max, step, get, set) => ({ key, name, min, max, step, get, set }), leafy = (key, name, min, max, step) => dial(key, name, min, max, step, (s) => s.foliage[key], (s, v) => { s.foliage[key] = v; });
const scaled = (stops, by) => (Array.isArray(stops) ? stops.map(([t, v]) => [t, v * by]) : stops * by), JUNE = 2;

/** What the time of year makes of the drift; worked out when it is grown, after all dials are set, so that they hold for June and the year moves on from there. */
export function inSeason(s) {
  const f = s.foliage, by = f.leafSize / 0.076, g = f.herb.ground, h = { ...f.herb, firstYear: f.firstYear, nodes: { ...f.herb.nodes, every: f.herb.nodes.every / f.leaves }, long: scaled(f.herb.long, by), ground: { ...g, long: scaled(g.long, by), count: g.count.map((n) => Math.round(n * f.leaves)) } }, p = { ...s.params }, foliage = { ...f, herb: h };
  if (s.season === 0) { // March: nothing but rosettes, those of last year about to rise, their leaves small and dark
    h.firstYear = 1; h.ground.long = scaled(h.ground.long, 0.9); h.ground.stalk = scaled(h.ground.stalk, 0.7); h.ground.tone = -0.08; h.ground.lean = [[0, 82], [0.6, 74], [1, 50]];
  } else if (s.season === 1) { // April and May: in flower
    p.firstForkHeight *= 0.8; p.armLength *= 0.7; h.nodes.every *= 0.6; h.lost = [[0, 0.7], [0.12, 0.1], [0.25, 0]]; h.pictures = h.pictures.filter((x) => x.cell !== 'yellow'); foliage.bloomStage = f.bloomStage - 0.42;
  } else if (s.season === 3) { // July until winter: the second year is straw, the first stays green
    h.lost = 1; p.barkAtlas = { ...p.barkAtlas, regionU: -p.barkAtlas.regionU }; foliage.bloomStage = f.bloomStage + 0.5; foliage.dry = true; h.ground = { ...h.ground, lost: 0 };
  }
  return { ...s, foliage, params: p, resolve: null };
}

export const garlicMustard = {
  name: 'Garlic Mustard',
  latin: 'Alliaria petiolata',
  category: 'shrub',
  bark: 'garlic_mustard_stem_albedo.png', // its green skin and the straw it is in July side by side (scripts/texture/stem_skin.py)
  leaf: 'garlic_mustard_leaves_albedo.png',
  biome: 'temperate',
  groundTexture: 'forest_floor_albedo.png', // (the app sets it on the floor of a wood)
  tileWorldSize: 0.05,
  plantSink: 0.008,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  season: JUNE,
  resolve: inSeason,
  controls: [
    { key: 'season', name: 'Season', dropdown: { 'March: rosettes': 0, 'April and May: in flower': 1, 'June: long pods, the last flowers': 2, 'July to winter: straw': 3 }, get: (s) => s.season, set: (s, v) => { s.season = Number(v); } },
    dial('stems', 'Plants in the drift', 1, 40, 1, (s) => s.params.trunks, (s, v) => { s.params.trunks = Math.round(v); }),
    dial('patch', 'How wide the drift is (m)', 0.05, 1.4, 0.05, (s) => s.params.rootCrownRadius, (s, v) => { s.params.rootCrownRadius = v; }),
    leafy('firstYear', 'Share of plants in their first year', 0, 1, 0.05),
    dial('height', 'Height of the stems (m)', 0.25, 1.1, 0.05, (s) => +(s.params.firstForkHeight * s.params.forkGenerations).toFixed(2), (s, v) => { s.params.firstForkHeight = v / s.params.forkGenerations; }),
    dial('branches', 'How much they branch', 0, 1, 0.05, (s) => s.params.branchiness, (s, v) => { s.params.branchiness = v; }),
    leafy('leaves', 'Leaves on a plant', 0.4, 1.8, 0.05), leafy('leafSize', 'Length of the largest leaves (m)', 0.035, 0.11, 0.002),
    leafy('bloomShare', 'Shoots with a head', 0, 1, 0.05), leafy('bloomStage', 'In June: flowers, pods, dry pods', 0.3, 1.2, 0.05), leafy('bloomCount', 'Flowers on a head', 0.3, 2, 0.05), leafy('headSize', 'Size of flowers and pods', 0.6, 1.6, 0.05), leafy('podLong', 'Length of the pods (m)', 0.025, 0.075, 0.0025),
  ],
  advancedControls: varietyControls(),
  bloomStalks: { map: 'garlic_mustard_flowers', cut: 0.42, at: 'nodes', colours: ['white'], pieces: PIECES, head: { form: 'cross' } },
  foliage: {
    kind: 'herb', leafSize: 0.076, leaves: 1, firstYear: 0.4, bloomShare: 1, bloomStage: 0.77, bloomCount: 1, headSize: 1, podLong: 0.05,
    herb: {
      cells: CELLS, on: 'all', whole: true,
      nodes: { from: 0.05, to: 0.97, every: 0.043, gather: 0.2, stray: 0.2 }, each: 1, turn: 137.5, turnVary: 16,
      pictures: [{ cell: 'heart', share: [[0, 1], [0.35, 0.8], [0.55, 0]] }, { cell: 'toothed', share: [[0, 0], [0.3, 0.4], [0.5, 1], [1, 1]] }, { cell: 'yellow', share: [[0, 0.3], [0.4, 0.14], [0.7, 0]] }],
      long: [[0, 0.06], [0.18, 0.076], [0.5, 0.074], [0.8, 0.056], [1, 0.028]], wide: 1,
      lean: [[0, 104], [0.5, 98], [0.85, 80], [1, 52]], arch: [[0, 26], [0.6, 24], [1, 14]], level: 0.85,
      stalk: [[0, 0.05], [0.3, 0.034], [0.6, 0.012], [1, 0.004]], stalkThick: 0.0009, stalkLean: [[0, 58], [0.6, 48], [1, 30]], stalkBend: 10, stalkSteps: 3, stalkRound: [4, 3, 3],
      fold: [[0, 6], [0.6, 12], [1, 24]], bulge: 0.25, wave: 0.08, waves: 2.2, twist: 12, bow: 8, roll: 12, lost: [[0, 0.95], [0.15, 0.6], [0.35, 0.15], [0.6, 0]], vary: 0.18, thin: 0.26, tone: [[0, -0.06], [1, 0.1]],
      rows: [4, 2, 0], broad: [0.032, 0.3], beneath: 0.3, flatFar: true, farWide: 0.93, farLift: 0.08,
      ground: { count: [7, 12], spread: 0.004, pictures: 'kidney', long: [[0, 0.042], [0.5, 0.037], [1, 0.018]], stalk: [[0, 0.085], [0.5, 0.062], [1, 0.03]], stalkThick: 0.0011, stalkLean: [[0, 58], [0.6, 40], [1, 14]], stalkBend: 16, lean: [[0, 76], [0.6, 66], [1, 42]], arch: 12, level: 1, fold: 5, bulge: 0.1, wave: 0.12, waves: 1.6, twist: 8, roll: 8, lost: 0, vary: 0.11, tone: 0 },
    },
    blade: { fold: 14, curl: 34, rows: 3 }, clusterSize: 0.1,
    alphaTest: 0.42, tint: 0xffffff, flutterScale: 0, underside: 0.55, vary: 0.16,
    transmit: [0.513, 0.537, 0.196], // the light through a leaf where it is brightest, the yellow one, over 0.7 (scripts/texture/broad_leaves.py)
  },
  params: {
    trunks: 22, crownFill: true, plantVary: { size: 0.16, stems: 0.3, girth: 0.1, splay: 0.3 }, stemVary: 0.34, stemAge: 0.6,
    rootCrownRadius: 0.32, trunkSplayDeg: 2, firstForkHeight: 0.21, armLength: 0.12, forkGenerations: 3, armAsymmetric: true, armMinHeightFrac: 0.45, armMaxOrder: 1, armGenerations: 1, branchiness: 0.62, forkSpread: 32, forkTriChance: 0.1, forkRadiusKeep: 0.6, forkBaseScale: 0.9,
    trunkRadius: 0.0026, segRadiusKeep: 0.88, contRadiusKeep: 0.96, trunkFlare: 0.15, trunkUndulation: 0.25, minRadius: 0.001,
    gnarliness: 5, armBend: 5, curlUp: 0.4, continuationKink: 5, branchRepel: 0.2, trunkSegRes: 3, segCurveRes: 2, radialSegs: 6, fineEnds: 0.3,
    barkAtlas: { regionU: 0.5, tilesAround: 1, tileAspect: 2 }, // (the picture's left half; below 0 its right one, the straw)
    tileWorldSize: 0.05, windWeightScale: 0.5,
  },
};
