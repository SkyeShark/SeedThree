// European ash (Fraxinus excelsior) — 20-35 m, a tall, OPEN, domed crown that casts only light shade: a few
// steeply ascending limbs whose branches curve down and turn up again at their tips; branching opposite, the stout
// grey twigs tipped with black buds. Leaves pinnate, 20-35 cm, nine to thirteen toothed, pointed leaflets, crowded
// toward the shoot ends. Bark pale grey, smooth when young, later a close network of interlacing ridges. Fruit dense
// hanging bunches of single-winged keys that stay on into winter. Textures made from photographs of the real tree
// (scripts/texture/recipes/european_ash_*.json).

import { broadleafControls } from './broadleaf-controls.js';

export const europeanAsh = {
  name: 'European Ash',
  latin: 'Fraxinus excelsior',
  bark: 'european_ash_albedo.png',
  leaf: 'european_ash_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.18,  // the bark tile covers 1.18 m of real bark at its true scale (bark_tile_from_photo.py)
  // moss on the foot and the shaded ridges: its base-rich, net-ridged bark is among Europe's best for bryophytes (JNCC
  // Report 483; the most moss-colonised street tree in Wroclaw) (tree.js barkLayersFor)
  barkLayers: { moss: 0.38, mossHeight: 1.4 },
  controls: broadleafControls,
  // Hand-built key bunches (scripts/bake_tree_fruit.py european_ash), drawn at 2.5x in proportion to the LOD0 leaf
  // cards (about three times a real leaf).
  fruit: { mesh: 'european_ash_keys.glb', perBranch: 1, scale: 2.5, chance: 0.45, startFrac: 0.6, maxCount: 50, scaleVar: 0.15, tiltVar: 12 },
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.5, clusterSizeVar: 0.3, clusterQuads: 2,
    tint: 0xdfe8c8, leavesPerBranch: 10, size: 1.0, sizeVar: 0.15, downAngle: 58, bend: 0,
    startFrac: 0.45,   // the big compound leaves crowd toward the shoot ends
    whorlSize: 2, rotate: 90, rotateV: 8,   // opposite, decussate leaves
    trunkClearRadius: 1.0,
    lengthScaled: 1,   // leaves spaced evenly along every shoot: no pile on the short upper shoots
  },
  params: {
    scale: 24, scaleV: 4, levels: 3, ratio: 0.026, ratioPower: 1.3,
    baseSize: 0.25, shape: 7 /* tend flame: a tall dome */, flare: 0.6, attractionUp: 0.55,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  L1 limb  L2 twig  L3
    length:    [1.0,  0.5,     0.26,    0.14], lengthV: [0.0, 0.12, 0.08, 0.06],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [12, 8, 5, 3],
    curve:     [3,    -8,      -24,     0],    curveBack: [0, 18, 40, 0],   // branches dip, then turn up at the tips
    curveV:    [8,    30,      30,      30],
    downAngle: [0,    44,      60,      58],   downAngleV: [0, 10, 14, 14],
    downAngleProgress: [0, -14, 0, 0],         // steeply ascending limbs
    rotate:    [0,    137,     90,      90],   rotateV: [0, 20, 8, 8],
    whorlSize: [1,    1,       2,       1],    // twigs in opposite pairs, decussate
    branches:  [0,    30,      20,      0],    radialSegments: [14, 8, 6, 4],
    // a twig pair every metre along a limb: the ash's open crown
    branchSpacing: [0, 0, 0.5, 0], branchMin: [0, 0, 2, 0],
  },
};
