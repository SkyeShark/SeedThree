// Enoki, the velvet shank (Flammulina velutipes), which comes up in the cold months, even under snow, in crowded tufts on stumps, logs and wounds of beech, elm, willow and poplar. Sticky caps, honey yellow
// to rust in the middle, one over the other like tiles; cream gills, broad and not very close; tough stalks that turn dark brown and velvety from the foot up. Where it grows in the dark it is another
// mushroom to look at: a bundle of long thin white stalks, each with a white button on it.
//
// Its shape and growth: core/mushrooms.js; its gills near by: core/mushroom-gills.js; the wood it comes out of: core/mushroom-bed.js; its skins are cut from photographs (scripts/texture/recipes/enoki.json).
import { mushroomControls, mushroomAdvanced } from './mushroom-controls.js';

// The skins (scripts/texture/mushroom_skins.py prints them): where each is in the picture, how large it is in life (mm)
const q = (uv, mm) => ({ uv, mm });
const PIECES = {
  cap: { wild: [q([0.0, 0.625, 0.1875, 1.0], [60, 60]), q([0.1875, 0.625, 0.375, 1.0], [60, 60]), q([0.375, 0.6875, 0.53125, 1.0], [60, 60])], wild_young: [q([0.53125, 0.71875, 0.67188, 1.0], [24, 24]), q([0.67188, 0.71875, 0.8125, 1.0], [30, 30])], white: [q([0.375, 0.46875, 0.48438, 0.6875], [18, 18])] },
  under: { wild: [q([0.0, 0.25, 0.1875, 0.625], [60, 60])] },
  stalk: { wild: [q([0.18848, 0.00195, 0.2334, 0.62305], [9, 50]), q([0.23535, 0.00195, 0.28027, 0.62305], [9, 50])], white: [q([0.28223, 0.00195, 0.32715, 0.62305], [9, 50])] },
  gill: { wild: [q([0.3335, 0.32324, 0.34619, 0.61426], [4, 24]), q([0.35693, 0.32324, 0.36963, 0.61426], [4, 24]), q([0.3335, 0.01074, 0.34619, 0.30176], [4, 24])] },
  soil: { all: [q([0.53223, 0.58008, 0.60059, 0.7168], [28, 28])] },
  end: { all: [q([0.5, 0.125, 0.6875, 0.5], [240, 240])] },
};
PIECES.lip = { all: PIECES.stalk.white }; // (the pale band inside its margin)
const PLACES = ['stump', 'log', 'trunk'];
const LIGHT = { room: 0.055, tuft: [8, 20], pack: 0.27, least: 0.62, times: 1 }, DARK = { room: 0.055, tuft: [70, 110], pack: 0.24, least: 0.88, times: 2.6 }; // (tufts with room for their caps; bundles, stalk by stalk)

export const enoki = {
  name: 'Enoki (Velvet Shank)',
  latin: 'Flammulina velutipes',
  category: 'shrub',
  bark: 'box_elder_albedo.png', deadBark: 'bristlecone_wood_albedo.png', // (and what its bark has left bare: weathered wood, silver and brown)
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
    from: PLACES, most: 120,
    extra: [{ key: 'headForm', name: 'It grows', dropdown: { 'In the light (as in the woods)': 0, 'In the dark (white, long and thin)': 1 }, get: (s) => (s.foliage.headForm === 'dark' ? 1 : 0), set: (s, v) => { const dark = Number(v) === 1; s.foliage.headForm = dark ? 'dark' : null; s.foliage.colour = dark ? 1 : 0; s.params.bed = { ...s.params.bed, ...(dark ? DARK : LIGHT) }; } }],
  }),
  advancedControls: mushroomAdvanced({ from: PLACES }),
  bloomStalks: {
    map: 'enoki', at: 'bed', flesh: 0.12, colours: ['wild', 'white'], pieces: PIECES,
    head: {
      form: 'mushroom', kind: 'cap',
      // [age, skin from the middle to the margin (mm), how far it has turned there (deg), shape, knob, stalk above the ground, its radius at the top, at the foot, flesh and gills (mm)]
      growth: [
        [0, 6, 160, 1, 0, 9, 1.8, 2.1, 3], [0.2, 11, 138, 1.1, 0, 18, 2.1, 2.5, 4.5], [0.42, 17, 104, 1.2, 0, 30, 2.4, 2.9, 5.5], [0.62, 22, 66, 1.35, 0, 40, 2.6, 3.1, 5.5], [0.8, 26, 32, 1.5, 0, 48, 2.7, 3.2, 5], [1, 30, -4, 1.5, -1, 54, 2.8, 3.3, 4],
      ],
      roll: 18, rim: 0.7, gills: 0.7, folds: { n: 32, at: 25, short: [0.2, 0.9], flesh: 0.25, to: 0.975, least: 13, wall: 0.15, gap: 0.85, rows: [0, 0.36, 0.86, 1] }, narrow: 1.6, tilt: 13, lean: 10, bent: 0.13, uneven: 0.07, wavy: 0.07, dents: 0.02, crooked: 0.07, sunk: 6, sides: [23, 12, 6],
      wears: { cap: [[0, 'young'], [0.34, 'grown']] },
    },
    forms: {
      dark: { // where no light falls
        growth: [[0, 4.4, 160, 1, 0, 40, 1.05, 1.3, 2.2], [0.3, 6.6, 134, 1.1, 0, 82, 1.2, 1.45, 3], [0.6, 8.6, 106, 1.15, 0, 106, 1.3, 1.6, 3.6], [1, 12.5, 74, 1.25, 0, 128, 1.4, 1.7, 3.8]],
        folds: null, rim: 0.35, lean: 5, bent: 0.05, tilt: 8, sides: [16, 10, 6], dents: 0.03,
      },
    },
  },
  foliage: {
    kind: 'litter', litter: 14, clusterSize: 0.1, alphaTest: 0.45, tint: 0xffffff, transmit: [0.3, 0.2, 0.1], underside: 1, flutterScale: 0,
    growth: 0.66, mixedAges: 0.42, headSize: 1, sizeVary: 0.35, colour: 0,
  },
  params: {
    bed: { on: 'stump', amount: 38, stand: 'tufts', spread: 0.3, tufts: 1, ...LIGHT, thick: 0.095, high: 0.24, vary: 0.28, long: 0.8, tall: 1.1, stubs: 2, bark: 0.7, rot: 0.4, sides: [5, 75], face: 1 },
    radialSegs: 9, windWeightScale: 0, tileWorldSize: 0.5,
  },
};
