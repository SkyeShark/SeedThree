// London plane (Platanus x hispanica) — the great street tree of European cities, 25-35 m: a tall straight trunk
// under a broad, high, irregular dome of big limbs that climb and then arch out, their ends sweeping down. Leaves
// large (12-25 cm), palmate, three to five pointed lobes with a few big teeth, glossy above. Bark famous for flaking
// away in jigsaw plates, leaving a camouflage of grey-brown, olive and cream. Fruit balls of achenes about 3 cm across,
// usually two strung on one long hanging stalk, through the winter. Leaves from photographs of the real tree, the
// bark from a measured trunk (scripts/texture/recipes/london_plane_*.json).

import { shootControls } from './broadleaf-controls.js';

// Four leafy shoots at their real size, 52 to 63 cm long with eight to eleven leaves of 15 to 16 cm,
// built from a photographed leaf (scripts/texture/compose_shoots.py, recipes/london_plane_shoots.json): [u0, v0, u1, v1] in the
// atlas, width / length, metres.
const SIZE = 0.82;
const SHOOTS = [
  [[0.00488, 0.50488, 0.49512, 0.85107], 1.4153, 0.794, 0.298], [[0.5293, 0.50488, 0.97021, 0.99512], 0.8994, 0.933, 0.362],
  [[0.00488, 0.00488, 0.49512, 0.37256], 1.333, 0.754, 0.399], [[0.50488, 0.00488, 0.99512, 0.34863], 1.427, 0.818, 0.32],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const londonPlane = {
  name: 'London Plane',
  latin: 'Platanus × hispanica',
  // other names the tree is tagged under (OpenStreetMap counts them separately: together the most mapped street tree)
  synonyms: ['Platanus × acerifolia', 'Platanus acerifolia', 'Platanus × hybrida', 'Platanus hispanica', 'Platanus hybrida'],
  bark: 'london_plane_albedo.png',
  leaf: 'london_plane_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.1,  // the tile covers 1.1 m of a measured bark in this species' colour (bark_from_scan.py, recipes/london_plane_bark.json)
  barkLayers: { young: 0.9, youngBelow: [0.006, 0.02], youngColor: [0.15, 0.115, 0.075] }, // (the boughs stay as pale as they are: only the twigs are brown)
  controls: shootControls,
  // Hand-built fruit balls (scripts/bake_tree_fruit.py london_plane): two on a long hanging stalk.
  fruit: { mesh: 'london_plane_balls.glb', perBranch: 1, scale: 1.15, chance: 0.5, startFrac: 0.5, maxCount: 150, scaleVar: 0.15, tiltVar: 10 },
  foliage: {
    transmit: [0.158, 0.23, 0.033], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 2, clusterSize: 1.5, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a side shoot with its leaves at life size, one plane each, half turned to the sky. No tint: the picture
    // has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, bend: 0,
    fullness: 6.15, startFrac: 0.06, crowd: 0.2, downAngle: 50, downAngleV: 16, droop: 14, droopV: 10, level: 0.25,
    trunkClearRadius: 1.1,
    lengthScaled: 1,   // shoots spaced evenly along every twig: no pile on the short upper ones
  },
  params: {
    youth: { flowers: 0.25 }, // (balls from its fifteenth year on: core/grow-up.js)
    scale: 24, scaleV: 4, levels: 4, ratio: 0.03, ratioPower: 1.4,
    baseSize: 0.12, shape: 8, crown: [0.76, 0.98, 1, 0.94, 0.76, 0.34] /* its outline from foot to top, off photographs */, flare: 0.6, foot: { height: 0.95, spread: 0.5, ribs: 0.9, roots: 8 }, attractionUp: 0.3,
    // A clear, stout trunk that goes out a third or two fifths of the way up into three to five great, sinuous, steep stems, side by side; six to eight long limbs leave it below
    // them, reach out level and hang at their ends.
    parting: { starts: [0.17, 0.25], ends: [0.3, 0.44], into: [3, 5], more: 1, share: [0.6, 1.6], again: [[0.24, 0.4], [0.54, 0.7]], angle: 38, angleV: 16, uneven: 0.5, keep: 0.88, clear: 3 },
    baseSplits: 0, baseSplitAngle: 0,
    //          trunk  limb     bough    twig
    length:    [1.0,  0.46,    0.2,     0.3], lengthV: [0.0, 0.06, 0.05, 0.06],
    lengthAbsolute: [null, null, null, 0.95], lengthAbsoluteV: [0, 0, 0, 0.2], lengthMin: [0, 0, 1.5, 0.52],
    lengthScaleBase: [1, 1, 1.6, 1], lengthScaleTip: [1, 1, 0.55, 1],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [16, 8, 4, 1], bendEvery: [null, 1.9, 0.9, null],
    curve:     [3,    26,      34,      -8],    curveBack: [0, -14, 0, 0],
    curveV:    [10,   40,      46,      40], wander: [0.3, 0.55, 0.46, 0], swing: [8, 0, 0, 0],
    downAngle: [0,    70,      55,      58],   downAngleV: [0, 10, 16, 14],
    downAngleProgress: [0, -60, 0, 0],
    rotate:    [0,    137,     137,     137],  rotateV: [0, 24, 24, 20],
    branches:  [0,    11,      18,      8],    radialSegments: [16, 9, 4, 3],
    // a bough every 66 cm along the limbs and a twig every 52 cm along a bough
    branchSpacing: [0, 0, 0.66, 0.52], branchMin: [0, 0, 2, 2], branchStart: [0, 0.2, 0.26, 0.24], branchEnd: [1, 0.97, 0.98, 0.98],
  },
};
