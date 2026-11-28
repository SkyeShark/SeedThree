// Forest mixes: which species a horizon forest is planted from, and how much of
// each (core/forest-scatter.js). Weights are shares of the trees; each species
// also grows in its own stands (a patch noise per species re-weights the mix
// across the land). At most four species per mix: the canopy field stores each
// one's share of a cell in one RGBA texel.
export const FOREST_MIXES = {
  broadleaf: {
    name: 'Broadleaf forest',
    biome: 'temperate',
    species: [
      { key: 'whiteOak', weight: 0.34 },
      { key: 'redMaple', weight: 0.26 },
      { key: 'tulipPoplar', weight: 0.2 },
      { key: 'sweetgum', weight: 0.2 },
    ],
  },
  conifer: {
    name: 'Conifer forest',
    biome: 'temperate',
    species: [
      { key: 'douglasFir', weight: 0.45 },
      { key: 'pine', weight: 0.3 },
      { key: 'loblolly', weight: 0.25 },
    ],
  },
};

export const DEFAULT_FOREST_MIX = 'broadleaf';
