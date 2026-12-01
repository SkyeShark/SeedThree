// Common lime (Tilia x europaea) — the hybrid of the small- and large-leaved limes, Europe's most planted avenue
// lime, 25-40 m: a tall, narrowly domed crown on a long trunk often ringed by burrs and sprouts, its limbs climbing
// steeply, the lower branches hanging. Leaves broad and heart-shaped (6-12 cm) with an oblique base and a short
// point, finely toothed, dull green. Bark grey, in a network of shallow fissures. Fruit downy nutlets, four or so to
// a cyme beneath a long pale bract. Leaf made from a photograph of the real tree
// (scripts/texture/recipes/common_lime_single.json); the bark tile is the small-leaved lime's, since the hybrid's
// grey, net-ridged bark is the same and no clean public-domain photograph of its trunk was to be had.

import { broadleafControls } from './broadleaf-controls.js';

export const commonLime = {
  name: 'Common Lime',
  latin: 'Tilia × europaea',
  synonyms: ['Tilia × vulgaris', 'Tilia × intermedia', 'Tilia europaea'],   // other names it is tagged under
  bark: 'small_leaved_lime_albedo.png',
  leaf: 'common_lime_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.18,  // the bark tile covers 1.18 m of real bark at its true scale (bark_tile_from_photo.py)
  controls: broadleafControls,
  // Hand-built bracts (scripts/bake_tree_fruit.py common_lime): four larger nutlets under a long bract.
  // Drawn at 2.5x: the LOD0 leaf cards are about four times a real leaf, so the fruit keeps near its real
  // proportion to the leaves (at true size it vanishes among them).
  fruit: { mesh: 'common_lime_bracts.glb', perBranch: 1, scale: 2.5, chance: 0.5, startFrac: 0.5, maxCount: 60, scaleVar: 0.15, tiltVar: 15 },
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.2, clusterSizeVar: 0.3, clusterQuads: 2,
    tint: 0xdfe8c8, leavesPerBranch: 14, size: 0.72, sizeVar: 0.18, downAngle: 62, bend: 0,
    whorlSize: 2, rotate: 0, rotateV: 45,   // two flat ranks along the twig
    trunkClearRadius: 0.9,
    lengthScaled: 1,
  },
  params: {
    scale: 22, scaleV: 3, levels: 3, ratio: 0.026, ratioPower: 1.3,
    baseSize: 0.18, shape: 7 /* tend flame: a tall dome, the longest limbs low in the crown */, flare: 0.7, attractionUp: 0.35,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  L1 limb  L2 twig  L3
    length:    [1.0,  0.52,    0.24,    0.14], lengthV: [0.0, 0.12, 0.08, 0.06],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [12, 7, 4, 3],
    curve:     [3,    14,      22,      0],    curveBack: [0, -14, 0, 0], curveV: [8, 30, 40, 40],
    downAngle: [0,    58,      60,      58],   downAngleV: [0, 12, 14, 14],
    downAngleProgress: [0, -20, 0, 0],         // steeply climbing upper limbs
    rotate:    [0,    137,     137,     137],  rotateV: [0, 20, 20, 20],
    branches:  [0,    52,      30,      0],    radialSegments: [14, 8, 6, 4],
    branchSpacing: [0, 0, 0.42, 0], branchMin: [0, 0, 2, 0],
  },
};
