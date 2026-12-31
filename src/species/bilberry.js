// Bilberry (Vaccinium myrtillus): the low thicket of heaths and light, sour woods, from the ankle to the knee: many green, angular shoots close together,
// small thin leaves of a bright, yellowish green along them, finely toothed, and single blue-black berries under these.
//
// The shoots on its cards are grown from one photographed leaf at life size (recipes/bilberry_single.json, bilberry_shoots.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';

const SIZE = 0.094, SHOOTS = [ // (leaves of one to two and a half centimetres)
  { uv: [0.12695, 0.50488, 0.37305, 0.99512], widthRatio: 0.502, size: 1, share: 1 }, { uv: [0.58838, 0.50488, 0.91113, 0.99512], widthRatio: 0.6582, size: 0.092 / SIZE, share: 1 },
  { uv: [0.12891, 0.00488, 0.37061, 0.49512], widthRatio: 0.4931, size: 0.116 / SIZE, share: 1 }, { uv: [0.58887, 0.00488, 0.91113, 0.49512], widthRatio: 0.6575, size: 0.082 / SIZE, share: 1 },
];

export const bilberry = {
  name: 'Bilberry',
  latin: 'Vaccinium myrtillus',
  category: 'shrub',
  bark: 'bilberry_branch_albedo.png',
  leaf: 'bilberry_atlas_albedo.png',
  biome: 'temperate',
  groundTexture: 'forest_floor_albedo.png', // (the app sets it on the floor of a wood)
  tileWorldSize: 0.35,
  plantSink: 0.012,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  controls: shrubControls({ stems: [3, 24], armLength: [0.06, 0.3], sprayCount: [2, 16], spraySize: [0.05, 0.2] }),
  advancedControls: shrubAdvancedControls(),
  fruit: {
    mesh: 'bilberry_berry.glb',
    perBranch: 2,
    chance: 1,
    startFrac: 0.72,
    maxCount: 40,
    // Berries hang singly from the lower leaf axils of the leafy shoots, under the leaves. Those shoots are what the cards
    // picture, so the berries hang from points on the pictured twigs (sockets: u across the card, v up from its base)
    // as well as from the real stems, and the ones open to view are kept (outside: that share of the choice, the rest
    // chance), so they show on the shrub's surface without leaving their twigs.
    outside: 0.7,
    sockets: [[0.5, 0.16], [0.5, 0.24], [0.5, 0.33], [0.5, 0.42]],
  },
  foliage: {
    transmit: [0.273, 0.339, 0.045], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    clustersPerBranch: 7, clusterSize: SIZE, clusterSizeVar: 0.22, clusterQuads: 1,
    alphaTest: 0.42, tint: 0xffffff,
    downAngle: 36, downAngleV: 20, droop: 6, droopV: 8, startFrac: 0.05,
    parentSprays: 1,     // leaves all along the upper shoots, not only at their tips
    lengthScaled: 1,     // leaves in proportion to each shoot's length
    rotate: 137,
    mergeExportPiles: true, // (one draw call for its four pictures in an exported file)
  },
  params: {
    // a low thicket: many green shoots rise close together from the creeping rhizome, upright, no two of an age, and fork at acute angles,
    // their branches ascending: leafy from near the ground to an even top
    trunks: 15,
    plantVary: { size: 0.24, stems: 0.35, girth: 0.12, splay: 0.3 }, // ankle-high on a dry bank, knee-high in the shade
    trunkSplayDeg: 13,
    rootCrownRadius: 0.15,   // the shoots come up a few centimetres apart along the rhizome
    stemVary: 0.3,
    firstForkHeight: 0.04,
    armLength: 0.105,
    armFalloff: 0.84,
    forkGenerations: 4,
    branchiness: 0.78,
    forkSpread: 24,
    forkTriChance: 0.08,
    curlUp: 0.4,
    armBend: 11,
    gnarliness: 13,
    continuationKink: 10,
    forkRadiusKeep: 0.76,
    fineEnds: 0.82,
    trunkRadius: 0.0024,     // V. myrtillus: many green angular stems a few millimetres across
    trunkFlare: 1.15,
    branchRepel: 0.5,
    minRadius: 0.0012,
    radialSegs: 5,
    segCurveRes: 3,
    tileWorldSize: 0.35,
    windWeightScale: 0.22,
  },
};
