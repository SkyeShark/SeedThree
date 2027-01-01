// Box elder (Acer negundo) — the maple with feathered leaves, a crooked, short-lived tree of river banks, wet meadows and wood
// edges, 9-15 m, in the open as wide as it is high. The trunk is short and parts low into a handful of limbs that climb and spread
// like the ribs of a fan, each wandering; every bough and twig turns up at its end, so that the outline bristles with upright shoots
// instead of being round. Beside water it leans far out. Twigs in opposite pairs, smooth and green. Leaves opposite, light green: three
// to five leaflets hang like a half-closed umbrella from the end of a long, level stalk. Bark grey-brown, in narrow ridges that part
// and join again. Textures cut from photographs of the real tree (scripts/texture/recipes/box_elder_*.json; box_elder_atlas.json lists every
// command for the leaves); the seeds are modelled (scripts/bake_tree_fruit.py box_elder).

import { shootControls } from './broadleaf-controls.js';

// Six pairs of upright shoots from one foot, seen from the side at their real size: two tall ones of 60 and 66 cm, and four short, close tufts of 43 to
// 52 cm, twice as many of them. Leaves of about 22 cm with their stalks, in opposite pairs, each pair across the one below it, built from
// photographed leaves (scripts/texture/hanging_shoots.py, recipes/box_elder_shoots.json): [u0, v0, u1, v1] in the atlas, width / length,
// metres, share of leaf, how often each stands on the tree.
const SIZE = 0.6;
const SHOOTS = [
  [[0.07812, 0.58496, 0.42188, 0.99512], 0.8385, 0.659, 0.204, 0.5], [[0.56104, 0.58496, 0.93896, 0.99512], 0.9213, 0.6, 0.218, 0.5],
  [[0.06592, 0.29492, 0.43359, 0.5752], 1.3119, 0.466, 0.205, 1], [[0.56299, 0.29492, 0.93701, 0.5752], 1.3347, 0.433, 0.211, 1],
  [[0.08545, 0.00488, 0.41406, 0.28516], 1.1722, 0.522, 0.192, 1], [[0.58154, 0.00488, 0.91797, 0.28516], 1.1997, 0.459, 0.214, 1],
].map(([uv, widthRatio, length, cover, share]) => ({ uv, widthRatio, size: length / SIZE, cover, share }));

// The sliders, in the ranges that suit this tree and its shoots. Its shoots stand higher than the trunk would reach (`scale`).
const ABOVE_SCALE = 1.13;
const RANGES = {
  height: { min: 5, max: 18, get: (s) => Math.round(s.params.scale * ABOVE_SCALE * 10) / 10, set: (s, v) => { s.params.scale = v / ABOVE_SCALE; } },
  levels: { min: 3, max: 4 }, branchDensity: { min: 4, max: 16 }, branchAngle: { min: 60, max: 110 }, gnarliness: { max: 180 },
  leafSize: { name: 'Shoot size (m)', min: 0.35, max: 0.9 }, fullness: { min: 1, max: 8 },
};

// How it stands. In the open: the preset itself. In the wood: a slender, leaning trunk that parts at three metres and higher, under a
// narrow crown. Over the water: the trunk leans out from its foot, sprouts and limbs climb from its back, and only the last ones carry
// the crown on. The sliders keep their meaning: what they ask for beyond the preset holds here too, and `Force dir` turns the lean.
// Several trunks from one foot share one crown among them.
const WOOD = {
  branches: [0, 10, 16, 8], branchStart: [0, 0.18, 0.13, 0.12], branchEnd: [1, 0.55, 0.98, 0.98],
  crown: [0.75, 0.95, 1, 0.95, 0.8, 0.42], length: [1, 0.24, 0.47, 0.3], lengthV: [0, 0.05, 0.16, 0.06],
  downAngle: [0, 80, 54, 50], downAngleProgress: [0, -58, 0, 0], curveV: [190, 95, 75, 30],
};
const WATER = {
  shape: 3, trunkLean: 1, attractionUpMinLevel: 0, // (the trunk too turns up along its way)
  branches: [0, 13, 16, 8], branchStart: [0, 0.2, 0.13, 0.12], branchEnd: [1, 0.6, 0.98, 0.98],
  length: [1, 0.3, 0.47, 0.3], lengthV: [0, 0.08, 0.16, 0.06], lengthScaleBase: [1, 0.7, 1.35, 1], lengthScaleTip: [1, 1.6, 0.42, 1],
  downAngle: [0, 66, 54, 50], downAngleProgress: [0, -34, 0, 0],
  curveV: [300, 95, 75, 30], zigzagAngle: [9, 10, 10, 8], // the trunk crooked as its limbs are
};
const stand = {
  key: 'stand', name: 'Stands', dropdown: { 'In the open': 0, 'In the wood': 1, 'Over the water': 2 },
  get: (s) => (s.params.trunkLean > 0 ? 2 : s.params.branchEnd[1] > 0.45 ? 1 : 0),
  set: (s, v) => {
    const kind = [{}, WOOD, WATER][Number(v)], asked = s.params, usual = boxElder.params, p = { ...asked, ...structuredClone(kind) };
    p.scale = asked.scale * [1, 1.18, 1.26][v]; p.ratio = asked.ratio * [1, 0.52, 0.73][v]; // height to thickness: 26 in the open, 45 in the wood
    if (kind.branches) {
      p.shape = asked.shape === usual.shape ? p.shape : asked.shape;
      p.branches[1] = Math.max(3, Math.round((p.branches[1] * asked.branches[1]) / usual.branches[1]));
      p.downAngle[1] += asked.downAngle[1] - usual.downAngle[1];
      p.curveV[1] = asked.curveV[1];
    }
    const each = 1 / (1 + (asked.baseSplits || 0)) ** 0.42;
    p.ratio *= each; p.length[1] *= each; p.branches[1] = Math.max(3, Math.round(p.branches[1] * each ** 1.3));
    s.params = p;
  },
};

// Sprouts straight from the bark of trunk and limbs, in pairs, every few hand's breadths, their leaves at life size too.
const SPROUTS = [0, 4].map((k) => ({
  uv: SHOOTS[k].uv, widthRatio: SHOOTS[k].widthRatio, size: SHOOTS[k].size * SIZE, sizeVar: 0.16, wood: { radius: [0.045, 0.3], every: 0.4 }, chance: 0.62,
  perBranch: 2, startFrac: 0, downAngle: 48, downAngleV: 14, droop: -36, droopV: 16, quads: 1,
}));

// The seeds. Only female trees bear them, and those by the thousand: winged keys of 4 cm in pairs, tier under tier on thin stalks, two or
// more stalks from one bud of last year's twigs, 10 to 20 cm long. Pale, yellowish green from May on, among all the leaves; in autumn
// straw-coloured and dry, on a crown that has shed more than half its leaves; many hang on through the winter. One bunch is built by hand
// (scripts/bake_tree_fruit.py box_elder), with both skins side by side in one picture, and hangs under the twigs where it shows. The crop as
// one sees it from a few steps on is pictured from the same keys (hanging_shoots.py): last year's twigs, 30 cm long, four to six bunches on
// each, that stand upright among the shoots, so that the bunches hang plumb: [u0, v0, u1, v1] in the leaf atlas, width / length, metres.
const LADEN = {
  june: [[[0.43457, 0.75488, 0.54785, 0.98975], 0.4828, 0.305], [[0.45459, 0.50488, 0.53955, 0.74512], 0.3536, 0.295]],
  autumn: [[[0.44434, 0.25488, 0.55127, 0.49512], 0.4441, 0.305], [[0.44141, 0.00488, 0.55322, 0.24512], 0.4647, 0.295]],
};
const laden = (month, chance, perBranch) => LADEN[month].map(([uv, widthRatio, size]) => ({
  uv, widthRatio, size, sizeVar: 0.14, chance, perBranch, startFrac: 0.3, crowd: 0.5,
  downAngle: 44, downAngleV: 14, droop: -180, droopV: 0, quads: 1, // plumb, whatever way its twig points
}));
const JUNE = laden('june', 0.18, 3), AUTUMN = laden('autumn', 0.5, 2);
const BARE = { mesh: 'box_elder_samaras.glb', perBranch: 1, chance: 0, maxCount: 0 };
const BEARING = { ...BARE, perBranch: 2, chance: 0.12, maxCount: 60, startFrac: 0.12, outside: 0.85, scaleVar: 0.2, tiltVar: 10 };
const seeds = {
  key: 'seeds', name: 'Seeds', dropdown: { Off: 0, 'Green (June)': 1, 'Dry (autumn)': 2 },
  get: (s) => (!(s.fruit?.maxCount > 0) ? 0 : s.fruit.skin ? 2 : 1),
  set: (s, v) => {
    s.fruit = [BARE, BEARING, { ...BEARING, skin: [0.5, 0] }][Number(v)];
    if (!s.foliage) return;
    s.foliage.accents = [...SPROUTS, ...[[], JUNE, AUTUMN][Number(v)]];
    if (Number(v) === 2) s.foliage.fullness = Math.max(0.95, s.foliage.fullness * 0.42); // (never a twig without a shoot)
  },
};
// How heavily it bears, against the usual crop: some years there is hardly a bunch, in others hardly a twig without.
const crop = {
  key: 'crop', name: 'Crop of seeds', min: 0.2, max: 2, step: 0.05, get: () => 1,
  set: (s, v) => {
    s.fruit = { ...s.fruit, maxCount: Math.round(s.fruit.maxCount * v) };
    if (s.foliage) s.foliage.accents = s.foliage.accents.map((a) => (a.wood ? a : { ...a, chance: Math.min(1, a.chance * v) }));
  },
};

export const boxElder = {
  name: 'Box Elder',
  latin: 'Acer negundo',
  bark: 'box_elder_albedo.png',
  leaf: 'box_elder_shoots_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.08,  // the bark tile covers 1.08 m of real bark (bark_tile_from_photo.py)
  tileThin: 0.7,        // the ridges are narrower on the limbs
  barkLayers: { young: 0.9, youngBelow: [0.01, 0.045], youngColor: [0.12, 0.13, 0.085] }, // twigs and young stems smooth, olive green
  controls: [...shootControls.map((c) => ({ ...c, ...RANGES[c.key] })), stand, seeds, crop],
  fruit: BEARING,
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 0.9, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a pair of upright shoots with their leaves at life size: whatever way the twig points, the card turns up to the sky, so that
    // the leaves in the picture hang. Close by it falls off a little to both sides of its middle line; the farther levels draw it flat, along the
    // same line. No tint: the picture has the colour a box elder's leaf reflects.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio, blade: { fold: -16, curl: 0, rows: 1 },
    tint: 0xffffff, transmit: [0.536, 0.56, 0.062], fullness: 4.8, size: SIZE, sizeVar: 0.16, quads: 1, taper: 0, startFrac: 0.1, crowd: 0.6,
    downAngle: 44, downAngleV: 14, droop: -54, droopV: 16, bend: 0,
    whorlSize: 2, rotate: 90, rotateV: 14,  // opposite, decussate
    trunkClearRadius: 0.5,
    lengthScaled: 1,         // shoots in proportion to each twig's length
    accents: [...SPROUTS, ...JUNE],
  },
  params: {
    youth: { flowers: 0.2 }, // (seeds from its eighth year on: core/grow-up.js)
    scale: 10.3, scaleV: 0.7, levels: 4, ratio: 0.0255, ratioPower: 1.2,
    baseSize: 0.14, shape: 8, crown: [0.92, 1, 1, 0.96, 0.86, 0.48] /* its outline from foot to top, off photographs: a broad fan */,
    flare: 0.3, foot: { height: 0.8, spread: 0.24, ribs: 0.95, roots: 4 }, // it widens gently over its last metre, to three or four roots
    decurrentTrunk: true, decurrentTrunkExtension: 0.004,  // the trunk ends where the last limb leaves it
    patch: { spread: 0.45, small: 0.8, lean: 22 },         // with more than one trunk: stems from one foot, leaning apart
    attractionUp: 0.45, attractionUpMinLevel: 2,           // boughs and twigs turn up like the arms of a candlestick
    forceDir: { x: 1.2, y: 1, z: 0 }, trunkLean: 0,        // whither, and how far, a tree over the water leans (Stands)
    //          trunk  limb   bough  twig
    length:    [1.0,  0.375, 0.47,  0.3], lengthV: [0, 0.07, 0.16, 0.06],
    lengthAbsolute: [null, null, null, 0.6], lengthAbsoluteV: [0, 0, 0, 0.18],
    lengthMin: [0, 1.5, 0.6, 0.3], lengthMax: [null, null, 4.8, null],
    lengthScaleBase: [1, 1, 1.35, 1], lengthScaleTip: [1, 1, 0.42, 1],  // a limb's first boughs are nearly its equals
    taper:     [1.0,  1.0,   1.0,   1.0], curveRes: [22, 11, 5, 2],
    curve:     [0,    -14,   0,     0],   curveBack: [0, 0, 0, 0], curveV: [130, 95, 75, 30],
    zigzagAngle: [5,  10,    10,    8],   zigzagAngleV: [3, 6, 6, 5],   // never a smooth bow: a bend of 10 to 20 degrees every metre
    downAngle: [0,    91,    54,    50],  downAngleV: [0, 14, 16, 15],
    downAngleProgress: [0, -63, 0, 0],    // the lowest limbs level or sinking, each further one steeper
    rotate:    [0,    137,   90,    90],  rotateV: [0, 25, 20, 12],
    whorlSize: [1,    1,     2,     2],   // boughs and twigs in opposite pairs
    branches:  [0,    8,     16,    8],   radialSegments: [16, 10, 6, 3],
    branchStart: [0, 0.14, 0.13, 0.12], branchEnd: [1, 0.32, 0.98, 0.98], branchDistPower: [1, 1.1, 0.9, 0.95],
    branchSpacing: [0, 0, 0.24, 0.2], branchMin: [0, 0, 4, 2],
    branchJitter: [0, 0.012, 0.02, 0.02],
  },
};
