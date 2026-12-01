// Walnut (Juglans regia), the common or Persian walnut — 15-25 m: a broad, rounded, spreading crown on a short
// trunk that divides low into a few big, twisting limbs; stout shoots. Leaves pinnate, 20-40 cm, five to nine
// large, smooth-edged leaflets, the terminal one biggest, aromatic. Bark silvery grey, smooth when young, later
// split by deep vertical fissures. Fruit the green husk round the nut, one to three at a shoot's tip. Textures made
// from photographs of the real tree (scripts/texture/recipes/walnut_*.json; the pinnate leaf is composed from one
// photographed leaflet).

import { broadleafControls } from './broadleaf-controls.js';

export const walnut = {
  name: 'Walnut',
  latin: 'Juglans regia',
  bark: 'walnut_albedo.png',
  leaf: 'walnut_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.18,  // the bark tile covers 1.18 m of real bark at its true scale (bark_tile_from_photo.py)
  controls: broadleafControls,
  // Hand-built husks (scripts/bake_tree_fruit.py walnut): two at a shoot tip, drawn at 2.5x in proportion to the
  // LOD0 leaf cards (about three times a real leaf).
  fruit: { mesh: 'walnut_husks.glb', perBranch: 1, scale: 2.5, chance: 0.45, startFrac: 0.75, maxCount: 50, scaleVar: 0.15, tiltVar: 12 },
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.5, clusterSizeVar: 0.3, clusterQuads: 2,
    tint: 0xdfe8c8, leavesPerBranch: 10, size: 1.05, sizeVar: 0.15, downAngle: 55, bend: 0,
    startFrac: 0.4,    // the big compound leaves crowd toward the shoot ends
    trunkClearRadius: 1.0,
    lengthScaled: 1,   // leaves spaced evenly along every shoot: no pile on the short upper shoots
  },
  params: {
    scale: 17, scaleV: 3, levels: 3, ratio: 0.036, ratioPower: 1.3,
    baseSize: 0.16, shape: 2 /* hemispherical: broad and rounded */, flare: 0.7, attractionUp: 0.4,
    baseSplits: 1, baseSplitAngle: 16,   // the short trunk often divides low into big limbs
    //          trunk  L1 limb  L2 twig  L3
    length:    [1.0,  0.6,     0.28,    0.14], lengthV: [0.0, 0.14, 0.08, 0.06],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [12, 8, 5, 3],
    curve:     [5,    20,      18,      0],    curveBack: [0, -10, 0, 0],
    curveV:    [12,   60,      50,      40],   // twisting limbs
    downAngle: [0,    60,      55,      58],   downAngleV: [0, 14, 14, 14],
    downAngleProgress: [0, -18, 0, 0],
    rotate:    [0,    140,     140,     140],  rotateV: [0, 25, 25, 25],
    branches:  [0,    34,      22,      0],    radialSegments: [14, 9, 6, 4],
    // a twig every 45 cm along a limb (stout shoots), fewer on the short upper limbs
    branchSpacing: [0, 0, 0.45, 0], branchMin: [0, 0, 2, 0],
  },
};
