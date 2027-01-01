// Eastern redbud (Cercis canadensis) — a small tree of wood edges, stream banks and the understorey of eastern North
// America, 5-9 m, open-grown often wider than high. The trunk divides a metre or less above the ground into a few leaning
// stems; limbs fan out from them, the low ones nearly level, the upper ones climbing, into a broad, rounded or
// flat-topped crown. Twigs zigzag from leaf to leaf; the leaves are heart-shaped, 7-13 cm, a little bluish, alternate in
// two ranks, and hang from long stalks. Bark dark and scaly, warm reddish-brown where it peels. Bunches of flat, papery
// pods hang from the older wood all summer. In early spring, before the leaves, rosy-pink flowers open in clusters
// straight on the old wood, along twigs and limbs and on the stems themselves (the Flowers control). Textures cut from
// photographs of the real tree (scripts/texture/recipes/eastern_redbud_*.json), pods built by hand
// (scripts/bake_tree_fruit.py eastern_redbud).

import { broadleafControls } from './broadleaf-controls.js';

// The leaf atlas (compose-leaf-atlas.mjs output, three.js UV, v up): the summer leaf at the left, large enough to hold
// its green in the far mips; at the right, well away from it, three pictures of flower clusters. Slots at --size 1024,
// each piece `fit`: leaf 0,0,640,832, twig 720,0,304,376, wood 720,376,304,352, loose 720,728,304,296 (the leaf graded
// first: grade_leaf.py 0.052 0.105 0.054); then dilate-alpha --passes 6 --fill, derive-pbr --strength 2.5,
// derive-translucency, derive-leaf-roughness --gloss 0.62, and the flowers' side of the translucency map turned down
// (grade-atlas-rect --rect 0.70313,0,1,1 --pull 0 --gamma 1 --gain 0.12): what comes through a card takes the leaf's green.
const ATLAS = {
  leaf: [0.00781, 0.19531, 0.61719, 0.96387],  // aspect 0.7929
  twig: [0.71094, 0.64063, 0.99219, 0.99219],  // aspect 0.8
  wood: [0.75, 0.29688, 0.95313, 0.625],       // aspect 0.619
  loose: [0.72949, 0.00781, 0.97363, 0.28125], // aspect 0.8929
};

const LEAF_SIZE = 0.14; // m, stalk included: a blade 11 cm across

// Early spring: no leaves, no pods, and flowers straight on the wood of every order. The clusters take the leaves' places
// on the shoots, nearly in proportion to each one's length: a twig wears a sleeve of them, a spur a few centimetres long
// on a limb or a stem one or two in a ball. Each picture is a stretch of twig with its flowers all round it, so the cards
// lie along the shoot, crossed. A cluster's pose is its own: the leaf dials (angle, start, size variation, crossed
// planes) leave it alone.
function inBloom(leaves) {
  const k = leaves.size / LEAF_SIZE; // the leaf size dial still counts
  const along = { chance: 1, sizeVar: 0.2, startFrac: 0, downAngle: 22, downAngleV: 14, droop: 0, quads: 2, enabled: true };
  const bloom = {
    ...leaves, flowers: true, leafUV: ATLAS.wood, size: 0.086 * k, widthRatio: 0.619, taper: 0, droop: 0, level: 0, trunkClearRadius: 0,
    leavesPerBranch: leaves.leavesPerBranch > 0 ? 6 : 0, lengthScaled: 0.85,
    accents: [
      { ...along, uv: ATLAS.twig, widthRatio: 0.8, perBranch: 3, size: 0.084 * k },
      { ...along, uv: ATLAS.loose, widthRatio: 0.893, perBranch: 4, size: 0.058 * k, downAngle: 40, quads: 1 },
    ],
  };
  for (const [key, value] of Object.entries({ downAngle: 14, downAngleV: 10, startFrac: 0, sizeVar: 0.18, quads: 2 })) {
    Object.defineProperty(bloom, key, { get: () => value, set() {}, enumerable: true, configurable: true });
  }
  return bloom;
}

const flowers = {
  key: 'flowers', name: 'Flowers', dropdown: { Off: 0, On: 1 },
  get: (s) => (s.foliage?.leafUV === ATLAS.wood ? 1 : 0),
  set: (s, v) => { if (!Number(v)) return; s.fruit = null; if (s.foliage) s.foliage = inBloom(s.foliage); },
};

// The stems lean and their limbs climb on past them: the tree stands about half as high again as `scale`.
const ABOVE_SCALE = 1.49;
const RANGES = { // where the shared dials' own do not hold this small, fine-twigged tree
  height: { min: 4, max: 10, get: (s) => Math.round(s.params.scale * ABOVE_SCALE * 10) / 10, set: (s, v) => { s.params.scale = v / ABOVE_SCALE; } },
  levels: { min: 3, max: 4 }, branchDensity: { min: 20, max: 100 }, leafSize: { min: 0.06, max: 0.3, step: 0.01 },
};

export const easternRedbud = {
  name: 'Eastern Redbud',
  latin: 'Cercis canadensis',
  bark: 'eastern_redbud_albedo.png',
  leaf: 'eastern_redbud_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.03,    // the bark tile covers 1.03 m of real bark at its true scale (bark_tile_from_photo.py)
  impostorSupersample: 3, // flower clusters finer than the bake's texels: at three times the resolution they land as coverage
  impostorMinGain: 1,     // LOD0's own density: thinned to match LOD2, the crown's loose shelves broke into holes
  controls: [...broadleafControls.map((c) => ({ ...c, ...RANGES[c.key] })), flowers],
  crossedLod2Cards: true,
  // Pods built by hand (scripts/bake_tree_fruit.py eastern_redbud): eight to a bunch, at their real size.
  fruit: { mesh: 'eastern_redbud_pods.glb', perBranch: 1, chance: 0.4, startFrac: 0, maxCount: 140, scaleVar: 0.15, tiltVar: 9, outside: 0.75 },
  foliage: {
    transmit: [0.54, 0.314, 0.042], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 4, clusterSize: 0.3, clusterSizeVar: 0.2, clusterQuads: 1,
    leafUV: ATLAS.leaf,
    mergeExportPiles: true, // GLB export: the three pictures of flowers write one leaves primitive (export-glb.js)
    // No tint: the picture has the colour a real redbud leaf reflects, and the flowers beside it stay pink.
    tint: 0xffffff, leavesPerBranch: 17, size: LEAF_SIZE, sizeVar: 0.22, widthRatio: 0.793, quads: 1, taper: 0,
    startFrac: 0.06, downAngle: 66, downAngleV: 12, droop: 52, droopV: 15, bend: 0,
    level: 0.34,           // two ranks along the twig; the blades hang, half turned to the sky
    lengthScaled: 1,       // leaves in proportion to each shoot's length: a spur carries one at most
    trunkClearRadius: 0.4, // the stems stand clear in the lower crown
  },
  params: {
    youth: { flowers: 0.16, side: 1.3 }, // (it flowers from its fifth year on: core/grow-up.js)
    scale: 7 / ABOVE_SCALE, scaleV: 0.4, levels: 4, ratio: 0.028, ratioPower: 1.12,
    baseSize: 0.1, shape: 3, flare: 0.4,
    // One short trunk, four stems from its head, one or two nearly upright, the others leaning out, all climbing a little
    // steeper as they go.
    trunkForkHeight: 0.19, trunkForkCount: 4, trunkForkAngle: 32, trunkForkAngleV: 11,
    trunkForkRadiusKeep: 0.52, trunkForkBaseTaper: 0.1, trunkForkFlareScale: 0.96,
    decurrentTrunk: true, decurrentTrunkExtension: 0.015,
    // Limbs lift toward the light, boughs and twigs are weighed down toward the level: loose shelves under a rounded top.
    attractionUp: 0.6, attractionUpMinLevel: 1,
    forceDir: { x: 0, y: -1, z: 0 }, forceStrength: 0.05, forceMinLevel: 1, forceLevelScale: [0, 0.5, 1, 1.5],
    // Side shoots of every length between a spur and a full limb: lengths are drawn far to either side of their mean and
    // held between lengthMin and lengthMax. About half the limbs reach the crown's edge, the rest fill it, and a tenth or
    // two stay spurs, a few centimetres of old wood that carries flowers and pods. Limbs grow shorter toward a stem's top,
    // so the heads of the stems close to one rounded outline.
    //          stem   L1 limb  L2 bough  L3 twig
    length:    [1.0,   0.52,    0.38,     0.4],  lengthV: [0, 0.62, 0.52, 0.2],
    lengthMin: [0,     0.12,    0.05,     0.04], lengthMax: [null, 2.2, 1.3, 0.55],
    lengthScaleBase: [1, 1.0, 1.15, 1.2], lengthScaleTip: [1, 0.55, 0.7, 0.75],
    taper:     [1.0,   1.0,     1.0,      1.0],
    curveRes:  [22,    6,       3,        2],
    curve:     [-20,   6,       4,        0],
    curveBack: [0,     0,       0,        0],   curveV: [30, 55, 50, 30],
    zigzagAngle: [4,   6,       8,        15],  zigzagAngleV: [3, 4, 4, 5], // crooked wood, zigzag twigs
    downAngle: [0,     52,      46,       48],  downAngleV: [0, 10, 9, 10],
    downAngleProgress: [0, -20, -6, 0],         // the low limbs nearly level, the upper ones climbing
    rotate:    [0,     137,     150,      170], rotateV: [0, 18, 25, 18],
    branches:  [0,     62,      12,       10],  radialSegments: [12, 6, 4, 3],
    branchStart: [0, 0.17, 0.1, 0.05], branchEnd: [1, 1, 1, 1],
    branchDistPower: [1, 0.8, 0.92, 0.95], branchJitter: [0, 0.02, 0.015, 0.015],
    // A bough every 19 cm along a limb, a twig every 13 cm along a bough: short ones carry few, long ones many.
    branchSpacing: [0, 0, 0.19, 0.13], branchMin: [0, 0, 1, 1],
  },
};
