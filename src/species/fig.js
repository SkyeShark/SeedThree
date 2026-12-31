// Common fig (Ficus carica) — garden and orchard tree of the Mediterranean and
// Middle East, often grown under date palms. Weber–Penn: LOW and BROAD — wider than tall,
// several thick smooth pale-grey limbs leaving a short trunk (or the ground)
// at wide angles, curving up at their ends; a few stout blunt shoots per limb
// carry big palmate leaves clustered toward the tips, so the crown reads
// CHUNKY and a little open (bold leaves, pale limbs visible between them).
//
// References used (Wikimedia Commons photos, viewed as morphology reference only — no photo
// was used as a texture or image-generation input; morphology from the literature):
//   • "Ficus carica 451027968.jpg" — garden fig: low, broad, dense dome of
//     bold leaves, wider than tall.
//   • "Ficus carica July 2026-1.jpg" — the smooth pale silver-grey limbs.
//   • "Ficus carica. Santiago de Compostela. Galiza.jpg" — 3–5 deep rounded
//     lobes, pale palmate veins, young figs in the leaf axils.
//   • "Fig Tree (Ficus Carica) - detail - geograph.org.uk - 562736.jpg" — the
//     pear-shaped syconia with a narrow neck and short stalk.
//   • Morphology: 3–6 (–10) m, often multi-stemmed, broad crown; leaves
//     alternate, palmately 3–5-lobed, 10–20 cm; bark smooth grey.
//
// Materials: LOD0 = bark + ONE leaf material on an atlas
// (assets/leaves/fig_atlas_*): the single fig-leaf card, a fig-skin swatch and
// its greener neck copy. Figs are atlas lathe fruit (core/fruit.js).

import { levelsUpTo } from './broadleaf-controls.js';
import { understoreyControls, fruitToggle } from './understorey-controls.js';

const ATLAS = {
  leaf: [0.00391, 0.25391, 0.74609, 0.98584], // aspect 1.014
  skin: [0.75, 0.75, 1, 1],
  neck: [0.75, 0.5, 1, 0.75],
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
  controls: levelsUpTo(3, understoreyControls([fruitToggle('Figs')])),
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
    perBranch: 5, chance: 0.7, startFrac: 0.1, maxCount: 95, scaleVar: 0.15, tiltVar: 30,
    outside: 0.95,
  },
  foliage: {
    mode: 'leaves', atlasFruit: true, leafUV: ATLAS.leaf,
    singleSidedExport: true, // GLB export: dome-normal cards keep their outward normal on both faces (export-glb.js)
    mergeExportPiles: true, // GLB export: leaves + accents + atlas fruit write ONE leaves primitive (export-glb.js)
    clustersPerBranch: 3, clusterSize: 0.8, clusterSizeVar: 0.25, clusterQuads: 2,
    // Big leaves on long petioles crowd the outer part of each stout shoot, the rosette at its tip; the shoot's
    // base is bare grey wood.
    tint: 0xffffff, leavesPerBranch: 19, size: 0.26, sizeVar: 0.22, widthRatio: 1.014, quads: 2,
    taper: 0.15, startFrac: 0.35, downAngle: 56, downAngleV: 16, droop: 16, bend: 0.3,
    trunkClearRadius: 0.3,
    lengthScaled: 1, // leaves in proportion to each shoot's length: a short shoot carries a few, never a ball
    transmit: [0.165, 0.196, 0.014],
  },
  params: {
    scale: 4.0, scaleV: 0.6, levels: 3, ratio: 0.05, ratioPower: 1.35,
    baseSize: 0.06, shape: 2 /* hemispherical — broad low dome */, flare: 0.4,
    attractionUp: 0.35, attractionUpMinLevel: 1, // limbs spread wide, ends curve up
    // A short trunk, knee- to thigh-high, divides into four sinuous leaders spreading at wide angles; they share the
    // limbs, so the crown closes into ONE broad dome over the fork.
    baseSplits: 0, baseSplitAngle: 46,
    trunkForkHeight: 0.18, trunkForkCount: 4, trunkForkAngle: 46, trunkForkAngleV: 12,
    //          stems  L1 limb  L2 shoot
    length:    [1.0,  0.66,   0.36], lengthV: [0.0, 0.14, 0.08], // long limbs: wider than tall
    taper:     [1.0,  1.0,    0.75], // stout blunt shoots
    curveRes:  [8,    8,      4],
    curve:     [-12,  -20,    10], curveBack: [0, 30, 0], curveV: [34, 30, 30],
    // the lowest limbs leave the leaders nearly level and sweep out into a skirt close to the ground; the upper climb
    downAngle: [0,    72,     46], downAngleV: [0, 12, 14],
    downAngleProgress: [0, -32, 0],
    rotate:    [0,    140,    140], rotateV: [0, 30, 30],
    branches:  [0,    32,     24], // limbs, shared between the leaders
    radialSegments: [12, 9, 6],
    // limbs from just above the fork; shoots on the outer three-quarters of each limb, so the leaves make a shell and
    // the pale limbs show inside the crown
    branchStart: [0, 0.04, 0.25], branchEnd: [1, 0.95, 0.98],
    branchJitter: [0, 0.03, 0.02],
    // a stout shoot every 15 cm along a limb: a short limb carries two or three, a long one many
    branchSpacing: [0, 0, 0.15], branchMin: [0, 0, 2], branchMax: [0, 0, 16],
  },
};
