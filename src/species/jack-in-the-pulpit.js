// Jack-in-the-pulpit (Arisaema triphyllum), of moist woods from Nova Scotia to Texas: out of one bulb one leaf or two, each on a mottled stalk of its own and parted into three broad pointed leaflets, and
// between them on a lower stalk the pulpit: a leaf rolled up to a tube that bends forward over its own opening, green, striped white and brown purple within, and in it the club, "jack". In September the leaves
// turn yellow and lie down, and where the pulpit was stands a club of scarlet berries.
//
// A leaf rises from the ground, not from the stem that bears the pulpit (core/herb-leaves.js, `ground`): stalk, leaflets and all it is planned from the plant's seed. The leaflets are cut from photographs
// (recipes/jack_in_the_pulpit_leaves.json), the pulpit is drawn in the round in skins from photographs (core/pulpits.js, jack_in_the_pulpit_flowers.json).
import { varietyControls } from './shrub-controls.js';

// The cells of the leaflets' picture (scripts/texture/broad_leaves.py prints them): where each is, where in it the midrib runs and the foot stands, how long it is in life (mm), how wide its cell is and how far
// it reaches to either side from its foot to its tip (shares of its length)
const CELLS = {
  end: { uv: [0.00293, 0.02734, 0.26855, 0.99414], mid: 0.4941, foot: 0.03, long: 150, wide: 0.5709,
    left: [0, 0.018, 0.034, 0.058, 0.08, 0.108, 0.145, 0.199, 0.228, 0.248, 0.268, 0.275, 0.28, 0.28, 0.275, 0.261, 0.253, 0.23, 0.196, 0.171, 0.139, 0.1, 0.064, 0.036, 0.015],
    right: [0, 0.019, 0.045, 0.061, 0.072, 0.127, 0.161, 0.178, 0.193, 0.23, 0.256, 0.262, 0.271, 0.281, 0.286, 0.28, 0.258, 0.233, 0.209, 0.168, 0.123, 0.094, 0.058, 0.028, 0.012] },
  side: { uv: [0.27148, 0.02734, 0.56836, 0.99414], mid: 0.4493, foot: 0.03, long: 135, wide: 0.6381,
    left: [0, 0.039, 0.07, 0.102, 0.138, 0.163, 0.186, 0.234, 0.25, 0.265, 0.273, 0.282, 0.283, 0.282, 0.261, 0.245, 0.242, 0.236, 0.208, 0.191, 0.143, 0.083, 0.082, 0.06, 0.028],
    right: [0, 0.011, 0.064, 0.146, 0.216, 0.256, 0.278, 0.293, 0.297, 0.319, 0.346, 0.347, 0.331, 0.316, 0.303, 0.296, 0.29, 0.286, 0.281, 0.269, 0.247, 0.222, 0.187, 0.151, 0.1] },
  yellow: { uv: [0.57129, 0.02734, 0.83691, 0.99414], mid: 0.4941, foot: 0.03, long: 150, wide: 0.5709,
    left: [0, 0.018, 0.034, 0.058, 0.08, 0.108, 0.145, 0.199, 0.228, 0.248, 0.268, 0.275, 0.28, 0.28, 0.275, 0.261, 0.253, 0.23, 0.196, 0.171, 0.139, 0.1, 0.064, 0.036, 0.015],
    right: [0, 0.019, 0.045, 0.061, 0.072, 0.127, 0.161, 0.178, 0.193, 0.23, 0.256, 0.262, 0.271, 0.281, 0.286, 0.28, 0.258, 0.233, 0.209, 0.168, 0.123, 0.094, 0.058, 0.028, 0.012] },
  stalk: { uv: [0.83984, 0.4082, 0.90723, 0.99414], long: 48, wide: 11 },
};

// The skins of the pulpit (scripts/texture/flower_pieces.py prints them): where each is in the picture, how large it is in life (mm)
const q = (uv, mm) => ({ uv, mm });
const PIECES = {
  tube: {
    pale: [q([0.35059, 0.33398, 0.53418, 0.99414], [29, 52])],
    dark: [q([0.63379, 0.48633, 0.77539, 0.99414], [29, 52])],
  },
  hood: {
    all: [q([0.00293, 0.31055, 0.34473, 0.99414], [50, 50])],
  },
  throat: {
    pale: [q([0.63379, 0.29688, 0.97559, 0.47461], [50, 13])],
    dark: [q([0.00293, 0.12109, 0.34473, 0.29883], [50, 13])],
  },
  inner: {
    all: [q([0.54004, 0.39648, 0.62793, 0.99414], [10, 34])],
  },
  club: {
    all: [q([0.78125, 0.58789, 0.85156, 0.99414], [9, 26])],
  },
  berry: {
    all: [q([0.35059, 0.14648, 0.46777, 0.32227], [12, 9])],
  },
};

const dial = (key, name, min, max, step, get, set) => ({ key, name, min, max, step, get, set }), leafy = (key, name, min, max, step) => dial(key, name, min, max, step, (s) => s.foliage[key], (s, v) => { s.foliage[key] = v; });
const LEAFLETS = [{ at: 1, turn: 0, long: 1, cell: 'end' }, { at: 1, turn: 104, long: 0.94, cell: 'side' }, { at: 1, turn: -104, long: 0.94, cell: 'side' }];

/** What the time of year makes of it; worked out when it is grown, after all dials are set. */
export function inSeason(s) {
  const f = s.foliage, h = { ...f.herb, ground: { ...f.herb.ground } }, g = h.ground, p = { ...s.params }, foliage = { ...f, herb: h };
  g.long = f.leafSize; g.stalk = f.stalkLong; g.count = [0.5 + f.twoLeaves, 1.499 + f.twoLeaves]; // (rounded: one leaf, or for this share of the plants two)
  if (s.season === 0) { g.long *= 0.72; g.stalk *= 0.78; g.lean = 62; g.fold = 30; g.arch = 16; p.firstForkHeight *= 0.86; } // May: the leaves still half folded
  if (s.season === 2) { g.pictures = 'yellow'; g.leaflets = LEAFLETS.map((q) => ({ ...q, cell: 'yellow' })); g.lost = 0.4; g.lean = 118; g.arch = 60; g.stalkLean = 40; g.stalkBend = 34; foliage.berries = f.berrySet; p.trunkSplayDeg *= 1.4; }
  return { ...s, foliage, params: p, resolve: null };
}

export const jackInThePulpit = {
  name: 'Jack-in-the-Pulpit',
  latin: 'Arisaema triphyllum',
  category: 'shrub',
  bark: 'jack_in_the_pulpit_stalk_albedo.png',
  leaf: 'jack_in_the_pulpit_leaves_albedo.png',
  biome: 'temperate',
  groundTexture: 'forest_floor_albedo.png', // (the app sets it on the floor of a wood)
  tileWorldSize: 0.05,
  plantSink: 0.006,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  season: 1,
  resolve: inSeason,
  controls: [
    { key: 'season', name: 'Season', dropdown: { 'May: leaves unfolding': 0, June: 1, 'September: red berries': 2 }, get: (s) => s.season, set: (s, v) => { s.season = Number(v); } },
    dial('plants', 'Plants in the group', 1, 14, 1, (s) => s.params.trunks, (s, v) => { s.params.trunks = Math.round(v); }),
    dial('patch', 'How wide the group is (m)', 0.05, 1.2, 0.05, (s) => s.params.rootCrownRadius, (s, v) => { s.params.rootCrownRadius = v; }),
    leafy('stalkLong', 'Height of the leaves (m)', 0.12, 0.6, 0.02),
    leafy('leafSize', 'Length of a leaflet (m)', 0.07, 0.22, 0.005),
    leafy('twoLeaves', 'Plants with two leaves', 0, 1, 0.05),
    leafy('bloomShare', 'Plants with a pulpit', 0, 1, 0.05),
    dial('scape', 'Height of the pulpit\'s stalk (m)', 0.08, 0.5, 0.01, (s) => s.params.firstForkHeight, (s, v) => { s.params.firstForkHeight = v; }),
    leafy('headSize', 'Size of the pulpits', 0.6, 1.4, 0.05), leafy('striped', 'Pulpits striped outside too', 0, 1, 0.05), leafy('berrySet', 'In September: pulpits with berries', 0, 1, 0.05),
  ],
  advancedControls: varietyControls(),
  bloomStalks: { map: 'jack_in_the_pulpit_flowers', cut: 0.4, at: 'nodes', colours: ['green'], pieces: PIECES, head: { form: 'pulpit' } },
  foliage: {
    kind: 'herb', leafSize: 0.145, stalkLong: 0.33, twoLeaves: 0.5, bloomShare: 0.75, headSize: 1, striped: 0.3, berrySet: 0.85,
    herb: {
      cells: CELLS, each: 0, nodes: { count: 1, from: 1, to: 1 }, pictures: 'end', rows: [9, 5, 4], broad: [0.05, 0.06], beneath: 0, // (few leaves and large ones: finer sheets)
      ground: {
        count: 1, spread: 0.004, pictures: 'end', leaflets: LEAFLETS, long: 0.145, wide: 1, vary: 0.16,
        stalk: 0.33, stalkThick: 0.0029, stalkCell: 'stalk', stalkLean: 11, stalkBend: 16, lean: 88, arch: 56, // (level where they leave the stalk, their tips hanging)
        fold: 13, bulge: 0.35, wave: 0.12, waves: 2.6, twist: 10, bow: 8, roll: 9,
      },
    },
    blade: { fold: 14, curl: 34, rows: 3 }, clusterSize: 0.2,
    alphaTest: 0.42, tint: 0xffffff, flutterScale: 0, underside: 0.55, vary: 0.1,
    transmit: [0.799, 0.753, 0.227], // the light through a leaf where it is brightest, the yellow one of September, over 0.7 (scripts/texture/broad_leaves.py)
  },
  params: {
    trunks: 6, crownFill: true, plantVary: { size: 0.22, stems: 0.35, girth: 0.1, splay: 0.4 }, stemVary: 0.2, stemAge: 1,
    rootCrownRadius: 0.36, trunkSplayDeg: 7, firstForkHeight: 0.23, armLength: 0.05, forkGenerations: 1, branchiness: 0,
    trunkRadius: 0.0034, segRadiusKeep: 0.82, trunkFlare: 0.3, trunkUndulation: 0.15, minRadius: 0.002,
    gnarliness: 5, armBend: 5, curlUp: 0.3, continuationKink: 2, branchRepel: 0, trunkSegRes: 6, segCurveRes: 3, radialSegs: 7,
    barkAtlas: { regionU: 1, tilesAround: 1, tileAspect: 2 }, tileWorldSize: 0.05, windWeightScale: 0.35,
  },
};
