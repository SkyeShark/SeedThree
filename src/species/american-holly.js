// American holly (Ilex opaca): the evergreen of the woods of eastern America, from the dunes to the hills, and the only tree there that is green and
// broad-leaved in the snow: a narrow pyramid on short, slender branches that leave a straight trunk nearly level, to the ground where it stands in the open,
// thin and tiered in the shade under oaks and pines. Thick, dull green leaves, five or six long spines a side; pale grey, warty bark under crusts of lichen;
// on female trees scarlet berries from October into spring.
//
// Leaves and bark are cut from photographs (scripts/texture/recipes/american_holly_*.json), the leaves set on shoots at life size (compose_shoots.py), the
// berries built by scripts/make_berries.py.
import { shootControls } from './broadleaf-controls.js';

// Four shoots with five to nine leaves of 5 to 8 cm: [u0, v0, u1, v1] in the atlas, width / length, metres, the share of it that leaves cover.
const SIZE = 0.23;
const SHOOTS = [
  [[0.0708, 0.50488, 0.42871, 0.99512], 0.73, 0.212, 0.372], [[0.55664, 0.50488, 0.94336, 0.99512], 0.7885, 0.215, 0.334],
  [[0.06494, 0.00488, 0.43506, 0.49512], 0.7547, 0.25, 0.266], [[0.51709, 0.00488, 0.98242, 0.49512], 0.9491, 0.177, 0.385],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

// Berries in the leaves' axils, on stiff stalks: bunches round the twig. Green and hidden among the leaves in summer; scarlet, and to be
// seen from afar, from October until the birds have had them. Only female trees bear any.
const BERRIES = { mesh: 'american_holly_berries.glb', perBranch: 4, chance: 1, startFrac: 0.1, maxCount: 240, outside: 1, scaleVar: 0.12, tiltVar: 60, skin: [0.5, 0] };
const GREEN = { ...BERRIES, skin: undefined, scale: 0.8, maxCount: 90, outside: 0.6 }, NONE = { ...BERRIES, maxCount: 0 };
const berries = {
  key: 'berries', name: 'Berries', dropdown: { 'None (male tree)': 0, 'Green (summer)': 1, 'Red (autumn to spring)': 2 },
  get: (s) => (!(s.fruit?.maxCount > 0) ? 0 : s.fruit.skin ? 2 : 1),
  set: (s, v) => { s.fruit = [NONE, GREEN, BERRIES][Number(v)] ?? BERRIES; },
};

// In the shade of a wood it stays lower and looser: a thin stem, bare to a man's height, its branches in flat tiers with air between them.
const stand = {
  key: 'stand', name: 'Stands', dropdown: { 'In the open': 0, 'Under trees': 1 },
  get: (s) => (s.params.baseSize > 0.15 ? 1 : 0),
  set: (s, v) => {
    if (!Number(v)) return;
    const p = s.params = structuredClone(s.params), f = s.foliage = { ...s.foliage };
    p.scale *= 0.74; p.ratio *= 0.82; p.baseSize = 0.2; p.branchStart[1] = 0.2; p.branches[1] = Math.round(p.branches[1] * 0.56); p.length[1] *= 1.16; p.crown = [0.9, 1, 0.94, 0.76, 0.5, 0.16]; p.branchJitter[1] = 0.035;
    f.fullness *= 0.56; f.level = 0.75; if (s.fruit) s.fruit = { ...s.fruit, maxCount: Math.round(s.fruit.maxCount * 0.4) };
  },
};

export const americanHolly = {
  name: 'American Holly',
  latin: 'Ilex opaca',
  bark: 'american_holly_albedo.png',
  leaf: 'american_holly_shoots_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.66, // metres of real bark the tile covers
  controls: [...shootControls.map((c) => (c.key === 'leafSize' ? { ...c, max: 0.6 } : c.key === 'height' ? { ...c, max: 20 } : c)), stand, berries],
  fruit: BERRIES,
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 0.6, clusterSizeVar: 0.25, clusterQuads: 2,
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    transmit: [0.071, 0.106, 0.021], // thick leather: a third of the light a thin leaf lets through
    tint: 0xffffff, fullness: 4.6, size: SIZE, sizeVar: 0.2, quads: 1, taper: 0,
    startFrac: 0.06, downAngle: 54, downAngleV: 20, droop: 6, droopV: 14, bend: 0,
    level: 0.5,              // the shoots spread left and right, their leaves turned to the light
    trunkClearRadius: 0.3, lengthScaled: 1,
  },
  params: {
    youth: { flowers: 0.22, bare: 0.05 }, // (berries from its seventh year on: core/grow-up.js)
    scale: 10.5, scaleV: 1.4, levels: 4, ratio: 0.0115, ratioPower: 1.32,
    baseSize: 0.05, shape: 8, crown: [0.86, 1, 0.94, 0.8, 0.56, 0.2], flare: 0.22, attractionUp: 0.05,
    baseSplits: 0, baseSplitAngle: 9,
    //          trunk  limb   bough  twig
    length:    [1.0,  0.195, 0.33, 0.28], lengthV: [0, 0.035, 0.1, 0.06],
    lengthMin: [0, 0.3, 0.3, 0.12], lengthAbsolute: [null, null, null, 0.3], lengthAbsoluteV: [0, 0, 0, 0.09],
    taper:     [1.0,  1.0,   1.0,   1.0], curveRes: [16, 5, 2, 1],
    curve:     [2,    8,     8,     6],   curveBack: [0, 0, 0, 0], curveV: [7, 30, 46, 36],
    downAngle: [0,    84,    52,    50],  downAngleV: [0, 8, 16, 16],
    downAngleProgress: [0, -30, -6, 0],   // the low branches level, those near the top climbing
    rotate:    [0,    137,   137,   137], rotateV: [0, 26, 36, 26],
    branches:  [0,    54,    16,    6],   radialSegments: [10, 5, 3, 3],
    branchSpacing: [0, 0, 0.17, 0.16], branchMin: [0, 0, 3, 2],
    branchStart: [0, 0.055, 0.16, 0.12], branchEnd: [1, 0.97, 0.98, 0.98],
    branchDistPower: [1, 1.04, 0.95, 1], branchJitter: [0, 0.014, 0.04, 0.02],
    lengthScaleTip: [1, 1, 1.05, 1],
  },
};
