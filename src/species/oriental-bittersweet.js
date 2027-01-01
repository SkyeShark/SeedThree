// Oriental bittersweet (Celastrus orbiculatus): a woody vine from eastern Asia, by now an invader along every wood edge of eastern North America. It has nothing to hold on with; it winds,
// always to the right, round young trees, fences and itself, until it hangs over them like a coat, and the bark of the tree it sits on swells over it. In June in full leaf, small green fruits
// in the axils; in October clear yellow, and along the whole shoot the capsules split in three and show their scarlet hearts, which hang on all winter.
//
// The stems: core/twining.js. Two kinds of leaves, both cut from one photograph and given their year (scripts/texture/recipes/oriental_bittersweet_*.json): round ones on the short flowering
// shoots, pointed ones on the long climbing ones.
import { twinerControls, twinerAdvancedControls } from './twiner-controls.js';

// (each stands in a kite of its own, two triangles that meet along its midrib; `long`: its length, stalk and all, as a share of the kite's; the pointed ones are longer than the round by a sixth)
const ROUND = { wide: 0.5533, long: 0.7601, u: 0.134 }, POINTED = { wide: 0.4266, long: 0.8871, u: 0.10332 }, LONGER = 1.16;
const LEFT = [0.01625, 0.19786, 0.34926, 0.53086, 0.68227, 0.86387], cell = (i, share) => { const k = i % 2 ? POINTED : ROUND; return { uv: [LEFT[i], 0.01562, LEFT[i] + k.u, 0.98438], widthRatio: k.wide, size: i % 2 ? (LONGER * ROUND.long) / POINTED.long : 1, share }; };
/** Shares of green, turning and yellow leaves, the same for both kinds. */
const wear = (green, turning, yellow) => [0, 1].flatMap((kind) => [green, turning, yellow].map((share, i) => cell(2 * i + kind, share))).filter((p) => p.share > 0);
/** `keep`: how many leaves are left; `fruit`: how far it has come (axil-fruit.js fruitStage); `green`: how much of the youngest wood still has its green skin (twining.js skinned). */
const YEAR = [{ leaves: wear(1, 0, 0), keep: 1, fruit: 0.2, green: 0.09 }, { leaves: wear(0.86, 0.12, 0.02), keep: 1, fruit: 0.55, green: 0.06 }, { leaves: wear(0.06, 0.28, 0.66), keep: 0.66, fruit: 1, green: 0.02 }, { leaves: wear(0, 0, 1), keep: 0, fruit: 1.25, green: 0 }];
const season = {
  key: 'season', name: 'Season', dropdown: { June: 0, September: 1, 'October: yellow': 2, Winter: 3 }, get: (s) => s.season ?? 0,
  set: (s, v) => { const { leaves, keep, fruit, green } = YEAR[Number(v)], c = s.params.climb; s.season = Number(v); c.leaf = { ...c.leaf, keep }; c.skinned = [c.skinned[0], green]; if (s.foliage) Object.assign(s.foliage, { pictures: leaves, fruitStage: fruit }); },
};
const onLeaves = (key, name, min, max, step) => ({ key, name, min, max, step, get: (s) => s.foliage?.[key] ?? 1, set: (s, v) => { if (s.foliage) s.foliage[key] = v; } });
/** The fruit's skins, a valve and the stalks in their picture (scripts/texture/recipes/oriental_bittersweet_fruit.json). */
const PIECES = {
  heart: { scarlet: [{ uv: [0.68945, 0.51562, 0.92578, 0.98828] }] },
  ball: { yellow: [{ uv: [0.00586, 0.49609, 0.25195, 0.98828] }], green: [{ uv: [0.26367, 0.49609, 0.50977, 0.98828] }] },
  valve: { yellow: [{ mm: [7.593, 11.632], mid: [0.5793, 0.3186], foot: 0.778, long: 9.4, uv: [0.52148, 0.51172, 0.67773, 0.98828] }] },
  stalk: { brown: [{ uv: [0.9375, 0.62109, 0.9707, 0.98828] }], green: [{ uv: [0.9375, 0.23047, 0.9707, 0.59766] }] },
};

export const orientalBittersweet = {
  name: 'Oriental Bittersweet',
  latin: 'Celastrus orbiculatus',
  category: 'shrub',
  bark: 'oriental_bittersweet_albedo.png',
  leaf: 'oriental_bittersweet_seasons_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.0,
  barkLayers: { breakup: 0, young: 0, macro: 0.08, grime: 0.15 },
  plantSink: 0.02,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.5, billboard: 7 },
  season: 0,
  controls: [...twinerControls({ first: 'tree', leaf: 0.453, leafLong: [3, 12] }), season, onLeaves('fruit', 'Fruit', 0, 1, 0.01)],
  advancedControls: [...twinerAdvancedControls(), onLeaves('fruitSize', 'Size of the fruit', 0.7, 1.5, 0.05)],
  bloomStalks: { map: 'oriental_bittersweet_fruit', cut: 0.42, at: 'axils', colours: ['yellow'], pieces: PIECES, head: { form: 'capsules' } },
  foliage: {
    pictures: YEAR[0].leaves, picturePer: 'twig', apart: true, leafUV: YEAR[0].leaves[0].uv, widthRatio: ROUND.wide,
    clustersPerBranch: 1, clusterSize: 0.1723, clusterSizeVar: 0.26, clusterQuads: 1,
    blade: { fold: 11, curl: 34, kite: 0.5, far: [1, 1] }, farther: { keep: [1, 0.42], grow: [1, 1.46], shell: 0 },
    alphaTest: 0.42, tint: 0xffffff, transmit: [0.879, 0.654, 0.077], // (the light through a leaf has the leaf's own colour in the picture)
    downAngle: 6, downAngleV: 8, droop: 12, droopV: 12, level: 0.82, startFrac: 0.9,
    parentSprays: 0, lengthScaled: 0, windFloor: 0.05, flutterScale: 2,
    fruit: 0.42, fruitStage: YEAR[0].fruit, fruitSize: 1,
  },
  params: {
    climb: {
      ways: 'winds', wary: true, on: 'tree', hand: 1, age: 0.75, host: true,
      height: 3.6, radius: 0.036, bent: 1, width: { tree: 1, rails: 4.6, wires: 4.6, thicket: 2.4, ground: 2.4 }, starts: { tree: 4, rails: 7, wires: 8, thicket: 14, ground: 9 },
      thick: 0.013, thin: 0.0011, turns: 1, rope: 0.55, swell: 0.56, bite: 0.6, whips: 1, whip: 1.05, twiners: 1, bare: 0.1, stiff: 3.4e9,
      sprays: { every: 0.09, long: 0.28, vary: 0.45, thick: 0.0014 },
      leaf: { every: 0.044, close: 0.58, pairs: false, weight: 0.0009, stalk: 0.003, long: 0.09, lasts: 0.42, keep: 1, kinds: 2 },
      skins: { tree: { u: [6 / 1024, 250 / 1024], wide: 0.16, tall: 0.64, closes: true }, wood: { u: [0.256, 0.494], wide: 0.16, tall: 0.64 }, old: { u: [0.506, 0.744], wide: 0.05, tall: 0.2 }, young: { u: [0.756, 0.869], wide: 0.012, tall: 0.096 }, shoot: { u: [0.881, 0.994], wide: 0.012, tall: 0.096 } }, skinned: [0.0046, 0.09],
    },
    plantVary: { size: 0.16, stems: 0.25, girth: 0.14 },
    radialSegs: 4, minRadius: 0.0008, tileWorldSize: 1.0, windWeightScale: 1,
  },
};
