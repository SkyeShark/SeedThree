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
  barkLayers: { moss: 0.3, mossHeight: 1.1 },
  controls: shootControls,
  // Hand-built key bunches (scripts/bake_tree_fruit.py european_ash).
  fruit: { mesh: 'european_ash_keys.glb', perBranch: 1, scale: 1.15, chance: 0.45, startFrac: 0.6, maxCount: 580, scaleVar: 0.15, tiltVar: 12 }, // (so many attempts: most of its twigs stand too steep for a bunch to hang from)
  foliage: {
    transmit: [0.151, 0.225, 0.014], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 2, clusterSize: 1.5, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each, half turned to the sky. No tint: the picture
    // has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, bend: 0,
    fullness: 4.2, startFrac: 0.2, crowd: 0.5, downAngle: 46, downAngleV: 14, droop: 10, droopV: 10,
    whorlSize: 2, rotate: 90, rotateV: 12,   // opposite, decussate
    trunkClearRadius: 1.0,
    lengthScaled: 1,   // shoots spaced evenly along every twig: no pile on the short upper ones
  },
  params: {
    youth: { flowers: 0.33 }, // (keys from its thirtieth year on: core/grow-up.js)
    scale: 24, scaleV: 4, levels: 4, ratio: 0.026, ratioPower: 1.35,
    baseSize: 0.14, shape: 8, crown: [0.78, 1, 0.98, 0.9, 0.7, 0.28] /* its outline from foot to top, off photographs: an open-grown ash's tall dome */, flare: 0.6, foot: { height: 0.9, spread: 0.42, ribs: 0.82, roots: 7 }, attractionUp: 0.6,
    // The trunk goes out at a third to a half of the height into two or three steep stems; five to seven limbs leave it below them, dip and turn up at their ends.
    parting: { starts: [0.17, 0.25], ends: [0.32, 0.46], into: [2, 3], more: 1, share: [0.7, 1.6], again: [[0.18, 0.34], [0.46, 0.62], [0.72, 0.84]], angle: 44, angleV: 12, uneven: 0.4, keep: 0.86, clear: 3 },
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  limb     bough    twig
    length:    [1.0,  0.48,    0.18,    0.3], lengthV: [0.0, 0.05, 0.05, 0.06],
    lengthAbsolute: [null, null, null, 0.7], lengthAbsoluteV: [0, 0, 0, 0.16], lengthMin: [0, 0, 1.08, 0.39],
    lengthScaleBase: [1, 1, 1.6, 1], lengthScaleTip: [1, 1, 0.6, 1],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [16, 8, 4, 1], bendEvery: [null, 1.7, 0.9, null],
    curve:     [3,    30,      16,      -8],    curveBack: [0, -44, -36, 0],
    curveV:    [8,    28,      28,      30], wander: [0.25, 0.4, 0.35, 0], swing: [7, 0, 0, 0],
    downAngle: [0,    64,      56,      58],   downAngleV: [0, 8, 14, 14],
    downAngleProgress: [0, -48, 0, 0],
    rotate:    [0,    137,     90,      90],   rotateV: [0, 24, 8, 8],
    whorlSize: [1,    1,       2,       2],    // boughs and twigs in opposite pairs, decussate
    branches:  [0,    8,       18,      8],    radialSegments: [14, 8, 4, 3],
    // a pair of boughs every 1.4 m along the limbs and of stout twigs every 90 cm along a bough: the ash's open crown
    branchSpacing: [0, 0, 0.72, 0.46], branchMin: [0, 0, 2, 2], branchStart: [0, 0.2, 0.24, 0.2], branchEnd: [1, 0.97, 0.98, 0.98],
  },
};
