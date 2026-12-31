// Blackbrush (Coleogyne ramosissima) — SHRUB category: a dense, dark, low
// dome. Many thin, rigid stems from the crown, high branchiness — the twiggy
// thicket habit — with small spray cards dense through the canopy (its sheet
// is a fine-twig spray, so more, smaller cards than creosote's open vase).

import { varietyControls } from './shrub-controls.js';

export const blackbrush = {
  name: 'Blackbrush',
  latin: 'Coleogyne ramosissima',
  category: 'shrub',
  bark: 'blackbrush_branch_albedo.png',
  leaf: 'blackbrush_albedo.png',
  biome: 'desert',
  groundTexture: 'desert_ground_albedo.png',
  rockTexture: 'desert_rock_albedo.png',
  tileWorldSize: 0.4,
  plantSink: 0.015,   // splayed multi-stem crown: deep sink buries the crotch
  barkTint: 0xbfc7d9, // cool the warm-brown wood tile toward the slate twigs
  foliageType: 'sprayClusters',
  controls: [
    { key: 'stems', name: 'Stems from crown', min: 4, max: 14, step: 1, get: (s) => s.params.trunks, set: (s, v) => { s.params.trunks = Math.round(v); } },
    { key: 'stemSplay', name: 'Stem splay (°)', min: 16, max: 60, step: 1, get: (s) => s.params.trunkSplayDeg, set: (s, v) => { s.params.trunkSplayDeg = v; } },
    { key: 'armLength', name: 'Segment length (m)', min: 0.15, max: 0.45, step: 0.02, get: (s) => s.params.armLength, set: (s, v) => { s.params.armLength = v; } },
    { key: 'forkGenerations', name: 'Fork generations', min: 3, max: 7, step: 1, get: (s) => s.params.forkGenerations, set: (s, v) => { s.params.forkGenerations = Math.round(v); } },
    { key: 'branchiness', name: 'Branchiness', min: 0.5, max: 0.95, step: 0.05, get: (s) => s.params.branchiness, set: (s, v) => { s.params.branchiness = v; } },
    { key: 'gnarliness', name: 'Gnarliness', min: 8, max: 35, step: 1, get: (s) => s.params.gnarliness, set: (s, v) => { s.params.gnarliness = v; } },
    { key: 'sprayCount', name: 'Sprays per twig', min: 1, max: 10, step: 1, get: (s) => s.foliage.clustersPerBranch, set: (s, v) => { s.foliage.clustersPerBranch = Math.round(v); } },
    { key: 'spraySize', name: 'Spray size', min: 0.2, max: 0.7, step: 0.05, get: (s) => s.foliage.clusterSize, set: (s, v) => { s.foliage.clusterSize = v; } },
  ],
  advancedControls: [
    { key: 'armFalloff', name: 'Segment falloff / gen', min: 0.6, max: 1, step: 0.02, get: (s) => s.params.armFalloff ?? 0.82, set: (s, v) => { s.params.armFalloff = v; } },
    { key: 'forkSpread', name: 'Fork spread (°)', min: 18, max: 45, step: 1, get: (s) => s.params.forkSpread ?? 30, set: (s, v) => { s.params.forkSpread = v; } },
    { key: 'forkRadiusKeep', name: 'Twig thickness keep', min: 0.6, max: 1, step: 0.02, get: (s) => s.params.forkRadiusKeep ?? 0.8, set: (s, v) => { s.params.forkRadiusKeep = v; } },
    { key: 'branchRepel', name: 'Branch repel', min: 0, max: 1.5, step: 0.05, get: (s) => s.params.branchRepel ?? 0.5, set: (s, v) => { s.params.branchRepel = v; } },
    ...varietyControls(),
  ],
  foliage: {
    // Eidoverse SHRUB_GEN.blackbrush grammar, re-weighted for THIS sheet: the
    // authored spray art is pale silver-grey, so a dark tint and a harder alpha
    // cut (the sheet's soft edge fringe reads as a pale halo) keep the shrub's
    // namesake DARKNESS, with the near-black wood showing through the fine sprays.
    // Leaves are 5-15 mm, in fascicles on spur shoots all along the young twigs:
    // small sprays (the sheet's leaves land near true size), many of them, in
    // proportion to each twig's length so no short twig carries a bunch.
    clustersPerBranch: 7,
    lengthScaled: 1,
    clusterSize: 0.26,
    clusterSizeVar: 0.3,
    clusterQuads: 2,
    alphaTest: 0.52,
    // MEASURED from Skye's dormant-state reference (Downloads/
    // blackbrush_coleogyne_ramossisima.jpg): shrub mass averages a neutral-cool
    // dark grey (103,101,100). tint = target / sheet-mean(143,134,112) — the
    // sheet's warm pale twigs land exactly on the reference tone. Blackbrush is
    // near-BLACK dark grey most of the year; the silvery/green looks are its
    // brief bloom season, not the famous state. Photographed in sun or shade the
    // grey is never blue, but the open desert sky lights these cards blue, and a
    // neutral grey on the tan desert ground reads lavender beside it; so the
    // target sits warm of that measurement, at the warm end of the photos
    // (lit blue - red -8 to +3): (105,101,90).
    tint: 0x7f889d,
    transmit: [0.073, 0.077, 0.068], // neutral — any green glow re-tints the grey
    downAngle: 32,
    downAngleV: 14,
    droop: 16,
    startFrac: 0.08,     // the spur shoots line each twig almost to its base
    parentSprays: 1,     // and the two- and three-year twigs behind the tips
    rotate: 137,
  },
  params: {
    // From eidoverse SHRUB_GEN.blackbrush — dense low dome. The real
    // shrub has no few main limbs: a dozen-odd pencil-thin stems leave a woody
    // root crown and fork at once, so the mound is a mass of fine stems.
    trunks: 10,
    plantVary: { size: 0.22, stems: 0.3, girth: 0.12, splay: 0.15 },
    rootCrownRadius: 0.05,
    trunkSplayDeg: 50,       // outer stems lean far out: about twice as wide as tall
    firstForkHeight: 0.08,
    armLength: 0.32,
    armFalloff: 0.82,
    forkGenerations: 4,
    branchiness: 0.85,
    forkSpread: 34,
    forkTriChance: 0.12,
    // Rigid stems run straight out (no up-curving elbows, which held the canopy
    // off the ground on bare stems); a little tropism turns the rim twigs up off
    // the sand instead of into it. The tangle is the number of stems, not kinks.
    curlUp: 0.16,
    armBend: 4,
    gnarliness: 12,
    continuationKink: 14,
    forkRadiusKeep: 0.76,
    // A stem running on through a node without forking narrows there too. That
    // also keeps its rings on the reduced LODs, so every rung measures the same
    // twig lengths and the length-scaled sprays never re-roll at a switch.
    contRadiusKeep: 0.86,
    trunkRadius: 0.010,
    trunkFlare: 1.15,
    trunkSegRes: 4,          // a few cm of stem below the first fork: few rings
    branchRepel: 0.5,
    minRadius: 0.002,        // spine-tipped twigs end 2-4 mm thick (unclamped, the narrowing holds)
    radialSegs: 6,
    segCurveRes: 2,          // rigid twigs: straight between nodes, angled at them
    tileWorldSize: 0.4,
    windWeightScale: 0.25,  // stiff woody thicket — barely moves
  },
};
