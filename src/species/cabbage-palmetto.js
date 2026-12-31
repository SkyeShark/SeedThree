// Cabbage palmetto (Sabal palmetto) — the palm of the coasts and swamps from the Carolinas to Florida: a grey trunk of 6 to 14 m, bare or latticed with the split feet of its old leaves, and a crown as round and dense as a cabbage. Its
// leaf is neither fan nor feather: the thornless stalk runs on into the blade as a midrib and bends down, and the blade folds over it like a tent, its long tips hanging. In summer plumes of cream flowers hang out of the crown, in autumn black berries.
//
// Trunk: the dichotomous generator without forks (docs/frond-builder.md). Everything above and on it: core/fan-fronds.js. The leaf picture's columns: scripts/texture/recipes/cabbage_palmetto_leaf.json.
import { fanPalmControls, fanPalmAdvanced, fanCells, fanColumns } from './fan-palm-controls.js';

const at = fanCells(16);

export const cabbagePalmetto = {
  name: 'Cabbage Palmetto',
  latin: 'Sabal palmetto',
  bark: 'cabbage_palmetto_bark_albedo.png',
  leaf: 'cabbage_palmetto_leaf_albedo.png',
  biome: 'temperate',
  fallenLimbs: false,
  foliageType: 'fronds',
  tileWorldSize: 0.93, // metres of real bark the tile covers
  plantSink: 0.1,
  lodDistanceMultipliers: { lod1: 1.2, lod2: 2.4, billboard: 7 },
  controls: fanPalmControls({ height: [2, 18], fan: [0.7, 1.6], leaves: [15, 60] }),
  advancedControls: fanPalmAdvanced(),
  foliage: {
    mode: 'leaves', quads: 1, flutterScale: 0, skirted: true, // (every half of a segment takes the light by its own lean)
    tint: 0xffffff, vary: 0.12, underside: 0.25, alphaTest: 0.4, size: 0.2,
    mergeExportPiles: true, atlas: fanColumns(), // (where its pictures lie on the sheet)
    transmit: [0.647, 0.557, 0.415],
    frondCount: 36, frondCountVar: 0.15, frondLength: 1.0, droop: 1, deadCount: 0, trunkTopWind: 0.28,
    fan: {
      segments: 62, spread: 300, long: 1.0, sides: 0.66, split: [0.5, 0.38], pleat: 30, cup: 15, limp: [0.5, 4.6], unlike: 0.5, costa: { long: 0.5, bend: 78 }, threads: 0.35,
      rise: [[0, 5], [0.2, 26], [0.5, 62], [0.78, 90], [1, 112]], nod: [[0, 2], [0.5, 8], [1, 24]], sag: [[0, 6], [0.5, 20], [1, 30]],
      stalk: 1.15, wide: 0.034, thick: 0.022, foot: 3.6, thorns: 0, depth: 0.8, skirt: 0.13, dense: 1,
      dead: { stalk: 1, hold: [[0, 104], [0.5, 120], [1, 146]] },
      bases: { share: 0.5, per: 21, arm: [0.44, 0.14], apart: 0.44, lift: 0.09, stump: [0.12, 0.1, 0.03], out: 30, gone: 0.45 },
      flowers: { many: 6, ages: [0.4, 0.9], stage: 0.2, mostInFlower: 1900, old: 0.2, long: [2.5, 3.1], rise: [[0, 48], [1, 82]], bend: 92, bare: 0.36, branches: 22, branch: [0.52, 0.26], away: 44, strands: 27, strand: 0.125, hang: 1.05, bloom: [0.012, 0.068], berries: 6, berry: [0.0112, 0.0112], most: 1300 },
      cells: { ...fanColumns(), costa: at(9) },
    },
  },
  params: {
    trunkHeight: 8, heightVar: 0.28, lean: 9, segmentLength: 1.3, trunkRadius: 0.17, trunkFlare: 0.25, trunkUndulation: 0.1, segRadiusKeep: 0.995, contRadiusKeep: 0.995,
    curlUp: 0.08, gnarliness: 2.4, armBend: 0, continuationKink: 2, radialSegs: 13, trunkSegRes: 6, segCurveRes: 3, branchRepel: 0, tileWorldSize: 0.93,
    trunk: { tall: 0.93, around: 1, girth: [[0, 1.05], [0.5, 1], [0.9, 1.03], [0.965, 0.7], [1, 0.08]], foot: [[0, 1.32], [0.15, 1.15], [0.5, 1]] },
  },
};
