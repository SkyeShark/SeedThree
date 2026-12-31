// Oyster mushroom (Pleurotus ostreatus), on beeches, maples, tulip trees, willows and cottonwoods, dead or dying, from the first frosts of autumn to spring: fleshy, smooth shells of 5 to 15 cm, one above the
// other like tiles, all out of one foot. The young ones are plump knobs whose margin is rolled in; they spread to a shell, and in the end the margin stands up, thin and split. Grey, tan, brown. Beneath, white
// gills run from the margin down into the short stalk at the side.
//
// The shells and their gills: core/shelf-fungi.js; the wood and where they stand on it: core/mushroom-bed.js; their skins are cut from photographs (scripts/texture/recipes/oyster.json).
import { mushroomControls, mushroomAdvanced, grown } from './mushroom-controls.js';

// The skins (scripts/texture/mushroom_skins.py prints them): where each is in the picture, how large it is in life (mm)
const q = (uv, mm) => ({ uv, mm });
const PIECES = {
  back: { grey: [q([0, 0.83333, 0.5, 1], [150, 75])], tan: [q([0.5, 0.83333, 1, 1], [150, 75])], brown: [q([0, 0.66667, 0.5, 0.83333], [150, 75])], old: [q([0.5, 0.66667, 1, 0.83333], [170, 85])] },
  under: { all: [q([0, 0.33333, 1, 0.66667], [150, 75])] },
  end: { all: [q([0, 0, 0.5, 0.33333], [340, 340]), q([0.5, 0.16667, 0.75, 0.33333], [240, 240])] },
};
const FROM = ['trunk', 'log', 'stump'];

export const oysterMushroom = {
  name: 'Oyster Mushroom',
  latin: 'Pleurotus ostreatus',
  category: 'shrub',
  bark: 'american_beech_albedo.png', deadBark: 'bristlecone_wood_albedo.png', // (and what its bark has left bare)
  barkLayers: { grime: 0.5, moss: 0.1, mossHeight: 0.14 },
  leaf: 'forest_litter_albedo.png',
  biome: 'temperate',
  groundTexture: 'forest_floor_albedo.png', // (the app sets it on the floor of a wood)
  tileWorldSize: 0.6,
  plantSink: 0,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  controls: mushroomControls({
    from: FROM, size: [0.4, 1.8], most: 60,
    extra: [
      { key: 'colour', name: 'Colour', dropdown: { Grey: 0, Tan: 1, Brown: 2 }, get: (s) => s.foliage.colour ?? 0, set: (s, v) => { s.foliage.colour = Number(v); } },
      grown('colourMix', 'Share of another colour', 0, 1, 0.05, 0),
    ],
  }),
  advancedControls: mushroomAdvanced({ from: FROM }),
  bloomStalks: {
    map: 'oyster', at: 'bed', flesh: 0.07, colours: ['grey', 'tan', 'brown'], pieces: PIECES,
    head: {
      form: 'mushroom', kind: 'shelf',
      // [age, how far it stands out (mm), how wide on either side against that, how thick at the wood and at the margin (mm), how far the margin hangs]
      growth: [[0, 11, 0.85, 14, 11, 0.05], [0.22, 32, 0.92, 24, 18, 0.24], [0.5, 70, 1.02, 32, 13, 0.24], [0.78, 106, 1.1, 34, 7, 0.16], [1, 130, 1.16, 32, 3, -0.06]],
      inset: 0.2, sunk: 11, round: 142, close: [[0, 0.62], [0.3, 0.42], [1, 0.28]], draw: 2.2, stalk: { thick: 0.17, low: 0.3 }, dome: 0.25, hump: 0.4, roll: 3.2, lobes: 0.1, wavy: 0.075, scallop: 0.03, lip: 0.25, tilt: 13,
      rise: [[0, -28], [0.35, -40], [0.65, -26], [0.88, -4], [1, 10]], // (they hang over one another like tiles, and look up in the end)
      gills: { n: 44, high: 7, edge: 0.82, floor: 0.3, least: 36 }, ages: { from: 0.93, skin: 'old' },
    },
  },
  foliage: {
    kind: 'litter', litter: 16, clusterSize: 0.1, alphaTest: 0.45, tint: 0xffffff, transmit: [0.3, 0.2, 0.1], underside: 1, flutterScale: 0,
    growth: 0.72, mixedAges: 0.45, headSize: 1, sizeVary: 0.3, colour: 1, colourMix: 0.35,
  },
  params: {
    bed: { on: 'trunk', amount: 34, room: 0.2, pack: 0.5, tuft: [9, 15], tufts: 0.95, thick: 0.17, long: 1.5, high: 0.45, tall: 1.5, from: 0.24, to: 0.8, stubs: 2, bark: 0.9, ribs: 0.35, sides: [35, 100], face: 0.32, twigs: 0 },
    radialSegs: 5, windWeightScale: 0, tileWorldSize: 0.6,
  },
};
