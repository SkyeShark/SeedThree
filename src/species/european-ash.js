// European ash (Fraxinus excelsior) — 20-35 m, a tall, OPEN, domed crown that casts only light shade: a few
// steeply ascending limbs whose branches curve down and turn up again at their tips; branching opposite, the stout
// grey twigs tipped with black buds. Leaves pinnate, 20-35 cm, nine to thirteen toothed, pointed leaflets, crowded
// toward the shoot ends. Bark pale grey, smooth when young, later a close network of interlacing ridges. Fruit dense
// hanging bunches of single-winged keys that stay on into winter. Leaves from photographs of the real tree, the
// bark from a measured trunk (scripts/texture/recipes/european_ash_*.json).

import { shootControls } from './broadleaf-controls.js';

// Four leafy shoots at their real size, 46 to 51 cm long with six to eight feathered leaves of 26 cm,
// built from a photographed leaf (scripts/texture/compose_shoots.py, recipes/european_ash_shoots.json): [u0, v0, u1, v1] in the
// atlas, width / length, metres.
const SIZE = 0.95;
const SHOOTS = [
  [[0.00488, 0.50488, 0.49512, 0.95898], 1.0791, 0.917, 0.254], [[0.54736, 0.50488, 0.95215, 0.99512], 0.8255, 0.946, 0.28],
  [[0.00488, 0.00488, 0.49512, 0.4624], 1.0714, 1.034, 0.273], [[0.50488, 0.00488, 0.99512, 0.4707], 1.0523, 0.884, 0.306],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const europeanAsh = {
  name: 'European Ash',
  latin: 'Fraxinus excelsior',
  bark: 'european_ash_albedo.png',
  leaf: 'european_ash_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1,  // the tile covers 1 m of a measured bark in this species' colour (bark_from_scan.py, recipes/european_ash_bark.json)
  // moss on the foot and the shaded ridges: its base-rich, net-ridged bark is among Europe's best for bryophytes (JNCC
  // Report 483; the most moss-colonised street tree in Wroclaw) (tree.js barkLayersFor)
  barkLayers: { moss: 0.38, mossHeight: 1.4 },
  controls: shootControls,
  // Hand-built key bunches (scripts/bake_tree_fruit.py european_ash).
  fruit: { mesh: 'european_ash_keys.glb', perBranch: 1, scale: 1.15, chance: 0.45, startFrac: 0.6, maxCount: 150, scaleVar: 0.15, tiltVar: 12 },
  foliage: {
    transmit: [0.151, 0.225, 0.014], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.5, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each, half turned to the sky. No tint: the picture
    // has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, bend: 0,
    fullness: 4, startFrac: 0.2, crowd: 0.5, downAngle: 46, downAngleV: 14, droop: 10, droopV: 10,
    whorlSize: 2, rotate: 90, rotateV: 12,   // opposite, decussate
    trunkClearRadius: 1.0,
    lengthScaled: 1,   // shoots spaced evenly along every twig: no pile on the short upper ones
  },
  params: {
    scale: 24, scaleV: 4, levels: 4, ratio: 0.026, ratioPower: 1.3,
    baseSize: 0.19, shape: 8, crown: [0.8, 1, 0.94, 0.86, 0.63, 0.18] /* its outline from foot to top, off photographs: an open-grown ash's tall dome */, flare: 0.6, foot: { height: 0.9, spread: 0.42, ribs: 0.82, roots: 7 }, attractionUp: 0.55,
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  limb     bough    twig
    length:    [1.0,  0.37,    0.26,    0.3], lengthV: [0.0, 0.03, 0.08, 0.06],
    lengthAbsolute: [null, null, null, 0.7], lengthAbsoluteV: [0, 0, 0, 0.16], lengthMin: [0, 0, 1.08, 0.39],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [16, 8, 3, 2],
    curve:     [3,    -8,      -24,     -8],    curveBack: [0, 18, 40, 0],   // branches dip, then turn up at the tips
    curveV:    [8,    30,      30,      30],
    downAngle: [0,    74,      60,      58],   downAngleV: [0, 10, 14, 14],
    downAngleProgress: [0, -42, 0, 0],         // the low limbs spread, the upper ones climb steeply
    rotate:    [0,    137,     90,      90],   rotateV: [0, 20, 8, 8],
    whorlSize: [1,    1,       2,       2],    // boughs and twigs in opposite pairs, decussate
    branches:  [0,    36,      18,      8],    radialSegments: [14, 8, 4, 3],
    // a pair of boughs every 1.1 m along a limb and of twigs every 72 cm along a bough: the ash's open crown, so that a short
    // upper limb carries a few, a long lower one many
    branchSpacing: [0, 0, 0.55, 0.36], branchMin: [0, 0, 2, 2], branchStart: [0, null, 0.14, 0.12], branchEnd: [1, 0.97, 0.98, 0.98],
  },
};
