// Olive (Olea europaea) — the Mediterranean's tree, planted in the streets and squares of southern European cities,
// 6-15 m: a broad, rounded, dense crown of silvery grey-green on a short, thick trunk that twists, splits and
// hollows with age, often dividing low into several stems. Leaves small (4-10 cm), narrow and lanceolate, leathery,
// grey-green above and silvery beneath, in opposite pairs on fine shoots. Bark grey, cracked into small rough plates.
// Fruit the olive, an ovoid drupe about 2 cm, green ripening through violet to black. Textures made from photographs
// of the real tree (scripts/texture/recipes/olive_*.json; the leaf card is a shoot composed from one photographed
// leaf).

import { broadleafControls } from './broadleaf-controls.js';

export const olive = {
  name: 'Olive',
  latin: 'Olea europaea',
  bark: 'olive_albedo.png',
  leaf: 'olive_single_albedo.png',
  biome: 'desert',       // Mediterranean, dry-summer: with the fig and pomegranate
  groundTexture: 'desert_ground_albedo.png',
  rockTexture: 'desert_rock_albedo.png',
  impostorSupersample: 2,   // fine foliage: the far impostor bakes at 2x so the leaves land as coverage, not as gaps
  // and takes over farther out than for a broad-leaved crown: its neighbouring views disagree on narrow leaves, and up
  // close the per-pixel view pick turned the crown into a mottled grey-blue mass
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.0, billboard: 12 },
  tileWorldSize: 1.18,  // the bark tile covers 1.18 m of real bark at its true scale (bark_tile_from_photo.py)
  // its card rung covered 0.91 of LOD0's crown at the switch and the grey limbs showed through it. Where the cards'
  // coverage gain starts (and stays without a calibration): a bake matches it to LOD0's (calibrateCardCoverage).
  lod2CoverGain: 1.35,
  controls: broadleafControls,
  // Hand-built drupes (scripts/bake_tree_fruit.py olive): two green, one turning, drawn at 2.5x in proportion to the
  // LOD0 shoot cards (about three times a real shoot). A fruiting olive carries its drupes in small clusters all along
  // the leafy shoots of the outer crown: tries along every shoot from a third of the way out, and the clusters open to
  // view kept (outside), not a few scattered through the crown's interior where the leaves hide them.
  fruit: {
    mesh: 'olive_drupes.glb', perBranch: 3, scale: 2.5, chance: 0.5, startFrac: 0.3, maxCount: 150, scaleVar: 0.15, tiltVar: 18,
    outside: 0.8,
  },
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.0, clusterSizeVar: 0.3, clusterQuads: 2,
    tint: 0xc8d0c4,    // the silvery grey of olive foliage
    leavesPerBranch: 9, size: 0.8, sizeVar: 0.18, downAngle: 50, bend: 0,
    trunkClearRadius: 0.6,
    lengthScaled: 1,   // shoots spaced evenly along every twig: no pile on the short upper twigs
    // Narrow leaves on a card that is 12 % leaf: past mip 6 the cut fades into a screen-space dither, on the shoots and
    // on the card rung's twigs alike (leaf-cards.js, branch-cards.js). Cut at a fixed alpha, the far mips' isolated
    // leaf texels fell under it once filtered, and from about 100 m the crown was bare grey wood until the impostor
    // (baked up close, every leaf in it) turned it green again at 198 m.
    alphaDitherMip: 6, alphaDitherRange: [0.02, 0.6],
  },
  params: {
    // Three stems 50-75 cm through, fused at the foot into one broad trunk that parts about a metre up (ratio and flare
    // are each stem's own); a slight flare, since a full one on three leaning stems makes a foot nearly 2 m wide.
    scale: 8, scaleV: 1.5, levels: 3, ratio: 0.04, ratioPower: 1.25,
    baseSize: 0.22, shape: 1 /* spherical: a broad, rounded crown */, flare: 0.1, attractionUp: 0.3,
    baseSplits: 2, baseSplitAngle: 18,   // a short, thick trunk that divides low into several twisting stems
    //          trunk  L1 limb  L2 twig  L3
    length:    [1.0,  0.62,    0.32,    0.16], lengthV: [0.0, 0.14, 0.1, 0.06],
    taper:     [1.0,  1.0,     1.0,     1.0],  curveRes: [12, 8, 5, 3],
    curve:     [10,   26,      24,      0],    curveBack: [0, -14, 0, 0],
    curveV:    [40,   80,      70,      50],   // gnarled, twisting wood
    downAngle: [0,    56,      52,      55],   downAngleV: [0, 16, 16, 16],
    downAngleProgress: [0, -16, 0, 0],
    rotate:    [0,    140,     140,     140],  rotateV: [0, 30, 30, 30],
    branches:  [0,    26,      26,      0],    radialSegments: [14, 9, 6, 4],
    // a twig every 32 cm along a limb: fine, dense shoots, fewer on the short upper limbs
    branchSpacing: [0, 0, 0.32, 0], branchMin: [0, 0, 2, 0],
  },
};
