// Organ pipe cactus (Stenocereus thurberi), of the hot slopes of the Sonoran Desert: no trunk, but ten to thirty slender columns from one root crown, 2.5 to
// 5 m tall and 12 to 18 cm thick, that lean out at the ground and then stand upright, side by side like the pipes of an organ. Twelve to nineteen low,
// round ribs, close rows of short dark spines, and a waist in every column where a cold winter stopped its growth. Grown by the L-system
// (core/dichotomous.js: many stems, hardly a branch) and clothed by core/cactus-body.js, as the saguaro is.

import { saguaro } from './saguaro.js';

const { controls } = saguaro, dial = (key) => controls.find((c) => c.key === key);

export const organPipeCactus = {
  ...saguaro,
  name: 'Organ Pipe Cactus',
  latin: 'Stenocereus thurberi',
  bark: 'organ_pipe_skin_albedo.png', // the saguaro's waxy skin in this plant's livelier green
  leaf: 'organ_pipe_areoles_albedo.png', // its rows of dark felt cushions with their stars of spines (scripts/texture/areole_rows.py)
  lodDistanceMultipliers: { lod1: 1.2, lod2: 2.4, billboard: 7 },
  plantSink: 0.06,
  cactusBody: {
    ribs: 15,
    ribDepth: 0.155,
    spineLength: 0.62,    // (the scale its picture is drawn for)
    blooms: 'none',
    bloomShare: 0.5,
    holes: 0,
    waists: [2, 5],       // a column is drawn in where a winter stopped it
    footHeight: 0.3,      // its ribs run down nearly to the ground
    neck: 0.62,
    spineAge: [0.95, 0.5], // grey and black below, browner at the growing tips
    rungs: [
      { gap: 0.9, bend: 10, across: [0, 0.15, 0.5, 0.85, 1], dome: [0.36, 0.7, 0.92, 1], out: 1, foot: [0.18, 0.45], neck: true },
      { gap: 1.1, bend: 15, across: [0, 0.5], dome: [0.5, 0.85, 1], over: true, out: 0, foot: [0.3], flat: 0.6 },
      { gap: 1.4, bend: 22, across: null, sides: 10, dome: [0.65, 1], over: false, out: 0, foot: [] }, // (its ribs and rows are shaded)
      { gap: 1.8, bend: 28, sides: 7 },
    ],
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
  advancedControls: [
    { key: 'unlike', name: 'How unlike the plants are', min: 0, max: 1.5, step: 0.05, get: (s) => s.params.unlike ?? 1, set: (s, v) => { s.params.unlike = v; } },
    { key: 'stemVary', name: 'How unlike the columns are', min: 0, max: 0.8, step: 0.02, get: (s) => s.params.stemVary, set: (s, v) => { s.params.stemVary = v; } },
    { key: 'waists', name: 'Winters that drew them in', min: 0, max: 10, step: 1, get: (s) => s.cactusBody.waists[1], set: (s, v) => { s.cactusBody.waists = [Math.floor(v / 2), Math.round(v)]; } },
    { key: 'gnarliness', name: 'Waver', min: 0, max: 14, step: 1, get: (s) => s.params.gnarliness, set: (s, v) => { s.params.gnarliness = v; } },
    { key: 'spineAge', name: 'Age of the thorns', min: 0, max: 1, step: 0.05, get: (s) => s.cactusBody.spineAge[0], set: (s, v) => { s.cactusBody.spineAge = [v, v * 0.53]; } },
    { key: 'trunkSegRes', name: 'Bends in a run', min: 2, max: 12, step: 1, get: (s) => s.params.trunkSegRes, set: (s, v) => { s.params.trunkSegRes = Math.round(v); } },
  ],
  params: {
    ...saguaro.params,
    trunks: 26,
    crownFill: true,        // columns all over the root crown, those in the middle upright
    rootCrownRadius: 0.5,
    trunkSplayDeg: 80,
    plantVary: { size: 0.24, stems: 0.45, girth: 0.1, splay: 0.12 }, // ten pipes or thirty
    stemVary: 0.36,         // tall old columns beside young ones
    firstForkHeight: 0.5,
    forkGenerations: 8,     // up to four or five metres
    curlUp: 0.6,            // out along the ground, upright within a metre
    branchiness: 0,         // it divides at the ground alone (a frost that kills a tip makes a column branch)
    forkTriChance: 0,
    armMinHeightFrac: 0.15,
    armLength: 0.5,
    forkSpread: 80,
    trunkRadius: 0.081,
    trunkPinch: 0.22,
    trunkSegRes: 5,
    gnarliness: 4,
    continuationKink: 3,
    branchRepel: 0.2,       // side by side, not fanned out
    windWeightScale: 0.1,
  },
};
