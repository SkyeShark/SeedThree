// Ponderosa / PNW pine (Pinus ponderosa) — a tall EXCURRENT conifer: one dead-straight
// trunk, conical when young; the mature tree self-prunes to a long clear bole of orange,
// plated bark under an OPEN, oval crown with a rounded to flattened top. The limbs are
// few and stout: the low ones leave the trunk drooping, sag, and turn up at their ends,
// the upper ones climb. The needles (13-25 cm, in threes) crowd into dense brush-like
// BOUGHS on the upturned twig ends, the wood behind them bare, so the crown reads as dark
// clumps with sky between them. Weber-Penn with a straight trunk, a dome-shaped limb
// profile and needle-spray cards crowded along the outer part of each twig. See docs/morphology.md.

import { levelsUpTo, shootControls } from './broadleaf-controls.js';

// Ends of boughs with six to eight tufts, every needle at its real size (scripts/texture/compose_needles.py): place in the atlas,
// width / length, length (m), the share of it that is needles
const SIZE = 0.83;
const BOUGHS = [
  [[0.04541, 0.50488, 0.45459, 0.99512], 0.8342, 0.881, 0.202], [[0.52637, 0.50488, 0.97314, 0.99512], 0.9118, 0.778, 0.214],
  [[0.04102, 0.00488, 0.4585, 0.49512], 0.8512, 0.874, 0.231], [[0.55029, 0.00488, 0.94971, 0.49512], 0.8147, 0.796, 0.212],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const pine = {
  name: 'Ponderosa Pine',
  latin: 'Pinus ponderosa',
  bark: 'pine_albedo.png',            // reddish plated conifer bark (Codex $imagegen → derived PBR)
  leaf: 'ponderosa_tufts_albedo.png', // whole tufts of needles
  biome: 'temperate',
  tileWorldSize: 1.5, // metres of real bark the tile covers
  controls: levelsUpTo(3, shootControls),
  foliage: {
    mode: 'leaves',
    clustersPerBranch: 3, clusterSize: 1.1, clusterSizeVar: 0.3, clusterQuads: 2,
    tint: 0xffffff, fine: 2, transmit: [0.153, 0.165, 0.06], // needles: thinner than a pixel from a few steps away, thick for the light
    // the needles live 3-5 years, so only the outer part of every twig is clothed: a dense brush at its end. Cards lean every way about the twig, so that from no side one looks along them all.
    pictures: BOUGHS, leafUV: BOUGHS[0].uv, widthRatio: BOUGHS[0].widthRatio, size: SIZE, sizeVar: 0.14, quads: 1, taper: 0,
    fullness: 6.6, startFrac: 0.12, downAngle: 58, downAngleEnd: 18, downAngleV: 14, droop: 4, droopV: 6, bend: 0, lengthScaled: 1,
  },
  params: {
    scale: 30, scaleV: 3, levels: 3, ratio: 0.02, ratioPower: 1.4,
    baseSize: 0.3 /* the mature tree sheds its lower limbs: a clear bole for the lower third */,
    shape: 2 /* the crown's widest limbs low, shortening to a rounded top, no spire */, flare: 0.5, foot: { height: 1.1, spread: 0.26, ribs: 0.8, roots: 7 },
    attractionUp: 0.5, // the twigs turn up at their ends, holding their tufts up
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  L1     L2(twig) L3
    length:    [1.0,  0.24,  0.25,   0.28], lengthV: [0.0, 0.06, 0.1, 0.1],
    lengthMin: [0, 0, 0.7, 0], lengthMax: [null, null, 1.6, null], // every twig long enough to carry its tuft, none a long whip
    taper:     [1.0,  1.0,   1.0,    1.0],  curveRes: [14, 8, 3, 3],
    // dead-straight trunk; a limb sags over its inner half and turns up toward its end
    curve:     [2,    18,    0,      0],    curveBack: [0, -34, 0, 0], curveV: [4, 16, 24, 24],
    downAngle: [0,    100,   50,     74],   downAngleV: [0, 10, 14, 12], // the low limbs leave the trunk drooping
    downAngleProgress: [0, -46, 0, 0],      // the upper limbs climb: a rounded top, not a spire
    rotate:    [0,    137,   137,    137],  rotateV: [0, 22, 22, 22],
    branches:  [0,    40,    16,     0],    radialSegments: [12, 6, 3, 3], // few, stout limbs: an open crown
    // a twig every 40 cm along the outer part of a limb (the part by the trunk is bare),
    // so a short upper limb carries a couple, a long lower one many
    branchStart: [null, null, 0.15, null], branchSpacing: [0, 0, 0.4, 0], branchMin: [0, 0, 2, 0],
  },
};
