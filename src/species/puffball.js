// Common puffball, gem-studded puffball (Lycoperdon perlatum), one of the commonest all over the world: from summer to late autumn in woods and at their edges, on paths, in grass, singly or in tufts and troops, out
// of the ground, seldom out of wood rotten to earth. A white pear on its thin end, 3 to 6 cm high, stuck with soft cones among fine grains; they rub off and leave a net of smooth spots. It ripens from the inside:
// cream, ochre, then thin as paper, with a brown hump that opens to a ragged pore, out of which the dust blows when a drop falls on it; its brown wrinkled bags stand till spring.
//
// It grows from the ground only. Its form, its cones and its pore: core/puff-fungi.js; where each stands: core/mushroom-bed.js; its skins are cut from photographs of every age (scripts/texture/recipes/puffball.json).
import { mushroomControls, mushroomAdvanced, grown } from './mushroom-controls.js';

// The skins (scripts/texture/mushroom_skins.py prints them): where each is in the picture, how large it is in life (mm)
const q = (uv, mm) => ({ uv, mm });
const PIECES = {
  top: { white: [q([0, 0.62963, 0.25, 1], [40, 40]), q([0.25, 0.62963, 0.5, 1], [40, 40]), q([0.5, 0.62963, 0.75, 1], [48, 48])], cream: [q([0.75, 0.62963, 1, 1], [46, 46]), q([0.75, 0.25926, 1, 0.62963], [46, 46])], ochre: [q([0, 0.25926, 0.25, 0.62963], [48, 48])], pore: [q([0.25, 0.25926, 0.5, 0.62963], [46, 46])], old: [q([0.5, 0.25926, 0.75, 0.62963], [44, 44])] },
  stalk: { white: [q([0.00156, 0.00231, 0.16094, 0.25694], [40, 24])], cream: [q([0.16406, 0.00231, 0.32344, 0.25694], [40, 24])], ochre: [q([0.32656, 0.00231, 0.48594, 0.25694], [40, 24])], pore: [q([0.48906, 0.00231, 0.64844, 0.25694], [40, 24])], old: [q([0.65156, 0.00231, 0.76094, 0.25694], [9.5, 11])] },
  spine: { white: [q([0.76406, 0.00231, 0.79219, 0.25694], [0.8, 1.6])], dark: [q([0.79531, 0.00231, 0.82344, 0.25694], [0.8, 1.6])] },
  inside: { all: [q([0.82656, 0.00231, 0.99844, 0.25694], [10, 10])] },
};

export const puffball = {
  name: 'Common Puffball',
  latin: 'Lycoperdon perlatum',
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
    spread: [0.05, 2], most: 60, size: [0.5, 1.8],
    extra: [grown('cones', 'How many cones on it', 0, 1.8, 0.05, 1)],
  }),
  advancedControls: mushroomAdvanced(),
  bloomStalks: {
    map: 'puffball', at: 'bed', flesh: 0.07, colours: ['all'], pieces: PIECES,
    head: {
      form: 'mushroom', kind: 'puff',
      // [age, half its width (mm), how high it is widest, its top above that, its foot's radius, its cones, the hump in its middle, its pore's radius (mm), how far it has collapsed (0..1)]
      growth: [
        [0, 6, 4, 5, 5, 0.7, 0.4, 0, 0], [0.3, 13, 13, 10.5, 7.5, 1.35, 0.8, 0, 0], [0.55, 18.5, 23, 14, 9.5, 1.4, 1.3, 0, 0], [0.72, 21, 28, 15, 10, 1.15, 1.4, 0.2, 0.05], [0.86, 21.5, 28, 14.5, 9.8, 0.6, 1.2, 3.4, 0.3], [1, 20.5, 25, 11.5, 9.2, 0, 1, 6, 1],
      ],
    },
  },
  foliage: {
    kind: 'litter', litter: 14, clusterSize: 0.1, alphaTest: 0.45, tint: 0xffffff, transmit: [0.3, 0.2, 0.1], underside: 1, flutterScale: 0,
    growth: 0.58, mixedAges: 0.45, headSize: 1, sizeVary: 0.35, cones: 1,
  },
  params: {
    bed: { on: 'ground', amount: 11, stand: 'tufts', spread: 0.13, room: 0.028, tuft: [3, 6], twigs: 4 },
    radialSegs: 5, windWeightScale: 0, tileWorldSize: 0.12,
  },
};
