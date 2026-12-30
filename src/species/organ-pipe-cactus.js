// Organ pipe cactus (Stenocereus thurberi), of the hot slopes of the Sonoran Desert: no trunk, but ten to thirty slender columns from one root crown, 2.5 to
// 5 m tall and 12 to 18 cm thick, that lean out at the ground and then stand upright, side by side like the pipes of an organ. Twelve to nineteen low,
// round ribs, close rows of short dark spines, and a waist in every column where a cold winter stopped its growth. Grown by the L-system
// (core/dichotomous.js: many stems, hardly a branch) and clothed by core/cactus-body.js, as the saguaro is.

import { saguaro } from './saguaro.js';

const { controls, advancedControls } = saguaro, dial = (key) => controls.find((c) => c.key === key);

export const organPipeCactus = {
  ...saguaro,
  name: 'Organ Pipe Cactus',
  latin: 'Stenocereus thurberi',
  bark: 'organ_pipe_skin_albedo.png', // the saguaro's waxy skin in this plant's livelier green
  lodDistanceMultipliers: { lod1: 1.2, lod2: 2.4, billboard: 7 },
  plantSink: 0.06,
  cactusBody: {
    ribs: 15,
    ribDepth: 0.1,
    spineLength: 0.42,
    blooms: 'none',
    bloomShare: 0.5,
    holes: 0,
    waists: [2, 5],       // a column is drawn in where a winter stopped it
    spineAge: 0.95,       // short dark spines on black cushions from foot to tip
    // slender columns, many of them: fewer rings and points than one stout saguaro
    rungs: [{ gap: 0.5, bend: 11, across: [0, 0.24, 0.5, 0.76], dome: [0.4, 0.72, 0.92, 1], out: 1, foot: [0.12, 0.3, 0.6] }, { gap: 0.8, bend: 17, across: [0, 0.5], dome: [0.5, 0.85, 1], foot: [0.15, 0.5] }, { gap: 1.3, bend: 26 }],
  },
  barkDamage: 0.22,
  controls: [
    { key: 'stems', name: 'Columns', min: 3, max: 34, step: 1, get: (s) => s.params.trunks, set: (s, v) => { s.params.trunks = Math.round(v); } },
    { ...dial('trunkHeight'), name: 'Column growth (m/seg)', min: 0.3, max: 1.1, step: 0.05 },
    { ...dial('forkGenerations') },
    { key: 'splay', name: 'Lean at the ground (°)', min: 5, max: 85, step: 1, get: (s) => s.params.trunkSplayDeg, set: (s, v) => { s.params.trunkSplayDeg = v; } },
    { key: 'crownWidth', name: 'Root crown (m)', min: 0.1, max: 1, step: 0.05, get: (s) => s.params.rootCrownRadius, set: (s, v) => { s.params.rootCrownRadius = v; } },
    { ...dial('branchiness') },
    { ...dial('curlUp'), max: 1.4 },
    { ...dial('ribCount') },
    { ...dial('ribDepth') },
    { ...dial('trunkThickness') },
    { ...dial('spineLength'), min: 0.2 },
    { ...dial('blooms') },
    { ...dial('bloomShare') },
  ],
  advancedControls,
  params: {
    ...saguaro.params,
    trunks: 21,
    crownFill: true,        // columns all over the root crown, those in the middle upright
    rootCrownRadius: 0.42,
    trunkSplayDeg: 82,
    stemVary: 0.36,         // tall old columns beside young ones
    firstForkHeight: 0.5,
    forkGenerations: 8,     // up to four or five metres
    curlUp: 0.5,            // out along the ground, upright within a metre or so
    branchiness: 0.05,      // now and then a column divides
    forkTriChance: 0,
    armMinHeightFrac: 0.15,
    armLength: 0.5,
    forkSpread: 80,
    trunkRadius: 0.082,
    trunkPinch: 0.22,
    trunkSegRes: 5,
    gnarliness: 4,
    continuationKink: 3,
    branchRepel: 0.2,       // side by side, not fanned out
    windWeightScale: 0.1,
  },
};
