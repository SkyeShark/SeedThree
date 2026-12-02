// Ponderosa / PNW pine (Pinus ponderosa) — a tall EXCURRENT conifer: one dead-straight
// trunk, conical when young; the mature tree self-prunes to a long clear bole of orange,
// plated bark under an OPEN, oval crown with a rounded to flattened top. The limbs are
// few and stout: the low ones leave the trunk drooping, sag, and turn up at their ends,
// the upper ones climb. The needles (13-25 cm, in threes) crowd into dense brush-like
// TUFTS on the upturned twig ends, the wood behind them bare, so the crown reads as dark
// clumps with sky between them. Weber-Penn with a straight trunk, a dome-shaped limb
// profile and needle-spray cards crowded along the outer part of each twig. See docs/morphology.md.

import { broadleafControls } from './broadleaf-controls.js';

export const pine = {
  name: 'Ponderosa Pine',
  latin: 'Pinus ponderosa',
  bark: 'pine_albedo.png',            // reddish plated conifer bark (Codex $imagegen → derived PBR)
  leaf: 'pine_needle_albedo.png',     // flat needle-spray alpha card (Codex, chroma-keyed)
  biome: 'temperate',
  tileWorldSize: 1.2,                 // bark tile (m)
  barkLayers: { moss: 0.18 },         // a pine's flaking plates carry little moss (tree.js barkLayersFor)
  controls: broadleafControls,
  foliage: {
    mode: 'leaves',
    clustersPerBranch: 3, clusterSize: 1.1, clusterSizeVar: 0.3, clusterQuads: 2,
    tint: 0xcdd8c0,                   // near-neutral so the blue-green needles read true
    // the needles live 3-5 years, so only the outer part of every twig is clothed: many fans of long needles
    // (the card is one twig-end tuft, scripts/texture/recipes/pine_needle.json) crowded along it, pointing out along
    // the shoot and held up, a bottlebrush tuft
    leavesPerBranch: 24, size: 0.92, taper: 0.15, downAngle: 38, downAngleV: 14, droop: 8, bend: 0,
    startFrac: 0.28,
    lengthScaled: 1,   // tufts in proportion to each twig's length: the short shoots at the top carry fewer, no pile
  },
  params: {
    scale: 30, scaleV: 3, levels: 3, ratio: 0.02, ratioPower: 1.4,
    baseSize: 0.3 /* the mature tree sheds its lower limbs: a clear bole for the lower third */,
    shape: 2 /* the crown's widest limbs low, shortening to a rounded top, no spire */, flare: 0.5,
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
