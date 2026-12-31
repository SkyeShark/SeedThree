// Psilocybe cubensis, a mushroom of warm pastures that comes up in the grass and on the dung of cattle. A golden brown bell on a pale stalk, its margin tied to the stalk by a white veil; the cap opens to
// a dome and then to a plate, and as it does its brown draws back to the middle and leaves the rest straw yellow, cream and almost white, with flecks where the veil lay on it. The gills are pale grey at
// first; the spores that ripen on them turn them grey brown and then purple-black, and falling they blacken the ring that the veil has left on the stalk, and the caps of lower neighbours. The stalk is
// shaggy towards its foot. Wherever it is hurt it turns blue.
//
// Its shape and growth: core/mushrooms.js; its gills near by: core/mushroom-gills.js; the pasture or the cow pat it comes out of: core/mushroom-bed.js; its skins are cut from photographs
// (scripts/texture/recipes/cubensis.json).
import { mushroomControls, mushroomAdvanced, grown } from './mushroom-controls.js';

// The skins (scripts/texture/mushroom_skins.py prints them): where each is in the picture, how large it is in life (mm)
const q = (uv, mm) => ({ uv, mm });
const PIECES = {
  cap: { all: [q([0.0, 0.5625, 0.21875, 1.0], [80, 80]), q([0.23438, 0.5625, 0.45312, 1.0], [80, 80])], half: [q([0.46875, 0.67188, 0.63281, 1.0], [56, 56]), q([0.6875, 0.21875, 0.8125, 0.46875], [56, 56])], old: [q([0.0, 0.1875, 0.17188, 0.53125], [80, 80]), q([0.1875, 0.28125, 0.3125, 0.53125], [80, 80])], young: [q([0.1875, 0.0, 0.32812, 0.28125], [34, 34])] },
  under: { all: [q([0.3125, 0.3125, 0.42188, 0.53125], [70, 70])] },
  gill: { young: [q([0.69287, 0.62012, 0.7041, 0.98926], [5, 34]), q([0.71484, 0.62012, 0.72607, 0.98926], [5, 34])], all: [q([0.73682, 0.62012, 0.74805, 0.98926], [5, 34]), q([0.75879, 0.62012, 0.77002, 0.98926], [5, 34])], old: [q([0.78076, 0.62012, 0.79199, 0.98926], [5, 34]), q([0.80273, 0.62012, 0.81396, 0.98926], [5, 34])] },
  stalk: { all: [q([0.82129, 0.00195, 0.8623, 0.99805], [13, 100]), q([0.86426, 0.00195, 0.90527, 0.99805], [13, 100])], blue: [q([0.90723, 0.00195, 0.94824, 0.99805], [13, 100]), q([0.9502, 0.00195, 0.99121, 0.99805], [13, 100])] },
  veil: { all: [q([0.68848, 0.50195, 0.75293, 0.60742], [18, 12])], old: [q([0.75488, 0.50195, 0.81934, 0.60742], [18, 12])] },
  dung: { all: [q([0.46875, 0.17188, 0.6875, 0.60938], [240, 240])] },
  soil: { all: [q([0.3291, 0.14258, 0.39746, 0.2793], [28, 28])], dung: [q([0.39941, 0.14258, 0.46777, 0.2793], [28, 28])] },
};
PIECES.wart = { all: PIECES.veil.all }; // (what the veil leaves on the cap)
const PLACES = ['ground', 'dung'];

export const cubensis = {
  name: 'Psilocybe Cubensis',
  latin: 'Psilocybe cubensis',
  category: 'shrub',
  bark: 'hornbeam_branch_albedo.png', barkTint: 0x8a6a4c, // (the dead twigs between them)
  leaf: 'forest_litter_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.12,
  plantSink: 0,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  controls: mushroomControls({ from: PLACES, spread: [0.05, 1.5], most: 40, extra: [grown('bruised', 'Bruised blue (share of them)', 0, 1, 0.05)] }),
  advancedControls: mushroomAdvanced({ from: PLACES }),
  bloomStalks: {
    map: 'cubensis', at: 'bed', flesh: 0.1, pieces: PIECES,
    head: {
      form: 'mushroom', kind: 'cap',
      // [age, skin from the middle to the margin (mm), how far it has turned there (deg), shape, knob, stalk above the ground, its radius at the top, at the foot, flesh and gills (mm)]
      growth: [
        [0, 14, 166, 1.05, 0, 8, 4, 5.2, 5], [0.2, 22, 146, 1.1, 0.3, 30, 3.9, 5.2, 7], [0.4, 28, 108, 0.95, 1.5, 56, 3.8, 5.1, 8], [0.6, 32, 66, 0.95, 2.5, 80, 3.7, 5, 8], [0.8, 35, 28, 1.2, 2.5, 94, 3.6, 4.9, 7], [1, 37, -8, 1.5, 1.5, 100, 3.5, 4.8, 5.5],
      ],
      roll: 16, rim: 0.8, gills: 0.85, folds: { n: 46, short: [0.25, 0.7], flesh: 0.2, wall: 0.16 }, narrow: 2, tilt: 12, lean: 13, uneven: 0.06, wavy: 0.06, dents: 0.021, crooked: 0.06, bent: 0.2, sunk: 9, soil: 4.5, crumbs: 22, crumb: [0.25, 0.85],
      shreds: { n: 14, size: [0.5, 1.4], from: 0.08, to: 0.5 }, warts: { n: 14, size: [0.4, 1.4], high: 0.1 },
      wears: { cap: [[0, 'young'], [0.3, 'half'], [0.55, 'all'], [0.9, 'old']], gill: [[0, 'young'], [0.55, 'all'], [0.82, 'old']], veil: [[0, 'all'], [0.68, 'old']], stalk: [[0, 'all']] },
      shows: [[0, 0.8], [0.29, 1], [0.3, 0.7], [0.5, 1], [1, 1]],
      veil: { tears: 0.38, at: 0.77, long: 7.5, wide: 1.3, wave: 0.24, torn: 0.5, hem: 3.2 },
    },
  },
  foliage: {
    kind: 'litter', litter: 0, clusterSize: 0.1, alphaTest: 0.45, tint: 0xffffff, transmit: [0.3, 0.2, 0.1], underside: 1, flutterScale: 0, // (it grows in pastures: no dead leaves unless they are asked for)
    growth: 0.64, mixedAges: 0.5, headSize: 1, sizeVary: 0.35, bruised: 0.15,
  },
  params: {
    bed: { on: 'ground', amount: 9, stand: 'tufts', spread: 0.22, room: 0.06, tuft: [1, 4], tufts: 0.5, twigs: 0, wide: 0.13 },
    radialSegs: 5, windWeightScale: 0, tileWorldSize: 0.12,
  },
};
