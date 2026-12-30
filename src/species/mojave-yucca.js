// Mojave yucca (Yucca schidigera), of the stony slopes of the Mojave and Sonoran deserts, beside the Joshua tree and far more common: a clump of
// one to six stout stems, 1 to 3 m tall, seldom divided, in coarse grey skirts of dead leaves to the ground; on each a head of broad, stiff,
// yellow-green leaves, deep gutters with a red-brown line at the margin, from which thick white threads curl; and in spring, sitting in the
// leaves rather than above them, an egg of cream flowers flushed with maroon, later fat green pods. Grown as the soaptree yucca is.
import { soaptreeYucca } from './soaptree-yucca.js';

const dial = (key, more = {}) => ({ ...[...soaptreeYucca.controls, ...soaptreeYucca.advancedControls].find((c) => c.key === key), ...more });

export const mojaveYucca = {
  ...soaptreeYucca,
  name: 'Mojave Yucca',
  latin: 'Yucca schidigera',
  thatchBark: 'mojave_yucca_thatch_albedo.png',
  headBark: 'mojave_yucca_head_albedo.png',
  leaf: 'mojave_yucca_blade_albedo.png',
  bloomStalks: {
    map: 'mojave_yucca_stalk',
    columns: 11,
    parts: { petal: [0, 3], bud: [3, 2], pod: [5, 1], husk: [6, 2], stalk: [8, 1], old: [9, 1], bract: [10, 1] },
    stalk: {
      height: 0.62, bare: 0.12, thick: 0.02, thin: 0.008, bow: 0.04, branches: 34, each: 7, reach: [0.1, 0.14, 0.3, 0.05], rise: 66, spread: 0.3,
      long: 0.058, wide: 0.049, gape: 0.95, nod: 0.72, bracts: 3, bract: 0.09,
      pod: { long: 0.09, wide: 0.039, nod: 0.9 }, husk: { long: 0.05, wide: 0.032, nod: 0.3, gape: 0.85 },
    },
  },
  controls: [
    dial('trunks', { name: 'Stems' }), dial('trunkHeight', { name: 'Stem growth (m/run)' }), dial('forkGenerations'), dial('branchiness'), dial('trunkSplayDeg'), dial('curlUp'), dial('trunkThickness'),
    dial('rosetteSize'), dial('rosetteVar'), dial('unlike'), dial('bloomShare'), dial('bloomStage'), dial('bloomCount'), dial('fruitSet'), dial('stalkHeight', { min: 0.2, max: 1.6 }), dial('oldStalks'),
  ],
  advancedControls: [
    dial('leavesPerHead', { min: 30, max: 240, step: 5 }), dial('headLength'), dial('skirtDensity', { max: 300 }), dial('skirtReach'), dial('skirtFoot'), dial('threads'), dial('stalkThick'), dial('husks'), dial('bloomVary'), dial('stemVary'), dial('rootCrown'), dial('forkSpread'), dial('armLength'), dial('gnarliness'), dial('trunkSegRes'),
  ],
  foliage: {
    ...soaptreeYucca.foliage,
    leafLen: 0.74,
    leafLenVar: 0.18,
    leafWidth: 0.044,      // some 3 cm wide
    fold: 0.34,            // a deep gutter
    leavesPerHead: 96,
    headLength: 0.32,
    skirtPerMetre: 150,
    skirtFoot: 0.03,
    shag: 0.5,
    threads: { each: 2.2, length: 0.15, width: 0.0021, curl: 330, runs: 2 }, // thick, and wound up
    rungs: [{}, { live: 0.8, liveWide: 1.12, dead: 0.55, deadWide: 1.4 }, { live: 0.62, liveWide: 1.3, dead: 0.36, deadWide: 1.8 }],
    bloomShare: 0.4,
    fruitSet: 0.16,
    stalkHeight: 0.62,     // it sits in the leaves
    oldStalks: 0.35,
  },
  params: {
    ...soaptreeYucca.params,
    firstForkHeight: 0.44,
    armLength: 0.42,
    forkGenerations: 5,
    branchiness: 0.1,
    trunks: 4,
    rootCrownRadius: 0.42,
    trunkSplayDeg: 26,
    stemVary: 0.6,
    plantVary: { size: 0.28, stems: 0.6, girth: 0.15, splay: 0.4 },
    trunkRadius: 0.095,
    gnarliness: 8,
  },
};
