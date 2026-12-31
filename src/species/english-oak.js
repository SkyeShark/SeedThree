// English oak (Quercus robur), the pedunculate oak — Europe's great oak, 20-40 m. Open-grown it carries a broad,
// irregular, spreading crown, often as wide as tall, on a short, massive trunk that divides low into a few heavy,
// twisting limbs; the lower ones reach out near-horizontally, all of them kinked and sweeping back up at their ends.
// Leaves 7-14 cm, deeply cut into four to six pairs of rounded lobes, two small ear-lobes (auricles) at the base on
// a very short stalk, crowded toward the shoot tips. Bark grey-brown, deeply fissured into long rough plates. Acorns
// on long stalks (the "pedunculate"). Leaves from photographs of the real tree, the
// bark from a measured trunk (scripts/texture/recipes/english_oak_*.json).

import { shootControls } from './broadleaf-controls.js';

// Four leafy shoots at their real size, 24 to 32 cm long with nine to twelve leaves of 9 to 12 cm,
// built from a photographed leaf (scripts/texture/compose_shoots.py, recipes/english_oak_shoots.json): [u0, v0, u1, v1] in the
// atlas, width / length, metres.
const SIZE = 0.54;
const SHOOTS = [
  [[0.00488, 0.50488, 0.49512, 0.99463], 1.0013, 0.571, 0.368], [[0.50488, 0.50488, 0.99512, 0.82715], 1.5205, 0.458, 0.333],
  [[0.02197, 0.00488, 0.47754, 0.49512], 0.9292, 0.575, 0.4], [[0.50488, 0.00488, 0.99512, 0.44727], 1.108, 0.558, 0.378],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const englishOak = {
  name: 'English Oak',
  latin: 'Quercus robur',
  synonyms: ['Quercus pedunculata'],   // another name it is tagged under
  bark: 'english_oak_albedo.png',
  leaf: 'english_oak_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.4,  // the tile covers 1.4 m of a measured bark in this species' colour (bark_from_scan.py, recipes/english_oak_bark.json)
  // moss on the root flare and up the shaded furrows (Hypnum on the north and west side); an open-grown oak's bole is
  // otherwise mostly lichen (tree.js barkLayersFor)
  barkLayers: { moss: 0.3, mossHeight: 1.2 },
  controls: shootControls,
  // Hand-built acorns (scripts/bake_tree_fruit.py english_oak): two on a 5 cm peduncle, summer green.
  fruit: { mesh: 'english_oak_acorns.glb', perBranch: 1, scale: 1.15, chance: 0.5, startFrac: 0.55, maxCount: 180, scaleVar: 0.15, tiltVar: 15 },
  foliage: {
    transmit: [0.159, 0.214, 0.028], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.3, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each, half turned to the sky. No tint: the picture
    // has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, bend: 0,
    fullness: 5.8, startFrac: 0.1, crowd: 0.6, downAngle: 50, downAngleV: 18, droop: 12, droopV: 10, level: 0.35,
    trunkClearRadius: 1.0,
    lengthScaled: 1,   // shoots spaced evenly along every twig: no pile on the short upper ones
  },
  params: {
    scale: 17, scaleV: 3, levels: 4, ratio: 0.04, ratioPower: 1.3,
    baseSize: 0.26, shape: 8, crown: [0.68, 0.97, 1, 0.9, 0.67, 0.22] /* its outline from foot to top, off photographs */, flare: 0.8, foot: { height: 1.2, spread: 0.5, ribs: 0.85, roots: 8 }, attractionUp: 0.45,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  limb     bough    twig
    length:    [1.0,  0.52,     0.3,     0.3],  lengthV: [0.0, 0.04, 0.12, 0.08],
    lengthAbsolute: [null, null, null, 0.56], lengthAbsoluteV: [0, 0, 0, 0.12], lengthMin: [0, 0, 0.75, 0.28],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [16, 8, 3, 2],
    curve:     [6,    18,      26,      -8],    curveBack: [0, -10, 0, 0],
    curveV:    [16,   60,      70,      60],   // kinked, twisting limbs
    downAngle: [0,    60,      55,      50],   downAngleV: [0, 16, 20, 20],
    downAngleProgress: [0, -20, 0, 0],         // near-horizontal low limbs, the upper ones climbing
    rotate:    [0,    140,     140,     140],  rotateV: [0, 30, 30, 30],
    branches:  [0,    36,      18,      8],    radialSegments: [14, 8, 4, 3],
    // a bough every 38 cm along a limb and a twig every 32 cm along a bough, so that a short
    // upper limb carries a few, a long lower one many
    branchSpacing: [0, 0, 0.38, 0.32], branchMin: [0, 0, 2, 2], branchStart: [0, null, 0.14, 0.12], branchEnd: [1, 0.97, 0.98, 0.98],
  },
};
