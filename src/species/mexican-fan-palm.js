// Mexican fan palm (Washingtonia robusta) — the tall, thin palm of warm cities, wild in the canyons of Baja California and Sonora: a mast 15 to 25 m high and hardly thicker than a stovepipe, from a swollen foot; on top a small, dense,
// round crown of bright green fans on red-margined, thorny stalks; under it the skirt of its dead leaves, as long as nobody cuts it, on wild palms down to the ground. Its flower stalks arch out through the crown and stay, bleached, for years.
//
// Trunk: the dichotomous generator without forks (docs/frond-builder.md). Everything above and on it: core/fan-fronds.js. The leaf picture's columns: scripts/texture/recipes/mexican_fan_palm_leaf.json.
import { fanPalmControls, fanPalmAdvanced, fanCells, fanColumns } from './fan-palm-controls.js';

const at = fanCells(16);

export const mexicanFanPalm = {
  name: 'Mexican Fan Palm',
  latin: 'Washingtonia robusta',
  bark: 'mexican_fan_palm_bark_albedo.png',
  leaf: 'mexican_fan_palm_leaf_albedo.png',
  biome: 'desert',
  fallenLimbs: false,
  groundTexture: 'desert_ground_albedo.png',
  rockTexture: 'desert_rock_albedo.png',
  foliageType: 'fronds',
  tileWorldSize: 0.93, // metres of real bark the tile covers
  plantSink: 0.1,
  lodDistanceMultipliers: { lod1: 1.2, lod2: 2.4, billboard: 7 },
  controls: fanPalmControls({ height: [3, 30], fan: [0.6, 1.5], leaves: [12, 60], stalks: 12 }),
  advancedControls: fanPalmAdvanced(),
  foliage: {
    mode: 'leaves', quads: 1, flutterScale: 0, skirted: true, // (every half of a segment takes the light by its own lean)
    tint: 0xffffff, vary: 0.12, underside: 0.25, alphaTest: 0.4, size: 0.2,
    mergeExportPiles: true, atlas: fanColumns(), // (where its pictures lie on the sheet)
    transmit: [0.689, 0.581, 0.502],
    frondCount: 38, frondCountVar: 0.13, frondLength: 0.96, droop: 1, deadCount: 0, trunkTopWind: 0.3,
    fan: {
      segments: 60, spread: 292, long: 1.0, sides: 0.68, split: [0.42, 0.31], pleat: 34, cup: 7, limp: [0.6, 8], free: [[0, 1], [0.3, 0.8], [0.6, 0.42], [1, 0.05]], unlike: 0.5, costa: { long: 0.12, bend: 26 }, threads: 0.15,
      rise: [[0, 4], [0.2, 26], [0.5, 60], [0.78, 94], [1, 124]], nod: [[0, 2], [0.28, 9], [0.5, 34], [0.75, 48], [1, 52]],
      stalk: 1.25, wide: 0.036, thick: 0.017, foot: 3.4, thorns: 22, thorn: 0.012, depth: 0.7, skirt: 0.2, dense: 1.5,
      dead: { spread: 132, limp: [2.8, 6], pleat: 58, hold: [[0, 124], [0.3, 146], [1, 160]] },
      bases: { share: 0.12, per: 44, arm: [0.2, 0.1], apart: 0.17, lift: 0.045, stump: [0.08, 0.07, 0.025], out: 26, gone: 0.75 },
      flowers: { many: 5, stage: 0.75, old: 0.4, long: [1.8, 2.5], thick: 0.014, bend: 112, bracts: 4, bract: [0.5, 0.045], branches: 9, branch: [0.5, 0.24], strands: 24, strand: 0.085, bloom: [0.009, 0.068], berries: 10, berry: [0.0088, 0.0086], set: 0.94, packed: true, most: 900 },
      cells: { ...fanColumns(), thorn: at(12) },
    },
  },
  params: {
    trunkHeight: 17, heightVar: 0.22, lean: 5, segmentLength: 1.6, trunkRadius: 0.15, trunkFlare: 0.7, trunkUndulation: 0.12, segRadiusKeep: 0.985, contRadiusKeep: 0.985,
    curlUp: 0.05, gnarliness: 1.6, armBend: 0, continuationKink: 1.4, radialSegs: 14, trunkSegRes: 6, segCurveRes: 3, branchRepel: 0, tileWorldSize: 0.93,
    trunk: { tall: 0.93, around: 1, girth: [[0, 1.12], [0.3, 1], [0.95, 0.88], [0.985, 0.6], [1, 0.08]], foot: [[0, 2.1], [0.12, 1.75], [0.35, 1.32], [0.8, 1.09], [1.6, 1]] },
  },
};
