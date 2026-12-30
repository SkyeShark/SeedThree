// Shared GUI control schema for Weber-Penn broadleaf species (oak, maple, poplar,
// sweetgum, beech, …). Each entry maps a slider to that species' own params, so
// every broadleaf gets the same vocabulary without duplicating the array.

import { CROWN_SHAPES } from '../ui/controls.js';

export const broadleafControls = [
  { key: 'height', name: 'Height (m)', min: 2, max: 40, step: 0.5, get: (s) => s.params.scale, set: (s, v) => { s.params.scale = v; } },
  { key: 'levels', name: 'Branch levels', min: 2, max: 4, step: 1, get: (s) => s.params.levels, set: (s, v) => { s.params.levels = Math.round(v); } },
  { key: 'crownShape', name: 'Crown shape', dropdown: CROWN_SHAPES, get: (s) => s.params.shape, set: (s, v) => { s.params.shape = Math.round(v); } },
  { key: 'branchDensity', name: 'Branch density', min: 2, max: 80, step: 1, get: (s) => s.params.branches[1] ?? 20, set: (s, v) => { s.params.branches[1] = Math.round(v); } },
  { key: 'branchAngle', name: 'Branch angle', min: 15, max: 110, step: 1, get: (s) => s.params.downAngle[1] ?? 50, set: (s, v) => { s.params.downAngle[1] = v; } },
  { key: 'gnarliness', name: 'Gnarliness', min: 0, max: 120, step: 1, get: (s) => s.params.curveV[1] ?? 40, set: (s, v) => { s.params.curveV[1] = v; } },
  { key: 'trunks', name: 'Trunks', min: 1, max: 4, step: 1, get: (s) => 1 + (s.params.baseSplits || 0), set: (s, v) => { s.params.baseSplits = Math.round(v) - 1; } },
  { key: 'trunkThickness', name: 'Trunk thickness', min: 0.4, max: 2.2, step: 0.05, get: () => 1, set: (s, v) => { s.params.ratio *= v; } },
  { key: 'leafSize', name: 'Leaf size', min: 0.05, max: 1.5, step: 0.01, get: (s) => s.foliage.size ?? 0.6, set: (s, v) => { s.foliage.size = v; } },
  { key: 'leavesPerBranch', name: 'Leaves / branch', min: 0, max: 30, step: 1, get: (s) => s.foliage.leavesPerBranch ?? 14, set: (s, v) => { s.foliage.leavesPerBranch = Math.round(v); } },
];

// The same for species whose cards carry whole leafy shoots (foliage.pictures): dials in a shoot's
// measure, and how full the crown is instead of a number of cards (core/fullness.js).
const OF_SHOOTS = {
  leafSize: { name: 'Shoot size (m)', min: 0.1, max: 1.2 },
  leavesPerBranch: { key: 'fullness', name: 'Crown fullness', min: 0.5, max: 12, step: 0.1, get: (s) => s.foliage.fullness, set: (s, v) => { s.foliage.fullness = v; } },
};
export const shootControls = broadleafControls.map((c) => ({ ...c, ...OF_SHOOTS[c.key] }));

// ... and for one whose preset describes fewer than four levels of branches.
export const levelsUpTo = (max, controls) => controls.map((c) => (c.key === 'levels' ? { ...c, max } : c));
