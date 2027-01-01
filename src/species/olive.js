// Olive (Olea europaea) — the Mediterranean's tree, planted in the streets and squares of southern European cities,
// 6-15 m: a broad, rounded, dense crown of silvery grey-green on a short, thick trunk that twists, splits and
// hollows with age, often dividing low into several stems. Leaves small (4-10 cm), narrow and lanceolate, leathery,
// grey-green above and silvery beneath, in opposite pairs on fine shoots. Bark grey, cracked into small rough plates.
// Fruit the olive, an ovoid drupe about 2 cm, green ripening through violet to black. Textures made from photographs
// of the real tree (scripts/texture/recipes/olive_*.json; the leaf card is a shoot composed from one photographed
// leaf).

import { shootControls } from './broadleaf-controls.js';

// Four leafy shoots at their real size, 38 to 44 cm long with seven to nine side twigs of narrow leaves of 4 to 6 cm,
// built from a photographed leaf (scripts/texture/compose_shoots.py, recipes/olive_shoots.json): [u0, v0, u1, v1] in the
// atlas, width / length, metres.
const SIZE = 0.46;
const SHOOTS = [
  [[0.02393, 0.50488, 0.47607, 0.99512], 0.9223, 0.479, 0.235], [[0.57275, 0.50488, 0.92725, 0.99512], 0.7228, 0.51, 0.264],
  [[0.03174, 0.00488, 0.46777, 0.49512], 0.8893, 0.511, 0.305], [[0.50488, 0.00488, 0.99512, 0.41553], 1.1941, 0.334, 0.283],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const olive = {
  name: 'Olive',
  latin: 'Olea europaea',
  bark: 'olive_albedo.png',
  leaf: 'olive_atlas_albedo.png',
  biome: 'desert',       // Mediterranean, dry-summer: with the fig and pomegranate
  groundTexture: 'desert_ground_albedo.png',
  rockTexture: 'desert_rock_albedo.png',
  impostorSupersample: 2,   // fine foliage: the far impostor bakes at 2x so the leaves land as coverage, not as gaps
  // and takes over farther out than for a broad-leaved crown: its neighbouring views disagree on narrow leaves, and up
  // close the per-pixel view pick turned the crown into a mottled grey-blue mass
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.0, billboard: 12 },
  tileWorldSize: 1.1, // metres of real bark the tile covers
  // its card rung covered 0.91 of LOD0's crown at the switch and the grey limbs showed through it. Where the cards'
  // coverage gain starts (and stays without a calibration): a bake matches it to LOD0's (calibrateCardCoverage).
  lod2CoverGain: 1.35,
  controls: shootControls,
  // Hand-built drupes (scripts/bake_tree_fruit.py olive): two green, one turning. A fruiting olive carries its drupes in small clusters all along
  // the leafy shoots of the outer crown: tries along every shoot from a third of the way out, and the clusters open to
  // view kept (outside), not a few scattered through the crown's interior where the leaves hide them.
  fruit: {
    mesh: 'olive_drupes.glb', perBranch: 2, scale: 1.15, chance: 0.5, startFrac: 0.3, maxCount: 420, scaleVar: 0.15, tiltVar: 18,
    outside: 0.8,
  },
  foliage: {
    transmit: [0.21, 0.27, 0.117], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.0, clusterSizeVar: 0.3, clusterQuads: 2,
    // Every card is a branchlet of several shoots with its leaves at life size, one plane each. No tint: the picture has the leaf's own colour.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    tint: 0xffffff,    // (the silvery grey-green of olive foliage is in it)
    fullness: 4.6, size: SIZE, sizeVar: 0.18, quads: 1, taper: 0, startFrac: 0.08, downAngle: 46, downAngleV: 18, droop: 8, bend: 0,
    trunkClearRadius: 0.6,
    lengthScaled: 1,   // branchlets spaced evenly along every twig: no pile on the short upper twigs
    // Narrow leaves on a card that is mostly air: past mip 6 the cut fades into a screen-space dither, on the shoots and
    // on the card rung's twigs alike (leaf-cards.js, branch-cards.js). Cut at a fixed alpha, the far mips' isolated
    // leaf texels fell under it once filtered, and from about 100 m the crown was bare grey wood until the impostor
    // (baked up close, every leaf in it) turned it green again at 198 m.
    alphaDitherMip: 6, alphaDitherRange: [0.02, 0.6],
  },
  params: {
    youth: { flowers: 0.22 }, // (olives from its seventh year on: core/grow-up.js)
    // Three stems 50-75 cm through, fused at the foot into one broad trunk that parts about a metre up (ratio and flare
    // are each stem's own); a slight flare, since a full one on three leaning stems makes a foot nearly 2 m wide.
    scale: 8, scaleV: 1.5, levels: 4, ratio: 0.04, ratioPower: 1.25,
    baseSize: 0.22, shape: 1 /* spherical: a broad, rounded crown */, flare: 0.1, attractionUp: 0.3,
    baseSplits: 2, baseSplitAngle: 18,   // a short, thick trunk that divides low into several twisting stems
    //          trunk  limb     bough    twig
    length:    [1.0,  0.62,    0.32,    0.3], lengthV: [0.0, 0.14, 0.1, 0.06],
    lengthAbsolute: [null, null, null, 0.45], lengthAbsoluteV: [0, 0, 0, 0.1], lengthMin: [0, 0, 0.6, 0.24],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [14, 8, 3, 2],
    curve:     [10,   26,      24,      0],    curveBack: [0, -14, 0, 0],
    curveV:    [40,   80,      70,      50],   // gnarled, twisting wood
    downAngle: [0,    56,      52,      55],   downAngleV: [0, 16, 16, 16],
    downAngleProgress: [0, -16, 0, 0],
    rotate:    [0,    140,     140,     140],  rotateV: [0, 30, 30, 30],
    branches:  [0,    26,      20,      6],    radialSegments: [14, 8, 4, 3],
    // a bough every 38 cm along a limb and a twig every 28 cm along a bough: fine, dense shoots, fewer on the short upper limbs
    branchSpacing: [0, 0, 0.38, 0.28], branchMin: [0, 0, 2, 2], branchStart: [0, null, 0.12, 0.1], branchEnd: [1, 0.97, 0.98, 0.98],
  },
};
