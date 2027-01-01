// Common fig (Ficus carica) — garden and orchard tree of the Mediterranean and
// Middle East, often grown under date palms. Weber–Penn: a BROAD LOW BUSH,
// nearly twice as wide as tall: seven smooth pale-grey stems from one
// root, the middle one upright, the others leaning out as far as 70 degrees
// and turning up again; long limbs that do the same, the lowest of them level
// and near the ground; stout blunt shoots standing up along the limbs, bare
// below, with a bunch of large leaves on long stalks at the end of each. So
// the leaves make a shell and the grey wood shows beneath and inside it.
//
// References used (photographs, viewed as morphology reference only; the leaf and fruit pictures have sources of their
// own, named in their recipes; morphology from the literature):
//   • figs without leaves, in winter and in bud: six to eight stems from the
//     ground, bowed limbs, every shoot's end turned up, thick as a finger.
//   • "Ficus carica 451027968.jpg" — garden fig: low, broad, dense dome of
//     bold leaves, wider than tall.
//   • "Ficus carica July 2026-1.jpg" — the smooth pale silver-grey limbs.
//   • "Fig Tree (Ficus Carica) - detail - geograph.org.uk - 562736.jpg" — the
//     pear-shaped syconia with a narrow neck and short stalk.
//   • Morphology: 3–6 (–10) m, often multi-stemmed, broad crown; leaves
//     alternate, palmately 3–5(–7)-lobed, blades 15–30 cm; bark smooth grey.
//
// Materials: LOD0 = bark + ONE leaf material on an atlas
// (assets/leaves/fig_atlas_*): four photographed leaves, the skin of a
// photographed fig and of its neck. Figs are atlas lathe fruit (core/fruit.js).

import { levelsUpTo } from './broadleaf-controls.js';
import { understoreyControls, fruitToggle } from './understorey-controls.js';

const ATLAS = {
  // Four photographed leaves with their stalks, from a broad one with three shallow lobes to one cut into seven
  // (scripts/texture/recipes/fig_single_*.json, fig_atlas.json)
  leaves: [
    { uv: [0.05322, 0.00488, 0.44678, 0.49512], widthRatio: 0.8027, cover: 0.45 },
    { uv: [0.37988, 0.50488, 0.74512, 0.9751], widthRatio: 0.7771, cover: 0.32 },
    { uv: [0.00488, 0.50488, 0.37012, 0.91211], widthRatio: 0.8968, cover: 0.305 },
    { uv: [0.5874, 0.00488, 0.9126, 0.49512], widthRatio: 0.6629, cover: 0.38 },
  ],
  skin: [0.75, 0.75, 1, 1], // the skin of a photographed fig, unrolled (recipes/fig_skin.json), and of its neck
  neck: [0.75, 0.5, 1, 0.75],
};

// How many stems: the fewer there are, the more and the longer limbs each of them carries, so that one alone still makes
// a low spreading tree.
const STEMS = {
  key: 'trunks', name: 'Stems', min: 1, max: 9, step: 1, get: (s) => 1 + (s.params.baseSplits || 0),
  set: (s, v) => {
    const { params: p } = s, was = 1 + (p.baseSplits || 0), n = Math.round(v); p.baseSplits = n - 1;
    p.branches[1] = Math.max(2, Math.round(p.branches[1] * Math.sqrt(was / n))); p.length[1] = +(p.length[1] * (was / n) ** 0.2).toFixed(3);
  },
};

export const fig = {
  name: 'Common Fig',
  latin: 'Ficus carica',
  bark: 'fig_bark_albedo.png',
  leaf: 'fig_atlas_albedo.png',
  biome: 'desert',
  groundTexture: 'desert_ground_albedo.png',
  rockTexture: 'desert_rock_albedo.png',
  tileWorldSize: 0.66, // metres of real bark the tile covers
  controls: levelsUpTo(3, understoreyControls([fruitToggle('Figs')])).map((c) => (c.key === 'trunks' ? STEMS : c)),
  // Big leaves in terminal pads (dogwood recipe): keep every pad at the card
  // rung and cross its cards so edge-on pads never vanish.
  preserveLod2Tips: true,
  crossedLod2Cards: true,
  fruit: {
    atlas: { skin: ATLAS.skin, neck: ATLAS.neck },
    shape: 'fig', radius: 0.025, segments: 8,   // a ripe fig 5 cm across, 7.4 cm long
    // Figs sit in the leaf axils along the outer part of each shoot, many to a shoot in season, and show between the
    // big leaves; hung anywhere along the shoots, every one hid inside its leaf pad. The places open to view are kept
    // (outside: that share of the choice, the rest chance).
    perBranch: 5, chance: 0.7, startFrac: 0.35, maxCount: 95, scaleVar: 0.15, tiltVar: 30,
    outside: 0.95,
  },
  foliage: {
    mode: 'leaves', atlasFruit: true, pictures: ATLAS.leaves, leafUV: ATLAS.leaves[0].uv,
    singleSidedExport: true, // GLB export: dome-normal cards keep their outward normal on both faces (export-glb.js)
    mergeExportPiles: true, // GLB export: leaves + accents + atlas fruit write ONE leaves primitive (export-glb.js)
    clustersPerBranch: 3, clusterSize: 0.62, clusterSizeVar: 0.25, clusterQuads: 2,
    // Large leaves on long stalks, blades of 17 to 30 cm: they stand on the outer half of each stout shoot, closest at its
    // end; the rest of it is bare grey wood. They stand off all round it and turn a little to the light, their blades
    // hanging from the stalk, so that from the side too the crown is closed.
    tint: 0xffffff, leavesPerBranch: 15, size: 0.33, sizeVar: 0.22, widthRatio: ATLAS.leaves[0].widthRatio, quads: 1,
    blade: { fold: 14, curl: 28, rows: 1 }, // a large leaf stands up a little from its midrib and hangs at its tip
    edge: [0.01, 0.08], // (a single bent leaf may be seen from its edge, unlike a whole shoot on a flat card)
    taper: 0.15, startFrac: 0.45, crowd: 0.8, downAngle: 60, downAngleV: 16, downAngleEnd: 38, droop: 26, bend: 0.3, level: 0.2, roundFrom: 52,
    trunkClearRadius: 0.3,
    lengthScaled: 0.2, // nearly as many leaves on a short shoot as on a long one
    transmit: [0.087, 0.138, 0.008],
  },
  params: {
    youth: { flowers: 0.2, side: 0.7, stout: 2 }, // (figs from its third year on: core/grow-up.js)
    // 3.3 to 4 m tall, 6 to 7 m wide. Stems 8 to 12 cm through, limbs half as thick, shoots as thick as a finger to
    // their ends.
    scale: 3.1, scaleV: 0.3, levels: 3, ratio: 0.0175, ratioPower: 0.85,
    baseSize: 0.1, shape: 4 /* the lower limbs twice as long as the uppermost */, flare: 0.3,
    // Stems of a bush: from feet up to 40 cm apart, each one farther out leaning more, all of them turning up, the middle
    // one the tallest: a low dome with leaves nearly to the ground.
    baseSplits: 6, baseSplitAngle: 40, patch: { spread: 0.36, small: 1.02, lean: 71 },
    attractionUp: 0.47, attractionUpMinLevel: 0,
    //          stems  L1 limb  L2 shoot
    length:    [1.0,  0.55,   0.27], lengthV: [0.0, 0.12, 0.07],
    taper:     [0.75, 0.65,   0.4], // blunt to the end
    curveRes:  [8,    5,      2],
    curve:     [0,    0,      0], curveV: [60, 70, 40],
    // the lowest limbs of a leaning stem keep closer to it: spread wider they would run into the ground
    downAngle: [0,    40,     50], downAngleV: [0, 11, 14],
    downAngleProgress: [0, 14, 0],
    rotate:    [0,    140,    140], rotateV: [0, 30, 30],
    branches:  [0,    7,      8],
    radialSegments: [10, 6, 4],
    // Limbs from knee height on; shoots on the outer two-thirds of each limb, closer together toward its end.
    branchStart: [0, 0.3, 0.3], branchEnd: [1, 0.96, 1], branchDistPower: [1, 0.85, 0.75],
    branchJitter: [0, 0.04, 0.03],
    // a shoot every 12.5 cm along a limb: a short limb carries three, a long one up to ten
    branchSpacing: [0, 0, 0.125], branchMin: [0, 0, 3], branchMax: [0, 0, 10],
  },
};
