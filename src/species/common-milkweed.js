// Common milkweed (Asclepias syriaca): the monarch's plant, at every wood edge and in every unmown meadow of eastern North America.
import { varietyControls } from './shrub-controls.js';

const CELLS = {
  broad: { uv: [0.00293, 0.00781, 0.25928, 0.99414], mid: 0.515, foot: 0.05, long: 190, wide: 0.5515, under: 'broadUnder',
    left: [0, 0.14, 0.192, 0.235, 0.256, 0.268, 0.277, 0.28, 0.281, 0.281, 0.281, 0.275, 0.266, 0.258, 0.254, 0.246, 0.235, 0.223, 0.211, 0.2, 0.183, 0.164, 0.147, 0.116, 0.058],
    right: [0.107, 0.188, 0.219, 0.239, 0.252, 0.259, 0.263, 0.264, 0.264, 0.262, 0.253, 0.238, 0.221, 0.215, 0.209, 0.202, 0.195, 0.19, 0.181, 0.172, 0.17, 0.162, 0.141, 0.119, 0.065] },
  pointed: { uv: [0.26221, 0.08594, 0.55713, 0.99414], mid: 0.4995, foot: 0.05, long: 130, wide: 0.6891, under: 'pointedUnder',
    left: [0, 0.016, 0.202, 0.275, 0.307, 0.327, 0.339, 0.342, 0.342, 0.337, 0.326, 0.315, 0.3, 0.289, 0.278, 0.269, 0.254, 0.238, 0.216, 0.19, 0.162, 0.136, 0.106, 0.068, 0.018],
    right: [0, 0.015, 0.202, 0.274, 0.306, 0.327, 0.338, 0.341, 0.341, 0.338, 0.326, 0.315, 0.299, 0.289, 0.278, 0.268, 0.255, 0.238, 0.217, 0.19, 0.162, 0.136, 0.105, 0.068, 0.017] },
  october: { uv: [0.56006, 0.00781, 0.8335, 0.99414], mid: 0.499, foot: 0.05, long: 175, wide: 0.5883,
    left: [0, 0.099, 0.147, 0.223, 0.225, 0.284, 0.29, 0.29, 0.263, 0.261, 0.272, 0.274, 0.273, 0.26, 0.236, 0.219, 0.2, 0.189, 0.172, 0.161, 0.15, 0.134, 0.109, 0.075, 0.027],
    right: [0, 0.132, 0.197, 0.269, 0.283, 0.29, 0.292, 0.29, 0.28, 0.279, 0.278, 0.267, 0.251, 0.207, 0.192, 0.197, 0.196, 0.191, 0.184, 0.175, 0.157, 0.13, 0.09, 0.042, 0.007] },
  broadUnder: { uv: [0.83643, 0.49609, 0.96582, 0.99414], mid: 0.515, foot: 0.05, long: 190, wide: 0.5513,
    left: [0, 0.14, 0.19, 0.234, 0.255, 0.269, 0.278, 0.28, 0.282, 0.282, 0.28, 0.276, 0.267, 0.259, 0.255, 0.246, 0.236, 0.224, 0.211, 0.201, 0.184, 0.163, 0.147, 0.115, 0.059],
    right: [0.111, 0.188, 0.22, 0.238, 0.253, 0.259, 0.263, 0.265, 0.265, 0.263, 0.253, 0.238, 0.222, 0.215, 0.209, 0.203, 0.195, 0.19, 0.18, 0.172, 0.17, 0.163, 0.143, 0.12, 0.066] },
  pointedUnder: { uv: [0.83643, 0.06055, 0.97607, 0.49023], mid: 0.4995, foot: 0.05, long: 130, wide: 0.6897,
    left: [0, 0.017, 0.202, 0.275, 0.306, 0.328, 0.34, 0.342, 0.342, 0.337, 0.328, 0.316, 0.301, 0.289, 0.279, 0.27, 0.255, 0.238, 0.217, 0.19, 0.164, 0.135, 0.106, 0.067, 0.017],
    right: [0, 0.015, 0.203, 0.275, 0.307, 0.328, 0.34, 0.343, 0.343, 0.338, 0.326, 0.314, 0.299, 0.29, 0.278, 0.268, 0.256, 0.239, 0.217, 0.191, 0.162, 0.135, 0.104, 0.068, 0.017] },
};

// The pieces of its balls and pods (recipes/common_milkweed_flowers.json, printed by scripts/texture/flower_pieces.py): where each is in the picture, how large its card is (mm), where that is folded,
// where the piece's foot stands on it, how long and how wide the piece itself is; on the flowers' crowns the tips of the five hoods and the middle.
const q = (uv, mm, mid, foot, long, wide, marks) => ({ uv, mm, mid, foot, long, wide, marks });
const PIECES = {
  face: {
    rose: [q([0.54883, 0.31543, 0.73633, 0.49707], [14.241, 13.788], [0.6491, 0.586], 2.505, 10.2, 9.489, [[0.68014, 0.48179], [0.7274, 0.42798], [0.68014, 0.34976], [0.60531, 0.37517], [0.60497, 0.45422], [0.66644, 0.40993]])],
    mauve: [q([0.35156, 0.27539, 0.53711, 0.45605], [14.109, 13.68], [0.453, 0.5759], 3.08, 9.8, 10.605, [[0.43517, 0.44471], [0.50456, 0.39444], [0.47653, 0.32277], [0.41054, 0.31788], [0.36673, 0.3854], [0.43662, 0.37162]])],
    pale: [q([0.74219, 0.14062, 0.92773, 0.32129], [14.109, 13.68], [0.453, 0.5759], 3.08, 9.8, 10.605, [[0.82579, 0.30995], [0.89518, 0.25968], [0.86715, 0.18801], [0.80116, 0.18311], [0.75736, 0.25063], [0.82725, 0.23685]])],
    past: [q([0.1582, 0.27441, 0.3457, 0.45605], [14.241, 13.788], [0.6491, 0.586], 2.505, 10.2, 9.489, [[0.28951, 0.44077], [0.33677, 0.38696], [0.28951, 0.30874], [0.21468, 0.33415], [0.21434, 0.4132], [0.27581, 0.36891]])],
  },
  petal: {
    rose: [q([0.00293, 0.03125, 0.07227, 0.15918], [6.47, 11.949], [0.4538, 0.4591], 1.945, 8.6, 5.089), q([0.14746, 0.14062, 0.22852, 0.26855], [7.537, 11.871], [0.4923, 0.3257], 1.187, 9.0, 4.85)],
    mauve: [q([0.48633, 0.01562, 0.55566, 0.14355], [6.47, 11.949], [0.4538, 0.4591], 1.945, 8.6, 5.089), q([0.00293, 0.16504, 0.06934, 0.29883], [6.145, 12.47], [0.5731, 0.6467], 2.735, 9.2, 3.856)],
    pale: [q([0.56152, 0.01562, 0.63086, 0.14355], [6.47, 11.949], [0.4538, 0.4591], 1.945, 8.6, 5.089), q([0.0752, 0.16504, 0.1416, 0.29883], [6.145, 12.47], [0.5731, 0.6467], 2.735, 9.2, 3.856)],
    past: [q([0.23438, 0.14062, 0.31543, 0.26855], [7.537, 11.871], [0.4923, 0.3257], 1.187, 9.0, 4.85)],
  },
  bud: {
    rose: [q([0.07812, 0.02246, 0.20703, 0.13477], [11, 9.6])],
    green: [q([0.21289, 0.02246, 0.3418, 0.13477], [11, 9.6])],
  },
  buds: {
    rose: [q([0.34766, 0.03613, 0.43457, 0.13477], [11.163, 12.61], [0.5372, 0.6845], 2.184, 9.4, 7.399)],
    green: [q([0.63672, 0.04395, 0.73633, 0.14355], [12.744, 12.757], [0.5113, 0.4819], 1.618, 9, 8.892)],
  },
  past: {
    all: [q([0.0332, 0.4541, 0.15234, 0.64746], [10.191, 16.476], [0.4665, 0.6962], 3.378, 10, 6.802), q([0.0332, 0.30469, 0.13965, 0.44824], [9.058, 12.25], [0.529, 0.6465], 1.927, 7.5, 5.812)],
  },
  stalk: {
    fresh: [q([0.78125, 0.7334, 0.7959, 0.99707], [1.7, 30])],
    green: [q([0.5166, 0.48145, 0.54297, 0.68066], [4.5, 34])],
    old: [q([0.80176, 0.7334, 0.81641, 0.99707], [1.7, 30])],
    dry: [q([0.00293, 0.45215, 0.02734, 0.64746], [5, 40])],
  },
  pod: {
    green: [q([0.30859, 0.66992, 0.45898, 0.99707], [46, 100])],
    ripe: [q([0.00293, 0.65332, 0.15332, 0.99707], [46, 105])],
    dry: [q([0.15918, 0.65332, 0.30273, 0.99707], [44, 105])],
    inner: [q([0.46484, 0.68652, 0.5498, 0.99707], [26, 95])],
  },
  silk: {
    all: [q([0.55566, 0.71094, 0.77539, 0.99707], [112.696, 146.379], [0.538, 0.6938], 23.555, 103, 78.13)],
  },
  ball: {
    rose: [q([0.78125, 0.52539, 0.9834, 0.72754], [88, 88])],
    mauve: [q([0.55566, 0.50293, 0.75781, 0.70508], [88, 88])],
    pale: [q([0.30859, 0.46191, 0.51074, 0.66406], [88, 88])],
    bud: [q([0.54297, 0.14941, 0.70312, 0.30957], [70, 70])],
    green: [q([0.35156, 0.14062, 0.48047, 0.26953], [56, 56])],
    past: [q([0.76367, 0.32715, 0.95605, 0.51953], [84, 84])],
  },
};

const dial = (key, name, min, max, step, get, set) => ({ key, name, min, max, step, get, set }), leafy = (key, name, min, max, step) => dial(key, name, min, max, step, (s) => s.foliage[key], (s, v) => { s.foliage[key] = v; });
const scaled = (stops, by) => (Array.isArray(stops) ? stops.map(([t, v]) => [t, v * by]) : stops * by);

const LEAVES = [{ cell: 'broad', to: 0.86 }, { cell: 'pointed', from: 0.5, share: [[0.5, 0.3], [0.9, 2]] }], JUNE = 1;
/** What the time of year makes of the patch; worked out when it is grown, after all dials are set, so that they hold for June and the year moves on from there. */
export function inSeason(s) {
  const f = s.foliage, h = { ...f.herb }, p = { ...s.params }, foliage = { ...f, herb: h }, dry = { ...p.barkAtlas, regionU: -p.barkAtlas.regionU };
  h.long = scaled(h.long, f.leafSize / 0.178);
  if (s.season === 0) { // May: shoots to the knee, their leaves still steep, the first green buds in some
    p.firstForkHeight *= 0.46; p.trunkRadius *= 0.82; h.nodes = { ...h.nodes, count: 8 }; h.long = scaled(h.long, 0.72); h.lean = scaled(h.lean, 0.72); h.arch = scaled(h.arch, 0.6); h.lost = 0; h.pictures = [{ cell: 'broad', to: 0.5 }, { cell: 'pointed', from: 0.2 }];
    Object.assign(foliage, { bloomShare: f.bloomShare * 0.45, bloomStage: 0.2, balls: 1 });
  } else if (s.season === 2) { // August: the lowest leaves gone or yellow, pods
    h.lost = [[0, 0.95], [0.16, 0.6], [0.36, 0.14], [0.6, 0]]; h.pictures = [{ cell: 'broad', to: 0.86, share: [[0, 0.5], [0.4, 3]] }, { cell: 'october', to: 0.5, share: [[0, 1], [0.5, 0.1]] }, { cell: 'pointed', from: 0.5, share: [[0.5, 0.5], [0.9, 6]] }]; foliage.pods = { state: 'green', share: f.podShare, grown: 0.88 };
  } else if (s.season === 3) { // October: what is left of the leaves is yellow, the first pods open
    h.lost = [[0, 1], [0.25, 0.95], [0.5, 0.72], [0.9, 0.5]]; h.pictures = [{ cell: 'october', share: 4 }, { cell: 'broad', to: 0.9 }]; h.lean = scaled(h.lean, 1.25); h.arch = scaled(h.arch, 1.5); p.barkAtlas = dry; foliage.pods = { state: 'silk', share: f.podShare, grown: 1 };
  } else if (s.season === 4) { h.lost = 1; p.barkAtlas = dry; p.trunks = Math.max(1, Math.round(p.trunks * 0.75)); p.trunkSplayDeg *= 1.6; foliage.pods = { state: 'dry', share: f.podShare, grown: 1 }; }
  return { ...s, foliage, params: p, resolve: null };
}

export const commonMilkweed = {
  name: 'Common Milkweed',
  latin: 'Asclepias syriaca',
  category: 'shrub',
  bark: 'common_milkweed_stem_albedo.png', // its green skin and its dry one side by side (scripts/texture/stem_skin.py)
  leaf: 'common_milkweed_leaves_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.05,
  plantSink: 0.01,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  season: JUNE,
  resolve: inSeason,
  controls: [
    { key: 'season', name: 'Season', dropdown: { 'May: shoots': 0, 'June: in flower': 1, 'August: green pods': 2, 'October: silk': 3, 'Winter: dry stems': 4 }, get: (s) => s.season, set: (s, v) => { s.season = Number(v); } },
    dial('stems', 'Stems in the patch', 1, 40, 1, (s) => s.params.trunks, (s, v) => { s.params.trunks = Math.round(v); }),
    dial('patch', 'How wide the patch is (m)', 0.05, 1.6, 0.05, (s) => s.params.rootCrownRadius, (s, v) => { s.params.rootCrownRadius = v; }),
    dial('height', 'Height of the stems (m)', 0.5, 1.9, 0.05, (s) => s.params.firstForkHeight, (s, v) => { s.params.firstForkHeight = v; }),
    dial('pairs', 'Pairs of leaves on a stem', 6, 18, 1, (s) => s.foliage.herb.nodes.count, (s, v) => { s.foliage.herb = { ...s.foliage.herb, nodes: { ...s.foliage.herb.nodes, count: Math.round(v) } }; }),
    leafy('leafSize', 'Length of the largest leaves (m)', 0.1, 0.28, 0.005),
    leafy('bloomShare', 'Stems in flower', 0, 1, 0.05), leafy('balls', 'Balls on a stem', 1, 6, 1),
    leafy('bloomStage', 'In June: bud, flower, over', 0, 1, 0.05),
    { key: 'colour', name: 'Colour', dropdown: { 'Dusty pink': 0, Rose: 1, 'Nearly white': 2 }, get: (s) => s.foliage.colour, set: (s, v) => { s.foliage.colour = Number(v); } },
    leafy('bloomCount', 'Flowers in a ball', 0.4, 2, 0.05), leafy('headSize', 'Size of the flowers', 0.6, 1.5, 0.05), leafy('podShare', 'Balls that set pods', 0, 1, 0.05),
  ],
  advancedControls: varietyControls(),
  bloomStalks: {
    map: 'common_milkweed_flowers', cut: 0.45, at: 'nodes', colours: ['mauve', 'rose', 'pale'], pieces: PIECES,
    head: { count: 56, radius: 0.033, balls: 3 },
  },
  foliage: {
    kind: 'herb', leafSize: 0.178, bloomShare: 0.7, bloomStage: 0.45, balls: 3, bloomCount: 1, headSize: 1, podShare: 0.55, colour: 0, colourMix: 0,
    herb: {
      cells: CELLS,
      nodes: { from: 0.12, to: 0.995, count: 13, gather: 0.35, stray: 0.18 }, each: 2, turn: 90,
      pictures: LEAVES,
      long: [[0, 0.075], [0.14, 0.125], [0.36, 0.172], [0.66, 0.178], [0.84, 0.135], [0.94, 0.085], [1, 0.036]],
      wide: [[0, 1], [0.5, 0.96], [0.8, 0.86], [1, 0.62]],
      lean: [[0, 94], [0.22, 76], [0.5, 57], [0.8, 38], [1, 12]],
      arch: [[0, 46], [0.35, 47], [0.65, 36], [0.88, 15], [1, 4]],
      fold: [[0, 8], [0.5, 14], [0.85, 24], [1, 44]],
      wave: [[0, 0.07], [0.4, 0.14], [0.8, 0.14], [1, 0.05]], waves: 1.6, twist: 14, bow: 9, roll: 10, stalk: [[0, 0.007], [0.4, 0.012], [1, 0.004]], stalkThick: 0.002,
      lost: [[0, 0.4], [0.12, 0.1], [0.25, 0]], vary: 0.12, thin: 0.22, tone: [[0, -0.08], [0.6, -0.02], [1, 0.14]], // (the young ones above are lighter)
    },
    blade: { fold: 14, curl: 40, rows: 3 }, clusterSize: 0.2,
    alphaTest: 0.42, tint: 0xffffff, flutterScale: 0, underside: 0.5, vary: 0.2,
    transmit: [0.732, 0.581, 0.171], // the light through a leaf where it is brightest, the yellow one of October, over 0.7 (scripts/texture/broad_leaves.py)
  },
  params: {
    trunks: 14, crownFill: true, plantVary: { size: 0.14, stems: 0.2, girth: 0.1, splay: 0.3 }, stemVary: 0.2, stemAge: 1,
    rootCrownRadius: 0.46, trunkSplayDeg: 8, firstForkHeight: 1.2, armLength: 0.1, forkGenerations: 1, branchiness: 0,
    trunkRadius: 0.0064, segRadiusKeep: 0.42, trunkFlare: 0.15, trunkUndulation: 0.25, minRadius: 0.0022,
    gnarliness: 5, armBend: 5, curlUp: 0.25, continuationKink: 2, branchRepel: 0, trunkSegRes: 10, segCurveRes: 4, radialSegs: 8,
    barkAtlas: { regionU: 0.5, tilesAround: 1, tileAspect: 2 }, // (the picture's left half; below 0 its right one, the dry skin)
    tileWorldSize: 0.05, windWeightScale: 0.8,
  },
};
