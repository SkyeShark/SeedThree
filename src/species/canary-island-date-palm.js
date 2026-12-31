// Canary Island date palm (Phoenix canariensis): the heavy one. A trunk of two feet through and more, its whole length set with the wide low diamonds that its leaves have left; at its head a "pineapple" of cut leaf feet, thicker than the trunk;
// and on that a globe of a hundred and more stiff leaves, arching evenly to all sides, that lets no sky through. Orange stalks between them end in brooms of orange fruit.
//
// The trunk is dichotomous.js without forks, with a girth and a foot of its own and the pineapple (core/palm-trunk.js); the leaves are frond-builder.js with leaflets that are bodies (core/palm-leaves.js); the fruit core/palm-fruit.js. Bark,
// leaflets and all other skins come from photographs (scripts/texture/recipes/canary_palm_*.json).
//
// Its sizes: 8-15 m high, the trunk 60-90 cm thick; leaves 4-6 m, 100 to 200 at once; 80-100 leaflets a side on an old leaf, 30-50 cm long, 2-3 cm wide, stiff; fruit 2 cm.

const BARK = { // scripts/texture/palm_bark.py: the trunk, and beside it the skins of everything else
  trunk: [0.0, 0.0, 0.66667, 1.0], tall: 1.05,
  rib: [0.67546, 0.00146, 0.72559, 0.99854],
  rib_dead: [0.74316, 0.00146, 0.79329, 0.99854],
  stub: [0.81087, 0.7085, 0.861, 0.99854],
  cut1: [0.81087, 0.5874, 0.861, 0.68213],
  cut2: [0.81087, 0.46631, 0.861, 0.56104],
  cut3: [0.81087, 0.34521, 0.861, 0.43994],
  fibre: [0.81087, 0.00146, 0.861, 0.31885],
  stalk: [0.87858, 0.59131, 0.92871, 0.99854],
  strand: [0.87858, 0.35693, 0.92871, 0.56494],
  mass: [0.94108, 0.84521, 0.99121, 0.99854],
  fruit1: [0.87858, 0.23975, 0.92871, 0.33057],
  fruit2: [0.87858, 0.12256, 0.92871, 0.21338],
  fruit3: [0.87858, 0.00146, 0.92871, 0.09619],
};
const LEAFLETS = { // scripts/texture/palm_leaflets.py: a leaflet to a column
  live: [[0.00879, 0.00049, 0.08496, 0.99951], [0.10254, 0.00049, 0.17871, 0.99951], [0.19629, 0.00049, 0.27246, 0.99951], [0.29004, 0.00049, 0.36621, 0.99951], [0.38379, 0.00049, 0.45996, 0.99951], [0.47754, 0.00049, 0.55371, 0.99951]],
  old: [[0.5791, 0.00049, 0.65527, 0.99951], [0.67285, 0.00049, 0.74902, 0.99951]],
  dead: [[0.77441, 0.00049, 0.85059, 0.99951], [0.86816, 0.00049, 0.94434, 0.99951]],
};

export const canaryIslandDatePalm = {
  name: 'Canary Island Date Palm',
  latin: 'Phoenix canariensis',
  bark: 'canary_palm_albedo.png',
  leaf: 'canary_palm_leaflets_albedo.png',
  biome: 'temperate',
  fallenLimbs: false,
  foliageType: 'fronds',
  impostorSupersample: 2,
  tileWorldSize: 1.05,
  plantSink: 0.05,
  barkLayers: false, // (its bark's picture has the skins of fruit and stalks in it: no bark-layers.js, which reads the tile at other places)
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.0, billboard: 9 },
  controls: [
    { key: 'trunkHeight', name: 'Height (m)', min: 1, max: 18, step: 0.5, get: (s) => s.params.trunkHeight, set: (s, v) => { s.params.trunkHeight = v; } },
    { key: 'trunkThickness', name: 'Trunk thickness (m)', min: 0.4, max: 1.1, step: 0.02, get: (s) => s.params.trunkRadius * 2, set: (s, v) => { s.params.trunkRadius = v / 2; } },
    { key: 'frondCount', name: 'Leaves', min: 30, max: 180, step: 1, get: (s) => s.foliage.frondCount, set: (s, v) => { if (s.foliage) s.foliage.frondCount = Math.round(v); } },
    { key: 'frondLength', name: 'Leaf length (m)', min: 2, max: 6.5, step: 0.1, get: (s) => s.foliage.frondLength, set: (s, v) => { if (s.foliage) s.foliage.frondLength = v; } },
    { key: 'droop', name: 'Droop', min: 0, max: 1.6, step: 0.05, get: (s) => s.foliage.droop, set: (s, v) => { if (s.foliage) s.foliage.droop = v; } },
    { key: 'pineapple', name: 'Cut leaf feet', min: 0, max: 150, step: 5, get: (s) => s.foliage.stubs.many, set: (s, v) => { if (s.foliage) s.foliage.stubs = { ...s.foliage.stubs, many: Math.round(v) }; } },
    { key: 'deadLeaves', name: 'Dead leaves', min: 0, max: 40, step: 1, get: (s) => s.foliage.deadCount, set: (s, v) => { if (s.foliage) s.foliage.deadCount = Math.round(v); } },
    { key: 'fruit', name: 'Bunches of fruit', min: 0, max: 10, step: 1, get: (s) => s.foliage.brooms.bunches, set: (s, v) => { if (s.foliage) s.foliage.brooms = { ...s.foliage.brooms, bunches: Math.round(v) }; } },
  ],
  advancedControls: [
    { key: 'heightVar', name: 'Height variation / seed', min: 0, max: 0.4, step: 0.01, get: (s) => s.params.heightVar, set: (s, v) => { s.params.heightVar = v; } },
    { key: 'lean', name: 'Lean (°)', min: 0, max: 25, step: 1, get: (s) => s.params.lean, set: (s, v) => { s.params.lean = v; } },
    { key: 'strands', name: 'Strands in a bunch', min: 8, max: 140, step: 1, get: (s) => s.foliage.brooms.strands, set: (s, v) => { if (s.foliage) s.foliage.brooms = { ...s.foliage.brooms, strands: Math.round(v) }; } },
    { key: 'leafletLength', name: 'Leaflet length (m)', min: 0.2, max: 0.7, step: 0.01, get: (s) => s.foliage.blades.longest, set: (s, v) => { if (s.foliage) s.foliage.blades = { ...s.foliage.blades, longest: v }; } },
    { key: 'leafletsPerSide', name: 'Leaflets per side', min: 40, max: 130, step: 1, get: (s) => s.foliage.blades.perSide, set: (s, v) => { if (s.foliage) s.foliage.blades = { ...s.foliage.blades, perSide: Math.round(v) }; } },
    { key: 'elevMax', name: 'Lowest leaf base angle (°)', min: 60, max: 140, step: 1, get: (s) => s.foliage.elevMax, set: (s, v) => { if (s.foliage) s.foliage.elevMax = v; } },
  ],
  foliage: {
    mode: 'leaves', quads: 1, size: 0.2, flutterScale: 0, tint: 0xffffff,
    blade: { thickness: 0.7 },
    transmit: [0.27, 0.242, 0.048], // the light through a leaflet where it is brightest (scripts/texture/palm_leaflets.py)
    atlas: LEAFLETS,
    frondCount: 104, frondCountVar: 0.08, frondLength: 4.4, frondLengthVar: 0.07,
    crownDepth: 0.5, elevMin: 3, elevMax: 112, elevCurve: 0.82, elevJitter: 4, frondRoll: 8, twist: 14,
    droop: 1, droopMin: 16, droopMax: 80, droopCurve: 0.7, droopPow: 1.4,
    petioleFrac: 0.12,
    midrib: { foot: 0.1, footLong: 0.4, stalk: 0.028, tip: 0.004, flat: 0.55, hollow: 0.4 },
    blades: {
      perSide: 80, from: 0.12, longest: 0.46, long: [[0, 0.3], [0.12, 0.72], [0.4, 1], [0.8, 0.72], [1, 0.3]], wide: 0.038, slim: 0.6, angle: [[0, 58], [0.5, 46], [1, 20]], lift: [[0, 22], [1, 10]], planes: 9,
      hang: [[0, 0.03], [1, 0.22]], bow: 1.2, fold: 20, unlike: 0.1, oldShare: 0.1, shape: [[0, 0.55], [0.5, 1], [1, 0]],
      levels: { 0: { folded: false, ribSides: 4, ribRings: 8, ribPow: 1.12 }, 1: { keep: 0.8, wider: 1.4, through: 0.93, rows: [[0, 0], [0.35, 1], [1, 0]], ribSides: 3, ribRings: 5 }, 2: { keep: 0.34, wider: 3.3, through: 1.08, rows: [[0, 0], [0.35, 1], [1, 0]], ribSides: 3, ribRings: 4 } },
    },
    deadCount: 0, skirtDepth: 0.7,
    trunkTopWind: 0.15,
    rachisUV: BARK.rib, deadRachisUV: BARK.rib_dead,
    heart: { girth: [[0, 1], [0.2, 1.28], [0.55, 1.5], [0.8, 1.2], [1, 0.3]], low: 1.05, high: 0.6, rect: BARK.fibre },
    stubs: { many: 96, from: 1, to: 0.2, girth: [[0, 1.02], [0.22, 1.28], [0.6, 1.5], [1, 1.42]], long: [0.06, 0.18], up: 22, wide: 0.115, high: 0.045, cut: 0.9, rect: BARK.stub, cuts: [BARK.cut1, BARK.cut2, BARK.cut3] },
    brooms: { bunches: 6, ages: [0.12, 0.62], stalk: [0.7, 1.0], thick: 0.032, up: 46, load: 104, early: 0.8, spine: 0.42, strands: 65, long: [0.28, 0.5], spread: 52, hang: 0.8, fruits: 9, from: 0.3, size: [0.03, 0.022], faces: [6, 3, 3], core: 0.1, skins: { stalk: BARK.stalk, strand: BARK.strand, fruit: [BARK.fruit1, BARK.fruit2, BARK.fruit1, BARK.fruit3], core: BARK.mass } },
  },
  params: {
    trunkHeight: 8.5, heightVar: 0.24,
    lean: 4, curlUp: 0.05, trunkUndulation: 0.12, gnarliness: 1.5, armBend: 0, continuationKink: 1,
    segmentLength: 1.4, trunkRadius: 0.33, trunkFlare: 0, segRadiusKeep: 1, contRadiusKeep: 1, trunkUneven: 0.025,
    trunk: { girth: [[0, 1.05], [0.15, 1], [0.8, 0.98], [1, 1]], foot: [[0, 1.3], [0.2, 1.16], [0.7, 1]], region: BARK.trunk, tall: BARK.tall, around: 2 },
    radialSegs: 12, trunkSegRes: 6, segCurveRes: 3, branchRepel: 0, tileWorldSize: 1.05,
  },
};
