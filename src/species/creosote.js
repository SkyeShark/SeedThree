// Creosote bush (Larrea tridentata) — the first SHRUB category species: the
// dichotomous L-system grown as brush (multi-stem root crown, low V-forks, thin
// wiry wood), with the authored leaf-spray sheet placed as cluster cards on the
// terminal stems (foliageType 'sprayClusters' — leaf-cards' cluster grammar on
// the dichotomous skeleton). Not a small tree: no leader, no clear trunk.

import { varietyControls } from './shrub-controls.js';

export const creosote = {
  name: 'Creosote Bush',
  latin: 'Larrea tridentata',
  category: 'shrub',
  bark: 'creosote_branch_albedo.png',
  leaf: 'creosote_albedo.png',
  biome: 'desert',
  groundTexture: 'desert_ground_albedo.png',
  rockTexture: 'desert_rock_albedo.png',
  tileWorldSize: 0.5,
  plantSink: 0.015,   // splayed multi-stem crown: deep sink buries the crotch
  foliageType: 'sprayClusters',
  controls: [
    { key: 'stems', name: 'Stems from crown', min: 3, max: 8, step: 1, get: (s) => s.params.trunks, set: (s, v) => { s.params.trunks = Math.round(v); } },
    { key: 'stemSplay', name: 'Stem splay (°)', min: 12, max: 40, step: 1, get: (s) => s.params.trunkSplayDeg, set: (s, v) => { s.params.trunkSplayDeg = v; } },
    { key: 'armLength', name: 'Segment length (m)', min: 0.25, max: 0.8, step: 0.05, get: (s) => s.params.armLength, set: (s, v) => { s.params.armLength = v; } },
    { key: 'forkGenerations', name: 'Fork generations', min: 3, max: 7, step: 1, get: (s) => s.params.forkGenerations, set: (s, v) => { s.params.forkGenerations = Math.round(v); } },
    { key: 'branchiness', name: 'Branchiness', min: 0.4, max: 0.9, step: 0.05, get: (s) => s.params.branchiness, set: (s, v) => { s.params.branchiness = v; } },
    { key: 'forkSpread', name: 'Fork spread (°)', min: 14, max: 40, step: 1, get: (s) => s.params.forkSpread, set: (s, v) => { s.params.forkSpread = v; } },
    { key: 'gnarliness', name: 'Gnarliness', min: 4, max: 28, step: 1, get: (s) => s.params.gnarliness, set: (s, v) => { s.params.gnarliness = v; } },
    { key: 'sprayCount', name: 'Sprays per twig', min: 2, max: 30, step: 1, get: (s) => s.foliage.clustersPerBranch, set: (s, v) => { s.foliage.clustersPerBranch = Math.round(v); } },
    { key: 'spraySize', name: 'Spray size', min: 0.15, max: 0.6, step: 0.01, get: (s) => s.foliage.clusterSize, set: (s, v) => { s.foliage.clusterSize = v; } },
  ],
  advancedControls: [
    { key: 'armFalloff', name: 'Segment falloff / gen', min: 0.6, max: 1, step: 0.02, get: (s) => s.params.armFalloff ?? 0.85, set: (s, v) => { s.params.armFalloff = v; } },
    { key: 'forkRadiusKeep', name: 'Twig thickness keep', min: 0.6, max: 1, step: 0.02, get: (s) => s.params.forkRadiusKeep ?? 0.82, set: (s, v) => { s.params.forkRadiusKeep = v; } },
    { key: 'curlUp', name: 'Curl-up', min: 0, max: 0.7, step: 0.05, get: (s) => s.params.curlUp ?? 0.3, set: (s, v) => { s.params.curlUp = v; } },
    { key: 'branchRepel', name: 'Branch repel', min: 0, max: 1.5, step: 0.05, get: (s) => s.params.branchRepel ?? 0.6, set: (s, v) => { s.params.branchRepel = v; } },
    ...varietyControls(),
  ],
  foliage: {
    // The leaves are small (leaflets about a centimetre), paired at the nodes
    // all along the outer part of each wand: fine sleeves of sprigs round the
    // stem ends, sky between the branch systems. Many small sprays, spaced by
    // each wand's length so a short shoot never carries a ball of them.
    clustersPerBranch: 24,
    clusterSize: 0.3,       // a leaflet ~2 cm and a flower ~3 cm on the sheet
    clusterSizeVar: 0.35,
    clusterQuads: 2,        // crossed pair per spray
    lengthScaled: 1,
    alphaTest: 0.4,
    tint: 0xffffff,
    transmit: [0.153, 0.23, 0.05], // muted desert backlight (scrub.js twin)
    downAngle: 24,
    downAngleV: 12,
    droop: 14,
    startFrac: 0.1,         // leafy along nearly the whole wand
    parentSprays: 0.75,     // the wood under the wands is leafy too, a little thinner: the crown fills down
                            // to the lower third and the grey stems still show through its inside
    rotate: 137,
  },
  params: {
    // brush habit: no leader. Many slender stems rise steeply from a root
    // crown a hand wide and fan into an open vase, a little wider than tall;
    // they fork at narrow angles and keep climbing, so bare grey stems show
    // through the lower third and the leaves sit on the upper two thirds.
    trunks: 6,
    plantVary: { size: 0.22, stems: 0.3, girth: 0.12, splay: 0.3 },
    trunkSplayDeg: 22,
    rootCrownRadius: 0.06,
    firstForkHeight: 0.28,  // each stem runs a span unbranched above the crown
    armLength: 0.55,
    armFalloff: 0.85,
    forkGenerations: 4,
    branchiness: 0.78,
    forkSpread: 20,
    forkTriChance: 0.1,
    curlUp: 0.2,
    armBend: 12,
    gnarliness: 14,
    continuationKink: 10,
    forkRadiusKeep: 0.7,    // stems ~3 cm at the crown thin to wands of a few mm
    segRadiusKeep: 0.92,
    trunkRadius: 0.016,     // wiry, never trunk-like
    trunkFlare: 1.2,
    branchRepel: 0.6,
    minRadius: 0.003,
    radialSegs: 6,          // stems of a few cm still read round at six sides
    segCurveRes: 3,
    tileWorldSize: 0.5,
    barkGrainU: true,       // twig-pile tile: grain runs along the wand
    windWeightScale: 0.3,   // sub-metre plant: tree wind amplitudes = jello
  },
};
