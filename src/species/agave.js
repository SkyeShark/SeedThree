// Century plant (Agave americana), of Mexico and the hot dry lands of the whole world: a rosette 1 to 2 m tall and up to 3 m
// wide of some thirty thick, guttered, blue-grey leaves with hooked teeth and a dark spine; the older ones arch, and some fold over and hang. On
// each lie the pale prints its neighbours' teeth left on it in the bud. Young plants stand round the old one. Once in its life, after
// ten to thirty years, it sends up a mast 5 to 8 m high with flat plates of yellow flowers, and dies; the dry mast stands for years.
// The offsets are placed by the L-system (core/dichotomous.js); the leaves are core/agave-leaves.js, the mast core/flower-stalk.js.
import { soaptreeYucca } from './soaptree-yucca.js';
import { FORMS } from '../core/agave-leaves.js';

const leaf = (key, name, min, max, step, whole = false) => ({ key, name, min, max, step, get: (s) => s.foliage[key], set: (s, v) => { s.foliage[key] = whole ? Math.round(v) : v; } });
const dial = (key, more = {}) => ({ ...[...soaptreeYucca.controls, ...soaptreeYucca.advancedControls].find((c) => c.key === key), ...more });

export const centuryPlant = {
  ...soaptreeYucca,
  name: 'Century Plant (Agave)',
  latin: 'Agave americana',
  bark: 'joshua_tree_albedo.png',
  thatchBark: undefined,
  headBark: undefined,
  leaf: 'agave_leaf_albedo.png', // 8 leaves side by side: three wild, two yellow-edged, two withered, the horn of the teeth
  plantSink: 0.05,
  lodDistanceMultipliers: { lod1: 1.4, lod2: 3.0, billboard: 9 },
  impostorLight: { color: [0.36, 0.42, 0.2], ambient: 0.02, distortion: 0.25, power: 4, scale: 1.2 },
  bloomStalks: {
    map: 'agave_stalk',
    columns: 8,
    parts: { petal: [0, 2], bud: [2, 1], pod: [3, 1], husk: [4, 1], stalk: [5, 1], old: [6, 1], bract: [7, 1] },
    stalk: {
      height: 6, bare: 0.5, thick: 0.062, thin: 0.018, bow: 0.02, branches: 24, each: 8, reach: [0.6, 0.66, 0.15, 0.16], rise: 76, turnUp: 0.7, fork: [[3, 0.3, 46], [3, 0.42, 44]],
      flower: 'tube', long: 0.09, wide: 0.042, nod: -0.55, stem: 0.012, spread: 0.45, bud: 0.55, bracts: 26, bract: 0.17,
      pod: { long: 0.05, wide: 0.026, nod: -0.4 }, husk: { long: 0.052, wide: 0.03, nod: -0.35, gape: 0.8 },
    },
  },
  controls: [
    leaf('leafLen', 'Leaf length (m)', 0.4, 2, 0.05), leaf('leafWidth', 'Leaf width', 0.07, 0.22, 0.005), leaf('leaves', 'Leaves', 10, 60, 1, true),
    leaf('lean', 'Openness (\u00b0)', 25, 90, 1), leaf('arch', 'Arch of the leaves (\u00b0)', 0, 90, 1), leaf('folded', 'Leaves that fold over', 0, 1, 0.05),
    { key: 'form', name: 'Form', dropdown: FORMS, get: (s) => s.foliage.form, set: (s, v) => { s.foliage.form = v; } },
    { key: 'pups', name: 'Young plants round it', min: 0, max: 16, step: 1, get: (s) => s.params.trunks - 1, set: (s, v) => { s.params.trunks = Math.round(v) + 1; } },
    dial('unlike'),
    dial('bloomShare', { name: 'Plants with a mast' }), dial('bloomStage'), dial('bloomCount', { name: 'Flowers on a mast' }), dial('fruitSet'), dial('stalkHeight', { name: 'Mast (m)', min: 2, max: 10, step: 0.1 }), dial('oldStalks', { name: 'Plants with a dry mast', min: 0, max: 1, step: 0.05 }),
  ],
  advancedControls: [
    leaf('withered', 'Withered leaves', 0, 16, 1, true), leaf('teeth', 'Between two teeth (m)', 0.012, 0.09, 0.002),
    { key: 'rootCrown', name: 'How far the young ones stand off (m)', min: 0.3, max: 2.5, step: 0.05, get: (s) => s.params.rootCrownRadius, set: (s, v) => { s.params.rootCrownRadius = v; } },
    { key: 'pupSize', name: 'Size of the largest young one', min: 0.2, max: 1, step: 0.05, get: (s) => s.foliage.pupSize[1], set: (s, v) => { s.foliage.pupSize = [Math.min(0.16, v), v]; } },
    dial('stalkThick', { name: 'Mast thickness' }), dial('husks', { name: 'Pods left on a dry mast' }), dial('bloomVary', { name: 'How unlike the masts are' }),
  ],
  foliage: {
    kind: 'agave',
    leafLen: 1.3,
    leafWidth: 0.135,
    leaves: 34,
    lean: 62,
    arch: 34,
    folded: 0.35,
    withered: 6,
    teeth: 0.034,
    pupSize: [0.16, 0.6],
    form: 'wild',
    transmit: [0.1, 0.11, 0.06],
    headLength: 0.1,
    bloomOnce: true,       // one mast in its life
    bloomShare: 0.3,
    bloomStage: 0.5,
    bloomCount: 1,
    fruitSet: 0.5,
    stalkHeight: 6,
    stalkThick: 1,
    bloomVary: 0.2,
    oldStalks: 0.12,
    husks: 0.4,
  },
  params: {
    firstForkHeight: 0.14, // a short thick stem, hidden in the leaves
    armLength: 0.1,
    forkGenerations: 1,
    branchiness: 0,
    trunks: 5,             // the old plant and its offsets
    crownFill: true,
    rootCrownRadius: 1.35,
    trunkSplayDeg: 14,
    stemVary: 0,
    plantVary: { size: 0, stems: 0.7, girth: 0.1, splay: 0.3 },
    curlUp: 0.2,
    armBend: 2,
    gnarliness: 3,
    trunkRadius: 0.1,
    trunkFlare: 0.1,
    trunkUndulation: 0.3,
    trunkSegRes: 3,
    radialSegs: 8,
    windWeightScale: 0.1,
  },
};
