// Fly agaric (Amanita muscaria), the red mushroom with white warts, under birches, pines, spruces and oaks, whose roots it lives with; in eastern North America mostly its yellow to orange form
// (var. guessowii). It comes out of the ground as an egg wrapped in a white crust; the crust tears into warts, which rain may wash off, the cap opens to a red ball, to a dome, to a plate of a hand's
// breadth, and turns up at last; the veil under it stays on the stalk as a ring, and round its thick foot run shaggy collars. Old mycelia stand in rings.
//
// It grows from the ground only. The shape and its growth: core/mushrooms.js; where each stands: core/mushroom-bed.js; its skins are cut from photographs (scripts/texture/recipes/fly_agaric.json).
import { mushroomControls, mushroomAdvanced, grown } from './mushroom-controls.js';

// The skins (scripts/texture/mushroom_skins.py prints them): where each is in the picture, how large it is in life (mm)
const q = (uv, mm) => ({ uv, mm });
const PIECES = {
  cap: { red: [q([0.0, 0.375, 0.3125, 1.0], [150, 150]), q([0.1875, 0.0, 0.375, 0.375], [150, 150])], orange: [q([0.3125, 0.375, 0.625, 1.0], [150, 150])], yellow: [q([0.625, 0.5, 0.875, 1.0], [150, 150])] },
  under: { all: [q([0.625, 0.0, 0.875, 0.5], [150, 150])], old: [q([0.0, 0.0, 0.1875, 0.375], [150, 150])] },
  stalk: { all: [q([0.87598, 0.00195, 0.9209, 0.99805], [14, 160])] },
  veil: { all: [q([0.92285, 0.68945, 0.99902, 0.99805], [15, 30])] },
  wart: { cream: [q([0.92285, 0.5957, 0.9834, 0.68555], [3.3, 2.4]), q([0.92285, 0.50195, 0.9834, 0.5918], [2.2, 1.9]), q([0.37598, 0.2832, 0.43652, 0.37305], [4.5, 3.1]), q([0.43848, 0.2832, 0.49902, 0.37305], [2.6, 2.6]), q([0.50098, 0.2832, 0.56152, 0.37305], [3.4, 2.2])], white: [q([0.92285, 0.4082, 0.9834, 0.49805], [4.6, 3.4])] },
  soil: { all: [q([0.37598, 0.0332, 0.49902, 0.2793], [66, 66])] },
};

export const flyAgaric = {
  name: 'Fly Agaric',
  latin: 'Amanita muscaria',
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
  controls: mushroomControls({
    spread: [0.1, 3], most: 40,
    extra: [
      { key: 'colour', name: 'Cap', dropdown: { Red: 0, Orange: 1, 'Yellow (eastern North America)': 2 }, get: (s) => s.foliage.colour, set: (s, v) => { s.foliage.colour = Number(v); } },
      grown('washed', 'Warts washed off by rain', 0, 1, 0.05),
    ],
  }),
  advancedControls: mushroomAdvanced(),
  bloomStalks: {
    map: 'fly_agaric', at: 'bed', flesh: 0.08, colours: ['red', 'orange', 'yellow'], pieces: PIECES,
    head: {
      form: 'mushroom', kind: 'cap',
      // [age, skin from the middle to the margin (mm), how far it has turned there (deg), shape, knob, stalk above the ground, its radius at the top, at the foot, flesh and gills (mm)]
      growth: [
        [0, 46, 170, 1, 0, 9, 11, 19, 12], [0.2, 60, 156, 1, 0, 34, 10.5, 19, 14], [0.42, 64, 108, 1.05, 0, 82, 9.5, 18, 15], [0.62, 69, 66, 1.2, 0, 118, 9, 17, 14], [0.8, 75, 26, 1.4, 0, 140, 8.5, 17, 12], [1, 80, -12, 1.5, -2, 150, 8.5, 16, 10],
      ],
      gills: 0.3, narrow: 2.3, tilt: 11, lean: 8, uneven: 0.06, wavy: 0.055, dents: 0.017, crooked: 0.05, sunk: 14, soil: 15, crumbs: 48,
      shreds: { n: 15, size: [2, 5.5], from: 0.14, to: 0.5 },
      veil: { tears: 0.46, at: 0.83, long: 23, wide: 6.5, wave: 0.38 },
      collars: { n: 3, high: 0.5, wide: 2.4 },
      warts: { n: 235, size: [2.3, 6.8], high: 1.25, of: { red: 'cream', orange: 'cream', yellow: 'white' } },
    },
  },
  foliage: {
    kind: 'litter', litter: 16, clusterSize: 0.1, alphaTest: 0.45, tint: 0xffffff, transmit: [0.3, 0.2, 0.1], underside: 1, flutterScale: 0,
    growth: 0.62, mixedAges: 0.55, headSize: 1, sizeVary: 0.3, colour: 0, washed: 0.12,
  },
  params: {
    bed: { on: 'ground', amount: 7, stand: 'scattered', spread: 0.4, room: 0.11, tuft: [2, 4], twigs: 5 },
    radialSegs: 5, windWeightScale: 0, tileWorldSize: 0.12,
  },
};
