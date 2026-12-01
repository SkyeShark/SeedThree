// London plane (Platanus x hispanica) — the great street tree of European cities, 25-35 m: a tall straight trunk
// under a broad, high, irregular dome of big limbs that climb and then arch out, their ends sweeping down. Leaves
// large (12-25 cm), palmate, three to five pointed lobes with a few big teeth, glossy above. Bark famous for flaking
// away in jigsaw plates, leaving a camouflage of grey-brown, olive and cream. Fruit balls of achenes about 3 cm across,
// usually two strung on one long hanging stalk, through the winter. Textures made from photographs of the real tree
// (scripts/texture/recipes/london_plane_*.json).

import { broadleafControls } from './broadleaf-controls.js';

export const londonPlane = {
  name: 'London Plane',
  latin: 'Platanus × hispanica',
  // other names the tree is tagged under (OpenStreetMap counts them separately: together the most mapped street tree)
  synonyms: ['Platanus × acerifolia', 'Platanus acerifolia', 'Platanus × hybrida', 'Platanus hispanica', 'Platanus hybrida'],
  bark: 'london_plane_albedo.png',
  leaf: 'london_plane_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.18,  // the bark tile covers 1.18 m of real bark at its true scale (bark_tile_from_photo.py)
  controls: broadleafControls,
  // Hand-built fruit balls (scripts/bake_tree_fruit.py london_plane): two on a long hanging stalk.
  // Drawn at 2.5x, in proportion to the LOD0 leaf cards (about four times a real leaf).
  fruit: { mesh: 'london_plane_balls.glb', perBranch: 1, scale: 2.5, chance: 0.5, startFrac: 0.5, maxCount: 50, scaleVar: 0.15, tiltVar: 10 },
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.4, clusterSizeVar: 0.3, clusterQuads: 2,
    tint: 0xdfe8c8, leavesPerBranch: 18, size: 0.84, sizeVar: 0.2, downAngle: 55, bend: 0,
    trunkClearRadius: 1.1,
    lengthScaled: 1,   // leaves spaced evenly along every shoot: no pile on the short upper shoots
  },
  params: {
    scale: 24, scaleV: 4, levels: 3, ratio: 0.03, ratioPower: 1.3,
    baseSize: 0.17, shape: 1 /* spherical: a broad, high dome */, flare: 0.6, attractionUp: 0.3,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  L1 limb  L2 twig  L3
    length:    [1.0,  0.64,    0.26,    0.14], lengthV: [0.0, 0.14, 0.08, 0.06],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [12, 8, 4, 3],
    curve:     [3,    -10,     18,      0],    curveBack: [0, 26, 0, 0],   // limbs climb, then arch out and down
    curveV:    [10,   40,      40,      40],
    downAngle: [0,    62,      55,      58],   downAngleV: [0, 14, 14, 14],
    downAngleProgress: [0, -20, 0, 0],         // the upper limbs climb steeply
    rotate:    [0,    137,     137,     137],  rotateV: [0, 20, 20, 20],
    branches:  [0,    42,      24,      0],    radialSegments: [14, 8, 6, 4],
    // a twig every 42 cm along a limb, so a short upper limb carries a few, a long lower one many
    branchSpacing: [0, 0, 0.42, 0], branchMin: [0, 0, 2, 0],
  },
};
