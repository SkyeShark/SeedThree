// American beech (Fagus grandifolia) — Maryland understory/canopy; broad low
// dome, dense fine branching, smooth silvery-grey bark, elliptical veined leaves.

import { broadleafControls } from './broadleaf-controls.js';

export const americanBeech = {
  name: 'American Beech',
  latin: 'Fagus grandifolia',
  bark: 'american_beech_albedo.png',
  leaf: 'american_beech_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.5,
  controls: broadleafControls,
  // The deepest order is a compact leaf-placement axis, not renderable wood.
  // Keeping it out of the tube mesh prevents hair-thin pendant wire silhouettes.
  terminalStemsAreGuides: true,
  // Its LOD2 cards stand as crossed pairs, as real twigs' do: a single card per leaf spray left the beech's flat, open
  // sprays at about 0.6 of LOD0's crown at the switch, bare limbs showing.
  crossedLod2Cards: true,
  // ...and keep the soft edges of its small leaves (the cards' coverage gain): LOD0's open sprays blend into every
  // pixel they touch at range, and the cards covered only about 0.67 of its crown at the switch. Where the gain starts
  // (and stays without a calibration): a bake matches it to LOD0's coverage (impostor.js calibrateCardCoverage).
  lod2CoverGain: 1.6,
  foliage: {
    mode: 'leaves', clustersPerBranch: 3, clusterSize: 1.3, clusterSizeVar: 0.3, clusterQuads: 2,
    tint: 0xd6e6b0, leavesPerBranch: 4, size: 0.42, sizeVar: 0.20,
    startFrac: 0.10, downAngle: 54, bend: 0,
    trunkClearRadius: 1.5, // keep leaves off the trunk column (height-tapered): no bush round the foot
    lengthScaled: 1,       // leaves spaced evenly along every shoot
  },
  // American beech (Fagus grandifolia), open-grown: a short bole dividing low into a
  // few ascending stems under a broad, dense, rounded crown, often as wide as it is
  // tall, on wide-spreading low limbs. Lower limbs leave nearly horizontal and bow
  // under their load; upper limbs begin oblique and finish gently ascending. Boughs
  // and short leafy shoots fill the crown evenly out to its rim, so it reads as one
  // closed dome with no tiers, piles or bunches of leaves.
  params: {
    scale: 16, scaleV: 2, levels: 4, ratio: 0.03, ratioPower: 1.3,
    // attractionUp: boughs and shoots turn up toward the light at their tips, so none
    // hangs as a curtain of leaves under a low limb.
    baseSize: 0.2, shape: 1 /* broad rounded crown */, flare: 0.6, attractionUp: 0.32,
    baseSplits: 0, baseSplitAngle: 0,
    // Open-grown, the short smooth bole divides at two or three metres into a few
    // ascending co-dominant stems; they share the scaffold quota, so their limbs
    // build one broad dome instead of tiers round a single leader.
    trunkForkHeight: 0.16, trunkForkCount: 3, trunkForkAngle: 18, trunkForkAngleV: 5,
    decurrentTrunk: true, decurrentTrunkExtension: 0.018,
    //          trunk  L1 scaffold  L2 bough  L3 short shoot
    // Boughs reach half their limb's length, so they fill the space between limbs.
    length:    [1.0,  0.58,        0.50,     0.12],
    lengthV:   [0.0,  0.10,        0.06,     0.03],
    // Terminal foliage axes stay uniformly short instead of inheriting the
    // full size range of their parent boughs.
    lengthAbsolute:  [null, null, null, 0.55],
    lengthAbsoluteV: [0,    0,    0,    0.12],
    lengthMin:       [0,    0,    0,    0.35],
    lengthMax:       [null, null, null, 0.75],
    taper:     [1.0,  1.0,         1.0,      1.0],
    curveRes:  [12,   10,          6,        4],
    // Same-sign halves form one smooth loaded bow. Low variance removes the
    // metre-scale elbows produced by the old seven-segment, high-noise limbs.
    curve:     [4,    16,          6,        3],
    curveBack: [0,    14,          4,        0],
    curveV:    [8,    16,          14,       10],
    downAngle:         [0, 72,  55, 55],
    downAngleV:        [0, 9,   7,  10],
    downAngleProgress: [0, -34, -8, 0],
    // Boughs leave a limb on alternating sides but well off one plane, so each
    // limb fills a volume of foliage rather than a flat slab seen edge-on.
    rotate:    [0,    137,         150,      180],
    rotateV:   [0,    25,          35,       12],
    branches:  [0,    27,          18,       12],
    radialSegments: [12, 9, 6, 4],
    // Irregular attachment positions, so the three stems' limbs never line up in
    // tiers; boughs only on the outer four fifths of a limb, its shaded inner part
    // bare as in a real crown, so no foliage bundles against the trunk.
    branchStart:     [0, 0.04, 0.20, 0.05],
    branchEnd:       [1, 0.94, 0.98, 0.98],
    branchDistPower: [1, 1.0,  0.90, 1.0],
    branchJitter:    [0, 0.060, 0.018, 0.015],
    // A bough every 55 cm along a limb and a shoot every 20 cm along a bough: short
    // limbs carry a few, long ones many, so no short limb ends in a ball of leaves.
    branchSpacing: [0, 0, 0.55, 0.2], branchMin: [0, 0, 2, 1],
  },
};
