// English oak (Quercus robur), the pedunculate oak — Europe's great oak, 20-40 m. Open-grown it carries a broad,
// irregular, spreading crown, often as wide as tall, on a short, massive trunk that divides low into a few heavy,
// twisting limbs; the lower ones reach out near-horizontally, all of them kinked and sweeping back up at their ends.
// Leaves 7-14 cm, deeply cut into four to six pairs of rounded lobes, two small ear-lobes (auricles) at the base on
// a very short stalk, crowded toward the shoot tips. Bark grey-brown, deeply fissured into long rough plates. Acorns
// on long stalks (the "pedunculate"). Textures made from photographs of the real tree
// (scripts/texture/recipes/english_oak_*.json).

import { broadleafControls } from './broadleaf-controls.js';

export const englishOak = {
  name: 'English Oak',
  latin: 'Quercus robur',
  synonyms: ['Quercus pedunculata'],   // another name it is tagged under
  bark: 'english_oak_albedo.png',
  leaf: 'english_oak_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.18,  // the bark tile covers 1.18 m of real bark at its true scale (bark_tile_from_photo.py)
  // moss on the root flare and up the shaded furrows (Hypnum on the north and west side); an open-grown oak's bole is
  // otherwise mostly lichen (tree.js barkLayersFor)
  barkLayers: { moss: 0.3, mossHeight: 1.2 },
  controls: broadleafControls,
  // Hand-built acorns (scripts/bake_tree_fruit.py english_oak): two on a 5 cm peduncle, summer green.
  // Drawn at 2.5x: the LOD0 leaf cards are about four times a real leaf, so the fruit keeps near its real
  // proportion to the leaves (at true size it vanishes among them).
  fruit: { mesh: 'english_oak_acorns.glb', perBranch: 1, scale: 2.5, chance: 0.5, startFrac: 0.55, maxCount: 60, scaleVar: 0.15, tiltVar: 15 },
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.3, clusterSizeVar: 0.3, clusterQuads: 2,
    tint: 0xdfe8c8, leavesPerBranch: 24, size: 0.64, sizeVar: 0.2, downAngle: 50, bend: 0,
    startFrac: 0.3,    // crowded toward the shoot tips
    trunkClearRadius: 1.0,
    lengthScaled: 1,   // leaves spaced evenly along every shoot: no pile on the short upper shoots
  },
  params: {
    scale: 17, scaleV: 3, levels: 3, ratio: 0.04, ratioPower: 1.3,
    baseSize: 0.26, shape: 2 /* hemispherical: broad, the low limbs longest */, flare: 0.8, attractionUp: 0.45,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  L1 limb  L2 twig  L3
    length:    [1.0,  0.5,     0.3,     0.2],  lengthV: [0.0, 0.14, 0.12, 0.08],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [12, 8, 5, 3],
    curve:     [6,    18,      26,      0],    curveBack: [0, -10, 0, 0],
    curveV:    [16,   60,      70,      60],   // kinked, twisting limbs
    downAngle: [0,    60,      55,      50],   downAngleV: [0, 16, 20, 20],
    downAngleProgress: [0, -20, 0, 0],         // near-horizontal low limbs, the upper ones climbing
    rotate:    [0,    140,     140,     140],  rotateV: [0, 30, 30, 30],
    branches:  [0,    36,      24,      0],    radialSegments: [14, 10, 6, 4],
    // a twig every 30 cm along a limb, so a short upper limb carries a few, a long lower one many
    branchSpacing: [0, 0, 0.3, 0], branchMin: [0, 0, 2, 0],
  },
};
