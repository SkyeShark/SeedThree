// Lion's mane, bearded tooth, monkey's head (Hericium erinaceus), on beeches, oaks, maples and walnuts, where a limb has broken off or a wound has let the rot in: on old standing trees and dead trunks, often
// high up, and on fallen logs, in late summer and autumn. A white knob swells to one ball as large as a fist or a head, seldom with a second beside it, all covered with soft spines that hang plumb: short on the
// young one, which looks like a sponge, long as a finger on the old. It yellows from the top down and every spine from its tip, and ends brown.
//
// It grows from wood only. The ball and its spines: core/mane-fungi.js; the wood and where on it each stands: core/mushroom-bed.js; its skins are cut from photographs of every age (scripts/texture/recipes/lions_mane.json).
import { mushroomControls, mushroomAdvanced, grown } from './mushroom-controls.js';

// The skins (scripts/texture/mushroom_skins.py prints them): where each is in the picture, how large it is in life (mm)
const q = (uv, mm) => ({ uv, mm });
const PIECES = {
  ball: { young: [q([0, 0.63636, 0.25, 1], [100, 100])], white: [q([0.25, 0.63636, 0.5, 1], [128, 128])], cream: [q([0.5, 0.63636, 0.75, 1], [150, 150])], old: [q([0.75, 0.63636, 1, 1], [150, 150])] },
  comb: { white: [q([0.00098, 0.36506, 0.15527, 0.63494], [40, 46]), q([0.15723, 0.36506, 0.31152, 0.63494], [36, 34])], cream: [q([0.31348, 0.36506, 0.49902, 0.63494], [58, 44]), q([0.50098, 0.36506, 0.62402, 0.63494], [38, 28])], old: [q([0.62598, 0.36506, 0.81152, 0.63494], [44, 44]), q([0.81348, 0.36506, 0.93652, 0.63494], [24, 40])] },
  end: { all: [q([0.25, 0.18182, 0.375, 0.36364], [240, 240]), q([0, 0, 0.25, 0.36364], [340, 340])] },
};
const FROM = ['trunk', 'log', 'stump'];

export const lionsMane = {
  name: "Lion's Mane",
  latin: 'Hericium erinaceus',
  category: 'shrub',
  bark: 'american_beech_albedo.png', deadBark: 'bristlecone_wood_albedo.png', // (and what its bark has left bare)
  barkLayers: { grime: 0.5 },
  leaf: 'forest_litter_albedo.png',
  biome: 'temperate',
  groundTexture: 'forest_floor_albedo.png', // (the app sets it on the floor of a wood)
  tileWorldSize: 0.6,
  plantSink: 0,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  controls: mushroomControls({
    from: FROM, size: [0.4, 2], most: 12,
    extra: [
      grown('spineLength', 'Length of its spines', 0.3, 2, 0.05, 1),
      grown('cushions', 'Made of several cushions', 0, 1, 0.05, 0.6),
      grown('yellowing', 'Yellowing', -0.4, 0.4, 0.05, 0),
    ],
  }),
  advancedControls: mushroomAdvanced({ from: FROM, room: false }),
  bloomStalks: {
    map: 'lions_mane', at: 'bed', flesh: 0.08, colours: ['all'], pieces: PIECES,
    head: {
      form: 'mushroom', kind: 'mane',
      // [age, half its width (mm), half its height, how far it stands out from the bark, how long its spines are (mm)]
      growth: [[0, 6, 6, 9, 0.6], [0.2, 20, 19, 30, 2], [0.4, 38, 36, 55, 6], [0.6, 54, 49, 76, 15], [0.8, 65, 56, 88, 27], [1, 70, 58, 92, 38]],
      uneven: 0.06, combs: 1300, comb: 3.7,
    },
  },
  foliage: {
    kind: 'litter', litter: 16, clusterSize: 0.1, alphaTest: 0.45, tint: 0xffffff, transmit: [0.3, 0.2, 0.1], underside: 1, flutterScale: 0,
    growth: 0.66, mixedAges: 0.5, headSize: 1, sizeVary: 0.3, spineLength: 1, cushions: 0.6, yellowing: 0,
  },
  params: {
    bed: { on: 'trunk', amount: 3, room: 0.13, tuft: [2, 2], tufts: 0, thick: 0.17, long: 1.6, high: 0.45, tall: 1.5, from: 0.3, to: 0.86, stubs: 2, bark: 0.95, sides: [35, 100], face: 0.42, twigs: 2 },
    radialSegs: 5, windWeightScale: 0, tileWorldSize: 0.6,
  },
};
