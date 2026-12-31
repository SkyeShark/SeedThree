// Bleeding tooth, devil's tooth, strawberries and cream (Hydnellum peckii), under spruces, pines and firs of the north and the mountains, with whose roots it lives, out of needles and moss. It begins as a
// white knob, velvet and lumpy, that swells into a cushion and later into a shallow, pitted top with a wavy margin on a short thick foot, and grows round needles and twigs that lie in its way; often
// several are grown together. A young one that has water enough presses it out again: thick drops, clear and red as blood, stand in its pits, some as large as a pea. Under the margin hang short
// close spines, pinkish, later brown with pale tips. With age the drops dry up, the pits turn brown, then the whole middle black; the margin, which still grows, stays pale to the last.
//
// It grows from the ground only. Its form and its drops: core/tooth-fungi.js; where each stands: core/mushroom-bed.js; its skins are cut from photographs of every age (scripts/texture/recipes/bleeding_tooth.json).
import { mushroomControls, mushroomAdvanced, grown, dial } from './mushroom-controls.js';

// The skins (scripts/texture/mushroom_skins.py prints them): where each is in the picture, how large it is in life (mm)
const q = (uv, mm) => ({ uv, mm });
const PIECES = {
  top: { white: [q([0, 0.5, 0.25, 1], [56, 56]), q([0.25, 0.5, 0.5, 1], [58, 58])], flush: [q([0.5, 0.5, 0.75, 1], [56, 56])], knobs: [q([0.75, 0.5, 1, 1], [72, 72])], pitted: [q([0, 0.1875, 0.15625, 0.5], [84, 84])], ochre: [q([0.15625, 0.1875, 0.3125, 0.5], [86, 86])], brown: [q([0.3125, 0.1875, 0.46875, 0.5], [92, 92])], black: [q([0.625, 0.1875, 0.78125, 0.5], [104, 104])], darkening: [q([0.46875, 0.1875, 0.625, 0.5], [96, 96])] },
  under: { all: [q([0.78223, 0.00195, 0.88965, 0.49805], [9.5, 20])], old: [q([0.8916, 0.00195, 0.99902, 0.49805], [36, 66])] },
  drop: { large: [q([0.09473, 0.00195, 0.15527, 0.18555], [3, 10])], small: [q([0.15723, 0.00195, 0.20215, 0.18555], [1.4, 3.2])] },
  spine: { all: [q([0.2041, 0.00195, 0.21777, 0.18555], [0.5, 3]), q([0.21973, 0.00195, 0.2334, 0.18555], [0.5, 3])] },
  needle: { all: [q([0.23535, 0.00195, 0.25684, 0.18555], [1.2, 16]), q([0.25879, 0.00195, 0.28027, 0.18555], [1.2, 18]), q([0.28223, 0.00195, 0.30371, 0.18555], [1.2, 18]), q([0.30566, 0.00195, 0.32715, 0.18555], [1.4, 16])] },
};

export const bleedingTooth = {
  name: 'Bleeding Tooth',
  latin: 'Hydnellum peckii',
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
    spread: [0.1, 2], most: 20, size: [0.5, 1.8],
    extra: [
      grown('drops', 'Drops: how many', 0, 1.6, 0.05, 1),
      grown('dropSize', 'Drops: how large', 0.4, 1.8, 0.05, 1),
      grown('lobes', 'Grown together of several', 0, 1, 0.05, 0.55),
      grown('needles', 'Needles grown in and strewn about', 0, 2, 0.1, 1),
    ],
  }),
  advancedControls: mushroomAdvanced(),
  bloomStalks: {
    map: 'bleeding_tooth', at: 'bed', flesh: 0.13, juice: [0.98, 0.065, 0.07], colours: ['all'], pieces: PIECES,
    head: {
      form: 'mushroom', kind: 'tooth',
      // [age, half its width (mm), its margin above the ground, its middle above that (below 0: sunk in), the margin's thickness, the foot's radius, its spines, depth of the pits, height of the knobs (mm), juice (0..1)]
      growth: [
        [0, 7, 4, 6, 5, 6, 0.2, 1.2, 0.7, 0.8], [0.2, 13, 8, 8, 7, 7.5, 0.7, 1.8, 1, 1], [0.4, 21, 12, 8, 8, 8.5, 1.7, 2.2, 1.3, 1],
        [0.6, 30, 22, 4, 7, 10.5, 2.9, 2.6, 1.8, 0.5], [0.8, 38, 32, -2, 4.6, 12.5, 3.9, 2.1, 1.7, 0.1], [1, 46, 37, -4, 2.6, 13.5, 4.5, 1.3, 1, 0],
      ],
      // which picture of its top it wears up to which age: white, pink, knobbly, pitted, ochre in the middle, brown, black in the middle, black to the margin
      ages: [[0.38, 'white'], [0.46, 'flush'], [0.55, 'knobs'], [0.64, 'pitted'], [0.72, 'ochre'], [0.81, 'brown'], [0.91, 'darkening'], [1, 'black']],
      drops: { share: 0.95, size: [0.75, 3.5] },
    },
  },
  foliage: {
    kind: 'litter', litter: 4, clusterSize: 0.1, alphaTest: 0.45, tint: 0xffffff, transmit: [0.3, 0.2, 0.1], underside: 1, flutterScale: 0,
    growth: 0.42, mixedAges: 0.45, headSize: 1, sizeVary: 0.3, drops: 1, dropSize: 1, lobes: 0.55, needles: 1,
  },
  params: {
    bed: { on: 'ground', amount: 4, stand: 'scattered', spread: 0.12, room: 0.06, tuft: [2, 3], twigs: 3 },
    radialSegs: 5, windWeightScale: 0, tileWorldSize: 0.12,
  },
};
