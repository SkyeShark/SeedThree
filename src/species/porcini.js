// The porcino, penny bun or cep (Boletus edulis), under spruces, pines, oaks and beeches, whose roots it lives with. Stout: a cap like a baked bun, chestnut to dark brown, greasy when wet and finely
// wrinkled, with a thin pale margin, on a stalk like a barrel, pale brown, with a raised white net on its upper part. Under the cap there are no gills but a sponge of fine tubes, thick as a finger, sunk in
// round the stalk: white and closed in a young one, then cream, yellow, and olive in an old one, when the cap has spread flat and slugs have eaten from it.
//
// Its shape and growth: core/mushrooms.js; its skins are cut from photographs (scripts/texture/recipes/porcini.json).
import { mushroomControls, mushroomAdvanced } from './mushroom-controls.js';

// The skins (scripts/texture/mushroom_skins.py prints them): where each is in the picture, how large it is in life (mm)
const q = (uv, mm) => ({ uv, mm });
const PIECES = {
  cap: { all: [q([0.0, 0.625, 0.1875, 1.0], [170, 170]), q([0.1875, 0.625, 0.375, 1.0], [170, 170]), q([0.375, 0.625, 0.5625, 1.0], [170, 170]), q([0.5625, 0.65625, 0.73438, 1.0], [170, 170])], young: [q([0.73438, 0.71875, 0.875, 1.0], [110, 110]), q([0.875, 0.78125, 0.98438, 1.0], [110, 110])], old: [q([0.0, 0.25, 0.1875, 0.625], [170, 170]), q([0.1875, 0.28125, 0.35938, 0.625], [170, 170])] },
  under: { young: [q([0.35938, 0.3125, 0.51562, 0.625], [170, 170])], all: [q([0.51562, 0.3125, 0.67188, 0.625], [170, 170])], old: [q([0.67188, 0.3125, 0.82812, 0.625], [170, 170])] },
  stalk: { all: [q([0.8291, 0.23633, 0.91309, 0.62305], [78, 130]), q([0.91504, 0.23633, 0.99902, 0.62305], [78, 130])], young: [q([0.36035, 0.00195, 0.45996, 0.31055], [78, 130])] },
  soil: { all: [q([0.18848, 0.14258, 0.25684, 0.2793], [28, 28])] },
};

export const porcini = {
  name: 'Porcini',
  latin: 'Boletus edulis',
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
  controls: mushroomControls({ spread: [0.1, 3], most: 30 }),
  advancedControls: mushroomAdvanced(),
  bloomStalks: {
    map: 'porcini', at: 'bed', flesh: 0.03, pieces: PIECES,
    head: {
      form: 'mushroom', kind: 'cap',
      // [age, skin from the middle to the margin (mm), how far it has turned there (deg), shape, knob, stalk above the ground, its radius at the top, at the foot, flesh and tubes (mm)]
      growth: [
        [0, 34, 160, 1.1, 0, 14, 12, 24, 16], [0.2, 52, 138, 1.15, 0, 36, 16, 32, 26], [0.42, 72, 108, 1.2, 0, 66, 19, 35, 34], [0.62, 86, 74, 1.3, 0, 92, 21, 34, 38], [0.8, 95, 40, 1.45, 0, 112, 22, 33, 38], [1, 102, 4, 1.6, -3, 124, 22, 32, 32],
      ],
      roll: 14, gills: 0.62, full: 6, rim: 1.6, narrow: 3.2, waist: -0.1, tilt: 8, lean: 7, uneven: 0.07, wavy: 0.07, dents: 0.024, crooked: 0.05, sunk: 16, soil: 16,
      wears: { cap: [[0, 'young'], [0.34, 'all'], [0.8, 'old']], under: [[0, 'young'], [0.5, 'all'], [0.76, 'old']], stalk: [[0, 'young'], [0.4, 'all']] },
    },
  },
  foliage: {
    kind: 'litter', litter: 16, clusterSize: 0.1, alphaTest: 0.45, tint: 0xffffff, transmit: [0.3, 0.2, 0.1], underside: 1, flutterScale: 0,
    growth: 0.6, mixedAges: 0.6, headSize: 1, sizeVary: 0.3,
  },
  params: {
    bed: { on: 'ground', amount: 5, stand: 'scattered', spread: 0.45, room: 0.16, tuft: [2, 3], twigs: 5 },
    radialSegs: 5, windWeightScale: 0, tileWorldSize: 0.12,
  },
};
