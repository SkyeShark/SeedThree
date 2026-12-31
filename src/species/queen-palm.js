// Queen palm (Syagrus romanzoffiana): the soft one of the gardens. A slender grey trunk with the rings of its leaves a hand's breadth apart; under the crown a vase of old pale leaf feet, brown fibre between them; and fifteen long leaves that
// arch over and hang, their narrow leaflets, two hundred a side, standing off the midrib in all planes and each of them limp. Between them wooden boats as long as an arm, and under each a mop: cream in flower, orange with fruit.
//
// The trunk is dichotomous.js without forks, with a girth of its own (core/palm-trunk.js, the old feet as well); the leaves are frond-builder.js with leaflets that are bodies (core/palm-leaves.js); the fruit core/palm-fruit.js. The bark is a scan
// (scripts/texture/recipes/queen_palm_bark.json), every other skin comes from photographs.
//
// Its sizes: 8-15 m high, the trunk 25-40 cm thick, its rings 5-15 cm apart; leaves 3-5 m; 150-250 leaflets a side, up to a metre long, 2-3 cm wide; fruit 2-2.5 cm, a hundred and more on a bunch.

const BARK = { // scripts/texture/palm_bark.py: the trunk, and beside it the skins of everything else
  trunk: [0.0, 0.0, 0.66667, 1.0], tall: 0.77, rings: {at: [0, 0.08701, 0.28571, 0.47857, 0.66545, 0.84052, 1], lip: [0.005, 0.005, 0.005, 0.005, 0.005, 0.005, 0.005]},
  sheath: [0.67546, 0.00146, 0.74121, 0.99854],
  rib: [0.75879, 0.00146, 0.82454, 0.99854],
  rib_dead: [0.84212, 0.59131, 0.90788, 0.99854],
  fibre: [0.84212, 0.25928, 0.90788, 0.56494],
  spathe: [0.84212, 0.00146, 0.90788, 0.23291],
  bloom: [0.93066, 0.91357, 0.99121, 0.99854],
  strand: [0.93066, 0.80225, 0.99121, 0.88721],
  stalk: [0.93066, 0.65967, 0.99121, 0.77588],
  mass_ripe: [0.93066, 0.47998, 0.99121, 0.6333],
  mass_green: [0.93066, 0.30029, 0.99121, 0.45361],
  fruit1: [0.93066, 0.20068, 0.99121, 0.27393],
  fruit2: [0.93066, 0.10107, 0.99121, 0.17432],
  green: [0.93066, 0.00146, 0.99121, 0.07471],
};
const LEAFLETS = { // scripts/texture/palm_leaflets.py: a leaflet to a column
  live: [[0.00703, 0.00049, 0.07109, 0.99951], [0.08516, 0.00049, 0.14922, 0.99951], [0.16328, 0.00049, 0.22734, 0.99951], [0.24141, 0.00049, 0.30547, 0.99951], [0.31953, 0.00049, 0.38359, 0.99951], [0.39766, 0.00049, 0.46172, 0.99951], [0.47578, 0.00049, 0.53984, 0.99951]],
  old: [[0.56016, 0.00049, 0.62422, 0.99951], [0.63828, 0.00049, 0.70234, 0.99951]],
  dead: [[0.72266, 0.00049, 0.78672, 0.99951], [0.80078, 0.00049, 0.86484, 0.99951]],
};

export const queenPalm = {
  name: 'Queen Palm',
  latin: 'Syagrus romanzoffiana',
  bark: 'queen_palm_albedo.png',
  leaf: 'queen_palm_leaflets_albedo.png',
  biome: 'temperate',
  fallenLimbs: false,
  foliageType: 'fronds',
  impostorSupersample: 2,
  tileWorldSize: 0.58,
  plantSink: 0.05,
  barkLayers: false, // (its bark's picture has the skins of fruit and stalks in it: no bark-layers.js, which reads the tile at other places)
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.0, billboard: 9 },
  controls: [
    { key: 'trunkHeight', name: 'Height (m)', min: 2, max: 18, step: 0.5, get: (s) => s.params.trunkHeight, set: (s, v) => { s.params.trunkHeight = v; } },
    { key: 'lean', name: 'Lean (°)', min: 0, max: 20, step: 1, get: (s) => s.params.lean, set: (s, v) => { s.params.lean = v; } },
    { key: 'frondCount', name: 'Leaves', min: 6, max: 26, step: 1, get: (s) => s.foliage.frondCount, set: (s, v) => { if (s.foliage) s.foliage.frondCount = Math.round(v); } },
    { key: 'frondLength', name: 'Leaf length (m)', min: 2, max: 5.5, step: 0.1, get: (s) => s.foliage.frondLength, set: (s, v) => { if (s.foliage) s.foliage.frondLength = v; } },
    { key: 'droop', name: 'Droop', min: 0, max: 1.6, step: 0.05, get: (s) => s.foliage.droop, set: (s, v) => { if (s.foliage) s.foliage.droop = v; } },
    { key: 'plume', name: 'Plume', min: 0, max: 1.6, step: 0.05, get: (s) => s.foliage.blades.planes / 34, set: (s, v) => { if (s.foliage) s.foliage.blades = { ...s.foliage.blades, planes: 34 * v }; } },
    { key: 'oldFeet', name: 'Old leaf feet', min: 0, max: 30, step: 1, get: (s) => s.foliage.stubs.many, set: (s, v) => { if (s.foliage) s.foliage.stubs = { ...s.foliage.stubs, many: Math.round(v) }; } },
    { key: 'deadLeaves', name: 'Dead leaves', min: 0, max: 10, step: 1, get: (s) => s.foliage.deadCount, set: (s, v) => { if (s.foliage) s.foliage.deadCount = Math.round(v); } },
    { key: 'fruit', name: 'Bunches of fruit', min: 0, max: 7, step: 1, get: (s) => s.foliage.brooms.bunches, set: (s, v) => { if (s.foliage) s.foliage.brooms = { ...s.foliage.brooms, bunches: Math.round(v) }; } },
  ],
  advancedControls: [
    { key: 'heightVar', name: 'Height variation / seed', min: 0, max: 0.4, step: 0.01, get: (s) => s.params.heightVar, set: (s, v) => { s.params.heightVar = v; } },
    { key: 'trunkThickness', name: 'Trunk thickness', min: 0.6, max: 1.6, step: 0.05, get: () => 1, set: (s, v) => { s.params.trunkRadius *= v; } },
    { key: 'leafletLength', name: 'Leaflet length (m)', min: 0.4, max: 1.1, step: 0.05, get: (s) => s.foliage.blades.longest, set: (s, v) => { if (s.foliage) s.foliage.blades = { ...s.foliage.blades, longest: v }; } },
    { key: 'elevMax', name: 'Lowest leaf base angle (°)', min: 30, max: 110, step: 1, get: (s) => s.foliage.elevMax, set: (s, v) => { if (s.foliage) s.foliage.elevMax = v; } },
  ],
  foliage: {
    mode: 'leaves', quads: 1, size: 0.2, flutterScale: 0, tint: 0xffffff,
    blade: { thickness: 0.7 },
    transmit: [0.655, 0.42, 0.089], // the light through a leaflet where it is brightest (scripts/texture/palm_leaflets.py)
    atlas: LEAFLETS,
    frondCount: 15, frondCountVar: 0.12, frondLength: 4.3, frondLengthVar: 0.08,
    crownDepth: 0.85, elevMin: 3, elevMax: 60, elevCurve: 0.9, elevJitter: 5, frondRoll: 10, twist: 24,
    droop: 1, droopMin: 48, droopMax: 132, droopCurve: 0.7, droopPow: 1,
    petioleFrac: 0.16,
    midrib: { foot: 0.1, footLong: 1.0, stalk: 0.028, tip: 0.003, flat: 0.5, hollow: 0.6 },
    blades: {
      perSide: 226, from: 0.15, longest: 0.8, long: [[0, 0.5], [0.12, 0.85], [0.4, 1], [0.75, 0.78], [1, 0.35]], wide: 0.026, slim: 0.5, angle: [[0, 62], [0.5, 50], [1, 24]], lift: [[0, 6], [1, 4]], planes: 34, bunch: 4, tight: 0.55,
      hang: [[0, 0.42], [0.35, 0.84], [1, 0.95]], bow: 0.5, fold: 12, unlike: 0.16, oldShare: 0.08, shape: [[0, 0.5], [0.13, 0.95], [0.33, 1], [0.66, 0.8], [1, 0]],
      levels: { 0: { folded: false }, 1: { keep: 0.7, wider: 1.32 } },
    },
    deadCount: 1, skirtDepth: 0.3, deadHang: [148, 164],
    trunkTopWind: 0.25,
    rachisUV: BARK.rib, deadRachisUV: BARK.rib_dead,
    heart: { girth: [[0, 1.02], [0.2, 1.3], [0.5, 1.5], [0.8, 1], [1, 0.2]], low: 0.95, high: 0.7, rect: BARK.fibre, flaps: 5, flapLong: [0.3, 0.6], flapWide: 0.05, flapRects: [BARK.fibre, BARK.rib_dead] },
    stubs: { many: 18, from: 0.95, to: -0.15, girth: [[0, 1.02], [1, 1.35]], long: [0.5, 1.0], up: 66, wide: 0.1, high: 0.024, end: 0.42, cut: 0.2, uneven: 0.35, rect: BARK.sheath, cuts: [BARK.fibre, BARK.sheath] },
    brooms: { bunches: 3, ages: [0.62, 1], stalk: [0.42, 0.56], thick: 0.026, up: 54, load: 122, early: 0.45, spine: 0.64, strands: 130, long: [0.13, 0.3], spread: 82, hang: 0.3, strandThick: 0.0024, fruits: 9, from: 0.4, size: [0.029, 0.025], bare: 0.12, core: 0.12,
      spathe: { long: 1.05, wide: 0.085, rect: BARK.spathe }, skins: { stalk: BARK.stalk, strand: BARK.strand, fruit: [BARK.fruit1, BARK.fruit2, BARK.fruit1], core: BARK.mass_ripe },
      stages: [{ skins: { strand: BARK.bloom, fruit: [BARK.bloom] }, fruits: 0, thick: 1.9, long: 1.5, hang: 0.95 }, { skins: { fruit: [BARK.fruit1, BARK.fruit2, BARK.fruit1, BARK.green] } }, { skins: { fruit: [BARK.green], core: BARK.mass_green }, fruits: 0.85 }] },
  },
  params: {
    trunkHeight: 9, heightVar: 0.22,
    lean: 6, curlUp: 0.07, trunkUndulation: 0.15, gnarliness: 1.6, armBend: 0, continuationKink: 1.2,
    segmentLength: 1.4, trunkRadius: 0.17, trunkFlare: 0, segRadiusKeep: 1, contRadiusKeep: 1, trunkUneven: 0.025,
    trunk: { girth: [[0, 1.08], [0.5, 1], [1, 0.9]], foot: [[0, 1.32], [0.2, 1.16], [0.6, 1.02], [0.9, 1]], region: BARK.trunk, tall: BARK.tall, rings: BARK.rings, around: 2 },
    radialSegs: 12, trunkSegRes: 6, segCurveRes: 3, branchRepel: 0, tileWorldSize: 0.58,
  },
};
