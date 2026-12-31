// Great Basin bristlecone pine (Pinus longaeva), of the high dry ridges of California, Nevada and Utah: the oldest trees there are, some close on five
// thousand years. A young one is a dense cone. An ancient one is mostly dead: a thick, fluted, twisted trunk of bare silver and golden wood, one strip of
// living bark climbing it along the spiral of the grain, limbs that still live where they stand on the strip, clothed in foxtails of short dark needles, and
// round them the bleached spikes of the others. The skeleton is Weber-Penn; core/deadwood.js weathers it. The Age dial leads from the one to the other.
import { levelsUpTo, shootControls } from './broadleaf-controls.js';
import { coneControls, seatsOn } from './cone-controls.js';

// Foxtails: whole shoots clothed in needles for ten years back (scripts/texture/compose_needles.py): place in the atlas, width / length, length (m), the
// share of it that is needles
const SIZE = 0.53;
const FOXTAILS = [
  [[0.10791, 0.50488, 0.3916, 0.99512], 0.5792, 0.653, 0.218],
  [[0.59521, 0.50488, 0.9043, 0.99512], 0.6302, 0.731, 0.145],
  [[0.07959, 0.00488, 0.41992, 0.49512], 0.694, 0.587, 0.248],
  [[0.61865, 0.00488, 0.88086, 0.49512], 0.5349, 0.675, 0.229],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

// Its cones (scripts/make_cones.py bristlecone): 7 to 9 cm, every scale with a long fine bristle, dried resin on many. One or two stand off just behind the end
// of a shoot; deep purple and closed in their second summer, red-brown and open in autumn. The places on the four pictures: a point on the
// pictured wood and one farther out on the same shoot.
const RIPE_CONES = {
  mesh: 'bristlecone_cones.glb', forms: { ripe_a: 4, ripe_b: 4, old: 1 }, light: { ripe_a: 'ripe_a_light', ripe_b: 'ripe_b_light', old: 'old_light' }, far: { '*': 'far', old: 'far_old' },
  maxCount: 64, together: [5, 4], lean: [66, 104], weight: 0.34, scale: 1, scaleVar: 0.14, tiltVar: 5, outside: 0.7, high: 0.1,
  seats: seatsOn(FOXTAILS, [
    [[0.242, 0.941, 0.239, 0.978], [0.341, 0.828, 0.369, 0.859], [0.164, 0.706, 0.147, 0.741], [0.25, 0.866, 0.245, 0.906]],
    [[0.709, 0.938, 0.694, 0.978], [0.856, 0.688, 0.887, 0.716], [0.738, 0.875, 0.725, 0.912]],
    [[0.306, 0.444, 0.326, 0.481], [0.378, 0.353, 0.4, 0.391], [0.195, 0.319, 0.177, 0.347], [0.168, 0.159, 0.149, 0.195], [0.275, 0.387, 0.294, 0.425]],
    [[0.781, 0.441, 0.786, 0.481], [0.659, 0.372, 0.637, 0.406], [0.841, 0.216, 0.861, 0.25], [0.772, 0.375, 0.776, 0.416]],
  ]),
};
const YOUNG_CONES = { forms: { young: 1 }, light: { young: 'young_light' }, far: { '*': 'far_young' }, scale: 0.95, weight: 0.14 };

const lerp = (a, b, t) => a + (b - a) * t, AGE = 0.75;
/**
 * What age makes of the tree, from a young cone (0) to a ruin some thousands of years old (1). Worked out when it is grown, after all dials are set: the
 * dials hold for a tree of the default age, and age moves on from there (what it does at `age` against what it does at AGE), so none overrules another.
 */
const curves = (age) => {
  const old = Math.max(0, age - 0.2) / 0.8;
  return {
    old, scale: lerp(5.5, 9.4, Math.min(1, age * 1.5)) - 2.2 * Math.max(0, age - 0.7), ratio: lerp(0.024, 0.098, age ** 1.15), limbs: lerp(44, 24, old), base: lerp(0.03, 0.17, age),
    length: [1, lerp(0.36, 0.46, age), lerp(0.36, 0.42, age), 0.42], bend: [lerp(8, 95, old), lerp(30, 170, old), lerp(40, 140, old), 50], arc: lerp(0, 34, old), foot: [lerp(0.3, 1.3, age), lerp(0.4, 1, age)],
  };
};
export function atAge(s) {
  const a = curves(s.age), d = curves(AGE), p = { ...s.params }, k = (key) => a[key] / d[key], w = s.wear, old = a.old;
  p.scale *= k('scale'); p.ratio *= k('ratio'); p.ratioPower = lerp(1.35, 1.1, s.age);
  // (its limbs are those of its youth, from near the ground up: with age they die and fall, the lowest first)
  const base = p.baseSize * k('base'), limbs = Math.round((p.branches[1] * curves(0).limbs) / d.limbs), stand = Math.round(p.branches[1] * k('limbs')); p.baseSize *= curves(0).base / d.base;
  p.branches = p.branches.map((n, i) => (i === 1 ? limbs : n)); p.length = p.length.map((v, i) => (v * a.length[i]) / d.length[i]); p.curveV = p.curveV.map((v, i) => (v * a.bend[i]) / d.bend[i]);
  p.curve = [a.arc, ...p.curve.slice(1)]; p.curveBack = [-1.35 * a.arc, ...p.curveBack.slice(1)]; p.taper = [lerp(1, 0.82, old), 1, 1, 1]; p.foot = { height: a.foot[0], spread: a.foot[1], ribs: 0.85, roots: 7 };
  p.crown = [0, 1, 2, 3, 4, 5].map((i) => lerp([0.85, 1, 0.84, 0.6, 0.34, 0.1][i], p.crown[i], Math.min(1, old * 1.4)));
  p.weather = { ...p.weather, strip: Math.min(1.05, Math.max(0.045, lerp(1.05, -0.03, old ** 0.5)) * w.bark), limbs: stand, base, last: 0.5 * w.top, twist: 0.95 / p.scale * w.twist, // (the spiral of the grain, in turns from the foot to the top, is laid down for life)
    deadTop: lerp(1.3, 0.5, old ** 0.9) * w.top, flutes: lerp(0, 0.17, old) * w.flutes, crooked: lerp(0.15, 0.9, old) * w.crooked, sink: s.plantSink };
  return { ...s, params: p, resolve: null };
}
const wear = (key, name, max = 2) => ({ key: `wear_${key}`, name, min: 0, max, step: 0.05, get: (s) => s.wear[key], set: (s, v) => { s.wear = { ...s.wear, [key]: v }; } });

export const bristleconePine = {
  name: 'Bristlecone Pine',
  latin: 'Pinus longaeva',
  bark: 'bristlecone_albedo.png',
  deadBark: 'bristlecone_wood_albedo.png', // bare weathered wood, from a scan (scripts/texture/wood_from_scan.py)
  leaf: 'bristlecone_foxtails_albedo.png',
  biome: 'desert',
  groundTexture: 'desert_ground_albedo.png',
  rockTexture: 'desert_rock_albedo.png',
  age: AGE,
  wear: { bark: 1, top: 1, twist: 1, flutes: 1, crooked: 1 }, // against what the age gives it
  resolve: atAge,
  tileWorldSize: 0.88,
  plantSink: 0.12,
  barkLayers: { dust: 0.12, grime: 0.15, deadTile: 0.64 / 0.88, youngColor: [0.3, 0.25, 0.19] }, // (the wood's tile measures 0.64 m; its living twigs are pale and smooth)
  controls: [
    { key: 'age', name: 'Age: young to ancient', min: 0, max: 1, step: 0.05, get: (s) => s.age, set: (s, v) => { s.age = v; } },
    wear('bark', 'Living bark (x)', 2.5), wear('top', 'Living up the tree (x)', 1.6), wear('twist', 'Spiral of the grain (x)', 3), wear('flutes', 'Ridges of the trunk (x)', 1.8), wear('crooked', 'Crooked dead wood (x)', 1.8),
    ...levelsUpTo(3, shootControls), ...coneControls(RIPE_CONES, YOUNG_CONES),
  ],
  fruit: RIPE_CONES,
  foliage: {
    mode: 'leaves',
    clustersPerBranch: 3, clusterSize: 0.7, clusterSizeVar: 0.3, clusterQuads: 2,
    tint: 0xffffff, fine: 1, transmit: [0.168, 0.165, 0.068],
    pictures: FOXTAILS, leafUV: FOXTAILS[0].uv, widthRatio: FOXTAILS[0].widthRatio, size: SIZE, sizeVar: 0.16, quads: 1, taper: 0,
    fullness: 6.2, startFrac: 0.05, downAngle: 50, downAngleEnd: 14, downAngleV: 16, droop: -6, droopV: 8, bend: 0, lengthScaled: 1,
  },
  params: {
    scale: 7.8, scaleV: 1, levels: 3, ratio: 0.086, ratioPower: 1.1, baseSize: 0.17, shape: 8, crown: [0.62, 0.9, 1, 0.92, 0.72, 0.4], flare: 0.7,
    attractionUp: 0.35, baseSplits: 0, baseSplitAngle: 0,
    //          trunk  L1     L2     L3
    length:    [1.0,  0.46,  0.42,  0.42], lengthV: [0.0, 0.12, 0.12, 0.1],
    lengthMin: [0, 0.3, 0.25, 0.12], lengthMax: [null, null, 1.6, 0.6],
    taper:     [1.0,  1.0,   1.0,   1.0],  curveRes: [22, 18, 9, 3],
    curve:     [0,    14,    0,     0],    curveBack: [0, -30, 0, 0], curveV: [70, 118, 108, 50],
    downAngle: [0,    74,    54,    52],   downAngleV: [0, 20, 16, 14], downAngleProgress: [0, -34, 0, 0],
    rotate:    [0,    137,   137,   137],  rotateV: [0, 30, 26, 22],
    branches:  [0,    30,    14,    0],    radialSegments: [14, 7, 4, 3],
    branchStart: [null, null, 0.2, 0.15], branchSpacing: [0, 0, 0.28, 0.2], branchMin: [0, 0, 2, 2],
    weather: { spikes: [0.45, 0.95], snags: 0.55 }, // (the rest is the age's: atAge)
    steady: true, // (the Age dial ages one tree)
  },
};
