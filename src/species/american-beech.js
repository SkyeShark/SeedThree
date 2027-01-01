// American beech (Fagus grandifolia) — a tree of rich, moist woods from the Gulf coast to the Great Lakes, common on
// the slopes and stream banks of the Maryland Piedmont, 15-25 m. Open-grown it carries a broad, very dense, rounded
// crown, often wider than the tree is tall, on a short bole that divides low into a few ascending stems. The low limbs
// run out almost level, and so do the fine twigs on them: the foliage lies in flat shelves, one over the other. Leaves
// 6-13 cm, elliptic, each of their straight, parallel side veins ending in a coarse single tooth, in two flat ranks
// along a zigzag twig. Bark thin, smooth and silver-grey at any age, flecked with pale lichen. Leaves from
// photographs of the real tree, the bark too, its relief from a measured smooth bark (scripts/texture/recipes/american_beech_*.json); the leaf
// cards are whole branchlets, their leaves at life size.

import { shootControls } from './broadleaf-controls.js';

const SIZE = 0.99;
const SHOOTS = [
  [[0.0498, 0.50488, 0.4502, 0.99512], 0.8166, 1.033, 0.288], [[0.54541, 0.50488, 0.95459, 0.99512], 0.8348, 0.928, 0.304],
  [[0.10352, 0.00488, 0.39648, 0.49512], 0.5977, 1.049, 0.286], [[0.56982, 0.00488, 0.93018, 0.49512], 0.7346, 0.954, 0.296],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const americanBeech = {
  name: 'American Beech',
  latin: 'Fagus grandifolia',
  bark: 'american_beech_albedo.png',
  leaf: 'american_beech_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.37,  // the bark tile covers 1.37 m: its colour off a photographed beech, its relief measured (recipes/american_beech_bark.json)
  impostorMinGain: 1,   // so dense a crown: the far impostor's density match may thicken it, never punch holes in it
  controls: shootControls,
  foliage: {
    transmit: [0.203, 0.287, 0.024], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.3, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a flat branchlet, as beech grows it, one plane each, in two level ranks: the shelves of a beech. Seen from the side
    // they stay as the thin layers they are (edge). No tint: the picture has the colour a real beech leaf reflects.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio, level: 0.6, edge: [0.02, 0.1],
    tint: 0xffffff, fullness: 4.5, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0,
    startFrac: 0.05, downAngle: 46, downAngleV: 14, droop: 14, droopV: 8, bend: 0,
    trunkClearRadius: 1.0, // no leaves on the trunk column (height-tapered): the bole and the fork stand clear
    lengthScaled: 1,       // shoots spaced evenly along every twig: the short twigs carry fewer, no balls
  },
  params: {
    youth: { side: 1.8 }, // (its shoots are long and few: a young one has more of them, core/grow-up.js)
    scale: 16, scaleV: 2, levels: 4, ratio: 0.03, ratioPower: 1.6 /* strong limbs, fine twigs */,
    baseSize: 0.2, shape: 2 /* hemispherical: the low limbs longest, a broad dome */, flare: 0.6, foot: { height: 0.7, spread: 0.46, ribs: 0.95, roots: 8 } /* a column on toes */,
    baseSplits: 0, baseSplitAngle: 0,
    // The bole divides at two or three metres into three ascending stems; they share the limbs between them, so
    // together they build one broad dome instead of tiers round a single leader. It keeps its width up to the fork, as
    // a real one does (no taper), and the three stems together carry its cross-section on.
    trunkForkHeight: 0.16, trunkForkCount: 3, trunkForkAngle: 21, trunkForkAngleV: 5,
    trunkForkBaseTaper: 0, trunkForkRadiusKeep: 0.6, trunkForkFlareScale: 0.97,
    decurrentTrunk: true, decurrentTrunkExtension: 0.018,
    // Boughs and twigs settle level, whichever way they set out: the pull up toward the light grows with their lean,
    // the pull down with their length, and the two balance near the horizontal (short boughs keep climbing a little,
    // long ones run level). That lays the foliage in the flat shelves of a beech.
    attractionUp: 1.7,
    forceDir: { x: 0, y: -1, z: 0 }, forceStrength: 0.067, forceMinLevel: 2, forceLevelScale: [0, 0, 0.62, 1],
    //          trunk  L1 limb  L2 bough  L3 twig
    length:    [1.0,   0.55,    0.44,     0.12], lengthV: [0.0, 0.05, 0.05, 0.03],
    // Limbs vary little in length and stand evenly round their stem, so none reaches out of the dome alone. Twigs are
    // much of a length all over the tree, a little shorter toward a bough's end; boughs shorten toward their limb's
    // end, limbs less toward the top than a hemisphere's would, which keeps the crown round and closed above. No limb
    // or bough is a stub.
    lengthAbsolute: [null, null, null, 2.0], lengthAbsoluteV: [0, 0, 0, 0.4],
    lengthMin: [0, 1.8, 0.9, 1.1], lengthMax: [null, null, null, 2.6],
    lengthScaleTip: [1, 1.45, 0.5, 0.8],
    taper:     [1.0,   1.0,     1.0,      1.0],
    curveRes:  [48,    7,       4,        2],    // many rings up the bole: its foot flares in a curve
    curve:     [4,     12,      6,        3],    // the limbs bow a little under their load
    curveBack: [0,     2,       4,        0],    curveV: [8, 18, 22, 20],
    downAngle: [0,     66,      50,       52],   downAngleV: [0, 6, 7, 10],
    downAngleProgress: [0, -29, -6, 0],          // low limbs almost level, the upper ones climbing
    // Boughs leave a limb on alternating sides but well off one plane, so each limb fills a volume of foliage; the
    // twigs stand in two ranks along a bough.
    rotate:    [0,     137,     150,      180],  rotateV: [0, 16, 35, 12],
    branches:  [0,     48,      18,       12],   radialSegments: [14, 8, 4, 3],
    // Irregular attachment, so the three stems' limbs never line up in tiers; boughs only on the outer four fifths
    // of a limb, its shaded inner part bare as in a real crown.
    branchStart:     [0, 0.07, 0.20, 0.05],
    branchEnd:       [1, 0.94, 0.98, 0.98],
    branchDistPower: [1, 1.0, 0.90, 1.0],
    branchJitter:    [0, 0.035, 0.018, 0.015],
    // A bough every 66 cm along a limb, a twig every 48 cm along a bough: short ones carry few, long ones many. Many
    // twigs with their shoots well apart keep the foliage fine and even, near and on the far meshes' twig cards.
    branchSpacing: [0, 0, 0.66, 0.48], branchMin: [0, 0, 2, 1],
  },
};
