// Yellow morel (Morchella americana, in Europe its twin Morchella esculenta), in spring when the oaks come into leaf: in river woods, old orchards, under ash, elm, tulip poplar and apple, on sandy or limy
// ground, singly or in loose troops, half hidden among last year's leaves. A head like a sponge or a honeycomb, egg or blunt cone, of deep irregular pits between pale ridges, stands on a white to cream stalk as
// rough as bran; both are hollow and of one piece. The smallest are nearly white, their ridges thick and their pits shallow; then the pits turn dark grey; they turn honey-coloured as they grow, the ridges thin, and rusty at last.
//
// It grows from the ground only. Its net of pits and its stalk: core/morel-fungi.js; where each stands: core/mushroom-bed.js; its skins are cut from photographs of every age, pit by pit (scripts/texture/recipes/morel.json).
import { mushroomControls, mushroomAdvanced, grown, whole } from './mushroom-controls.js';

// The skins (scripts/texture/mushroom_skins.py prints them): where each is in the picture, how large it is in life (mm)
const q = (uv, mm) => ({ uv, mm });
const PIECES = {
  pit: { grey: [q([0, 0.75, 0.09375, 1], [8, 8]), q([0.09375, 0.75, 0.1875, 1], [8, 8]), q([0.1875, 0.75, 0.28125, 1], [8, 8]), q([0.28125, 0.75, 0.375, 1], [8, 8]), q([0.375, 0.75, 0.46875, 1], [8, 8]), q([0.46875, 0.75, 0.5625, 1], [8, 8]), q([0.5625, 0.75, 0.65625, 1], [8, 8]), q([0.65625, 0.75, 0.75, 1], [8, 8])], honey: [q([0, 0.5, 0.09375, 0.75], [10, 10]), q([0.09375, 0.5, 0.1875, 0.75], [10, 10]), q([0.1875, 0.5, 0.28125, 0.75], [10, 10]), q([0.28125, 0.5, 0.375, 0.75], [10, 10]), q([0.375, 0.5, 0.46875, 0.75], [10, 10]), q([0.46875, 0.5, 0.5625, 0.75], [10, 10]), q([0.5625, 0.5, 0.65625, 0.75], [10, 10]), q([0.65625, 0.5, 0.75, 0.75], [10, 10])], old: [q([0, 0.25, 0.09375, 0.5], [11, 11]), q([0.09375, 0.25, 0.1875, 0.5], [11, 11]), q([0.1875, 0.25, 0.28125, 0.5], [11, 11]), q([0.28125, 0.25, 0.375, 0.5], [11, 11]), q([0.375, 0.25, 0.46875, 0.5], [11, 11]), q([0.46875, 0.25, 0.5625, 0.5], [11, 11]), q([0.5625, 0.25, 0.65625, 0.5], [11, 11]), q([0.65625, 0.25, 0.75, 0.5], [11, 11])], white: [q([0, 0, 0.09375, 0.25], [6, 6]), q([0.09375, 0, 0.1875, 0.25], [6, 6]), q([0.1875, 0, 0.28125, 0.25], [6, 6]), q([0.28125, 0, 0.375, 0.25], [6, 6]), q([0.375, 0, 0.46875, 0.25], [6, 6]), q([0.46875, 0, 0.5625, 0.25], [6, 6]), q([0.5625, 0, 0.65625, 0.25], [6, 6]), q([0.65625, 0, 0.75, 0.25], [6, 6])] },
  stalk: { all: [q([0.75112, 0.25298, 0.82924, 0.99702], [30, 62]), q([0.83147, 0.25298, 0.9096, 0.99702], [22, 30])], old: [q([0.91183, 0.25298, 0.98996, 0.99702], [30, 70])] },
};

export const morel = {
  name: 'Yellow Morel',
  latin: 'Morchella americana',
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
    spread: [0.1, 3], most: 30, size: [0.5, 1.8],
    extra: [
      whole(grown('pits', 'How many pits', 36, 150, 1, 74)),
      grown('pitDepth', 'How deep the pits are', 0.4, 1.5, 0.05, 1),
      grown('cone', 'Egg to cone', 0, 1, 0.05, 0.4),
    ],
  }),
  advancedControls: mushroomAdvanced(),
  bloomStalks: {
    map: 'morel', at: 'bed', flesh: 0.09, colours: ['all'], pieces: PIECES,
    head: {
      form: 'mushroom', kind: 'morel',
      // [age, how high its head is (mm), half its width, the stalk above the ground, its radius at the head, at the foot, how deep the pits are, half the width of a ridge (mm)]
      growth: [
        [0, 14, 7.5, 2, 4.5, 6, 1.7, 1.15], [0.25, 28, 12.5, 7, 7, 9.5, 4, 1.6], [0.5, 47, 18, 18, 9.5, 13, 6.6, 1.35], [0.75, 65, 22.5, 32, 11.5, 16, 8.4, 1.05], [1, 78, 25.5, 42, 12.5, 17.5, 9, 0.8],
      ],
    },
  },
  foliage: {
    kind: 'litter', litter: 22, clusterSize: 0.1, alphaTest: 0.45, tint: 0xffffff, transmit: [0.3, 0.2, 0.1], underside: 1, flutterScale: 0,
    growth: 0.62, mixedAges: 0.45, headSize: 1, sizeVary: 0.3, pits: 74, pitDepth: 1, cone: 0.4,
  },
  params: {
    bed: { on: 'ground', amount: 5, stand: 'scattered', spread: 0.24, room: 0.075, tuft: [2, 3], twigs: 4 },
    radialSegs: 5, windWeightScale: 0, tileWorldSize: 0.12,
  },
};
