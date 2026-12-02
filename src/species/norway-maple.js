// Norway maple (Acer platanoides) — Europe's most planted street and park tree. Open-grown it carries a BROAD,
// very DENSE, rounded crown, often wider than tall, on a short clear trunk that divides into a few strong
// ascending limbs; branching is opposite, like every maple. Leaves large (10-18 cm across), five-lobed, each lobe
// ending in a few long, sharp, bristle-free points; summer green, clear yellow in autumn. Bark grey-brown, finely and
// shallowly fissured into interlacing ridges. Textures made from photographs of the real tree
// (scripts/texture/recipes/norway_maple_*.json).

import { broadleafControls } from './broadleaf-controls.js';

export const norwayMaple = {
  name: 'Norway Maple',
  latin: 'Acer platanoides',
  bark: 'norway_maple_albedo.png',
  leaf: 'norway_maple_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.18,  // the bark tile covers 1.18 m of real bark at its true scale (bark_tile_from_photo.py)
  // moss at the foot of its finely ridged, near-neutral bark (tree.js barkLayersFor)
  barkLayers: { moss: 0.25, mossHeight: 1.0 },
  controls: broadleafControls,
  // Hand-built samara clusters (scripts/bake_tree_fruit.py norway_maple): three pairs on one stalk, summer green,
  // hanging from the outer twigs as they do from June to autumn.
  // Drawn at 2.5x: the LOD0 leaf cards are about four times a real leaf, so the fruit keeps near its real
  // proportion to the leaves (at true size it vanishes among them).
  fruit: { mesh: 'norway_maple_samaras.glb', perBranch: 1, scale: 2.5, chance: 0.5, startFrac: 0.55, maxCount: 60, scaleVar: 0.15, tiltVar: 18 },
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.25, clusterSizeVar: 0.3, clusterQuads: 2,
    tint: 0xdfe8c8, leavesPerBranch: 19, size: 0.58, sizeVar: 0.18, downAngle: 52, bend: 0,
    whorlSize: 2, rotate: 90, rotateV: 6,   // opposite, decussate leaves
    trunkClearRadius: 0.9,
    lengthScaled: 1,   // leaves spaced evenly along every shoot: the short upper shoots carry fewer, no pile at the top
  },
  params: {
    scale: 15, scaleV: 2.5, levels: 3, ratio: 0.033, ratioPower: 1.3,
    baseSize: 0.12, shape: 2 /* hemispherical: the low limbs longest, a broad dome down to a short trunk */, flare: 0.6, attractionUp: 0.3,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  L1 limb  L2 twig  L3
    length:    [1.0,  0.62,    0.2,     0.14], lengthV: [0.0, 0.12, 0.08, 0.06],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [12, 7, 4, 3],
    curve:     [4,    16,      10,      0],    curveBack: [0, -6, 0, 0], curveV: [10, 34, 40, 40],
    downAngle: [0,    62,      55,      58],   downAngleV: [0, 12, 14, 14],
    downAngleProgress: [0, -18, 0, 0],         // low limbs spread wide, upper ones climb: a dome, not a flat top
    rotate:    [0,    137,     90,      90],   rotateV: [0, 20, 8, 8],
    whorlSize: [1,    1,       2,       1],    // twigs in opposite pairs, decussate, as in every maple
    branches:  [0,    44,      28,      0],    radialSegments: [14, 8, 6, 4],
    // a twig pair every 80 cm along a limb, so a short upper limb carries a few, a long lower one many
    branchSpacing: [0, 0, 0.4, 0], branchMin: [0, 0, 2, 0],
  },
};
