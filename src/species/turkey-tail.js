// Turkey tail (Trametes versicolor), the commonest bracket on dead broadleaved wood everywhere: thin, leathery fans of 3 to 8 cm, velvety above and ringed like a wild turkey's tail in slate blue, grey, rust,
// ochre and brown, every ring a stretch of its growth, with a pale margin while it grows; beneath white to cream, with pores as fine as needle pricks. They stand in rows and rosettes one above the other, dozens
// to hundreds on a log, a stump or a dead trunk, and stay for a year or longer.
//
// The brackets: core/shelf-fungi.js; the wood and where they stand on it: core/mushroom-bed.js; their skins and the sawn ends of the wood: scripts/texture/recipes/turkey_tail.json.
import { mushroomControls, mushroomAdvanced, grown } from './mushroom-controls.js';

// The skins (scripts/texture/mushroom_skins.py prints them): where each is in the picture, how large it is in life (mm)
const q = (uv, mm) => ({ uv, mm });
const PIECES = {
  back: { slate: [q([0.0, 0.75, 0.5, 1.0], [100, 50])], rust: [q([0.5, 0.75, 1.0, 1.0], [100, 50])], brown: [q([0.0, 0.5, 0.5, 0.75], [100, 50])], ochre: [q([0.5, 0.5, 1.0, 0.75], [100, 50])] },
  under: { all: [q([0.0, 0.25, 0.5, 0.5], [100, 50])] },
  end: { all: [q([0.0, 0.0, 0.25, 0.25], [240, 240]), q([0.5, 0.0, 1.0, 0.5], [340, 340])] },
};
const FROM = ['log', 'stump', 'trunk'];

export const turkeyTail = {
  name: 'Turkey Tail',
  latin: 'Trametes versicolor',
  category: 'shrub',
  bark: 'white_oak_albedo.png', deadBark: 'bristlecone_wood_albedo.png', // (and what its bark has left bare: weathered wood, silver and brown)
  barkLayers: { grime: 0.5, moss: 0.12, mossHeight: 0.12 },               // (damp wood on the ground)
  leaf: 'forest_litter_albedo.png',
  biome: 'temperate',
  groundTexture: 'forest_floor_albedo.png', // (the app sets it on the floor of a wood)
  tileWorldSize: 0.5,
  plantSink: 0,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  controls: mushroomControls({
    from: FROM, size: [0.5, 1.8], most: 160,
    extra: [
      { key: 'colour', name: 'Colour', dropdown: { 'Slate blue, white margin': 0, 'Grey and rust': 1, Brown: 2, 'Ochre and black': 3 }, get: (s) => s.foliage.colour, set: (s, v) => { s.foliage.colour = Number(v); } },
      grown('colourMix', 'Others of the next colour among them', 0, 1, 0.05),
    ],
  }),
  advancedControls: mushroomAdvanced({ from: FROM }),
  bloomStalks: {
    map: 'turkey_tail', at: 'bed', flesh: 0.04, colours: ['slate', 'rust', 'brown', 'ochre'], pieces: PIECES,
    head: {
      form: 'mushroom', kind: 'shelf',
      growth: [[0, 6, 0.8, 5, 4, 0], [0.3, 18, 0.95, 5, 2.4, 0.02], [0.65, 38, 1.08, 5, 1.5, 0.05], [1, 58, 1.16, 6, 1.2, 0.1]],
      inset: 0.22, round: 102, dome: 0.05, lobes: 0.09, wavy: 0.055, rise: 4, tilt: 13,
    },
  },
  foliage: {
    kind: 'litter', litter: 18, clusterSize: 0.1, alphaTest: 0.45, tint: 0xffffff, transmit: [0.3, 0.2, 0.1], underside: 1, flutterScale: 0,
    growth: 0.75, mixedAges: 0.5, headSize: 1, sizeVary: 0.35, colour: 0, colourMix: 0,
  },
  params: {
    bed: { on: 'log', amount: 72, room: 0.052, pack: 1.25, tuft: [5, 12], tufts: 0.85, thick: 0.13, long: 1.3, high: 0.38, tall: 1.6, stubs: 3, bark: 0.8, sides: [62, 126], face: 0.55, twigs: 0 },
    radialSegs: 5, windWeightScale: 0, tileWorldSize: 0.5,
  },
};
