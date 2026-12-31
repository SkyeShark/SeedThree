// American sycamore (Platanus occidentalis) — an immense bottomland hardwood
// with a broad, coarse, irregular crown, a massive low-forking trunk, and a few
// heavy spreading limbs ending in stout zigzag twigs. Its exfoliating cream,
// gray, tan, and olive "camouflage" bark and huge lobed leaves are diagnostic.
// Sources: USDA Forest Service FEIS/Silvics; NC State Extension; Virginia Tech.

import { shootControls } from './broadleaf-controls.js';

// Four leafy shoots at their real size, 40 to 55 cm long with five to seven leaves of 13 to 20 cm, built from a photographed leaf
// (scripts/texture/compose_shoots.py, recipes/american_sycamore_shoots.json): [u0, v0, u1, v1] in the atlas, width / length, metres.
const SIZE = 0.96;
const SHOOTS = [
  [[0.00488, 0.50488, 0.49512, 0.98828], 1.0138, 0.966, 0.381], [[0.50488, 0.50488, 0.99512, 0.94336], 1.1182, 0.919, 0.322],
  [[0.01367, 0.00488, 0.48633, 0.49512], 0.9644, 1.026, 0.385], [[0.53564, 0.00488, 0.96436, 0.49512], 0.8741, 0.914, 0.393],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const americanSycamore = {
  name: 'American Sycamore',
  latin: 'Platanus occidentalis',
  bark: 'american_sycamore_albedo.png',
  leaf: 'american_sycamore_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.7, // metres of real bark the tile covers
  barkLayers: { young: 0.9, youngBelow: [0.006, 0.02], youngColor: [0.16, 0.115, 0.075] }, // (the boughs stay as pale as they are: only the twigs are brown)
  controls: shootControls,
  // (the finest twigs are wood like the rest, one thin straight piece each: for a while they were left out, and the leaves hung in the air beside the boughs)
  crossedLod2Cards: false,
  foliage: {
    transmit: [0.225, 0.27, 0.033], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.6, clusterSizeVar: 0.32, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, fullness: 5, size: SIZE, sizeVar: 0.2, quads: 1,
    taper: 0, startFrac: 0.06, downAngle: 52, downAngleV: 16, droop: 14, droopV: 10, bend: 0, level: 0.25,
    trunkClearRadius: 0.70,
    lengthScaled: 1,   // leaves spaced evenly along every shoot: a shorter shoot carries fewer, never a tuft
  },
  // Open-grown sycamores can spread as wide as they are tall. Low density and
  // high angular/curvature variance keep pale scaffold limbs visible through
  // the canopy. One shared lower bole now feeds two co-dominant leaders at a
  // real above-ground crotch; their branch quota is divided, never duplicated.
  params: {
    scale: 27, scaleV: 3, levels: 4, ratio: 0.036, ratioPower: 1.20,
    baseSize: 0.10, shape: 3 /* limb lengths come from lengthScaleBase/Tip below */, flare: 1.0, foot: { height: 1.6, spread: 0.45, ribs: 0.85, roots: 9 }, attractionUp: 0.18,
    baseSplits: 0, baseSplitAngle: 18,
    trunkForkHeight: 0.22, trunkForkCount: 2,
    trunkForkAngle: 30, trunkForkAngleV: 8,   // the two leaders part wide, as on open-grown trees
    trunkForkRadiusKeep: 0.73, trunkForkBaseTaper: 0.18, trunkForkFlareScale: 0.94,
    decurrentTrunk: true, decurrentTrunkExtension: 0.018,
    //          trunk  L1     L2(twig) L3
    length:    [1.0,  0.52,  0.30,   0.20], lengthV: [0.0, 0.08, 0.13, 0.10],
    // Fine leaf-bearing shoots stay near one metre instead of recursively
    // collapsing into terminal pom-poms; they are placement guides, not tubes.
    // Every branch on a limb runs four to five metres and stands well out from
    // it, so the foliage spreads over the crown's whole outer shell instead of
    // hugging each limb. Each carries the same set of shoots, so equal lengths
    // spread them equally (a short branch would bunch its shoots into a ball).
    lengthAbsolute: [null, null, 4.6, 1.25], lengthAbsoluteV: [0, 0, 0.8, 0.14],
    lengthMin: [0, 0, 3.4, 0.65], lengthMax: [null, 13.5, 6.0, 1.55],
    taper:     [1.0,  1.0,   1.0,    1.0],  curveRes: [14, 9, 6, 1],
    curve:     [3,    22,    12,     4],    curveBack: [0, -18, -18, -10], curveV: [8, 24, 48, 48],
    // every year's shoot grows on from a side bud (no end bud), so even the
    // big limbs run crooked, turning a little at each old joint
    zigzagAngle: [0, 7, 10, 7], zigzagAngleV: [0, 3, 3, 2],
    downAngle: [0,    68,    66,     60],   downAngleV: [0, 9, 18, 22],
    // the upper limbs climb only a little more steeply than the low ones: a
    // broad rounded top, not a spire of upright limbs
    downAngleProgress: [0, -18, -8, 0],
    rotate:    [0,    146,   90,     90],   rotateV: [0, 24, 38, 35],
    branches:  [0,    18,    16,     30],   radialSegments: [16, 12, 7, 3],
    branchStart: [0, 0.08, 0.12, 0.08],
    branchEnd: [1, 0.84, 0.98, 0.98],
    // branches and shoots spaced evenly along their limb, not crowded at its end
    branchDistPower: [1, 1.15, 1.0, 1.0],
    branchJitter: [0, 0.015, 0.025, 0.018],
    // The low limbs are the longest and reach widest, the top ones about half
    // as long; none is a stub, since every limb carries the same number of
    // branches and a short one would pile them into a dense clump. Branches
    // keep one length out to the limb's tip.
    lengthScaleBase: [1, 1.15, 1, 1],
    lengthScaleTip: [1, 0.56, 1, 1],
  },
};
