// The button mushroom (Agaricus bisporus), one species under three names: closed and white it is a button, closed and brown a cremini, and grown out, flat and as wide as a hand, a portobello. It comes
// up from ground that is rich with rotted plants, singly or in crowded tufts. A firm ball on a short stout stalk; the margin stays rolled in for long, tied to the stalk by a white woolly veil, which tears
// into a ring and leaves a white band inside the margin. Behind it stand crowded gills that touch the stalk nowhere: pink at first, brown when the spores ripen, black-brown in the end. The skin of an old
// one cracks and lifts in fibrous scales.
//
// Its shape and growth: core/mushrooms.js; its gills near by: core/mushroom-gills.js; its skins are cut from photographs (scripts/texture/recipes/button_mushroom.json).
import { mushroomControls, mushroomAdvanced } from './mushroom-controls.js';

// The skins (scripts/texture/mushroom_skins.py prints them): where each is in the picture, how large it is in life (mm)
const q = (uv, mm) => ({ uv, mm });
const PIECES = {
  cap: { white_young: [q([0.51562, 0.28125, 0.65625, 0.5625], [60, 60]), q([0.89062, 0.28125, 1.0, 0.5], [60, 60])], white: [q([0.21875, 0.625, 0.40625, 1.0], [120, 120]), q([0.79688, 0.65625, 0.96875, 1.0], [120, 120])], brown: [q([0.42188, 0.625, 0.60938, 1.0], [120, 120]), q([0.65625, 0.28125, 0.79688, 0.5625], [120, 120])], brown_old: [q([0.0, 0.5625, 0.21875, 1.0], [120, 120]), q([0.60938, 0.65625, 0.78125, 1.0], [120, 120])] },
  under: { young: [q([0.0, 0.25, 0.15625, 0.5625], [80, 80])], all: [q([0.15625, 0.25, 0.3125, 0.5625], [120, 120])], old: [q([0.3125, 0.25, 0.46875, 0.5625], [120, 120])] },
  stalk: { all: [q([0.79785, 0.0332, 0.84277, 0.6543], [28, 60]), q([0.84473, 0.0332, 0.88965, 0.6543], [28, 60])] },
  veil: { all: [q([0.8916, 0.51758, 0.95996, 0.6543], [22, 22])] },
  gill: { young: [q([0.09131, 0.01074, 0.104, 0.20801], [5, 34]), q([0.11475, 0.01074, 0.12744, 0.20801], [5, 34])], all: [q([0.13818, 0.01074, 0.15088, 0.20801], [5, 34]), q([0.16162, 0.01074, 0.17432, 0.20801], [5, 34])], old: [q([0.18506, 0.01074, 0.19775, 0.20801], [5, 34]), q([0.2085, 0.01074, 0.22119, 0.20801], [5, 34])] },
  soil: { all: [q([0.00098, 0.08008, 0.06934, 0.2168], [28, 28])] },
};
PIECES.lip = { all: PIECES.veil.all }; // (the white band inside its margin)

export const buttonMushroom = {
  name: 'Button Mushroom',
  latin: 'Agaricus bisporus',
  category: 'shrub',
  bark: 'hornbeam_branch_albedo.png', barkTint: 0x8a6a4c, // (the dead twigs between them)
  leaf: 'forest_litter_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.12,
  plantSink: 0,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3, billboard: 6 },
  controls: mushroomControls({
    spread: [0.05, 2], most: 40,
    extra: [{ key: 'colour', name: 'Cap', dropdown: { White: 0, Brown: 1 }, get: (s) => s.foliage.colour, set: (s, v) => { s.foliage.colour = Number(v); } }],
  }),
  advancedControls: mushroomAdvanced(),
  bloomStalks: {
    map: 'button_mushroom', at: 'bed', flesh: 0.07, colours: ['white', 'brown'], pieces: PIECES,
    head: {
      form: 'mushroom', kind: 'cap',
      // [age, skin from the middle to the margin (mm), how far it has turned there (deg), shape, knob, stalk above the ground, its radius at the top, at the foot, flesh and gills (mm)]
      growth: [
        [0, 19, 164, 1.15, 0, 5, 4.6, 6, 9], [0.2, 38, 150, 1.25, 0, 13, 7.5, 9.5, 17], [0.42, 47, 122, 1.35, 0, 24, 8.5, 10.5, 20], [0.6, 53, 86, 1.45, 0, 34, 9, 11, 20], [0.8, 58, 42, 1.6, 0, 44, 9.5, 11.5, 17], [1, 63, -2, 1.7, -2, 50, 9.5, 11.5, 13],
      ],
      roll: 26, gills: 0.32, rim: 1.4, folds: { n: 112, at: 55, short: null, flesh: 0.6, to: 0.94, sway: 0.5, gap: 0.78, blunt: 0.25, rows: [0, 0.14, 0.5, 0.82, 0.94, 1] }, narrow: 1.5, tilt: 8, lean: 9, uneven: 0.055, wavy: 0.05, dents: 0.02, crooked: 0.05, sunk: 8, soil: 7,
      wears: { cap: [[0, 'young'], [0.34, 'all'], [0.8, 'old']], under: [[0, 'young'], [0.62, 'all'], [0.84, 'old']], gill: [[0, 'young'], [0.62, 'all'], [0.84, 'old']] },
      veil: { tears: 0.5, at: 0.66, long: 6, wide: 5, wave: 0.6 },
    },
  },
  foliage: {
    kind: 'litter', litter: 0, clusterSize: 0.1, alphaTest: 0.45, tint: 0xffffff, transmit: [0.3, 0.2, 0.1], underside: 1, flutterScale: 0,
    growth: 0.5, mixedAges: 0.45, headSize: 1, sizeVary: 0.3, colour: 0,
  },
  params: {
    bed: { on: 'ground', amount: 9, stand: 'tufts', spread: 0.2, room: 0.08, tuft: [1, 4], twigs: 0 },
    radialSegs: 5, windWeightScale: 0, tileWorldSize: 0.12,
  },
};
