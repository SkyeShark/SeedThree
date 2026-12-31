// The shiitake (Lentinula edodes), on fallen oaks, beeches, chinkapins and other hardwoods of eastern Asia, and on logs that were drilled for it, where it comes up in rows. Singly or a few together, out of
// the bark at a slant and then upward. A dull cap as wide as a palm, red-brown to tan, its margin rolled in for long and set with soft whitish flecks in rings; a tough, crooked, fibrous stalk; white,
// crowded gills that end in a notch before it, and turn tan with age. In a dry wind the skin of the cap splits into plates, with the white flesh between them.
//
// Its shape and growth: core/mushrooms.js; its gills near by: core/mushroom-gills.js; the wood it comes out of: core/mushroom-bed.js; its skins are cut from photographs (scripts/texture/recipes/shiitake.json).
import { mushroomControls, mushroomAdvanced, grown, choice } from './mushroom-controls.js';

// The skins (scripts/texture/mushroom_skins.py prints them): where each is in the picture, how large it is in life (mm)
const q = (uv, mm) => ({ uv, mm });
const PIECES = {
  cap: { tan: [q([0.0, 0.6875, 0.15625, 1.0], [110, 110]), q([0.15625, 0.6875, 0.3125, 1.0], [110, 110]), q([0.3125, 0.6875, 0.46875, 1.0], [110, 110])], brown: [q([0.46875, 0.6875, 0.625, 1.0], [110, 110]), q([0.625, 0.75, 0.75, 1.0], [110, 110]), q([0.75, 0.75, 0.875, 1.0], [110, 110])], brown_cracked: [q([0.875, 0.75, 1.0, 1.0], [110, 110])], brown_split: [q([0.0, 0.25, 0.21875, 0.6875], [110, 110])], tan_cracked: [q([0.21875, 0.40625, 0.35938, 0.6875], [110, 110])], tan_split: [q([0.35938, 0.3125, 0.54688, 0.6875], [110, 110])] },
  under: { all: [q([0.54688, 0.4375, 0.67188, 0.6875], [110, 110])], old: [q([0.54688, 0.21875, 0.65625, 0.4375], [110, 110])] },
  stalk: { all: [q([0.67285, 0.18945, 0.71777, 0.68555], [22, 50]), q([0.71973, 0.18945, 0.76465, 0.68555], [22, 50])], young: [q([0.7666, 0.18945, 0.81152, 0.68555], [22, 50]), q([0.81348, 0.18945, 0.8584, 0.68555], [22, 50])] },
  gill: { all: [q([0.86475, 0.38574, 0.87744, 0.67676], [4, 40]), q([0.88818, 0.38574, 0.90088, 0.67676], [4, 40])], old: [q([0.91162, 0.38574, 0.92432, 0.67676], [4, 40]), q([0.93506, 0.38574, 0.94775, 0.67676], [4, 40])] },
  veil: { all: [q([0.9541, 0.5957, 0.99902, 0.68555], [16, 16])] },
  wart: { all: [q([0.9541, 0.50195, 0.99902, 0.5918], [16, 16])] },
  end: { all: [q([0.85938, 0.09375, 1.0, 0.375], [240, 240])] },
};
const PLACES = ['log', 'stump', 'trunk'];

export const shiitake = {
  name: 'Shiitake',
  latin: 'Lentinula edodes',
  category: 'shrub',
  bark: 'white_oak_albedo.png', deadBark: 'bristlecone_wood_albedo.png', // (and what its bark has left bare: weathered wood, silver and brown)
  barkLayers: { grime: 0.5 },               // (damp wood on the ground)
  leaf: 'forest_litter_albedo.png',
  biome: 'temperate',
  groundTexture: 'forest_floor_albedo.png', // (the app sets it on the floor of a wood)
  tileWorldSize: 0.5,
  plantSink: 0,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  controls: mushroomControls({
    from: PLACES, size: [0.5, 1.6], most: 40,
    extra: [
      { key: 'colour', name: 'Cap', dropdown: { 'Red-brown': 0, Tan: 1 }, get: (s) => s.foliage.colour, set: (s, v) => { s.foliage.colour = Number(v); } },
      grown('colourMix', 'Others of the other colour among them', 0, 1, 0.05),
      grown('split', 'Skin split by drought', 0, 1, 0.05),
      { ...choice('rows', 'On the log they grow', { 'Where they like': 0, 'In rows, as on a drilled log': 3 }, 'rows'), only: { growsFrom: [0] } },
    ],
  }),
  advancedControls: mushroomAdvanced({ from: PLACES }),
  bloomStalks: {
    map: 'shiitake', at: 'bed', flesh: 0.03, colours: ['brown', 'tan'], pieces: PIECES,
    head: {
      form: 'mushroom', kind: 'cap',
      // [age, skin from the middle to the margin (mm), how far it has turned there (deg), shape, knob, stalk above the ground, its radius at the top, at the foot, flesh and gills (mm)]
      growth: [
        [0, 12, 156, 1.05, 0, 11, 4.6, 5.2, 6], [0.2, 23, 134, 1.1, 0, 20, 5.8, 6.4, 10], [0.42, 35, 106, 1.25, 0, 31, 6.8, 7.4, 13], [0.62, 45, 78, 1.4, 0, 39, 7.4, 8, 14], [0.8, 53, 46, 1.6, 0, 45, 7.8, 8.4, 13], [1, 60, 8, 1.8, -2, 49, 8, 8.6, 10],
      ],
      roll: 42, gills: 0.5, rim: 2.2, folds: { n: 46, at: 45, short: [0.2, 0.9], flesh: 0.2, to: 0.955, wall: 0.15, gap: 0.86, rows: [0, 0.32, 0.86, 1] }, narrow: 1.4, tilt: 12, lean: 12, bent: 0.24, uneven: 0.08, wavy: 0.07, dents: 0.022, crooked: 0.08, sunk: 9,
      wears: { cap: [[0, 'whole']], gill: [[0, 'all'], [0.86, 'old']], under: [[0, 'all'], [0.86, 'old']], stalk: [[0, 'young'], [0.4, 'all']] },
      shows: [[0, 0.9], [1, 0.9]], // (its photographs end a little inside the margin)
      warts: { n: 150, size: [0.9, 3.3], high: 0.36, from: 0.26, flap: true, rings: 11 }, crumbs: 34, crumb: [0.4, 1.3],
      shreds: { n: 44, size: [0.7, 2.4], from: 0.1, to: 0.92, off: [0.15, 0.7], lit: 0.8 },
      veil: { tears: 0.3, hem: 3.4, ring: false },
    },
  },
  foliage: {
    kind: 'litter', litter: 16, clusterSize: 0.1, alphaTest: 0.45, tint: 0xffffff, transmit: [0.3, 0.2, 0.1], underside: 1, flutterScale: 0,
    growth: 0.66, mixedAges: 0.5, headSize: 1, sizeVary: 0.3, colour: 0, colourMix: 0.3, split: 0.15,
  },
  params: {
    bed: { on: 'log', amount: 9, room: 0.085, tufts: 0.3, tuft: [2, 3], pack: 0.75, thick: 0.085, long: 0.95, high: 0.3, tall: 1.2, stubs: 2, bark: 0.9, rot: 0.15, rows: 0, sides: [18, 98], face: 0.8 },
    radialSegs: 9, windWeightScale: 0, tileWorldSize: 0.5,
  },
};
