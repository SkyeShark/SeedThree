// Flowering dogwood (Cornus florida) — the small tree of the understorey and wood edges of eastern North America, 5-8 m,
// broader than high where it stands free. A short trunk divides low into a pair of leaders; from their nodes the limbs
// set off in crosses of four, rising, and soon run out level, one tier over the other; the shoots along them turn up, so
// every tier carries one flat, wide layer of leaves with the light coming through between the tiers. Leaves opposite,
// oval, drawn out to a point, 8-14 cm, their side veins curving along the margin; they stand in pairs about the upturned
// shoots, faces to the sky, and hang a little. Mature bark is broken into small square blocks, an alligator's hide. In
// spring, before the leaves are out, every shoot ends in a bloom: four white, notched bracts, 7-10 cm across, about a
// small green button of true flowers (the Flowers control). Textures cut from photographs of the real tree
// (scripts/texture/recipes/flowering_dogwood_*.json).

import { broadleafControls } from './broadleaf-controls.js';

// The leaf atlas (compose-leaf-atlas.mjs output, three.js UV, v up): the summer leaf over the whole left half, so that it
// still fills its texels in the far mips; beside it two tufts of young leaves; at the right, away from the leaf, the
// white: a cluster of four blooms from above, and one bract with the half of the button that lies before it. No white
// bleeds into a far leaf. Slots at --size 1024, each piece `fit`: leaf 0,0,512,1024, young_a 512,0,256,384,
// young_b 512,512,256,384, blooms 768,0,256,512, bract 768,640,256,256; then dilate-alpha --passes 6 --fill,
// derive-pbr --strength 2, derive-translucency, derive-leaf-roughness --gloss 0.65, and the two white rects of the
// translucency map at two thirds (grade-atlas-rect --pull 0 --gamma 1 --gain 0.65): what comes through takes the leaf's green.
const ATLAS = {
  leaf: [0.03223, 0.00781, 0.46777, 0.99219],       // aspect 0.4425
  youngA: [0.50781, 0.63281, 0.74219, 0.88086],     // aspect 0.9449
  youngB: [0.50781, 0.13281, 0.74219, 0.35254],     // aspect 1.0667
  blooms: [0.75781, 0.50781, 0.99219, 0.79102],     // aspect 0.8276
  bract: [0.75781, 0.13281, 0.99219, 0.36523],      // aspect 1.0084
};

const LEAF_SIZE = 0.13; // m, stalk included

// The spring bloom. At the end of every shoot stands one bloom of four bract cards in a cross, each with its part of the
// button, so the leaf grammar grows it: the bracts are the shoot's "leaves" (four to a whorl, one whorl to a shoot, nearly
// square to it), and every level of detail treats them as it treats leaves. Below it lie clusters of blooms, one flat
// picture of four each, which close the tier to a sheet of white, and tufts of leaves just opening: accent cards. (The
// far meshes keep half of an accent's `chance`; at 2 the clusters stay whole.) A bloom's pose is its own: the leaf dials
// (angle, start, size variation, crossed planes) leave it alone.
function inBloom(leaves) {
  const k = leaves.size / LEAF_SIZE; // the leaf size dial still counts
  const card = { perBranch: 1, droop: 0, quads: 1, enabled: true };
  const tuft = { ...card, leafy: true, chance: 1, size: 0.05 * k, sizeVar: 0.3, startFrac: 0.55, downAngle: 34, downAngleV: 18 };
  const bloom = {
    ...leaves, flowers: true, leafUV: ATLAS.bract, size: 0.047 * k, widthRatio: 1, taper: 0, droop: 0, level: 0,
    whorlSize: 4, rotate: 45, rotateV: 20, leavesPerBranch: leaves.leavesPerBranch > 0 ? 4 : 0, lengthScaled: 0,
    accents: [
      { ...card, uv: ATLAS.blooms, widthRatio: 0.83, chance: 2, perBranch: 2, size: 0.21 * k, sizeVar: 0.2, startFrac: 0.35, downAngle: 72, downAngleV: 14 },
      { ...tuft, uv: ATLAS.youngA, widthRatio: 0.95 }, { ...tuft, uv: ATLAS.youngB, widthRatio: 1.07 },
    ],
  };
  for (const [key, value] of Object.entries({ downAngle: 76, downAngleV: 7, startFrac: 0.98, sizeVar: 0.12, quads: 1 })) {
    Object.defineProperty(bloom, key, { get: () => value, set() {}, enumerable: true, configurable: true });
  }
  return bloom;
}

const flowers = {
  key: 'flowers', name: 'Flowers', dropdown: { Off: 0, On: 1 },
  get: (s) => (s.foliage?.leafUV === ATLAS.bract ? 1 : 0),
  set: (s, v) => {
    if (!Number(v) || !s.foliage) return;
    s.foliage = inBloom(s.foliage);
    s.params.forceLevelScale[3] = 1.2; // the flowering shoots stand up steeper, so the blooms face the sky
  },
};

export const floweringDogwood = {
  name: 'Flowering Dogwood',
  latin: 'Cornus florida',
  bark: 'flowering_dogwood_albedo.png',
  leaf: 'flowering_dogwood_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.98,  // the bark tile covers 0.98 m of real bark at its true scale (bark_tile_from_photo.py)
  impostorSupersample: 2,   // small leaves for the bake's texels: at twice the resolution they land as coverage
  impostorMinGain: 0.88,    // LOD0's own density; matched to the thinner LOD2, the tiers' one layer of leaves broke into dots
  controls: [...broadleafControls, flowers],
  crossedLod2Cards: true,
  foliage: {
    transmit: [0.501, 0.512, 0.479], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 4, clusterSize: 0.22, clusterSizeVar: 0.2, clusterQuads: 1,
    leafUV: ATLAS.leaf,
    mergeExportPiles: true, // GLB export: bracts and young leaves write one leaves primitive (export-glb.js)
    // No tint: the picture has the colour a real dogwood leaf reflects, and the bracts beside it stay white.
    tint: 0xffffff, leavesPerBranch: 16, size: LEAF_SIZE, sizeVar: 0.2, widthRatio: 0.5, quads: 1, taper: 0,
    startFrac: 0.3, downAngle: 72, downAngleV: 12, droop: 32, droopV: 18, bend: 0,
    whorlSize: 2, rotate: 90, rotateV: 8,   // opposite pairs, each turned square to the last
    level: 0.7,              // the blades turn their faces to the sky: a tier is one closed layer from above
    lengthScaled: 1,         // leaves in proportion to each shoot's length
    trunkClearRadius: 0.7,   // the leaders stand clear in the lower crown
  },
  params: {
    youth: { flowers: 0.18 }, // (it flowers from its sixth year on: core/grow-up.js)
    scale: 6.0, scaleV: 0.5, levels: 4, ratio: 0.0155, ratioPower: 1.08,
    baseSize: 0.1, shape: 3, flare: 0.35,
    trunkForkHeight: 0.2, trunkForkCount: 2, trunkForkAngle: 17, trunkForkAngleV: 4,
    trunkForkRadiusKeep: 0.74, trunkForkBaseTaper: 0.12, trunkForkFlareScale: 0.96,
    decurrentTrunk: true, decurrentTrunkExtension: 0.015,
    // Every stem is drawn up (attractionUp) and weighed down (forceDir, by level): limbs and boughs come to rest level,
    // whichever way they set out, and the light shoots stand up from them.
    attractionUp: 1.9, attractionUpMinLevel: 1,
    forceDir: { x: 0, y: -1, z: 0 }, forceStrength: 0.155, forceMinLevel: 1, forceLevelScale: [0, 0.375, 1, 2.3],
    //          trunk  L1 limb  L2 bough  L3 shoot
    length:    [1.0,   0.84,    0.35,     0.2],  lengthV: [0, 0.05, 0.05, 0.03],
    lengthAbsolute: [null, null, 0.95, 0.27], lengthAbsoluteV: [0, 0, 0.12, 0.07],
    lengthMax: [null, 2.9, null, null],
    lengthScaleBase: [1, 0.79, 1.12, 1], lengthScaleTip: [1, 0.59, 0.72, 1],
    taper:     [1.0,   1.0,     1.0,      1.0],
    curveRes:  [22,    7,       3,        2],
    curve:     [-12,   4,       0,        0],
    curveBack: [0,     -4,      0,        0],   curveV: [10, 16, 20, 20],
    downAngle: [0,     52,      52,       50],  downAngleV: [0, 12, 7, 10], // a limb sets off rising and levels out
    downAngleProgress: [0, -3, -6, 0],
    rotate:    [0,     45,      90,       90],  rotateV: [0, 14, 14, 14],
    whorlSize: [1,     4,       2,        2],
    branches:  [0,     40,      12,       10],  radialSegments: [12, 6, 3, 3],
    branchStart: [0, 0.02, 0.03, 0.12], branchEnd: [1, 1, 0.98, 1],
    branchDistPower: [1, 1, 0.86, 0.7], branchJitter: [0, 0.04, 0.012, 0.012],
    branchSpacing: [0, 0, 0.25, 0.165], branchMin: [0, 0, 4, 2],
  },
};
