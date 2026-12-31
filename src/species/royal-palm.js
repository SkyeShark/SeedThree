// Cuban royal palm (Roystonea regia): the palm of avenues. A column as smooth and pale as poured concrete, faintly ringed, swollen somewhere below its middle; on it, where bark ends all at once, a green and glossy shaft as tall as a man, rolled
// from the sheaths of its leaves; and out of the shaft some sixteen leaves, plumes rather than feathers, because their leaflets stand off the midrib on all sides. Under the shaft, on the bare trunk, the much branched flower stalks stand
// out: cream in bloom, beaded with green and then dark fruit no larger than a pea, straw at last.
//
// The trunk is dichotomous.js without forks, with a girth of its own and the shaft (core/palm-trunk.js); the leaves are frond-builder.js with leaflets that are bodies (core/palm-leaves.js); the flower stalks core/palm-fruit.js. The bark is a
// scan (scripts/texture/recipes/royal_palm_bark.json), every other skin comes from photographs.
//
// Its sizes: 15-25 m high, the trunk 40-60 cm thick, its rings 10-20 cm apart; shaft 1.5-2 m; 15-20 leaves of 3-4.5 m; leaflets in several planes, up to a metre long, 3-4 cm wide; fruit 1 cm.

const BARK = { // scripts/texture/palm_bark.py: the trunk, and beside it the skins of everything else
  trunk: [0.0, 0.0, 0.66667, 1.0], tall: 0.84, rings: {at: [0, 0.0869, 0.28571, 0.47857, 0.66548, 0.84048, 1], lip: [0.004, 0.004, 0.004, 0.004, 0.004, 0.004, 0.004]},
  shaft: [0.67546, 0.00146, 0.75684, 0.99854],
  rib: [0.77441, 0.00146, 0.85579, 0.99854],
  rib_dead: [0.86296, 0.51318, 0.91309, 0.99854],
  stalk: [0.86296, 0.31787, 0.91309, 0.48682],
  bloom: [0.86296, 0.16162, 0.91309, 0.2915],
  dry: [0.86296, 0.00146, 0.91309, 0.13525],
  green: [0.93066, 0.91357, 0.98079, 0.99854],
  dark: [0.93066, 0.80225, 0.98079, 0.88721],
  mass_dark: [0.93066, 0.59131, 0.99121, 0.77588],
  mass_green: [0.93066, 0.38037, 0.99121, 0.56494],
};
const LEAFLETS = { // scripts/texture/palm_leaflets.py: a leaflet to a column
  live: [[0.00879, 0.00049, 0.08496, 0.99951], [0.10254, 0.00049, 0.17871, 0.99951], [0.19629, 0.00049, 0.27246, 0.99951], [0.29004, 0.00049, 0.36621, 0.99951], [0.38379, 0.00049, 0.45996, 0.99951]],
  old: [[0.48535, 0.00049, 0.56152, 0.99951], [0.5791, 0.00049, 0.65527, 0.99951]],
  dead: [[0.68066, 0.00049, 0.75684, 0.99951], [0.77441, 0.00049, 0.85059, 0.99951]],
};

export const royalPalm = {
  name: 'Cuban Royal Palm',
  latin: 'Roystonea regia',
  bark: 'royal_palm_albedo.png',
  leaf: 'royal_palm_leaflets_albedo.png',
  biome: 'temperate',
  fallenLimbs: false,
  foliageType: 'fronds',
  impostorSupersample: 2,
  tileWorldSize: 0.78,
  plantSink: 0.05,
  barkLayers: false, // (its bark's picture has the skins of shaft and stalks in it: no bark-layers.js, which reads the tile at other places)
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.0, billboard: 9 },
  controls: [
    { key: 'trunkHeight', name: 'Height (m)', min: 3, max: 28, step: 0.5, get: (s) => s.params.trunkHeight, set: (s, v) => { s.params.trunkHeight = v; } },
    { key: 'bulge', name: 'Swollen middle', min: 0, max: 1.5, step: 0.05, get: (s) => (s.params.trunk.girth[2][1] - 1) / 0.22, set: (s, v) => { s.params.trunk = { ...s.params.trunk, girth: [[0, 1.08], [0.14, 1 - 0.05 * v], [0.48, 1 + 0.22 * v], [0.86, 0.94], [1, 0.8]] }; } },
    { key: 'shaft', name: 'Green shaft (m)', min: 0.8, max: 2.4, step: 0.1, get: (s) => s.params.trunk.shaft.long, set: (s, v) => { s.params.trunk = { ...s.params.trunk, shaft: { ...s.params.trunk.shaft, long: v } }; s.foliage.brooms = { ...s.foliage.brooms, below: [v + 0.02, v + 0.14] }; } },
    { key: 'frondCount', name: 'Leaves', min: 6, max: 24, step: 1, get: (s) => s.foliage.frondCount, set: (s, v) => { if (s.foliage) s.foliage.frondCount = Math.round(v); } },
    { key: 'frondLength', name: 'Leaf length (m)', min: 2, max: 5.5, step: 0.1, get: (s) => s.foliage.frondLength, set: (s, v) => { if (s.foliage) s.foliage.frondLength = v; } },
    { key: 'droop', name: 'Droop', min: 0, max: 1.6, step: 0.05, get: (s) => s.foliage.droop, set: (s, v) => { if (s.foliage) s.foliage.droop = v; } },
    { key: 'plume', name: 'Plume', min: 0, max: 1.6, step: 0.05, get: (s) => s.foliage.blades.planes / 38, set: (s, v) => { if (s.foliage) s.foliage.blades = { ...s.foliage.blades, planes: 38 * v }; } },
    { key: 'flowers', name: 'Flower and fruit stalks', min: 0, max: 8, step: 1, get: (s) => s.foliage.brooms.bunches, set: (s, v) => { if (s.foliage) s.foliage.brooms = { ...s.foliage.brooms, bunches: Math.round(v) }; } },
  ],
  advancedControls: [
    { key: 'heightVar', name: 'Height variation / seed', min: 0, max: 0.4, step: 0.01, get: (s) => s.params.heightVar, set: (s, v) => { s.params.heightVar = v; } },
    { key: 'lean', name: 'Lean (°)', min: 0, max: 15, step: 1, get: (s) => s.params.lean, set: (s, v) => { s.params.lean = v; } },
    { key: 'trunkThickness', name: 'Trunk thickness', min: 0.6, max: 1.6, step: 0.05, get: () => 1, set: (s, v) => { s.params.trunkRadius *= v; } },
    { key: 'deadLeaves', name: 'Dead leaves', min: 0, max: 4, step: 1, get: (s) => s.foliage.deadCount, set: (s, v) => { if (s.foliage) s.foliage.deadCount = Math.round(v); } },
    { key: 'leafletLength', name: 'Leaflet length (m)', min: 0.4, max: 1.1, step: 0.05, get: (s) => s.foliage.blades.longest, set: (s, v) => { if (s.foliage) s.foliage.blades = { ...s.foliage.blades, longest: v }; } },
    { key: 'elevMax', name: 'Lowest leaf base angle (°)', min: 60, max: 150, step: 1, get: (s) => s.foliage.elevMax, set: (s, v) => { if (s.foliage) s.foliage.elevMax = v; } },
  ],
  foliage: {
    mode: 'leaves', quads: 1, size: 0.2, flutterScale: 0, tint: 0xffffff,
    blade: { thickness: 0.7 },
    transmit: [0.492, 0.458, 0.095], // the light through a leaflet where it is brightest (scripts/texture/palm_leaflets.py)
    atlas: LEAFLETS,
    frondCount: 16, frondCountVar: 0.1, frondLength: 4.3, frondLengthVar: 0.07,
    crownDepth: 0.16, elevMin: 5, elevMax: 122, elevCurve: 0.9, elevJitter: 5, frondRoll: 8, twist: 16,
    droop: 1, droopMin: 16, droopMax: 62, droopCurve: 0.7, droopPow: 1.5,
    petioleFrac: 0.1,
    midrib: { foot: 0.1, footLong: 0.3, stalk: 0.04, tip: 0.004, flat: 0.6, hollow: 0.5 },
    blades: {
      perSide: 135, from: 0.08, longest: 0.88, long: [[0, 0.5], [0.12, 0.85], [0.4, 1], [0.75, 0.75], [1, 0.32]], wide: 0.036, slim: 0.6, angle: [[0, 66], [0.5, 54], [1, 26]], lift: [[0, 6], [1, 4]], planes: 38,
      hang: [[0, 0.18], [0.5, 0.5], [1, 0.72]], bow: 0.9, fold: 16, unlike: 0.12, oldShare: 0.12, shape: [[0, 0.45], [0.25, 1], [0.62, 0.78], [1, 0]],
    },
    deadCount: 0, skirtDepth: 0.1,
    trunkTopWind: 0.2,
    rachisUV: BARK.rib, deadRachisUV: BARK.rib_dead,
    brooms: { bunches: 4, below: [1.62, 1.74], out: 1.5, stalk: [0.22, 0.34], thick: 0.03, up: 60, load: 86, early: 0.55, spine: 0.58, strands: 128, long: [0.16, 0.32], spread: 88, hang: 0.24, strandThick: 0.0026, fruits: 12, from: 0.3, size: [0.017, 0.016], bare: 0.08, core: 0.085,
      skins: { stalk: BARK.stalk, strand: BARK.bloom, fruit: [BARK.green] },
      stages: [{ skins: { strand: BARK.bloom }, fruits: 0, thick: 2.4, long: 1.35, hang: 0.45 }, { skins: { strand: BARK.stalk, fruit: [BARK.green], core: BARK.mass_green } }, { skins: { stalk: BARK.dry, strand: BARK.dry }, fruits: 0, long: 1.5, hang: 0.94 }, { skins: { strand: BARK.dry, fruit: [BARK.dark], core: BARK.mass_dark } }] },
  },
  params: {
    trunkHeight: 13, heightVar: 0.24,
    lean: 2, curlUp: 0.05, trunkUndulation: 0.06, gnarliness: 0.8, armBend: 0, continuationKink: 0.6,
    segmentLength: 1.4, trunkRadius: 0.235, trunkFlare: 0, segRadiusKeep: 1, contRadiusKeep: 1, trunkUneven: 0.015,
    trunk: { girth: [[0, 1.08], [0.14, 0.95], [0.48, 1.22], [0.86, 0.94], [1, 0.8]], foot: [[0, 1.32], [0.18, 1.2], [0.6, 1.03], [0.9, 1]], region: BARK.trunk, tall: BARK.tall, rings: BARK.rings, around: 2,
      shaft: { long: 1.6, girth: [[0, 1.02], [0.06, 1.16], [0.3, 1.1], [0.7, 0.84], [1, 0.66]], rect: BARK.shaft } },
    radialSegs: 12, trunkSegRes: 6, segCurveRes: 3, branchRepel: 0, tileWorldSize: 0.78,
  },
};
