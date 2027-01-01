// Japanese honeysuckle (Lonicera japonica): a climber from eastern Asia, half evergreen, that lies as a loose, springy mat over fences, bushes and the ground of open woods all over eastern North America, where nobody asked it to.
// Endless thin stems that wind, always to the left, round whatever they meet and round one another; old ones in tan shreds of bark. In June two flowers together in every leaf axil toward the end of a shoot, white on the first
// day and yellow on the third, side by side; in September black berries, two and two; in winter half its leaves are still there, bronzed.
//
// The stems: core/twining.js. The leaves, plain ones and the lobed ones of strong spring shoots, are cut from photographs and given their year (scripts/texture/recipes/japanese_honeysuckle_*.json). The flowers: core/twin-flowers.js.
import { twinerControls, twinerAdvancedControls } from './twiner-controls.js';

/** (Each leaf stands in a kite of its own, two triangles that meet along its midrib; `long`: its length, stalk and all, as a share of the kite's.) */
const PLAIN = { wide: 0.5528, long: 0.8637, top: 0.86364 }, LOBED = { wide: 0.9243, long: 0.9128, top: 0.52276 }, OLD = 0.00732, SPRING = 0.25781, BRONZE = 0.50732, YOUNG = 0.75732;
const cell = (left, kind, share, size = 1) => ({ uv: [left, 0.01562, left + 0.23438, kind.top], widthRatio: kind.wide, size: (size * PLAIN.long) / kind.long, share });
/** The first half of the leaves is for short side shoots, the second for long ones (twining.js leaf.kinds): so many of all are fresh and light, so many of those on long shoots lobed, so many have bronzed. */
const wear = (young, lobed, bronze) => { const dark = 1 - young - bronze; return [cell(OLD, PLAIN, dark), cell(YOUNG, PLAIN, young), cell(BRONZE, PLAIN, bronze), cell(OLD, PLAIN, dark * (1 - lobed)), cell(YOUNG, PLAIN, young * (1 - lobed)), cell(SPRING, LOBED, (1 - bronze) * lobed, 0.9), cell(BRONZE, PLAIN, bronze)].filter((p) => p.share > 0); };
/** `keep`: how many leaves are left (in winter those at the ends of the shoots); `droop`: how far they hang (deg); `bloom`: how far flowers and berries have come (twin-flowers.js bloomStage); `red`: how much of the youngest wood is still red-brown and downy (twining.js skinned). */
const YEAR = [{ leaves: wear(0.3, 0.14, 0), keep: 0.87, droop: 10, bloom: 0.5, red: 0.14 }, { leaves: wear(0.12, 0.08, 0.05), keep: 0.87, droop: 12, bloom: 1.2, red: 0.1 }, { leaves: wear(0, 0, 0.62), keep: 0.53, droop: 30, bloom: 1.55, red: 0.06 }];
const season = {
  key: 'season', name: 'Season', dropdown: { 'June: in flower': 0, 'September: berries': 1, Winter: 2 }, get: (s) => s.season ?? 0,
  set: (s, v) => { const { leaves, keep, droop, bloom, red } = YEAR[Number(v)], c = s.params.climb; s.season = Number(v); c.leaf = { ...c.leaf, keep }; c.skinned = [c.skinned[0], red]; if (s.foliage) Object.assign(s.foliage, { pictures: leaves, droop, bloomStage: bloom }); },
};
const onLeaves = (key, name, min, max, step) => ({ key, name, min, max, step, get: (s) => s.foliage?.[key] ?? 1, set: (s, v) => { if (s.foliage) s.foliage[key] = v; } });
/** The parts of a flower, its berries and stalks in their picture (scripts/texture/recipes/japanese_honeysuckle_flowers.json). */
const PIECES = {
  upper: { white: [{ mm: [14.5, 21.408], mid: [0.4851, 0.6751], foot: 2.329, long: 15.5, uv: [0.49805, 0.61719, 0.62598, 0.99414] }], cream: [{ mm: [14.5, 21.408], mid: [0.4851, 0.6751], foot: 2.329, long: 15.5, uv: [0.63184, 0.61719, 0.75977, 0.99414] }], yellow: [{ mm: [14.5, 21.408], mid: [0.4851, 0.6751], foot: 2.329, long: 15.5, uv: [0.76562, 0.61719, 0.89355, 0.99414] }] },
  lower: { white: [{ mm: [3.4, 16], mid: [0.5, 0], foot: 0, uv: [0.92676, 0.54102, 0.9502, 0.75977] }], cream: [{ mm: [3.4, 16], mid: [0.5, 0], foot: 0, uv: [0.95605, 0.54102, 0.97949, 0.75977] }], yellow: [{ mm: [3.4, 16], mid: [0.5, 0], foot: 0, uv: [0.92676, 0.31055, 0.9502, 0.5293] }] },
  tube: { white: [{ uv: [0.89941, 0.77148, 0.9209, 0.99414] }], cream: [{ uv: [0.92676, 0.77148, 0.94824, 0.99414] }], yellow: [{ uv: [0.9541, 0.77148, 0.97559, 0.99414] }] },
  side: { white: [{ mm: [29.144, 53.526], mid: [0.4524, 0.6337], foot: 11.834, long: 33.5, uv: [0.00293, 0.4082, 0.16211, 0.99414] }], cream: [{ mm: [29.144, 53.526], mid: [0.4524, 0.6337], foot: 11.834, long: 33.5, uv: [0.16797, 0.4082, 0.32715, 0.99414] }], yellow: [{ mm: [29.144, 53.526], mid: [0.4524, 0.6337], foot: 11.834, long: 33.5, uv: [0.33301, 0.4082, 0.49219, 0.99414] }] },
  front: { white: [{ mm: [32.983, 34.258], mid: [0.4553, 0.2889], foot: 3.583, long: 21.5, uv: [0.49805, 0.23047, 0.67871, 0.60547] }], cream: [{ mm: [32.983, 34.258], mid: [0.4553, 0.2889], foot: 3.583, long: 21.5, uv: [0.68457, 0.23047, 0.86523, 0.60547] }], yellow: [{ mm: [32.983, 34.258], mid: [0.4553, 0.2889], foot: 3.583, long: 21.5, uv: [0.00293, 0.02148, 0.18359, 0.39648] }] },
  bud: { green: [{ uv: [0.89941, 0.53711, 0.9209, 0.75977] }] },
  anther: { tan: [{ mm: [1.369, 3.818], mid: [0.5076, 0.3802], foot: 0.349, long: 2.8, uv: [0.88867, 0.43555, 0.9043, 0.52539] }] },
  stigma: { green: [{ mm: [2.715, 2.415], mid: [0.5, 0.5], foot: 0.307, long: 1.7, uv: [0.87109, 0.36719, 0.90332, 0.42383] }] },
  berry: { black: [{ uv: [0.18945, 0.27539, 0.25, 0.39648] }], green: [{ uv: [0.25586, 0.27539, 0.31641, 0.39648] }] },
  bract: { green: [{ mm: [5.461, 11.456], mid: [0.4458, 0.5165], foot: 2.172, long: 9, uv: [0.95605, 0.38477, 0.99023, 0.5293] }] },
  stalk: { green: [{ uv: [0.87109, 0.5, 0.88281, 0.60547] }] },
};

export const japaneseHoneysuckle = {
  name: 'Japanese Honeysuckle',
  latin: 'Lonicera japonica',
  category: 'shrub',
  bark: 'japanese_honeysuckle_albedo.png',
  leaf: 'japanese_honeysuckle_seasons_albedo.png',
  biome: 'temperate',
  tileWorldSize: 1.0,
  barkLayers: { breakup: 0, young: 0, macro: 0.08, grime: 0.12 },
  plantSink: 0.02,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.5, billboard: 7 },
  season: 0,
  controls: [...twinerControls({ first: 'rails', leaf: 0.557, leafLong: [2, 9], thick: [2, 20], leafEvery: [2, 9], whipLong: [0.2, 1.6], starts: [1, 12], startsFence: [1, 36], startsThicket: [1, 48], startsGround: [1, 48] }), season, onLeaves('flowers', 'Flowers, and later berries', 0, 1, 0.01)],
  advancedControls: [...twinerAdvancedControls(), onLeaves('headSize', 'Size of the flowers', 0.7, 1.5, 0.05)],
  bloomStalks: { map: 'japanese_honeysuckle_flowers', cut: 0.42, at: 'axils', colours: ['white', 'yellow'], pieces: PIECES, head: { form: 'twins' } },
  foliage: {
    pictures: YEAR[0].leaves, picturePer: 'twig', apart: true, leafUV: YEAR[0].leaves[0].uv, widthRatio: PLAIN.wide,
    clustersPerBranch: 1, clusterSize: 0.11, clusterSizeVar: 0.3, clusterQuads: 1,
    blade: { fold: 13, curl: 26, kite: 0.34, far: [1, 1] }, farther: { keep: [0.62, 0.285], grow: [1.25, 1.74], shell: 0 }, underside: 0.55,
    alphaTest: 0.42, tint: 0xffffff, transmit: [0.131, 0.187, 0.012],
    downAngle: 6, downAngleV: 8, droop: 10, droopV: 12, level: 0.82, startFrac: 0.9,
    parentSprays: 0, lengthScaled: 0, windFloor: 0.05, flutterScale: 2,
    flowers: 0.3, bloomStage: YEAR[0].bloom, headSize: 1,
  },
  params: {
    climb: {
      ways: 'winds', on: 'rails', hand: -1, dense: 1.5, stout: 0.0034, cuts: 0.0015, proud: 0.5, pieces: [0.1, 0.1, 3], lower: 0.4, piles: 0.95, wary: true, age: 0.92, host: true,
      height: 2.8, radius: 0.03, bent: 1, width: { tree: 1, rails: 3.5, wires: 3.5, thicket: 1.8, ground: 1.7 }, starts: { tree: 4, rails: 7, wires: 7, thicket: 16, ground: 11 },
      thick: 0.0055, thin: 0.0008, turns: 0.5, rope: 0.15, swell: 0.12, bite: 0.25, whips: 1.5, whip: 0.85, twiners: 0.25, bare: 0.04, stiff: 1.3e9,
      sprays: { every: 0.086, long: 0.25, vary: 0.5, thick: 0.001 },
      leaf: { every: 0.042, close: 0.72, pairs: true, weight: 0.0003, stalk: 0.002, long: 0.06, lasts: 0.5, keep: 0.87, inner: 0.35, kinds: 2, light: 0.9, ends: true },
      skins: { tree: { u: [6 / 1024, 250 / 1024], wide: 0.16, tall: 0.64, closes: true }, wood: { u: [0.256, 0.494], wide: 0.16, tall: 0.64 }, old: { u: [0.506, 0.744], wide: 0.041, tall: 0.16384 }, young: { u: [0.756, 0.869], wide: 0.0075, tall: 0.06 }, shoot: { u: [0.881, 0.994], wide: 0.0075, tall: 0.06 } }, skinned: [0.0022, 0.14],
    },
    plantVary: { size: 0.16, stems: 0.2, girth: 0.14, long: 0.14 },
    radialSegs: 3, minRadius: 0.0006, tileWorldSize: 1.0, windWeightScale: 1,
  },
};
