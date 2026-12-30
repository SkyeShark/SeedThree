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
  // the woods of the eastern United States, on good soil
  eastern: {
    name: 'Eastern woodland',
    biome: 'temperate',
    species: [
      { key: 'tulipPoplar', weight: 0.32 },
      { key: 'americanBeech', weight: 0.26 },
      { key: 'whiteOak', weight: 0.24 },
      { key: 'redMaple', weight: 0.18 },
    ],
  },
  // along a river, where the ground floods
  riverside: {
    name: 'Riverside wood',
    biome: 'temperate',
    species: [
      { key: 'silverMaple', weight: 0.34 },
      { key: 'americanSycamore', weight: 0.3 },
      { key: 'blackWalnut', weight: 0.18 },
      { key: 'redMaple', weight: 0.18 },
    ],
  },
  // lowland Europe
  european: {
    name: 'European broadleaf wood',
    biome: 'temperate',
    species: [
      { key: 'englishOak', weight: 0.34 },
      { key: 'europeanAsh', weight: 0.26 },
      { key: 'smallLeavedLime', weight: 0.2 },
      { key: 'sycamoreMaple', weight: 0.2 },
    ],
  },
  // the north, and land that burnt or was cut some decades ago
  northern: {
    name: 'Birch and aspen',
    biome: 'temperate',
    species: [
      { key: 'paperBirch', weight: 0.42 },
      { key: 'quakingAspen', weight: 0.36 },
      { key: 'northernRedOak', weight: 0.22 },
    ],
  },
};

export const DEFAULT_FOREST_MIX = 'broadleaf';
