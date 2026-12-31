// The chanterelle or girolle (Cantharellus cibarius and its near relatives), egg yellow all through, in loose troops in the moss and leaf litter of beech, oak, birch and spruce woods. At first a small bun
// with its margin rolled in; soon the middle sinks, the margin rises, spreads and goes in waves and lobes, and the whole becomes a funnel. It has no gills: blunt ridges, which part again and again on their
// way up, with veins across between them, run from the margin far down the stalk, and into it without a step.
//
// Its shape and growth: core/mushrooms.js; its ridges: core/mushroom-gills.js; its skins are cut from photographs (scripts/texture/recipes/chanterelle.json).
import { mushroomControls, mushroomAdvanced } from './mushroom-controls.js';

// The skins (scripts/texture/mushroom_skins.py prints them): where each is in the picture, how large it is in life (mm)
const q = (uv, mm) => ({ uv, mm });
const PIECES = {
  cap: { all: [q([0.0, 0.5625, 0.21875, 1.0], [90, 90]), q([0.21875, 0.625, 0.40625, 1.0], [90, 90]), q([0.0, 0.21875, 0.17188, 0.5625], [90, 90])], young: [q([0.42188, 0.71875, 0.5625, 1.0], [36, 36])] },
  under: { all: [q([0.5625, 0.5, 0.8125, 1.0], [90, 90])] },
  stalk: { all: [q([0.81348, 0.37695, 0.86621, 0.99805], [30, 60]), q([0.86816, 0.37695, 0.9209, 0.99805], [30, 60])] },
  soil: { all: [q([0.42285, 0.31445, 0.49121, 0.45117], [28, 28])] },
};

export const chanterelle = {
  name: 'Chanterelle',
  latin: 'Cantharellus cibarius',
  category: 'shrub',
  bark: 'hornbeam_branch_albedo.png', barkTint: 0x8a6a4c, // (the dead twigs between them)
  leaf: 'forest_litter_albedo.png',
  biome: 'temperate',
  groundTexture: 'forest_floor_albedo.png', // (the app sets it on the floor of a wood)
  tileWorldSize: 0.12,
  plantSink: 0,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  controls: mushroomControls({ spread: [0.1, 2], most: 40 }),
  advancedControls: mushroomAdvanced(),
  bloomStalks: {
    map: 'chanterelle', at: 'bed', flesh: 0.1, pieces: PIECES,
    head: {
      form: 'mushroom', kind: 'cap',
      // [age, skin from the middle to the margin (mm), how far it has turned there (deg), shape, knob, stalk above the ground, its radius at the top, at the foot, flesh and ridges (mm)]
      growth: [
        [0, 9, 128, 1, 0, 9, 4.2, 4.4, 4], [0.2, 15, 88, 1, 0, 20, 5, 4.6, 6], [0.4, 22, 34, 0.9, -1, 31, 5.8, 4.8, 7], [0.6, 30, -16, 0.7, -3, 40, 6.4, 5, 8], [0.8, 37, -42, 0.55, -6, 46, 7, 5.2, 9], [1, 43, -54, 0.5, -9, 50, 7.4, 5.4, 9],
      ],
      roll: 46, gills: 1, rim: 1.1, folds: { n: 17, at: 32, fork: true, short: [0.18, 0.62], run: 0.55, high: 1.7, blunt: 1, gap: 0.8, sway: 0.5, uneven: 0.5, to: 0.965 }, lobes: { n: 5, deep: 0.12, lift: 0.12 }, sides: [48, 22, 10],
      narrow: 1.2, tilt: 12, lean: 14, uneven: 0.09, wavy: 0.1, dents: 0.022, crooked: 0.08, sunk: 8, soil: 4,
      wears: { cap: [[0, 'young'], [0.3, 'all']] },
    },
  },
  foliage: {
    kind: 'litter', litter: 14, clusterSize: 0.1, alphaTest: 0.45, tint: 0xffffff, transmit: [0.3, 0.2, 0.1], underside: 1, flutterScale: 0,
    growth: 0.7, mixedAges: 0.6, headSize: 1, sizeVary: 0.35,
  },
  params: {
    bed: { on: 'ground', amount: 12, stand: 'tufts', spread: 0.34, room: 0.06, tuft: [1, 4], pack: 0.95, twigs: 5 },
    radialSegs: 5, windWeightScale: 0, tileWorldSize: 0.12,
  },
};
