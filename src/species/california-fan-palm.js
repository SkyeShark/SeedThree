// California fan palm (Washingtonia filifera) — the palm of the desert springs, from the Mojave to northern Baja California: half as tall as its slender sister and twice as thick, 9 to 15 m; an open crown of grey-green fans a metre and a
// half wide on long stout stalks, white threads curling out of every split; and the skirt of all its dead leaves, a haystack wider than the crown, often down to the ground.
//
// Trunk: the dichotomous generator without forks (docs/frond-builder.md). Everything above and on it: core/fan-fronds.js. The leaf picture's columns: scripts/texture/recipes/california_fan_palm_leaf.json.
import { fanPalmControls, fanPalmAdvanced, fanCells, fanColumns } from './fan-palm-controls.js';

const at = fanCells(16);

export const californiaFanPalm = {
  name: 'California Fan Palm',
  latin: 'Washingtonia filifera',
  bark: 'california_fan_palm_bark_albedo.png',
  leaf: 'california_fan_palm_leaf_albedo.png',
  biome: 'desert',
  fallenLimbs: false,
  groundTexture: 'desert_ground_albedo.png',
  rockTexture: 'desert_rock_albedo.png',
  foliageType: 'fronds',
  tileWorldSize: 1.24, // metres of real bark the tile covers
  plantSink: 0.1,
  lodDistanceMultipliers: { lod1: 1.2, lod2: 2.4, billboard: 7 },
  controls: fanPalmControls({ height: [3, 18], fan: [0.8, 1.8], leaves: [12, 60], stalks: 12 }),
  advancedControls: fanPalmAdvanced(),
  foliage: {
    mode: 'leaves', quads: 1, flutterScale: 0, skirted: true, // (every half of a segment takes the light by its own lean)
    tint: 0xffffff, vary: 0.12, underside: 0.25, alphaTest: 0.4, size: 0.2,
    mergeExportPiles: true, atlas: fanColumns(), // (where its pictures lie on the sheet)
    transmit: [0.65, 0.561, 0.551],
    frondCount: 38, frondCountVar: 0.15, frondLength: 1.25, droop: 1, deadCount: 0, trunkTopWind: 0.22,
    fan: {
      segments: 50, spread: 285, long: 1.25, sides: 0.6, split: [0.42, 0.34], pleat: 34, cup: 9, limp: [0.3, 2.6], unlike: 0.5, costa: { long: 0.12, bend: 20 }, threads: 0.33,
      rise: [[0, 4], [0.2, 26], [0.5, 60], [0.75, 94], [1, 134]], nod: [[0, 2], [0.35, 10], [0.6, 30], [1, 46]],
      stalk: 1.5, wide: 0.05, thick: 0.022, foot: 4, thorns: 16, thorn: 0.013, depth: 0.7, skirt: 0.62, dense: 1.7,
      dead: { segments: 20, spread: 118, limp: [3.4, 7], pleat: 60, turn: 80, stalk: 1.15, hold: [[0, 102], [0.2, 118], [1, 146]], most: 64 },
      bases: { share: 0.15, per: 40, arm: [0.24, 0.14], apart: 0.24, lift: 0.05, stump: [0.09, 0.1, 0.03], out: 26, gone: 0.8 },
      flowers: { many: 4, stage: 0.6, old: 0.25, long: [2.6, 3.6], thick: 0.018, bend: 118, bracts: 5, bract: [0.6, 0.055], bare: 0.42, branches: 10, branch: [0.5, 0.24], strands: 24, strand: 0.09, bloom: [0.009, 0.068], berries: 10, berry: [0.0092, 0.009], set: 0.94, packed: true, most: 900 },
      cells: { ...fanColumns(), thorn: at(12) },
    },
  },
  params: {
    trunkHeight: 9.5, heightVar: 0.25, lean: 4, segmentLength: 1.4, trunkRadius: 0.36, trunkFlare: 0.3, trunkUndulation: 0.12, segRadiusKeep: 0.985, contRadiusKeep: 0.985,
    curlUp: 0.05, gnarliness: 1.4, armBend: 0, continuationKink: 1.2, radialSegs: 16, trunkSegRes: 6, segCurveRes: 3, branchRepel: 0, tileWorldSize: 1.24,
    trunk: { tall: 1.24, around: 2, girth: [[0, 1.05], [0.4, 1], [0.92, 0.9], [0.97, 0.62], [1, 0.08]], foot: [[0, 1.36], [0.2, 1.2], [0.7, 1.05], [1.4, 1]] },
  },
};
