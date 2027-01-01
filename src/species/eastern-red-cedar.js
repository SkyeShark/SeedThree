// Eastern red cedar (Juniperus virginiana) — a juniper, the dark column of old fields, fence rows and wood edges from Maine to Texas, 6-14 m. Young it is a narrow, pointed cone,
// clothed to the ground, every branch end a plume that stands up; in its middle years a broad cone, single plumes out of its outline, bare and full of dead twigs within; very old a
// ragged dome as wide as it is high, on a fluted trunk that parts low, its green in separate cushions at the ends of a few heavy, winding limbs. The Age dial leads from the one to
// the other. Its bark hangs in long, thin, narrow strips, silver-grey, red-brown beneath. The foliage is fine four-sided twigs clothed in scales, prickly needles low down and in the
// shade: whole plumes at life size, dressed in sprays cut from photographs of real twigs (scripts/texture/recipes/eastern_red_cedar_*.json); in winter they turn bronze. Half of the
// trees bear berries by the thousand: cones, really, round and waxed, white-green in June, blue from September on.

import { filled } from '../core/fullness.js';
import { shootControls } from './broadleaf-controls.js';
import STRIPS from './eastern-red-cedar-strips.js';

// All pictures in one atlas (scripts/texture/hanging_shoots.py, recipes/eastern_red_cedar_shoots.json), everything at its real size: [u0, v0, u1, v1],
// width / length, metres, share of leaf. Two dense plumes, a loose one, and the narrow one of a leading shoot.
const SIZE = 0.47;
const at = ([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover });
const SUMMER = [
  [[0.0293, 0.66992, 0.2207, 0.99707], 0.5849, 0.477, 0.226], [[0.271, 0.66992, 0.47852, 0.99707], 0.6342, 0.467, 0.218],
  [[0.50293, 0.66992, 0.74707, 0.96387], 0.8304, 0.447, 0.207], [[0.76221, 0.66992, 0.89209, 0.99707], 0.3973, 0.436, 0.229],
].map(at);
const WINTER = [
  [[0.0293, 0.33691, 0.2207, 0.66406], 0.5849, 0.477, 0.226], [[0.271, 0.33691, 0.47852, 0.66406], 0.6342, 0.467, 0.218],
  [[0.50293, 0.33691, 0.74707, 0.63086], 0.8304, 0.447, 0.207], [[0.76221, 0.33691, 0.89209, 0.66406], 0.3973, 0.436, 0.229],
].map(at);
// The same plumes hung with berries: June's, white-green; ripe ones, blue; and blue ones in winter's bronze.
const BORNE = [
  [[0.02393, 0.00391, 0.22607, 0.33105], 0.6184, 0.46, 0.231], [[0.28369, 0.00391, 0.46582, 0.33105], 0.5561, 0.488, 0.224], [[0.53418, 0.00391, 0.71582, 0.33105], 0.5554, 0.488, 0.224],
].map(at);
const NEEDLES = at([[0.75293, 0.00391, 0.90186, 0.23389], 0.6482, 0.267, 0.312]);
const DEAD = at([[0.90771, 0.66992, 0.99707, 0.77539], 0.8468, 0.341, 0.038]);

const lerp = (a, b, t) => a + (b - a) * t, AGE = 0.4;
/** a value at three ages: a young tree of ten or fifteen years, one of thirty or forty, one of a hundred and more */
const over = (age, young, grown, old) => (age < 0.45 ? lerp(young, grown, age / 0.45) : lerp(grown, old, (age - 0.45) / 0.55));
const curves = (age) => {
  const q = (...v) => over(age, ...v), row = (a, b, c) => a.map((_, i) => q(a[i], b[i], c[i]));
  return {
    scale: q(4.6, 8.8, 10.2), ratio: q(0.0125, 0.0145, 0.028), pipe: q(1.1, 1.05, 0.98), wide: q(0.125, 0.18, 0.405),
    crown: row([0.84, 1, 0.88, 0.68, 0.46, 0.24, 0.06], [0.76, 1, 0.94, 0.78, 0.56, 0.32, 0.1], [0.3, 0.6, 0.92, 1, 0.98, 0.84, 0.56]),
    down: q(72, 73, 78), rise: q(-54, -46, -40), bend: row([4, 12, 14], [7, 22, 24], [20, 58, 54]), stray: row([0.2, 0.2, 0.2], [0.3, 0.35, 0.3], [0.5, 0.6, 0.45]),
    living: q(1, 0.8, 0.38), standing: q(1, 0.9, 0.43), within: q(0, 0.12, 0.3), bough: q(0.44, 0.38, 0.3), stand: q(-46, -30, -12), clear: q(0, 0.25, 0.6), full: q(6.8, 5.8, 4.6), part: q(3, 6, 13),
  };
};
const thinned = ({ living, standing, within: bare }) => ({ living, standing, low: 0.34, within: bare, snags: 0.4 });
/**
 * What age makes of the tree. Worked out when it is grown, after all dials are set: they hold for a tree of the default age, and age moves on from there. It is one tree on the way: its limbs
 * stand where they stood in its youth, from the ground up; they grow longer, stouter and more crooked and sink, and most of them die and fall (core/self-pruning.js).
 */
export function atAge(s) {
  const a = curves(s.age), d = curves(AGE), p = { ...s.params }, k = (key) => a[key] / d[key], put = (list, i, v) => list.map((x, j) => (j === i ? v : x));
  p.scale *= k('scale'); p.scaleV *= k('scale'); p.ratio *= k('ratio'); p.ratioPower *= k('pipe'); p.crown = a.crown; p.trunkForkAngle *= k('part'); p.trunkForkAngleV *= k('part');
  p.length = put(put(p.length, 1, p.length[1] * k('wide')), 2, p.length[2] * k('bough')); p.lengthV = put(p.lengthV, 1, p.length[1] * lerp(0.16, 0.3, s.age));
  p.downAngle = put(p.downAngle, 1, p.downAngle[1] + a.down - d.down); p.downAngleProgress = put(p.downAngleProgress, 1, p.downAngleProgress[1] + a.rise - d.rise);
  p.curveV = p.curveV.map((v, i) => (i < 3 ? (v * a.bend[i]) / d.bend[i] : v)); p.wander = [...a.stray, 0]; p.swing = [lerp(1.5, 11, s.age), 0, 0, 0];
  p.foot = { height: lerp(0.35, 2.8, s.age), low: lerp(1, 0.24, s.age), spread: lerp(0.25, 0.42, s.age), ribs: lerp(0.5, 0.95, s.age), roots: 6, folds: 5, deep: 0.32 * Math.max(0, s.age - 0.1) }; // (its flutes deepen)
  p.pruned = thinned(a);
  const foliage = s.foliage && { ...s.foliage, fullness: s.foliage.fullness * k('full'), droop: s.foliage.droop + a.stand - d.stand, trunkClearRadius: s.foliage.trunkClearRadius + a.clear - d.clear };
  return { ...s, params: p, foliage: foliage && filled({ ...s, params: p, foliage }), resolve: null }; // (as many plumes as fill the crown it has at this age)
}

// Needles on the thin wood within, dead twigs on the thicker: grey, forked, everywhere behind the green.
const one = ({ uv, widthRatio, size }, more) => ({ uv, widthRatio, size: size * SIZE, sizeVar: 0.2, quads: 1, ...more });
const within = [
  one(NEEDLES, { wood: { radius: [0.004, 0.012], every: 0.3, alive: true }, chance: 0.42, perBranch: 1, startFrac: 0, downAngle: 58, downAngleV: 16, droop: -10, droopV: 16 }),
  one(DEAD, { wood: { radius: [0.008, 0.045], every: 0.26 }, chance: 0.5, perBranch: 1, startFrac: 0, downAngle: 74, downAngleV: 18, droop: 12, droopV: 18 }),
];

// Near by the berries are meshes, a handful to a twig, among the pictured ones: from where on each plume, and the way they stand off there.
const SEATS = [
  [[0.597, 0.584, 0.012, 0.05], [0.344, 0.297, -0.019, 0.05], [0.561, 0.769, 0.007, 0.05], [0.722, 0.375, 0.027, 0.05], [0.298, 0.433, -0.024, 0.05]], [[0.376, 0.637, -0.015, 0.05], [0.329, 0.373, -0.021, 0.05], [0.438, 0.788, -0.007, 0.05], [0.588, 0.485, 0.011, 0.05], [0.694, 0.327, 0.023, 0.05]],
  [[0.682, 0.379, 0.022, 0.05], [0.712, 0.748, 0.025, 0.05], [0.464, 0.558, -0.004, 0.05], [0.504, 0.731, 0, 0.05]], [[0.571, 0.401, 0.009, 0.05], [0.586, 0.781, 0.01, 0.05], [0.485, 0.596, -0.002, 0.05]],
], BORNE_SEATS = [
  [[0.514, 0.557, 0.002, 0.05], [0.563, 0.77, 0.008, 0.05], [0.273, 0.301, -0.027, 0.05], [0.754, 0.419, 0.03, 0.05], [0.316, 0.463, -0.022, 0.05]], [[0.413, 0.479, -0.01, 0.05], [0.405, 0.757, -0.011, 0.05], [0.29, 0.282, -0.025, 0.05], [0.694, 0.394, 0.023, 0.05], [0.265, 0.597, -0.028, 0.05]],
];
const BERRIES = {
  mesh: 'eastern_red_cedar_strings.glb', maxCount: 50, outside: 0.8, scaleVar: 0.12, tiltVar: 20, forms: { few: 2, many: 1 }, light: { few: 'few_light', many: 'many_light' }, far: { few: 'few_far', many: 'many_far' }, fine: 10,
  weight: 0.6, lean: [40, 110], together: [2, 1], gather: { n: [1, 3], within: 0.35 }, seats: [...SEATS, BORNE_SEATS[0]],
};
const YEAR = [{ wears: SUMMER, borne: 0, skin: 0 }, { wears: SUMMER, borne: 1, skin: 1 }, { wears: WINTER, borne: 2, skin: 1 }], MANY = [0, 1.1, 4];
const dressed = (s) => {
  const { wears, borne: k, skin } = YEAR[s.foliage?.month ?? 0], borne = BORNE[k], much = MANY[s.berries]; s.fruit = { ...BERRIES, skin: [skin / 2, 0], seats: [...SEATS, BORNE_SEATS[Math.min(1, k)]], maxCount: [0, BERRIES.maxCount, BERRIES.maxCount * 2][s.berries] };
  if (s.foliage) Object.assign(s.foliage, { pictures: much ? [...wears, { ...borne, share: much }] : wears, leafUV: wears[0].uv, widthRatio: wears[0].widthRatio });
};
const season = { key: 'season', name: 'Season', dropdown: { 'June: green, young berries': 0, 'October: berries blue': 1, 'Winter: bronze': 2 }, get: (s) => s.foliage?.month ?? 0, set: (s, v) => { if (s.foliage) s.foliage.month = Number(v); dressed(s); } };
const berries = { key: 'berries', name: 'Berries', dropdown: { 'None: he bears pollen': 0, Some: 1, Many: 2 }, get: (s) => s.berries, set: (s, v) => { s.berries = Number(v); dressed(s); } };
const RANGES = { height: { min: 3, max: 15 }, levels: { min: 3, max: 4 }, branchDensity: { min: 20, max: 80 }, branchAngle: { min: 40, max: 100 }, leafSize: { name: 'Plume size (m)', min: 0.3, max: 0.7 }, fullness: { min: 1.5, max: 9 } };

export const easternRedCedar = {
  name: 'Eastern Red Cedar',
  latin: 'Juniperus virginiana',
  bark: 'eastern_red_cedar_albedo.png',
  leaf: 'eastern_red_cedar_shoots_albedo.png',
  biome: 'temperate',
  age: AGE,
  berries: 1,
  resolve: atAge,
  tileWorldSize: 0.9, // the bark tile covers 0.9 m of real bark (bark_from_scan.py)
  tileThin: 0.6,
  barkLayers: { young: 0.7, youngBelow: [0.006, 0.02], youngColor: [0.13, 0.085, 0.06], plateBack: [1.05, 0.62, 0.44] }, // twigs red-brown, and the inner side of the strips
  loosePlates: { shapes: STRIPS, tile: 0.9, girth: [0.03, 0.06], old: [0.035, 0.08], limbs: 0.14, grown: 0.1, cover: 0.34, calm: 0.5, shag: 0.55, thick: [0.0008, 0.002], slim: 0.2 }, // strips as thin as paper, held above, loose below
  controls: [{ key: 'age', name: 'Age: column to old dome', min: 0, max: 1, step: 0.01, get: (s) => s.age, set: (s, v) => { s.age = v; } }, ...shootControls.map((c) => ({ ...c, ...RANGES[c.key] })), season, berries],
  fruit: { ...BERRIES, skin: [0, 0] },
  foliage: {
    mode: 'leaves', clustersPerBranch: 2, clusterSize: 0.7, clusterSizeVar: 0.25, clusterQuads: 2,
    // Every card is a plume of the tree's own twigs at life size. No tint: the picture has the colour its scales reflect.
    pictures: [...SUMMER, { ...BORNE[0], share: MANY[1] }], leafUV: SUMMER[0].uv, widthRatio: SUMMER[0].widthRatio, many: true, fine: 1,
    tint: 0xffffff, transmit: [0.172, 0.128, 0.094], fullness: 6.4, mostCards: 28000, size: SIZE, sizeVar: 0.22, edge: [0.2, 0.42], quads: 1, taper: 0.1, startFrac: 0.05, crowd: 0.2,
    downAngle: 42, downAngleEnd: 14, downAngleV: 16, droop: -32, droopV: 16, bend: 0, whorlSize: 1, trunkClearRadius: 0.22, lengthScaled: 1, month: 0,
    accents: within,
  },
  params: {
    steady: true, pruned: thinned(curves(AGE)), // (the Age dial ages one tree)
    scale: 8.3, scaleV: 0.6, levels: 4, ratio: 0.0143, ratioPower: 1.05,
    trunkForkHeight: 0.04, trunkForkChance: 0.4, trunkForkApart: 0.62, trunkForkUneven: 0.3, trunkForkAngle: 5.6, trunkForkAngleV: 2, trunkForkRadiusKeep: 0.76, trunkForkBaseTaper: 0.06, // (two trees of five part in two below a man's knee)
    baseSize: 0.05, shape: 8, crown: [0.77, 1, 0.93, 0.77, 0.55, 0.31, 0.1], flare: 0.4, attractionUp: 0.45,
    //          trunk  limb   bough  twig
    length:    [1,     0.175, 0.39,  0.4], lengthV: [0, 0.04, 0.08, 0.08], lengthAbsolute: [null, null, null, 0.3], lengthAbsoluteV: [0, 0, 0, 0.08], lengthMin: [0, 0.3, 0.2, 0.16],
    lengthScaleBase: [1, 1, 1.3, 1], lengthScaleTip: [1, 1, 0.6, 1],
    taper:     [1,     1,     1,     1],   curveRes: [16, 7, 3, 1],
    curve:     [2,     -14,   -8,    0],   curveBack: [0, 0, 0, 0], curveV: [7, 21, 23, 30], wander: [0.3, 0.33, 0.3, 0], swing: [4, 0, 0, 0],
    downAngle: [0,     72,    48,    44],  downAngleV: [0, 9, 14, 14], downAngleProgress: [0, -46, 0, 0],
    rotate:    [0,     137.5, 140,   140], rotateV: [0, 24, 30, 30],
    branches:  [0,     58,    10,    8],   radialSegments: [14, 5, 4, 3], branchSpacing: [0, 0, 0.222, 0.23], branchMin: [0, 0, 2, 2],
    branchStart: [0, 0.05, 0.12, 0.1], branchEnd: [1, 0.96, 0.985, 0.98], branchJitter: [0, 0.01, 0.03, 0.02],
  },
};
