// The dials of the fan palms (core/fan-fronds.js), each species with its own reach, and where a column of a leaf picture lies (scripts/texture/fan_segments.py).

/** The columns of a picture `many` columns wide, each `column` texels with `gutter` texels of its own edge on either side: column -> [u0, v0, u1, v1]. */
export const fanCells = (many, column = 128, gutter = 3) => (i) => [(column * i + gutter) / (column * many), 0, (column * (i + 1) - gutter) / (column * many), 1];

/** The sixteen columns every fan palm's picture has: three living segments and an old one, two bleached and two in their first year of death, a thread, a stalk from above, from beneath and dead, its thorns (or whatever else the species has),
 * the foot of an old leaf, a strand in flower, the skin of a berry (ripe below, green above). */
export const fanColumns = (at = fanCells(16)) => ({ live: [at(0), at(1), at(2)], old: [at(3), at(1)], dead: [at(6), at(7), at(5)], faded: [at(4), at(5)], thread: at(8), stalk: at(9), under: at(10), deadStalk: at(11), base: at(13), bloom: at(14), berry: at(15) });

const dial = (key, name, min, max, step, get, set) => ({ key, name, min, max, step, get: (s) => get(s.foliage), set: (s, v) => { if (s.foliage) set(s.foliage, v); } });
const fan = (key, name, min, max, step, get, change) => dial(key, name, min, max, step, (f) => get(f.fan) ?? 0, (f, v) => { f.fan = { ...f.fan, ...change(f.fan, v) }; });
export const fanPalmControls = ({ height, fan: size, leaves, stalks = 10, fibre = false }) => [
  { key: 'trunkHeight', name: 'Height (m)', min: height[0], max: height[1], step: 0.5, get: (s) => s.params.trunkHeight, set: (s, v) => { s.params.trunkHeight = v; } },
  dial('frondCount', 'Living leaves', leaves[0], leaves[1], 1, (f) => f.frondCount, (f, v) => { f.frondCount = Math.round(v); }),
  dial('frondLength', 'Fan size (m)', size[0], size[1], 0.05, (f) => f.frondLength, (f, v) => { f.frondLength = v; }),
  dial('droop', 'Droop', 0, 1.8, 0.05, (f) => f.droop, (f, v) => { f.droop = v; }),
  fan('skirt', 'Skirt of dead leaves', 0, 1, 0.02, (f) => f.skirt, (f, v) => ({ skirt: v })),
  fan('bases', 'Old leaf bases', 0, 1, 0.05, (f) => f.bases?.share, (f, v) => ({ bases: { ...f.bases, share: v } })),
  ...(fibre ? [fan('fibre', 'Fibre on the trunk', 0, 1, 0.05, (f) => f.fibre?.share, (f, v) => ({ fibre: { ...f.fibre, share: v } }))] : []),
  fan('flowers', 'Flower and fruit stalks', 0, stalks, 1, (f) => f.flowers?.many, (f, v) => ({ flowers: { ...f.flowers, many: Math.round(v) } })),
  fan('stage', 'From flower to ripe fruit', 0, 1, 0.05, (f) => f.flowers?.stage, (f, v) => ({ flowers: { ...f.flowers, stage: v } })),
];
export const fanPalmAdvanced = () => [
  { key: 'heightVar', name: 'Height variation / seed', min: 0, max: 0.5, step: 0.01, get: (s) => s.params.heightVar, set: (s, v) => { s.params.heightVar = v; } },
  { key: 'lean', name: 'Lean (°)', min: 0, max: 30, step: 1, get: (s) => s.params.lean, set: (s, v) => { s.params.lean = v; } },
  { key: 'trunkThickness', name: 'Trunk thickness', min: 0.5, max: 1.8, step: 0.05, get: () => 1, set: (s, v) => { s.params.trunkRadius *= v; } },
  fan('stalk', 'Leaf stalks (m)', 0.4, 2.2, 0.05, (f) => f.stalk, (f, v) => ({ stalk: v })),
  fan('split', 'How far the fans are whole', 0.15, 0.8, 0.02, (f) => f.split[0], (f, v) => ({ split: [v, v * (f.split[1] / f.split[0])] })),
  fan('threads', 'Threads', 0, 2, 0.1, (f) => f.threads, (f, v) => ({ threads: v })),
  fan('fruitSet', 'Berries on a strand', 0, 16, 1, (f) => f.flowers?.berries, (f, v) => ({ flowers: { ...f.flowers, berries: Math.round(v) } })),
];
