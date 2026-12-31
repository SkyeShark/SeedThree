// Chicken of the woods, sulphur shelf (Laetiporus sulphureus), from May to October on oaks, cherries and other old broadleaved trees, living and dead, on trunks, stumps and logs: overlapping shelves of 10 to
// 30 cm, soft and thick, orange to salmon above with a yellow margin, folded and lobed, and sulphur yellow beneath, with pores in place of gills. First fat yellow and orange knobs; old ones are thin at the edge,
// pale and brittle. One sees it from across a wood.
//
// The shelves: core/shelf-fungi.js; the wood and where they stand on it: core/mushroom-bed.js; their skins are cut from photographs (scripts/texture/recipes/chicken_of_the_woods.json).
import { mushroomControls, mushroomAdvanced, grown } from './mushroom-controls.js';

// The skins (scripts/texture/mushroom_skins.py prints them): where each is in the picture, how large it is in life (mm)
const q = (uv, mm) => ({ uv, mm });
const PIECES = {
  back: { orange: [q([0, 0.5, 0.5, 1], [300, 150])], salmon: [q([0.5, 0.5, 1, 1], [300, 150])] },
  under: { all: [q([0.00098, 0.00195, 0.24902, 0.49805], [60, 60])] },
  end: { all: [q([0.25, 0, 0.5, 0.5], [340, 340]), q([0.5, 0.25, 0.625, 0.5], [240, 240])] },
};
const FROM = ['trunk', 'log', 'stump'];

export const chickenOfTheWoods = {
  name: 'Chicken of the Woods',
  latin: 'Laetiporus sulphureus',
  category: 'shrub',
  bark: 'white_oak_albedo.png', deadBark: 'bristlecone_wood_albedo.png', // (and what its bark has left bare)
  barkLayers: { grime: 0.5, moss: 0.12, mossHeight: 0.16 },
  leaf: 'forest_litter_albedo.png',
  biome: 'temperate',
  groundTexture: 'forest_floor_albedo.png', // (the app sets it on the floor of a wood)
  tileWorldSize: 0.7,
  plantSink: 0,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  controls: mushroomControls({
    from: FROM, size: [0.4, 1.8], most: 60,
    extra: [
      { key: 'colour', name: 'Colour', dropdown: { Orange: 0, Salmon: 1 }, get: (s) => s.foliage.colour ?? 0, set: (s, v) => { s.foliage.colour = Number(v); } },
      grown('colourMix', 'Share of the other colour', 0, 1, 0.05, 0),
    ],
  }),
  advancedControls: mushroomAdvanced({ from: FROM }),
  bloomStalks: {
    map: 'chicken_of_the_woods', at: 'bed', flesh: 0.06, colours: ['orange', 'salmon'], pieces: PIECES,
    head: {
      form: 'mushroom', kind: 'shelf',
      // [age, how far it stands out (mm), how wide on either side against that, how thick at the wood and at the margin (mm), how far the margin hangs]
      growth: [[0, 20, 0.8, 26, 22, 0.02], [0.25, 58, 0.88, 40, 27, 0.06], [0.6, 124, 0.95, 42, 16, 0.08], [1, 185, 1, 36, 6, 0.12]],
      inset: 0.18, round: 118, close: 0.7, dome: 0.08, hump: 0.3, lobes: 0.22, wavy: 0.12, scallop: 0.1, lip: 0.4, pleats: { n: 9, deep: 0.07 }, pores: 60, below: [0.8, 1], rise: 16, tilt: 9, fan: 40,
    },
  },
  foliage: {
    kind: 'litter', litter: 16, clusterSize: 0.1, alphaTest: 0.45, tint: 0xffffff, transmit: [0.3, 0.2, 0.1], underside: 1, flutterScale: 0,
    growth: 0.74, mixedAges: 0.4, headSize: 1, sizeVary: 0.3, colour: 0, colourMix: 0,
  },
  params: {
    bed: { on: 'trunk', amount: 32, room: 0.28, pack: 0.36, tuft: [9, 16], tufts: 0.95, thick: 0.24, long: 1.8, high: 0.5, tall: 1.7, from: 0.18, to: 0.7, stubs: 2, bark: 0.92, sides: [30, 100], face: 0.3, twigs: 0 },
    radialSegs: 5, windWeightScale: 0, tileWorldSize: 0.7,
  },
};
