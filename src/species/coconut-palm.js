// Coconut palm (Cocos nucifera): the leaning palm of the tropical shore. One trunk as thick as a thigh from foot to crown, swollen where it stands in its own mat of roots, pale grey and ringed all the way by the crescent scars of its
// leaves; on it some thirty leaves of five metres, whose hundred leaflets a side bend sharply away from the arching midrib and hang from it like a curtain; and in their axils, one bunch to a leaf, the nuts of a whole year: buttons on
// orange branches under the youngest leaves, heads as large as a man's under the oldest.
//
// The trunk is dichotomous.js without forks, with a girth and a foot of its own (core/palm-trunk.js); the leaves are frond-builder.js with leaflets that are bodies (core/palm-leaves.js); the nuts core/palm-fruit.js. The bark is a scan of a palm
// (scripts/texture/recipes/coconut_palm_bark.json), the leaflets and every other skin come from photographs.
//
// Its sizes: trunk 10-25 m high, 25-30 cm thick, leaf scars every 4-8 cm; leaves 4-6 m, their bare stalk a fifth of it; 90-120 leaflets a side, 60-100 cm long, 4-5 cm wide; a leaf and a bunch about every month; nuts 20-30 cm long.

const BARK = { // scripts/texture/palm_bark.py: the trunk, and beside it the skins of everything else
  trunk: [0.0, 0.24219, 0.66667, 1.0], tall: 1.44, foot: [0.0, 0.0, 0.66667, 0.24219], footTall: 0.46,
  rib: [0.67546, 0.00073, 0.736, 0.99927],
  rib_dead: [0.75358, 0.00073, 0.81413, 0.99927],
  branch: [0.83171, 0.51245, 0.861, 0.99927],
  dry: [0.83171, 0.00073, 0.861, 0.49927],
  axis: [0.87858, 0.68823, 0.91829, 0.99927],
  spathe: [0.87858, 0.34644, 0.91829, 0.67505],
  root: [0.87858, 0.00073, 0.91829, 0.33325],
  fibre: [0.93587, 0.79565, 0.99121, 0.99927],
  green: [0.93587, 0.6394, 0.99121, 0.78247],
  yellow: [0.93587, 0.48315, 0.99121, 0.62622],
  orange: [0.93587, 0.3269, 0.99121, 0.46997],
  brown: [0.93587, 0.17065, 0.99121, 0.31372],
  cap: [0.93587, 0.00073, 0.99121, 0.15747],
};
const LEAFLETS = { // scripts/texture/palm_leaflets.py: a leaflet to a column
  young: [[0.00537, 0.00049, 0.05518, 0.99951], [0.06592, 0.00049, 0.11572, 0.99951], [0.12646, 0.00049, 0.17627, 0.99951], [0.18701, 0.00049, 0.23682, 0.99951]],
  live: [[0.25244, 0.00049, 0.30225, 0.99951], [0.31299, 0.00049, 0.36279, 0.99951], [0.37354, 0.00049, 0.42334, 0.99951], [0.43408, 0.00049, 0.48389, 0.99951]],
  old: [[0.49951, 0.00049, 0.54932, 0.99951], [0.56006, 0.00049, 0.60986, 0.99951], [0.62061, 0.00049, 0.67041, 0.99951]],
  dead: [[0.68604, 0.00049, 0.73584, 0.99951], [0.74658, 0.00049, 0.79639, 0.99951], [0.80713, 0.00049, 0.85693, 0.99951]],
};
const NUT_COLOURS = { green: [BARK.green], yellow: [BARK.yellow, BARK.yellow, BARK.green], orange: [BARK.orange] }, BUNCHES = 9;

export const coconutPalm = {
  name: 'Coconut Palm',
  latin: 'Cocos nucifera',
  bark: 'coconut_palm_albedo.png',
  leaf: 'coconut_palm_leaflets_albedo.png',
  biome: 'temperate',
  fallenLimbs: false,
  foliageType: 'fronds',
  impostorSupersample: 2,
  tileWorldSize: 0.95,
  plantSink: 0.05,
  barkLayers: false, // (its bark's picture has the skins of nuts and stalks in it: no bark-layers.js, which reads the tile at other places)
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.0, billboard: 9 },
  controls: [
    { key: 'trunkHeight', name: 'Height (m)', min: 2, max: 26, step: 0.5, get: (s) => s.params.trunkHeight, set: (s, v) => { s.params.trunkHeight = v; } },
    { key: 'lean', name: 'Lean (°)', min: 0, max: 45, step: 1, get: (s) => s.params.lean, set: (s, v) => { s.params.lean = v; } },
    { key: 'frondCount', name: 'Leaves', min: 8, max: 40, step: 1, get: (s) => s.foliage.frondCount, set: (s, v) => { if (s.foliage) s.foliage.frondCount = Math.round(v); } },
    { key: 'frondLength', name: 'Leaf length (m)', min: 2, max: 6.5, step: 0.1, get: (s) => s.foliage.frondLength, set: (s, v) => { if (s.foliage) s.foliage.frondLength = v; } },
    { key: 'droop', name: 'Droop', min: 0, max: 1.6, step: 0.05, get: (s) => s.foliage.droop, set: (s, v) => { if (s.foliage) s.foliage.droop = v; } },
    { key: 'curtain', name: 'Hanging leaflets', min: 0, max: 1.15, step: 0.05, get: (s) => s.foliage.blades.hang[2][1] / 0.95, set: (s, v) => { if (s.foliage) s.foliage.blades = { ...s.foliage.blades, hang: [[0, 0.35 * v], [0.35, 0.75 * v], [1, 0.95 * v]] }; } },
    { key: 'deadLeaves', name: 'Dead leaves', min: 0, max: 14, step: 1, get: (s) => s.foliage.deadCount, set: (s, v) => { if (s.foliage) s.foliage.deadCount = Math.round(v); } },
    { key: 'bunches', name: 'Bunches of nuts', min: 0, max: 14, step: 1, get: (s) => s.foliage.nuts.bunches, set: (s, v) => { if (s.foliage) s.foliage.nuts = { ...s.foliage.nuts, bunches: Math.round(v) }; } },
    { key: 'nutColour', name: 'Colour of the nuts', dropdown: { Green: 0, Yellow: 1, Orange: 2 }, get: (s) => ['green', 'yellow', 'orange'].findIndex((k) => s.foliage.nuts.skins.young === NUT_COLOURS[k]), set: (s, v) => { if (s.foliage) s.foliage.nuts = { ...s.foliage.nuts, skins: { ...s.foliage.nuts.skins, young: NUT_COLOURS[['green', 'yellow', 'orange'][Number(v)]] } }; } },
  ],
  advancedControls: [
    { key: 'heightVar', name: 'Height variation / seed', min: 0, max: 0.4, step: 0.01, get: (s) => s.params.heightVar, set: (s, v) => { s.params.heightVar = v; } },
    { key: 'trunkThickness', name: 'Trunk thickness', min: 0.6, max: 1.6, step: 0.05, get: () => 1, set: (s, v) => { s.params.trunkRadius *= v; } },
    { key: 'foot', name: 'Swollen foot', min: 0, max: 1.6, step: 0.05, get: (s) => (s.params.trunk.foot[0][1] - 1) / 0.8, set: (s, v) => { s.params.trunk = { ...s.params.trunk, foot: [[0, 1 + 0.8 * v], [0.15, 1 + 0.62 * v], [0.45, 1 + 0.27 * v], [1, 1 + 0.06 * v], [1.6, 1]] }; } },
    { key: 'roots', name: 'Roots above ground', min: 0, max: 400, step: 10, get: (s) => s.params.trunk.roots.many, set: (s, v) => { s.params.trunk = { ...s.params.trunk, roots: { ...s.params.trunk.roots, many: Math.round(v) } }; } },
    { key: 'curlUp', name: 'Lean recovery (curl-up)', min: 0, max: 0.3, step: 0.01, get: (s) => s.params.curlUp, set: (s, v) => { s.params.curlUp = v; } },
    { key: 'nutsPerBunch', name: 'Nuts on a bunch', min: 1, max: 20, step: 1, get: (s) => s.foliage.nuts.nuts[1], set: (s, v) => { if (s.foliage) s.foliage.nuts = { ...s.foliage.nuts, nuts: [Math.max(1, Math.round(v * 0.43)), Math.round(v)] }; } },
    { key: 'nutSize', name: 'Nut size (m)', min: 0.12, max: 0.34, step: 0.01, get: (s) => s.foliage.nuts.size[1], set: (s, v) => { if (s.foliage) s.foliage.nuts = { ...s.foliage.nuts, size: [s.foliage.nuts.size[0], v] }; } },
    { key: 'leafletLength', name: 'Leaflet length (m)', min: 0.4, max: 1.3, step: 0.05, get: (s) => s.foliage.blades.longest, set: (s, v) => { if (s.foliage) s.foliage.blades = { ...s.foliage.blades, longest: v }; } },
    { key: 'leafletWidth', name: 'Leaflet width (m)', min: 0.02, max: 0.08, step: 0.002, get: (s) => s.foliage.blades.wide, set: (s, v) => { if (s.foliage) s.foliage.blades = { ...s.foliage.blades, wide: v }; } },
    { key: 'elevMax', name: 'Lowest leaf base angle (°)', min: 60, max: 150, step: 1, get: (s) => s.foliage.elevMax, set: (s, v) => { if (s.foliage) s.foliage.elevMax = v; } },
  ],
  foliage: {
    mode: 'leaves', quads: 1, size: 0.2, flutterScale: 0, tint: 0xffffff,
    blade: { thickness: 0.7 },
    transmit: [0.449, 0.38, 0.087], // the light through a leaflet where it is brightest (scripts/texture/palm_leaflets.py)
    atlas: LEAFLETS,
    frondCount: 28, frondCountVar: 0.1, frondLength: 5.1, frondLengthVar: 0.08,
    crownDepth: 0.55, elevMin: 6, elevMax: 122, elevCurve: 0.85, elevJitter: 6, frondRoll: 14, twist: 32,
    droop: 1, droopMin: 30, droopMax: 86, droopCurve: 0.7, droopPow: 1.5,
    petioleFrac: 0.2,
    midrib: { foot: 0.12, footLong: 0.55, stalk: 0.036, tip: 0.004, flat: 0.55, hollow: 0.55 },
    blades: {
      perSide: 96, from: 0.19, longest: 1.0, long: [[0, 0.55], [0.12, 0.85], [0.4, 1], [0.75, 0.72], [1, 0.32]], wide: 0.046, slim: 0.6, angle: [[0, 66], [0.5, 54], [1, 26]], lift: [[0, 14], [1, 6]],
      hang: [[0, 0.35], [0.35, 0.75], [1, 0.95]], bow: 0.6, fold: -22, unlike: 0.12, broken: 0.08, oldShare: 0.3, shape: [[0, 0.4], [0.16, 0.95], [0.5, 0.9], [1, 0]],
    },
    deadCount: 2, skirtDepth: 0.3, deadHang: [138, 158],
    trunkTopWind: 0.3,
    rachisUV: BARK.rib, deadRachisUV: BARK.rib_dead,
    heart: { girth: [[0, 1.02], [0.18, 1.28], [0.5, 1.05], [0.8, 0.5], [1, 0.12]], low: 0.16, high: 0.95, rect: BARK.fibre, flaps: 13, flapLong: [0.4, 0.95], flapWide: 0.07, flapRects: [BARK.spathe, BARK.fibre, BARK.spathe] },
    nuts: { bunches: BUNCHES, nuts: [6, 14], size: [0.05, 0.25], edges: 0.085, skins: { young: NUT_COLOURS.green, ripe: [BARK.brown, BARK.brown, BARK.yellow], cap: BARK.cap, axis: BARK.axis, stalk: BARK.branch, dry: BARK.dry } },
  },
  params: {
    trunkHeight: 12, heightVar: 0.22,
    lean: 20, curlUp: 0.1, trunkUndulation: 0.35, gnarliness: 3, armBend: 0, continuationKink: 2.5,
    segmentLength: 1.4, trunkRadius: 0.138, trunkFlare: 0, segRadiusKeep: 1, contRadiusKeep: 1, trunkUneven: 0.03,
    trunk: { girth: [[0, 1.08], [0.4, 1], [1, 0.92]], foot: [[0, 1.8], [0.15, 1.62], [0.45, 1.27], [1, 1.06], [1.6, 1]], region: BARK.trunk, tall: BARK.tall, base: { region: BARK.foot, tall: BARK.footTall }, roots: { many: 150, long: [0.1, 0.34], thick: [0.004, 0.0085], high: 0.3, rect: BARK.root } },
    radialSegs: 12, trunkSegRes: 6, segCurveRes: 3, branchRepel: 0, tileWorldSize: 0.95,
  },
};
