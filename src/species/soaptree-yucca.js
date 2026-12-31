// Soaptree yucca (Yucca elata), of the desert grasslands and dunes from Arizona to Texas and Chihuahua: one to a few leaning
// trunks, 1 to 4 m tall and hardly ever divided, dressed to the ground in the dead leaves of all their years; on each a ball of some
// hundred narrow, stiff, pale-edged leaves with fine threads curling off them; and high above, on a bare stalk, a spire of hanging
// white bells. The dry stalks of other years stand on beside it with their split pods. Grown by the L-system (core/dichotomous.js)
// and clothed leaf by leaf (core/yucca-leaves.js), as the Joshua tree is; the flower stalks grow too (core/flower-stalk.js).
import { joshuaTree } from './joshua-tree.js';

const share = (key, name) => ({ key, name, min: 0, max: 1, step: 0.05, get: (s) => s.foliage[key], set: (s, v) => { s.foliage[key] = v; } });
const dial = (key) => [...joshuaTree.controls, ...joshuaTree.advancedControls].find((c) => c.key === key);

export const soaptreeYucca = {
  name: 'Soaptree Yucca',
  latin: 'Yucca elata',
  bark: 'joshua_tree_albedo.png',
  thatchBark: 'soaptree_thatch_albedo.png', // what a trunk wears under its skirt of dead leaves
  headBark: 'soaptree_head_albedo.png', // ...and inside the heads: the feet of the leaves
  leaf: 'soaptree_blade_albedo.png', // 16 leaves side by side: living ones and a thread, straw, grey (core/yucca-leaves.js)
  bloomStalks: {
    map: 'soaptree_stalk', // a picture of the parts, side by side (scripts/texture/recipes/soaptree_stalk.json)
    columns: 10,
    parts: { petal: [0, 3], bud: [3, 1], pod: [4, 1], husk: [5, 2], stalk: [7, 1], old: [8, 1], bract: [9, 1] },
    // the flower stalk as it grows here (core/flower-stalk.js); the dials below and each stalk's own seed vary it
    stalk: {
      height: 1.85, bare: 0.42, thick: 0.017, thin: 0.005, branches: 48, each: 5, reach: [0.055, 0.095, 0.25, 0.015], rise: 62,
      long: 0.053, wide: 0.043, gape: 0.72, nod: 0.9,
      pod: { long: 0.064, wide: 0.028, nod: -0.35 }, husk: { long: 0.06, wide: 0.036, nod: -0.2, gape: 1.25 },
    },
  },
  biome: 'desert',
  groundTexture: 'desert_ground_albedo.png',
  rockTexture: 'desert_rock_albedo.png',
  plantSink: 0.1,
  foliageType: 'rosette',
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.0, billboard: 10 },
  impostorLight: joshuaTree.impostorLight,
  impostorLimbs: true,
  impostorMinGain: 1,
  impostorSupersample: 2,
  tileWorldSize: 0.8,
  controls: [
    { key: 'trunks', name: 'Trunks', min: 1, max: 7, step: 1, get: (s) => s.params.trunks, set: (s, v) => { s.params.trunks = Math.round(v); } },
    { key: 'trunkHeight', name: 'Trunk growth (m/run)', min: 0.15, max: 0.9, step: 0.05, get: (s) => s.params.firstForkHeight, set: (s, v) => { s.params.firstForkHeight = v; } },
    { key: 'forkGenerations', name: 'Runs of growth', min: 1, max: 8, step: 1, get: (s) => s.params.forkGenerations, set: (s, v) => { s.params.forkGenerations = Math.round(v); } },
    { ...dial('branchiness'), name: 'Dividing', min: 0, max: 0.6 },
    { ...dial('trunkSplayDeg'), name: 'Lean at the ground (\u00b0)', max: 50, get: (s) => s.params.trunkSplayDeg },
    { ...dial('curlUp'), name: 'Upright again' },
    { ...dial('trunkThickness') },
    { ...dial('rosetteSize'), name: 'Leaf length (m)' },
    { ...dial('rosetteVar') },
    { key: 'unlike', name: 'How unlike the plants are', min: 0, max: 1.5, step: 0.05, get: (s) => s.params.unlike ?? 1, set: (s, v) => { s.params.unlike = v; } },
    share('bloomShare', 'Heads in bloom'),
    share('bloomStage', 'Season: bud, flower, fruit'),
    { key: 'bloomCount', name: 'Flowers on a stalk', min: 0.2, max: 1.8, step: 0.05, get: (s) => s.foliage.bloomCount, set: (s, v) => { s.foliage.bloomCount = v; } },
    share('fruitSet', 'Flowers that set fruit'),
    { key: 'stalkHeight', name: 'Flower stalk (m)', min: 0.3, max: 3.5, step: 0.05, get: (s) => s.foliage.stalkHeight, set: (s, v) => { s.foliage.stalkHeight = v; } },
    { key: 'oldStalks', name: 'Old stalks on a head', min: 0, max: 5, step: 0.25, get: (s) => s.foliage.oldStalks, set: (s, v) => { s.foliage.oldStalks = v; } },
  ],
  advancedControls: [
    { ...dial('leavesPerHead'), max: 700 },
    { ...dial('headLength') },
    { ...dial('skirtDensity'), max: 700 },
    { ...dial('skirtReach') },
    { key: 'skirtFoot', name: 'Bare foot (share of height)', min: 0, max: 0.9, step: 0.05, get: (s) => s.foliage.skirtFoot, set: (s, v) => { s.foliage.skirtFoot = v; } },
    { key: 'threads', name: 'Threads on a leaf', min: 0, max: 6, step: 0.25, get: (s) => s.foliage.threads.each, set: (s, v) => { s.foliage.threads.each = v; } },
    { key: 'stalkThick', name: 'Flower stalk thickness', min: 0.5, max: 2, step: 0.05, get: (s) => s.foliage.stalkThick, set: (s, v) => { s.foliage.stalkThick = v; } },
    share('husks', 'Husks left on old stalks'),
    { key: 'bloomVary', name: 'How unlike the stalks are', min: 0, max: 0.6, step: 0.05, get: (s) => s.foliage.bloomVary, set: (s, v) => { s.foliage.bloomVary = v; } },
    { key: 'stemVary', name: 'How unlike the trunks are', min: 0, max: 0.8, step: 0.05, get: (s) => s.params.stemVary, set: (s, v) => { s.params.stemVary = v; } },
    { key: 'rootCrown', name: 'Root crown (m)', min: 0, max: 1, step: 0.05, get: (s) => s.params.rootCrownRadius, set: (s, v) => { s.params.rootCrownRadius = v; } },
    { ...dial('forkSpread') },
    { ...dial('armLength') },
    { ...dial('gnarliness') },
    { ...dial('trunkSegRes') },
  ],
  foliage: {
    leafLen: 0.62,
    leafLenVar: 0.16,
    leafWidth: 0.0155,     // about 1 cm wide
    leavesPerHead: 500,
    headLength: 0.34,
    skirtPerMetre: 540,
    skirtReach: 1,
    skirtFoot: 0.08,       // dressed nearly to the ground
    shag: 0.8,             // the dead leaves stand off, a broad ragged skirt
    threads: { each: 1.2, length: 0.09, width: 0.0008, curl: 280, runs: 1 },
    transmit: [0.18, 0.175, 0.064],
    // the flower stalks (core/yucca-blooms.js planStalks)
    bloomShare: 0.5,       // of the heads
    bloomStage: 0.42,      // 0 all in bud, 0.45 in full flower, 1 over and in fruit
    bloomCount: 1,
    fruitSet: 0.18,
    stalkHeight: 1.85,
    stalkThick: 1,
    bloomVary: 0.25,
    oldStalks: 1.2,        // dry ones of other years, on a head
    husks: 0.3,
  },
  params: {
    firstForkHeight: 0.52, // one run of a trunk
    armLength: 0.5,
    forkGenerations: 5,
    branchiness: 0.07,     // it hardly ever divides
    forkSpread: 34,
    forkTriChance: 0,
    trunks: 3,
    crownFill: true,
    rootCrownRadius: 0.3,
    trunkSplayDeg: 24,
    stemVary: 0.5,
    plantVary: { size: 0.3, stems: 0.6, girth: 0.15, splay: 0.4 }, // one trunk or five, low or tall
    stemAge: 0,            // from a seedling to the full height
    curlUp: 0.2,
    armBend: 5,
    gnarliness: 9,
    continuationKink: 9,
    trunkRadius: 0.085,
    segRadiusKeep: 0.98,
    contRadiusKeep: 1,
    forkRadiusKeep: 0.9,
    trunkFlare: 0.35,
    trunkFlarePower: 2,
    trunkUndulation: 0.5,
    radialSegs: 12,
    softForks: true,
    branchRepel: 0.5,
    windWeightScale: 0.35,
  },
};
