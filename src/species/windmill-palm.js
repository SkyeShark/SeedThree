// Windmill palm (Trachycarpus fortunei) — the hardiest of the tall palms, from the mountains of China into gardens under snow: 4 to 9 m, the trunk wrapped in the coarse brown fibre of its old leaf sheaths, their stumps sticking out of it;
// stiff fans, nearly a full circle and hardly more than a metre across, cut to their middle and deeper into some forty narrow segments, on thin stalks; between them short, dense, yellow flower stalks.
//
// Trunk: the dichotomous generator without forks (docs/frond-builder.md). Everything above and on it: core/fan-fronds.js. The leaf picture's columns: scripts/texture/recipes/windmill_palm_leaf.json.
import { fanPalmControls, fanPalmAdvanced, fanCells, fanColumns } from './fan-palm-controls.js';

const at = fanCells(16);

export const windmillPalm = {
  name: 'Windmill Palm',
  latin: 'Trachycarpus fortunei',
  bark: 'windmill_palm_bark_albedo.png',
  leaf: 'windmill_palm_leaf_albedo.png',
  biome: 'temperate',
  fallenLimbs: false,
  foliageType: 'fronds',
  tileWorldSize: 0.6, // metres of real bark the tile covers
  plantSink: 0.1,
  lodDistanceMultipliers: { lod1: 0.8, lod2: 1.6, billboard: 4.5 },
  controls: fanPalmControls({ height: [1, 12], fan: [0.35, 0.9], leaves: [12, 60], fibre: true }),
  advancedControls: fanPalmAdvanced(),
  foliage: {
    mode: 'leaves', quads: 1, flutterScale: 0, skirted: true, // (every half of a segment takes the light by its own lean)
    tint: 0xffffff, vary: 0.12, underside: 0.25, alphaTest: 0.4, size: 0.2,
    mergeExportPiles: true, atlas: fanColumns(), // (where its pictures lie on the sheet)
    transmit: [0.591, 0.499, 0.071],
    frondCount: 36, frondCountVar: 0.15, frondLength: 0.62, droop: 1, deadCount: 0, trunkTopWind: 0.28,
    fan: {
      segments: 44, spread: 330, long: 0.62, sides: 0.72, split: [0.37, 0.28], pleat: 40, folded: true, flat: 0.62, far: { broad: 1.17, glow: 0.87 }, cup: 5, limp: [0.12, 1.25], unlike: 0.6, turn: 18, threads: 0,
      free: [[0, 1], [0.4, 0.94], [0.8, 0.72], [1, 0.3]], age: [[0, 0.3], [0.5, 0.8], [1, 1.5]],
      rise: [[0, 5], [0.25, 34], [0.55, 70], [0.8, 100], [1, 132]], nod: [[0, 4], [0.5, 16], [1, 36]],
      stalk: 0.72, wide: 0.021, thick: 0.013, foot: 3.2, thorns: 0, depth: 0.5, narrow: 0.8, skirt: 0.2, dense: 1.1,
      dead: { segments: 24, spread: 240, hold: [[0, 128], [0.3, 150], [1, 162]] },
      bases: { share: 0.8, per: 34, arm: [0.12, 0.055], apart: 0.07, lift: 0.035, stump: [0.17, 0.024, 0.013], out: 34, gone: 0.6 },
      fibre: { share: 0.96, rags: 52, rag: [0.26, 0.1], hairs: 620, hair: [0.05, 0.2], lying: 0.62, tuft: 260, off: 0.028 },
      flowers: { many: 6, ages: [0.4, 1], stage: 0.1, old: 0.2, long: [0.55, 0.8], thick: 0.013, rise: [[0, 44], [1, 98]], bend: 58, bare: 0.32, branches: 12, branch: [0.2, 0.09], away: 38, strands: 17, strand: 0.06, hang: 0.6, bloom: [0.014, 0.068], berries: 7, berry: [0.0095, 0.0118], packed: true, most: 1300 },
      cells: { ...fanColumns(), cloth: at(12) },
    },
  },
  params: {
    trunkHeight: 4.6, heightVar: 0.25, lean: 6, segmentLength: 0.9, trunkRadius: 0.115, trunkFlare: 0.1, trunkUndulation: 0.12, segRadiusKeep: 1.02, contRadiusKeep: 1.02,
    curlUp: 0.08, gnarliness: 2.2, armBend: 0, continuationKink: 1.8, radialSegs: 12, trunkSegRes: 6, segCurveRes: 3, branchRepel: 0, tileWorldSize: 0.6,
    trunk: { tall: 0.6, around: 1, girth: [[0, 0.9], [0.5, 1], [0.88, 1.25], [0.95, 0.95], [1, 0.08]], foot: [[0, 1.15], [0.2, 1.05], [0.5, 1]] },
  },
};
